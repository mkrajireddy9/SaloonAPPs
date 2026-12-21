import {MediaModule} from "../media/media.module";
import {LaunchController} from "../business/launch.controller";
import {RenewalsController} from "../business/renewals.controller";
import {RegisterController} from "../business/register.controller";
import { SubscriptionsController } from "../business/subscriptions.controller";
import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { SalonController } from "./salon.controller";
import { Salon } from "./salon.entity";
import { SalonService } from "./salon.service";
import { User } from "../auth/user.entity";
import { Review } from "../reviews/review.entity";

@Module({
  imports: [MediaModule,TypeOrmModule.forFeature([Salon, User, Review]), AuthModule],
  controllers: [LaunchController,SalonController, RenewalsController, RegisterController, SubscriptionsController],
  providers: [SalonService],
  exports: [SalonService],
})
export class SalonModule {}
