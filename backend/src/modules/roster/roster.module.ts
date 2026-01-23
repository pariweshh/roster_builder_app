import { Module } from '@nestjs/common';
import { StoreModule } from '../store/store.module';
import { EmployeeModule } from '../employee/employee.module';
import { RosterController } from './roster.controller';
import { RosterService } from './roster.service';
import { RosterGeneratorService } from './roster-generator.service';

@Module({
  imports: [StoreModule, EmployeeModule],
  controllers: [RosterController],
  providers: [RosterService, RosterGeneratorService],
  exports: [RosterService],
})
export class RosterModule {}
