import {
  IsEmail, IsInt, Min, Max,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
  MaxLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateAppointmentDto {
  @ApiProperty({ example: "salon-uuid" })
  @IsNotEmpty()
  @IsString()
  salonId!: string;
  @ApiPropertyOptional({ example: "Ananya Rao" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  guestName?: string;
  @ApiPropertyOptional({ example: "ananya@example.com" })
  @IsOptional()
  @IsEmail()
  guestEmail?: string;
  @ApiPropertyOptional({ example: "+919845012345" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  @Matches(/^\+?[0-9 ()-]{7,20}$/)
  guestPhone?: string;
  @ApiProperty({ example: "Signature cut" })
  @IsNotEmpty()
  @IsString()
  service!: string;
  @ApiPropertyOptional({ example: "main" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  branchId?: string;
  @ApiProperty({ example: "2026-10-03" })
  @IsNotEmpty()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;
  @ApiProperty({ example: "10:30 AM" })
  @IsNotEmpty()
  @Matches(/^\d{1,2}:\d{2}(\s?[AP]M)?$/i)
  time!: string;
  @ApiPropertyOptional({ example: "Meera Nair" })
  @IsOptional()
  @IsString()
  stylist?: string;
  @ApiPropertyOptional({ example: "I would like a low-maintenance shape." })
  @IsOptional()
  @IsString()
  notes?: string;
  @ApiPropertyOptional({ example: "WELCOME10" })
  @IsOptional()
  @IsString()
  couponCode?: string;
}

export class UpdateAppointmentStatusDto {
  @ApiProperty({ enum: ["Requested", "Confirmed", "Completed", "Cancelled"] })
  @IsIn(["Requested", "Confirmed", "Completed", "Cancelled"])
  status!: "Requested" | "Confirmed" | "Completed" | "Cancelled";
  @IsOptional() @IsInt() @Min(1) @Max(10000)
  sessionsUsed?: number;
}

export class RescheduleAppointmentDto {
  @ApiProperty({ example: "2026-10-10" })
  @IsNotEmpty()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;
  @ApiProperty({ example: "11:15 AM" })
  @IsNotEmpty()
  @Matches(/^\d{1,2}:\d{2}(\s?[AP]M)?$/i)
  time!: string;
}
