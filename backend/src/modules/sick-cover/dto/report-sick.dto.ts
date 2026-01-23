import { IsUUID, IsOptional, IsString } from 'class-validator';

export class ReportSickDto {
  @IsUUID()
  shiftId: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
