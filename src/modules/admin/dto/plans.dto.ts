import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { PlanAudience, PlanTier } from '../../../generated/prisma/client';

export class CreatePlanDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsEnum(PlanAudience)
  audience!: PlanAudience;

  @IsOptional()
  @IsEnum(PlanTier)
  tier?: PlanTier;

  @IsInt()
  @Min(1)
  durationMonths!: number;

  @IsNumber()
  @Min(0)
  price!: number;

  /** null / omit = unlimited */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  contactQuota?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  annualDiscountPercent?: number | null;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  trialDays?: number;

  @IsOptional()
  @IsBoolean()
  isPioneer?: boolean;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdatePlanDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsEnum(PlanAudience)
  audience?: PlanAudience;

  @IsOptional()
  @IsEnum(PlanTier)
  tier?: PlanTier;

  @IsOptional()
  @IsInt()
  @Min(1)
  durationMonths?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  contactQuota?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  annualDiscountPercent?: number | null;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  trialDays?: number;

  @IsOptional()
  @IsBoolean()
  isPioneer?: boolean;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
