import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateServiceDto, UpdateServiceDto } from './dto/services.dto';

@Injectable()
export class AdminServicesService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.serviceCatalog.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async create(dto: CreateServiceDto) {
    try {
      return await this.prisma.serviceCatalog.create({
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
        throw new ConflictException('Service name already exists');
      }
      throw e;
    }
  }

  async update(id: string, dto: UpdateServiceDto) {
    const existing = await this.prisma.serviceCatalog.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Service not found');

    try {
      return await this.prisma.serviceCatalog.update({
        where: { id },
        data: {
          ...(dto.name != null ? { name: dto.name.trim() } : {}),
          ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
        },
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('Service name already exists');
      }
      throw e;
    }
  }

  async toggle(id: string) {
    const existing = await this.prisma.serviceCatalog.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Service not found');

    return this.prisma.serviceCatalog.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.serviceCatalog.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Service not found');

    await this.prisma.serviceCatalog.delete({ where: { id } });
    return { ok: true };
  }
}
