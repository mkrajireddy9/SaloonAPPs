import { Body, Controller, Delete, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from "@nestjs/swagger";
import { Equals, IsEmail } from "class-validator";
import { JwtAuthGuard } from "../auth/auth.guard";
import { AccountService } from "./account.service";
export class DeleteAccountDto {
  @ApiProperty() @IsEmail() email!: string;
  @ApiProperty({ enum: ["DELETE"] }) @Equals("DELETE") confirmation!: string;
}
@Controller("account")
@ApiTags("account")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
export class AccountController {
  constructor(private readonly service: AccountService) {}
  @Delete("me")
  @ApiOperation({ summary: "Permanently delete your customer account and personal data" })
  deleteMe(@Req() request: { user: { sub: string } }, @Body() dto: DeleteAccountDto) {
    return this.service.deleteAccount(request.user.sub, dto.email, dto.confirmation);
  }
}
