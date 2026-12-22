import { EmailTestController } from "./email-test.controller";
import {IntegrationsController} from "./integrations.controller";
import {Reminders} from "../business/reminders.service";
import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { User } from "../auth/user.entity";
import { AuthModule } from "../auth/auth.module";
import { Notification } from "./notification.entity";
import { NotificationController } from "./notification.controller";
import { NotificationService } from "./notification.service";
import { PushSubscription } from "./push-subscription.entity";
import { PushService } from "./push.service";
import { WhatsAppService } from "./whatsapp.service";
import { Salon } from "../salon/salon.entity";
import { WhatsAppWebhookController } from "./whatsapp-webhook.controller";
import { DevicePushToken } from "./device-push-token.entity";
import { UserNotification } from "./user-notification.entity";
import { MobilePushService } from "./mobile-push.service";
import { EmailService } from "./email.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Notification,
      User,
      PushSubscription,
      Salon,
      DevicePushToken,
      UserNotification,
    ]),
    AuthModule,
  ],
  controllers: [EmailTestController,IntegrationsController,NotificationController, WhatsAppWebhookController],
  providers: [Reminders, NotificationService, PushService, WhatsAppService, MobilePushService,EmailService],
  exports: [NotificationService, PushService, MobilePushService,EmailService],
})
export class NotificationModule {}
