/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DayOfWeek, EmployeeRole } from '@prisma/client';
import {
  EmployeeWithAvailability,
  DailyBudget,
  ScheduledShift,
  EmployeeHoursTracker,
  GenerationWarning,
  GenerationResult,
} from './types';

@Injectable()
export class RosterGeneratorService {
  private readonly minShiftHours: number;
  private readonly maxShiftHours: number;
  private readonly absoluteMaxShiftHours: number;
  private readonly minRestBetweenShifts: number;

  private readonly MANAGEMENT_ROLES: EmployeeRole[] = [
    EmployeeRole.PERMANENT_SHIFT_MANAGER,
    EmployeeRole.ASSISTANT_STORE_MANAGER,
    EmployeeRole.STORE_MANAGER,
  ];

  private readonly DAYS_ORDER: DayOfWeek[] = [
    DayOfWeek.MONDAY,
    DayOfWeek.TUESDAY,
    DayOfWeek.WEDNESDAY,
    DayOfWeek.THURSDAY,
    DayOfWeek.FRIDAY,
    DayOfWeek.SATURDAY,
    DayOfWeek.SUNDAY,
  ];

  constructor(private readonly configService: ConfigService) {
    const rosterRules = this.configService.get('rosterRules');
    this.minShiftHours = rosterRules?.minShiftHours ?? 3;
    this.maxShiftHours = rosterRules?.maxShiftHours ?? 8;
    this.absoluteMaxShiftHours = rosterRules?.absoluteMaxShiftHours ?? 9;
    this.minRestBetweenShifts = rosterRules?.minRestBetweenShifts ?? 11;
  }

  /**
   * Generate roster shifts for a week
   */
  generateRoster(
    employees: EmployeeWithAvailability[],
    dailyBudgets: DailyBudget[],
    weekStartDate: Date,
    fortnightWeek: number,
    existingHoursInFortnight: Map<string, number> = new Map(),
  ): GenerationResult {
    const warnings: GenerationWarning[] = [];
    const shifts: ScheduledShift[] = [];

    // Initialize hours tracker
    const hoursTracker: EmployeeHoursTracker = {};
    employees.forEach((emp) => {
      hoursTracker[emp.id] = {
        scheduledHours: existingHoursInFortnight.get(emp.id) ?? 0,
        contractHours: emp.contractHours,
        priority: emp.priority,
        lastShiftEnd: null,
      };
    });

    // Process each day of the week
    this.DAYS_ORDER.forEach((dayOfWeek, dayIndex) => {
      const currentDate = new Date(weekStartDate);
      currentDate.setDate(currentDate.getDate() + dayIndex);

      const budget = dailyBudgets.find((b) => b.dayOfWeek === dayOfWeek);
      const budgetedHours = budget?.budgetedHours ?? 0;

      if (budgetedHours === 0) {
        return; // Skip days with no budget
      }

      const dayShifts = this.generateDayShifts(
        employees,
        dayOfWeek,
        currentDate,
        budgetedHours,
        hoursTracker,
        warnings,
      );

      shifts.push(...dayShifts);
    });

    // Check for employees not meeting contract hours
    this.checkContractHours(employees, hoursTracker, warnings, fortnightWeek);

    const totalScheduledHours = shifts.reduce((sum, s) => sum + s.hours, 0);
    const totalBudgetedHours = dailyBudgets.reduce(
      (sum, b) => sum + b.budgetedHours,
      0,
    );

    return {
      shifts,
      warnings,
      totalScheduledHours,
      totalBudgetedHours,
    };
  }

