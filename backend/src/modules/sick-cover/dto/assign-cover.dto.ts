import { IsUUID } from 'class-validator';

export class AssignCoverDto {
  @IsUUID()
  shiftId: string;

  @IsUUID()
  coverEmployeeId: string;
}
