import { Module } from '@nestjs/common';
import { HrController } from './hr.controller';
import { HrService } from './hr.service';
import { HrAdvancedService } from './hr-advanced.service';
import { PrismaModule } from '../prisma/prisma.module';
import { RolesModule } from '../roles/roles.module';
import { AuthTokenService } from '../auth/auth-token.service';

@Module({
  imports: [PrismaModule, RolesModule],
  controllers: [HrController],
  providers: [HrService, HrAdvancedService, AuthTokenService],
  exports: [HrService, HrAdvancedService],
})
export class HrModule {}
