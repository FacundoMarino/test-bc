import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule, configureApp, nestLoggerLevels } from './bootstrap';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: nestLoggerLevels,
    rawBody: true,
  });

  configureApp(app);

  // Vercel inyecta PORT. En local el API sigue en 3003.
  const port = Number(process.env.PORT) || 3003;
  await app.listen(port);

  const logger = new Logger('Bootstrap');
  logger.log(`Backend auth API running on: http://localhost:${port}`);
}

void bootstrap();
