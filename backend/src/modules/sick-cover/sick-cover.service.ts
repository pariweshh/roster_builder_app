import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { StoreService } from '../store/store.service';
import { ReportSickDto, AssignCoverDto } from './dto';
import { AvailableCoverEmployee, CoverSearchResult } from './types';
import {
  ShiftStatus,
  ShiftHistoryAction,
  DayOfWeek,
  Prisma,
} from '@prisma/client';

interface RosterRulesConfig {
  minRestBetweenShifts?: number;
  maxDailyHours?: number;
}

interface ShiftForCalculation {
  date: Date;
  hours: number;
  startTime: string;
  endTime: string;
}
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SickCoverService {
  private readonly minRestBetweenShifts: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storeService: StoreService,
    private readonly configService: ConfigService,
  ) {
    const rosterRules =
      this.configService.get<RosterRulesConfig>('rosterRules');
    this.minRestBetweenShifts = rosterRules?.minRestBetweenShifts ?? 11;
  }

  /**
   * Report an employee as sick for a shift
   */
  async reportSick(
    managerId: string,
    storeId: string,
    reportSickDto: ReportSickDto,
  ) {
    await this.storeService.findOne(managerId, storeId);

    const { shiftId, reason } = reportSickDto;

    // Get the shift
    const shift = await this.prisma.shift.findUnique({
      where: { id: shiftId },
      include: {
        employee: true,
        roster: true,
      },
    });

    if (!shift) {
      throw new NotFoundException('Shift not found');
    }

    if (shift.roster.storeId !== storeId) {
      throw new NotFoundException('Shift not found in this store');
    }

    if (shift.status === ShiftStatus.SICK) {
      throw new BadRequestException('This shift is already marked as sick');
    }

    if (shift.status === ShiftStatus.CANCELLED) {
      throw new BadRequestException('Cannot report sick for a cancelled shift');
    }

    // Update shift status
    const updatedShift = await this.prisma.shift.update({
      where: { id: shiftId },
      data: {
        status: ShiftStatus.SICK,
      },
      include: {
        employee: true,
      },
    });

    // Create history entry
    await this.prisma.shiftHistory.create({
      data: {
        shiftId,
        action: ShiftHistoryAction.SICK_REPORTED,
        description: reason || 'Employee reported sick',
        sickEmployeeId: shift.employeeId,
        previousData: {
          status: shift.status,
        },
        newData: {
          status: ShiftStatus.SICK,
        },
      },
    });

    return updatedShift;
  }

  /**
   * Find available employees to cover a sick shift
   */
  async findAvailableCover(
    managerId: string,
    storeId: string,
    shiftId: string,
  ): Promise<CoverSearchResult> {
    await this.storeService.findOne(managerId, storeId);

    // Get the shift that needs covering
    const shift = await this.prisma.shift.findUnique({
      where: { id: shiftId },
      include: {
        employee: true,
        roster: true,
      },
    });

    if (!shift) {
      throw new NotFoundException('Shift not found');
    }

    if (shift.roster.storeId !== storeId) {
      throw new NotFoundException('Shift not found in this store');
    }

    // Get day of week for the shift
    const shiftDate = new Date(shift.date);
    const dayOfWeek = this.getDayOfWeek(shiftDate);

    // Get all active employees except the sick one
    const employees = await this.prisma.employee.findMany({
      where: {
        storeId,
        isActive: true,
        id: { not: shift.employeeId },
      },
      include: {
        availabilities: true,
        shifts: {
          where: {
            roster: {
              storeId,
            },
            status: { in: [ShiftStatus.SCHEDULED, ShiftStatus.COVERED] },
          },
          include: {
            roster: true,
          },
        },
      },
    });

    // Get fortnight date range
    const { fortnightStart, fortnightEnd } = this.getFortnightRange(
      shift.roster.weekStartDate,
      shift.roster.fortnightWeek,
    );

    const availableEmployees: AvailableCoverEmployee[] = [];

    for (const employee of employees) {
      // Check if employee is available on this day
      const availability = employee.availabilities.find(
        (a) => a.dayOfWeek === dayOfWeek && a.isAvailable,
      );

      if (!availability) {
        continue;
      }

      // Check if availability covers the shift time
      const canCoverFullShift = this.canCoverShiftTime(
        availability.startTime,
        availability.endTime,
        shift.startTime,
        shift.endTime,
      );

      // Check if employee already has a shift on this day
      const hasShiftOnDay = employee.shifts.some(
        (s) => new Date(s.date).toDateString() === shiftDate.toDateString(),
      );

      if (hasShiftOnDay) {
        continue;
      }

      // Calculate hours
      const scheduledHoursThisWeek = this.calculateWeeklyHours(
        employee.shifts,
        shift.roster.weekStartDate,
      );

      const scheduledHoursThisFortnight = this.calculateFortnightHours(
        employee.shifts,
        fortnightStart,
        fortnightEnd,
      );

      // Check rest period
      const lastShiftEnd = this.getLastShiftEnd(employee.shifts, shiftDate);
      const restHours = lastShiftEnd
        ? this.calculateRestHours(lastShiftEnd, shiftDate, shift.startTime)
        : null;

      if (restHours !== null && restHours < this.minRestBetweenShifts) {
        continue;
      }

      const hoursUntilContract =
        employee.contractHours - scheduledHoursThisFortnight;

      availableEmployees.push({
        id: employee.id,
        firstName: employee.firstName,
        lastName: employee.lastName,
        phone: employee.phone,
        email: employee.email,
        role: employee.role,
        priority: employee.priority,
        contractHours: employee.contractHours,
        scheduledHoursThisWeek,
        scheduledHoursThisFortnight,
        availabilityStart: availability.startTime,
        availabilityEnd: availability.endTime,
        canCoverFullShift,
        hoursUntilContract,
        lastShiftEnd,
        restHoursSinceLastShift: restHours,
      });
    }

    // Sort by recommendation score
    const sortedEmployees = this.sortByRecommendation(
      availableEmployees,
      shift.employee.role,
    );

    return {
      shift: {
        id: shift.id,
        date: shift.date,
        startTime: shift.startTime,
        endTime: shift.endTime,
        hours: shift.hours,
        originalEmployee: {
          id: shift.employee.id,
          firstName: shift.employee.firstName,
          lastName: shift.employee.lastName,
          role: shift.employee.role,
        },
      },
      availableEmployees: sortedEmployees,
      recommendedEmployee:
        sortedEmployees.length > 0 ? sortedEmployees[0] : null,
    };
  }

  /**
   * Assign an employee to cover a sick shift
   */
  async assignCover(
    managerId: string,
    storeId: string,
    assignCoverDto: AssignCoverDto,
  ) {
    await this.storeService.findOne(managerId, storeId);

    const { shiftId, coverEmployeeId } = assignCoverDto;

    // Get the shift
    const shift = await this.prisma.shift.findUnique({
      where: { id: shiftId },
      include: {
        employee: true,
        roster: true,
      },
    });

    if (!shift) {
      throw new NotFoundException('Shift not found');
    }

    if (shift.roster.storeId !== storeId) {
      throw new NotFoundException('Shift not found in this store');
    }

    if (shift.status !== ShiftStatus.SICK) {
      throw new BadRequestException('Can only assign cover for sick shifts');
    }

    // Verify cover employee exists and belongs to store
    const coverEmployee = await this.prisma.employee.findUnique({
      where: { id: coverEmployeeId },
    });

    if (!coverEmployee || coverEmployee.storeId !== storeId) {
      throw new NotFoundException('Cover employee not found in this store');
    }

    if (!coverEmployee.isActive) {
      throw new BadRequestException('Cover employee is not active');
    }

    // Update shift
    const updatedShift = await this.prisma.shift.update({
      where: { id: shiftId },
      data: {
        status: ShiftStatus.COVERED,
        coveredById: coverEmployeeId,
      },
      include: {
        employee: true,
        coveredBy: true,
      },
    });

    // Create history entry
    await this.prisma.shiftHistory.create({
      data: {
        shiftId,
        action: ShiftHistoryAction.COVERED,
        description: `Shift covered by ${coverEmployee.firstName} ${coverEmployee.lastName}`,
        sickEmployeeId: shift.employeeId,
        coverEmployeeId,
        previousData: {
          status: ShiftStatus.SICK,
          coveredById: null,
        },
        newData: {
          status: ShiftStatus.COVERED,
          coveredById: coverEmployeeId,
        },
      },
    });

    return updatedShift;
  }

  /**
   * Cancel sick status and restore shift
   */
  async cancelSick(managerId: string, storeId: string, shiftId: string) {
    await this.storeService.findOne(managerId, storeId);

    const shift = await this.prisma.shift.findUnique({
      where: { id: shiftId },
      include: {
        roster: true,
      },
    });

    if (!shift) {
      throw new NotFoundException('Shift not found');
    }

    if (shift.roster.storeId !== storeId) {
      throw new NotFoundException('Shift not found in this store');
    }

    if (
      shift.status !== ShiftStatus.SICK &&
      shift.status !== ShiftStatus.COVERED
    ) {
      throw new BadRequestException('Shift is not marked as sick or covered');
    }

    const previousStatus = shift.status;
    const previousCoveredBy = shift.coveredById;

    const updatedShift = await this.prisma.shift.update({
      where: { id: shiftId },
      data: {
        status: ShiftStatus.SCHEDULED,
        coveredById: null,
      },
      include: {
        employee: true,
      },
    });

    // Create history entry
    await this.prisma.shiftHistory.create({
      data: {
        shiftId,
        action: ShiftHistoryAction.RESTORED,
        description: 'Sick status cancelled, shift restored',
        previousData: {
          status: previousStatus,
          coveredById: previousCoveredBy,
        },
        newData: {
          status: ShiftStatus.SCHEDULED,
          coveredById: null,
        },
      },
    });

    return updatedShift;
  }

  /**
   * Get sick leave history for a store
   */
  async getSickHistory(
    managerId: string,
    storeId: string,
    options?: {
      employeeId?: string;
      startDate?: string;
      endDate?: string;
      limit?: number;
    },
  ) {
    await this.storeService.findOne(managerId, storeId);

    const where: Prisma.ShiftHistoryWhereInput = {
      action: {
        in: [ShiftHistoryAction.SICK_REPORTED, ShiftHistoryAction.COVERED],
      },
      shift: {
        roster: {
          storeId,
        },
      },
      ...(options?.employeeId && { sickEmployeeId: options.employeeId }),
      ...(options?.startDate || options?.endDate
        ? {
            createdAt: {
              ...(options?.startDate && { gte: new Date(options.startDate) }),
              ...(options?.endDate && { lte: new Date(options.endDate) }),
            },
          }
        : {}),
    };

    const history = await this.prisma.shiftHistory.findMany({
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
      take: options?.limit ?? 50,
    });

    return history;
  }

  /**
   * Get sick leave statistics for a store
   */
  async getSickStatistics(
    managerId: string,
    storeId: string,
    startDate: string,
    endDate: string,
  ) {
    await this.storeService.findOne(managerId, storeId);

    const start = new Date(startDate);
    const end = new Date(endDate);

    // Get all sick history entries in date range
    const sickEntries = await this.prisma.shiftHistory.findMany({
      where: {
        action: ShiftHistoryAction.SICK_REPORTED,
        createdAt: {
          gte: start,
          lte: end,
        },
        shift: {
          roster: {
            storeId,
          },
        },
      },
      include: {
        sickEmployee: true,
        shift: true,
      },
    });

    // Get covered entries
    const coveredEntries = await this.prisma.shiftHistory.findMany({
      where: {
        action: ShiftHistoryAction.COVERED,
        createdAt: {
          gte: start,
          lte: end,
        },
        shift: {
          roster: {
            storeId,
          },
        },
      },
    });

    // Calculate statistics by employee
    const employeeStats = new Map<
      string,
      { name: string; sickCount: number; hoursLost: number }
    >();

    sickEntries.forEach((entry) => {
      if (entry.sickEmployee) {
        const key = entry.sickEmployee.id;
        const existing = employeeStats.get(key) || {
          name: `${entry.sickEmployee.firstName} ${entry.sickEmployee.lastName}`,
          sickCount: 0,
          hoursLost: 0,
        };
        existing.sickCount += 1;
        existing.hoursLost += entry.shift.hours;
        employeeStats.set(key, existing);
      }
    });

    return {
      period: { startDate, endDate },
      totalSickReports: sickEntries.length,
      totalCovered: coveredEntries.length,
      coverageRate:
        sickEntries.length > 0
          ? ((coveredEntries.length / sickEntries.length) * 100).toFixed(1) +
            '%'
          : '0%',
      totalHoursLost: sickEntries.reduce((sum, e) => sum + e.shift.hours, 0),
      byEmployee: Array.from(employeeStats.values()).sort(
        (a, b) => b.sickCount - a.sickCount,
      ),
    };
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

  private canCoverShiftTime(
    availStart: string,
    availEnd: string,
    shiftStart: string,
    shiftEnd: string,
  ): boolean {
    const [availStartH, availStartM] = availStart.split(':').map(Number);
    const [availEndH, availEndM] = availEnd.split(':').map(Number);
    const [shiftStartH, shiftStartM] = shiftStart.split(':').map(Number);
    const [shiftEndH, shiftEndM] = shiftEnd.split(':').map(Number);

    const availStartMins = availStartH * 60 + availStartM;
    const availEndMins = availEndH * 60 + availEndM;
    const shiftStartMins = shiftStartH * 60 + shiftStartM;
    const shiftEndMins = shiftEndH * 60 + shiftEndM;

    return availStartMins <= shiftStartMins && availEndMins >= shiftEndMins;
  }

  private calculateWeeklyHours(
    shifts: ShiftForCalculation[],
    weekStartDate: Date,
  ): number {
    const weekEnd = new Date(weekStartDate);
    weekEnd.setDate(weekEnd.getDate() + 6);

    return shifts
      .filter((s: ShiftForCalculation) => {
        const shiftDate = new Date(s.date);
        return shiftDate >= weekStartDate && shiftDate <= weekEnd;
      })
      .reduce((sum: number, s: ShiftForCalculation) => sum + s.hours, 0);
  }

  private calculateFortnightHours(
    shifts: ShiftForCalculation[],
    start: Date,
    end: Date,
  ): number {
    return shifts
      .filter((s: ShiftForCalculation) => {
        const shiftDate = new Date(s.date);
        return shiftDate >= start && shiftDate <= end;
      })
      .reduce((sum: number, s: ShiftForCalculation) => sum + s.hours, 0);
  }

  private getFortnightRange(weekStartDate: Date, fortnightWeek: number) {
    let fortnightStart: Date;
    let fortnightEnd: Date;

    if (fortnightWeek === 1) {
      fortnightStart = new Date(weekStartDate);
      fortnightEnd = new Date(weekStartDate);
      fortnightEnd.setDate(fortnightEnd.getDate() + 13);
    } else {
      fortnightStart = new Date(weekStartDate);
      fortnightStart.setDate(fortnightStart.getDate() - 7);
      fortnightEnd = new Date(weekStartDate);
      fortnightEnd.setDate(fortnightEnd.getDate() + 6);
    }

    return { fortnightStart, fortnightEnd };
  }

  private getLastShiftEnd(
    shifts: ShiftForCalculation[],
    beforeDate: Date,
  ): Date | null {
    const previousShifts = shifts
      .filter((s: ShiftForCalculation) => new Date(s.date) < beforeDate)
      .sort(
        (a: ShiftForCalculation, b: ShiftForCalculation) =>
          new Date(b.date).getTime() - new Date(a.date).getTime(),
      );

    if (previousShifts.length === 0) {
      return null;
    }

    const lastShift: ShiftForCalculation = previousShifts[0];
    const [hours, minutes] = lastShift.endTime.split(':').map(Number);
    const endDate = new Date(lastShift.date);
    endDate.setHours(hours, minutes, 0, 0);

    return endDate;
  }

  private calculateRestHours(
    lastShiftEnd: Date,
    shiftDate: Date,
    shiftStartTime: string,
  ): number {
    const [hours, minutes] = shiftStartTime.split(':').map(Number);
    const shiftStart = new Date(shiftDate);
    shiftStart.setHours(hours, minutes, 0, 0);

    return (shiftStart.getTime() - lastShiftEnd.getTime()) / (1000 * 60 * 60);
  }

  private sortByRecommendation(
    employees: AvailableCoverEmployee[],
    originalRole: string,
  ): AvailableCoverEmployee[] {
    return [...employees].sort((a, b) => {
      // 1. Prioritize same role
      const aRoleMatch = a.role === originalRole ? 1 : 0;
      const bRoleMatch = b.role === originalRole ? 1 : 0;
      if (aRoleMatch !== bRoleMatch) return bRoleMatch - aRoleMatch;

      // 2. Prioritize those who can cover full shift
      if (a.canCoverFullShift !== b.canCoverFullShift) {
        return a.canCoverFullShift ? -1 : 1;
      }

      // 3. Prioritize those who need hours to meet contract
      if (a.hoursUntilContract !== b.hoursUntilContract) {
        return b.hoursUntilContract - a.hoursUntilContract;
      }

      // 4. Prioritize by priority rating
      if (a.priority !== b.priority) {
        return b.priority - a.priority;
      }

      // 5. Prioritize those with fewer scheduled hours this week
      return a.scheduledHoursThisWeek - b.scheduledHoursThisWeek;
    });
  }
}
