import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
  ParseBoolPipe,
} from '@nestjs/common';
import { EmployeeService } from './employee.service';
import {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  SetAvailabilityDto,
  SetWeeklyAvailabilityDto,
} from './dto';
import { JwtAuthGuard } from '../../common/guards';
import { CurrentManager } from '../../common/decorators';
import type { ManagerProfile } from '../auth/types';

@Controller('stores/:storeId/employees')
@UseGuards(JwtAuthGuard)
export class EmployeeController {
  constructor(private readonly employeeService: EmployeeService) {}

  /**
   * POST /api/v1/stores/:storeId/employees
   * Create a new employee
   */
  @Post()
  create(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body() createEmployeeDto: CreateEmployeeDto,
  ) {
    return this.employeeService.create(manager.id, storeId, createEmployeeDto);
  }

  /**
   * GET /api/v1/stores/:storeId/employees
   * Get all employees for a store
   */
  @Get()
  findAll(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('includeInactive', new ParseBoolPipe({ optional: true }))
    includeInactive?: boolean,
  ) {
    return this.employeeService.findAllByStore(
      manager.id,
      storeId,
      includeInactive,
    );
  }

  /**
   * GET /api/v1/stores/:storeId/employees/:id
   * Get a single employee
   */
  @Get(':id')
  findOne(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) employeeId: string,
  ) {
    return this.employeeService.findOne(manager.id, storeId, employeeId);
  }

  /**
   * PUT /api/v1/stores/:storeId/employees/:id
   * Update an employee
   */
  @Put(':id')
  update(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) employeeId: string,
    @Body() updateEmployeeDto: UpdateEmployeeDto,
  ) {
    return this.employeeService.update(
      manager.id,
      storeId,
      employeeId,
      updateEmployeeDto,
    );
  }

  /**
   * DELETE /api/v1/stores/:storeId/employees/:id
   * Soft delete an employee (deactivate)
   */
  @Delete(':id')
  remove(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) employeeId: string,
  ) {
    return this.employeeService.remove(manager.id, storeId, employeeId);
  }

  /**
   * DELETE /api/v1/stores/:storeId/employees/:id/permanent
   * Permanently delete an employee
   */
  @Delete(':id/permanent')
  hardDelete(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) employeeId: string,
  ) {
    return this.employeeService.hardDelete(manager.id, storeId, employeeId);
  }

  /**
   * GET /api/v1/stores/:storeId/employees/:id/availability
   * Get all availabilities for an employee
   */
  @Get(':id/availability')
  getAvailabilities(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) employeeId: string,
  ) {
    return this.employeeService.getAvailabilities(
      manager.id,
      storeId,
      employeeId,
    );
  }

  /**
   * PUT /api/v1/stores/:storeId/employees/:id/availability/daily
   * Set availability for a single day
   */
  @Put(':id/availability/daily')
  setAvailability(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) employeeId: string,
    @Body() setAvailabilityDto: SetAvailabilityDto,
  ) {
    return this.employeeService.setAvailability(
      manager.id,
      storeId,
      employeeId,
      setAvailabilityDto,
    );
  }

  /**
   * PUT /api/v1/stores/:storeId/employees/:id/availability/weekly
   * Set availability for multiple days
   */
  @Put(':id/availability/weekly')
  setWeeklyAvailability(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) employeeId: string,
    @Body() setWeeklyAvailabilityDto: SetWeeklyAvailabilityDto,
  ) {
    return this.employeeService.setWeeklyAvailability(
      manager.id,
      storeId,
      employeeId,
      setWeeklyAvailabilityDto,
    );
  }

  /**
   * PUT /api/v1/stores/:storeId/employees/:id/priority
   * Update employee priority
   */
  @Put(':id/priority')
  updatePriority(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) employeeId: string,
    @Body('priority') priority: number,
  ) {
    return this.employeeService.updatePriority(
      manager.id,
      storeId,
      employeeId,
      priority,
    );
  }
}
