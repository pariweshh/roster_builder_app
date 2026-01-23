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
} from '@nestjs/common';
import { RosterService } from './roster.service';
import {
  CreateRosterDto,
  CreateShiftDto,
  UpdateShiftDto,
  GenerateRosterDto,
} from './dto';
import { JwtAuthGuard } from '../../common/guards';
import { CurrentManager } from '../../common/decorators';
import type { ManagerProfile } from '../auth/types';

@Controller('stores/:storeId/rosters')
@UseGuards(JwtAuthGuard)
export class RosterController {
  constructor(private readonly rosterService: RosterService) {}

  /**
   * POST /api/v1/stores/:storeId/rosters
   * Create an empty roster
   */
  @Post()
  create(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body() createRosterDto: CreateRosterDto,
  ) {
    return this.rosterService.create(manager.id, storeId, createRosterDto);
  }

  /**
   * POST /api/v1/stores/:storeId/rosters/generate
   * Generate roster with automatic shift assignment
   */
  @Post('generate')
  generateRoster(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body() generateRosterDto: GenerateRosterDto,
  ) {
    return this.rosterService.generateRoster(
      manager.id,
      storeId,
      generateRosterDto,
    );
  }

  /**
   * GET /api/v1/stores/:storeId/rosters
   * Get all rosters for a store
   */
  @Get()
  findAll(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
  ) {
    return this.rosterService.findAllByStore(manager.id, storeId);
  }

  /**
   * GET /api/v1/stores/:storeId/rosters/week
   * Get roster by week start date
   */
  @Get('week')
  findByWeek(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('date') weekStartDate: string,
  ) {
    return this.rosterService.findByWeek(manager.id, storeId, weekStartDate);
  }

  /**
   * GET /api/v1/stores/:storeId/rosters/:id
   * Get a single roster
   */
  @Get(':id')
  findOne(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) rosterId: string,
  ) {
    return this.rosterService.findOne(manager.id, storeId, rosterId);
  }

  /**
   * GET /api/v1/stores/:storeId/rosters/:id/summary
   * Get employee hours summary for a roster
   */
  @Get(':id/summary')
  getEmployeeHoursSummary(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) rosterId: string,
  ) {
    return this.rosterService.getEmployeeHoursSummary(
      manager.id,
      storeId,
      rosterId,
    );
  }

  /**
   * PUT /api/v1/stores/:storeId/rosters/:id/publish
   * Publish a roster
   */
  @Put(':id/publish')
  publishRoster(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) rosterId: string,
  ) {
    return this.rosterService.publishRoster(manager.id, storeId, rosterId);
  }

  /**
   * PUT /api/v1/stores/:storeId/rosters/:id/archive
   * Archive a roster
   */
  @Put(':id/archive')
  archiveRoster(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) rosterId: string,
  ) {
    return this.rosterService.archiveRoster(manager.id, storeId, rosterId);
  }

  /**
   * DELETE /api/v1/stores/:storeId/rosters/:id
   * Delete a roster (drafts only)
   */
  @Delete(':id')
  deleteRoster(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) rosterId: string,
  ) {
    return this.rosterService.deleteRoster(manager.id, storeId, rosterId);
  }

  /**
   * POST /api/v1/stores/:storeId/rosters/:id/shifts
   * Add a shift to a roster
   */
  @Post(':id/shifts')
  addShift(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) rosterId: string,
    @Body() createShiftDto: CreateShiftDto,
  ) {
    return this.rosterService.addShift(
      manager.id,
      storeId,
      rosterId,
      createShiftDto,
    );
  }

  /**
   * PUT /api/v1/stores/:storeId/rosters/:id/shifts/:shiftId
   * Update a shift
   */
  @Put(':id/shifts/:shiftId')
  updateShift(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) rosterId: string,
    @Param('shiftId', ParseUUIDPipe) shiftId: string,
    @Body() updateShiftDto: UpdateShiftDto,
  ) {
    return this.rosterService.updateShift(
      manager.id,
      storeId,
      rosterId,
      shiftId,
      updateShiftDto,
    );
  }

  /**
   * DELETE /api/v1/stores/:storeId/rosters/:id/shifts/:shiftId
   * Delete a shift
   */
  @Delete(':id/shifts/:shiftId')
  deleteShift(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('id', ParseUUIDPipe) rosterId: string,
    @Param('shiftId', ParseUUIDPipe) shiftId: string,
  ) {
    return this.rosterService.deleteShift(
      manager.id,
      storeId,
      rosterId,
      shiftId,
    );
  }
}
