import { IsEmail, IsNotEmpty, IsOptional, IsString, MinLength, IsIn } from "class-validator";

export class SignUpDto {
  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsNotEmpty()
  @MinLength(6)
  password: string;

  @IsNotEmpty()
  @IsString()
  fullName: string;

  @IsOptional()
  @IsString()
  @IsIn(['CUSTOMER','PROVIDER'])
  role?: "CUSTOMER" | "PROVIDER";

  @IsOptional()
  @IsString()
  sector?: string;

  @IsOptional()
  @IsString()
  trade?: string;

  @IsOptional()
  hourlyRate?: number;
}

export class LoginDto {
  @IsEmail()
  email: string;

  @IsNotEmpty()
  password: string;
}
