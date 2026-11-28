<<<<<<< HEAD
import { IsEmail, IsNotEmpty, IsOptional, IsString, MinLength, IsIn } from "class-validator";
=======
import {
  IsEmail,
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
>>>>>>> ayesha/workspace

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
<<<<<<< HEAD
  @IsIn(['CUSTOMER','PROVIDER'])
  role?: "CUSTOMER" | "PROVIDER";
=======
  city?: string;
>>>>>>> ayesha/workspace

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
