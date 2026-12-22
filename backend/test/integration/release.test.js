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
  assert.equal(migration.name, 'Integrations2260000000000');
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

test('overlapping reservations serialize, adjacent times work, and closed visits stay closed', async () => {
  const stylist=randomUUID(), date='2099-02-20';
  const admin=await user('admin',salonB.id);
  const customer=await user('user');
  await db.getRepository(Salon).update(salonB.id,{
    services:['Cut','Hidden'],stylists:[stylist],closedDays:[],
    branches:[{id:'main',active:true,openingHours:{open:'09:00',close:'19:00'},closedDays:[]}],
    serviceDetails:[{name:'Cut',durationMinutes:60,price:500,discountPrice:400},{name:'Hidden',active:false,price:100,durationMinutes:30}]
  });
  const book=(time,service='Cut',day=date)=>call('/appointments',customer.token,'POST',{salonId:salonB.id,branchId:'main',stylist,date:day,time,service});
  assert.equal((await book('10:00','Hidden')).status,409);
  assert.equal((await book('10:00','Cut','2099-02-31')).status,409);
  assert.equal((await book('10:66')).status,409);
  const visits=await Promise.all([book('10:00 AM'),book('10:30')]);
  assert.deepEqual(visits.map(v=>v.status).sort(),[201,409]);
  const first=visits.find(v=>v.status===201).body;
  assert.equal(first.price,400);
  const adjacent=await book(first.time==='10:30'?'11:30':'11:00');
  assert.equal(adjacent.status,201);
  const path='/appointments/'+adjacent.body.id;
  assert.equal((await call(path+'/reschedule',customer.token,'PATCH',{date,time:'10:45'})).status,409);
  const {MembershipPlan,Membership,MembershipUsage}=require('../../dist/memberships/membership.entity');
  const plan=await db.getRepository(MembershipPlan).save({salonId:salonB.id,name:'Cut'});
  const member=await db.getRepository(Membership).save({salonId:salonB.id,planId:plan.id,guestEmail:customer.email,totalSessions:2,remainingSessions:2,startsAt:'2020-01-01',expiresAt:'2099-12-31'});
  const complete=()=>call(path+'/status',admin.token,'PATCH',{status:'Completed'});
  for(const r of await Promise.all([complete(),complete()]))assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal((await db.getRepository(Membership).findOneByOrFail({id:member.id})).remainingSessions,1);
  assert.equal(await db.getRepository(MembershipUsage).countBy({appointmentId:adjacent.body.id}),1);
  assert.equal((await call(path+'/cancel',customer.token,'PATCH')).status,409);
  assert.equal((await call(path+'/reschedule',customer.token,'PATCH',{date,time:'14:00'})).status,409);
  assert.equal((await call(path+'/status',admin.token,'PATCH',{status:'Confirmed'})).status,409);
});

test('platform terms preserve salon isolation, renewal history and receipt uniqueness',async()=>{
 const root='/subscriptions', plan={name:'Studio',monthly:800,annual:8000,enabled:true};
 const save=(token,data)=>call(root+'/terms',token,'POST',data);
 assert.equal((await call(root,guest.token)).status,403);
 assert.equal((await call(root+'/plans',adminB.token,'POST',plan)).status,403);
 assert.equal((await call(root+'/plans',platform.token,'POST',plan)).status,201);
 const term={id:randomUUID(),salon:salonB.id,plan:plan.name,cycle:'trial',grace:2,amount:0};
 assert.equal((await save(adminB.token,term)).status,403);
 const trial=await save(platform.token,term);
 assert.equal(trial.status,201,JSON.stringify(trial.body));
 assert.equal((await save(platform.token,{...term,id:randomUUID()})).status,409);
 const paid={...term,id:randomUUID(),cycle:'annual',amount:8000,reference:randomUUID()};
 assert.equal((await save(platform.token,{...paid,amount:1})).status,409);
 for(const r of await Promise.all([save(platform.token,paid),save(platform.token,paid)]))assert.equal(r.status,201);
 assert.equal((await save(platform.token,{...paid,id:randomUUID()})).status,409);
 const statement=(await call(root,adminB.token)).body;
 assert.equal(statement.history.length,2);
 assert.equal(statement.salons.length,1);
 assert.equal(statement.salons[0].status,'Trial');
 assert.equal(statement.history[0].starts,statement.history[1].ends);
 assert.equal((await call(root,adminA.token)).body.history.length,0);
});

test('membership HTTP forms validate and two redemptions cannot spend the last session twice',async()=>{
 const plan=await call('/memberships/plans',adminA.token,'POST',{name:'Visit',price:200,sessionCount:1,eligibleServices:['Cut']});
 assert.equal(plan.status,201,JSON.stringify(plan.body));
 const membership=await call('/memberships',adminA.token,'POST',{guestEmail:guest.email,planId:plan.body.id});
 assert.equal(membership.status,201,JSON.stringify(membership.body));
 const spend=()=>call('/memberships/'+membership.body.id+'/use',adminA.token,'POST',{service:'Cut',sessionsUsed:1});
 assert.deepEqual((await Promise.all([spend(),spend()])).map(v=>v.status).sort(),[201,409]);
});

