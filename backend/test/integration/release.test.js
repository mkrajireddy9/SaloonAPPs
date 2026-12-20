const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHmac } = require('node:crypto');
const bcrypt = require('bcrypt');
const { DataSource } = require('typeorm');

// Never point destructive fixtures at a remote or production database.
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('TEST_DATABASE_URL must point to a disposable local halo_test database');
const target = new URL(databaseUrl);
if (!['localhost', '127.0.0.1'].includes(target.hostname) || !/^\/halo_(test|release_test)/.test(target.pathname))
  throw new Error('Integration tests require a local halo_test database');
Object.assign(process.env, {
  NODE_ENV: 'test', DATABASE_URL: databaseUrl,
  JWT_SECRET: 'test-only-secret-at-least-32-characters-long',
  PLATFORM_ADMIN_EMAIL: '', PLATFORM_ADMIN_PASSWORD: '',
  PLATFORM_ADMIN_TEST_LOGIN: 'false', ALLOW_EMPTY_LOGIN: 'false',
  RESEND_API_KEY: '', EMAIL_FROM: '', EMAIL_REMINDERS_ENABLED: 'false',
  WHATSAPP_ENABLED: 'false', MEDIA_STORAGE: 'local',
  AI_HAIRSTYLE_ENABLED: 'false', PAYMENTS_ENABLED: 'false', RATE_LIMIT_MAX: '10000',
});
const { createApplication } = require('../../dist/main');
const { User } = require('../../dist/auth/user.entity');
const { Salon } = require('../../dist/salon/salon.entity');
const { Appointment } = require('../../dist/appointments/appointment.entity');
const { Payment } = require('../../dist/payments/payment.entity');
const { AccountService } = require('../../dist/accounts/account.service');
const { sharedRateLimit } = require('../../dist/common/rate-limit');

