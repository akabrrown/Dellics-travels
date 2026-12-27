import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Headers,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Req,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { StudyService } from './study.service';
import { StudyDocumentStatus, StudyTestStatus } from '@prisma/client';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import {
  SendCodeDto,
  VerifyCodeDto,
  StudentSignupDto,
  StudentLoginDto,
  StudentForgotPasswordDto,
  StudentResetPasswordDto,
  StudentOnboardingDto,
  CreatePastQuestionDto,
  UpdatePastQuestionDto,
  CreateStudentTestDto,
  UpdateStudentTestDto,
} from './dto/study-student.dto';

@Controller('study')
export class StudyController {
  constructor(private readonly studyService: StudyService) { }

  // ==========================================
  // STUDENT AUTH & VERIFICATION ENDPOINTS
  // ==========================================

  @Post('auth/send-code')
  async sendCode(@Body() body: SendCodeDto) {
    return this.studyService.sendVerificationCode(body);
  }

  @Post('auth/verify-code')
  async verifyCode(@Body() body: VerifyCodeDto) {
    return this.studyService.verifyCode(body);
  }

  @Post('auth/signup')
  async signup(@Body() body: StudentSignupDto) {
    return this.studyService.studentSignup(body);
  }

  @Post('auth/login')
  async login(@Body() body: StudentLoginDto) {
    return this.studyService.studentLogin(body);
  }

  @Post('auth/forgot-password')
  async forgotPassword(@Body() body: StudentForgotPasswordDto) {
    return this.studyService.studentForgotPassword(body);
  }

  @Post('auth/reset-password')
  async resetPassword(@Body() body: StudentResetPasswordDto) {
    return this.studyService.studentResetPassword(body);
  }

  @Post('onboarding')
  async saveOnboarding(@Body() body: StudentOnboardingDto) {
    return this.studyService.saveOnboarding(body);
  }

  @Get('portal/me')
  async getPortalData(@Query('email') email: string) {
    return this.studyService.getStudentPortalData(email);
  }

