import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateCityDto,
  CreateCountryDto,
  CreateDistrictDto,
  ToggleLocationDto,
} from './dto/locations.dto';

@Injectable()
export class AdminLocationsService {
  constructor(private readonly prisma: PrismaService) {}

  async tree() {
    const countries = await this.prisma.country.findMany({
      include: {
        cities: {
          include: {
            districts: { orderBy: { name: 'asc' } },
          },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    return countries.map((c) => ({
      id: c.id,
      name: c.name,
      isActive: c.isActive,
      cities: c.cities.map((city) => ({
        id: city.id,
        name: city.name,
        isActive: city.isActive,
        districts: city.districts.map((d) => ({
          id: d.id,
          name: d.name,
          isActive: d.isActive,
        })),
      })),
    }));
  }

  async createCountry(dto: CreateCountryDto) {
    try {
      return await this.prisma.country.create({
        data: {
          name: dto.name.trim(),
          isActive: dto.isActive ?? true,
        },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Country already exists');
      }
      throw e;
    }
  }

  async createCity(dto: CreateCityDto) {
    const country = await this.prisma.country.findUnique({
      where: { id: dto.countryId },
    });
    if (!country) throw new NotFoundException('Country not found');

    try {
      return await this.prisma.city.create({
        data: {
          countryId: dto.countryId,
          name: dto.name.trim(),
          isActive: dto.isActive ?? true,
        },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('City already exists in this country');
      }
      throw e;
    }
  }

  async createDistrict(dto: CreateDistrictDto) {
    const city = await this.prisma.city.findUnique({
      where: { id: dto.cityId },
    });
    if (!city) throw new NotFoundException('City not found');

    try {
      return await this.prisma.district.create({
        data: {
          cityId: dto.cityId,
          name: dto.name.trim(),
          isActive: dto.isActive ?? true,
        },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('District already exists in this city');
      }
      throw e;
    }
  }

  async toggle(dto: ToggleLocationDto) {
    if (dto.level === 'country') {
      const existing = await this.prisma.country.findUnique({
        where: { id: dto.id },
      });
      if (!existing) throw new NotFoundException('Country not found');
      return this.prisma.country.update({
        where: { id: dto.id },
        data: { isActive: dto.isActive },
      });
    }

    if (dto.level === 'city') {
      const existing = await this.prisma.city.findUnique({
        where: { id: dto.id },
      });
      if (!existing) throw new NotFoundException('City not found');
      return this.prisma.city.update({
        where: { id: dto.id },
        data: { isActive: dto.isActive },
      });
    }

    const existing = await this.prisma.district.findUnique({
      where: { id: dto.id },
    });
    if (!existing) throw new NotFoundException('District not found');
    return this.prisma.district.update({
      where: { id: dto.id },
      data: { isActive: dto.isActive },
    });
  }
}
