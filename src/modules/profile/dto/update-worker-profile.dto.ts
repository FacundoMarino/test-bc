import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ProfileAvailabilityDto } from './profile-availability.dto';

export class UpdatePersonalInfoDto {
  @IsString()
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @MaxLength(100)
  lastName!: string;
}

export class UpdateLanguageDto {
  @IsString()
  @IsIn(['Español', 'Ingles', 'portugués'])
  preferredLanguage!: string;
}

export class UpdateProfessionalInfoDto {
  @IsString()
  @MaxLength(50)
  experienceYears!: string;

  @IsString()
  @MaxLength(250)
  aboutMe!: string;

  @IsString()
  @MaxLength(30)
  phone!: string;
}

export class UpdateServicesDto {
  @IsArray()
  @IsString({ each: true })
  services!: string[];
}

export class UpdateRateDto {
  @IsNumber()
  @Min(8)
  hourlyRate!: number;
}

export class UpdateAvailabilityDto {
  @ValidateNested()
  @Type(() => ProfileAvailabilityDto)
  availability!: ProfileAvailabilityDto;
}

export class UpdateLocationDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  locality?: string;

  @IsString()
  @MaxLength(300)
  address!: string;
}