  @Post('applications/:id/documents/upload')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB limit
    fileFilter: (req, file, cb) => {
      const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
      if (!allowed.includes(file.mimetype)) {
        return cb(new BadRequestException('Only PDF, JPG, and PNG files up to 10MB are permitted.'), false);
      }
      cb(null, true);
    },
  }))
  async uploadFile(
    @Param('id') id: string,
    @Query('email') email: string,
    @Body('name') name: string,
    @UploadedFile() file: any,
  ) {
    if (!file) {
      throw new BadRequestException('File is required.');
    }
    const base64Data = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    return this.studyService.uploadStudentDocument(id, email, {
      name: name || file.originalname,
      file_url: base64Data,
      size_bytes: file.size,
      mime_type: file.mimetype,
    });
  }

  @Delete('documents/:docId')
  async deleteDocument(@Param('docId') docId: string, @Query('email') email: string) {
    return this.studyService.deleteStudentDocument(docId, email);
  }

  @Get('documents/:docId/download-url')
  async getDocumentDownloadUrl(
    @Param('docId') docId: string,
    @Query('email') email?: string,
    @Query('admin') admin?: string,
  ) {
    const isAdmin = admin === 'true';
    return this.studyService.getDocumentSignedUrl(docId, email, isAdmin);
  }

  // ==========================================
  // ADMIN STUDY CRM & DASHBOARD STATS
  // ==========================================

  @Get('metrics')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.students.view')
  async getMetrics() {
    return this.studyService.getMetrics();
  }

  @Get('applications')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.students.view')
  async getApplications(
    @Req() req: any,
    @Query('search') search?: string,
    @Query('stage') stage?: string,
  ) {
    const user = req.user;
    const isConsultantOnly = user?.roleId === 'consultant';
    return this.studyService.getAllApplications(search, stage, isConsultantOnly ? user.email : undefined);
  }

  @Patch('applications/:id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.applications.update')
  async updateApplication(@Param('id') id: string, @Body() body: any) {
    return this.studyService.updateApplication(id, body);
  }

  @Patch('applications/:id/journey-stage')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.applications.update')
  async updateJourneyStage(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.studyService.updateJourneyStage(id, body, req.user);
  }

  @Post('applications/:id/documents')
  async addDocument(
    @Param('id') id: string,
    @Body() body: { name: string; file_url: string },
  ) {
    return this.studyService.createDocument(id, body);
  }

  @Patch('applications/:id/documents/:docId')
  async updateDocument(
    @Param('id') id: string,
    @Param('docId') docId: string,
    @Body() body: { status: StudyDocumentStatus },
  ) {
    return this.studyService.updateDocumentStatus(id, docId, body.status);
  }

  @Post('applications/:id/tests')
  async addTest(
    @Param('id') id: string,
    @Body() body: CreateStudentTestDto,
  ) {
    return this.studyService.createStudentTest(id, body);
  }

  @Patch('applications/:id/tests/:testId')
  async updateTest(
    @Param('id') id: string,
    @Param('testId') testId: string,
    @Body() body: UpdateStudentTestDto,
  ) {
    return this.studyService.updateStudentTest(id, testId, body);
  }

  @Delete('applications/:id/tests/:testId')
  async deleteTest(
    @Param('id') id: string,
    @Param('testId') testId: string,
    @Query('email') email?: string,
  ) {
    return this.studyService.deleteStudentTest(id, testId, email);
  }

  @Post('applications/:id/notes')
  async addNote(
    @Param('id') id: string,
    @Body() body: { author_name: string; text: string },
  ) {
    return this.studyService.addNote(id, body);
  }

  // ==========================================
  // PAST QUESTIONS ENDPOINTS
  // ==========================================

  @Get('past-questions')
  async getPastQuestions(@Query('exam') exam?: string) {
    return this.studyService.getPastQuestions(exam);
  }

  @Get('past-questions/admin')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.past_questions.manage')
  async getPastQuestionsAdmin(@Query('exam') exam?: string) {
    return this.studyService.getAllPastQuestionsAdmin(exam);
  }

  @Post('past-questions/upload')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.past_questions.manage')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB max
  }))
  async uploadPastQuestionFile(@UploadedFile() file: any) {
    return this.studyService.uploadPastQuestionFile(file);
  }

  @Post('past-questions')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.past_questions.manage')
  async createPastQuestion(@Body() body: CreatePastQuestionDto) {
    return this.studyService.createPastQuestion(body);
  }

  @Patch('past-questions/:id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.past_questions.manage')
  async updatePastQuestion(
    @Param('id') id: string,
    @Body() body: UpdatePastQuestionDto,
  ) {
    return this.studyService.updatePastQuestion(id, body);
  }

  @Delete('past-questions/:id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.past_questions.delete')
  async deletePastQuestion(@Param('id') id: string, @Req() req: any) {
    return this.studyService.deletePastQuestion(id, req.user);
  }

  @Post('admin/students')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.students.create')
  async createManualStudent(@Body() body: any, @Req() req: any) {
    return this.studyService.createManualStudent(body, req.user);
  }

  @Post('admin/applications')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.applications.create')
  async createManualApplication(@Body() body: any, @Req() req: any) {
    return this.studyService.createManualApplication(body, req.user);
  }

  @Delete('admin/students/:userId')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.students.delete')
  async deleteStudent(@Param('userId') userId: string, @Req() req: any) {
    return this.studyService.deleteStudent(userId, req.user);
  }

  @Delete('admin/applications/:id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.applications.delete')
  async deleteApplication(@Param('id') id: string, @Req() req: any) {
    return this.studyService.deleteApplication(id, req.user);
  }

  @Delete('admin/documents/:docId')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.documents.delete')
  async adminDeleteDocument(@Param('docId') docId: string, @Req() req: any) {
    return this.studyService.adminDeleteDocument(docId, req.user);
  }

  // ==========================================
  // CLAIMS & MARKETING METRICS
  // ==========================================
  @Get('claims')
  async getClaims() {
    return this.studyService.getClaims();
  }

  @Patch('claims')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.claims_partners.manage')
  async updateClaims(@Body() body: any) {
    return this.studyService.updateClaims(body);
  }

  // ==========================================
  // OFFICIAL PARTNER UNIVERSITIES
  // ==========================================
  @Get('official-partners')
  async getOfficialPartners() {
    return this.studyService.getOfficialPartners();
  }

  @Get('official-partners/admin')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.claims_partners.manage')
  async getOfficialPartnersAdmin() {
    return this.studyService.getOfficialPartnersAdmin();
  }

  @Post('official-partners')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.claims_partners.manage')
  async createOfficialPartner(@Body() body: any) {
    return this.studyService.createOfficialPartner(body);
  }

  @Patch('official-partners/:id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.claims_partners.manage')
  async updateOfficialPartner(@Param('id') id: string, @Body() body: any) {
    return this.studyService.updateOfficialPartner(id, body);
  }

  @Delete('official-partners/:id')
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('consult.claims_partners.manage')
  async deleteOfficialPartner(@Param('id') id: string) {
    return this.studyService.deleteOfficialPartner(id);
  }
}
