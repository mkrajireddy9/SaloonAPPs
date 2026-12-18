import { Module } from "@nestjs/common";
import { AccountController } from "./account.controller";
import { AccountService } from "./account.service";
import { AuthModule } from "../auth/auth.module";
import { CloudinaryService } from "../media/cloudinary.service";
@Module({ imports: [AuthModule], controllers: [AccountController], providers: [AccountService, CloudinaryService] })
export class AccountModule {}