test('team links are single use, attendance is isolated and stylists see only their calendar',async t=>{
 const auth=app.get(require('../../dist/auth/auth.service').AuthService);
 const original=auth.sendEmail;
 let token;
 t.after(()=>{auth.sendEmail=original});
 auth.sendEmail=async(_,subject,html)=>{token=html.match(/#login=([a-f0-9]+)/)[1];return true};
 const name=randomUUID(),email=randomUUID()+'@release.invalid';
 await db.getRepository(Salon).update(salonA.id,{stylists:[name]});
 const dto={email,name,job:'stylist',commission:10};
 assert.equal((await call('/team',guest.token,'POST',dto)).status,403);
 const member=await call('/team',adminA.token,'POST',dto);
 assert.equal(member.status,201,JSON.stringify(member.body));
 const visit={date:'2099-02-12',time:'12:00',service:'Test',stylist:name};
 await db.getRepository(Appointment).save([{...visit,salonId:salonA.id},{...visit,salonId:salonA.id,stylist:randomUUID()},{...visit,salonId:salonB.id}]);
 await call('/team/link',null,'POST',{email,code:salonA.tenantCode});
 const signIn=()=>call('/team/redeem',null,'POST',{token});
 const session=(await signIn()).body.session;
 assert.ok(session);
 assert.equal((await signIn()).status,401);
 assert.equal((await call('/auth/me',session)).status,401);
 const read=()=>call('/team/schedule',session);
 const diary=(await read()).body;
 assert.equal(diary.visits.length,1);
 assert.equal(diary.visits[0].stylist,name);
 assert.equal((await call('/team/visits/'+diary.visits[0].id,session,'POST',{status:'Completed'})).status,403);
 await call('/team/clock/in',session,'POST');
 assert.equal((await read()).body.hours.length,1);
 assert.equal((await call('/team',adminA.token)).body[0].email,email);
 await call('/team/'+member.body.id+'/revoke',adminB.token,'POST');
 assert.equal((await read()).status,200);
 await call('/team/'+member.body.id+'/revoke',adminA.token,'POST');
 assert.equal((await read()).status,401);
});

test('mobile and desktop catalog values produce the same multi-service total and duration',async()=>{
 const stylist=randomUUID();
 await db.getRepository(Salon).update(salonA.id,{stylists:[stylist],branches:[{id:'main',active:true,openingHours:{open:'09:00',close:'19:00'},closedDays:[]}]});
 const update=items=>call('/salon/price-list',adminA.token,'PUT',{items});
 const cut={name:'Trim',price:'500',durationMinutes:'30',discountPercent:'20'};
 assert.equal((await update([{...cut,discountPercent:110}])).status,400);
 const catalog=await update([cut,{name:'Wash',price:300,durationMinutes:30,discountPrice:250}]);
 assert.equal(catalog.status,200,JSON.stringify(catalog.body));
 assert.equal(catalog.body[0].discountPrice,400);
 const visit=await call('/appointments',guest.token,'POST',{salonId:salonA.id,date:'2099-02-22',stylist,time:'11:00 AM',service:'Trim, Wash'});
 assert.equal(visit.status,201,JSON.stringify(visit.body));
 assert.equal(visit.body.price,650);
 assert.equal(visit.body.durationMinutes,60);
});

test('reception may confirm its own salon visits but cannot change another salon',async t=>{
 const auth=app.get(require('../../dist/auth/auth.service').AuthService);
 const original=auth.sendEmail;
 let token;
 t.after(()=>{auth.sendEmail=original});
 auth.sendEmail=async(_,subject,html)=>{token=html.match(/<code>([a-f0-9]+)<\/code>/)[1];return true};
 const email=randomUUID()+'@release.invalid';
 const member=await call('/team',adminA.token,'POST',{email,name:'Reception',job:'reception',commission:0});
 assert.equal(member.status,201);
 await call('/team/link',null,'POST',{email,code:salonA.tenantCode});
 const {session}=(await call('/team/redeem',null,'POST',{token})).body;
 const visit={date:'2099-02-12',time:'12:00',service:'Test',stylist:randomUUID()};
 const [a,b]=await db.getRepository(Appointment).save([{...visit,salonId:salonA.id},{...visit,salonId:salonB.id}]);
 const confirm=id=>call('/team/visits/'+id,session,'POST',{status:'Confirmed'});
 assert.equal((await confirm(b.id)).status,404);
 assert.equal((await confirm(a.id)).status,201);
 assert.equal((await call('/team/logout',session,'POST')).status,201);
 assert.equal((await confirm(a.id)).status,401);
});

test('expired subscriptions prevent new reservations and preserve existing appointments',async()=>{
 const stylist=randomUUID(), date='2099-02-21';
 await db.getRepository(Salon).update(salonA.id,{stylists:[stylist],services:['Trim'],branches:[{id:'main',active:true,openingHours:{open:'09:00',close:'19:00'},closedDays:[]}]});
 const book=time=>call('/appointments',guest.token,'POST',{salonId:salonA.id,stylist,service:'Trim',date,time});
 const visit=await book('09:00');
 assert.equal(visit.status,201);
 await db.query("INSERT INTO halo_plans(name,monthly,annual) VALUES ('Expiry',100,1000)");
 await db.query("INSERT INTO halo_terms(id,salon,plan,cycle,amount,operator,starts,ends,grace) VALUES ($1,$2,'Expiry','trial',0,$3,'2020-01-01','2020-01-15',1)",[randomUUID(),salonA.id,platform.id]);
 assert.equal((await book('12:00')).status,409);
 assert.equal((await call('/appointments/'+visit.body.id+'/cancel',guest.token,'PATCH')).status,200);
});

test('register handles imports, split bills, taxes, balances and stock atomically',async()=>{
 const get=(token=adminB.token)=>call('/register',token);
 const write=(kind,data,id=randomUUID(),token=adminB.token)=>call('/register',token,'POST',{kind,id,data});
 const file=text=>Buffer.from(text).toString('base64');
 assert.equal((await get(guest.token)).status,403);
 assert.equal((await get(platform.token)).status,403);
 const imported=await write('services',{file:file('name,price,minutes\nSalon wash,200,30')});
 assert.equal(imported.status,201,JSON.stringify(imported.body));
 const customers={file:file('name,phone,email\nFirst,919000000099,first@example.invalid')};
 assert.equal((await write('customers',customers)).body.details.added,1);
 assert.equal((await write('customers',customers)).body.details.skipped,1);
 assert.equal((await write('customers',{file:file('name,phone,email\nOops,1,')})).status,400);
 assert.equal((await write('settings',{legal:'Test',address:'Test',rate:18,gstin:'29ABCDE1234F1Z5',serviceCode:'9997',productCode:'3305'})).status,201);
 const stock={name:'Oil',supplier:'Local',price:100,cost:50,qty:2,threshold:1};
 const added=await write('stock',stock);
 assert.equal(added.status,201,JSON.stringify(added.body));
 const sale={buyer:'First',place:'KA',rate:1800,lines:[{type:'product',name:'Oil',price:10000,qty:1},{type:'service',name:'Salon wash',price:20000,qty:1}],cash:100,upi:150};
 assert.equal((await write('sale',{...sale,card:200})).status,400);
 const id=randomUUID();
 const both=await Promise.all([write('sale',sale,id),write('sale',sale,id)]);
 for(const a of both)assert.equal(a.status,201,JSON.stringify(a.body));
 const summary=(await get()).body;
 assert.equal(summary.stock[0].units,1);
 assert.equal(summary.suppliers[0].name,'Local');
 assert.equal((await write('supplier',{name:'Local',contact:'sample@example.invalid'})).status,201);
 assert.equal((await get()).body.suppliers[0].contact,'sample@example.invalid');
 assert.equal((await get(adminA.token)).body.suppliers.length,0);
 assert.equal((await write('supplier',{name:'Local',remove:true})).status,201);
 const afterRemoval=(await get()).body;
 assert.equal(afterRemoval.suppliers.length,0);
 assert.ok(afterRemoval.entries.some(e=>e.kind==='stock'&&e.details.supplier==='Local'&&e.details.qty===2));
 assert.equal(summary.open[0].details.total,35400);
 assert.equal((await get(adminA.token)).body.contacts.length,0);
 assert.equal((await write('receipt',{ref:id,card:104},randomUUID(),adminA.token)).status,400);
 assert.equal((await write('receipt',{ref:id,card:104})).status,201);
 assert.equal((await get()).body.open.length,0);
 assert.equal((await write('receipt',{ref:id,card:1})).status,400);
 const last=await Promise.all([write('sale',{...sale,cash:0,upi:0}),write('sale',{...sale,cash:0,upi:0})]);
 assert.deepEqual(last.map(v=>v.status).sort(),[201,400]);
 const ref=last.find(v=>v.status===201).body.id;
 assert.equal((await write('void',{ref,note:'Wrong item'})).status,201);
 assert.equal((await write('void',{ref,note:'Wrong item'})).status,400);
 assert.equal((await get()).body.stock[0].units,1);
 assert.equal((await write('use',{name:'Oil',qty:1,note:'Cabin'})).status,201);
 assert.equal((await write('expense',{method:'cash',cost:55,note:'Cleaning'})).status,201);
 const credit={ref:id,refunded:35400,note:'Return'};
 assert.equal((await write('credit',credit,randomUUID(),adminA.token)).status,400);
 const result=await write('credit',credit);
 assert.equal(result.status,201,JSON.stringify(result.body));
 assert.equal(result.body.details.card,-10400);
 assert.equal((await write('credit',credit)).status,400);
 assert.equal((await get()).body.stock[0].units,1); // One unit consumed in the cabin.
});

test('hosted subscription requires consent, verifies original webhook bytes and credits one term per payment',async t=>{
 const variables={RAZORPAY_KEY_ID:'rzp_test_fixture',RAZORPAY_KEY_SECRET:'local-only',SUBSCRIPTIONS_ENABLED:'true',SUBSCRIPTION_WEBHOOK_SECRET:randomUUID()};
 for(const [k,v] of Object.entries(variables)){const old=process.env[k];process.env[k]=v;t.after(()=>{if(old===undefined)delete process.env[k];else process.env[k]=old;});}
 const original=global.fetch;
 const calls=[];
 t.after(()=>{global.fetch=original});
 global.fetch=async(url,opts)=>{
 if(String(url).startsWith(origin))return original(url,opts);
 if(!String(url).startsWith('https://api.razorpay.com/v1/'))throw Error('External request blocked');
 calls.push(JSON.parse(opts.body));
 return Response.json(url.endsWith('plans')?{id:'plan_Local'}:url.endsWith('cancel')?{status:'cancelled'}:{id:'sub_Local',short_url:'https://rzp.io/fixture'});
 };
 await db.getRepository(Salon).update(salonB.id,{ownerId:adminB.id});
 await db.query("INSERT INTO halo_plans VALUES ('AnnualTest',100,1000,true)");
 const plan={plan:'AnnualTest',cycle:'annual',amount:1000};
 assert.equal((await call('/renewals',guest.token,'POST',plan)).status,403);
 const enrolled=await call('/renewals',adminB.token,'POST',plan);
 assert.equal(enrolled.status,201,JSON.stringify(enrolled.body));
 assert.equal(calls[0].item.amount,100000);
 assert.equal(calls[0].period,'yearly');
 assert.equal((await call('/renewals',adminB.token,'POST',plan)).status,409);
 const start=Math.max(calls[1].start_at||0,Math.floor(Date.now()/1000));
 const post=(amount,valid=true)=>{
 const body=JSON.stringify({event:'subscription.charged',created_at:start,payload:{subscription:{entity:{id:'sub_Local',status:'active',current_start:start,current_end:start+365*86400}},payment:{entity:{id:'pay_local',currency:'INR',status:'captured',amount}}}},null,2);
 return original(origin+'/renewals/webhook',{method:'POST',body,headers:{'content-type':'application/json','x-razorpay-signature':createHmac('sha256',variables.SUBSCRIPTION_WEBHOOK_SECRET).update(valid?body:'different').digest('hex')}});
 };
 assert.equal((await post(100000,false)).status,401);
 assert.equal((await post(10)).status,409);
 for(const r of await Promise.all([post(100000),post(100000)]))assert.equal(r.status,201,await r.text());
 assert.equal((await db.query("SELECT * FROM halo_terms WHERE reference='razorpay:pay_local'")).length,1);
 assert.equal((await call('/renewals/cancel',adminA.token,'POST')).status,409);
 assert.equal((await call('/renewals/cancel',adminB.token,'POST')).status,201);
 assert.equal((await call('/renewals',adminB.token)).body.current,null);
});

test('reminder jobs respect rebooking opt-in and claim each delivery once',async t=>{
 const reminders=app.get(require('../../dist/business/reminders.service').Reminders);
 await db.query(`UPDATE integration_settings SET config='{"whatsapp":true,"waBudget":20}' WHERE scope='platform'`);
 t.after(()=>db.query("UPDATE integration_settings SET config='{}' WHERE scope='platform'"));
 const auth=app.get(require('../../dist/auth/auth.service').AuthService);
 const whatsapp=app.get(require('../../dist/notifications/whatsapp.service').WhatsAppService);
 const send=auth.sendEmail,configured=whatsapp.isConfigured,template=whatsapp.sendAppointmentTemplate;
 t.after(()=>{auth.sendEmail=send;whatsapp.isConfigured=configured;whatsapp.sendAppointmentTemplate=template});
 for(const [key,value] of Object.entries({WHATSAPP_MAX_PAISE:'10',WHATSAPP_ENABLED:'true',WHATSAPP_ACCESS_TOKEN:'fixture',WHATSAPP_PHONE_NUMBER_ID:'fixture',WHATSAPP_VERIFY_TOKEN:'fixture',WHATSAPP_APP_SECRET:'fixture',WHATSAPP_RETURN_TEMPLATE:'return_demo',REBOOKING_ENABLED:'true',RENEWAL_REMINDERS_ENABLED:'true',RESEND_API_KEY:'fake',EMAIL_FROM:'test@example.invalid'})){
 const old=process.env[key];process.env[key]=value;t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old});
 }
 const sent=[],emails=[];
 auth.sendEmail=async to=>{emails.push(to);return true};
 whatsapp.isConfigured=()=>true;
 whatsapp.sendAppointmentTemplate=async (to,args,name)=>{sent.push({to,args,name});return 'ok'};
 const salon=await db.getRepository(Salon).save({name:'Reminder Salon',location:'Test',tenantCode:randomUUID(),ownerId:null});
 const owner=await db.getRepository(User).save({name:'Owner',email:randomUUID()+'@example.invalid',passwordHash:'test',role:'admin',active:true,emailVerified:true,salonId:salon.id});
 await db.getRepository(Salon).update(salon.id,{ownerId:owner.id});
 await db.query("INSERT INTO halo_plans VALUES ('Reminder',100,900,true)");
 await db.query(`INSERT INTO halo_terms(id,salon,plan,cycle,amount,operator,starts,ends,grace) VALUES ($1,$2,'Reminder','trial',0,$3,current_date-10,(now() AT TIME ZONE 'Asia/Kolkata')::date+1,1)`,[randomUUID(),salon.id,owner.id]);
 const guest=await db.getRepository(User).save({name:'Test',email:'phone-'+randomUUID()+'@users.halo.local',phone:'+919111111111',passwordHash:'test',active:true,emailVerified:true,notificationPreferences:{whatsapp:true}});
 const [{day}]=await db.query("SELECT ((now() AT TIME ZONE 'Asia/Kolkata')::date-30)::text AS day");
 await db.getRepository(Appointment).save({date:day,customerId:guest.id,time:'12:00',stylist:'Test',service:'Wash',status:'Completed',salonId:salon.id});
 await reminders.scan();
 assert.equal(sent.length,0);
 assert.ok(emails.includes(owner.email));
 await db.query(`INSERT INTO integration_settings VALUES ($1,'{"whatsapp":true}')`,[salon.id]);
 await db.getRepository(User).update(guest.id,{waPhone:guest.phone,waConsent:new Date(),notificationPreferences:{whatsapp:true,rebooking:true}});
 await Promise.all([reminders.scan(),reminders.scan()]);
 assert.equal(sent.length,1);
 assert.equal(sent[0].name,'return_demo');
 assert.equal(emails.filter(e=>e===owner.email).length,1);
});

