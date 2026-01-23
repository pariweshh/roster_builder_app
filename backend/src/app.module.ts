import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import configuration from './config/configuration';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { StoreModule } from './modules/store/store.module';
import { EmployeeModule } from './modules/employee/employee.module';
import { RosterModule } from './modules/roster/roster.module';
import { SickCoverModule } from './modules/sick-cover/sick-cover.module';
import { HistoryModule } from './modules/history/history.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: '.env',
      cache: true,
    }),

    PrismaModule,
    AuthModule,
    StoreModule,
    EmployeeModule,
    RosterModule,
    SickCoverModule,
    HistoryModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
