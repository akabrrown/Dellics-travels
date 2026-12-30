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
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { CrmService } from './crm.service';
import { EnquiriesService } from './enquiries.service';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('crm')
export class CrmController {
  constructor(
    private readonly crmService: CrmService,
    private readonly enquiriesService: EnquiriesService,
  ) {}

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.view')
  @Get('customers/check-duplicate')
  async checkDuplicateCustomer(
    @Query('email') email?: string,
    @Query('phone') phone?: string,
  ) {
    return this.crmService.checkDuplicateCustomer(email, phone);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.manage')
  @Post('customers')
  async createManualCustomer(@Body() body: any, @Req() req: any) {
    return this.crmService.createManualCustomer(body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.manage')
  @Patch('customers/:id')
  async updateManualCustomer(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.crmService.updateManualCustomer(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.manage')
  @Post('customers/:id/void')
  async voidCustomer(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    return this.crmService.voidCustomer(id, body.reason, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.delete')
  @Delete('customers/:id')
  async deleteCustomer(@Param('id') id: string, @Req() req: any) {
    return this.crmService.deleteCustomer(id, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.view')
  @Get('customers')
  async getCustomers(
    @Query('search') search?: string,
    @Query('segment') segment?: string,
    @Query('tier') tier?: string,
    @Query('source') source?: string,
    @Query('includeVoid') includeVoid?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Req() req?: any,
  ) {
    return this.crmService.getCustomers(
      {
        search,
        segment,
        tier,
        source,
        includeVoid,
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 50,
      },
      req?.user,
    );
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.view')
  @Get('customers/:id')
  async getCustomerById(@Param('id') id: string, @Req() req: any) {
    const customer = await this.crmService.getCustomerById(id, req.user);
    if (!customer) {
      return { statusCode: 404, message: 'Customer not found' };
    }
    return customer;
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.view')
  @Get('customers/:id/interactions')
  async getCustomerInteractions(
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ) {
    return this.crmService.getCustomerInteractions(
      id,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('support.view')
  @Get('interactions/inquiry/:inquiryId')
  async getInteractionsByInquiry(@Param('inquiryId') inquiryId: string) {
    return this.crmService.getInteractionsByInquiry(inquiryId);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.view')
  @Get('customers/:id/revenue')
  async getCustomerRevenue(@Param('id') id: string) {
    const revenue = await this.crmService.getCustomerRevenue(id);
    if (!revenue) {
      return { statusCode: 404, message: 'Customer not found' };
    }
    return revenue;
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.view')
  @Get('pipeline')
  async getPipeline(
    @Query('source') source?: string,
    @Query('agent') agent?: string,
    @Query('stage') stage?: string,
    @Query('includeVoid') includeVoid?: string,
  ) {
    return this.crmService.getPipeline({ source, agent, stage, includeVoid });
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.manage')
  @Post('pipeline')
  async createManualLead(@Body() body: any, @Req() req: any) {
    return this.crmService.createManualLead(body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.manage')
  @Patch('pipeline/:id/details')
  async updateManualLead(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.crmService.updateManualLead(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.manage')
  @Post('pipeline/:id/void')
  async voidLead(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    return this.crmService.voidLead(id, body.reason, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('leads.delete')
  @Delete('pipeline/:id')
  async deleteLead(@Param('id') id: string, @Req() req: any) {
    return this.crmService.deleteLead(id, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.manage')
  @Post('pipeline/:id/convert')
  async convertLeadToCustomer(
    @Param('id') id: string,
    @Body() body: { email?: string; name?: string; phone?: string },
    @Req() req: any,
  ) {
    return this.crmService.convertLeadToCustomer(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.manage')
  @Patch('pipeline/:id')
  async updateLeadStage(
    @Param('id') id: string,
    @Body()
    body: {
      stage: string;
      assigned_agent?: string;
      notes?: string;
      lost_reason?: string;
    },
  ) {
    return this.crmService.updateLeadStage(id, body);
  }

  @Post('interactions')
  async logInteraction(
    @Body()
    body: {
      user_id?: string;
      channel: string;
      subject: string;
      content: string;
      metadata?: Record<string, any>;
      agent_id?: string;
      inquiry_id?: string;
      booking_id?: string;
    },
  ) {
    return this.crmService.logInteraction(body);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.view')
  @Get('stats')
  async getStats() {
    return this.crmService.getStats();
  }

  // ==========================================
  // ENQUIRY PIPELINE & QUOTATIONS
  // ==========================================
  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.view')
  @Get('enquiries')
  async getEnquiryBoard(
    @Query('tab') tab?: string,
    @Query('service') service?: string,
    @Query('source') source?: string,
    @Query('staff') staff?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
    @Req() req?: any,
  ) {
    return this.enquiriesService.getEnquiryBoard({
      tab,
      service,
      source,
      staff,
      from,
      to,
      search,
      currentUserEmail: req?.user?.email,
      currentUserName: req?.user?.name,
    });
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.manage')
  @Post('enquiries')
  async createEnquiry(@Body() body: any, @Req() req: any) {
    return this.enquiriesService.createEnquiry(body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.manage')
  @Patch('enquiries/:id/wizard')
  async updateEnquiryWizard(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.enquiriesService.updateEnquiryWizard(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.view')
  @Get('enquiries/:id/pdf')
  async downloadEnquiryPdf(@Param('id') id: string, @Res() res: Response) {
    const { filename, buffer } = await this.enquiriesService.buildEnquiryPdf(id, true);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.manage')
  @Post('enquiries/:id/email')
  async emailEnquiryCustomerCopy(@Param('id') id: string, @Req() req: any) {
    return this.enquiriesService.emailEnquiryCustomerCopy(id, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.manage')
  @Patch('quotations/:quoteId')
  async updateQuotation(@Param('quoteId') quoteId: string, @Body() body: any, @Req() req: any) {
    return this.enquiriesService.updateQuotation(quoteId, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.manage')
  @Patch('enquiries/:id/stage')
  async moveEnquiryStage(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.enquiriesService.moveEnquiryStage(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.manage')
  @Patch('enquiries/:id/assign')
  async assignEnquiryStaff(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.enquiriesService.assignEnquiryStaff(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.manage')
  @Patch('enquiries/:id/followup')
  async updateEnquiryFollowup(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.enquiriesService.updateEnquiryFollowup(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.view')
  @Get('enquiries/staff-options')
  async listEnquiryStaffOptions() {
    return this.enquiriesService.listStaffOptions();
  }

  @UseGuards(AdminAuthGuard)
  @Get('notifications')
  async listMyNotifications(@Req() req: any) {
    return this.enquiriesService.listMyNotifications(req.user);
  }

  @UseGuards(AdminAuthGuard)
  @Post('notifications/read')
  async markNotificationsRead(@Body() body: { id?: string }, @Req() req: any) {
    return this.enquiriesService.markNotificationsRead(req.user, body?.id);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.delete')
  @Delete('quotations/:quoteId')
  async deleteQuotation(@Param('quoteId') quoteId: string, @Req() req: any) {
    return this.enquiriesService.deleteQuotation(quoteId, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.manage')
  @Post('enquiries/:id/quotations')
  async createQuotation(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.enquiriesService.createQuotation(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.view')
  @Get('quotations/:quoteId/pdf')
  async downloadQuotationPdf(@Param('quoteId') quoteId: string, @Res() res: Response) {
    const { filename, buffer } = await this.enquiriesService.buildQuotationPdf(quoteId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.manage')
  @Post('quotations/:quoteId/email')
  async emailQuotation(@Param('quoteId') quoteId: string, @Req() req: any) {
    return this.enquiriesService.emailQuotation(quoteId, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.manage')
  @Post('enquiries/:id/convert-booking')
  async convertEnquiryToBooking(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.enquiriesService.convertEnquiryToBooking(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('crm.enquiries.delete')
  @Delete('enquiries/:id')
  async deleteEnquiry(@Param('id') id: string, @Req() req: any) {
    return this.enquiriesService.deleteEnquiry(id, req.user);
  }
}
