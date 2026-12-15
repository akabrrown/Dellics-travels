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
  UseGuards,
} from '@nestjs/common';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { PartnersService } from './partners.service';
import { CreatePartnerDto, UpdatePartnerDto } from './dto/partner.dto';

@Controller('partners')
export class PartnersController {
  constructor(private readonly partnersService: PartnersService) {}

  @Get('public')
  async getPublicPartners() {
    return this.partnersService.findPublic();
  }

  @Get()
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('partners.view')
  async findAll(
    @Query('activeOnly') activeOnly?: string,
    @Query('type') type?: string,
  ) {
    return this.partnersService.findAll(activeOnly === 'true', type);
  }

  @Post()
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('partners.manage')
  async create(@Body() dto: CreatePartnerDto, @Req() req: any) {
    return this.partnersService.create(dto, req.user);
  }

  @Patch(':id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('partners.manage')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdatePartnerDto,
    @Req() req: any,
  ) {
    return this.partnersService.update(id, dto, req.user);
  }

  @Delete(':id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('partners.remove')
  async remove(@Param('id') id: string, @Req() req: any) {
    return this.partnersService.remove(id, req.user);
  }
}
