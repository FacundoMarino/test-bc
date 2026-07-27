import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../../common/guards/admin.guard';
import { AdminLocationsService } from './admin-locations.service';
import {
  CreateCityDto,
  CreateCountryDto,
  CreateDistrictDto,
  ToggleLocationDto,
} from './dto/locations.dto';

@Controller('admin/locations')
@UseGuards(AdminGuard)
export class AdminLocationsController {
  constructor(private readonly locationsService: AdminLocationsService) {}

  @Get()
  tree() {
    return this.locationsService.tree();
  }

  @Post('countries')
  createCountry(@Body() dto: CreateCountryDto) {
    return this.locationsService.createCountry(dto);
  }

  @Post('cities')
  createCity(@Body() dto: CreateCityDto) {
    return this.locationsService.createCity(dto);
  }

  @Post('districts')
  createDistrict(@Body() dto: CreateDistrictDto) {
    return this.locationsService.createDistrict(dto);
  }

  @Patch()
  toggle(@Body() dto: ToggleLocationDto) {
    return this.locationsService.toggle(dto);
  }
}
