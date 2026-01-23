import { EmployeeRole } from '@prisma/client';

export interface EmployeeHoursAnalytics {
  employeeId: string;
  employeeName: string;
  role: EmployeeRole;
  contractHours: number;
  totalScheduledHours: number;
  totalWorkedHours: number;
  sickHours: number;
  coveredHours: number;
  contractFulfillmentRate: string;
  averageWeeklyHours: number;
}

export interface BudgetAnalytics {
  period: {
    startDate: string;
    endDate: string;
    weeks: number;
  };
  totalBudgetedHours: number;
  totalScheduledHours: number;
  totalActualHours: number;
  budgetVariance: number;
  budgetVariancePercentage: string;
  byDay: {
    dayOfWeek: string;
    budgetedHours: number;
    scheduledHours: number;
    variance: number;
  }[];
  byWeek: {
    weekStartDate: string;
    budgetedHours: number;
    scheduledHours: number;
    variance: number;
  }[];
}

export interface StoreAnalytics {
  store: {
    id: string;
    name: string;
  };
  period: {
    startDate: string;
    endDate: string;
  };
  employeeCount: number;
  totalShifts: number;
  totalHoursScheduled: number;
  totalHoursWorked: number;
  sickRate: string;
  coverageRate: string;
  budgetAdherence: string;
  averageShiftLength: number;
  topPerformers: {
    employeeId: string;
    employeeName: string;
    hoursWorked: number;
    shiftsCompleted: number;
  }[];
}

export interface FortnightReport {
  fortnightStart: string;
  fortnightEnd: string;
  employees: {
    employeeId: string;
    employeeName: string;
    role: EmployeeRole;
    contractHours: number;
    week1Hours: number;
    week2Hours: number;
    totalHours: number;
    variance: number;
    status: 'UNDER' | 'MET' | 'OVER';
  }[];
  totals: {
    totalContractHours: number;
    totalScheduledHours: number;
    employeesUnderContract: number;
    employeesMetContract: number;
    employeesOverContract: number;
  };
}
