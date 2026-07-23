import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { SupabaseAuthGuard } from '../../common/guards/supabase-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto, UpdateReviewDto } from './dto/create-review.dto';

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  /** Public: list reviews for a specific worker */
  @Get('worker/:workerProfileId')
  listForWorker(@Param('workerProfileId') workerProfileId: string) {
    return this.reviewsService.listForWorker(workerProfileId);
  }

  /** Auth: list reviews written by the logged-in client */
  @Get('my')
  @UseGuards(SupabaseAuthGuard)
  listMine(@CurrentUser() user: User) {
    return this.reviewsService.listMine(user.id);
  }

  /** Auth: create a review */
  @Post()
  @UseGuards(SupabaseAuthGuard)
  create(@CurrentUser() user: User, @Body() dto: CreateReviewDto) {
    return this.reviewsService.create(user.id, dto);
  }

  /** Auth: update own review */
  @Patch(':id')
  @UseGuards(SupabaseAuthGuard)
  update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviewsService.update(user.id, id, dto);
  }

  /** Auth: delete own review */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(SupabaseAuthGuard)
  delete(@CurrentUser() user: User, @Param('id') id: string) {
    return this.reviewsService.delete(user.id, id);
  }
}
