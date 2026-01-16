export enum RosterStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

export enum ShiftStatus {
  SCHEDULED = 'SCHEDULED',
  SICK = 'SICK',
  COVERED = 'COVERED',
  CANCELLED = 'CANCELLED',
}

export enum EmployeePriority {
  LOWEST = 1,
  LOW = 2,
  MEDIUM = 3,
  HIGH = 4,
  HIGHEST = 5,
}

export const DEFAULT_EMPLOYEE_PRIORITY = EmployeePriority.MEDIUM;
