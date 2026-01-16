import { IsEnum, IsNumber, Min, Max } from 'class-validator';
import { DayOfWeek } from '@prisma/client';

export class SetDailyBudgetDto {
  @IsEnum(DayOfWeek, { message: 'Invalid day of week' })
  dayOfWeek: DayOfWeek;

  @IsNumber()
  @Min(0, { message: 'Budgeted hours cannot be negative' })
  @Max(24, { message: 'Budgeted hours cannot exceed 24 hours per day' })
  budgetedHours: number;
}
