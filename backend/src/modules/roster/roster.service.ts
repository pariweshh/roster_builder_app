import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { StoreService } from '../store/store.service';
import { EmployeeService } from '../employee/employee.service';
import { RosterGeneratorService } from './roster-generator.service';
import {
  CreateRosterDto,
  CreateShiftDto,
  UpdateShiftDto,
  GenerateRosterDto,
} from './dto';
import { RosterStatus, ShiftStatus } from '@prisma/client';

@Injectable()
export class RosterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storeService: StoreService,
    private readonly employeeService: EmployeeService,
    private readonly rosterGenerator: RosterGeneratorService,
  ) {}

  /**
   * Create an empty roster
   */
  async create(
    managerId: string,
    storeId: string,
    createRosterDto: CreateRosterDto,
  ) {
    await this.storeService.findOne(managerId, storeId);

    const weekStartDate = this.validateAndGetMonday(
      createRosterDto.weekStartDate,
    );

    // Check if roster already exists for this week
    const existingRoster = await this.prisma.roster.findUnique({
      where: {
        storeId_weekStartDate: {
          storeId,
          weekStartDate,
        },
      },
    });

    if (existingRoster) {
      throw new ConflictException('A roster already exists for this week');
    }

    const roster = await this.prisma.roster.create({
      data: {
        storeId,
        weekStartDate,
        fortnightWeek: createRosterDto.fortnightWeek ?? 1,
      },
      include: {
        shifts: {
          include: {
            employee: true,
          },
        },
      },
    });

    return roster;
  }

  /**
   * Generate roster with shifts automatically
   */
  async generateRoster(
    managerId: string,
    storeId: string,
    generateRosterDto: GenerateRosterDto,
  ) {
    // const store = await this.storeService.findOne(managerId, storeId);
    const weekStartDate = this.validateAndGetMonday(
      generateRosterDto.weekStartDate,
    );
    const fortnightWeek = generateRosterDto.fortnightWeek ?? 1;

    // Get or create roster
    let roster = await this.prisma.roster.findUnique({
      where: {
        storeId_weekStartDate: {
          storeId,
          weekStartDate,
        },
      },
    });

    if (roster && roster.status === RosterStatus.PUBLISHED) {
      throw new BadRequestException('Cannot regenerate a published roster');
    }

    if (!roster) {
      roster = await this.prisma.roster.create({
        data: {
          storeId,
          weekStartDate,
          fortnightWeek,
        },
      });
    }

    // Get employees with availability
    const employees = await this.prisma.employee.findMany({
      where: {
        storeId,
        isActive: true,
      },
      include: {
        availabilities: true,
      },
    });

    if (employees.length === 0) {
      throw new BadRequestException('No active employees found for this store');
    }

    // Get daily budgets
    const budgets = await this.prisma.storeDailyBudget.findMany({
      where: { storeId },
    });

    if (budgets.length === 0) {
      throw new BadRequestException(
        'No daily budgets configured for this store',
      );
    }

    // Get existing hours in fortnight (if week 2)
    const existingHours = new Map<string, number>();
    if (fortnightWeek === 2) {
      const previousWeekStart = new Date(weekStartDate);
      previousWeekStart.setDate(previousWeekStart.getDate() - 7);

      const previousRoster = await this.prisma.roster.findUnique({
        where: {
          storeId_weekStartDate: {
            storeId,
            weekStartDate: previousWeekStart,
          },
        },
        include: {
          shifts: true,
        },
      });

      if (previousRoster) {
        previousRoster.shifts.forEach((shift) => {
          const current = existingHours.get(shift.employeeId) ?? 0;
          existingHours.set(shift.employeeId, current + shift.hours);
        });
      }
    }

    // Generate shifts
    const result = this.rosterGenerator.generateRoster(
      employees,
      budgets,
      weekStartDate,
      fortnightWeek,
      existingHours,
    );

    // Clear existing shifts if not respecting them
    if (!generateRosterDto.respectExistingShifts) {
      await this.prisma.shift.deleteMany({
        where: { rosterId: roster.id },
      });
    }

    // Create new shifts
    await this.prisma.$transaction(
      result.shifts.map((shift) =>
        this.prisma.shift.create({
          data: {
            rosterId: roster.id,
            employeeId: shift.employeeId,
            date: shift.date,
            startTime: shift.startTime,
            endTime: shift.endTime,
            hours: shift.hours,
            status: ShiftStatus.SCHEDULED,
          },
        }),
      ),
    );

    // Update roster totals and warnings
    const updatedRoster = await this.prisma.roster.update({
      where: { id: roster.id },
      data: {
        totalScheduledHours: result.totalScheduledHours,
        totalBudgetedHours: result.totalBudgetedHours,
        warnings: result.warnings.map((w) => w.message),
      },
      include: {
        shifts: {
          include: {
            employee: true,
          },
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        },
      },
    });

    return {
      roster: updatedRoster,
      generationResult: {
        totalScheduledHours: result.totalScheduledHours,
        totalBudgetedHours: result.totalBudgetedHours,
        warnings: result.warnings,
      },
    };
  }

  /**
   * Get all rosters for a store
   */
  async findAllByStore(managerId: string, storeId: string) {
    await this.storeService.findOne(managerId, storeId);

    const rosters = await this.prisma.roster.findMany({
      where: { storeId },
      include: {
        _count: {
          select: { shifts: true },
        },
      },
      orderBy: { weekStartDate: 'desc' },
    });

    return rosters;
  }

  /**
   * Get a single roster with all shifts
   */
  async findOne(managerId: string, storeId: string, rosterId: string) {
    await this.storeService.findOne(managerId, storeId);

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

    if (!roster) {
      throw new NotFoundException('Roster not found');
    }

    if (roster.storeId !== storeId) {
      throw new NotFoundException('Roster not found in this store');
    }

    return roster;
  }

  /**
   * Add a shift to a roster
   */
  async addShift(
    managerId: string,
    storeId: string,
    rosterId: string,
    createShiftDto: CreateShiftDto,
  ) {
    const roster = await this.findOne(managerId, storeId, rosterId);

    if (roster.status === RosterStatus.PUBLISHED) {
      throw new BadRequestException('Cannot modify a published roster');
    }

    // Validate employee belongs to store
    await this.employeeService.findOne(
      managerId,
      storeId,
      createShiftDto.employeeId,
    );

    // Validate shift date is within roster week
    const shiftDate = new Date(createShiftDto.date);
    const weekEnd = new Date(roster.weekStartDate);
    weekEnd.setDate(weekEnd.getDate() + 6);

    if (shiftDate < roster.weekStartDate || shiftDate > weekEnd) {
      throw new BadRequestException(
        'Shift date must be within the roster week',
      );
    }

    // Calculate hours
    const hours = this.calculateShiftHours(
      createShiftDto.startTime,
      createShiftDto.endTime,
    );

    const shift = await this.prisma.shift.create({
      data: {
        rosterId,
        employeeId: createShiftDto.employeeId,
        date: shiftDate,
        startTime: createShiftDto.startTime,
        endTime: createShiftDto.endTime,
        hours,
        notes: createShiftDto.notes,
      },
      include: {
        employee: true,
      },
    });

    // Update roster totals
    await this.updateRosterTotals(rosterId);

    return shift;
  }

  /**
   * Update a shift
   */
  async updateShift(
    managerId: string,
    storeId: string,
    rosterId: string,
    shiftId: string,
    updateShiftDto: UpdateShiftDto,
  ) {
    const roster = await this.findOne(managerId, storeId, rosterId);

    if (roster.status === RosterStatus.PUBLISHED && !updateShiftDto.status) {
      throw new BadRequestException(
        'Can only update status on published rosters',
      );
    }

    const shift = roster.shifts.find((s) => s.id === shiftId);
    if (!shift) {
      throw new NotFoundException('Shift not found in this roster');
    }

    // Calculate new hours if times changed
    let hours = shift.hours;
    const startTime = updateShiftDto.startTime ?? shift.startTime;
    const endTime = updateShiftDto.endTime ?? shift.endTime;

    if (updateShiftDto.startTime || updateShiftDto.endTime) {
      hours = this.calculateShiftHours(startTime, endTime);
    }

    // Validate new employee if changing
    if (
      updateShiftDto.employeeId &&
      updateShiftDto.employeeId !== shift.employeeId
    ) {
      await this.employeeService.findOne(
        managerId,
        storeId,
        updateShiftDto.employeeId,
      );
    }

    const updatedShift = await this.prisma.shift.update({
      where: { id: shiftId },
      data: {
        ...updateShiftDto,
        hours,
      },
      include: {
        employee: true,
      },
    });

    // Update roster totals
    await this.updateRosterTotals(rosterId);

    return updatedShift;
  }

  /**
   * Delete a shift
   */
  async deleteShift(
    managerId: string,
    storeId: string,
    rosterId: string,
    shiftId: string,
  ) {
    const roster = await this.findOne(managerId, storeId, rosterId);

    if (roster.status === RosterStatus.PUBLISHED) {
      throw new BadRequestException(
        'Cannot delete shifts from a published roster',
      );
    }

    const shift = roster.shifts.find((s) => s.id === shiftId);
    if (!shift) {
      throw new NotFoundException('Shift not found in this roster');
    }

    await this.prisma.shift.delete({
      where: { id: shiftId },
    });

    // Update roster totals
    await this.updateRosterTotals(rosterId);

    return { message: 'Shift deleted successfully' };
  }

  /**
   * Publish a roster
   */
  async publishRoster(managerId: string, storeId: string, rosterId: string) {
    const roster = await this.findOne(managerId, storeId, rosterId);

    if (roster.status === RosterStatus.PUBLISHED) {
      throw new BadRequestException('Roster is already published');
    }

    if (roster.shifts.length === 0) {
      throw new BadRequestException('Cannot publish an empty roster');
    }

    const publishedRoster = await this.prisma.roster.update({
      where: { id: rosterId },
      data: {
        status: RosterStatus.PUBLISHED,
        publishedAt: new Date(),
      },
      include: {
        shifts: {
          include: {
            employee: true,
          },
          orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        },
      },
    });

    return publishedRoster;
  }

  /**
   * Archive a roster
   */
  async archiveRoster(managerId: string, storeId: string, rosterId: string) {
    // const roster = await this.findOne(managerId, storeId, rosterId);

    const archivedRoster = await this.prisma.roster.update({
      where: { id: rosterId },
      data: {
        status: RosterStatus.ARCHIVED,
      },
    });

    return archivedRoster;
  }

  /**
   * Delete a roster (only drafts)
   */
  async deleteRoster(managerId: string, storeId: string, rosterId: string) {
    const roster = await this.findOne(managerId, storeId, rosterId);

    if (roster.status !== RosterStatus.DRAFT) {
      throw new BadRequestException('Only draft rosters can be deleted');
    }

    await this.prisma.roster.delete({
      where: { id: rosterId },
    });

    return { message: 'Roster deleted successfully' };
  }

  /**
   * Get roster by week start date
   */
  async findByWeek(managerId: string, storeId: string, weekStartDate: string) {
    await this.storeService.findOne(managerId, storeId);

    const monday = this.validateAndGetMonday(weekStartDate);

    const roster = await this.prisma.roster.findUnique({
      where: {
        storeId_weekStartDate: {
          storeId,
          weekStartDate: monday,
        },
      },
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

    return roster;
  }

  /**
   * Get employee hours summary for a roster
   */
  async getEmployeeHoursSummary(
    managerId: string,
    storeId: string,
    rosterId: string,
  ) {
    const roster = await this.findOne(managerId, storeId, rosterId);

    const employees = await this.prisma.employee.findMany({
      where: { storeId, isActive: true },
    });

    const summary = employees.map((emp) => {
      const employeeShifts = roster.shifts.filter(
        (s) => s.employeeId === emp.id,
      );
      const scheduledHours = employeeShifts.reduce(
        (sum, s) => sum + s.hours,
        0,
      );
      const weeklyTarget = emp.contractHours / 2;

      return {
        employeeId: emp.id,
        employeeName: `${emp.firstName} ${emp.lastName}`,
        role: emp.role,
        contractHours: emp.contractHours,
        weeklyTarget,
        scheduledHours,
        difference: scheduledHours - weeklyTarget,
        shiftsCount: employeeShifts.length,
      };
    });

    return {
      rosterId,
      weekStartDate: roster.weekStartDate,
      fortnightWeek: roster.fortnightWeek,
      totalBudgetedHours: roster.totalBudgetedHours,
      totalScheduledHours: roster.totalScheduledHours,
      employees: summary,
    };
  }

  /**
   * Validate date is a Monday and return as Date object
   */
  private validateAndGetMonday(dateString: string): Date {
    const date = new Date(dateString);

    if (isNaN(date.getTime())) {
      throw new BadRequestException('Invalid date format');
    }

    // Check if it's a Monday (0 = Sunday, 1 = Monday)
    if (date.getDay() !== 1) {
      throw new BadRequestException('Week start date must be a Monday');
    }

    // Set to start of day
    date.setHours(0, 0, 0, 0);

    return date;
  }

  /**
   * Calculate shift hours from start and end time
   */
  private calculateShiftHours(startTime: string, endTime: string): number {
    const [startHour, startMin] = startTime.split(':').map(Number);
    const [endHour, endMin] = endTime.split(':').map(Number);

    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;

    if (endMinutes <= startMinutes) {
      throw new BadRequestException('End time must be after start time');
    }

    return (endMinutes - startMinutes) / 60;
  }

  /**
   * Update roster totals after shift changes
   */
  private async updateRosterTotals(rosterId: string) {
    const shifts = await this.prisma.shift.findMany({
      where: { rosterId },
    });

    const totalScheduledHours = shifts.reduce((sum, s) => sum + s.hours, 0);

    await this.prisma.roster.update({
      where: { id: rosterId },
      data: { totalScheduledHours },
    });
  }
}