test('administrator second step is single use and device revocation includes access and refresh',async t=>{
 const auth=app.get(require('../../dist/auth/auth.service').AuthService),send=auth.sendEmail;
 const previous=process.env.ADMIN_2FA_ENABLED;
 t.after(()=>{auth.sendEmail=send;if(previous===undefined)delete process.env.ADMIN_2FA_ENABLED;else process.env.ADMIN_2FA_ENABLED=previous});
 const a=await user('admin',salonB.id);
 process.env.ADMIN_2FA_ENABLED='true';
 let code;
 auth.sendEmail=async(_,subject,html)=>{code=html.match(/\d{6}/)[0];return true};
 const login=loginCode=>call('/auth/login',null,'POST',{email:a.email,password:'release-test-password',role:'admin',tenantCode:salonB.tenantCode,loginCode});
 assert.deepEqual((await login()).body,{secondStep:true});
 assert.equal((await login(code==='111111'?'222222':'111111')).status,401);
 const session=(await login(code)).body;
 assert.ok(session.accessToken);
 assert.equal((await login(code)).status,401);
 const list=(await call('/auth/devices',session.accessToken)).body;
 assert.equal(list.length,2);
 const revoke='/auth/devices/'+list.find(d=>!d.current).id+'/revoke';
 await call(revoke,adminA.token,'POST');
 assert.equal((await call('/auth/devices',a.token)).status,200);
 await call(revoke,session.accessToken,'POST');
 assert.equal((await call('/auth/devices',a.token)).status,401);
 assert.equal((await call('/auth/refresh',null,'POST',{refreshToken:a.refreshToken})).status,401);
 await call('/auth/logout-all',session.accessToken,'POST');
 assert.equal((await call('/auth/devices',session.accessToken)).status,401);
});

