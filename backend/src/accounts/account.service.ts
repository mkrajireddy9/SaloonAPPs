import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { DataSource } from "typeorm";
import { promises as fs } from "fs";
import { resolve, sep } from "path";
import { randomUUID } from "crypto";
import { CloudinaryService } from "../media/cloudinary.service";
import { UserRole } from "../auth/user.entity";

@Injectable()
export class AccountService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AccountService.name);
  private timer?: NodeJS.Timeout;
  private cleaning = false;
  constructor(private readonly db: DataSource, private readonly cloudinary: CloudinaryService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.cleanupMedia(), 60_000);
    this.timer.unref();
    void this.cleanupMedia();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async deleteAccount(userId: string, email: string, confirmation: string, verifiedPhone?: string) {
    if (confirmation !== "DELETE") throw new BadRequestException("Type DELETE to confirm account deletion");
    await this.db.transaction(async manager => {
      const [user] = await manager.query(`SELECT "id", "email", "role", "phone" FROM "users" WHERE "id" = $1 FOR UPDATE`, [userId]);
      if (!user) throw new NotFoundException("Account not found");
      if (user.role !== UserRole.USER) throw new ForbiddenException("Salon and platform administrators must transfer their responsibilities before requesting account deletion");
      if (user.email.endsWith("@users.halo.local") && (!verifiedPhone || verifiedPhone !== user.phone))
        throw new ForbiddenException("Confirm deletion with a new mobile code");
      if (user.email !== email.toLowerCase().trim()) throw new BadRequestException("Enter your account email to confirm deletion");
      const [running] = await manager.query(`SELECT 1 FROM "ai_generation_jobs" WHERE "ownerEmail" = $1 AND "status" IN ('queued', 'generating') LIMIT 1`, [user.email]);
      if (running) throw new ConflictException("Wait for your current AI image request to finish before deleting your account");
      // The outbox survives a process crash or a temporary storage-provider outage.
      await manager.query(`INSERT INTO "media_deletion_tasks" ("storageProvider", "storagePath", "publicId") SELECT "storageProvider", "storagePath", "publicId" FROM "media_assets" WHERE "ownerEmail" = $1`, [user.email]);
      await manager.query(`DELETE FROM "ai_style_recommendations" WHERE "sessionId" IN (SELECT "id" FROM "ai_style_sessions" WHERE "ownerEmail" = $1)`, [user.email]);
      for (const table of ["ai_generation_jobs", "ai_usage_logs", "ai_style_sessions", "media_assets", "passports"])
        await manager.query(`DELETE FROM "${table}" WHERE "ownerEmail" = $1`, [user.email]);
      for (const table of ["push_subscriptions", "device_push_tokens", "salon_wishlists"])
        await manager.query(`DELETE FROM "${table}" WHERE "userId" = $1`, [userId]);
      await manager.query(`DELETE FROM "user_notifications" WHERE "recipientUserId" = $1`, [userId]);
      await manager.query("DELETE FROM halo_cases WHERE sender=$1 AND subject='Support'",[user.email])
      await manager.query(`DELETE FROM "notifications" WHERE "recipientEmail" = $1`, [user.email]);
      await manager.query(`DELETE FROM "reviews" WHERE "guestEmail" = $1`, [user.email]);
      await manager.query(`DELETE FROM "referrals" WHERE "referrerId" = $1 OR "referredId" = $1`, [userId]);
      // Keep non-identifying booking and accounting records without linking a future
      // account using the same email to the deleted account's history.
      const anonymousEmail = `deleted-${randomUUID()}@deleted.invalid`;
      await manager.query(`UPDATE "appointments" SET "guestEmail" = $2, "guestName" = 'Deleted customer', "guestPhone" = '', "notes" = '', "customerId" = NULL, "status" = CASE WHEN "status" IN ('Requested', 'Confirmed') THEN 'Cancelled' ELSE "status" END WHERE "guestEmail" = $1 OR "customerId" = $3`, [user.email, anonymousEmail, userId]);
      await manager.query(`UPDATE "payments" SET "guestEmail" = $2 WHERE "guestEmail" = $1`, [user.email, anonymousEmail]);
      await manager.query(`UPDATE "memberships" SET "guestEmail" = $2, "customerId" = NULL, "status" = 'cancelled' WHERE "guestEmail" = $1 OR "customerId" = $3`, [user.email, anonymousEmail, userId]);
      await manager.query(`UPDATE "membership_usages" SET "usedByEmail" = $2 WHERE "usedByEmail" = $1`, [user.email, anonymousEmail]);
      await manager.query(`UPDATE "audit_logs" SET "actorEmail" = NULL WHERE "actorEmail" = $1`, [user.email]);
      await manager.query(`DELETE FROM "users" WHERE "id" = $1`, [userId]);
    });
    void this.cleanupMedia();
    return { deleted: true, message: "Your account has been deleted. Stored photos are queued for permanent removal." };
  }

  async cleanupMedia() {
    if (this.cleaning) return;
    this.cleaning = true;
    try { await this.db.query('DELETE FROM salon_transfers WHERE "expiresAt" <= now()'); }
    catch { this.logger.error("Expired salon invitations could not be removed"); }
    try {
      // Row locks allow several API instances to share this durable queue.
      await this.db.transaction(async manager => {
        const tasks = await manager.query(`SELECT * FROM "media_deletion_tasks" WHERE "nextAttemptAt" <= now() ORDER BY "createdAt" LIMIT 10 FOR UPDATE SKIP LOCKED`);
        for (const task of tasks) {
          try {
            if (task.storageProvider === "cloudinary") {
              if (!task.publicId) throw new Error("Missing public ID");
              await this.cloudinary.destroy(task.publicId);
            } else if (task.storageProvider === "local") {
              const path = resolve(task.storagePath);
              if (!path.startsWith(resolve(process.cwd(), "uploads") + sep)) throw new Error("Invalid media path");
              await fs.unlink(path).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; });
            } else throw new Error("Unknown storage provider");
            await manager.query(`DELETE FROM "media_deletion_tasks" WHERE "id" = $1`, [task.id]);
          } catch {
            await manager.query(`UPDATE "media_deletion_tasks" SET "attempts" = "attempts" + 1, "nextAttemptAt" = now() + interval '5 minutes' WHERE "id" = $1`, [task.id]);
            this.logger.warn("Stored photo deletion failed; retry scheduled");
          }
        }
      });
    } catch { this.logger.error("Photo deletion queue unavailable"); }
    finally { this.cleaning = false; }
  }
}
