import {
  IsArray,
  ValidateNested,
  ArrayMinSize,
  ArrayMaxSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SetAvailabilityDto } from './set-availability.dto';

export class SetWeeklyAvailabilityDto {
  @IsArray()
  @ValidateNested({ each: true })
  @ArrayMinSize(1, { message: 'At least one availability entry is required' })
  @ArrayMaxSize(7, { message: 'Cannot exceed 7 availability entries' })
  @Type(() => SetAvailabilityDto)
  availabilities: SetAvailabilityDto[];
}
