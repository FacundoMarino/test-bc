import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { NAMIRIAL_WEBHOOK_HEADER } from './namirial.types';
import { IdentityVerificationService } from './identity-verification.service';

@Controller('namirial')
export class NamirialWebhookController {
  constructor(private readonly identityVerification: IdentityVerificationService) {}

  @Post('webhooks')
  @HttpCode(200)
  receive(
    @Headers(NAMIRIAL_WEBHOOK_HEADER) secret: string | undefined,
    @Body() body: unknown,
  ) {
    return this.identityVerification.handleWebhook(secret, body);
  }
}
