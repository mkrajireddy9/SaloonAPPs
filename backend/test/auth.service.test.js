const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcrypt");
const { AuthService } = require("../dist/auth/auth.service.js");
const {
  AdminApprovalStatus,
  UserRole,
} = require("../dist/auth/user.entity.js");

function serviceWith(user) {
  const saved = [];
  const users = {
    findOne: async () => null,
    create: (value) => value,
    save: async (value) => {
      const savedUser = { id: value.id || "user-1", ...value };
      saved.push(savedUser);
      return savedUser;
    },
    query: async () => undefined,
    createQueryBuilder: () => ({
      addSelect: () => ({ where: () => ({ getOne: async () => user }) }),
    }),
  };
  const salons = {
    findOne: async () => ({
      id: "salon-1",
      active: true,
      ownerId: null,
      tenantCode: "salon-owner",
    }),
    create: (value) => value,
    save: async (value) => ({ id: "salon-1", ...value }),
  };
  const jwt = { sign: (payload) => JSON.stringify(payload) };
  return { service: new AuthService(users, salons, jwt), saved, jwt };
}

test("admin registration creates a pending approval request", async () => {
  process.env.ADMIN_INVITE_CODE = "local-admin-code-123456";
  const { service, saved } = serviceWith(null);
  const result = await service.register({
    name: "Owner",
    email: "OWNER@example.com",
    password: "strong-password",
    role: UserRole.ADMIN,
    inviteCode: process.env.ADMIN_INVITE_CODE,
    salonName: "Halo Test Salon",
    salonLocation: "Hyderabad",
  });
  assert.equal(result.pendingApproval, true);
  assert.equal(saved[0].active, false);
  assert.equal(saved[0].salonId, "salon-1");
  assert.equal(saved[0].email, "owner@example.com");
  assert.equal(saved[0].adminApprovalStatus, AdminApprovalStatus.PENDING);
});

test("pending admin cannot log in", async () => {
  const user = {
    id: "user-1",
    email: "owner@example.com",
    passwordHash: await bcrypt.hash("strong-password", 4),
    role: UserRole.ADMIN,
    adminApprovalStatus: AdminApprovalStatus.PENDING,
    active: true,
    emailVerified: true,
  };
  const { service } = serviceWith(user);
  await assert.rejects(
    () => service.login({ email: user.email, password: "strong-password" }),
    /awaiting approval/,
  );
});

test("platform admin cannot log in through the guest workspace", async () => {
  const user = {
    id: "platform-1",
    email: "platform@example.com",
    passwordHash: await bcrypt.hash("strong-password", 4),
    role: UserRole.PLATFORM_ADMIN,
    adminApprovalStatus: AdminApprovalStatus.APPROVED,
    active: true,
    emailVerified: true,
    salonId: null,
  };
  const { service } = serviceWith(user);
  await assert.rejects(
    () =>
      service.login({
        email: user.email,
        password: "strong-password",
        role: UserRole.USER,
      }),
    /different workspace/,
  );
});

test("production rejects development platform-admin refresh tokens", async t => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousTestLogin = process.env.PLATFORM_ADMIN_TEST_LOGIN;
  t.after(() => {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousNodeEnv;
    if (previousTestLogin === undefined) delete process.env.PLATFORM_ADMIN_TEST_LOGIN; else process.env.PLATFORM_ADMIN_TEST_LOGIN = previousTestLogin;
  });
  process.env.NODE_ENV = "production";
  process.env.PLATFORM_ADMIN_TEST_LOGIN = "true";
  const { service, jwt } = serviceWith(null);
  jwt.verify = () => ({ sub: "platform-admin", type: "refresh", platformAdmin: true });
  await assert.rejects(() => service.refresh({ refreshToken: "old-dev-token" }), /Refresh token has been revoked/);
});
