import { BadRequestException, Body, Controller, Post } from "@nestjs/common";
import { Equals, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { VerifyUserOtpDto } from "../auth/auth.dto";
import { AccountService } from "./account.service";
import { AuthService } from "../auth/auth.service";
import { SalonTransferService } from "./salon-transfer.service";

class PhoneDeletion extends VerifyUserOtpDto {
  @Equals("DELETE") confirmation!: string;
}
export class SalonClosure {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @IsNotEmpty() @MaxLength(128) password!: string;
  @IsIn(["withdraw", "transfer", "cancel-transfer"]) action!: "withdraw" | "transfer" | "cancel-transfer";
  @IsOptional() @IsEmail() @MaxLength(254) successor?: string;
  @IsIn(["DELETE", "CANCEL"]) confirmation!: string;
}
export class AcceptTransfer {
  @Matches(/^[a-f0-9]{64}$/) token!: string;
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsString() @MinLength(12) @MaxLength(72) password!: string;
}

@Controller("account")
export class ClosureController {
  constructor(
    private readonly accounts: AccountService,
    private readonly auth: AuthService,
    private readonly transfers: SalonTransferService,
  ) {}

  @Post("phone/delete")
  async deletePhone(@Body() dto: PhoneDeletion) {
    const { phone, user } = await this.auth.verifyPhoneOwnership(dto);
    if (!user) return { deleted: false, message: "No mobile account was found." };
    return this.accounts.deleteAccount(user.id, user.email, dto.confirmation, phone);
  }

  @Post("salon/close")
  closeSalon(@Body() dto: SalonClosure) {
    if (dto.confirmation !== (dto.action === "cancel-transfer" ? "CANCEL" : "DELETE")) throw new BadRequestException("Confirm your selection");
    return this.transfers.request(dto);
  }

  @Post("salon/accept")
  accept(@Body() dto: AcceptTransfer) {
    return this.transfers.accept(dto);
  }
}