test('owner export, support, demo leads and offboarding respect tenant boundaries',async()=>{
 const ticket=(await call('/launch/help',adminB.token,'POST',{message:'Private B question'})).body;
 assert.ok(ticket.id);
 assert.equal((await call('/launch/cases',adminA.token)).body.some(c=>c.id===ticket.id),false);
 const lead=(await call('/launch/demo',null,'POST',{email:'lead@release.invalid',message:'Morning'})).body;
 assert.ok((await call('/launch/cases',platform.token)).body.some(c=>c.id===lead.id));
 assert.equal((await call('/launch/reply/'+ticket.id,adminA.token,'POST',{message:'bad'})).status,403);
 assert.equal((await call('/launch/reply/'+ticket.id,platform.token,'POST',{message:'answer'})).status,201);
 const path='/launch/export/'+salonB.id;
 for(const actor of [adminA,guest,await user('admin',salonB.id)])assert.equal((await call(path,actor.token)).status,403);
 const result=await call(path,adminB.token);
 assert.equal(result.status,200,JSON.stringify(result.body).slice(0,180));
 assert.ok(result.body.shop_journal.length);
 assert.ok(result.body.appointments.every(a=>a.salonId===salonB.id));
 assert.doesNotMatch(JSON.stringify(result.body),/passwordHash|refreshTokenHash|link_hash|session_hash|Private A question/);
 const s=await db.getRepository(Salon).save({name:'Archive',active:true,tenantCode:randomUUID()});
 const shut=(actor,message)=>call('/launch/offboard/'+s.id,actor.token,'POST',{message});
 assert.equal((await shut(adminA,s.tenantCode)).status,403);
 assert.equal((await shut(platform,'incorrect')).status,409);
 assert.equal((await shut(platform,s.tenantCode)).status,201);
 assert.equal((await db.getRepository(Salon).findOneBy({id:s.id})).active,false);
});

