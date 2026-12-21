import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import * as webpush from "web-push";
import { Repository } from "typeorm";
import { PushSubscription } from "./push-subscription.entity";
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  constructor(
    @InjectRepository(PushSubscription)
    private readonly repo: Repository<PushSubscription>,
  ) {}
  configured() {
    return Boolean(
      process.env.VAPID_PUBLIC_KEY &&
        process.env.VAPID_PRIVATE_KEY &&
        process.env.VAPID_SUBJECT,
    );
  }
  async subscribe(
    userId: string,
    dto: { endpoint: string; p256dh: string; auth: string },
    userAgent?: string,
  ) {
    const existing = await this.repo.findOne({
      where: { userId, endpoint: dto.endpoint },
    });
    const saved = await this.repo.save(
      this.repo.create({
        ...(existing || {}),
        userId,
        endpoint: dto.endpoint,
        p256dh: dto.p256dh,
        auth: dto.auth,
        userAgent: userAgent || null,
        isActive: true,
        lastUsedAt: new Date(),
      }),
    );
    return { id: saved.id, enabled: this.configured() };
  }
  async unsubscribe(userId: string, endpoint: string) {
    await this.repo.update({ userId, endpoint }, { isActive: false });
    return { success: true };
  }
  async send(userId: string, title: string, body: string, url = "/") {
    if (!this.configured()) return;
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT!,
      process.env.VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    const subscriptions = await this.repo.find({
      where: { userId, isActive: true },
    });
    await Promise.all(
      subscriptions.map(async (subscription) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            JSON.stringify({ title, body, url }),
            { timeout: 12000 },
          );
          await this.repo.update(subscription.id, { lastUsedAt: new Date() });
        } catch (error: any) {
          if (error?.statusCode === 404 || error?.statusCode === 410)
            await this.repo.update(subscription.id, { isActive: false });
          else
            this.logger.warn(
              `Push delivery failed: ${error?.message || "unknown error"}`,
            );
        }
      }),
    );
  }
}
