import {
  Controller,
  Get,
  Query,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { HistoryService } from './history.service';
import { HistoryQueryDto, AnalyticsQueryDto } from './dto';
import { JwtAuthGuard } from '../../common/guards';
import { CurrentManager } from '../../common/decorators';
import type { ManagerProfile } from '../auth/types';

@Controller('stores/:storeId/history')
@UseGuards(JwtAuthGuard)
export class HistoryController {
  constructor(private readonly historyService: HistoryService) {}

  /**
   * GET /api/v1/stores/:storeId/history/shifts
   * Get shift change history
   */
  @Get('shifts')
  getShiftHistory(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query() query: HistoryQueryDto,
  ) {
    return this.historyService.getShiftHistory(manager.id, storeId, query);
  }

  /**
   * GET /api/v1/stores/:storeId/history/analytics/employees
   * Get employee hours analytics
   */
  @Get('analytics/employees')
  getEmployeeHoursAnalytics(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query() query: AnalyticsQueryDto,
  ) {
    return this.historyService.getEmployeeHoursAnalytics(
      manager.id,
      storeId,
      query,
    );
  }

  /**
   * GET /api/v1/stores/:storeId/history/analytics/budget
   * Get budget analytics
   */
  @Get('analytics/budget')
  getBudgetAnalytics(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query() query: AnalyticsQueryDto,
  ) {
    return this.historyService.getBudgetAnalytics(manager.id, storeId, query);
  }

  /**
   * GET /api/v1/stores/:storeId/history/analytics/store
   * Get overall store analytics
   */
  @Get('analytics/store')
  getStoreAnalytics(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query() query: AnalyticsQueryDto,
  ) {
    return this.historyService.getStoreAnalytics(manager.id, storeId, query);
  }

  /**
   * GET /api/v1/stores/:storeId/history/fortnight
   * Get fortnight report
   */
  @Get('fortnight')
  getFortnightReport(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Query('startDate') startDate: string,
  ) {
    return this.historyService.getFortnightReport(
      manager.id,
      storeId,
      startDate,
    );
  }

  /**
   * GET /api/v1/stores/:storeId/history/export/:rosterId
   * Export roster data
   */
  @Get('export/:rosterId')
  exportRosterData(
    @CurrentManager() manager: ManagerProfile,
    @Param('storeId', ParseUUIDPipe) storeId: string,
    @Param('rosterId', ParseUUIDPipe) rosterId: string,
  ) {
    return this.historyService.exportRosterData(manager.id, storeId, rosterId);
  }
}
