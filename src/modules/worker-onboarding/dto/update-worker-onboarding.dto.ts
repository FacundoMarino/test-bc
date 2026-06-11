import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  IdentityDocType,
  WorkerAccountType,
  WorkerOnboardingStep,
} from '../../../generated/prisma/client';
import { ProfileAvailabilityDto } from '../../profile/dto/profile-availability.dto';

export class UpdateWorkerOnboardingDto {
  @IsOptional()
  @IsEnum(WorkerOnboardingStep)
  step?: WorkerOnboardingStep;

  @IsOptional()
  @IsEnum(WorkerAccountType)
  accountType?: WorkerAccountType;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  businessName?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  services?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  hourlyRate?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  locality?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  experienceYears?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  aboutMe?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProfileAvailabilityDto)
  availability?: ProfileAvailabilityDto;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  photoUrl?: string;

  @IsOptional()
  @IsEnum(IdentityDocType)
  identityDocType?: IdentityDocType;

  @IsOptional()
  @IsObject()
  onboardingDraft?: Record<string, unknown>;
}
