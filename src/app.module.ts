import { join } from 'node:path';

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { SupabaseModule } from './supabase/supabase.module';
import { AuthModule } from './modules/auth/auth.module';
import { WorkerOnboardingModule } from './modules/worker-onboarding/worker-onboarding.module';
import { WorkerProfileModule } from './modules/profile/worker-profile.module';
import { WorkersModule } from './modules/workers/workers.module';
import { ReviewsModule } from './modules/reviews/reviews.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [join(__dirname, '..', '.env'), '.env'],
    }),
    PrismaModule,
    SupabaseModule,
    AuthModule,
    WorkerOnboardingModule,
    WorkerProfileModule,
    WorkersModule,
    ReviewsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
