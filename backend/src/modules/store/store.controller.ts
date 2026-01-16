import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/common/guards';
import { StoreService } from './store.service';
import { CurrentManager } from 'src/common/decorators';
import type { ManagerProfile } from '../auth/types';
import {
  CreateStoreDto,
  SetDailyBudgetDto,
  SetWeeklyBudgetsDto,
  UpdateStoreDto,
} from './dto';

@Controller('stores')
@UseGuards(JwtAuthGuard)
export class StoreController {
  constructor(private readonly storeService: StoreService) {}

  @Post()
  create(
    @CurrentManager() manager: ManagerProfile,
    @Body() createStoreDto: CreateStoreDto,
  ) {
    return this.storeService.create(manager.id, createStoreDto);
  }

  @Get()
  findAll(@CurrentManager() manager: ManagerProfile) {
    return this.storeService.findAllStoresByManager(manager.id);
  }

  @Get(':id')
  findOne(
    @CurrentManager() manager: ManagerProfile,
    @Param('id', ParseUUIDPipe) storeId: string,
  ) {
    return this.storeService.findOne(manager.id, storeId);
  }

  @Put(':id')
  update(
    @CurrentManager() manager: ManagerProfile,
    @Param('id', ParseUUIDPipe) storeId: string,
    @Body() updateStoreDto: UpdateStoreDto,
  ) {
    return this.storeService.update(manager.id, storeId, updateStoreDto);
  }

  @Delete('id')
  remove(
    @CurrentManager() manager: ManagerProfile,
    @Param('id', ParseUUIDPipe) storeId: string,
  ) {
    return this.storeService.remove(manager.id, storeId);
  }

  @Get(':id/budgets')
  getDailyBudgets(
    @CurrentManager() manager: ManagerProfile,
    @Param('id', ParseUUIDPipe) storeId: string,
  ) {
    return this.storeService.getDailyBudgets(manager.id, storeId);
  }

  @Put(':id/budgets/daily')
  setDailyBudget(
    @CurrentManager() manager: ManagerProfile,
    @Param('id', ParseUUIDPipe) storeId: string,
    @Body() setDailyBudgetDto: SetDailyBudgetDto,
  ) {
    return this.storeService.setDailyBudget(
      manager.id,
      storeId,
      setDailyBudgetDto,
    );
  }

  @Put(':id/budgets/weekly')
  setWeeklyBudgets(
    @CurrentManager() manager: ManagerProfile,
    @Param('id', ParseUUIDPipe) storeId: string,
    @Body() setWeeklyBudgetsDto: SetWeeklyBudgetsDto,
  ) {
    return this.storeService.setWeeklyBudgets(
      manager.id,
      storeId,
      setWeeklyBudgetsDto,
    );
  }
}
