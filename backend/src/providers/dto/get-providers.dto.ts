import { IsIn, IsOptional, IsString, Matches } from "class-validator";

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
