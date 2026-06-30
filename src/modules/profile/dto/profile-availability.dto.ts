import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
} from 'class-validator';

const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export class ProfileAvailabilityDto {
  @IsOptional()
  @IsBoolean()
  morning?: boolean;

  @IsOptional()
  @IsBoolean()
  afternoon?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(WEEKDAYS, { each: true })
  weekdays?: (typeof WEEKDAYS)[number][];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(WEEKDAYS, { each: true })
  morningWeekdays?: (typeof WEEKDAYS)[number][];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(WEEKDAYS, { each: true })
  afternoonWeekdays?: (typeof WEEKDAYS)[number][];
}
