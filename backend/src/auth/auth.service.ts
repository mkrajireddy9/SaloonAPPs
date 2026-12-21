import { startTrial, requireFeature } from "../business/limits";
import {
  ConflictException,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { InjectRepository } from "@nestjs/typeorm";
import * as bcrypt from "bcrypt";
import {
  createHash,
  randomBytes,
  randomUUID,
  randomInt,
  createHmac,
} from "crypto";
import { sharedRateLimit } from "../common/rate-limit";
import { Repository } from "typeorm";
import {
  ForgotPasswordDto,
  GoogleLoginDto,
  LoginDto,
  NotificationPreferencesDto,
  RefreshTokenDto,
  RegisterDto,
  RequestUserOtpDto,
  ResetPasswordDto,
  VerifyUserOtpDto,
} from "./auth.dto";
import { AdminApprovalStatus, User, UserRole } from "./user.entity";
import { Salon } from "../salon/salon.entity";

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Salon) private readonly salons: Repository<Salon>,
    private readonly jwt: JwtService,
  ) {}

  async onModuleInit() {
    await this.ensureActivityColumns();
    await this.ensurePlatformAdmin();
  }

  private async ensurePlatformAdmin() {
    const email = process.env.PLATFORM_ADMIN_EMAIL?.toLowerCase().trim();
    const password = process.env.PLATFORM_ADMIN_PASSWORD;
    if (!email || !password) return;
    const existing = await this.users
      .createQueryBuilder("user")
      .addSelect("user.passwordHash")
      .where("user.email = :email", { email })
      .getOne();
    if (existing) {
      if (existing.role !== UserRole.PLATFORM_ADMIN)
        throw new Error(
          "PLATFORM_ADMIN_EMAIL belongs to a non-platform account",
        );
      return;
    }
    await this.users.save(
      this.users.create({
        name: "Platform Administrator",
        email,
        passwordHash: await bcrypt.hash(password, 12),
        role: UserRole.PLATFORM_ADMIN,
        adminApprovalStatus: AdminApprovalStatus.APPROVED,
        salonId: null,
        refreshTokenHash: null,
        emailVerified: true,
        active: true,
      }),
    );
  }

  private async ensureActivityColumns() {
    await this.users.query(
      `ALTER TABLE "salons" ADD COLUMN IF NOT EXISTS "tenantCode" varchar`,
    );
    await this.users.query(
      `UPDATE "salons" SET "tenantCode" = 'salon-' || replace(left("id"::text, 8), '-', '') WHERE "tenantCode" IS NULL`,
    );
    await this.users.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_salons_tenantCode" ON "salons" ("tenantCode")`,
    );
    await this.users.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "active" boolean NOT NULL DEFAULT true`,
    );
    await this.users.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP WITH TIME ZONE`,
    );
    await this.users.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastLoginAt" TIMESTAMP WITH TIME ZONE`,
    );
    await this.users.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "lastLogoutAt" TIMESTAMP WITH TIME ZONE`,
    );
    await this.users.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_users_phone" ON "users" ("phone") WHERE "phone" IS NOT NULL`,
    );
  }

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase().trim();
    if (email.endsWith("@users.halo.local"))
      throw new ConflictException("Use a reachable email address");
    if (!(await this.limited(`register:${email}`, 5)))
      throw new UnauthorizedException(
        "Too many registration attempts. Try again later.",
      );
    if (await this.users.findOne({ where: { email } }))
      throw new ConflictException("An account with this email already exists");
    const role = dto.role || UserRole.USER;
    const approval =
      role === UserRole.ADMIN
        ? AdminApprovalStatus.PENDING
        : AdminApprovalStatus.NOT_REQUIRED;
    let tenantSalon: Salon | null = null;
    if (role === UserRole.ADMIN) {
      if (!dto.salonName?.trim() || !dto.salonLocation?.trim())
        throw new UnauthorizedException(
          "Salon name and location are required for admin access requests",
        );
      tenantSalon = await this.salons.save(
        this.salons.create({
          name: dto.salonName.trim(),
          location: dto.salonLocation.trim(),
          tenantCode: this.tenantCode(dto.salonName),
          active: false,
          ownerId: null,
          services: [],
          stylists: [],
          serviceDetails: [],
          products: [],
          stylistSchedules: {},
          stylistProfiles: {},
          branches: [],
          openingHours: { open: "09:00", close: "19:00" },
          closedDays: [],
        }),
      );
    }
    const user = await this.users.save(
      this.users.create({
        name: dto.name.trim(),
        email,
        passwordHash: await bcrypt.hash(dto.password, 12),
        role,
        adminApprovalStatus: approval,
        salonId: tenantSalon?.id || null,
        refreshTokenHash: null,
        emailVerified: false,
        active: role !== UserRole.ADMIN,
      }),
    );
    await this.issueEmailVerification(user);
    if (role === UserRole.ADMIN) {
      const platformEmail =
        process.env.PLATFORM_ADMIN_EMAIL?.toLowerCase().trim();
      if (platformEmail) {
        try {
          await this.sendEmail(
            platformEmail,
            "New Halo salon admin access request",
            `<p><strong>${dto.name.trim()}</strong> requested admin access for <strong>${tenantSalon!.name}</strong>.</p><p>Review the request in Platform administration before access is enabled.</p>`,
          );
        } catch {
          this.logger.warn(
            `Admin request notification could not be sent for ${email}`,
          );
        }
      }
      return {
        pendingApproval: true,
        message:
          "Check your email to verify your address. After approval we will email your salon code. You need both to sign in.",
      };
    }
    return this.issueToken(user);
  }

  async login(dto: LoginDto, device?: string) {
    const email = dto.email.toLowerCase().trim();
    if (!(await this.limited(`login:${email}`, 10)))
      throw new UnauthorizedException(
        "Too many login attempts. Try again later.",
      );
    if (
      process.env.NODE_ENV !== "production" &&
      process.env.DEV_ADMIN_LOGIN_ENABLED === "true" &&
      dto.role === UserRole.ADMIN &&
      email ===
        (process.env.DEV_ADMIN_EMAIL || "test@example.com")
          .toLowerCase()
          .trim() &&
      dto.password === (process.env.DEV_ADMIN_PASSWORD || "test")
    ) {
      const tenantCode = (
        dto.tenantCode ||
        process.env.DEV_ADMIN_TENANT_CODE ||
        "test"
      )
        .trim()
        .toLowerCase();
      const salon = await this.salons.findOne({
        where: { tenantCode, active: true },
      });
      if (!salon)
        throw new UnauthorizedException(
          "Development test salon was not found or is inactive",
        );
      let devUser = await this.users.findOne({ where: { email } });
      if (!devUser) {
        devUser = await this.users.save(
          this.users.create({
            name: "Development Admin",
            email,
            passwordHash: await bcrypt.hash(
              process.env.DEV_ADMIN_PASSWORD || "test",
              12,
            ),
            role: UserRole.ADMIN,
            adminApprovalStatus: AdminApprovalStatus.APPROVED,
            salonId: salon.id,
            refreshTokenHash: null,
            emailVerified: true,
            active: true,
          }),
        );
      }
      return this.issueToken(devUser);
    }
    if (
      dto.role === UserRole.PLATFORM_ADMIN &&
      process.env.NODE_ENV !== "production" &&
      process.env.PLATFORM_ADMIN_TEST_LOGIN === "true" &&
      email === process.env.PLATFORM_ADMIN_EMAIL?.toLowerCase().trim() &&
      dto.password === process.env.PLATFORM_ADMIN_PASSWORD
    )
      return this.issueToken(this.platformAdminUser(), false, true);
    const user = await this.users
      .createQueryBuilder("user")
      .addSelect("user.passwordHash")
      .where("user.email = :email", { email })
      .getOne();
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash)))
      throw new UnauthorizedException("Invalid email or password");
    if (dto.role && dto.role !== user.role)
      throw new UnauthorizedException(
        "This account belongs to a different workspace. Use the app for your account type.",
      );
    if (!user.active)
      throw new UnauthorizedException("This account has been deactivated");
    if (
      user.role === UserRole.ADMIN &&
      user.adminApprovalStatus !== AdminApprovalStatus.APPROVED
    )
      throw new UnauthorizedException(
        user.adminApprovalStatus === AdminApprovalStatus.REJECTED
          ? "Your admin registration was rejected."
          : "Your admin registration is awaiting approval.",
      );
    if (user.role === UserRole.ADMIN) {
      const salon = await this.assertTenant(
        user.salonId,
        dto.tenantCode,
        false,
      );
      if (!salon.active)
        throw new UnauthorizedException("This salon tenant is inactive");
    }
    if (process.env.NODE_ENV === "production" && !user.emailVerified)
      throw new UnauthorizedException(
        "Please verify your email before signing in",
      );
    if (user.role !== UserRole.USER && this.requireOtp()) {
      if (!user.emailVerified)
        throw new UnauthorizedException("Verify your email first");
      const digest = (code: string) =>
        createHmac("sha256", process.env.JWT_SECRET || "development-only")
          .update(user.id + ":" + code)
          .digest("hex");
      if (!dto.loginCode) {
        if (!(await this.limited("second:" + user.id, 3)))
          throw new UnauthorizedException("Too many codes. Please wait.");
        const code = String(randomInt(100000, 1000000));
        await this.users.query(
          `INSERT INTO halo_challenges VALUES($1,$2,now()+interval '5 minutes',0)
        ON CONFLICT(account) DO UPDATE SET digest=excluded.digest,expires=excluded.expires,tries=0`,
          [user.id, digest(code)],
        );
        if (
          !(await this.sendEmail(
            user.email,
            "Halo sign-in code",
            "<p>Your sign-in code is <b>" +
              code +
              "</b>. It expires in five minutes. Do not share it.</p>",
          ))
        )
          throw new UnauthorizedException(
            "Administrator email delivery is unavailable",
          );
        return { secondStep: true };
      }
      const valid = await this.users.manager.transaction(async (m) => {
        const [row] = await m.query(
          "SELECT digest FROM halo_challenges WHERE account=$1 AND expires>now() AND tries<5 FOR UPDATE",
          [user.id],
        );
        if (!row) return false;
        if (row.digest !== digest(dto.loginCode!)) {
          await m.query(
            "UPDATE halo_challenges SET tries=tries+1 WHERE account=$1",
            [user.id],
          );
          return false;
        }
        await m.query("DELETE FROM halo_challenges WHERE account=$1", [
          user.id,
        ]);
        return true;
      });
      if (!valid)
        throw new UnauthorizedException("Incorrect or expired sign-in code");
    }
    return this.issueToken(user, true, false, device);
  }
  private requireOtp() {
    return process.env.ADMIN_2FA_ENABLED === "true";
  }
  async requestUserOtp(dto: RequestUserOtpDto) {
    const phone = this.normalizePhone(dto.phone);
    if (
      !this.fixedOtpEnabled(phone) &&
      !(await this.limited(`user-otp-request:${phone}`, 5))
    )
      throw new UnauthorizedException(
        "Too many OTP requests. Try again later.",
      );
    await this.twilioStartVerification(phone);
    return {
      message: "If the number is eligible, a login code has been sent.",
    };
  }

  async verifyPhoneOwnership(dto: VerifyUserOtpDto) {
    const phone = this.normalizePhone(dto.phone);
    if (!(await this.limited(`user-otp-verify:${phone}`, 10)))
      throw new UnauthorizedException(
        "Too many login code attempts. Request a new code later.",
      );
    const approved = await this.twilioCheckVerification(phone, dto.code);
    if (!approved)
      throw new UnauthorizedException("Invalid or expired login code");
    const email = `phone-${this.hashToken(phone).slice(0, 32)}@users.halo.local`;
    // Profile contact numbers on email accounts are not verified login identities.
    const user = await this.users.findOneBy({ email });
    if (
      user &&
      (user.role !== UserRole.USER || user.phone !== phone || !user.active)
    )
      throw new UnauthorizedException("This mobile account is unavailable");
    return { phone, email, user };
  }

  async verifyUserOtp(dto: VerifyUserOtpDto, device?: string) {
    const { phone, email, user } = await this.verifyPhoneOwnership(dto);
    const savedUser =
      user ||
      this.users.create({
        name: "Halo guest",
        email,
        passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 12),
        role: UserRole.USER,
        adminApprovalStatus: AdminApprovalStatus.NOT_REQUIRED,
        salonId: null,
        phone,
        refreshTokenHash: null,
        emailVerified: false,
        active: true,
      });
    savedUser.phone = phone;
    savedUser.emailVerified = true;
    await this.users.save(savedUser);
    return this.issueToken(savedUser, true, false, device);
  }

  private normalizePhone(value: string) {
    const phone = value.replace(/[\s().-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(phone))
      throw new UnauthorizedException(
        "Enter a valid phone number with country code, e.g. +919876543210",
      );
    return phone;
  }

  private async twilioStartVerification(phone: string) {
    if (this.fixedOtpEnabled(phone)) return;
    const response = await fetch(
      `https://verify.twilio.com/v2/Services/${this.twilioConfig().serviceSid}/Verifications`,
      {
        method: "POST",
        headers: this.twilioHeaders(),
        body: new URLSearchParams({ to: phone, channel: "sms" }),
      },
    );
    if (!response.ok) {
      this.logger.error(
        `Twilio verification request failed with status ${response.status}`,
      );
      throw new UnauthorizedException(
        "Unable to send SMS code. Please try again.",
      );
    }
  }

  private async twilioCheckVerification(phone: string, code: string) {
    if (this.fixedOtpEnabled(phone))
      return code === (process.env.SMS_FIXED_OTP || "123456");
    if (!/^\d{4,10}$/.test(code)) return false;
    const response = await fetch(
      `https://verify.twilio.com/v2/Services/${this.twilioConfig().serviceSid}/VerificationCheck`,
      {
        method: "POST",
        headers: this.twilioHeaders(),
        body: new URLSearchParams({ to: phone, code }),
      },
    );
    if (!response.ok) return false;
    const body = (await response.json()) as { status?: string };
    return body.status === "approved";
  }

  private twilioConfig() {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const serviceSid = process.env.TWILIO_VERIFY_SERVICE_SID;
    if (!accountSid || !authToken || !serviceSid)
      throw new UnauthorizedException("SMS login is not configured yet");
    return { accountSid, authToken, serviceSid };
  }

  private fixedOtpEnabled(phone: string) {
    const testPhone = process.env.SMS_FIXED_OTP_PHONE;
    return (
      process.env.NODE_ENV !== "production" &&
      process.env.SMS_FIXED_OTP_ENABLED === "true" &&
      (testPhone === undefined || testPhone === phone)
    );
  }

  private twilioHeaders() {
    const { accountSid, authToken } = this.twilioConfig();
    return {
      authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    };
  }

  async checkAI(id: string) {
    await requireFeature(this.users.manager, id, "ai");
  }
  async validateAccessSession(payload: {
    sid?: string;
    sub?: string;
    role?: UserRole;
    salonId?: string | null;
    platformAdmin?: boolean;
  }) {
    if (payload.sub === "platform-admin") {
      if (
        process.env.NODE_ENV === "production" ||
        payload.platformAdmin !== true
      )
        throw new UnauthorizedException("Platform session is invalid");
      return;
    }
    if (
      !payload.sid ||
      !(
        await this.users.query(
          "SELECT 1 FROM halo_devices WHERE id=$1 AND account=$2 AND expires>now()",
          [payload.sid, payload.sub],
        )
      ).length
    )
      throw new UnauthorizedException("Sign in again");
    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user || !user.active)
      throw new UnauthorizedException("This account has been deactivated");
    if (
      user.role !== payload.role ||
      user.salonId !== (payload.salonId || null)
    )
      throw new UnauthorizedException("This session is no longer valid");
    if (user.role === UserRole.ADMIN) {
      if (!user.salonId)
        throw new UnauthorizedException("This admin has no assigned salon");
      const salon = await this.salons.findOne({ where: { id: user.salonId } });
      if (!salon?.active)
        throw new UnauthorizedException("This salon tenant is inactive");
    }
  }

  async googleLogin(dto: GoogleLoginDto) {
    const clientIds = (
      process.env.GOOGLE_CLIENT_IDS ||
      process.env.GOOGLE_CLIENT_ID ||
      ""
    )
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    if (!clientIds.length)
      throw new UnauthorizedException("Google sign-in is not configured yet");
    let payload: {
      aud?: string;
      iss?: string;
      exp?: number | string;
      email?: string;
      email_verified?: boolean | string;
      name?: string;
    };
    try {
      const response = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(dto.credential)}`,
      );
      if (!response.ok) throw new Error("Google token rejected");
      payload = (await response.json()) as typeof payload;
    } catch {
      throw new UnauthorizedException(
        "Google sign-in could not be verified. Please try again.",
      );
    }
    const expiresAt = Number(payload.exp);
    if (
      !clientIds.includes(payload.aud || "") ||
      !["accounts.google.com", "https://accounts.google.com"].includes(
        payload.iss || "",
      ) ||
      !payload.email ||
      !["true", true].includes(payload.email_verified as string | boolean) ||
      !Number.isFinite(expiresAt) ||
      expiresAt * 1000 <= Date.now()
    )
      throw new UnauthorizedException(
        "Google sign-in could not be verified. Please try again.",
      );
    const email = payload.email.toLowerCase().trim();
    const requestedAdmin = dto.role === UserRole.ADMIN;
    if (requestedAdmin && !dto.tenantCode?.trim())
      throw new UnauthorizedException(
        "A salon tenant code is required for admin registration",
      );
    const tenantSalon = requestedAdmin
      ? await this.salons.findOne({
          where: { tenantCode: dto.tenantCode!.trim().toLowerCase() },
        })
      : null;
    if (requestedAdmin && (!tenantSalon || tenantSalon.active === false))
      throw new UnauthorizedException("Invalid or inactive salon tenant code");
    let user = await this.users
      .createQueryBuilder("user")
      .addSelect("user.passwordHash")
      .where("user.email = :email", { email })
      .getOne();
    if (
      requestedAdmin &&
      tenantSalon!.ownerId &&
      tenantSalon!.ownerId !== user?.id
    )
      throw new ConflictException("This salon already has an assigned admin");
    if (
      user &&
      dto.role &&
      user.role !== dto.role &&
      !(dto.role === UserRole.ADMIN && user.role === UserRole.USER)
    )
      throw new UnauthorizedException(
        `This Google account is registered as ${user.role === UserRole.ADMIN ? "admin" : "guest"}. Select the matching workspace.`,
      );
    if (!user) {
      const role = requestedAdmin ? UserRole.ADMIN : UserRole.USER;
      user = await this.users.save(
        this.users.create({
          name: payload.name?.trim() || email.split("@")[0],
          email,
          passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 12),
          role,
          adminApprovalStatus: requestedAdmin
            ? AdminApprovalStatus.PENDING
            : AdminApprovalStatus.NOT_REQUIRED,
          salonId: requestedAdmin ? tenantSalon!.id : null,
          refreshTokenHash: null,
          emailVerified: true,
        }),
      );
      if (requestedAdmin) {
        tenantSalon!.ownerId = user.id;
        await this.salons.save(tenantSalon!);
        user = await this.users.save(user);
      }
    }
    if (user && requestedAdmin && user.role === UserRole.USER) {
      user.role = UserRole.ADMIN;
      user.adminApprovalStatus = AdminApprovalStatus.PENDING;
      user.salonId = tenantSalon!.id;
      tenantSalon!.ownerId = user.id;
      await this.salons.save(tenantSalon!);
      user = await this.users.save(user);
    }
    if (!user.active)
      throw new UnauthorizedException("This account has been deactivated");
    if (user.role === UserRole.ADMIN) {
      if (user.adminApprovalStatus !== AdminApprovalStatus.APPROVED)
        return {
          pendingApproval: true,
          message:
            "Your admin registration is awaiting approval from an existing administrator.",
        };
      const salon = await this.assertTenant(user.salonId, dto.tenantCode);
      if (!salon.active)
        throw new UnauthorizedException("This salon tenant is inactive");
    }
    if (user.role !== UserRole.USER && this.requireOtp())
      throw new UnauthorizedException(
        "Use email and password to complete administrator verification",
      );
    return this.issueToken(user);
  }

  private tenantCode(name: string) {
    return `${
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 24) || "salon"
    }-${randomBytes(3).toString("hex")}`;
  }
  private async assertTenant(
    salonId: string | null,
    tenantCode?: string,
    requireCode = true,
  ) {
    if (!salonId)
      throw new UnauthorizedException("This admin has no salon assigned");
    const salon = await this.salons.findOne({ where: { id: salonId } });
    if (!salon) throw new UnauthorizedException("Salon tenant not found");
    if (requireCode && !tenantCode?.trim())
      throw new UnauthorizedException("Enter your salon tenant code");
    if (
      tenantCode?.trim() &&
      salon.tenantCode !== tenantCode.trim().toLowerCase()
    )
      throw new UnauthorizedException("Invalid salon tenant code");
    return salon;
  }

  private hashToken(token: string) {
    return createHash("sha256").update(token).digest("hex");
  }
  async limited(key: string, max = 5) {
    if (process.env.NODE_ENV === "production") {
      const result = await sharedRateLimit(
        (sql, parameters) => this.users.query(sql, parameters),
        `auth:${key}`,
        max,
        15 * 60 * 1000,
      );
      return result.allowed;
    }
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    if (this.rateLimits.size > 1000)
      for (const [key, bucket] of this.rateLimits)
        if (now - bucket.startedAt >= windowMs) this.rateLimits.delete(key);
    const bucket =
      this.rateLimits.get(key) &&
      now - this.rateLimits.get(key)!.startedAt < windowMs
        ? this.rateLimits.get(key)!
        : { startedAt: now, count: 0 };
    bucket.count += 1;
    this.rateLimits.set(key, bucket);
    return bucket.count <= max;
  }
  private rateLimits = new Map<string, { startedAt: number; count: number }>();
  async sendEmail(to: string, subject: string, html: string) {
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return false;
    const response = await fetch("https://api.resend.com/emails", {
      signal: AbortSignal.timeout(12000),
      method: "POST",
      headers: {
        authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [to],
        subject,
        html,
      }),
    });
    if (!response.ok) {
      const providerBody = await response.text();
      this.logger.error(
        `Resend rejected email: status=${response.status} body=${providerBody.slice(0, 300)}`,
      );
      throw new Error(`Email provider returned ${response.status}`);
    }
    return true;
  }
  webOrigin(role: UserRole) {
    const origin =
      role === UserRole.PLATFORM_ADMIN
        ? process.env.PLATFORM_ADMIN_WEB_URL
        : role === UserRole.ADMIN
          ? process.env.SALON_ADMIN_WEB_URL
          : process.env.CUSTOMER_WEB_URL;
    return (
      origin ||
      process.env.FRONTEND_URL ||
      "http://localhost:5173"
    ).replace(/\/+$/, "");
  }
  private async issueEmailVerification(user: User) {
    const token = randomBytes(32).toString("hex");
    user.emailVerificationTokenHash = this.hashToken(token);
    user.emailVerificationExpiresAt = new Date(
      Date.now() + 24 * 60 * 60 * 1000,
    );
    await this.users.save(user);
    const url = `${this.webOrigin(user.role)}/verify-email?token=${token}`;
    if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
      try {
        await this.sendEmail(
          user.email,
          "Verify your Halo Salon email",
          `<p>Verify your email to activate your account.</p><p><a href="${url}">Verify email</a></p>`,
        );
      } catch {
        this.logger.warn(
          `Verification email could not be sent to ${user.email}`,
        ); /* account creation remains successful; verification can be resent */
      }
    }
  }
  async forgotPassword(dto: ForgotPasswordDto, ip = "unknown") {
    const email = dto.email.toLowerCase().trim();
    if (!(await this.limited(`reset:${ip}:${email}`)))
      return {
        message: "If an account exists, reset instructions have been sent.",
      };
    const user = await this.users
      .createQueryBuilder("user")
      .addSelect(["user.passwordResetTokenHash", "user.passwordResetExpiresAt"])
      .where("lower(user.email) = lower(:email)", { email })
      .getOne();
    if (user) {
      const token = randomBytes(32).toString("hex");
      user.passwordResetTokenHash = this.hashToken(token);
      user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await this.users.save(user);
      const url = `${this.webOrigin(user.role)}/reset-password?token=${token}`;
      if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) {
        try {
          await this.sendEmail(
            user.email,
            "Reset your Halo Salon password",
            `<p>Reset your password within 30 minutes.</p><p><a href="${url}">Reset password</a></p>`,
          );
        } catch {
          /* generic response prevents account enumeration */
        }
      }
    }
    return {
      message: "If an account exists, reset instructions have been sent.",
    };
  }
  async resetPassword(dto: ResetPasswordDto) {
    const hash = this.hashToken(dto.token);
    const user = await this.users
      .createQueryBuilder("user")
      .addSelect(["user.passwordResetTokenHash", "user.passwordResetExpiresAt"])
      .where("user.passwordResetTokenHash = :hash", { hash })
      .getOne();
    if (
      !user ||
      !user.passwordResetExpiresAt ||
      user.passwordResetExpiresAt < new Date()
    )
      throw new UnauthorizedException("Invalid or expired reset token");
    user.passwordHash = await bcrypt.hash(dto.password, 12);
    user.refreshTokenHash = null;
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    await this.users.manager.transaction(async (manager) => {
      await manager.save(user);
      await manager.query('DELETE FROM salon_transfers WHERE "ownerId"=$1', [
        user.id,
      ]);
    });
    return { message: "Password reset successfully" };
  }
  async resendVerification(dto: ForgotPasswordDto, ip = "unknown") {
    const email = dto.email.toLowerCase().trim();
    if (await this.limited(`verify:${ip}:${email}`)) {
      const user = await this.users.findOne({ where: { email } });
      if (user && !user.emailVerified) await this.issueEmailVerification(user);
      if (
        user?.active &&
        user.emailVerified &&
        user.role === UserRole.ADMIN &&
        user.salonId
      ) {
        const salon = await this.salons.findOneBy({
          id: user.salonId,
          active: true,
        });
        if (salon?.ownerId === user.id) await this.emailSalonCode(user, salon);
      }
    }
    return {
      message:
        "If the account is eligible, check your email for verification instructions or your salon code.",
    };
  }
  async verifyEmail(token: string) {
    const hash = this.hashToken(token);
    const user = await this.users
      .createQueryBuilder("user")
      .addSelect([
        "user.emailVerificationTokenHash",
        "user.emailVerificationExpiresAt",
      ])
      .where("user.emailVerificationTokenHash = :hash", { hash })
      .getOne();
    if (
      !user ||
      !user.emailVerificationExpiresAt ||
      user.emailVerificationExpiresAt < new Date()
    )
      throw new UnauthorizedException("Invalid or expired verification token");
    user.emailVerified = true;
    user.emailVerificationTokenHash = null;
    user.emailVerificationExpiresAt = null;
    await this.users.save(user);
    return { message: "Email verified successfully" };
  }

  async refresh(dto: RefreshTokenDto) {
    let payload: {
      sid?: string;
      sub?: string;
      role?: UserRole;
      type?: string;
      platformAdmin?: boolean;
    };
    try {
      payload = this.jwt.verify(dto.refreshToken);
    } catch {
      throw new UnauthorizedException("Invalid or expired refresh token");
    }
    if (payload.type !== "refresh" || !payload.sub)
      throw new UnauthorizedException("Invalid refresh token");
    if (
      payload.platformAdmin === true &&
      process.env.NODE_ENV !== "production" &&
      process.env.PLATFORM_ADMIN_TEST_LOGIN === "true"
    )
      return this.issueToken(this.platformAdminUser(), false, true);
    if (!payload.sid)
      throw new UnauthorizedException("Refresh token has been revoked");
    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user) throw new UnauthorizedException();
    await this.validateAccessSession({
      sub: user.id,
      role: user.role,
      salonId: user.salonId,
      sid: payload.sid,
    });
    return this.issueToken(
      user,
      true,
      false,
      undefined,
      payload.sid,
      this.hashToken(dto.refreshToken),
    );
  }

  async devices(id: string, sid: string) {
    return this.users.query(
      "SELECT id,device,seen,expires,id=$2 AS current FROM halo_devices WHERE account=$1 AND expires>now() ORDER BY seen DESC",
      [id, sid],
    );
  }
  async logout(userId: string, sid?: string) {
    if (userId !== "platform-admin") {
      await this.users.query(
        "DELETE FROM halo_devices WHERE account=$1 AND ($2::uuid IS NULL OR id=$2)",
        [userId, sid || null],
      );
      await this.users.update(userId, {
        refreshTokenHash: null,
        lastLogoutAt: new Date(),
      });
    }
    return { success: true };
  }
  async heartbeat(userId: string) {
    if (userId === "platform-admin") return { success: true };
    await this.users.update(userId, { lastSeenAt: new Date() });
    return { success: true };
  }

  async setActive(id: string, active: boolean, salonId?: string) {
    const user = await this.users.findOne({
      where: { id, role: UserRole.USER, ...(salonId ? { salonId } : {}) },
    });
    if (!user) throw new UnauthorizedException("User not found");
    user.active = active;
    return this.users.save(user);
  }

  async listAdminRequests() {
    const users = await this.users.find({
      where: [
        {
          role: UserRole.ADMIN,
          adminApprovalStatus: AdminApprovalStatus.PENDING,
        },
        {
          role: UserRole.ADMIN,
          adminApprovalStatus: AdminApprovalStatus.REJECTED,
        },
      ],
      select: [
        "id",
        "name",
        "email",
        "adminApprovalStatus",
        "salonId",
        "emailVerified",
        "createdAt",
      ],
      order: { createdAt: "DESC" },
    });
    return Promise.all(
      users.map(async (user) => {
        const salon = user.salonId
          ? await this.salons.findOne({ where: { id: user.salonId } })
          : null;
        return {
          ...user,
          salon: salon
            ? {
                id: salon.id,
                name: salon.name,
                location: salon.location,
                tenantCode: salon.tenantCode,
              }
            : null,
        };
      }),
    );
  }

  async approveAdmin(id: string, approved: boolean) {
    const { saved, salon } = await this.users.manager.transaction(
      async (manager) => {
        const lock = { mode: "pessimistic_write" as const };
        const user = await manager.findOne(User, {
          where: { id, role: UserRole.ADMIN },
          lock,
        });
        if (!user?.salonId)
          throw new UnauthorizedException("Admin registration not found");
        const salon = await manager.findOne(Salon, {
          where: { id: user.salonId },
          lock,
        });
        if (
          !salon ||
          salon.ownerId ||
          user.adminApprovalStatus === AdminApprovalStatus.APPROVED
        )
          throw new ConflictException(
            "This request is no longer awaiting approval",
          );
        user.adminApprovalStatus = approved
          ? AdminApprovalStatus.APPROVED
          : AdminApprovalStatus.REJECTED;
        user.active = approved;
        salon.active = approved;
        if (approved) {
          salon.ownerId = user.id;
          await startTrial(manager, salon.id, user.id);
        }
        await manager.save(salon);
        return { saved: await manager.save(user), salon };
      },
    );
    if (approved) await this.emailSalonCode(saved, salon);
    return saved;
  }

  private async emailSalonCode(owner: User, salon: Salon) {
    try {
      await this.sendEmail(
        owner.email,
        "Your Halo salon code",
        `<p>Your salon has been approved. Your salon code is <strong>${salon.tenantCode}</strong>.</p><p>Verify your email, then <a href="${this.webOrigin(UserRole.ADMIN)}">sign in</a> with this code, email and password.</p>`,
      );
    } catch {
      this.logger.warn(
        "Unable to send salon code. The owner can request another email.",
      );
    }
  }

  async getNotificationPreferences(email: string) {
    const user = await this.users.findOne({ where: { email } });
    return (
      user?.notificationPreferences || {
        email: true,
        push: true,
        whatsapp: true,
        appointmentReminders: true,
      }
    );
  }

  async updateNotificationPreferences(
    email: string,
    dto: NotificationPreferencesDto,
  ) {
    const user = await this.users.findOne({ where: { email } });
    if (
      !user &&
      email.toLowerCase().trim() ===
        process.env.PLATFORM_ADMIN_EMAIL?.toLowerCase().trim()
    )
      return {
        email: true,
        push: true,
        whatsapp: true,
        appointmentReminders: true,
        ...dto,
      };
    if (!user) throw new UnauthorizedException("User not found");
    user.notificationPreferences = {
      ...{
        email: true,
        push: true,
        whatsapp: true,
        appointmentReminders: true,
      },
      ...user.notificationPreferences,
      ...dto,
    };
    if (!user.notificationPreferences.whatsapp)
      user.notificationPreferences.rebooking = false;
    await this.users.save(user);
    return user.notificationPreferences;
  }

  private platformAdminUser() {
    return {
      id: "platform-admin",
      name: "Platform Administrator",
      email: process.env.PLATFORM_ADMIN_EMAIL || "platform-admin@halo.local",
      role: UserRole.PLATFORM_ADMIN,
      salonId: null,
      active: true,
      adminApprovalStatus: AdminApprovalStatus.APPROVED,
    } as User;
  }

  async issueToken(
    user: User,
    persist = true,
    platformAdmin = false,
    device = "Halo",
    sid = randomUUID() as string,
    previous?: string,
  ) {
    const payload = {
      sid,
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      salonId: user.salonId,
      platformAdmin,
      type: "access",
    };
    const accessToken = this.jwt.sign(payload, { expiresIn: "15m" });
    const refreshToken = this.jwt.sign(
      {
        sid,
        sub: user.id,
        role: user.role,
        platformAdmin,
        type: "refresh",
        jti: randomBytes(16).toString("hex"),
      },
      { expiresIn: "30d" },
    );
    if (persist) {
      const digest = this.hashToken(refreshToken);
      if (previous) {
        const [row] = await this.users.query(
          `WITH rotated AS (UPDATE halo_devices SET digest=$3,seen=now(),expires=now()+interval '30 days' WHERE id=$1 AND account=$2 AND digest=$4 AND expires>now() RETURNING id) SELECT id FROM rotated`,
          [sid, user.id, digest, previous],
        );
        if (!row)
          throw new UnauthorizedException("Refresh token has been revoked");
      } else {
        await this.users.query(
          "DELETE FROM halo_devices WHERE account=$1 AND expires<=now()",
          [user.id],
        );
        await this.users.query(
          `INSERT INTO halo_devices(id,account,device,digest,expires) VALUES($1,$2,$3,$4,now()+interval '30 days')`,
          [sid, user.id, device.slice(0, 180), digest],
        );
        await this.users.update(user.id, {
          lastLoginAt: new Date(),
          lastSeenAt: new Date(),
        });
      }
    }
    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        platformAdmin,
      },
    };
  }
}