let app, db, origin, salonA, salonB, adminA, adminB, guest, otherGuest, platform;
async function call(path, token, method='GET', body) {
  const response = await fetch(`${origin}${path}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, body: await response.json().catch(() => null), headers: response.headers };
}
async function user(role, salonId=null) {
  const email = `${randomUUID()}@release.invalid`;
  const value = await db.getRepository(User).save({ name: 'Release test', email, role, salonId, active: true, emailVerified: true, adminApprovalStatus: role === 'admin' ? 'approved' : 'not_required', passwordHash: await bcrypt.hash('release-test-password', 4) });
  const login = await call('/auth/login', null, 'POST', { email, password: 'release-test-password', role, ...(salonId ? { tenantCode: salonId === salonA.id ? salonA.tenantCode : salonB.tenantCode } : {}) });
  assert.equal(login.status, 201, JSON.stringify(login.body));
  return { ...value, token: login.body.accessToken, refreshToken: login.body.refreshToken };
}
test.before(async () => {
  app = await createApplication();
  await app.listen(0, '127.0.0.1');
  db = app.get(DataSource);
  origin = await app.getUrl();
  salonA = await db.getRepository(Salon).save({ name: 'Release A', location: 'Test', active: true, tenantCode: `release-a-${randomUUID()}` });
  salonB = await db.getRepository(Salon).save({ name: 'Release B', location: 'Test', active: true, tenantCode: `release-b-${randomUUID()}` });
  adminA = await user('admin', salonA.id); adminB = await user('admin', salonB.id);
  guest = await user('user'); otherGuest = await user('user'); platform = await user('platform_admin');
});
test.after(async () => { if (app) await app.close(); });

test('all migrations apply and health requires a connected database', async () => {
  assert.equal((await call('/health')).status, 200);
  assert.equal(await db.showMigrations(), false);
  const [migration] = await db.query('SELECT name FROM migrations ORDER BY timestamp DESC LIMIT 1');
  assert.equal(migration.name, 'SalonTransfers2220000000000');
});

test('real HTTP authorization separates two salons and customers', async () => {
  const appointment = await db.getRepository(Appointment).save({ salonId: salonB.id, guestName: guest.name, guestEmail: guest.email, customerId: guest.id, service: 'Haircut', date: '2027-01-20', time: '12:00', status: 'Requested' });
  assert.equal((await call('/appointments')).status, 401);
  const own = await call('/appointments', adminB.token);
  assert(own.body.some(value => value.id === appointment.id));
  const ownProfile = await call('/customers/me', guest.token);
  const otherProfile = await call('/customers/me', otherGuest.token);
  assert.equal(ownProfile.body.id, guest.id);
  assert.equal(otherProfile.body.id, otherGuest.id);
  const edit = await call('/customers/me', otherGuest.token, 'PATCH', { name: 'Other guest' });
  assert.equal(edit.body.id, otherGuest.id);
  assert.equal((await call('/customers/me', guest.token)).body.name, guest.name);
  assert((await call('/customers/me/history', guest.token)).body.items.some(v=>v.id===appointment.id));
  assert(!(await call('/customers/me/history', otherGuest.token)).body.items.some(v=>v.id===appointment.id));
  const other = await call('/appointments', adminA.token);
  assert(!other.body.some(value => value.id === appointment.id));
  assert([403,404].includes((await call(`/appointments/${appointment.id}/status`, adminA.token, 'PATCH', { status: 'Confirmed' })).status));
  assert([403,404].includes((await call(`/appointments/${appointment.id}/cancel`, otherGuest.token, 'PATCH')).status));
  assert.equal((await call('/salon/platform/salons', adminA.token)).status, 403);
  assert.equal((await call('/salon/platform/salons', platform.token)).status, 200);
});

test('salon suspension rejects existing access and refresh sessions', async () => {
  await db.getRepository(Salon).update(salonA.id, { active: false });
  try {
    assert.equal((await call('/appointments', adminA.token)).status, 401);
    assert.equal((await call('/auth/refresh', null, 'POST', { refreshToken: adminA.refreshToken })).status, 401);
  } finally { await db.getRepository(Salon).update(salonA.id, { active: true }); }
});

test('logout revokes refresh tokens', async () => {
  const temporary = await user('user');
  assert.equal((await call('/auth/logout', temporary.token, 'POST')).status, 201);
  assert.equal((await call('/auth/refresh', null, 'POST', { refreshToken: temporary.refreshToken })).status, 401);
});

test('account deletion enforces ownership, erases profile data and revokes existing tokens', async () => {
  const temporary = await user('user');
  const appointment = await db.getRepository(Appointment).save({ salonId: salonB.id, guestName: temporary.name, guestEmail: temporary.email, guestPhone: '+919876543210', notes: 'private note', customerId: temporary.id, service: 'Haircut', date: '2027-01-21', time: '12:00', status: 'Requested' });
  await db.getRepository(Payment).save({ salonId: salonB.id, appointmentId: appointment.id, guestEmail: temporary.email, provider: 'pay_at_salon', idempotencyKey: randomUUID(), invoiceNumber: randomUUID(), status: 'Pending' });
  assert.equal((await call('/account/me', temporary.token, 'DELETE', { email: otherGuest.email, confirmation: 'DELETE' })).status, 400);
  assert.equal((await call('/account/me', temporary.token, 'DELETE', { email: temporary.email, confirmation: 'wrong' })).status, 400);
  assert.equal((await call('/account/me', temporary.token, 'DELETE', { email: temporary.email, confirmation: 'DELETE' })).status, 200);
  assert.equal(await db.getRepository(User).findOneBy({ id: temporary.id }), null);
  assert.equal((await call('/auth/me', temporary.token)).status, 401);
  assert.equal((await call('/auth/refresh', null, 'POST', { refreshToken: temporary.refreshToken })).status, 401);
  const retained = await db.getRepository(Appointment).findOneBy({ id: appointment.id });
  assert.equal(retained.status, 'Cancelled'); assert.equal(retained.customerId, null);
  assert.equal(retained.guestPhone, ''); assert.equal(retained.notes, ''); assert.notEqual(retained.guestEmail, temporary.email);
});

test('salon administrator cannot use customer self-deletion', async () => {
  assert.equal((await call('/account/me', adminB.token, 'DELETE', { email: adminB.email, confirmation: 'DELETE' })).status, 403);
  assert(await db.getRepository(User).findOneBy({ id: adminB.id }));
});

test('shared rate limits count concurrent callers across independent connections', async () => {
  const key = `release-test:${randomUUID()}`;
  const results = await Promise.all(Array.from({ length: 12 }, () => sharedRateLimit((sql, args) => db.query(sql, args), key, 5, 60000)));
  assert.equal(results.filter(result => result.allowed).length, 5);
});

test('refresh rotation invalidates the entire old token, including its shared JWT prefix', async () => {
  const temporary = await user('user');
  const rotated = await call('/auth/refresh', null, 'POST', { refreshToken: temporary.refreshToken });
  assert.equal(rotated.status, 201);
  assert.notEqual(rotated.body.refreshToken, temporary.refreshToken);
  assert.equal((await call('/auth/refresh', null, 'POST', { refreshToken: temporary.refreshToken })).status, 401);
  assert.equal((await call('/auth/refresh', null, 'POST', { refreshToken: rotated.body.refreshToken })).status, 201);
});

test('image routes reject refresh tokens and suspended salon sessions', async () => {
  const temporary = await user('user');
  assert.equal((await call(`/media/${randomUUID()}?token=${encodeURIComponent(temporary.refreshToken)}`)).status, 401);
  await db.getRepository(Salon).update(salonA.id, { active: false });
  try { assert.equal((await call(`/media/${randomUUID()}?token=${encodeURIComponent(adminA.token)}`)).status, 401); }
  finally { await db.getRepository(Salon).update(salonA.id, { active: true }); }
});

test('deletion queue retries storage failures instead of silently discarding tasks', async () => {
  const id = randomUUID();
  await db.query(`INSERT INTO media_deletion_tasks (id, "storageProvider", "storagePath", "publicId") VALUES ($1, 'cloudinary', 'synthetic-test-only', 'synthetic-test-only')`, [id]);
  await app.get(AccountService).cleanupMedia();
  const [task] = await db.query('SELECT attempts FROM media_deletion_tasks WHERE id=$1', [id]);
  assert(task && task.attempts > 0);
  await db.query('DELETE FROM media_deletion_tasks WHERE id=$1', [id]);
});


test('the same stylist name and slot can be booked independently by two salons', async () => {
  const stylist = `Stylist-${randomUUID()}`;
  const values = { guestName: guest.name, guestEmail: guest.email, stylist, service: 'Haircut', date: '2027-01-25', time: '13:00', status: 'Requested' };
  await db.getRepository(Appointment).save({ ...values, salonId: salonA.id });
  await db.getRepository(Appointment).save({ ...values, salonId: salonB.id });
  await assert.rejects(() => db.getRepository(Appointment).save({ ...values, salonId: salonB.id }), /duplicate key/);
});

test('customer booking, pay-at-salon invoice, reschedule and cancellation work through HTTP', async () => {
  const stylist = `Stylist-${randomUUID()}`;
  const bookingDate = '2027-02-15';
  await db.getRepository(Salon).update(salonB.id, {
    services: ['Haircut'], stylists: [stylist],
    serviceDetails: [{ name: 'Haircut', durationMinutes: 60, price: 500, active: true }],
    branches: [{ id: 'main', name: 'Main', location: 'Test', active: true, openingHours: { open: '09:00', close: '19:00' }, closedDays: [] }],
  });
  await db.getRepository(User).update(guest.id, { notificationPreferences: { email: false, push: false, whatsapp: false, appointmentReminders: false } });
  const booking = await call('/appointments', guest.token, 'POST', { salonId: salonB.id, service: 'Haircut', date: bookingDate, time: '10:00', branchId: 'main', stylist });
  assert.equal(booking.status, 201, JSON.stringify(booking.body));
  assert.equal(booking.body.price, 500);
  const invoice = await call('/payments/intent', guest.token, 'POST', { appointmentId: booking.body.id, idempotencyKey: randomUUID() });
  assert.equal(invoice.status, 201, JSON.stringify(invoice.body));
  assert.equal(invoice.body.paymentMethod, 'PAY_AT_SALON');
  assert.equal(invoice.body.total, 500);
  assert.equal((await call(`/appointments/${booking.body.id}/reschedule`, guest.token, 'PATCH', { date: bookingDate, time: '11:00' })).status, 200);
  assert.equal((await call(`/appointments/${booking.body.id}/cancel`, guest.token, 'PATCH')).status, 200);
});

test('salon admin registration stays blocked until platform approval', async () => {
  const email = `${randomUUID()}@release.invalid`;
  const registration = await call('/auth/register', null, 'POST', { name: 'New salon owner', email, password: 'release-test-password', role: 'admin', salonName: 'Pending salon', salonLocation: 'Test city' });
  assert.equal(registration.status, 201, JSON.stringify(registration.body));
  assert.equal(registration.body.pendingApproval, true);
  const owner = await db.getRepository(User).findOneByOrFail({ email });
  assert.equal(owner.active, false);
  assert.equal((await call('/auth/login', null, 'POST', { email, password: 'release-test-password', role: 'admin' })).status, 401);
  const approved = await call(`/auth/admin-requests/${owner.id}`, platform.token, 'PATCH', { approved: true });
  assert.equal(approved.status, 200, JSON.stringify(approved.body));
  assert.equal((await db.getRepository(Salon).findOneByOrFail({ id: owner.salonId })).active, true);
  const login = await call('/auth/login', null, 'POST', { email, password: 'release-test-password', role: 'admin' });
  assert.equal(login.status, 201, JSON.stringify(login.body));
});

test('phone customers confirm deletion with a fresh code, without creating an account on deletion', async t => {
  const phone = '+919900001234', code = '892354';
  const keys = ['SMS_FIXED_OTP_ENABLED','SMS_FIXED_OTP_PHONE','SMS_FIXED_OTP'];
  const old = keys.map(k=>process.env[k]);
  t.after(()=>keys.forEach((k,i)=>{ if(old[i]===undefined) delete process.env[k]; else process.env[k]=old[i]; }));
  Object.assign(process.env,{SMS_FIXED_OTP_ENABLED:'true',SMS_FIXED_OTP_PHONE:phone,SMS_FIXED_OTP:code});
  const login = await call('/auth/user/verify-otp',null,'POST',{phone,code});
  assert.equal(login.status,201,JSON.stringify(login.body?.message));
  const { accessToken, user } = login.body;
  assert.equal((await call('/customers/me',accessToken,'PATCH',{phone:'+919900009999'})).status,409);
  assert.equal((await call('/account/me',accessToken,'DELETE',{email:user.email,confirmation:'DELETE'})).status,403);
  const close = (value) => call('/account/phone/delete',null,'POST',{phone,code:value,confirmation:'DELETE'});
  assert.equal((await close('000000')).status,401);
  assert.equal((await close(code)).body.deleted,true);
  assert.equal((await close(code)).body.deleted,false);
  assert.equal(await db.getRepository(User).countBy({phone}),0);
  assert.equal((await call('/auth/me',accessToken)).status,401);
});

test('withdrawal deletes only the pending registration and requires its password', async () => {
  const email = randomUUID()+'@release.invalid', password='release-test-password';
  await call('/auth/register',null,'POST',{email,password,name:'Pending owner',role:'admin',salonName:'Withdrawal',salonLocation:'Test city'});
  const owner=await db.getRepository(User).findOneByOrFail({email});
  const withdraw = pw=>call('/account/salon/close',null,'POST',{action:'withdraw',email,password:pw,confirmation:'DELETE'});
  assert.equal((await withdraw('incorrect')).status,401);
  const result=await withdraw(password);
  assert.equal(result.status,201,JSON.stringify(result.body));
  assert.equal(await db.getRepository(User).countBy({email}),0);
  assert.equal(await db.getRepository(Salon).countBy({id:owner.salonId}),0);
  assert.equal(await db.getRepository(Salon).countBy({id:salonB.id}),1);
});

test('salon transfer requires acceptance, supports cancellation and revokes the old login', async t => {
  const { AuthService }=require('../../dist/auth/auth.service');
  const auth=app.get(AuthService);
  const email=randomUUID()+'@release.invalid', successor=randomUUID()+'@release.invalid';
  const password='release-test-password';
  const salon=await db.getRepository(Salon).save({name:'Transfer',location:'Test',active:true,tenantCode:randomUUID()});
  const owner=await db.getRepository(User).save({name:'Owner',email,role:'admin',salonId:salon.id,emailVerified:true,active:true,adminApprovalStatus:'approved',passwordHash:await bcrypt.hash(password,4)});
  await db.getRepository(Salon).update(salon.id,{ownerId:owner.id});
  const login=await call('/auth/login',null,'POST',{role:'admin',email,password,tenantCode:salon.tenantCode});
  const send=auth.sendEmail;
  let token;
  t.after(()=>{auth.sendEmail=send});
  auth.sendEmail=async(to,subject,html)=>{assert.equal(to,successor); token=html.match(/#accept=([a-f0-9]+)/)[1];return true};
  const request=action=>call('/account/salon/close',null,'POST',{email,password,successor,action,confirmation:action==='cancel-transfer'?'CANCEL':'DELETE'});
  const accept=()=>call('/account/salon/accept',null,'POST',{token,name:'Next owner',password:'next-owner-password'});
  assert.equal((await request('withdraw')).status,409);
  assert.equal((await request('transfer')).status,201);
  assert.equal((await request('cancel-transfer')).status,201);
  assert.equal((await accept()).status,400);
  assert.equal((await request('transfer')).status,201);
  assert.equal((await call('/auth/me',login.body.accessToken)).status,200);
  const result=await accept();
  assert.equal(result.status,201,JSON.stringify(result.body));
  assert.equal((await accept()).status,400);
  assert.equal((await call('/auth/me',login.body.accessToken)).status,401);
  const next=await db.getRepository(User).findOneByOrFail({email:successor});
  assert.equal(next.salonId,salon.id);
  assert.equal((await db.getRepository(Salon).findOneByOrFail({id:salon.id})).ownerId,next.id);
  assert.equal((await call('/auth/login',null,'POST',{role:'admin',email:successor,password:'next-owner-password',tenantCode:salon.tenantCode})).status,201);
});

test('one pay-at-salon invoice per visit, only assigned admin can collect', async () => {
  const customer=await user('user'),admin=await user('admin',salonB.id);
  const visit=await db.getRepository(Appointment).save({salonId:salonB.id,customerId:customer.id,guestEmail:customer.email,stylist:randomUUID(),service:'Haircut',date:'2027-04-01',time:'12:00',price:200,status:'Confirmed'});
  const create=()=>call('/payments/intent',customer.token,'POST',{appointmentId:visit.id,idempotencyKey:randomUUID()});
  const [a,b]=await Promise.all([create(),create()]);
  assert.equal(a.status,201,JSON.stringify(a.body));
  assert.equal(a.body.id,b.body.id);
  const collect=token=>call('/payments/'+a.body.id+'/collect',token,'POST');
  assert.equal((await collect(customer.token)).status,403);
  const other=await user('admin',salonA.id);
  assert.equal((await collect(other.token)).status,404);
  const payment=await collect(admin.token);
  assert.equal(payment.body.status,'Paid',JSON.stringify(payment.body));
  assert.equal((await collect(admin.token)).body.paidAt,payment.body.paidAt);
});
