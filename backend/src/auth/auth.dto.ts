import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from "class-validator";
import { UserRole } from "./user.entity";

export class RegisterDto {
  @ApiProperty({ example: "Ananya Rao" })
  @IsNotEmpty()
  @IsString()
  name!: string;
  @ApiProperty({ example: "ananya@example.com" })
  @IsEmail()
  email!: string;
  @ApiProperty({ example: "strong-password" })
  @MinLength(8)
  @IsString()
  password!: string;
  @ApiPropertyOptional({ enum: UserRole, default: UserRole.USER })
  @IsOptional()
  @IsIn([UserRole.USER, UserRole.ADMIN])
  role?: UserRole;
  @ApiPropertyOptional({
    description: "Legacy admin invite code; no longer required for requests.",
  })
  @IsOptional()
  @IsString()
  inviteCode?: string;
  @ApiPropertyOptional({
    description: "Legacy tenant code for an existing salon.",
  })
  @IsOptional()
  @IsString()
  tenantCode?: string;
  @ApiPropertyOptional({ example: "Halo Studio" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  salonName?: string;
  @ApiPropertyOptional({ example: "Indiranagar, Bengaluru" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  salonLocation?: string;
}

export class LoginDto {
  @IsOptional() @Matches(/^[0-9]{6}$/) loginCode?: string;
  @ApiPropertyOptional({
    description: "Salon tenant code, required for admin login.",
  })
  @IsOptional()
  @IsString()
  tenantCode?: string;
  @ApiProperty({ example: "ananya@example.com" })
  @ApiPropertyOptional({ enum: UserRole, default: UserRole.USER })
  @IsNotEmpty()
  @IsString()
  email!: string;
  @ApiProperty({ example: "strong-password" })
  @IsNotEmpty()
  @IsString()
  password!: string;
  @ApiPropertyOptional({ enum: UserRole, default: UserRole.USER })
  @IsOptional()
  @IsIn([UserRole.USER, UserRole.ADMIN, UserRole.PLATFORM_ADMIN])
  role?: UserRole;
}

export class RequestUserOtpDto {
  @ApiProperty({ example: "+919876543210" })
  @IsNotEmpty()
  @IsString()
  phone!: string;
}

export class VerifyUserOtpDto {
  @ApiProperty({description:"One-time login code"})
  @IsNotEmpty()
  @IsString()
  code!: string;
  @ApiProperty({ example: "+919876543210" })
  @IsNotEmpty()
  @IsString()
  phone!: string;
}

export class GoogleLoginDto {
  @ApiProperty({ description: "Google Identity Services ID token credential." })
  @IsNotEmpty()
  @IsString()
  credential!: string;
  @ApiPropertyOptional({ enum: UserRole, default: UserRole.USER })
  @IsOptional()
  @IsIn([UserRole.USER, UserRole.ADMIN])
  role?: UserRole;
  @ApiPropertyOptional({
    description: "Salon tenant code, required for admin login.",
  })
  @IsOptional()
  @IsString()
  tenantCode?: string;
}

export class RefreshTokenDto {
  @ApiProperty({ example: "refresh-token-from-login" })
  @IsNotEmpty()
  @IsString()
  refreshToken!: string;
}

export class NotificationPreferencesDto {
  @IsOptional() @IsBoolean() rebooking?: boolean;
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  push?: boolean;
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  email?: boolean;
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  whatsapp?: boolean;
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  appointmentReminders?: boolean;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: "guest@example.com" })
  @IsEmail()
  email!: string;
}

export class VerifyEmailCodeDto extends ForgotPasswordDto {
 @Matches(/^[0-9]{6}$/) code!:string;
}

export class ResetPasswordDto {
  @ApiProperty() @IsNotEmpty() @IsString() token!: string;
  @ApiProperty() @MinLength(8) @IsString() password!: string;
}

export class VerifyEmailDto {
  @ApiProperty() @IsNotEmpty() @IsString() token!: string;
}
