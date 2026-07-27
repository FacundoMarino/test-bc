import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class ToggleLocationDto {
  @IsIn(['country', 'city', 'district'])
  level!: 'country' | 'city' | 'district';

  @IsUUID()
  id!: string;

  @IsBoolean()
  isActive!: boolean;
}

export class CreateCountryDto {
  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCityDto {
  @IsUUID()
  countryId!: string;

  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateDistrictDto {
  @IsUUID()
  cityId!: string;

  @IsString()
  @MinLength(2)
  name!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