  /**
   * Generate shifts for a single day
   */
  private generateDayShifts(
    employees: EmployeeWithAvailability[],
    dayOfWeek: DayOfWeek,
    date: Date,
    budgetedHours: number,
    hoursTracker: EmployeeHoursTracker,
    warnings: GenerationWarning[],
  ): ScheduledShift[] {
    const dayShifts: ScheduledShift[] = [];
    let remainingBudget = budgetedHours;

    // Get available employees for this day
    const availableEmployees = this.getAvailableEmployees(
      employees,
      dayOfWeek,
      hoursTracker,
      date,
    );

    if (availableEmployees.length === 0) {
      warnings.push({
        type: 'INSUFFICIENT_STAFF',
        message: `No available employees for ${dayOfWeek}`,
        day: dayOfWeek,
      });
      return dayShifts;
    }

    // Ensure at least one manager starts in the morning
    const managerAssigned = this.assignMorningManager(
      availableEmployees,
      dayOfWeek,
      date,
      hoursTracker,
      dayShifts,
    );

    if (!managerAssigned) {
      warnings.push({
        type: 'NO_MANAGER',
        message: `No manager available to start in the morning on ${dayOfWeek}`,
        day: dayOfWeek,
      });
    }

    // Update remaining budget
    remainingBudget -= dayShifts.reduce((sum, s) => sum + s.hours, 0);

    // Sort remaining employees by priority and contract need
    const sortedEmployees = this.sortEmployeesByPriority(
      availableEmployees.filter(
        (e) => !dayShifts.some((s) => s.employeeId === e.id),
      ),
      hoursTracker,
    );

    // Assign shifts to fill remaining budget
    for (const employee of sortedEmployees) {
      if (remainingBudget < this.minShiftHours) {
        break;
      }

      const availability = employee.availabilities.find(
        (a) => a.dayOfWeek === dayOfWeek,
      );
      if (!availability || !availability.isAvailable) {
        continue;
      }

      // Check rest period
      if (
        !this.hasEnoughRest(
          hoursTracker[employee.id],
          date,
          availability.startTime,
        )
      ) {
        continue;
      }

      // Calculate shift hours
      const maxPossibleHours = this.calculateMaxShiftHours(
        availability.startTime,
        availability.endTime,
      );

      const contractRemaining =
        hoursTracker[employee.id].contractHours -
        hoursTracker[employee.id].scheduledHours;

      // Determine shift length
      let shiftHours = Math.min(
        maxPossibleHours,
        remainingBudget,
        this.maxShiftHours,
        Math.max(contractRemaining, this.minShiftHours),
      );

      // Can extend to 9 hours if needed
      if (
        remainingBudget > shiftHours &&
        shiftHours < this.absoluteMaxShiftHours
      ) {
        shiftHours = Math.min(
          shiftHours + 1,
          this.absoluteMaxShiftHours,
          maxPossibleHours,
        );
      }

      if (shiftHours < this.minShiftHours) {
        continue;
      }

      // Calculate end time
      const endTime = this.calculateEndTime(availability.startTime, shiftHours);

      const shift: ScheduledShift = {
        employeeId: employee.id,
        date,
        dayOfWeek,
        startTime: availability.startTime,
        endTime,
        hours: shiftHours,
      };

      dayShifts.push(shift);
      hoursTracker[employee.id].scheduledHours += shiftHours;
      hoursTracker[employee.id].lastShiftEnd = this.getShiftEndDateTime(
        date,
        endTime,
      );
      remainingBudget -= shiftHours;
    }

    // Check if budget was met
    if (remainingBudget > 2) {
      warnings.push({
        type: 'UNDER_HOURS',
        message: `${remainingBudget.toFixed(1)} hours under budget for ${dayOfWeek}`,
        day: dayOfWeek,
      });
    }

    return dayShifts;
  }

  /**
   * Get employees available for a specific day
   */
  private getAvailableEmployees(
    employees: EmployeeWithAvailability[],
    dayOfWeek: DayOfWeek,
    hoursTracker: EmployeeHoursTracker,
    date: Date,
  ): EmployeeWithAvailability[] {
    return employees.filter((emp) => {
      const availability = emp.availabilities.find(
        (a) => a.dayOfWeek === dayOfWeek,
      );
      if (!availability || !availability.isAvailable) {
        return false;
      }

      // Check rest period from previous shift
      if (
        !this.hasEnoughRest(hoursTracker[emp.id], date, availability.startTime)
      ) {
        return false;
      }

      return true;
    });
  }

  /**
   * Assign a manager to start in the morning
   */
  private assignMorningManager(
    availableEmployees: EmployeeWithAvailability[],
    dayOfWeek: DayOfWeek,
    date: Date,
    hoursTracker: EmployeeHoursTracker,
    dayShifts: ScheduledShift[],
  ): boolean {
    // Find available managers sorted by priority and contract need
    const managers = availableEmployees
      .filter((emp) => this.MANAGEMENT_ROLES.includes(emp.role))
      .sort((a, b) => {
        // Prioritize those who need more hours
        const aRemaining =
          hoursTracker[a.id].contractHours - hoursTracker[a.id].scheduledHours;
        const bRemaining =
          hoursTracker[b.id].contractHours - hoursTracker[b.id].scheduledHours;
        if (bRemaining !== aRemaining) {
          return bRemaining - aRemaining;
        }
        return b.priority - a.priority;
      });

    for (const manager of managers) {
      const availability = manager.availabilities.find(
        (a) => a.dayOfWeek === dayOfWeek,
      );
      if (!availability) continue;

      // Check if they can start in the morning (before 10:00)
      const [startHour] = availability.startTime.split(':').map(Number);
      if (startHour >= 10) continue;

      // SM and ASM typically work 9 hour shifts
      const isUpperManagement =
        manager.role === EmployeeRole.STORE_MANAGER ||
        manager.role === EmployeeRole.ASSISTANT_STORE_MANAGER;

      const shiftHours = isUpperManagement
        ? this.absoluteMaxShiftHours
        : this.maxShiftHours;
      const endTime = this.calculateEndTime(availability.startTime, shiftHours);

      const shift: ScheduledShift = {
        employeeId: manager.id,
        date,
        dayOfWeek,
        startTime: availability.startTime,
        endTime,
        hours: shiftHours,
      };

      dayShifts.push(shift);
      hoursTracker[manager.id].scheduledHours += shiftHours;
      hoursTracker[manager.id].lastShiftEnd = this.getShiftEndDateTime(
        date,
        endTime,
      );

      return true;
    }

    return false;
  }

