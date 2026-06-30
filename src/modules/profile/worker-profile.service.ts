import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, UserRole } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  UpdateAvailabilityDto,
  UpdateLanguageDto,
  UpdateLocationDto,
  UpdatePersonalInfoDto,
  UpdateProfessionalInfoDto,
  UpdateRateDto,
  UpdateServicesDto,
} from './dto/update-worker-profile.dto';

const include = {
  workerProfile: {
    include: {
      services: true,
      identityDocuments: true,
      subscriptions: true,
      reviewsReceived: true,
      ranking: true,
    },
  },
} as const;

@Injectable()
export class WorkerProfileService {
  constructor(private readonly prisma: PrismaService) {}

  private async getWorker(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include,
    });

    if (!user) throw new NotFoundException('User not found');
    if (user.role !== UserRole.WORKER) {
      throw new BadRequestException('Only workers can update worker profile');
    }
    if (!user.workerProfile) {
      throw new NotFoundException('Worker profile not found');
    }

    return user;
  }

  async get(userId: string) {
    return this.getWorker(userId);
  }

  async updatePersonal(userId: string, dto: UpdatePersonalInfoDto) {
    const user = await this.getWorker(userId);
    const profile = user.workerProfile;
    if (!profile) throw new NotFoundException('Worker profile not found');
    await this.prisma.workerProfile.update({
      where: { id: profile.id },
      data: {
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
      },
    });
    return this.get(userId);
  }

  async updateLanguage(userId: string, dto: UpdateLanguageDto) {
    await this.getWorker(userId);
    await this.prisma.user.update({
      where: { id: userId },
      data: { preferredLanguage: dto.preferredLanguage },
    });
    return this.get(userId);
  }

  async updateProfessional(userId: string, dto: UpdateProfessionalInfoDto) {
    const user = await this.getWorker(userId);
    const profile = user.workerProfile;
    if (!profile) throw new NotFoundException('Worker profile not found');
    await this.prisma.workerProfile.update({
      where: { id: profile.id },
      data: {
        experienceYears: dto.experienceYears,
        aboutMe: dto.aboutMe.trim(),
        phone: dto.phone.trim(),
      },
    });
    return this.get(userId);
  }

  async updateServices(userId: string, dto: UpdateServicesDto) {
    const user = await this.getWorker(userId);
    const profile = user.workerProfile;
    if (!profile) throw new NotFoundException('Worker profile not found');
    const services = dto.services.map((service) => service.trim()).filter(Boolean);

    await this.prisma.$transaction(async (tx) => {
      await tx.service.deleteMany({
        where: { workerProfileId: profile.id },
      });
      if (services.length > 0) {
        await tx.service.createMany({
          data: services.map((name) => ({
            workerProfileId: profile.id,
            name,
          })),
        });
      }
    });

    return this.get(userId);
  }

  async updateRate(userId: string, dto: UpdateRateDto) {
    const user = await this.getWorker(userId);
    const profile = user.workerProfile;
    if (!profile) throw new NotFoundException('Worker profile not found');
    await this.prisma.workerProfile.update({
      where: { id: profile.id },
      data: { hourlyRate: new Prisma.Decimal(dto.hourlyRate) },
    });
    return this.get(userId);
  }

  async updateAvailability(userId: string, dto: UpdateAvailabilityDto) {
    const user = await this.getWorker(userId);
    const profile = user.workerProfile;
    if (!profile) throw new NotFoundException('Worker profile not found');
    await this.prisma.workerProfile.update({
      where: { id: profile.id },
      data: { availability: dto.availability as Prisma.InputJsonValue },
    });
    return this.get(userId);
  }

  async updateLocation(userId: string, dto: UpdateLocationDto) {
    const user = await this.getWorker(userId);
    const profile = user.workerProfile;
    if (!profile) throw new NotFoundException('Worker profile not found');
    await this.prisma.workerProfile.update({
      where: { id: profile.id },
      data: {
        country: dto.country?.trim() || null,
        locality: dto.locality?.trim() || null,
        address: dto.address.trim(),
      },
    });
    return this.get(userId);
  }
}
