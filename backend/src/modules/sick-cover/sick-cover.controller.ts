import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { SickCoverService } from './sick-cover.service';
import { ReportSickDto, AssignCoverDto } from './dto';
import { JwtAuthGuard } from '../../common/guards';
import { CurrentManager } from '../../common/decorators';
import type { ManagerProfile } from '../auth/types';

@Controller('stores/:storeId/sick-cover')
@UseGuards(JwtAuthGuard)
export class SickCoverController {
  constructor(private readonly sickCoverService: SickCoverService) {}

  /**
   * POST /api/v1/stores/:storeId/sick-cover/report
   * Report an employee as sick for a shift
   */
  @Post('report')
  reportSick(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body() reportSickDto: ReportSickDto,
  ) {
    return this.sickCoverService.reportSick(manager.id, storeId, reportSickDto);
  }

  /**
   * GET /api/v1/stores/:storeId/sick-cover/find/:shiftId
   * Find available employees to cover a shift
   */
  @Get('find/:shiftId')
  findAvailableCover(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('shiftId', ParseUUIDPipe) shiftId: string,
  ) {
    return this.sickCoverService.findAvailableCover(
      manager.id,
      storeId,
      shiftId,
    );
  }

  /**
   * POST /api/v1/stores/:storeId/sick-cover/assign
   * Assign an employee to cover a sick shift
   */
  @Post('assign')
  assignCover(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Body() assignCoverDto: AssignCoverDto,
  ) {
    return this.sickCoverService.assignCover(
      manager.id,
      storeId,
      assignCoverDto,
    );
  }

  /**
   * PUT /api/v1/stores/:storeId/sick-cover/cancel/:shiftId
   * Cancel sick status and restore shift
   */
  @Put('cancel/:shiftId')
  cancelSick(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('shiftId', ParseUUIDPipe) shiftId: string,
  ) {
    return this.sickCoverService.cancelSick(manager.id, storeId, shiftId);
  }

  /**
   * GET /api/v1/stores/:storeId/sick-cover/history
   * Get sick leave history
   */
  @Get('history')
  getSickHistory(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('employeeId') employeeId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: string,
  ) {
    return this.sickCoverService.getSickHistory(manager.id, storeId, {
      employeeId,
      startDate,
      endDate,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  /**
   * GET /api/v1/stores/:storeId/sick-cover/statistics
   * Get sick leave statistics
   */
  @Get('statistics')
  getSickStatistics(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.sickCoverService.getSickStatistics(
      manager.id,
      storeId,
      startDate,
      endDate,
    );
  }
}
