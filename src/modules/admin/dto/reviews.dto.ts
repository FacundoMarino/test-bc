import { IsOptional, IsString } from 'class-validator';

export class ModerateReviewDto {
  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  comment?: string;
}
