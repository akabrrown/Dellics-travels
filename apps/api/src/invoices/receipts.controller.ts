import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { ReceiptsService } from './receipts.service';
import { CreateReceiptDto, VoidReceiptDto } from './dto/receipt.dto';

@Controller('receipts')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class ReceiptsController {
  constructor(private readonly receiptsService: ReceiptsService) {}

  @Get()
  @RequirePermissions('invoices.view')
  async findAll(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.receiptsService.findAll({ search, status });
  }

  @Get(':id')
  @RequirePermissions('invoices.view')
  async findOne(@Param('id') id: string) {
    return this.receiptsService.findOne(id);
  }

  @Get(':id/pdf')
  @RequirePermissions('invoices.view')
  async downloadPdf(@Param('id') id: string, @Res() res: Response) {
    const { filename, buffer } = await this.receiptsService.generatePdfBuffer(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Post()
  @RequirePermissions('invoices.record_payment')
  async create(@Body() dto: CreateReceiptDto, @Req() req: any) {
    return this.receiptsService.create(dto, req.user);
  }

  @Post(':id/send')
  @RequirePermissions('invoices.email')
  async sendEmail(@Param('id') id: string, @Req() req: any) {
    return this.receiptsService.sendReceiptEmail(id, req.user);
  }

  @Post(':id/void')
  @RequirePermissions('invoices.void')
  async voidReceipt(
    @Param('id') id: string,
    @Body() dto: VoidReceiptDto,
    @Req() req: any,
  ) {
    return this.receiptsService.voidReceipt(id, dto, req.user);
  }
}