test('invoice advances and corrections serialize, refunded amounts have one credit entry',async()=>{
 const customer=await user('user');
 const a=await db.getRepository(Appointment).save({salonId:salonB.id,customerId:customer.id,guestEmail:customer.email,stylist:randomUUID(),service:'Haircut',date:'2099-03-01',time:'14:00',price:500,status:'Confirmed'});
 const invoice=(await call('/payments/intent',customer.token,'POST',{appointmentId:a.id,idempotencyKey:randomUUID()})).body;
 const path='/payments/'+invoice.id;
 const collect=(expected,amount,correction)=>call(path+'/collect',adminB.token,'POST',{expected,amount,correction});
 assert.deepEqual((await Promise.all([collect(0,100),collect(0,100)])).map(r=>r.status).sort(),[201,409]);
 assert.equal((await collect(100,50,'Wrong amount')).body.received,50);
 assert.equal((await collect(50,451)).status,409);
 assert.equal((await collect(50,450)).body.status,'Paid');
 assert.equal((await call(path+'/refund',adminA.token,'POST',{reason:'Cancelled'})).status,404);
 assert.equal((await call(path+'/refund',adminB.token,'POST',{reason:'Cancelled'})).body.status,'Refunded');
 const [final]=(await call('/payments',customer.token)).body;
 assert.equal(final.entries.length,4);
 assert.equal(final.entries.reduce((n,e)=>n+e.amount,0),0);
});

