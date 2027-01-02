import {
  Controller,
  Delete,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  HttpCode,
} from '@nestjs/common';
import { ConsultationsService } from './consultations.service';
import { CreateConsultantDto } from './dto/create-consultant.dto';
import { UpdateConsultantDto } from './dto/update-consultant.dto';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('consultants')
@UseGuards(AdminAuthGuard, PermissionsGuard)
@RequirePermissions('consult.consultants.manage')
export class ConsultantsController {
  constructor(private readonly consultationsService: ConsultationsService) {}

  @Get()
  async findAll(@Query('activeOnly') activeOnly?: string) {
    const isActiveOnly = activeOnly === 'true' || activeOnly === '1';
    return this.consultationsService.findAllConsultants(isActiveOnly);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.consultationsService.findOneConsultant(id);
  }

  @Post()
  @HttpCode(201)
  async create(@Body() dto: CreateConsultantDto) {
    return this.consultationsService.createConsultant(dto);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateConsultantDto,
  ) {
    return this.consultationsService.updateConsultant(id, dto);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    return this.consultationsService.deleteConsultant(id, req.user);
  }
}

