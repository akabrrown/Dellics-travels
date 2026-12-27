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
import { HrService } from './hr.service';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('hr')
@UseGuards(AdminAuthGuard)
export class HrController {
  constructor(private readonly hrService: HrService) {}

  // ==========================================
  // STAFF SELF-SERVICE (Any logged-in admin staff)
  // ==========================================
  @Get('me')
  async getMyHrSummary(@Req() req: any) {
    return this.hrService.getMyHrSummary(req.user);
  }

  @Post('me/leave')
  async requestMyLeave(@Body() body: any, @Req() req: any) {
    return this.hrService.requestMyLeave(body, req.user);
  }

  @Post('me/policies/:id/acknowledge')
  async acknowledgePolicy(@Param('id') id: string, @Req() req: any) {
    return this.hrService.acknowledgePolicy(id, req.user);
  }

  @Get('me/knowledge')
  async getKnowledgeSelfService(
    @Query('search') search?: string,
    @Query('category') category?: string,
  ) {
    return this.hrService.listKnowledge(search, category);
  }

  // ==========================================
  // PEOPLE (EMPLOYEES)
  // ==========================================
  @Get('employees')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.people.view')
  async listEmployees(
    @Query('search') search?: string,
    @Query('departmentId') departmentId?: string,
    @Query('status') status?: string,
  ) {
    return this.hrService.listEmployees(search, departmentId, status);
  }

  @Post('employees')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.people.manage')
  async createEmployee(@Body() body: any, @Req() req: any) {
    return this.hrService.createEmployee(body, req.user);
  }

  @Patch('employees/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.people.manage')
  async updateEmployee(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updateEmployee(id, body, req.user);
  }

  @Post('employees/:id/offboard')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.people.manage')
  async offboardEmployee(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.offboardEmployee(id, body, req.user);
  }

  @Delete('employees/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.people.manage')
  async deleteEmployee(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteEmployee(id, req.user);
  }

  // ==========================================
  // TIME & LEAVE
  // ==========================================
  @Get('leave')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.leave.view')
  async listLeaveRequests(@Query('status') status?: string) {
    return this.hrService.listLeaveRequests(status);
  }

  @Post('leave/:id/review')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.leave.manage')
  async reviewLeave(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.reviewLeaveRequest(id, body, req.user);
  }

  // ==========================================
  // HR OPERATIONS
  // ==========================================
  @Get('operations')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.operations.view')
  async getOperationsData() {
    return this.hrService.getOperationsData();
  }

  @Post('operations/checklists')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.operations.manage')
  async createChecklist(@Body() body: any, @Req() req: any) {
    return this.hrService.createChecklist(body, req.user);
  }

  @Patch('operations/tasks/:taskId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.operations.manage')
  async toggleChecklistTask(
    @Param('taskId') taskId: string,
    @Body() body: { isCompleted: boolean },
    @Req() req: any,
  ) {
    return this.hrService.toggleChecklistTask(taskId, Boolean(body.isCompleted), req.user);
  }

  @Post('operations/doc-requests')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.operations.manage')
  async createDocumentRequest(@Body() body: any, @Req() req: any) {
    return this.hrService.createDocumentRequest(body, req.user);
  }

  @Patch('operations/doc-requests/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.operations.manage')
  async updateDocumentRequest(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updateDocumentRequest(id, body, req.user);
  }

  // ==========================================
  // POLICY GOVERNANCE
  // ==========================================
  @Get('policies')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.policies.view')
  async listPolicies() {
    return this.hrService.listPolicies();
  }

  @Post('policies')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.policies.manage')
  async createPolicy(@Body() body: any, @Req() req: any) {
    return this.hrService.createPolicy(body, req.user);
  }

  @Post('policies/:id/archive')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.policies.manage')
  async archivePolicy(@Param('id') id: string, @Req() req: any) {
    return this.hrService.archivePolicy(id, req.user);
  }

  // ==========================================
  // KNOWLEDGE HUB
  // ==========================================
  @Get('knowledge')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.view')
  async listKnowledge(@Query('search') search?: string, @Query('category') category?: string) {
    return this.hrService.listKnowledge(search, category);
  }

  @Post('knowledge')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.manage')
  async createKnowledge(@Body() body: any, @Req() req: any) {
    return this.hrService.createKnowledge(body, req.user);
  }

  @Patch('knowledge/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.manage')
  async updateKnowledge(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updateKnowledge(id, body, req.user);
  }

  @Delete('knowledge/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.manage')
  async deleteKnowledge(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteKnowledge(id, req.user);
  }

  // ==========================================
  // HIRING
  // ==========================================
  @Get('hiring/jobs')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.hiring.view')
  async listHiringData() {
    return this.hrService.listHiringData();
  }

  @Post('hiring/jobs')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.hiring.manage')
  async createJobOpening(@Body() body: any, @Req() req: any) {
    return this.hrService.createJobOpening(body, req.user);
  }

  @Post('hiring/jobs/:jobId/applicants')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.hiring.manage')
  async addJobApplicant(@Param('jobId') jobId: string, @Body() body: any, @Req() req: any) {
    return this.hrService.addJobApplicant(jobId, body, req.user);
  }

  @Patch('hiring/applicants/:id/stage')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.hiring.manage')
  async updateApplicantStage(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updateApplicantStage(id, body, req.user);
  }

  // ==========================================
  // WORKSPACE SETTINGS (HR)
  // ==========================================
  @Get('settings')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async getSettings() {
    return this.hrService.getSettings();
  }

  @Patch('settings')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async updateSettings(@Body() body: any, @Req() req: any) {
    return this.hrService.updateSettings(body, req.user);
  }

  @Post('settings/departments')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async createDepartment(@Body() body: any, @Req() req: any) {
    return this.hrService.createDepartment(body, req.user);
  }

  @Post('settings/job-titles')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async createJobTitle(@Body() body: any, @Req() req: any) {
    return this.hrService.createJobTitle(body, req.user);
  }

  @Post('settings/leave-types')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async upsertLeaveType(@Body() body: any, @Req() req: any) {
    return this.hrService.upsertLeaveType(body, req.user);
  }

  @Post('settings/holidays')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async createHoliday(@Body() body: any, @Req() req: any) {
    return this.hrService.createHoliday(body, req.user);
  }

  @Delete('settings/holidays/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async deleteHoliday(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteHoliday(id, req.user);
  }
}
