import { IsOptional, IsString } from 'class-validator';

export class BanUserDto {
  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  comment?: string;
}
