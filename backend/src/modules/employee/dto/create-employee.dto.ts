import {
  IsString,
  IsOptional,
  IsEmail,
  IsEnum,
  IsNumber,
  IsInt,
  Min,
  Max,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';
import { EmployeeRole } from '@prisma/client';

export class CreateEmployeeDto {
  @IsString()
  @MinLength(2, { message: 'First name must be at least 2 characters' })
  @MaxLength(50, { message: 'First name must not exceed 50 characters' })
  firstName: string;

  @IsString()
  @MinLength(2, { message: 'Last name must be at least 2 characters' })
  @MaxLength(50, { message: 'Last name must not exceed 50 characters' })
  lastName: string;

  @IsOptional()
  @IsEmail({}, { message: 'Please provide a valid email address' })
  email?: string;

  @IsString()
  @Matches(/^\+?[\d\s-]{10,}$/, {
    message: 'Please provide a valid phone number',
  })
  phone: string;

  @IsEnum(EmployeeRole, { message: 'Invalid employee role' })
  role: EmployeeRole;

  @IsNumber()
  @Min(0, { message: 'Contract hours cannot be negative' })
  @Max(80, { message: 'Contract hours cannot exceed 80 per fortnight' })
  contractHours: number;

  @IsOptional()
  @IsInt()
  @Min(1, { message: 'Priority must be between 1 and 5' })
  @Max(5, { message: 'Priority must be between 1 and 5' })
  priority?: number;
}
