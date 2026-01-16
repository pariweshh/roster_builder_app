import {
  IsArray,
  ValidateNested,
  ArrayMinSize,
  ArrayMaxSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SetDailyBudgetDto } from './set-daily-budget.dto';

export class SetWeeklyBudgetsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @ArrayMinSize(1, { message: 'At least one daily budget is required' })
  @ArrayMaxSize(7, { message: 'Cannot exceed 7 daily budgets' })
  @Type(() => SetDailyBudgetDto)
  dailyBudgets: SetDailyBudgetDto[];
}
