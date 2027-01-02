import { Module } from '@nestjs/common';
import { HrController } from './hr.controller';
import { CronController } from './cron.controller';
import { HrService } from './hr.service';
import { HrAdvancedService } from './hr-advanced.service';
import { HrAttendanceService } from './hr-attendance.service';
import { PrismaModule } from '../prisma/prisma.module';
import { RolesModule } from '../roles/roles.module';
import { AuthTokenService } from '../auth/auth-token.service';

@Module({
  imports: [PrismaModule, RolesModule],
  controllers: [HrController, CronController],
  providers: [HrService, HrAdvancedService, HrAttendanceService, AuthTokenService],
  exports: [HrService, HrAdvancedService, HrAttendanceService],
})
export class HrModule {}
