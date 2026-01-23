import {
  IsString,
  IsUUID,
  IsOptional,
  IsDateString,
  Matches,
} from 'class-validator';

export class CreateShiftDto {
  @IsUUID()
  employeeId: string;

  @IsDateString({}, { message: 'Date must be a valid date (YYYY-MM-DD)' })
  date: string;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'Start time must be in HH:MM format (00:00 - 23:59)',
  })
  startTime: string;

  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, {
    message: 'End time must be in HH:MM format (00:00 - 23:59)',
  })
  endTime: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
