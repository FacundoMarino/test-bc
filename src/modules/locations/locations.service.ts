import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class LocationsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Active catalog for mobile / public clients. */
  async tree() {
    const countries = await this.prisma.country.findMany({
      where: { isActive: true },
      include: {
        cities: {
          where: { isActive: true },
          include: {
            districts: {
              where: { isActive: true },
              orderBy: { name: 'asc' },
            },
          },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    return countries.map((c) => ({
      id: c.id,
      name: c.name,
      cities: c.cities.map((city) => ({
        id: city.id,
        name: city.name,
        districts: city.districts.map((d) => ({
          id: d.id,
          name: d.name,
        })),
      })),
    }));
  }
}
