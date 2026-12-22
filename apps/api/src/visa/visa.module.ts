import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { VisaController } from './visa.controller';
import { VisaService } from './visa.service';

@Module({
  imports: [PrismaModule],
  controllers: [VisaController],
  providers: [VisaService],
  exports: [VisaService],
})
export class VisaModule {}
