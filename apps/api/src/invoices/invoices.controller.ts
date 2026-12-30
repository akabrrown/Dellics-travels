import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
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
import { DELLICS_SHARED } from '@dellics/config';
import { getCompanyPaymentLines } from './doc-templates.util';
import { InvoicesService } from './invoices.service';
import {
  CreateInvoiceDto,
  RecordPaymentDto,
  UpdateInvoiceDto,
  VoidInvoiceDto,
} from './dto/invoice.dto';

@Controller('invoices')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Get()
  @RequirePermissions('invoices.view')
  async findAll(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.invoicesService.findAll({ search, status });
  }

  @Get('company-payment-details')
  @RequirePermissions('invoices.view')
  async getCompanyPaymentDetails() {
    return {
      status: 'success',
      data: {
        paymentDetails: (DELLICS_SHARED as any).paymentDetails || {},
        lines: getCompanyPaymentLines(),
      },
    };
  }

  @Get(':id')
  @RequirePermissions('invoices.view')
  async findOne(@Param('id') id: string) {
    return this.invoicesService.findOne(id);
  }

  @Get(':id/pdf')
  @RequirePermissions('invoices.view')
  async downloadPdf(@Param('id') id: string, @Res() res: Response) {
    const { filename, buffer } = await this.invoicesService.generatePdfBuffer(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Get(':id/payments/:paymentId/receipt')
  @RequirePermissions('invoices.view')
  async downloadPaymentReceipt(
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const { filename, buffer } = await this.invoicesService.generatePaymentReceiptPdf(
      id,
      paymentId,
      req.user,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Post()
  @RequirePermissions('invoices.manage')
  async create(@Body() dto: CreateInvoiceDto, @Req() req: any) {
    return this.invoicesService.create(dto, req.user);
  }

  @Patch(':id')
  @RequirePermissions('invoices.manage')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateInvoiceDto,
    @Req() req: any,
  ) {
    return this.invoicesService.update(id, dto, req.user);
  }

  @Post(':id/payments')
  @RequirePermissions('invoices.record_payment')
  async recordPayment(
    @Param('id') id: string,
    @Body() dto: RecordPaymentDto,
    @Req() req: any,
  ) {
    return this.invoicesService.recordPayment(id, dto, req.user);
  }

  @Post(':id/send')
  @RequirePermissions('invoices.email')
  async sendEmail(@Param('id') id: string, @Req() req: any) {
    return this.invoicesService.sendInvoiceEmail(id, req.user);
  }

  @Post(':id/reminder')
  @RequirePermissions('invoices.email')
  async sendReminder(@Param('id') id: string, @Req() req: any) {
    return this.invoicesService.sendBalanceReminder(id, req.user);
  }

  @Post(':id/void')
  @RequirePermissions('invoices.void')
  async voidInvoice(
    @Param('id') id: string,
    @Body() dto: VoidInvoiceDto,
    @Req() req: any,
  ) {
    return this.invoicesService.voidInvoice(id, dto, req.user);
  }

  @Delete(':id')
  @RequirePermissions('invoices.delete_draft')
  async removeDraft(@Param('id') id: string, @Req() req: any) {
    return this.invoicesService.removeDraft(id, req.user);
  }
}
