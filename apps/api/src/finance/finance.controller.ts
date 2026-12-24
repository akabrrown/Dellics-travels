import {
  Body,
  Controller,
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
import { FinanceService } from './finance.service';
import {
  CreateFinanceEntryDto,
  UpdateFinanceEntryDto,
  VoidFinanceEntryDto,
} from './dto/finance.dto';

@Controller('finance')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get('summary')
  @RequirePermissions('finance.view')
  async getSummary(
    @Query('range') range?: string,
    @Query('start') start?: string,
    @Query('end') end?: string,
    @Query('currency') currency?: string,
  ) {
    return this.financeService.getUnifiedSummary({ range, start, end, currency });
  }

  @Get('ledger')
  @RequirePermissions('finance.view')
  async getLedger(
    @Query('month') month?: string,
    @Query('currency') currency?: string,
    @Query('type') type?: string,
    @Query('category') category?: string,
    @Query('search') search?: string,
  ) {
    return this.financeService.getLedger({ month, currency, type, category, search });
  }

  @Get('export/csv')
  @RequirePermissions('finance.export')
  async exportCsv(
    @Res() res: Response,
    @Query('month') month?: string,
    @Query('currency') currency?: string,
    @Query('type') type?: string,
  ) {
    const csv = await this.financeService.exportCsv({ month, currency, type });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="dellics-finance-${month || 'all'}.csv"`,
    );
    res.send(csv);
  }

  @Post('entries')
  @RequirePermissions('finance.manage')
  async createEntry(@Body() dto: CreateFinanceEntryDto, @Req() req: any) {
    return this.financeService.createEntry(dto, req.user);
  }

  @Patch('entries/:id')
  @RequirePermissions('finance.manage')
  async updateEntry(
    @Param('id') id: string,
    @Body() dto: UpdateFinanceEntryDto,
    @Req() req: any,
  ) {
    return this.financeService.updateEntry(id, dto, req.user);
  }

  @Post('entries/:id/void')
  @RequirePermissions('finance.manage')
  async voidEntry(
    @Param('id') id: string,
    @Body() dto: VoidFinanceEntryDto,
    @Req() req: any,
  ) {
    return this.financeService.voidEntry(id, dto, req.user);
  }
}
