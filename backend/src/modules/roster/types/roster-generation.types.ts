import { EmployeeRole, DayOfWeek } from '@prisma/client';

export interface EmployeeWithAvailability {
  id: string;
  firstName: string;
  lastName: string;
  role: EmployeeRole;
  contractHours: number;
  priority: number;
  availabilities: {
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    isAvailable: boolean;
  }[];
}

export interface DailyBudget {
  dayOfWeek: DayOfWeek;
  budgetedHours: number;
}

export interface ScheduledShift {
  employeeId: string;
  date: Date;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  hours: number;
}

export interface EmployeeHoursTracker {
  [employeeId: string]: {
    scheduledHours: number;
    contractHours: number;
    priority: number;
    lastShiftEnd: Date | null;
  };
}

export interface GenerationWarning {
  type:
    | 'UNDER_HOURS'
    | 'OVER_BUDGET'
    | 'NO_MANAGER'
    | 'INSUFFICIENT_STAFF'
    | 'CONTRACT_NOT_MET';
  message: string;
  day?: string;
  employeeId?: string;
}

export interface GenerationResult {
  shifts: ScheduledShift[];
  warnings: GenerationWarning[];
  totalScheduledHours: number;
  totalBudgetedHours: number;
}
