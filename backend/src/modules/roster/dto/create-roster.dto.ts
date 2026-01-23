import { IsDateString, IsOptional, IsInt, Min, Max } from 'class-validator';

export class CreateRosterDto {
  @IsDateString(
    {},
    { message: 'Week start date must be a valid date (YYYY-MM-DD)' },
  )
  weekStartDate: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2)
  fortnightWeek?: number;
}
