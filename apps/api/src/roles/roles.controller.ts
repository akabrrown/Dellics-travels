import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { RolesService } from './roles.service';
import {
  CreateRoleDto,
  UpdateRoleDto,
  InviteTeamMemberDto,
  ResetMemberPasswordDto,
  UpdateMemberStatusDto,
} from './roles.types';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('roles')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get('permissions')
  @RequirePermissions('dashboard.view')
  getPermissions() {
    return {
      status: 'success',
      data: this.rolesService.getPermissions(),
    };
  }

  @Get('audit-logs')
  @RequirePermissions('audit.view')
  async getAuditLogs(
    @Query('action') action?: string,
    @Query('search') search?: string,
  ) {
    return {
      status: 'success',
      data: await this.rolesService.getAuditLogs(action, search),
    };
  }

  @Get()
  @RequirePermissions('team.view')
  async getRoles() {
    return {
      status: 'success',
      data: await this.rolesService.getRoles(),
    };
  }

  @Get('team/members')
  @RequirePermissions('team.view')
  async getTeamMembers() {
    return {
      status: 'success',
      data: await this.rolesService.getTeamMembers(),
    };
  }

  @Post('team/invite')
  @RequirePermissions('team.manage_roles')
  async inviteTeamMember(@Body() dto: InviteTeamMemberDto, @Req() req: any) {
    return {
      status: 'success',
      data: await this.rolesService.inviteTeamMember(dto, req.user),
    };
  }

  @Post('team/:id/reset-password')
  @RequirePermissions('team.manage_roles')
  async resetMemberPassword(
    @Param('id') id: string,
    @Body() dto: ResetMemberPasswordDto,
    @Req() req: any,
  ) {
    return this.rolesService.resetMemberPassword(id, dto, req.user);
  }

  @Patch('team/:id/role')
  @RequirePermissions('team.manage_roles')
  async updateMemberRole(
    @Param('id') id: string,
    @Body('roleId') roleId: string,
    @Req() req: any,
  ) {
    const data = await this.rolesService.updateMemberRole(id, roleId, req.user);
    return {
      status: 'success',
      data,
    };
  }

  @Patch('team/:id/status')
  @RequirePermissions('team.manage_roles')
  async updateMemberStatus(
    @Param('id') id: string,
    @Body() dto: UpdateMemberStatusDto,
    @Req() req: any,
  ) {
    return this.rolesService.updateMemberStatus(id, dto.status, req.user);
  }

  @Delete('team/members/:id')
  @RequirePermissions('team.manage_roles')
  async removeTeamMember(
    @Param('id') id: string,
    @Query('mode') mode: 'remove' | 'delete' = 'remove',
    @Req() req: any,
  ) {
    return this.rolesService.removeTeamMember(
      id,
      mode === 'delete' ? 'delete' : 'remove',
      req.user,
    );
  }

  @Get(':id')
  @RequirePermissions('team.view')
  async getRoleById(@Param('id') id: string) {
    return {
      status: 'success',
      data: await this.rolesService.getRoleById(id),
    };
  }

  @Post('custom')
  @RequirePermissions('team.custom_roles')
  async createCustomRole(@Body() dto: CreateRoleDto, @Req() req: any) {
    return {
      status: 'success',
      data: await this.rolesService.createCustomRole(dto, req.user),
    };
  }

  @Put(':id')
  @RequirePermissions('team.manage_roles')
  async updateRole(
    @Param('id') id: string,
    @Body() dto: UpdateRoleDto,
    @Req() req: any,
  ) {
    return {
      status: 'success',
      data: await this.rolesService.updateRole(id, dto, req.user),
    };
  }

  @Delete(':id')
  @RequirePermissions('team.custom_roles')
  async deleteRole(@Param('id') id: string, @Req() req: any) {
    return this.rolesService.deleteRole(id, req.user);
  }
}
