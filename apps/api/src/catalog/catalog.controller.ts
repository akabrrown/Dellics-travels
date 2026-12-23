import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { CreateCatalogSchoolDto } from './dto/create-school.dto';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('schools')
  async getSchools(@Query('country') country?: string) {
    return this.catalogService.getSchools(country);
  }

  @Post('schools')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.catalog.manage')
  async createSchool(@Body() body: CreateCatalogSchoolDto) {
    return this.catalogService.createSchool(body);
  }

  @Put('schools/:id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.catalog.manage')
  async updateSchool(@Param('id') id: string, @Body() body: CreateCatalogSchoolDto) {
    return this.catalogService.updateSchool(id, body);
  }

  @Delete('schools/:id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.catalog.delete')
  async deleteSchool(@Param('id') id: string) {
    return this.catalogService.deleteSchool(id);
  }
}
