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
import { TourPackagesService } from './tour-packages.service';

@Controller('crm/tour-packages')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class TourPackagesController {
  constructor(private readonly svc: TourPackagesService) {}

  @Get()
  @RequirePermissions('crm.packages.view')
  async list(
    @Req() req: any,
    @Query('leadId') leadId?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.svc.list(req.user, leadId, includeArchived);
  }

  @Get(':id')
  @RequirePermissions('crm.packages.view')
  async findOne(@Param('id') id: string, @Req() req: any) {
    return this.svc.findOne(id, req.user);
  }

  @Post()
  @RequirePermissions('crm.packages.manage')
  async create(@Body() body: any, @Req() req: any) {
    return this.svc.create(body, req.user);
  }

  @Patch(':id')
  @RequirePermissions('crm.packages.manage')
  async update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.svc.update(id, body, req.user);
  }

  @Post(':id/duplicate')
  @RequirePermissions('crm.packages.manage')
  async duplicate(@Param('id') id: string, @Req() req: any) {
    return this.svc.duplicate(id, req.user);
  }

  @Delete(':id')
  @RequirePermissions('crm.packages.manage')
  async removeOrArchive(@Param('id') id: string, @Req() req: any) {
    return this.svc.removeOrArchive(id, req.user);
  }

  @Post(':id/convert-quotation')
  @RequirePermissions('crm.packages.manage')
  async convertToQuotation(@Param('id') id: string, @Req() req: any) {
    return this.svc.convertToQuotation(id, req.user);
  }

  @Get(':id/pdf')
  @RequirePermissions('crm.packages.view')
  async downloadPdf(@Param('id') id: string, @Res() res: Response) {
    const { filename, buffer } = await this.svc.buildCustomerCopyPdf(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Post(':id/email')
  @RequirePermissions('crm.packages.manage')
  async emailCustomerCopy(@Param('id') id: string, @Req() req: any) {
    return this.svc.emailCustomerCopy(id, req.user);
  }
}
