import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { InvoicesController } from './invoices.controller';
import { InvoicesService } from './invoices.service';
import { ReceiptsController } from './receipts.controller';
import { ReceiptsService } from './receipts.service';

@Module({
  imports: [PrismaModule],
  controllers: [InvoicesController, ReceiptsController],
  providers: [InvoicesService, ReceiptsService],
  exports: [InvoicesService, ReceiptsService],
})
export class InvoicesModule {}
