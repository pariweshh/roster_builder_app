import {
  IsDateString,
  IsOptional,
  IsInt,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';

export class GenerateRosterDto {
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

  @IsOptional()
  @IsBoolean()
  respectExistingShifts?: boolean;
}
