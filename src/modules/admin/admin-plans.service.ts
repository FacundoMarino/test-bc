import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePlanDto, UpdatePlanDto } from './dto/plans.dto';

@Injectable()
export class AdminPlansService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const plans = await this.prisma.planCatalog.findMany({
      orderBy: { durationMonths: 'asc' },
    });
    return plans.map((p) => ({
      ...p,
      price: Number(p.price),
    }));
  }

  create(dto: CreatePlanDto) {
    return this.prisma.planCatalog.create({
      data: {
        name: dto.name.trim(),
        durationMonths: dto.durationMonths,
        price: new Prisma.Decimal(dto.price),
        description: dto.description ?? null,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(id: string, dto: UpdatePlanDto) {
    const existing = await this.prisma.planCatalog.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Plan not found');

    const updated = await this.prisma.planCatalog.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: dto.name.trim() } : {}),
        ...(dto.durationMonths != null
          ? { durationMonths: dto.durationMonths }
          : {}),
        ...(dto.price != null ? { price: new Prisma.Decimal(dto.price) } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description ?? null }
          : {}),
        ...(dto.isActive != null ? { isActive: dto.isActive } : {}),
      },
    });

    return { ...updated, price: Number(updated.price) };
  }

  async remove(id: string) {
    const existing = await this.prisma.planCatalog.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Plan not found');
    await this.prisma.planCatalog.delete({ where: { id } });
    return { ok: true };
  }
}
