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
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { VisaService } from './visa.service';

@Controller('visa-cases')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class VisaController {
  constructor(private readonly visaService: VisaService) {}

  @Get()
  @RequirePermissions('visa.view')
  listCases(@Query() query: any, @Req() req: any) {
    return this.visaService.listCases(query, req.user);
  }

  @Post()
  @RequirePermissions('visa.manage')
  createCase(@Body() body: any, @Req() req: any) {
    return this.visaService.createCase(body, req.user);
  }

  @Patch(':id')
  @RequirePermissions('visa.manage')
  updateCase(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.visaService.updateCase(id, body, req.user);
  }

  @Post(':id/stage')
  @RequirePermissions('visa.manage')
  changeStage(
    @Param('id') id: string,
    @Body() body: { stage: string; note?: string },
    @Req() req: any,
  ) {
    return this.visaService.changeStage(id, body, req.user);
  }

  @Post(':id/void')
  @RequirePermissions('visa.void')
  voidCase(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    return this.visaService.voidCase(id, body.reason, req.user);
  }

  @Delete(':id')
  @RequirePermissions('visa.delete')
  deleteCase(@Param('id') id: string, @Req() req: any) {
    return this.visaService.deleteCase(id, req.user);
  }
}
