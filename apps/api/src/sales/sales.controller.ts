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
import { SalesService, type SalesFilterQuery } from './sales.service';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('sales')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Get('overview')
  @RequirePermissions('sales.view')
  async getOverview(@Query() query: SalesFilterQuery, @Req() req: any) {
    return this.salesService.getOverview(query, req.user);
  }

  @Get('list')
  @RequirePermissions('sales.view')
  async getSalesList(@Query() query: SalesFilterQuery) {
    return this.salesService.getSalesList(query);
  }

  @Get('profit')
  @RequirePermissions('sales.view_profit')
  async getProfitReport(@Query() query: SalesFilterQuery) {
    return this.salesService.getProfitReport(query);
  }

  @Patch('cost/:kind/:id')
  @RequirePermissions('sales.manage_costs')
  async updateSaleCost(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.salesService.updateSaleCost(kind, id, body, req.user);
  }

  @Get('expenses')
  @RequirePermissions('expenses.view')
  async getExpenses(@Query() query: SalesFilterQuery) {
    return this.salesService.getExpenses(query);
  }

  @Post('expenses')
  @RequirePermissions('expenses.manage')
  async createExpense(@Body() body: any, @Req() req: any) {
    return this.salesService.createExpense(body, req.user);
  }

  @Patch('expenses/:id')
  @RequirePermissions('expenses.manage')
  async updateExpense(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.salesService.updateExpense(id, body, req.user);
  }

  @Post('expenses/:id/void')
  @RequirePermissions('expenses.manage')
  async voidExpense(@Param('id') id: string, @Body() body: { reason: string }, @Req() req: any) {
    return this.salesService.voidExpense(id, body.reason, req.user);
  }

  @Get('expense-categories')
  @RequirePermissions('expenses.view')
  async listExpenseCategories() {
    return this.salesService.listExpenseCategories();
  }

  @Post('expense-categories')
  @RequirePermissions('expenses.manage')
  async createExpenseCategory(@Body() body: { name: string }, @Req() req: any) {
    return this.salesService.createExpenseCategory(body.name, req.user);
  }

  @Patch('expense-categories/:id')
  @RequirePermissions('expenses.manage')
  async updateExpenseCategory(@Param('id') id: string, @Body() body: { name: string }, @Req() req: any) {
    return this.salesService.updateExpenseCategory(id, body.name, req.user);
  }

  @Delete('expense-categories/:id')
  @RequirePermissions('expenses.manage')
  async deleteExpenseCategory(@Param('id') id: string, @Req() req: any) {
    return this.salesService.deleteExpenseCategory(id, req.user);
  }

  @Get('export/csv')
  @RequirePermissions('sales.view')
  async exportCsv(
    @Query('tab') tab: string,
    @Query() query: SalesFilterQuery,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const csv = await this.salesService.exportCsv(tab || 'sales', query, req.user);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="dellics-${tab || 'sales'}.csv"`);
    res.send(csv);
  }
}
