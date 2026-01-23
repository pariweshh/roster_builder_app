import { EmployeeRole } from '@prisma/client';

export interface AvailableCoverEmployee {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  role: EmployeeRole;
  priority: number;
  contractHours: number;
  scheduledHoursThisWeek: number;
  scheduledHoursThisFortnight: number;
  availabilityStart: string;
  availabilityEnd: string;
  canCoverFullShift: boolean;
  hoursUntilContract: number;
  lastShiftEnd: Date | null;
  restHoursSinceLastShift: number | null;
}

export interface CoverSearchResult {
  shift: {
    id: string;
    date: Date;
    startTime: string;
    endTime: string;
    hours: number;
    originalEmployee: {
      id: string;
      firstName: string;
      lastName: string;
      role: EmployeeRole;
    };
  };
  availableEmployees: AvailableCoverEmployee[];
  recommendedEmployee: AvailableCoverEmployee | null;
}
