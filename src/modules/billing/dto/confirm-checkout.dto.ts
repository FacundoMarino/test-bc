import { IsOptional, IsString, MinLength } from 'class-validator';

export class ConfirmCheckoutDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  sessionId?: string;
}
