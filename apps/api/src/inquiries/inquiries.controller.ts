import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Delete, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CreateInquiryDto } from './dto/create-inquiry.dto';
import { InquiriesService } from './inquiries.service';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('inquiries')
export class InquiriesController {
  constructor(private readonly inquiries: InquiriesService) {}

  @Post()
  @HttpCode(201)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  create(@Body() dto: CreateInquiryDto) {
    return this.inquiries.create(dto);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('support.view')
  @Get('stats')
  getStats() {
    return this.inquiries.getStats();
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('support.reply')
  @Post('manual')
  createManual(@Body() body: any, @Req() req: any) {
    return this.inquiries.createManual(body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('support.reply')
  @Patch(':id')
  updateManual(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.inquiries.updateManual(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('support.reply')
  @Post(':id/void')
  voidInquiry(@Param('id') id: string, @Body() body: { reason: string }, @Req() req: any) {
    return this.inquiries.voidInquiry(id, body.reason, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('support.view')
  @Get()
  findAll(@Query('kind') kind?: string, @Query('includeVoid') includeVoid?: string) {
    return this.inquiries.findAll(kind, includeVoid);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('support.view')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.inquiries.findOne(id);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('support.delete')
  @Delete(':id')
  @HttpCode(200)
  remove(@Param('id') id: string, @Req() req: any) {
    return this.inquiries.remove(id, req.user);
  }
}