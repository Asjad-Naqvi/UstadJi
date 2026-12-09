import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from "class-validator";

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

  @IsOptional()
  @IsBoolean()
  diagnosisInspection?: boolean;

  @IsNotEmpty()
  @IsString()
  serviceCategory: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  issueDescription?: string;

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

}

export class CreateBookingMessageDto {
  @IsNotEmpty()
  @IsString()
  @Matches(/\S/, { message: "Message cannot be empty." })
  @MaxLength(2000)
  body: string;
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
