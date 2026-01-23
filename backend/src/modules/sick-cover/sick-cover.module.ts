import { Module } from '@nestjs/common';
import { SickCoverController } from './sick-cover.controller';
import { SickCoverService } from './sick-cover.service';
import { StoreModule } from '../store/store.module';

@Module({
  imports: [StoreModule],
  controllers: [SickCoverController],
  providers: [SickCoverService],
  exports: [SickCoverService],
})
export class SickCoverModule {}
