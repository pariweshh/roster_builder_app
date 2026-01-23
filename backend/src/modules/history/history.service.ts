import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { StoreService } from '../store/store.service';
import { HistoryQueryDto, AnalyticsQueryDto } from './dto';
import {
  EmployeeHoursAnalytics,
  BudgetAnalytics,
  StoreAnalytics,
  FortnightReport,
} from './types';
import { ShiftStatus, DayOfWeek, RosterStatus, Prisma } from '@prisma/client';

@Injectable()
export class HistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storeService: StoreService,
  ) {}

  /**
   * Get shift history for a store
   */
  async getShiftHistory(
    managerId: string,
    storeId: string,
    query: HistoryQueryDto,
  ) {
    await this.storeService.findOne(managerId, storeId);

    const where: Prisma.ShiftHistoryWhereInput = {
      shift: {
        roster: {
          storeId,
        },
      },
      ...(query.employeeId && {
        OR: [
          { sickEmployeeId: query.employeeId },
          { coverEmployeeId: query.employeeId },
          { shift: { employeeId: query.employeeId } },
        ],
      }),
      ...(query.action && { action: query.action }),
      ...(query.startDate || query.endDate
        ? {
            createdAt: {
              ...(query.startDate && { gte: new Date(query.startDate) }),
              ...(query.endDate && { lte: new Date(query.endDate) }),
            },
          }
        : {}),
    };

    const [history, total] = await Promise.all([
      this.prisma.shiftHistory.findMany({
        where,
        include: {
          shift: {
            include: {
              employee: true,
              roster: true,
            },
          },
          sickEmployee: true,
          coverEmployee: true,
        },
        orderBy: { createdAt: 'desc' },
        take: query.limit ?? 50,
        skip: query.offset ?? 0,
      }),
      this.prisma.shiftHistory.count({ where }),
    ]);

    return {
      data: history,
      pagination: {
        total,
        limit: query.limit ?? 50,
        offset: query.offset ?? 0,
        hasMore: (query.offset ?? 0) + history.length < total,
      },
    };
  }

  /**
   * Get employee hours analytics
   */
  async getEmployeeHoursAnalytics(
    managerId: string,
    storeId: string,
    query: AnalyticsQueryDto,
  ): Promise<EmployeeHoursAnalytics[]> {
    await this.storeService.findOne(managerId, storeId);

    const startDate = new Date(query.startDate);
    const endDate = new Date(query.endDate);

    // Get employees
    const employeeWhere: Prisma.EmployeeWhereInput = {
      storeId,
      isActive: true,
      ...(query.employeeId && { id: query.employeeId }),
    };

    const employees = await this.prisma.employee.findMany({
      where: employeeWhere,
      include: {
        shifts: {
          where: {
            date: {
              gte: startDate,
              lte: endDate,
            },
            roster: {
              status: { in: [RosterStatus.PUBLISHED, RosterStatus.ARCHIVED] },
            },
          },
        },
      },
    });

    // Calculate weeks in period
    const weeks = Math.ceil(
      (endDate.getTime() - startDate.getTime()) / (7 * 24 * 60 * 60 * 1000),
    );

    return employees.map((emp) => {
      const scheduledShifts = emp.shifts.filter(
        (s) =>
          s.status === ShiftStatus.SCHEDULED ||
          s.status === ShiftStatus.COVERED,
      );
      const sickShifts = emp.shifts.filter(
        (s) => s.status === ShiftStatus.SICK,
      );
      const coveredShifts = emp.shifts.filter((s) => s.coveredById === emp.id);

      const totalScheduledHours = scheduledShifts.reduce(
        (sum, s) => sum + s.hours,
        0,
      );
      const sickHours = sickShifts.reduce((sum, s) => sum + s.hours, 0);
      const coveredHours = coveredShifts.reduce((sum, s) => sum + s.hours, 0);
      const totalWorkedHours = totalScheduledHours + coveredHours;

      // Contract hours for the period (fortnightly contract / 2 * weeks)
      const expectedHours = (emp.contractHours / 2) * weeks;
      const fulfillmentRate =
        expectedHours > 0
          ? ((totalWorkedHours / expectedHours) * 100).toFixed(1)
          : '0';

      return {
        employeeId: emp.id,
        employeeName: `${emp.firstName} ${emp.lastName}`,
        role: emp.role,
        contractHours: emp.contractHours,
        totalScheduledHours,
        totalWorkedHours,
        sickHours,
        coveredHours,
        contractFulfillmentRate: `${fulfillmentRate}%`,
        averageWeeklyHours:
          weeks > 0 ? Math.round((totalWorkedHours / weeks) * 10) / 10 : 0,
      };
    });
  }

  /**
   * Get budget analytics
   */
  async getBudgetAnalytics(
    managerId: string,
    storeId: string,
    query: AnalyticsQueryDto,
  ): Promise<BudgetAnalytics> {
    await this.storeService.findOne(managerId, storeId);

    const startDate = new Date(query.startDate);
    const endDate = new Date(query.endDate);

    // Get daily budgets
    const dailyBudgets = await this.prisma.storeDailyBudget.findMany({
      where: { storeId },
    });

    // Get rosters in period
    const rosters = await this.prisma.roster.findMany({
      where: {
        storeId,
        weekStartDate: {
          gte: startDate,
          lte: endDate,
        },
        status: { in: [RosterStatus.PUBLISHED, RosterStatus.ARCHIVED] },
      },
      include: {
        shifts: true,
      },
      orderBy: { weekStartDate: 'asc' },
    });

    // Calculate weeks
    const weeks = rosters.length;
    const weeklyBudget = dailyBudgets.reduce(
      (sum, b) => sum + b.budgetedHours,
      0,
    );
    const totalBudgetedHours = weeklyBudget * weeks;

    // Calculate scheduled hours
    const totalScheduledHours = rosters.reduce(
      (sum, r) => sum + r.totalScheduledHours,
      0,
    );

    // Calculate actual worked hours (excluding sick shifts)
    const totalActualHours = rosters.reduce((sum, r) => {
      const workedShifts = r.shifts.filter(
        (s) =>
          s.status === ShiftStatus.SCHEDULED ||
          s.status === ShiftStatus.COVERED,
      );
      return sum + workedShifts.reduce((shiftSum, s) => shiftSum + s.hours, 0);
    }, 0);

    // By day analysis
    const dayOrder: DayOfWeek[] = [
      DayOfWeek.MONDAY,
      DayOfWeek.TUESDAY,
      DayOfWeek.WEDNESDAY,
      DayOfWeek.THURSDAY,
      DayOfWeek.FRIDAY,
      DayOfWeek.SATURDAY,
      DayOfWeek.SUNDAY,
    ];

    const byDay = dayOrder.map((day) => {
      const budget = dailyBudgets.find((b) => b.dayOfWeek === day);
      const budgetedHours = (budget?.budgetedHours ?? 0) * weeks;

      let scheduledHours = 0;
      rosters.forEach((roster) => {
        roster.shifts.forEach((shift) => {
          const shiftDate = new Date(shift.date);
          const shiftDay = this.getDayOfWeek(shiftDate);
          if (shiftDay === day) {
            scheduledHours += shift.hours;
          }
        });
      });

      return {
        dayOfWeek: day,
        budgetedHours,
        scheduledHours,
        variance: scheduledHours - budgetedHours,
      };
    });

    // By week analysis
    const byWeek = rosters.map((roster) => ({
      weekStartDate: roster.weekStartDate.toISOString().split('T')[0],
      budgetedHours: weeklyBudget,
      scheduledHours: roster.totalScheduledHours,
      variance: roster.totalScheduledHours - weeklyBudget,
    }));

    const budgetVariance = totalScheduledHours - totalBudgetedHours;
    const budgetVariancePercentage =
      totalBudgetedHours > 0
        ? ((budgetVariance / totalBudgetedHours) * 100).toFixed(1)
        : '0';

    return {
      period: {
        startDate: query.startDate,
        endDate: query.endDate,
        weeks,
      },
      totalBudgetedHours,
      totalScheduledHours,
      totalActualHours,
      budgetVariance,
      budgetVariancePercentage: `${budgetVariancePercentage}%`,
      byDay,
      byWeek,
    };
  }

  /**
   * Get overall store analytics
   */
  async getStoreAnalytics(
    managerId: string,
    storeId: string,
    query: AnalyticsQueryDto,
  ): Promise<StoreAnalytics> {
    const store = await this.storeService.findOne(managerId, storeId);

    const startDate = new Date(query.startDate);
    const endDate = new Date(query.endDate);

    // Get employee count
    const employeeCount = await this.prisma.employee.count({
      where: { storeId, isActive: true },
    });

    // Get all shifts in period
    const shifts = await this.prisma.shift.findMany({
      where: {
        roster: {
          storeId,
          weekStartDate: {
            gte: startDate,
            lte: endDate,
          },
          status: { in: [RosterStatus.PUBLISHED, RosterStatus.ARCHIVED] },
        },
      },
      include: {
        employee: true,
      },
    });

    const totalShifts = shifts.length;
    const totalHoursScheduled = shifts.reduce((sum, s) => sum + s.hours, 0);

    // Calculate worked hours (non-sick)
    const workedShifts = shifts.filter(
      (s) =>
        s.status === ShiftStatus.SCHEDULED || s.status === ShiftStatus.COVERED,
    );
    const totalHoursWorked = workedShifts.reduce((sum, s) => sum + s.hours, 0);

    // Sick and coverage stats
    const sickShifts = shifts.filter((s) => s.status === ShiftStatus.SICK);
    const coveredShifts = shifts.filter(
      (s) => s.status === ShiftStatus.COVERED,
    );

    const sickRate =
      totalShifts > 0
        ? ((sickShifts.length / totalShifts) * 100).toFixed(1)
        : '0';
    const coverageRate =
      sickShifts.length > 0
        ? (
            (coveredShifts.length /
              (sickShifts.length + coveredShifts.length)) *
            100
          ).toFixed(1)
        : '100';

    // Budget adherence
    const rosters = await this.prisma.roster.findMany({
      where: {
        storeId,
        weekStartDate: {
          gte: startDate,
          lte: endDate,
        },
        status: { in: [RosterStatus.PUBLISHED, RosterStatus.ARCHIVED] },
      },
    });

    const totalBudgeted = rosters.reduce(
      (sum, r) => sum + r.totalBudgetedHours,
      0,
    );
    const budgetAdherence =
      totalBudgeted > 0
        ? ((totalHoursScheduled / totalBudgeted) * 100).toFixed(1)
        : '0';

    // Average shift length
    const averageShiftLength =
      totalShifts > 0
        ? Math.round((totalHoursScheduled / totalShifts) * 10) / 10
        : 0;

    // Top performers
    const employeeHours = new Map<
      string,
      { name: string; hours: number; shifts: number }
    >();
    workedShifts.forEach((shift) => {
      const key = shift.employeeId;
      const existing = employeeHours.get(key) || {
        name: `${shift.employee.firstName} ${shift.employee.lastName}`,
        hours: 0,
        shifts: 0,
      };
      existing.hours += shift.hours;
      existing.shifts += 1;
      employeeHours.set(key, existing);
    });

    const topPerformers = Array.from(employeeHours.entries())
      .map(([id, data]) => ({
        employeeId: id,
        employeeName: data.name,
        hoursWorked: data.hours,
        shiftsCompleted: data.shifts,
      }))
      .sort((a, b) => b.hoursWorked - a.hoursWorked)
      .slice(0, 5);

    return {
      store: {
        id: store.id,
        name: store.name,
      },
      period: {
        startDate: query.startDate,
        endDate: query.endDate,
      },
      employeeCount,
      totalShifts,
      totalHoursScheduled,
      totalHoursWorked,
      sickRate: `${sickRate}%`,
      coverageRate: `${coverageRate}%`,
      budgetAdherence: `${budgetAdherence}%`,
      averageShiftLength,
      topPerformers,
    };
  }

  /**
   * Get fortnight report
   */
  async getFortnightReport(
    managerId: string,
    storeId: string,
    fortnightStartDate: string,
  ): Promise<FortnightReport> {
    await this.storeService.findOne(managerId, storeId);

    const fortnightStart = new Date(fortnightStartDate);
    const week2Start = new Date(fortnightStart);
    week2Start.setDate(week2Start.getDate() + 7);
    const fortnightEnd = new Date(fortnightStart);
    fortnightEnd.setDate(fortnightEnd.getDate() + 13);

    // Get employees
    const employees = await this.prisma.employee.findMany({
      where: { storeId, isActive: true },
      include: {
        shifts: {
          where: {
            date: {
              gte: fortnightStart,
              lte: fortnightEnd,
            },
            status: { in: [ShiftStatus.SCHEDULED, ShiftStatus.COVERED] },
            roster: {
              status: { in: [RosterStatus.PUBLISHED, RosterStatus.ARCHIVED] },
            },
          },
        },
      },
      orderBy: [{ role: 'desc' }, { lastName: 'asc' }],
    });

    const employeeReports = employees.map((emp) => {
      const week1Hours = emp.shifts
        .filter((s) => new Date(s.date) < week2Start)
        .reduce((sum, s) => sum + s.hours, 0);

      const week2Hours = emp.shifts
        .filter((s) => new Date(s.date) >= week2Start)
        .reduce((sum, s) => sum + s.hours, 0);

      const totalHours = week1Hours + week2Hours;
      const variance = totalHours - emp.contractHours;

      let status: 'UNDER' | 'MET' | 'OVER';
      if (variance < -2) {
        status = 'UNDER';
      } else if (variance > 2) {
        status = 'OVER';
      } else {
        status = 'MET';
      }

      return {
        employeeId: emp.id,
        employeeName: `${emp.firstName} ${emp.lastName}`,
        role: emp.role,
        contractHours: emp.contractHours,
        week1Hours,
        week2Hours,
        totalHours,
        variance,
        status,
      };
    });

    const totals = {
      totalContractHours: employeeReports.reduce(
        (sum, e) => sum + e.contractHours,
        0,
      ),
      totalScheduledHours: employeeReports.reduce(
        (sum, e) => sum + e.totalHours,
        0,
      ),
      employeesUnderContract: employeeReports.filter(
        (e) => e.status === 'UNDER',
      ).length,
      employeesMetContract: employeeReports.filter((e) => e.status === 'MET')
        .length,
      employeesOverContract: employeeReports.filter((e) => e.status === 'OVER')
        .length,
    };

    return {
      fortnightStart: fortnightStartDate,
      fortnightEnd: fortnightEnd.toISOString().split('T')[0],
      employees: employeeReports,
      totals,
    };
  }

  /**
   * Export roster data as JSON (can be converted to CSV/Excel on frontend)
   */
  async exportRosterData(managerId: string, storeId: string, rosterId: string) {
    const store = await this.storeService.findOne(managerId, storeId);

    const roster = await this.prisma.roster.findUnique({
      where: { id: rosterId },
      include: {
        shifts: {
          include: {
            employee: true,
            coveredBy: true,
          },
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        },
      },
    });

    if (!roster || roster.storeId !== storeId) {
      throw new NotFoundException('Roster not found');
    }

    const exportData = {
      store: {
        name: store.name,
        address: store.address,
        city: store.city,
      },
      roster: {
        weekStartDate: roster.weekStartDate,
        status: roster.status,
        totalBudgetedHours: roster.totalBudgetedHours,
        totalScheduledHours: roster.totalScheduledHours,
      },
      shifts: roster.shifts.map((shift) => ({
        date: shift.date,
        dayOfWeek: this.getDayOfWeek(new Date(shift.date)),
        employeeName: `${shift.employee.firstName} ${shift.employee.lastName}`,
        employeeRole: shift.employee.role,
        startTime: shift.startTime,
        endTime: shift.endTime,
        hours: shift.hours,
        status: shift.status,
        coveredBy: shift.coveredBy
          ? `${shift.coveredBy.firstName} ${shift.coveredBy.lastName}`
          : null,
      })),
      generatedAt: new Date().toISOString(),
    };

    return exportData;
  }

  // ============ Helper Methods ============

  private getDayOfWeek(date: Date): DayOfWeek {
    const days: DayOfWeek[] = [
      DayOfWeek.SUNDAY,
      DayOfWeek.MONDAY,
      DayOfWeek.TUESDAY,
      DayOfWeek.WEDNESDAY,
      DayOfWeek.THURSDAY,
      DayOfWeek.FRIDAY,
      DayOfWeek.SATURDAY,
    ];
    return days[date.getDay()];
  }
}
