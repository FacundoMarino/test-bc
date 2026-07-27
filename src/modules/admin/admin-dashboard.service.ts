import { Injectable } from '@nestjs/common';
import {
  VerificationStatus,
  WorkerSubscriptionStatus,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AdminDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard() {
    const [
      pendingVerifications,
      workersCount,
      clientsCount,
      verifiedCount,
      rejectedCount,
      activeSubs,
      pausedOrNoneSubs,
      weeklyWorkers,
      activePlanPrices,
    ] = await Promise.all([
      this.prisma.workerProfile.count({
        where: { verificationStatus: VerificationStatus.PENDING },
      }),
      this.prisma.workerProfile.count(),
      this.prisma.clientProfile.count(),
      this.prisma.workerProfile.count({
        where: { verificationStatus: VerificationStatus.VERIFIED },
      }),
      this.prisma.workerProfile.count({
        where: { verificationStatus: VerificationStatus.REJECTED },
      }),
      this.prisma.workerProfile.count({
        where: { subscriptionStatus: WorkerSubscriptionStatus.ACTIVE },
      }),
      this.prisma.workerProfile.count({
        where: {
          subscriptionStatus: {
            in: [WorkerSubscriptionStatus.NONE, WorkerSubscriptionStatus.PAUSED],
          },
        },
      }),
      this.getWeeklyWorkerSignups(),
      this.prisma.planCatalog.findMany({
        where: { isActive: true },
        select: { price: true },
      }),
    ]);

    const decided = verifiedCount + rejectedCount;
    const approvalRate =
      decided > 0 ? Math.round((verifiedCount / decided) * 100) : 0;

    const avgPlanPrice =
      activePlanPrices.length > 0
        ? activePlanPrices.reduce((sum, p) => sum + Number(p.price), 0) /
          activePlanPrices.length
        : 3.8;

    const mrr = Math.round(activeSubs * avgPlanPrice);

    return {
      kpis: {
        pendingVerifications,
        totalUsers: workersCount + clientsCount,
        clientsCount,
        workersCount,
        mrr,
        approvalRate,
        activeSubscriptions: activeSubs,
        inactiveSubscriptions: pausedOrNoneSubs,
      },
      weeklyBars: weeklyWorkers,
    };
  }

  private async getWeeklyWorkerSignups() {
    const now = new Date();
    const weeks: { label: string; value: number }[] = [];

    for (let i = 7; i >= 0; i--) {
      const end = new Date(now);
      end.setDate(end.getDate() - i * 7);
      end.setHours(23, 59, 59, 999);

      const start = new Date(end);
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);

      const value = await this.prisma.workerProfile.count({
        where: {
          createdAt: {
            gte: start,
            lte: end,
          },
        },
      });

      const label = `${start.getDate()}/${start.getMonth() + 1}`;
      weeks.push({ label, value });
    }

    return weeks;
  }
}