  /**
   * Sort employees by priority for shift assignment
   */
  private sortEmployeesByPriority(
    employees: EmployeeWithAvailability[],
    hoursTracker: EmployeeHoursTracker,
  ): EmployeeWithAvailability[] {
    return [...employees].sort((a, b) => {
      const aTracker = hoursTracker[a.id];
      const bTracker = hoursTracker[b.id];

      // First: prioritize those below contract hours
      const aUnderContract = aTracker.scheduledHours < aTracker.contractHours;
      const bUnderContract = bTracker.scheduledHours < bTracker.contractHours;

      if (aUnderContract && !bUnderContract) return -1;
      if (!aUnderContract && bUnderContract) return 1;

      // Second: sort by priority (higher priority first)
      if (a.priority !== b.priority) {
        return b.priority - a.priority;
      }

      // Third: sort by hours remaining to meet contract
      const aRemaining = aTracker.contractHours - aTracker.scheduledHours;
      const bRemaining = bTracker.contractHours - bTracker.scheduledHours;

      return bRemaining - aRemaining;
    });
  }

  /**
   * Check if employee has enough rest since last shift
   */
  private hasEnoughRest(
    tracker: EmployeeHoursTracker[string],
    shiftDate: Date,
    shiftStartTime: string,
  ): boolean {
    if (!tracker.lastShiftEnd) {
      return true;
    }

    const shiftStart = this.getShiftStartDateTime(shiftDate, shiftStartTime);
    const hoursSinceLastShift =
      (shiftStart.getTime() - tracker.lastShiftEnd.getTime()) /
      (1000 * 60 * 60);

    return hoursSinceLastShift >= this.minRestBetweenShifts;
  }

  /**
   * Check contract hours at end of generation
   */
  private checkContractHours(
    employees: EmployeeWithAvailability[],
    hoursTracker: EmployeeHoursTracker,
    warnings: GenerationWarning[],
    fortnightWeek: number,
  ): void {
    employees.forEach((emp) => {
      const tracker = hoursTracker[emp.id];
      const weeklyTarget = tracker.contractHours / 2; // Half of fortnightly contract

      if (tracker.scheduledHours < weeklyTarget * 0.9) {
        warnings.push({
          type: 'CONTRACT_NOT_MET',
          message: `${emp.firstName} ${emp.lastName} scheduled for ${tracker.scheduledHours.toFixed(1)}h, target is ${weeklyTarget.toFixed(1)}h for week ${fortnightWeek}`,
          employeeId: emp.id,
        });
      }
    });
  }

  /**
   * Calculate maximum shift hours from availability
   */
  private calculateMaxShiftHours(startTime: string, endTime: string): number {
    const [startHour, startMin] = startTime.split(':').map(Number);
    const [endHour, endMin] = endTime.split(':').map(Number);

    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;

    return (endMinutes - startMinutes) / 60;
  }

  /**
   * Calculate end time given start time and hours
   */
  private calculateEndTime(startTime: string, hours: number): string {
    const [startHour, startMin] = startTime.split(':').map(Number);
    const totalMinutes = startHour * 60 + startMin + hours * 60;

    const endHour = Math.floor(totalMinutes / 60) % 24;
    const endMin = totalMinutes % 60;

    return `${endHour.toString().padStart(2, '0')}:${endMin.toString().padStart(2, '0')}`;
  }

  /**
   * Get shift end as Date object
   */
  private getShiftEndDateTime(date: Date, endTime: string): Date {
    const [hours, minutes] = endTime.split(':').map(Number);
    const endDate = new Date(date);
    endDate.setHours(hours, minutes, 0, 0);
    return endDate;
  }

  /**
   * Get shift start as Date object
   */
  private getShiftStartDateTime(date: Date, startTime: string): Date {
    const [hours, minutes] = startTime.split(':').map(Number);
    const startDate = new Date(date);
    startDate.setHours(hours, minutes, 0, 0);
    return startDate;
  }
}
