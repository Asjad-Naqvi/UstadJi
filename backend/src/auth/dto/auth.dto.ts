import {
  ArrayMaxSize,
  ArrayUnique,
  IsEmail,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from "class-validator";
import { Transform } from "class-transformer";

export function normalizePakistanPhone(value: string): string {
  const compact = value.trim().replace(/[\s\-().]/g, "");

  if (compact.startsWith("0092")) return `+92${compact.slice(4)}`;
  if (compact.startsWith("+92")) return compact;
  if (compact.startsWith("92")) return `+${compact}`;
  if (compact.startsWith("0")) return `+92${compact.slice(1)}`;
  if (compact.startsWith("3")) return `+92${compact}`;

  return compact;
}

export class SignUpDto {
  @IsEmail({}, { message: "Please provide a valid email address" })
  email: string;

  @IsNotEmpty({ message: "Phone number is required" })
  @IsString()
  @Matches(/^((\+92)|(0092)|(0))?3[0-9]{9}$/, {
    message: "Phone must be a valid Pakistani mobile number (e.g. +923001234567 or 03001234567)",
  })
  phone: string;

  @IsNotEmpty({ message: "Password is required" })
  @IsString()
  @MinLength(6, { message: "Password must be at least 6 characters" })
  password: string;

  @IsNotEmpty({ message: "Full name is required" })
  @IsString()
  @MinLength(2, { message: "Full name must be at least 2 characters" })
  @MaxLength(60, { message: "Full name must be at most 60 characters" })
  @Matches(/^[a-zA-Z\s'-]+$/, {
    message: "Full name can only contain letters, spaces, hyphens, and apostrophes",
  })
  fullName: string;

  @IsOptional()
  @IsIn(["CUSTOMER", "PROVIDER"], {
    message: "Role must be either CUSTOMER or PROVIDER",
  })
  role?: "CUSTOMER" | "PROVIDER";

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  sector?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @ValidateIf((o) => o.role === "PROVIDER")
  @IsNotEmpty({ message: "Trade is required for provider registration" })
  @IsString()
  trade?: string;

  @ValidateIf((o) => o.role === "PROVIDER")
  @IsNumber({}, { message: "Hourly rate must be a valid number" })
  @Min(200, { message: "Hourly rate must be at least PKR 200" })
  @Max(50000, { message: "Hourly rate must be at most PKR 50,000" })
  hourlyRate?: number;

  @ValidateIf((o) => o.role === "PROVIDER")
  @IsInt({ message: "Experience years must be a whole number" })
  @Min(0, { message: "Experience years cannot be negative" })
  @Max(50, { message: "Experience years must be at most 50" })
  experienceYears?: number;

  @ValidateIf((o) => o.role === "PROVIDER")
  @IsNotEmpty({ message: "At least one covered sector is required" })
  @IsString()
  sectorsCovered?: string;

  @IsOptional()
  @IsIn(["AUTO_CONFIRM", "MANUAL_APPROVAL"], {
    message: "Booking preference must be AUTO_CONFIRM or MANUAL_APPROVAL",
  })
  bookingPreference?: "AUTO_CONFIRM" | "MANUAL_APPROVAL";
}

export class LoginDto {
  @IsEmail({}, { message: "Please provide a valid email address" })
  email: string;

  @IsNotEmpty({ message: "Password is required" })
  @IsString()
  @MinLength(6, { message: "Password must be at least 6 characters" })
  password: string;
}

export class UpdateProfileDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MinLength(2, { message: "Full name must be at least 2 characters" })
  @MaxLength(60, { message: "Full name must be at most 60 characters" })
  @Matches(/^[a-zA-Z\s'-]+$/, {
    message: "Full name can only contain letters, spaces, hyphens, and apostrophes",
  })
  fullName?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Transform(({ value }) => typeof value === "string" ? normalizePakistanPhone(value) : value)
  @Matches(/^\+923[0-9]{9}$/, {
    message: "Phone must be a valid Pakistani mobile number (e.g. +923001234567)",
  })
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: "Address must be at most 200 characters" })
  address?: string | null;

  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80, { message: "Sector must be at most 80 characters" })
  sector?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80, { message: "City must be at most 80 characters" })
  city?: string;

  @IsOptional()
  @IsIn(["morning", "afternoon", "evening"])
  preferredTime?: "morning" | "afternoon" | "evening" | null;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(2)
  @IsIn(["best-rated", "closest", "best-value", "available-soonest", "most-jobs"], {
    each: true,
  })
  matchingPreferences?: string[];
}

export class RequestResetDto {
  @Transform(({ value }) => typeof value === "string" ? value.trim().toLowerCase() : value)
  @IsEmail()
  email: string;
}

export class ResetPasswordDto extends RequestResetDto {
  @IsString()
  @Matches(/^[0-9]{6}$/, { message: "Enter the six-digit code sent to your email." })
  code: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  newPassword: string;
}
