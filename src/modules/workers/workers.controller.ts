import { Controller, Get, Param, Query } from '@nestjs/common';
import { WorkersService } from './workers.service';
import { ListWorkersDto } from './dto/list-workers.dto';

@Controller('workers')
export class WorkersController {
  constructor(private readonly workersService: WorkersService) {}

  @Get()
  list(@Query() query: ListWorkersDto) {
    return this.workersService.list(query);
  }

  @Get(':id')
  getById(@Param('id') id: string) {
    return this.workersService.getById(id);
  }
}
