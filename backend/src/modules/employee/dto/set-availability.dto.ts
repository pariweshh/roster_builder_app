import {
  IsEnum,
  IsString,
  IsBoolean,
  IsOptional,
  Matches,
} from 'class-validator';
import { DayOfWeek } from '@prisma/client';

export class SetAvailabilityDto {
  @IsEnum(DayOfWeek, { message: 'Invalid day of week' })
  dayOfWeek: DayOfWeek;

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
  @IsBoolean()
  isAvailable?: boolean;
}
