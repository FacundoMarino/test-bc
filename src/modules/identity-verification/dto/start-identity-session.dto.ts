import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { IdentityDocType } from '../../../generated/prisma/client';

export class StartIdentitySessionDto {
  @IsOptional()
  @IsEnum(IdentityDocType)
  docType?: IdentityDocType;

  @IsOptional()
  @IsIn(['es', 'en', 'pt', 'it', 'fr', 'de'])
  language?: string;
}
