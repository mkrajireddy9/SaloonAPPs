import {
  IsEmail,
  IsUUID,
  IsInt,
  IsIn,
  Min,
  Max,
  IsOptional,
  IsArray,
  IsString,
  IsDateString,
  Matches,
  MaxLength,
} from "class-validator";

export class CreateMembershipPlanDto {
  @Matches(/\S/) @MaxLength(120) name!: string;
  @IsInt() @Min(0) @Max(10000000) price!: number;
  @IsInt() @Min(1) @Max(10000) sessionCount!: number;
  @IsOptional() @IsInt() @Min(1) @Max(3650) validityDays?: number;
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  eligibleServices?: string[];
}
export class UpdateMembershipDto {
  @IsOptional() @IsInt() @Min(0) @Max(10000000) amountPaid?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000) remainingSessions?: number;
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  expiresAt?: string;
  @IsOptional() @IsIn(["active", "cancelled"]) status?: "active" | "cancelled";
}
export class CreateMembershipDto {
  @IsUUID() planId!: string;
  @IsEmail() guestEmail!: string;
  @IsOptional() @IsInt() @Min(0) @Max(10000000) amountPaid?: number;
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startsAt?: string;
}
export class UseMembershipDto {
  @Matches(/\S/) @MaxLength(200) service!: string;
  @IsOptional() @IsInt() @Min(0) @Max(10000000) serviceCost?: number;
  @IsOptional() @IsUUID() appointmentId?: string;
  @IsOptional() @IsInt() @Min(1) @Max(10000) sessionsUsed?: number;
}
