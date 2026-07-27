import { IsEnum, IsOptional, IsString } from 'class-validator';
import { VerificationStatus, WorkerAccountType } from '../../../generated/prisma/client';

export class ListVerificationsDto {
  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @IsEnum(WorkerAccountType)
  accountType?: WorkerAccountType;

  @IsOptional()
  @IsString()
  locality?: string;

  @IsOptional()
  @IsEnum(VerificationStatus)
  status?: VerificationStatus;
}

export class RejectVerificationDto {
  @IsString()
  reason!: string;

  @IsOptional()
  @IsString()
  comment?: string;
}
