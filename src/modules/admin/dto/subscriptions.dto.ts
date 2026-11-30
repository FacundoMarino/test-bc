import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { WorkerSubscriptionStatus } from '../../../generated/prisma/client';

export class ListSubscriptionsDto {
  @IsOptional()
  @IsEnum(WorkerSubscriptionStatus)
  status?: WorkerSubscriptionStatus;

  @IsOptional()
  @IsUUID()
  planId?: string;
}

export class ActivateSubscriptionDto {
  @IsUUID()
  workerProfileId!: string;

  @IsUUID()
  planCatalogId!: string;
}
