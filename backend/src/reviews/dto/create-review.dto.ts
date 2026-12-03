import { Transform } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from "class-validator";

export const CUSTOMER_TO_PROVIDER_TAGS = [
  "professional",
  "on-time",
  "quality-work",
  "good-communication",
  "good-value",
  "clean-work",
] as const;

export const PROVIDER_TO_CUSTOMER_TAGS = [
  "punctual",
  "clear-instructions",
  "respectful",
  "smooth-payment",
] as const;

export const REVIEW_TAGS = [
  ...CUSTOMER_TO_PROVIDER_TAGS,
  ...PROVIDER_TO_CUSTOMER_TAGS,
] as const;

export class CreateReviewDto {
  @IsUUID()
  bookingId!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsIn(REVIEW_TAGS, { each: true })
  @Transform(({ value }) =>
    Array.isArray(value)
      ? value.map((tag) => (typeof tag === "string" ? tag.trim().toLowerCase() : tag))
      : value
  )
  tags?: string[];
}
