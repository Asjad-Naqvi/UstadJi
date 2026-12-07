import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, Min, ValidateNested } from "class-validator";
import { Type } from "class-transformer";

export class GetProvidersQueryDto {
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
