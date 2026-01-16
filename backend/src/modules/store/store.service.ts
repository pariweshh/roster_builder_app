import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CreateStoreDto,
  SetDailyBudgetDto,
  SetWeeklyBudgetsDto,
  UpdateStoreDto,
} from './dto';
import { DayOfWeek } from 'src/common/types/enums';

@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  //   create store
  async create(managerId: string, createStoreDto: CreateStoreDto) {
    const store = await this.prisma.store.create({
      data: {
        ...createStoreDto,
        managerId,
      },
      include: {
        budgets: true,
      },
    });

    return store;
  }

  //   get all stores for a manager
  async findAllStoresByManager(managerId: string) {
    const stores = await this.prisma.store.findMany({
      where: { managerId },
      include: {
        budgets: {
          orderBy: {
            dayOfWeek: 'asc',
          },
        },
        _count: {
          select: {
            employees: true,
            rosters: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return stores;
  }

  //   get single store by id
  async findOne(managerId: string, storeId: string) {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      include: {
        budgets: {
          orderBy: {
            dayOfWeek: 'asc',
          },
        },
        _count: {
          select: {
            employees: true,
            rosters: true,
          },
        },
      },
    });

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    if (store.managerId !== managerId) {
      throw new ForbiddenException('You do not have access to this store');
    }

    return store;
  }

  async update(
    managerId: string,
    storeId: string,
    updateStoreDto: UpdateStoreDto,
  ) {
    await this.findOne(managerId, storeId);

    const updatedStore = await this.prisma.store.update({
      where: { id: storeId },
      data: updateStoreDto,
      include: {
        budgets: {
          orderBy: {
            dayOfWeek: 'asc',
          },
        },
      },
    });

    return updatedStore;
  }

  async remove(managerId: string, storeId: string) {
    await this.findOne(managerId, storeId);

    await this.prisma.store.delete({
      where: {
        id: storeId,
      },
    });

    return { message: 'Store deleted Successfully' };
  }

  async setDailyBudget(
    managerId: string,
    storeId: string,
    setDailyBudgetDto: SetDailyBudgetDto,
  ) {
    // verify ownership
    await this.findOne(managerId, storeId);

    const { dayOfWeek, budgetedHours } = setDailyBudgetDto;

    const budget = await this.prisma.storeDailyBudget.upsert({
      where: {
        storeId_dayOfWeek: {
          storeId,
          dayOfWeek,
        },
      },
      update: {
        budgetedHours,
      },
      create: {
        storeId,
        dayOfWeek,
        budgetedHours,
      },
    });

    // update weekly budget hours total
    await this.recalculateWeeklyBudget(storeId);

    return budget;
  }

  //   set budgets for multiple days at once
  async setWeeklyBudgets(
    managerId: string,
    storeId: string,
    setWeeklyBudgetsDto: SetWeeklyBudgetsDto,
  ) {
    await this.findOne(managerId, storeId);

    const { dailyBudgets } = setWeeklyBudgetsDto;

    // use transaction to update all budgets atomically

    const results = await this.prisma.$transaction(
      dailyBudgets.map((budget) =>
        this.prisma.storeDailyBudget.upsert({
          where: {
            storeId_dayOfWeek: {
              storeId,
              dayOfWeek: budget.dayOfWeek,
            },
          },
          update: {
            budgetedHours: budget.budgetedHours,
          },
          create: {
            storeId,
            dayOfWeek: budget.dayOfWeek,
            budgetedHours: budget.budgetedHours,
          },
        }),
      ),
    );

    // update weekly budget hours total
    await this.recalculateWeeklyBudget(storeId);

    return results;
  }

  //   get all daily budgets for a store
  async getDailyBudgets(managerId: string, storeId: string) {
    await this.findOne(managerId, storeId);

    const budgets = await this.prisma.storeDailyBudget.findMany({
      where: { storeId },
      orderBy: { dayOfWeek: 'asc' },
    });

    // return all days, with 0 for days without a budget set
    const allDays: DayOfWeek[] = [
      DayOfWeek.MONDAY,
      DayOfWeek.TUESDAY,
      DayOfWeek.WEDNESDAY,
      DayOfWeek.THURSDAY,
      DayOfWeek.FRIDAY,
      DayOfWeek.SATURDAY,
      DayOfWeek.SUNDAY,
    ];

    return allDays.map((day) => {
      const existing = budgets.find((b) => String(b.dayOfWeek) === String(day));

      return {
        dayOfWeek: day,
        budgetedHours: existing?.budgetedHours || 0,
      };
    });
  }

  /**
   * Recalculate and update the weekly budget total
   */
  private async recalculateWeeklyBudget(storeId: string) {
    const budgets = await this.prisma.storeDailyBudget.findMany({
      where: { storeId },
    });

    const totalWeeklyHours = budgets.reduce(
      (sum, budget) => sum + budget.budgetedHours,
      0,
    );

    await this.prisma.store.update({
      where: { id: storeId },
      data: { weeklyBudgetHours: totalWeeklyHours },
    });
  }
}
