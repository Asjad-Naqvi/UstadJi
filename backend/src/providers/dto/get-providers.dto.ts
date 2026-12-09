import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { Transform, Type } from "class-transformer";
import { normalizePakistanPhone } from "../../auth/dto/auth.dto";

export class GetProvidersQueryDto {
  @IsOptional()
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(5)
  minRating?: number;

  @IsOptional()
  @IsString()
  trade?: string;

  @IsOptional()
  @IsString()
  sector?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "date must be YYYY-MM-DD" })
  date?: string;

  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/, { message: "startTime must be HH:mm" })
  startTime?: string;

  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/, { message: "endTime must be HH:mm" })
  endTime?: string;

  @IsOptional()
  @IsIn(["morning", "afternoon", "evening"])
  preferredTime?: "morning" | "afternoon" | "evening";

  @IsOptional()
  @IsString()
  prefs?: string;
}

export class UpdateProviderPreferencesDto {
  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;

  @IsOptional()
  @IsIn(["AUTO_CONFIRM", "MANUAL_APPROVAL"])
  bookingPreference?: "AUTO_CONFIRM" | "MANUAL_APPROVAL";

  @IsOptional()
  @IsInt()
  @Min(0)
  bufferMinutes?: number;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ProviderWorkingHoursDto)
  workingHours?: ProviderWorkingHoursDto[];
}

export class UpdateProviderProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  @Matches(/^[a-zA-Z\s'-]+$/, {
    message: "Full name can only contain letters, spaces, hyphens, and apostrophes",
  })
  fullName?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => typeof value === "string" ? normalizePakistanPhone(value) : value)
  @Matches(/^\+923[0-9]{9}$/, {
    message: "Phone must be a valid Pakistani mobile number (e.g. +923001234567)",
  })
  phone?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(80)
  trade?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  experienceYears?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(200)
  @Max(50000)
  hourlyRate?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  sectorsCovered?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(2048)
  avatarUrl?: string | null;
}

class ProviderWorkingHoursDto {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  startTime!: string;

  @Matches(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/)
  endTime!: string;

  @IsBoolean()
  isWorkingDay!: boolean;
}
