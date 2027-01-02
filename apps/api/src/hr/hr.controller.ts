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
import { HrService } from './hr.service';
import { HrAdvancedService } from './hr-advanced.service';
import { HrAttendanceService } from './hr-attendance.service';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('hr')
@UseGuards(AdminAuthGuard)
export class HrController {
  constructor(
    private readonly hrService: HrService,
    private readonly hrAdvanced: HrAdvancedService,
    private readonly hrAttendance: HrAttendanceService,
  ) {}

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

  @Get('me/payslips')
  async getMyPayslips(@Req() req: any) {
    return this.hrAdvanced.getMyPayslips(req.user);
  }

  @Get('me/payslips/:itemId/pdf')
  async downloadMyPayslip(@Param('itemId') itemId: string, @Req() req: any, @Res() res: Response) {
    const { filename, buffer } = await this.hrAdvanced.buildMyPayslipPdf(itemId, req.user);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Get('me/reviews')
  async getMyReviews(@Req() req: any) {
    return this.hrAdvanced.getMyReviews(req.user);
  }

  @Post('me/reviews/:reviewId/self')
  async submitMySelfReview(@Param('reviewId') reviewId: string, @Body() body: any, @Req() req: any) {
    return this.hrAdvanced.submitMySelfReview(reviewId, body, req.user);
  }

  @Get('me/attendance')
  async getMyAttendance(@Req() req: any) {
    return this.hrAttendance.getMyAttendance(req.user);
  }

  @Post('me/attendance/clock-in')
  async clockIn(@Req() req: any) {
    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      '';
    const deviceInfo = String(req.headers['user-agent'] || '');
    return this.hrAttendance.clockIn(req.user, { deviceInfo, ipAddress: ip });
  }

  @Post('me/attendance/clock-out')
  async clockOut(@Req() req: any) {
    return this.hrAttendance.clockOut(req.user);
  }

  @Get('me/training')
  async getMyTraining(@Req() req: any) {
    return this.hrAttendance.getMyTraining(req.user);
  }

  @Post('me/training/:articleId/complete')
  async markTrainingCompleted(@Param('articleId') articleId: string, @Req() req: any) {
    return this.hrAttendance.markTrainingCompleted(articleId, req.user);
  }

  @Post('me/doc-requests/:id/upload')
  async uploadMyDocRequest(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrAttendance.uploadMyDocumentRequest(id, body, req.user);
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

  @Post('operations/checklists/:checklistId/tasks')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.operations.manage')
  async addChecklistTask(@Param('checklistId') checklistId: string, @Body() body: any, @Req() req: any) {
    return this.hrService.addChecklistTask(checklistId, body, req.user);
  }

  @Delete('operations/checklists/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.operations.manage')
  async deleteChecklist(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteChecklist(id, req.user);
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

  @Delete('operations/tasks/:taskId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.operations.manage')
  async deleteChecklistTask(@Param('taskId') taskId: string, @Req() req: any) {
    return this.hrService.deleteChecklistTask(taskId, req.user);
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

  @Delete('operations/doc-requests/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.operations.manage')
  async deleteDocumentRequest(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteDocumentRequest(id, req.user);
  }

  @Post('operations/doc-requests/:id/review')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.operations.manage')
  async reviewDocumentRequest(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrAttendance.reviewDocumentRequest(id, body, req.user);
  }

  // ==========================================
  // ATTENDANCE (HR)
  // ==========================================
  @Get('attendance')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.attendance.view')
  async listAttendance(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('employeeId') employeeId?: string,
    @Query('departmentId') departmentId?: string,
  ) {
    return this.hrAttendance.listAdminAttendance({ from, to, employeeId, departmentId });
  }

  @Post('attendance/correct')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.attendance.manage')
  async correctAttendance(@Body() body: any, @Req() req: any) {
    return this.hrAttendance.correctAttendance(body, req.user);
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

  @Patch('policies/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.policies.manage')
  async updatePolicy(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updatePolicy(id, body, req.user);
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
  @Get('knowledge/categories')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.view')
  async listKnowledgeCategories() {
    return this.hrAttendance.listCategories();
  }

  @Post('knowledge/categories')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.manage')
  async createKnowledgeCategory(@Body() body: any, @Req() req: any) {
    return this.hrAttendance.createCategory(body, req.user);
  }

  @Patch('knowledge/categories/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.manage')
  async updateKnowledgeCategory(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrAttendance.updateCategory(id, body, req.user);
  }

  @Delete('knowledge/categories/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.manage')
  async deleteKnowledgeCategory(@Param('id') id: string, @Req() req: any) {
    return this.hrAttendance.deleteCategory(id, req.user);
  }

  @Get('knowledge/sections')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.view')
  async listKnowledgeSections(@Query('includeInactive') includeInactive?: string) {
    return this.hrAttendance.listSections(includeInactive === 'true');
  }

  @Post('knowledge/sections')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.manage')
  async createKnowledgeSection(@Body() body: any, @Req() req: any) {
    return this.hrAttendance.createSection(body, req.user);
  }

  @Patch('knowledge/sections/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.manage')
  async updateKnowledgeSection(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrAttendance.updateSection(id, body, req.user);
  }

  @Delete('knowledge/sections/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.manage')
  async deleteKnowledgeSection(@Param('id') id: string, @Req() req: any) {
    return this.hrAttendance.deleteOrArchiveSection(id, req.user);
  }

  @Post('knowledge/assign')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.manage')
  async assignKnowledgeTraining(@Body() body: any, @Req() req: any) {
    return this.hrAttendance.assignTraining(body, req.user);
  }

  @Get('knowledge/progress')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.view')
  async getKnowledgeProgress(
    @Query('articleId') articleId?: string,
    @Query('sectionId') sectionId?: string,
  ) {
    return this.hrAttendance.getTrainingProgress(articleId, sectionId);
  }

  @Get('knowledge')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.knowledge.view')
  async listKnowledge(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.hrService.listKnowledge(search, category, includeArchived === 'true');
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

  @Patch('hiring/jobs/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.hiring.manage')
  async updateJobOpening(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updateJobOpening(id, body, req.user);
  }

  @Delete('hiring/jobs/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.hiring.manage')
  async deleteJobOpening(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteJobOpening(id, req.user);
  }

  @Patch('hiring/applicants/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.hiring.manage')
  async updateApplicant(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updateApplicant(id, body, req.user);
  }

  @Delete('hiring/applicants/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.hiring.manage')
  async deleteApplicant(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteApplicant(id, req.user);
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

  @Patch('settings/departments/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async updateDepartment(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updateDepartment(id, body, req.user);
  }

  @Delete('settings/departments/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async deleteDepartment(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteDepartment(id, req.user);
  }

  @Post('settings/job-titles')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async createJobTitle(@Body() body: any, @Req() req: any) {
    return this.hrService.createJobTitle(body, req.user);
  }

  @Patch('settings/job-titles/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async updateJobTitle(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updateJobTitle(id, body, req.user);
  }

  @Delete('settings/job-titles/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async deleteJobTitle(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteJobTitle(id, req.user);
  }

  @Post('settings/job-grades')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async createJobGrade(@Body() body: any, @Req() req: any) {
    return this.hrService.createJobGrade(body, req.user);
  }

  @Patch('settings/job-grades/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async updateJobGrade(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updateJobGrade(id, body, req.user);
  }

  @Delete('settings/job-grades/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async deleteJobGrade(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteJobGrade(id, req.user);
  }

  @Post('settings/leave-types')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async upsertLeaveType(@Body() body: any, @Req() req: any) {
    return this.hrService.upsertLeaveType(body, req.user);
  }

  @Delete('settings/leave-types/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async deleteLeaveType(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteLeaveType(id, req.user);
  }

  @Post('settings/holidays')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async createHoliday(@Body() body: any, @Req() req: any) {
    return this.hrService.createHoliday(body, req.user);
  }

  @Patch('settings/holidays/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async updateHoliday(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrService.updateHoliday(id, body, req.user);
  }

  @Delete('settings/holidays/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.settings.manage')
  async deleteHoliday(@Param('id') id: string, @Req() req: any) {
    return this.hrService.deleteHoliday(id, req.user);
  }

  // ==========================================
  // PAYROLL (PHASE C)
  // ==========================================
  @Get('payroll/settings')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.view')
  async getPayrollSettings() {
    return this.hrAdvanced.getPayrollSettings();
  }

  @Patch('payroll/settings')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async updatePayrollSettings(@Body() body: any, @Req() req: any) {
    return this.hrAdvanced.updatePayrollSettings(body, req.user);
  }

  @Get('payroll/compensations')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.view')
  async listCompensations(@Req() req: any) {
    return this.hrAdvanced.listCompensations(req.user);
  }

  @Patch('payroll/compensations/:employeeId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async upsertCompensation(@Param('employeeId') employeeId: string, @Body() body: any, @Req() req: any) {
    return this.hrAdvanced.upsertCompensation(employeeId, body, req.user);
  }

  @Post('payroll/compensations/:employeeId/components')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async createPayComponent(@Param('employeeId') employeeId: string, @Body() body: any, @Req() req: any) {
    return this.hrAdvanced.createPayComponent(employeeId, body, req.user);
  }

  @Patch('payroll/components/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async updatePayComponent(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrAdvanced.updatePayComponent(id, body, req.user);
  }

  @Delete('payroll/components/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async deletePayComponent(@Param('id') id: string, @Req() req: any) {
    return this.hrAdvanced.deletePayComponent(id, req.user);
  }

  @Get('payroll/runs')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.view')
  async listPayrollRuns(@Req() req: any) {
    return this.hrAdvanced.listPayrollRuns(req.user);
  }

  @Post('payroll/runs')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async generatePayrollRun(@Body() body: { periodMonth: string }, @Req() req: any) {
    return this.hrAdvanced.generatePayrollRun(body.periodMonth, req.user);
  }

  @Post('payroll/runs/:id/regenerate')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async regeneratePayrollRun(@Param('id') id: string, @Req() req: any) {
    return this.hrAdvanced.regeneratePayrollRun(id, req.user);
  }

  @Patch('payroll/items/:itemId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async updatePayrollItem(@Param('itemId') itemId: string, @Body() body: any, @Req() req: any) {
    return this.hrAdvanced.updatePayrollItem(itemId, body, req.user);
  }

  @Post('payroll/runs/:id/approve')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async approvePayrollRun(@Param('id') id: string, @Req() req: any) {
    return this.hrAdvanced.approvePayrollRun(id, req.user);
  }

  @Post('payroll/runs/:id/reopen')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async reopenPayrollRun(@Param('id') id: string, @Body() body: { reason: string }, @Req() req: any) {
    return this.hrAdvanced.reopenPayrollRun(id, body.reason, req.user);
  }

  @Post('payroll/runs/:id/mark-paid')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async markPayrollRunPaid(@Param('id') id: string, @Req() req: any) {
    return this.hrAdvanced.markPayrollRunPaid(id, req.user);
  }

  @Delete('payroll/runs/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async deletePayrollRun(@Param('id') id: string, @Req() req: any) {
    return this.hrAdvanced.deletePayrollRun(id, req.user);
  }

  @Get('payroll/items/:itemId/payslip')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.view_salaries')
  async downloadPayslip(@Param('itemId') itemId: string, @Res() res: Response) {
    const { filename, buffer } = await this.hrAdvanced.buildPayslipPdf(itemId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @Post('payroll/runs/:id/send-payslips')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.payroll.manage')
  async sendRunPayslips(@Param('id') id: string, @Req() req: any) {
    return this.hrAdvanced.sendRunPayslips(id, req.user);
  }

  // ==========================================
  // PERFORMANCE (PHASE C)
  // ==========================================
  @Get('performance/cycles')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.performance.view')
  async listPerformance() {
    return this.hrAdvanced.listPerformance();
  }

  @Post('performance/cycles')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.performance.manage')
  async createReviewCycle(@Body() body: any, @Req() req: any) {
    return this.hrAdvanced.createReviewCycle(body, req.user);
  }

  @Patch('performance/cycles/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.performance.manage')
  async updateReviewCycle(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrAdvanced.updateReviewCycle(id, body, req.user);
  }

  @Delete('performance/cycles/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.performance.manage')
  async deleteReviewCycle(@Param('id') id: string, @Req() req: any) {
    return this.hrAdvanced.deleteReviewCycle(id, req.user);
  }

  @Post('performance/cycles/:id/reviews')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.performance.manage')
  async assignReviewGoals(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrAdvanced.assignReviewGoals(id, body, req.user);
  }

  @Patch('performance/reviews/:id/goals')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.performance.manage')
  async updateReviewGoals(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrAdvanced.updateReviewGoals(id, body, req.user);
  }

  @Patch('performance/reviews/:id/manager')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.performance.manage')
  async updateManagerReview(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.hrAdvanced.updateManagerReview(id, body, req.user);
  }

  // ==========================================
  // INSIGHTS (PHASE C)
  // ==========================================
  @Get('insights')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('hr.insights.view')
  async getInsights() {
    return this.hrAdvanced.getInsights();
  }
}
