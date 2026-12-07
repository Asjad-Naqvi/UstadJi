import { IsNotEmpty, IsOptional, IsString, IsNumber, IsDateString, IsIn, Matches } from "class-validator";

export class CreateBookingDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  originalBookingId?: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  providerId?: string;

  @IsNotEmpty()
  @IsString()
  serviceCategory: string;

  @IsNotEmpty()
  @IsString()
  issueDescription: string;

  @IsNotEmpty()
  @IsString()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  appointmentDate: string; // YYYY-MM-DD

  @IsNotEmpty()
  @IsString()
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  startTime: string; // HH:mm

  @IsNotEmpty()
  @IsString()
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  endTime: string; // HH:mm

  @IsOptional()
  @IsNumber()
  estimatedPrice?: number;
}

export class RescheduleBookingDto {
  @IsNotEmpty()
  @IsString()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  newDate: string; // YYYY-MM-DD

  @IsNotEmpty()
  @IsString()
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  newStartTime: string; // HH:mm

  @IsNotEmpty()
  @IsString()
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  newEndTime: string; // HH:mm

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  requestedBy?: "CUSTOMER" | "PROVIDER" | "ADMIN";
}

export class UpdateBookingStatusDto {
  @IsNotEmpty()
  @IsString()
  @IsIn(['IN_PROGRESS','COMPLETED','CANCELLED','DISPUTED'])
  status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | "DISPUTED";

  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  changedBy?: "CUSTOMER" | "PROVIDER" | "ADMIN";
}