test('Razorpay checkout resumes one server-priced order and duplicate captures preserve the cash balance',async t=>{
 const saved=global.fetch,env={PAYMENTS_ENABLED:'true',PAYMENT_PROVIDER:'razorpay',RAZORPAY_KEY_ID:'rzp_test_demo',RAZORPAY_KEY_SECRET:'test',RAZORPAY_WEBHOOK_SECRET:'fixture-secret'};
 for(const [k,v] of Object.entries(env)){const prior=process.env[k];process.env[k]=v;t.after(()=>{if(prior===undefined)delete process.env[k];else process.env[k]=prior})}
 let orders=0;
 t.after(()=>{global.fetch=saved});
 global.fetch=async(url,opts)=>{if(String(url).startsWith(origin))return saved(url,opts);assert.equal(url,'https://api.razorpay.com/v1/orders');orders++;return Response.json({id:'order_Example1'})}
 const a=await db.getRepository(Appointment).save({salonId:salonB.id,customerId:guest.id,guestEmail:guest.email,stylist:randomUUID(),service:'Trim',date:'2099-05-01',time:'14:00',price:500,status:'Confirmed'});
 const pay=advance=>call('/payments/intent',guest.token,'POST',{appointmentId:a.id,advance,idempotencyKey:randomUUID()});
 assert.equal((await pay(501)).status,409);
 const result=await pay(125);
 assert.equal(result.status,201,JSON.stringify(result.body));
 assert.equal((await pay(125)).body.payment.id,result.body.payment.id);
 assert.equal(orders,1);
 assert.equal((await call('/payments/checkout/order_Example1')).body.amount,12500);
 const capture=amount=>{
 const body=JSON.stringify({event:'payment.captured',payload:{payment:{entity:{id:'pay_Example1',order_id:'order_Example1',amount,currency:'INR',status:'captured'}}}});
 return saved(origin+'/payments/razorpay/webhook',{method:'POST',body,headers:{'content-type':'application/json','x-razorpay-signature':createHmac('sha256',env.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex')}})
 };
 assert.equal((await capture(1)).status,409);
 assert.equal((await capture(12500)).status,201);
 const collect=await call('/payments/'+result.body.payment.id+'/collect',adminB.token,'POST',{expected:125,amount:375});
 assert.equal(collect.body.status,'Paid',JSON.stringify(collect.body));
 assert.equal((await capture(12500)).status,201);
 assert.equal((await db.getRepository(Payment).findOneBy({id:result.body.payment.id})).received,500);
});

test('starter caps are enforced for simultaneous staff invites, branches and feature requests',async()=>{
 const available=await call('/launch/pricing');
 assert.equal(available.body.find(p=>p.name==='Starter').limits.staff,3);
 const fees=await call('/subscriptions/terms',platform.token,'POST',{id:randomUUID(),salon:salonA.id,plan:'Starter',cycle:'monthly',amount:499,reference:randomUUID(),grace:0});
 assert.equal(fees.status,201,JSON.stringify(fees.body));
 await db.query('UPDATE halo_team SET enabled=false WHERE salon=$1',[salonA.id]);
 const invite=()=>call('/team',adminA.token,'POST',{name:'Front desk',job:'reception',commission:0,email:randomUUID()+'@release.invalid'});
 assert.deepEqual((await Promise.all([invite(),invite(),invite(),invite()])).map(r=>r.status).sort(),[201,201,201,409]);
 const branches=['east','west'].map(id=>({id,name:id,location:'Test',openingHours:{open:'09:00',close:'18:00'},closedDays:[],active:true,services:['Cut'],stylists:['Jane']}));
 const settings=await call('/salon',adminA.token,'PUT',{services:['Cut'],stylists:['Jane'],branches});
 assert.equal(settings.status,409,JSON.stringify(settings.body));
 assert.equal((await call('/memberships/plans',adminA.token,'POST',{name:'Plan',price:100,sessionCount:1})).status,403);
 assert.equal((await call('/launch/limits',adminA.token,'POST',available.body.find(p=>p.name==='Starter').limits)).status,403);
});

test('notification retries claim once across concurrent workers and stop at the cap',async t=>{
 const notifications=app.get(require('../../dist/notifications/notification.service').NotificationService);
 const prior=process.env.NOTIFICATION_EMAIL_WEBHOOK_URL,original=global.fetch;
 process.env.NOTIFICATION_EMAIL_WEBHOOK_URL='https://release.invalid/send';
 t.after(()=>{global.fetch=original;if(prior===undefined)delete process.env.NOTIFICATION_EMAIL_WEBHOOK_URL;else process.env.NOTIFICATION_EMAIL_WEBHOOK_URL=prior});
 let calls=0;
 global.fetch=async(url,options)=>{if(String(url).startsWith(origin))return original(url,options);if(String(url)!=='https://release.invalid/send')throw Error('external blocked');calls++;return new Response(null,{status:502})}
 const id=randomUUID();
 await db.query(`INSERT INTO notifications(id,"salonId","recipientEmail",channel,event,"updatedAt",attempts) VALUES ($1,$2,$3,'email','fixture',now()-interval '1 hour',2)`,[id,salonB.id,guest.email]);
 await Promise.all([notifications.retryDue(),notifications.retryDue()]);
 const [row]=await db.query('SELECT * FROM notifications WHERE id=$1',[id]);
 assert.equal(row.status,'Failed');assert.equal(row.attempts,3);assert.equal(calls,1);
});

test('owners request plan changes, platform confirms actual payments, no duplicate coverage',async()=>{
 const root='/subscriptions/change';
 const request=(plan,amount)=>call(root,adminB.token,'POST',{plan,amount,cycle:'monthly'});
 const price=await request('Enterprise',1);
 assert.equal(price.status,409);
 const up=await request('Enterprise',1999);
 assert.equal(up.status,201,JSON.stringify(up.body));
 const path=root+'/'+up.body.id;
 assert.equal((await call(path+'/withdraw',adminA.token,'POST')).status,404);
 const activate=token=>call(path+'/activate',token,'POST',{reference:'reference-1234'});
 assert.equal((await activate(adminB.token)).status,403);
 assert.equal((await activate(platform.token)).status,201);
 assert.equal((await activate(platform.token)).status,201);
 const statement=(await call('/subscriptions',adminB.token)).body;
 assert.equal(statement.history.filter(t=>t.reference==='reference-1234').length,1);
 assert.equal(statement.changes.length,0);
 const down=await request('Professional',999);
 assert.equal(down.status,201);
 assert.equal((await call(root+'/'+down.body.id+'/withdraw',adminB.token,'POST')).status,201);
 assert.equal((await call(root+'/'+down.body.id+'/activate',platform.token,'POST',{reference:'withdrawn-1234'})).status,409);
});

test('tenant read matrix ignores foreign salon query parameters across admin modules',async()=>{
 const paths=['appointments','subscriptions','payments','notifications','dashboard/summary','team','memberships/admin/members','memberships/plans','audit/logs','consultations','customers','rewards/coupons/admin','banners/admin','reviews','register','launch/cases','renewals','salon','salon/theme','salon/price-list'];
 for(const path of paths){
 const result=await call('/'+path+'?salonId='+salonB.id,adminA.token);
 assert.equal(result.status,200,path+' '+JSON.stringify(result.body).slice(0,150));
 const walk=value=>{
 if(!value||typeof value!=='object')return;
 if(value.salonId)assert.equal(value.salonId,salonA.id,path);
 if(typeof value.salon==='string')assert.notEqual(value.salon,salonB.id,path);
 for(const item of Object.values(value))walk(item)
 };
 walk(result.body);
 assert.ok(!JSON.stringify(result.body).includes(salonB.tenantCode),path);
 }
 assert.equal((await call('/launch/media/'+salonB.id+'/'+randomUUID(),adminA.token)).status,404);
});

test('new platform salons start with one limited 14 day trial',async()=>{
 const result=await call('/salon/platform/salons',platform.token,'POST',{name:'New Studio',location:'Bengaluru'});
 assert.equal(result.status,201,JSON.stringify(result.body));
 const rows=await db.query('SELECT plan,cycle,ends-starts AS days FROM halo_terms WHERE salon=$1',[result.body.id]);
 assert.deepEqual(rows,[{plan:'Professional',cycle:'trial',days:14}]);
});

function temporary(t,env){
 for(const [key,value] of Object.entries(env)){
 const old=process.env[key]; process.env[key]=value;
 t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old});
 }
}
test('email code expiry, resend delay, attempt cap, concurrent consumption and customer scope',async t=>{
 temporary(t,{EMAIL_OTP_SECRET:randomUUID(),RESEND_API_KEY:'fixture',EMAIL_FROM:'fixture@example.invalid'});
 const original=global.fetch;
 let code,sends=0;
 global.fetch=async(url,options)=>{
 if(String(url).startsWith(origin))return original(url,options);
 assert.equal(url,'https://api.resend.com/emails');
 code=JSON.parse(options.body).html.match(/[0-9]{6}/)[0]; sends++;
 return Response.json({id:randomUUID()});
 };
 t.after(()=>{global.fetch=original});
 let email=randomUUID()+'@example.org';
 const send=()=>call('/auth/user/email-code',null,'POST',{email});
 const login=(value=code)=>call('/auth/user/email-login',null,'POST',{email,code:value});
 const first=await send(); assert.equal(first.status,201);
 assert.equal(first.body.developmentCode,undefined);
 assert.deepEqual((await send()).body,first.body);assert.equal(sends,1);
 const [row]=await db.query('SELECT * FROM login_codes LIMIT 1');
 assert.notEqual(row.digest,code);
 await db.query("UPDATE login_codes SET expires=now()-interval '1 second'");
 assert.equal((await login()).status,401);
 email=randomUUID()+'@example.org';await send();
 for(let i=0;i<5;i++)assert.equal((await login(String(Number(code)+1).slice(-6))).status,401);
 assert.equal((await login()).status,401);
 email=randomUUID()+'@example.org';await send();
 assert.deepEqual((await Promise.all([login(),login()])).map(x=>x.status).sort(),[201,401]);
 email=adminA.email;await send();assert.equal((await login()).status,401);
});
test('Google rejects wrong role, mismatched subject and expired IDs; verified Gmail links once',async t=>{
 temporary(t,{GOOGLE_CLIENT_IDS:'pilot'});
 const auth=app.get(require('../../dist/auth/auth.service').AuthService);
 const claims={aud:'pilot',iss:'accounts.google.com',exp:Date.now()/1000+60,email_verified:true,email:randomUUID()+'@gmail.com',sub:randomUUID()};
 const verify=auth.google.verifyIdToken;
 auth.google.verifyIdToken=async()=>({getPayload:()=>claims});
 t.after(()=>{auth.google.verifyIdToken=verify});
 const sign=(role='user')=>call('/auth/google',null,'POST',{credential:'fixture',role});
 assert.equal((await sign('admin')).status,401);
 const first=await sign();assert.equal(first.status,201);
 assert.equal((await sign()).body.user.id,first.body.user.id);
 claims.sub=randomUUID();assert.equal((await sign()).status,401);
 claims.exp=0;assert.equal((await sign()).status,401);
});
test('salon controls cannot set global budgets or another tenant preferences',async()=>{
 const root='/integrations';
 assert.equal((await call(root,guest.token)).status,403);
 assert.equal((await call(root,adminB.token,'PUT',{waBudget:100})).status,400);
 assert.equal((await call(root,adminB.token,'PUT',{salonId:salonA.id})).status,400);
 assert.equal((await call(root,adminB.token,'PUT',{push:false})).body.config.push,false);
 assert.equal((await call(root,adminA.token)).body.config.push,true);
 assert.equal((await call(root,platform.token)).body.config.smsOtp,false);
});
test('media requires consent, rejects other owners, serves compressed thumbnails and limits storage',async()=>{
 const sharp=require('sharp');
 const bytes=await sharp({create:{width:640,height:480,channels:3,background:'black'}}).png().toBuffer();
 async function upload(person,purpose,consent=true,data=bytes){
 const form=new FormData();form.append('file',new Blob([data],{type:'image/png'}),'fixture.png');form.append('purpose',purpose);form.append('consentGiven',String(consent));
 return fetch(origin+'/media/upload',{method:'POST',headers:{authorization:'Bearer '+person.token},body:form});
 }
 const person=await user('user');
 assert.equal((await upload(person,'profile',false)).status,400);
 assert.equal((await upload(person,'profile',true,Buffer.from('invalid'))).status,400);
 const result=await upload(person,'profile');assert.equal(result.status,201);
 const item=await result.json();assert.equal(item.mimeType,'image/webp');
 assert.equal((await call(item.url,adminB.token)).status,404);
 assert.equal((await call(item.url,otherGuest.token)).status,403);
 const thumb=await fetch(origin+item.url+'?thumb=1',{headers:{authorization:'Bearer '+person.token}});
 assert.equal((await sharp(Buffer.from(await thumb.arrayBuffer())).metadata()).width,320);
 assert.equal((await call(item.url,person.token,'DELETE')).status,200);
 const logo=await upload(adminA,'logo');assert.equal(logo.status,201);
 const asset=await logo.json();
 assert.equal((await call(asset.url,adminB.token,'DELETE')).status,404);
 assert.equal((await call(asset.url,adminA.token,'DELETE')).status,200);
 await db.query(`UPDATE integration_settings SET config='{"salonMb":0}' WHERE scope='platform'`);
 assert.equal((await upload(adminA,'logo')).status,400);
 await db.query("UPDATE integration_settings SET config='{}' WHERE scope='platform'");
});

test('real booking lifecycle queues unique opted-in templates, respects cap and signed receipts',async t=>{
 const person=await user('user'),stylist=randomUUID(),date='2099-04-07';
 const salon=await db.getRepository(Salon).save({name:'Fixture',location:'India',active:true,tenantCode:randomUUID(),services:['Cut'],stylists:[stylist],closedDays:[],branches:[{id:'main',active:true,openingHours:{open:'09:00',close:'19:00'},closedDays:[]}],serviceDetails:[{name:'Cut',price:500,durationMinutes:30}]});
 await db.getRepository(User).update(person.id,{phone:'+919111111112'});
 const secret=randomUUID();
 temporary(t,{WHATSAPP_APP_SECRET:secret,WHATSAPP_VERIFY_TOKEN:randomUUID(),WHATSAPP_ENABLED:'true',WHATSAPP_ACCESS_TOKEN:'fixture',WHATSAPP_PHONE_NUMBER_ID:'fixture',WHATSAPP_TEMPLATE_BOOKED:'booked',WHATSAPP_TEMPLATE_CANCELLED:'cancelled',WHATSAPP_TEMPLATE_RESCHEDULED:'rescheduled',WHATSAPP_MAX_PAISE:'100'});
 const original=global.fetch,sent=[];
 global.fetch=async(url,options)=>{
 if(String(url).startsWith(origin))return original(url,options);
 assert.ok(String(url).startsWith('https://graph.facebook.com/'));
 const id=randomUUID();sent.push({id,name:JSON.parse(options.body).template.name});return Response.json({messages:[{id}]});
 };
 t.after(async()=>{global.fetch=original;await db.query("UPDATE integration_settings SET config='{}' WHERE scope='platform'")});
 await db.query(`UPDATE integration_settings SET config='{"waBudget":4,"whatsapp":true}' WHERE scope='platform'`);
 await db.query(`INSERT INTO integration_settings VALUES ($1,'{"whatsapp":true}')`,[salon.id]);
 const book=time=>call('/appointments',person.token,'POST',{salonId:salon.id,branchId:'main',stylist,date,time,service:'Cut'});
 const no=await book('09:00');assert.equal(no.status,201);
 assert.equal(sent.length,0);
 assert.equal((await call('/auth/preferences',person.token,'PUT',{whatsapp:true})).status,200);
 const visit=await book('11:00');assert.equal(visit.status,201);
 const wait=async()=>{const svc=app.get(require('../../dist/notifications/notification.service').NotificationService);await Promise.all([...svc.pending]);return svc};
 const svc=await wait();
 await svc.queueForAppointment(await db.getRepository(Appointment).findOneByOrFail({id:visit.body.id}),'appointment.created');await wait();
 const path='/appointments/'+visit.body.id;
 assert.equal((await call(path+'/reschedule',person.token,'PATCH',{date,time:'12:30'})).status,200);await wait();
 assert.equal((await call(path+'/cancel',person.token,'PATCH')).status,200);await wait();
 assert.deepEqual(sent.map(x=>x.name),['booked','rescheduled','cancelled']);
 const webhook='/notifications/whatsapp/webhook';
 const payload={entry:[{changes:[{value:{statuses:[{id:sent[0].id,status:'read'}]}}]}]};
 assert.equal((await call(webhook,null,'POST',payload)).status,401);
 const body=JSON.stringify(payload);
 const result=await fetch(origin+webhook,{method:'POST',body,headers:{'content-type':'application/json','x-hub-signature-256':'sha256='+createHmac('sha256',secret).update(body).digest('hex')}});
 assert.equal(result.status,200);
 const [read]=await db.query('SELECT status FROM notifications WHERE "providerMessageId"=$1',[sent[0].id]);assert.equal(read.status,'Read');
 await Promise.all([book('14:00'),book('15:00')]);await wait();
 assert.ok(sent.length<=4);
 await call('/auth/preferences',person.token,'PUT',{whatsapp:false});
 const count=sent.length;await book('16:00');await wait();assert.equal(sent.length,count);
});

test('Expo tokens are tenant scoped, stale tickets cannot revive a device and receipts retire invalid tokens',async t=>{
 const person=await user('user'),device='ExpoPushToken['+randomUUID()+']';
 const registered=await call('/notifications/mobile/register',person.token,'POST',{deviceType:'android',expoPushToken:device});
 assert.deepEqual(registered.body,{enabled:true});
 const provider=app.get(require('../../dist/notifications/mobile-push.service').MobilePushService);
 const original=global.fetch,ticket=randomUUID();
 global.fetch=async(url,options)=>{
 if(String(url).startsWith(origin))return original(url,options);
 if(String(url).endsWith('/getReceipts'))return Response.json({data:{[ticket]:{status:'error',details:{error:'DeviceNotRegistered'}}}});
 assert.equal(url,'https://exp.host/--/api/v2/push/send');
 const data=JSON.parse(options.body);
 assert.equal(data[0].to,device);
 return Response.json({data:[{status:'ok',id:ticket}]});
 };
 t.after(()=>{global.fetch=original});
 const input={recipientUserIds:[person.id],salonId:salonB.id,notificationType:'appointment.created',title:'New appointment',message:'Open Halo',relatedEntityId:randomUUID()};
 assert.equal((await provider.notifyUsers(input)).sent,1);
 await db.query("UPDATE expo_receipts SET created=now()-interval '20 minutes' WHERE ticket=$1",[ticket]);
 await provider.processReceipts();
 assert.equal((await provider.notifyUsers(input)).sent,0);
 assert.equal((await call('/notifications/user',person.token)).body.length,1);
});
test('parallel cost reservations never exceed an explicit budget',async t=>{
 temporary(t,{WHATSAPP_ENABLED:'true',WHATSAPP_MAX_PAISE:'100',WHATSAPP_ACCESS_TOKEN:'fixture',WHATSAPP_PHONE_NUMBER_ID:'fixture',WHATSAPP_VERIFY_TOKEN:'fixture',WHATSAPP_APP_SECRET:'fixture'});
 const {reserve}=require('../../dist/common/integrations');
 const [{spent}]=await db.query("SELECT coalesce(sum(cost),0)::int spent FROM provider_usage WHERE channel='whatsapp'");
 await db.query('UPDATE integration_settings SET config=$1 WHERE scope=$2',[{whatsapp:true,waBudget:Math.ceil(spent/100)+1},'platform']);
 t.after(()=>db.query("UPDATE integration_settings SET config='{}' WHERE scope='platform'"));
 const results=await Promise.allSettled(Array.from({length:5},()=>reserve(db.manager,'whatsapp')));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
});
test('mock email OTP works only in development, with no external transport',async t=>{
 temporary(t,{NODE_ENV:'development',INTEGRATIONS_MOCK:'true',RENDER:'',EMAIL_OTP_SECRET:randomUUID()});
 const email=randomUUID()+'@example.org';
 const code=(await call('/auth/user/email-code',null,'POST',{email})).body.developmentCode;
 assert.match(code,/^[0-9]{6}$/);
 assert.equal((await call('/auth/user/email-login',null,'POST',{email,code})).status,201);
 process.env.NODE_ENV='production';
 assert.equal(require('../../dist/common/integrations').mock(),false);
});
