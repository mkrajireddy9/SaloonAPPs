import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { createHash, randomBytes } from "crypto";
import * as bcrypt from "bcrypt";
import { DataSource, EntityManager } from "typeorm";
import { AdminApprovalStatus, User, UserRole } from "../auth/user.entity";
import { AuthService } from "../auth/auth.service";
import { Salon } from "../salon/salon.entity";
import type { AcceptTransfer, SalonClosure } from "./closure.controller";

const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const lock = { mode: "pessimistic_write" as const };

@Injectable()
export class SalonTransferService {
  constructor(private readonly db: DataSource, private readonly auth: AuthService) {}

  private async removeLogin(manager: EntityManager, user: User) {
    for (const table of ["push_subscriptions", "device_push_tokens", "salon_wishlists"])
      await manager.query(`DELETE FROM "${table}" WHERE "userId"=$1`, [user.id]);
    await manager.query('DELETE FROM user_notifications WHERE "recipientUserId"=$1', [user.id]);
    await manager.query('DELETE FROM notifications WHERE "recipientEmail"=$1', [user.email]);
    await manager.query('UPDATE audit_logs SET "actorEmail"=NULL WHERE "actorEmail"=$1', [user.email]);
    await manager.delete(User, user.id);
  }

  async request(dto: SalonClosure) {
    const email = dto.email.trim().toLowerCase();
    if (!await this.auth.limited("salon-close:" + email, 6))
      throw new UnauthorizedException("Please try again later.");
    const owner = await this.db.getRepository(User).createQueryBuilder("u")
      .addSelect("u.passwordHash").where("u.email = :email AND u.role = :role", { email, role: UserRole.ADMIN }).getOne();
    if (!owner || !await bcrypt.compare(dto.password, owner.passwordHash))
      throw new UnauthorizedException("Check your salon email and password.");
    const successor = dto.successor?.trim().toLowerCase();
    const token = randomBytes(32).toString("hex");
    const result = await this.db.transaction(async manager => {
      const user = await manager.getRepository(User).createQueryBuilder("u").addSelect("u.passwordHash")
        .where("u.id = :id", { id: owner.id }).setLock("pessimistic_write").getOne();
      if (!user?.salonId || user.passwordHash !== owner.passwordHash || user.role !== UserRole.ADMIN)
        throw new ConflictException("Account changed. Please try again.");
      const salon = await manager.findOne(Salon, { where: { id: user.salonId }, lock });
      if (!salon) throw new ConflictException("Salon not found.");
      if (dto.action === "withdraw") {
        if (user.active || user.adminApprovalStatus === AdminApprovalStatus.APPROVED || salon.active || salon.ownerId ||
            await manager.countBy(User, { salonId: salon.id }) !== 1)
          throw new ConflictException("Only an unapproved registration can be withdrawn.");
        await this.removeLogin(manager, user);
        await manager.delete(Salon, salon.id);
        return { message: "Registration withdrawn. The pending salon and your login were deleted." };
      }
      if (salon.ownerId !== user.id) throw new ConflictException("Only the current salon owner can manage a transfer.");
      if (dto.action === "cancel-transfer") {
        await manager.query('DELETE FROM salon_transfers WHERE "ownerId"=$1', [user.id]);
        return { message: "Any outstanding invitation has been cancelled. Your login is unchanged." };
      }
      if (!salon.active || !user.active || !user.emailVerified || user.adminApprovalStatus !== AdminApprovalStatus.APPROVED)
        throw new ConflictException("An active, verified salon owner is required.");
      await this.checkRenewals(manager,salon.id);
      if (!successor || successor.endsWith(".local") || successor === email ||
          successor === process.env.PLATFORM_ADMIN_EMAIL?.toLowerCase() || await manager.existsBy(User, { email: successor }))
        throw new BadRequestException("Enter a new owner's reachable email that is not already registered.");
      await manager.query(`INSERT INTO salon_transfers ("ownerId","salonId","nextEmail","tokenHash","expiresAt")
        VALUES ($1,$2,$3,$4,now()+interval '24 hours')
        ON CONFLICT ("ownerId") DO UPDATE SET "nextEmail"=excluded."nextEmail",
        "tokenHash"=excluded."tokenHash","expiresAt"=excluded."expiresAt"`, [user.id, salon.id, successor, digest(token)]);
      return { message: "Invitation sent. Your login will be deleted only after the new owner accepts within 24 hours." };
    });
    if (dto.action === "transfer" && successor) {
      const link = this.auth.webOrigin(UserRole.ADMIN) + "/delete-account#accept=" + token;
      try {
        const sent = await this.auth.sendEmail(successor, "Accept Halo salon ownership",
          `<p>You have been invited to take responsibility for a salon. Confirm the transfer with the current owner before accepting. This link expires in 24 hours.</p><p><a href="${link}">Review ownership transfer</a></p>`);
        if (!sent) throw new Error();
      } catch {
        await this.db.query('DELETE FROM salon_transfers WHERE "tokenHash"=$1', [digest(token)]);
        throw new ServiceUnavailableException("Could not send the invitation. Your account is unchanged.");
      }
    }
    return result;
  }

  private async checkRenewals(manager:EntityManager,salonId:string){
    const active=await manager.query("SELECT 1 FROM shop_autopay WHERE salon=$1 AND state NOT IN ('completed','expired','failed','cancelled')",[salonId]);
    if(active.length)throw new ConflictException("Cancel automatic renewal before transferring ownership. Existing coverage is preserved.");
  }

  async accept(dto: AcceptTransfer) {
    const hash = digest(dto.token);
    const [invite] = await this.db.query('SELECT "ownerId" FROM salon_transfers WHERE "tokenHash"=$1 AND "expiresAt">now()', [hash]);
    if (!invite) throw new BadRequestException("Invalid or expired transfer link.");
    if (dto.name.trim().length < 2) throw new BadRequestException("Enter your name.");
    const passwordHash = await bcrypt.hash(dto.password, 12);
    return this.db.transaction(async manager => {
      const owner = await manager.findOne(User, { where: { id: invite.ownerId }, lock });
      if (!owner?.salonId || !owner.active || owner.role !== UserRole.ADMIN || owner.adminApprovalStatus !== AdminApprovalStatus.APPROVED)
        throw new ConflictException("Ownership changed.");
      const salon = await manager.findOne(Salon, { where: { id: owner.salonId }, lock });
      const [current] = await manager.query('SELECT * FROM salon_transfers WHERE "ownerId"=$1 AND "tokenHash"=$2 AND "expiresAt">now() FOR UPDATE', [owner.id, hash]);
      if (!current || !salon?.active || salon.id !== current.salonId || salon.ownerId !== owner.id)
        throw new ConflictException("This invitation is no longer active.");
      await this.checkRenewals(manager,salon.id);
      if (await manager.existsBy(User, { email: current.nextEmail }))
        throw new ConflictException("This email already has an account.");
      const next = await manager.save(manager.create(User, {
        name: dto.name.trim(), email: current.nextEmail, passwordHash, role: UserRole.ADMIN,
        active: true, emailVerified: true, salonId: salon.id, adminApprovalStatus: AdminApprovalStatus.APPROVED,
      }));
      salon.ownerId = next.id;
      await manager.save(salon);
      await this.removeLogin(manager, owner);
      return { message: "Ownership transferred. Sign in with your new password and salon code " + salon.tenantCode };
    });
  }
}
