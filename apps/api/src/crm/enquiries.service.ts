import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { Prisma } from '@prisma/client';
import { DELLICS_SHARED } from '@dellics/config';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { SimpleA4Pdf } from '../invoices/pdf-builder.util';
import {
  DOC_NAVY,
  DOC_ORANGE,
  DOC_SLATE,
  DOC_MUTED,
  drawDellicsDocFooter,
  drawDellicsDocHeader,
  getCompanyPaymentLines,
} from '../invoices/doc-templates.util';
import { sendResendEmail } from '../common/utils/resend.util';

export const ENQUIRY_STAGES = [
  'NEW',
  'CONTACTED',
  'QUOTATION_SENT',
  'CONFIRMED',
  'CLOSED_DEALS',
  'LOST',
] as const;

function normalizeStage(raw: string): string {
  switch (raw) {
    case 'QUALIFIED':
      return 'CONTACTED';
    case 'PROPOSAL_SENT':
    case 'NEGOTIATING':
      return 'QUOTATION_SENT';
    case 'WON':
      return 'CLOSED_DEALS';
    default:
      return ENQUIRY_STAGES.includes(raw as any) ? raw : 'NEW';
  }
}

@Injectable()
export class EnquiriesService {
  private cachedLogoBuffer: Buffer | null | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
  ) {}

  private getLogoBuffer(): Buffer | null {
    if (this.cachedLogoBuffer !== undefined) return this.cachedLogoBuffer;
    const candidates = [
      path.join(__dirname, '..', 'invoices', 'assets', 'logo.jpeg'),
      path.resolve(process.cwd(), 'src', 'invoices', 'assets', 'logo.jpeg'),
      path.resolve(process.cwd(), 'apps', 'api', 'src', 'invoices', 'assets', 'logo.jpeg'),
      path.resolve(process.cwd(), 'apps', 'admin', 'public', 'logo.jpeg'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        this.cachedLogoBuffer = fs.readFileSync(p);
        return this.cachedLogoBuffer;
      }
    }
    this.cachedLogoBuffer = null;
    return null;
  }

  private async notifyAssignedStaff(staffValue: string | null | undefined, lead: any, actorName: string) {
    const raw = (staffValue || '').trim();
    if (!raw) return;

    const user = await this.prisma.user.findFirst({
      where: {
        admin_status: { not: 'REMOVED' },
        OR: [
          { email: { equals: raw, mode: 'insensitive' } },
          { name: { equals: raw, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, email: true },
    });

    const recipientEmail = user?.email || (raw.includes('@') ? raw : '');
    if (!recipientEmail) return;

    const clientName = lead.contact_name || lead.user?.name || 'Client';
    const title = `Enquiry assigned: ${clientName}`;
    const message = `${actorName} assigned enquiry for ${clientName} (${lead.interest || 'General'}) to you.`;

    await this.prisma.adminNotification.create({
      data: {
        recipient_user_id: user?.id || null,
        recipient_email: recipientEmail.toLowerCase(),
        title,
        message,
        link: '/enquiries',
        entity_type: 'ENQUIRY',
        entity_id: lead.id,
      },
    });

    await sendResendEmail({
      to: recipientEmail,
      subject: `${title} — Dellics Admin`,
      html: `<p>Hello ${user?.name || recipientEmail},</p><p>${message}</p><p><strong>Email:</strong> ${lead.contact_email || '—'}<br/><strong>Phone:</strong> ${lead.contact_phone || '—'}<br/><strong>Destination:</strong> ${lead.destination || '—'}</p><p>Open Enquiries in the Admin Dashboard to follow up.</p>`,
    }).catch(() => {});
  }

  private async syncAssignmentToConsult(lead: any, assignedValue: string | null) {
    const email = (lead.contact_email || lead.user?.email || '').trim().toLowerCase();
    if (!email) return;

    let staffName = assignedValue?.trim() || null;
    let staffEmail: string | null = null;
    if (staffName) {
      const staffUser = await this.prisma.user.findFirst({
        where: {
          OR: [
            { email: { equals: staffName, mode: 'insensitive' } },
            { name: { equals: staffName, mode: 'insensitive' } },
          ],
        },
        select: { name: true, email: true },
      });
      if (staffUser) {
        staffName = staffUser.name;
        staffEmail = staffUser.email;
      } else if (staffName.includes('@')) {
        staffEmail = staffName;
      }
    }

    const matchedConsultant = staffEmail || staffName
      ? await this.prisma.consultant.findFirst({
          where: {
            OR: [
              ...(staffEmail ? [{ email: { equals: staffEmail, mode: 'insensitive' as const } }] : []),
              ...(staffName ? [{ full_name: { equals: staffName, mode: 'insensitive' as const } }] : []),
            ],
          },
          select: { id: true, full_name: true, email: true, phone: true },
        })
      : null;

    await this.prisma.consultationRequest.updateMany({
      where: { email: { equals: email, mode: 'insensitive' } },
      data: {
        ...(matchedConsultant ? { consultant_id: matchedConsultant.id } : {}),
        ...(staffName || staffEmail
          ? {
              assigned_consultant: {
                id: matchedConsultant?.id || null,
                name: matchedConsultant?.full_name || staffName,
                email: matchedConsultant?.email || staffEmail,
                phone: matchedConsultant?.phone || null,
              },
            }
          : { consultant_id: null, assigned_consultant: Prisma.DbNull }),
      },
    });

    await this.prisma.studyApplication.updateMany({
      where: { applicant_email: { equals: email, mode: 'insensitive' } },
      data: {
        assigned_consultant_id: matchedConsultant?.id || null,
        assigned_consultant_name: staffName || null,
      },
    });
  }

  async listStaffOptions() {
    const users = await this.prisma.user.findMany({
      where: {
        admin_role_id: { not: null },
        admin_status: { in: ['ACTIVE', 'INVITED'] },
      },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });
    return { status: 'success', data: users };
  }

  async listMyNotifications(adminUser: any) {
    const email = (adminUser?.email || '').trim().toLowerCase();
    if (!email) return { status: 'success', data: [], unreadCount: 0 };
    const items = await this.prisma.adminNotification.findMany({
      where: { recipient_email: { equals: email, mode: 'insensitive' } },
      orderBy: { created_at: 'desc' },
      take: 30,
    });
    const unreadCount = items.filter((n) => !n.is_read).length;
    return { status: 'success', data: items, unreadCount };
  }

  async markNotificationsRead(adminUser: any, id?: string) {
    const email = (adminUser?.email || '').trim().toLowerCase();
    if (!email) return { status: 'success' };
    await this.prisma.adminNotification.updateMany({
      where: {
        recipient_email: { equals: email, mode: 'insensitive' },
        ...(id ? { id } : { is_read: false }),
      },
      data: { is_read: true, read_at: new Date() },
    });
    return { status: 'success' };
  }

  private async logAudit(adminUser: any, action: string, details: any) {
    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action,
      details,
    });
  }

  async getEnquiryBoard(params: {
    tab?: string;
    service?: string;
    source?: string;
    staff?: string;
    from?: string;
    to?: string;
    search?: string;
    currentUserEmail?: string;
    currentUserName?: string;
  }) {
    const where: any = { status: 'ACTIVE' };
    if (params.source && params.source !== 'ALL') where.source = params.source;
    if (params.service && params.service !== 'ALL') {
      where.interest = { contains: params.service, mode: 'insensitive' };
    }
    if (params.staff && params.staff !== 'ALL') {
      where.assigned_agent = { contains: params.staff, mode: 'insensitive' };
    }
    if (params.from || params.to) {
      where.created_at = {
        ...(params.from ? { gte: new Date(`${params.from.slice(0, 10)}T00:00:00.000Z`) } : {}),
        ...(params.to ? { lte: new Date(`${params.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
      };
    }

    const leads = await this.prisma.leadPipeline.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        inquiry: true,
        quotations: { include: { items: true }, orderBy: { created_at: 'desc' } },
        stage_history: { orderBy: { created_at: 'desc' }, take: 20 },
      },
      orderBy: { updated_at: 'desc' },
    });

    const nowMs = Date.now();
    const enriched = leads
      .map((l) => {
        const displayStage = normalizeStage(l.stage);
        const lastMove = l.stage_history?.[0]?.created_at || l.created_at;
        const daysInStage = Math.max(0, Math.floor((nowMs - new Date(lastMove).getTime()) / 86400000));
        const followupDue =
          Boolean(l.next_followup) &&
          new Date(l.next_followup as Date).getTime() <= nowMs &&
          displayStage !== 'CLOSED_DEALS' &&
          displayStage !== 'LOST';

        return {
          ...l,
          displayStage,
          daysInStage,
          followupDue,
          estimated_value: l.estimated_value ? Number(l.estimated_value.toString()) : 0,
        };
      })
      .filter((l) => {
        if (params.tab === 'MINE') {
          const ag = (l.assigned_agent || '').toLowerCase();
          const meEmail = (params.currentUserEmail || '').toLowerCase();
          const meName = (params.currentUserName || '').toLowerCase();
          if (
            !ag ||
            (ag !== meEmail &&
              ag !== meName &&
              !(meName && ag.includes(meName)) &&
              !(meName && meName.includes(ag)))
          ) {
            return false;
          }
        }
        if (params.tab === 'FOLLOWUP' && !l.followupDue) return false;
        if (params.search) {
          const q = params.search.toLowerCase();
          const hay = `${l.contact_name || ''} ${l.user?.name || ''} ${l.contact_email || ''} ${l.user?.email || ''} ${l.destination || ''} ${l.interest || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    const board: Record<string, typeof enriched> = {};
    const stageValues: Record<string, number> = {};
    const stageCounts: Record<string, number> = {};
    for (const s of ENQUIRY_STAGES) {
      board[s] = enriched.filter((l) => l.displayStage === s);
      stageCounts[s] = board[s].length;
      stageValues[s] = board[s].reduce((sum, l) => sum + (l.estimated_value || 0), 0);
    }

    const total = enriched.length;
    const closedCount = stageCounts['CLOSED_DEALS'] || 0;
    const conversionRate = total > 0 ? Math.round((closedCount / total) * 1000) / 10 : 0;

    const byStaffMap: Record<string, { total: number; closed: number }> = {};
    const bySourceMap: Record<string, { total: number; closed: number }> = {};
    for (const l of enriched) {
      const st = l.assigned_agent || 'Unassigned';
      if (!byStaffMap[st]) byStaffMap[st] = { total: 0, closed: 0 };
      byStaffMap[st].total++;
      if (l.displayStage === 'CLOSED_DEALS') byStaffMap[st].closed++;

      const src = l.source_channel || l.source || 'OTHER';
      if (!bySourceMap[src]) bySourceMap[src] = { total: 0, closed: 0 };
      bySourceMap[src].total++;
      if (l.displayStage === 'CLOSED_DEALS') bySourceMap[src].closed++;
    }

    return {
      status: 'success',
      data: {
        board,
        items: enriched,
        stageCounts,
        stageValues,
        total,
        conversionRate,
        byStaff: Object.entries(byStaffMap).map(([name, v]) => ({
          name,
          ...v,
          rate: v.total > 0 ? Math.round((v.closed / v.total) * 1000) / 10 : 0,
        })),
        bySource: Object.entries(bySourceMap).map(([name, v]) => ({
          name,
          ...v,
          rate: v.total > 0 ? Math.round((v.closed / v.total) * 1000) / 10 : 0,
        })),
      },
    };
  }

  async createEnquiry(dto: any, adminUser: any) {
    if (!dto.contactName?.trim()) {
      throw new BadRequestException('Customer / contact name is required.');
    }
    const email = dto.contactEmail?.trim().toLowerCase() || null;
    const phone = dto.contactPhone?.trim() || null;
    let userId = dto.userId || null;

    if (!userId && (email || phone)) {
      const existingUser = await this.prisma.user.findFirst({
        where: {
          OR: [
            ...(email ? [{ email }] : []),
            ...(phone ? [{ phone }] : []),
          ],
        },
        select: { id: true },
      });
      if (existingUser) userId = existingUser.id;
    }

    const allowedSources = [
      'FLIGHT_SEARCH', 'HOTEL_SEARCH', 'TOUR_INQUIRY', 'ESIM_ORDER', 'VISA_REQUEST',
      'DIASPORA_PACKAGE', 'CORPORATE_INQUIRY', 'TRANSFER_REQUEST', 'CAR_HIRE',
      'DIRECT_SIGNUP', 'REFERRAL', 'WALK_IN', 'WHATSAPP', 'SOCIAL_MEDIA', 'PHONE_CALL', 'MANUAL_ADMIN',
    ];
    const sourceEnum = allowedSources.includes(dto.source) ? dto.source : 'MANUAL_ADMIN';
    const initialStage = ENQUIRY_STAGES.includes(dto.stage) ? dto.stage : 'NEW';
    const actor = adminUser?.name || adminUser?.email || 'Staff';

    const created = await this.prisma.leadPipeline.create({
      data: {
        user_id: userId,
        stage: initialStage as any,
        source: sourceEnum as any,
        source_channel: dto.sourceChannel?.trim() || sourceEnum,
        contact_name: dto.contactName.trim(),
        contact_email: email,
        contact_phone: phone,
        interest: dto.interest?.trim() || 'flight',
        business: dto.business || 'TRAVELS',
        destination: dto.destination?.trim() || null,
        travel_dates: dto.travelDates?.trim() || null,
        people_count: Math.max(1, Number(dto.peopleCount) || 1),
        estimated_value: dto.estimatedValue ? new Prisma.Decimal(Number(dto.estimatedValue).toFixed(2)) : null,
        currency: dto.currency || 'GHS',
        next_followup: dto.nextFollowup ? new Date(dto.nextFollowup) : null,
        assigned_agent: dto.assignedAgent?.trim() || null,
        notes: dto.notes?.trim() || null,
        wizard_data: dto.wizardData && typeof dto.wizardData === 'object' ? dto.wizardData : {},
        source_type: 'MANUAL',
        created_by_name: actor,
        status: 'ACTIVE',
      },
    });

    await this.prisma.leadStageHistory.create({
      data: {
        lead_id: created.id,
        from_stage: null,
        to_stage: initialStage,
        moved_by: actor,
        note: 'Enquiry created',
      },
    });

    if (Array.isArray(dto.quotationItems) && dto.quotationItems.length > 0) {
      await this.createQuotation(
        created.id,
        {
          currency: dto.currency || 'GHS',
          validUntil: dto.validUntil,
          notes: dto.quotationNotes,
          items: dto.quotationItems,
        },
        adminUser,
      );
    }

    await this.logAudit(adminUser, 'ENQUIRY_CREATED', { leadId: created.id, contactName: created.contact_name });
    if (created.assigned_agent) {
      await this.syncAssignmentToConsult(created, created.assigned_agent);
      await this.notifyAssignedStaff(created.assigned_agent, created, actor);
    }
    return { status: 'success', data: created };
  }

  async updateEnquiryWizard(id: string, dto: any, adminUser: any) {
    const existing = await this.prisma.leadPipeline.findUnique({ where: { id }, include: { user: true } });
    if (!existing) throw new NotFoundException('Enquiry not found.');

    const actor = adminUser?.name || adminUser?.email || 'Staff';
    const updated = await this.prisma.leadPipeline.update({
      where: { id },
      data: {
        ...(dto.contactName !== undefined ? { contact_name: dto.contactName?.trim() || existing.contact_name } : {}),
        ...(dto.contactEmail !== undefined ? { contact_email: dto.contactEmail?.trim().toLowerCase() || null } : {}),
        ...(dto.contactPhone !== undefined ? { contact_phone: dto.contactPhone?.trim() || null } : {}),
        ...(dto.interest !== undefined ? { interest: dto.interest?.trim() || null } : {}),
        ...(dto.destination !== undefined ? { destination: dto.destination?.trim() || null } : {}),
        ...(dto.travelDates !== undefined ? { travel_dates: dto.travelDates?.trim() || null } : {}),
        ...(dto.peopleCount !== undefined ? { people_count: Math.max(1, Number(dto.peopleCount) || 1) } : {}),
        ...(dto.estimatedValue !== undefined
          ? { estimated_value: dto.estimatedValue ? new Prisma.Decimal(Number(dto.estimatedValue).toFixed(2)) : null }
          : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency || 'GHS' } : {}),
        ...(dto.assignedAgent !== undefined ? { assigned_agent: dto.assignedAgent?.trim() || null } : {}),
        ...(dto.nextFollowup !== undefined ? { next_followup: dto.nextFollowup ? new Date(dto.nextFollowup) : null } : {}),
        ...(dto.followupNote !== undefined ? { followup_note: dto.followupNote?.trim() || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        ...(dto.wizardData !== undefined ? { wizard_data: dto.wizardData || {} } : {}),
      },
      include: { user: true },
    });

    if (dto.assignedAgent !== undefined && dto.assignedAgent !== existing.assigned_agent) {
      await this.syncAssignmentToConsult(updated, updated.assigned_agent);
      if (updated.assigned_agent) {
        await this.notifyAssignedStaff(updated.assigned_agent, updated, actor);
      }
    }

    await this.logAudit(adminUser, 'ENQUIRY_WIZARD_UPDATED', { leadId: id });
    return { status: 'success', data: updated };
  }

  async buildEnquiryPdf(
    id: string,
    includeStaffPage = true,
  ): Promise<{ filename: string; buffer: Buffer; lead: any }> {
    const lead = await this.prisma.leadPipeline.findUnique({
      where: { id },
      include: { user: true, quotations: { orderBy: { created_at: 'desc' }, take: 1 } },
    });
    if (!lead) throw new NotFoundException('Enquiry not found.');

    const w: any = lead.wizard_data && typeof lead.wizard_data === 'object' ? lead.wizard_data : {};
    const step1 = w.step1 || {};
    const step2 = w.step2 || {};
    const step3 = w.step3 || {};
    const services: string[] = Array.isArray(step1.services) ? step1.services : [];

    const pdf = new SimpleA4Pdf();
    const logoBuf = this.getLogoBuffer();
    const totalPages = includeStaffPage ? 3 : 2;

    const drawStepBar = (active: 1 | 2 | 3) => {
      const steps = ['01 CUSTOMER & TRIP', '02 SERVICE DETAILS', '03 INTERNAL USE'];
      steps.forEach((lbl, idx) => {
        const x = 36 + idx * 176;
        const isActive = idx + 1 === active;
        pdf.box(x, 100, 170, 20, {
          fillHex: isActive ? DOC_NAVY : '#F1F5F9',
          strokeHex: isActive ? DOC_NAVY : '#CBD5E1',
          lineWidth: 0.6,
        });
        pdf.text(lbl, x + 8, 106, {
          bold: true,
          size: 7.5,
          color: isActive ? '#FFFFFF' : DOC_SLATE,
        });
      });
    };

    const drawField = (x: number, y: number, wBox: number, label: string, val: string, h = 19) => {
      pdf.text(label, x, y, { size: 7.5, color: DOC_MUTED });
      pdf.box(x, y + 9, wBox, h, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
      if (val) {
        pdf.wrapText(String(val), x + 5, y + 14, Math.max(20, Math.floor(wBox / 5.2)), 9.5, {
          size: 8.2,
          color: '#0F172A',
        });
      }
    };

    // PAGE 1: 01 Customer & Trip
    drawDellicsDocHeader(pdf, logoBuf, { subtitleLeft: 'CUSTOMER ENQUIRY WIZARD' });
    drawStepBar(1);
    let y = 132;
    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('01  Customer information', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;
    drawField(36, y, 256, 'Full name *', step1.fullName || lead.contact_name || lead.user?.name || '');
    drawField(302, y, 257, 'Company / organisation (if applicable)', step1.company || '');
    y += 33;
    drawField(36, y, 256, 'Phone / WhatsApp *', step1.phone || lead.contact_phone || lead.user?.phone || '');
    drawField(302, y, 257, 'Email address', step1.email || lead.contact_email || lead.user?.email || '');
    y += 33;
    drawField(36, y, 256, 'Country of residence / city', step1.countryCity || '');
    drawField(302, y, 257, 'Preferred contact method', step1.preferredContact || '');
    y += 38;

    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('02  What can we help you with?', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;
    const allServices = [
      'Flight reservations',
      'Hotels / accommodation',
      'Tours & holiday packages',
      'Visa assistance',
      'Airport transfers / car hire',
      'Travel insurance',
      'eSIM / connectivity',
      'Diaspora / Ghana tours',
      'Travel consultation',
      'Corporate / group travel',
      'Other service',
    ];
    allServices.forEach((srv, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const sx = 36 + col * 176;
      const sy = y + row * 17;
      const checked = services.some((s) => s.toLowerCase() === srv.toLowerCase());
      pdf.box(sx, sy, 10, 10, { fillHex: checked ? DOC_NAVY : '#FFFFFF', strokeHex: DOC_NAVY, lineWidth: 0.6 });
      if (checked) pdf.text('X', sx + 2, sy + 1.5, { bold: true, size: 7, color: '#FFFFFF' });
      pdf.text(srv, sx + 15, sy + 1.5, { size: 8, color: DOC_SLATE });
    });
    y += 74;

    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('03  Travel overview', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;
    drawField(36, y, 256, 'Departure city / country *', step1.departure || '');
    drawField(302, y, 257, 'Destination(s) *', step1.destination || lead.destination || '');
    y += 33;
    drawField(36, y, 168, 'Departure date', step1.departureDate || lead.travel_dates || '');
    drawField(212, y, 168, 'Return date', step1.returnDate || '');
    drawField(388, y, 171, 'Dates flexible?', step1.datesFlexible || '');
    y += 33;
    drawField(36, y, 125, 'Adults (12+)', String(step1.adults ?? lead.people_count ?? ''));
    drawField(169, y, 125, 'Children (2-11)', String(step1.children ?? ''));
    drawField(302, y, 125, 'Infants (under 2)', String(step1.infants ?? ''));
    drawField(435, y, 124, 'Child age(s)', step1.childAges || '');
    y += 33;
    drawField(36, y, 256, 'Travel purpose', step1.purpose || '');
    drawField(
      302,
      y,
      257,
      'Estimated total budget + currency',
      step1.budget || (lead.estimated_value ? `${lead.currency} ${Number(lead.estimated_value).toFixed(2)}` : ''),
    );
    y += 33;
    drawField(36, y, 523, 'Special requests / accessibility needs / additional information', step1.specialRequests || lead.notes || '', 42);
    drawDellicsDocFooter(pdf, `CUSTOMER COPY | 1 / ${totalPages}`);

    // PAGE 2: 02 Service Details
    pdf.addPage();
    drawDellicsDocHeader(pdf, logoBuf, { subtitleLeft: 'CUSTOMER ENQUIRY WIZARD' });
    drawStepBar(2);
    y = 132;
    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('04  Flights, accommodation & tours', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;
    drawField(36, y, 256, 'Flight type (one-way / return / multi-city)', step2.flightType || '');
    drawField(302, y, 257, 'Cabin class (economy / business / other)', step2.cabinClass || '');
    y += 33;
    drawField(36, y, 256, 'Preferred airline / route / stopovers', step2.preferredAirline || '');
    drawField(302, y, 257, 'Baggage / other flight preferences', step2.baggage || '');
    y += 33;
    drawField(36, y, 168, 'Hotel category', step2.hotelCategory || '');
    drawField(212, y, 168, 'Room type / rooms', step2.roomType || '');
    drawField(388, y, 171, 'Meal plan', step2.mealPlan || '');
    y += 33;
    drawField(36, y, 168, 'Hotel check-in date', step2.hotelCheckIn || '');
    drawField(212, y, 168, 'Hotel check-out date', step2.hotelCheckOut || '');
    drawField(388, y, 171, 'Preferred hotel / area', step2.preferredHotel || '');
    y += 33;
    drawField(36, y, 256, 'Tour type (private / group / family / corporate)', step2.tourType || '');
    drawField(302, y, 257, 'Tour duration / preferred activities', step2.tourActivities || '');
    y += 38;

    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('05  Visa, transfers & other travel services', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;
    drawField(36, y, 256, 'Visa destination / visa type', step2.visaType || '');
    drawField(302, y, 257, 'Passport nationality (if visa requested)', step2.passportNationality || '');
    y += 33;
    drawField(36, y, 256, 'Visa application stage / intended travel date', step2.visaStage || '');
    drawField(302, y, 257, 'Transfer route / pickup / car hire needs', step2.transferNeeds || '');
    y += 33;
    drawField(36, y, 256, 'Insurance destination / coverage preference', step2.insuranceNeeds || '');
    drawField(302, y, 257, 'eSIM destination / duration / data needs', step2.esimNeeds || '');
    y += 33;
    drawField(36, y, 523, 'Other service requirements / itinerary preferences', step2.otherNeeds || '', 30);
    y += 46;

    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('06  Customer confirmation', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;
    pdf.text('This enquiry is not a confirmed booking. Prices and availability are subject to confirmation.', 36, y, {
      size: 8,
      color: DOC_SLATE,
    });
    pdf.text('For your security, do not include passport numbers, payment card details or bank information.', 36, y + 11, {
      size: 8,
      bold: true,
      color: DOC_NAVY,
    });
    y += 24;
    drawField(36, y, 170, 'Date (DD/MM/YYYY)', new Date(lead.created_at).toLocaleDateString('en-GB'));
    drawField(214, y, 345, 'Customer name / initials', step1.fullName || lead.contact_name || '');
    drawDellicsDocFooter(pdf, `CUSTOMER COPY | 2 / ${totalPages}`);

    // PAGE 3: STAFF ONLY (never emailed to customer)
    if (includeStaffPage) {
      pdf.addPage();
      drawDellicsDocHeader(pdf, logoBuf, { subtitleLeft: 'CUSTOMER ENQUIRY WIZARD' });
      drawStepBar(3);
      y = 128;
      pdf.text('For Dellics Travels staff only. Retain internally; do not send this page to customers.', 36, y, {
        bold: true,
        size: 8.5,
        color: '#DC2626',
      });
      y += 18;

      pdf.rect(36, y, 4, 13, DOC_ORANGE);
      pdf.text('07  Enquiry registration & assignment', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
      y += 18;
      drawField(36, y, 168, 'Enquiry reference / CRM ID', lead.id.slice(0, 12).toUpperCase());
      drawField(212, y, 168, 'Date & time received', new Date(lead.created_at).toLocaleString('en-GB'));
      drawField(388, y, 171, 'Assigned officer', lead.assigned_agent || 'Unassigned');
      y += 33;
      drawField(36, y, 523, 'Enquiry source', lead.source_channel || lead.source || '');
      y += 38;

      pdf.rect(36, y, 4, 13, DOC_ORANGE);
      pdf.text('08  Qualification & action plan', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
      y += 18;
      drawField(36, y, 256, 'Priority (urgent / high / normal)', step3.priority || 'normal');
      drawField(302, y, 257, 'Lead status', normalizeStage(lead.stage));
      y += 33;
      drawField(36, y, 256, 'Budget confirmed?', step3.budgetConfirmed || 'Pending');
      drawField(302, y, 257, 'Travel readiness / decision timeline', step3.decisionTimeline || '');
      y += 33;
      drawField(36, y, 523, 'Missing information / documents / requirements to confirm', step3.missingInfo || '', 36);
      y += 50;
      drawField(36, y, 523, 'Recommended next action / supplier checks / quotation notes', step3.nextAction || '', 36);
      y += 52;

      pdf.rect(36, y, 4, 13, DOC_ORANGE);
      pdf.text('09  Follow-up & closure', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
      y += 18;
      drawField(
        36,
        y,
        168,
        'Next follow-up date & time',
        lead.next_followup ? new Date(lead.next_followup).toLocaleString('en-GB') : '',
      );
      drawField(212, y, 168, 'Follow-up channel', step3.followupChannel || '');
      drawField(388, y, 171, 'Quotation reference', lead.quotations?.[0]?.quote_number || '');
      y += 33;
      drawField(36, y, 523, 'Closure reason / handover notes', lead.lost_reason || lead.followup_note || '', 36);
      drawDellicsDocFooter(pdf, 'STAFF ONLY | 3 / 3');
    }

    return {
      filename: `Enquiry-${(lead.contact_name || lead.id.slice(0, 8)).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
      buffer: pdf.toBuffer(),
      lead,
    };
  }

  async emailEnquiryCustomerCopy(id: string, adminUser: any) {
    const { filename, buffer, lead } = await this.buildEnquiryPdf(id, false);
    const email = lead.contact_email || lead.user?.email;
    if (!email) {
      throw new BadRequestException('Customer email is required to send the enquiry summary.');
    }
    const res = await sendResendEmail({
      to: email,
      subject: `Your Travel Enquiry Summary — Dellics Travels`,
      html: `<p>Hello ${lead.contact_name || lead.user?.name || 'Valued Client'},</p><p>Thank you for contacting Dellics Travels. Please find attached your Customer Enquiry summary (Pages 1-2).</p><p>Our travel consultant will follow up with you shortly.</p>`,
      attachments: [{ filename, content: buffer.toString('base64') }],
    });
    await this.logAudit(adminUser, 'ENQUIRY_CUSTOMER_COPY_EMAILED', { leadId: id, email, sent: res.sent });
    return { status: 'success', sent: res.sent };
  }

  async assignEnquiryStaff(id: string, body: { assignedAgent?: string }, adminUser: any) {
    const existing = await this.prisma.leadPipeline.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!existing) throw new NotFoundException('Enquiry not found.');

    const assignedAgent = body.assignedAgent?.trim() || null;
    const actor = adminUser?.name || adminUser?.email || 'Staff';
    const updated = await this.prisma.leadPipeline.update({
      where: { id },
      data: { assigned_agent: assignedAgent },
      include: { user: true },
    });

    await this.prisma.leadStageHistory.create({
      data: {
        lead_id: id,
        from_stage: normalizeStage(existing.stage),
        to_stage: normalizeStage(existing.stage),
        moved_by: actor,
        note: assignedAgent ? `Assigned to ${assignedAgent}` : 'Unassigned',
      },
    });

    await this.syncAssignmentToConsult(updated, assignedAgent);
    if (assignedAgent) {
      await this.notifyAssignedStaff(assignedAgent, updated, actor);
    }
    await this.logAudit(adminUser, 'ENQUIRY_ASSIGNED', { leadId: id, assignedAgent });
    return { status: 'success', data: updated };
  }

  async updateEnquiryFollowup(
    id: string,
    body: { nextFollowup?: string | null; followupNote?: string | null },
    adminUser: any,
  ) {
    const existing = await this.prisma.leadPipeline.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Enquiry not found.');

    const nextFollowup = body.nextFollowup ? new Date(body.nextFollowup) : null;
    if (nextFollowup && Number.isNaN(nextFollowup.getTime())) {
      throw new BadRequestException('Invalid follow-up date/time.');
    }

    const updated = await this.prisma.leadPipeline.update({
      where: { id },
      data: {
        next_followup: nextFollowup,
        ...(body.followupNote !== undefined ? { followup_note: body.followupNote?.trim() || null } : {}),
      },
    });

    await this.logAudit(adminUser, 'ENQUIRY_FOLLOWUP_UPDATED', {
      leadId: id,
      nextFollowup: nextFollowup?.toISOString() || null,
      followupNote: updated.followup_note,
    });
    return { status: 'success', data: updated };
  }

  async moveEnquiryStage(
    id: string,
    body: { stage: string; lostReason?: string; note?: string; nextFollowup?: string | null; followupNote?: string | null },
    adminUser: any,
  ) {
    const existing = await this.prisma.leadPipeline.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Enquiry not found.');
    const targetStage = normalizeStage(body.stage);
    if (targetStage === 'LOST' && !body.lostReason?.trim()) {
      throw new BadRequestException('A reason is required when marking an enquiry as Lost.');
    }

    const actor = adminUser?.name || adminUser?.email || 'Staff';
    const nextFollowup = body.nextFollowup ? new Date(body.nextFollowup) : undefined;
    const updated = await this.prisma.leadPipeline.update({
      where: { id },
      data: {
        stage: targetStage as any,
        ...(body.lostReason !== undefined ? { lost_reason: body.lostReason?.trim() || null } : {}),
        ...(nextFollowup !== undefined && !Number.isNaN(nextFollowup.getTime()) ? { next_followup: nextFollowup } : {}),
        ...(body.followupNote !== undefined ? { followup_note: body.followupNote?.trim() || null } : {}),
      },
    });

    await this.prisma.leadStageHistory.create({
      data: {
        lead_id: id,
        from_stage: normalizeStage(existing.stage),
        to_stage: targetStage,
        moved_by: actor,
        note: body.lostReason?.trim() || body.note?.trim() || null,
      },
    });

    await this.logAudit(adminUser, 'ENQUIRY_STAGE_MOVED', {
      leadId: id,
      from: existing.stage,
      to: targetStage,
    });
    return { status: 'success', data: updated };
  }

  private computeQuotationTotals(items: any[], taxTotalRaw: any, discountRaw: any, depositRaw: any) {
    const computedItems = items.map((it: any, idx: number) => {
      const qty = Math.max(1, Math.round(Number(it.quantity) || 1));
      const unitCents = Math.max(0, Math.round((Number(it.unitPrice) || 0) * 100));
      const lineCents = qty * unitCents;
      return {
        item_type: it.itemType || 'FLIGHT',
        description: String(it.description || 'Travel Service').trim(),
        quantity: qty,
        unit_price: new Prisma.Decimal((unitCents / 100).toFixed(2)),
        line_total: new Prisma.Decimal((lineCents / 100).toFixed(2)),
        sort_order: idx,
        lineCents,
      };
    });
    const subtotalCents = computedItems.reduce((s, it) => s + it.lineCents, 0);
    const taxCents = Math.max(0, Math.round((Number(taxTotalRaw) || 0) * 100));
    const discountCents = Math.max(0, Math.round((Number(discountRaw) || 0) * 100));
    const totalCents = Math.max(0, subtotalCents + taxCents - discountCents);
    const depositCents = Math.min(totalCents, Math.max(0, Math.round((Number(depositRaw) || 0) * 100)));
    const balanceCents = Math.max(0, totalCents - depositCents);
    return {
      dbItems: computedItems.map(({ lineCents, ...rest }) => rest),
      subtotal: Number((subtotalCents / 100).toFixed(2)),
      taxTotal: Number((taxCents / 100).toFixed(2)),
      discountAmount: Number((discountCents / 100).toFixed(2)),
      total: Number((totalCents / 100).toFixed(2)),
      depositRequired: Number((depositCents / 100).toFixed(2)),
      balancePayable: Number((balanceCents / 100).toFixed(2)),
    };
  }

  async createQuotation(leadId: string, body: any, adminUser: any) {
    const lead = await this.prisma.leadPipeline.findUnique({
      where: { id: leadId },
      include: { user: true },
    });
    if (!lead) throw new NotFoundException('Enquiry not found.');
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      throw new BadRequestException('Add at least one quotation item.');
    }

    const calc = this.computeQuotationTotals(items, body.taxTotal, body.discountAmount, body.depositRequired);
    const year = new Date().getUTCFullYear();
    const count = await this.prisma.quotation.count();
    const quoteNumber = `DT-QT-${year}-${String(count + 1).padStart(4, '0')}-${Math.floor(10 + Math.random() * 89)}`;
    const actor = adminUser?.name || adminUser?.email || 'Staff';

    const w: any = lead.wizard_data && typeof lead.wizard_data === 'object' ? lead.wizard_data : {};
    const step1 = w.step1 || {};
    const step2 = w.step2 || {};
    const autoTravelReq = {
      services: Array.isArray(step1.services) ? step1.services : [lead.interest || 'Flight'],
      departure: step1.departure || '',
      destination: step1.destination || lead.destination || '',
      departureDate: step1.departureDate || lead.travel_dates || '',
      returnDate: step1.returnDate || '',
      adults: step1.adults ?? lead.people_count ?? 1,
      children: step1.children ?? 0,
      infants: step1.infants ?? 0,
      duration: step2.tourActivities || '',
      purpose: step1.purpose || '',
      budget: step1.budget || '',
      flightPref: [step2.cabinClass, step2.preferredAirline].filter(Boolean).join(' / '),
      hotelPref: [step2.hotelCategory, step2.roomType].filter(Boolean).join(' / '),
    };

    const quotation = await this.prisma.quotation.create({
      data: {
        quote_number: quoteNumber,
        lead_id: leadId,
        customer_id: lead.user_id,
        customer_name: body.customerName?.trim() || lead.contact_name || lead.user?.name || 'Customer',
        customer_email: body.customerEmail?.trim() || lead.contact_email || lead.user?.email || null,
        customer_phone: body.customerPhone?.trim() || lead.contact_phone || lead.user?.phone || null,
        consultant_name: body.consultantName?.trim() || lead.assigned_agent || actor,
        currency: body.currency || lead.currency || 'GHS',
        subtotal: new Prisma.Decimal(calc.subtotal.toFixed(2)),
        tax_total: new Prisma.Decimal(calc.taxTotal.toFixed(2)),
        discount_amount: new Prisma.Decimal(calc.discountAmount.toFixed(2)),
        total: new Prisma.Decimal(calc.total.toFixed(2)),
        deposit_required: new Prisma.Decimal(calc.depositRequired.toFixed(2)),
        balance_payable: new Prisma.Decimal(calc.balancePayable.toFixed(2)),
        valid_until: body.validUntil ? new Date(`${body.validUntil.slice(0, 10)}T00:00:00.000Z`) : null,
        status: 'DRAFT',
        notes: body.notes?.trim() || null,
        payment_instructions: body.paymentInstructions?.trim() || getCompanyPaymentLines().join(' | '),
        due_dates: body.dueDates?.trim() || null,
        specific_conditions: body.specificConditions?.trim() || null,
        travel_requirements: body.travelRequirements || autoTravelReq,
        proposed_itinerary: body.proposedItinerary || {},
        created_by: actor,
        items: { create: calc.dbItems },
      },
      include: { items: true },
    });

    const currentDisplay = normalizeStage(lead.stage);
    const shouldAdvance = currentDisplay === 'NEW' || currentDisplay === 'CONTACTED';
    await this.prisma.leadPipeline.update({
      where: { id: leadId },
      data: {
        estimated_value: new Prisma.Decimal(calc.total.toFixed(2)),
        ...(shouldAdvance ? { stage: 'QUOTATION_SENT' as any } : {}),
      },
    });
    if (shouldAdvance) {
      await this.prisma.leadStageHistory.create({
        data: {
          lead_id: leadId,
          from_stage: currentDisplay,
          to_stage: 'QUOTATION_SENT',
          moved_by: actor,
          note: `Quotation ${quoteNumber} created`,
        },
      });
    }

    await this.logAudit(adminUser, 'QUOTATION_CREATED', { quotationId: quotation.id, quoteNumber, leadId });
    return { status: 'success', data: quotation };
  }

  async updateQuotation(quoteId: string, body: any, adminUser: any) {
    const existing = await this.prisma.quotation.findUnique({
      where: { id: quoteId },
      include: { lead: true },
    });
    if (!existing) throw new NotFoundException('Quotation not found.');
    if (existing.status === 'ACCEPTED' || existing.lead?.won_booking_id) {
      throw new BadRequestException('Accepted or converted quotations cannot be edited.');
    }
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      throw new BadRequestException('Add at least one quotation item.');
    }
    const calc = this.computeQuotationTotals(items, body.taxTotal, body.discountAmount, body.depositRequired);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.quotationItem.deleteMany({ where: { quotation_id: quoteId } });
      return tx.quotation.update({
        where: { id: quoteId },
        data: {
          ...(body.currency ? { currency: body.currency } : {}),
          ...(body.consultantName !== undefined ? { consultant_name: body.consultantName?.trim() || null } : {}),
          ...(body.validUntil !== undefined
            ? { valid_until: body.validUntil ? new Date(`${body.validUntil.slice(0, 10)}T00:00:00.000Z`) : null }
            : {}),
          ...(body.notes !== undefined ? { notes: body.notes?.trim() || null } : {}),
          ...(body.paymentInstructions !== undefined
            ? { payment_instructions: body.paymentInstructions?.trim() || getCompanyPaymentLines().join(' | ') }
            : {}),
          ...(body.dueDates !== undefined ? { due_dates: body.dueDates?.trim() || null } : {}),
          ...(body.specificConditions !== undefined ? { specific_conditions: body.specificConditions?.trim() || null } : {}),
          ...(body.travelRequirements !== undefined ? { travel_requirements: body.travelRequirements } : {}),
          ...(body.proposedItinerary !== undefined ? { proposed_itinerary: body.proposedItinerary } : {}),
          subtotal: new Prisma.Decimal(calc.subtotal.toFixed(2)),
          tax_total: new Prisma.Decimal(calc.taxTotal.toFixed(2)),
          discount_amount: new Prisma.Decimal(calc.discountAmount.toFixed(2)),
          total: new Prisma.Decimal(calc.total.toFixed(2)),
          deposit_required: new Prisma.Decimal(calc.depositRequired.toFixed(2)),
          balance_payable: new Prisma.Decimal(calc.balancePayable.toFixed(2)),
          items: { create: calc.dbItems },
        },
        include: { items: { orderBy: { sort_order: 'asc' } } },
      });
    });

    await this.prisma.leadPipeline.update({
      where: { id: existing.lead_id },
      data: { estimated_value: new Prisma.Decimal(calc.total.toFixed(2)) },
    });
    await this.logAudit(adminUser, 'QUOTATION_UPDATED', { quoteId, quoteNumber: existing.quote_number });
    return { status: 'success', data: updated };
  }

  async buildQuotationPdf(quoteId: string): Promise<{ filename: string; buffer: Buffer; quote: any }> {
    const quote = await this.prisma.quotation.findUnique({
      where: { id: quoteId },
      include: { items: { orderBy: { sort_order: 'asc' } }, lead: true },
    });
    if (!quote) throw new NotFoundException('Quotation not found.');

    const pdf = new SimpleA4Pdf();
    const logoBuf = this.getLogoBuffer();
    const req: any = quote.travel_requirements && typeof quote.travel_requirements === 'object' ? quote.travel_requirements : {};
    const itin: any = quote.proposed_itinerary && typeof quote.proposed_itinerary === 'object' ? quote.proposed_itinerary : {};
    const services: string[] = Array.isArray(req.services) ? req.services : [];

    const drawBox = (x: number, y: number, wBox: number, label: string, val: string, h = 19) => {
      pdf.text(label, x, y, { size: 7.5, color: DOC_MUTED });
      pdf.box(x, y + 9, wBox, h, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
      if (val) {
        pdf.wrapText(String(val), x + 5, y + 14, Math.max(18, Math.floor(wBox / 5.2)), 9.5, {
          size: 8.2,
          color: '#0F172A',
        });
      }
    };

    // PAGE 1: 01 / 02
    drawDellicsDocHeader(pdf, logoBuf, {
      subtitleLeft: 'CUSTOMER QUOTATION WIZARD / CLIENT & TRAVEL DETAILS',
      rightTopLabel: '01 / 02',
    });

    let y = 102;
    drawBox(36, y, 130, 'Quotation reference', quote.quote_number);
    drawBox(174, y, 115, 'Date issued', new Date(quote.created_at).toLocaleDateString('en-GB'));
    drawBox(297, y, 125, 'Valid until', quote.valid_until ? new Date(quote.valid_until).toLocaleDateString('en-GB') : '-');
    drawBox(430, y, 129, 'Travel consultant', quote.consultant_name || quote.created_by || '-');
    y += 38;

    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('01  CUSTOMER INFORMATION', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;
    drawBox(36, y, 256, 'Customer / organisation name', quote.customer_name);
    drawBox(302, y, 257, 'Contact person', quote.customer_name);
    y += 33;
    drawBox(36, y, 256, 'Phone / WhatsApp', quote.customer_phone || '-');
    drawBox(302, y, 257, 'Email address', quote.customer_email || '-');
    y += 38;

    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('02  TRAVEL REQUIREMENTS', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;
    const qServices = ['Flights', 'Accommodation', 'Tours / holidays', 'Visa assistance', 'Transfers / car hire', 'Travel insurance', 'eSIM', 'Other services'];
    qServices.forEach((srv, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const sx = 36 + col * 132;
      const sy = y + row * 16;
      const checked = services.some((s) => s.toLowerCase().includes(srv.split(' ')[0].toLowerCase()));
      pdf.box(sx, sy, 9, 9, { fillHex: checked ? DOC_NAVY : '#FFFFFF', strokeHex: DOC_NAVY, lineWidth: 0.6 });
      if (checked) pdf.text('X', sx + 2, sy + 1, { bold: true, size: 6.8, color: '#FFFFFF' });
      pdf.text(srv, sx + 13, sy + 1, { size: 7.8, color: DOC_SLATE });
    });
    y += 38;

    drawBox(36, y, 256, 'Departure city / country', req.departure || '');
    drawBox(302, y, 257, 'Destination(s)', req.destination || quote.lead?.destination || '');
    y += 33;
    drawBox(36, y, 256, 'Departure / check-in date', req.departureDate || quote.lead?.travel_dates || '');
    drawBox(302, y, 257, 'Return / check-out date', req.returnDate || '');
    y += 33;
    drawBox(36, y, 125, 'Adults', String(req.adults ?? quote.lead?.people_count ?? 1));
    drawBox(169, y, 125, 'Children (ages)', String(req.children ?? 0));
    drawBox(302, y, 125, 'Infants', String(req.infants ?? 0));
    drawBox(435, y, 124, 'Duration / nights', req.duration || '');
    y += 33;
    drawBox(36, y, 256, 'Travel purpose / package type', req.purpose || '');
    drawBox(302, y, 257, 'Estimated budget / currency', req.budget || `${quote.currency} ${Number(quote.total).toFixed(2)}`);
    y += 33;
    drawBox(36, y, 256, 'Flight class / airline preference', req.flightPref || '');
    drawBox(302, y, 257, 'Hotel category / room type', req.hotelPref || '');
    y += 38;

    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('03  PROPOSED ITINERARY & SERVICE SCOPE', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;
    drawBox(36, y, 523, 'Flight routing, accommodation, activities or itinerary summary', itin.summary || quote.notes || '', 44);
    y += 58;
    drawBox(36, y, 256, 'Included services / benefits', itin.included || '', 44);
    drawBox(302, y, 257, 'Excluded services / additional requests', itin.excluded || '', 44);
    drawDellicsDocFooter(pdf, 'CUSTOMER QUOTATION / 1');

    // PAGE 2: 02 / 02
    pdf.addPage();
    drawDellicsDocHeader(pdf, logoBuf, {
      subtitleLeft: 'CUSTOMER QUOTATION WIZARD / PRICING & ACCEPTANCE',
      rightTopLabel: '02 / 02',
    });

    y = 102;
    drawBox(36, y, 256, 'Quotation reference (same as page 1)', quote.quote_number);
    drawBox(302, y, 257, 'Quotation currency', quote.currency);
    y += 38;

    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('04  ITEMISED QUOTATION', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;

    pdf.rect(36, y, 523, 20, DOC_NAVY);
    pdf.text('#', 44, y + 6, { bold: true, size: 8, color: '#FFFFFF' });
    pdf.text('Service / description', 68, y + 6, { bold: true, size: 8, color: '#FFFFFF' });
    pdf.text('Qty', 345, y + 6, { bold: true, size: 8, color: '#FFFFFF', alignRightWidth: 35 });
    pdf.text('Unit price', 390, y + 6, { bold: true, size: 8, color: '#FFFFFF', alignRightWidth: 75 });
    pdf.text('Amount', 475, y + 6, { bold: true, size: 8, color: '#FFFFFF', alignRightWidth: 76 });
    y += 23;

    (quote.items || []).slice(0, 8).forEach((it: any, idx: number) => {
      pdf.text(String(idx + 1), 44, y + 2, { size: 8, color: DOC_MUTED });
      pdf.text(`[${it.item_type}] ${it.description}`.slice(0, 56), 68, y + 2, { size: 8.2, color: DOC_SLATE });
      pdf.text(String(it.quantity), 345, y + 2, { size: 8.2, alignRightWidth: 35 });
      pdf.text(`${quote.currency} ${Number(it.unit_price).toFixed(2)}`, 390, y + 2, { size: 8.2, alignRightWidth: 75 });
      pdf.text(`${quote.currency} ${Number(it.line_total).toFixed(2)}`, 475, y + 2, { bold: true, size: 8.2, alignRightWidth: 76 });
      y += 17;
      pdf.line(36, y, 559, y, '#E2E8F0', 0.5);
      y += 3;
    });

    y += 10;
    const payLeftY = y;
    const paymentStr = quote.payment_instructions || getCompanyPaymentLines().join(' | ');
    drawBox(36, y, 256, 'Payment method / instructions (Verified Company Details)', paymentStr, 46);
    y += 60;
    drawBox(36, y, 256, 'Deposit due / balance due date(s)', quote.due_dates || (quote.valid_until ? `Valid until ${new Date(quote.valid_until).toLocaleDateString('en-GB')}` : '-'));

    let sy = payLeftY;
    const drawQSum = (label: string, val: string, bold = false) => {
      pdf.text(label, 308, sy + 5, { bold, size: 8.5, color: bold ? DOC_NAVY : DOC_SLATE });
      pdf.box(432, sy, 127, 18, { fillHex: bold ? '#FFF7ED' : '#F8FAFC', strokeHex: bold ? DOC_ORANGE : '#CBD5E1', lineWidth: bold ? 0.9 : 0.5 });
      pdf.text(val, 436, sy + 5, { bold, size: 8.5, color: '#0F172A', alignRightWidth: 118 });
      sy += 21;
    };
    drawQSum('Subtotal', `${quote.currency} ${Number(quote.subtotal).toFixed(2)}`);
    drawQSum('Taxes / additional fees', `${quote.currency} ${Number((quote as any).tax_total || 0).toFixed(2)}`);
    drawQSum('Discount (deduct)', `${quote.currency} ${Number((quote as any).discount_amount || 0).toFixed(2)}`);
    drawQSum('TOTAL PAYABLE', `${quote.currency} ${Number(quote.total).toFixed(2)}`, true);
    drawQSum('Deposit required', `${quote.currency} ${Number((quote as any).deposit_required || 0).toFixed(2)}`);
    drawQSum('Balance payable', `${quote.currency} ${Number((quote as any).balance_payable ?? quote.total).toFixed(2)}`);

    y = Math.max(y + 38, sy + 10);
    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('05  QUOTATION CONDITIONS & ACCEPTANCE', 46, y + 1.5, { bold: true, size: 9.5, color: DOC_NAVY });
    y += 18;
    const bullets = [
      '• Prices and availability are subject to reconfirmation before booking or ticketing.',
      '• This quotation is not a confirmed reservation, ticket or invoice.',
      '• Changes, cancellations and refunds are subject to the applicable supplier and agreed terms.',
      '• Visa assistance does not guarantee visa approval; decisions rest with the relevant authority.',
    ];
    for (const b of bullets) {
      pdf.text(b, 36, y, { size: 7.8, color: DOC_SLATE });
      y += 11;
    }
    y += 4;
    drawBox(36, y, 523, 'Specific fare rules, cancellation terms or other agreed conditions', (quote as any).specific_conditions || quote.notes || '', 26);
    y += 40;
    pdf.text('Acceptance: I accept the quotation and applicable terms, subject to final availability.', 36, y, { size: 8, bold: true, color: DOC_NAVY });
    y += 12;
    drawBox(36, y, 256, 'Customer name / authorised representative', '');
    drawBox(302, y, 257, 'Date of acceptance', '');
    y += 33;
    drawBox(36, y, 256, 'Customer signature / typed acknowledgement', '');
    drawBox(302, y, 257, 'Prepared / authorised by (Dellics Travels)', quote.consultant_name || quote.created_by || '');
    drawDellicsDocFooter(pdf, 'CUSTOMER QUOTATION / 2');

    return { filename: `${quote.quote_number}.pdf`, buffer: pdf.toBuffer(), quote };
  }

  async emailQuotation(quoteId: string, adminUser: any) {
    const { filename, buffer, quote } = await this.buildQuotationPdf(quoteId);
    if (!quote.customer_email) {
      throw new BadRequestException('Customer email is required to send this quotation.');
    }

    const res = await sendResendEmail({
      to: quote.customer_email,
      subject: `Quotation ${quote.quote_number} — Dellics Travels`,
      html: `<p>Hello ${quote.customer_name},</p><p>Please find attached your quotation <strong>${quote.quote_number}</strong> for <strong>${quote.currency} ${Number(quote.total).toFixed(2)}</strong>.</p>`,
      attachments: [{ filename, content: buffer.toString('base64') }],
    });

    if (res.sent) {
      await this.prisma.quotation.update({
        where: { id: quoteId },
        data: { status: 'SENT', sent_at: new Date() },
      });
    }

    await this.logAudit(adminUser, 'QUOTATION_EMAILED', { quoteId, quoteNumber: quote.quote_number, sent: res.sent });
    return { status: 'success', sent: res.sent };
  }

  async convertEnquiryToBooking(
    leadId: string,
    body: {
      serviceType?: string;
      business?: string;
      sellingAmount?: number;
      costAmount?: number;
      supplierName?: string;
      commissionAmount?: number;
      currency?: string;
      markPaid?: boolean;
      paymentMethod?: string;
    },
    adminUser: any,
  ) {
    const lead = await this.prisma.leadPipeline.findUnique({
      where: { id: leadId },
      include: { user: true, quotations: { include: { items: true }, orderBy: { created_at: 'desc' } } },
    });
    if (!lead) throw new NotFoundException('Enquiry not found.');
    if (lead.won_booking_id) {
      throw new BadRequestException('This enquiry has already been converted to a booking.');
    }

    const email = (lead.contact_email || lead.user?.email || '').trim().toLowerCase();
    const phone = (lead.contact_phone || lead.user?.phone || '').trim();
    const name = lead.contact_name || lead.user?.name || 'Customer';

    let userId = lead.user_id;
    if (!userId && (email || phone)) {
      const existing = await this.prisma.user.findFirst({
        where: { OR: [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] },
        select: { id: true },
      });
      if (existing) userId = existing.id;
    }
    if (!userId) {
      if (!email) {
        throw new BadRequestException('Customer email is required to convert to a booking.');
      }
      const createdUser = await this.prisma.user.create({
        data: {
          email,
          name,
          phone: phone || null,
          role: 'USER',
          crm_source: 'MANUAL',
          crm_status: 'ACTIVE',
        },
      });
      userId = createdUser.id;
    }

    const latestQuote = lead.quotations?.[0];
    const selling = Number(
      body.sellingAmount !== undefined
        ? body.sellingAmount
        : latestQuote
        ? Number(latestQuote.total.toString())
        : Number(lead.estimated_value?.toString() || 0),
    );
    const currency = body.currency || latestQuote?.currency || lead.currency || 'GHS';
    const actor = adminUser?.name || adminUser?.email || 'Staff';
    const serviceType = (body.serviceType || 'FLIGHT').toUpperCase();
    const business = (body.business || lead.business || 'TRAVELS').toUpperCase();

    const trip = await this.prisma.trip.create({
      data: {
        user_id: userId,
        title: `${lead.destination || lead.interest || serviceType} — ${name}`,
        start_date: new Date(),
        end_date: new Date(),
      },
    });

    const booking = await this.prisma.booking.create({
      data: {
        trip_id: trip.id,
        type: (['FLIGHT', 'HOTEL', 'TOUR', 'CAR', 'VISA', 'ESIM'].includes(serviceType) ? serviceType : 'FLIGHT') as any,
        status: body.markPaid ? 'CONFIRMED' : 'HELD',
        supplier_ref: `ENQ-${leadId.slice(0, 8).toUpperCase()}`,
        source: 'MANUAL',
        created_by_name: actor,
        business,
        assigned_staff: lead.assigned_agent || actor,
        selling_amount: new Prisma.Decimal(selling.toFixed(2)),
        currency,
        cost_amount: body.costAmount !== undefined ? new Prisma.Decimal(Number(body.costAmount).toFixed(2)) : null,
        supplier_name: body.supplierName?.trim() || null,
        commission_amount: new Prisma.Decimal(Number(body.commissionAmount || 0).toFixed(2)),
      },
    });

    if (body.markPaid && selling > 0) {
      await this.prisma.payment.create({
        data: {
          booking_id: booking.id,
          paystack_reference: `MANUAL-${Date.now()}-${booking.id.slice(0, 6)}`,
          amount: new Prisma.Decimal(selling.toFixed(2)),
          currency,
          status: 'SUCCEEDED',
        },
      });
    }

    const nextStage = body.markPaid ? 'CLOSED_DEALS' : 'CONFIRMED';
    await this.prisma.leadPipeline.update({
      where: { id: leadId },
      data: {
        user_id: userId,
        won_booking_id: booking.id,
        stage: nextStage as any,
      },
    });
    await this.prisma.leadStageHistory.create({
      data: {
        lead_id: leadId,
        from_stage: normalizeStage(lead.stage),
        to_stage: nextStage,
        moved_by: actor,
        note: `Converted to Booking ${booking.supplier_ref}`,
      },
    });

    await this.logAudit(adminUser, 'ENQUIRY_CONVERTED_TO_BOOKING', {
      leadId,
      bookingId: booking.id,
      selling,
      markPaid: Boolean(body.markPaid),
    });

    return { status: 'success', data: { booking, leadStage: nextStage } };
  }

  async deleteQuotation(quoteId: string, adminUser: any) {
    const quote = await this.prisma.quotation.findUnique({
      where: { id: quoteId },
      include: { lead: true },
    });
    if (!quote) throw new NotFoundException('Quotation not found.');
    if (quote.status === 'ACCEPTED' || quote.lead?.won_booking_id) {
      throw new BadRequestException('Accepted or converted quotations cannot be deleted.');
    }
    await this.prisma.quotation.delete({ where: { id: quoteId } });
    await this.logAudit(adminUser, 'QUOTATION_DELETED', {
      quoteId,
      quoteNumber: quote.quote_number,
      leadId: quote.lead_id,
    });
    return { status: 'success' };
  }

  async deleteEnquiry(id: string, adminUser: any) {
    const existing = await this.prisma.leadPipeline.findUnique({
      where: { id },
      include: { quotations: true },
    });
    if (!existing) throw new NotFoundException('Enquiry not found.');
    if (existing.won_booking_id) {
      throw new BadRequestException(
        'Enquiries converted to a booking cannot be deleted. Mark as Lost or Archive instead.',
      );
    }
    if ((existing.quotations || []).some((q) => q.status === 'ACCEPTED')) {
      throw new BadRequestException('Enquiries with an accepted quotation cannot be deleted.');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.quotation.deleteMany({ where: { lead_id: id } });
      await tx.leadStageHistory.deleteMany({ where: { lead_id: id } });
      await tx.leadPipeline.delete({ where: { id } });
    });
    await this.logAudit(adminUser, 'ENQUIRY_DELETED', { leadId: id, contactName: existing.contact_name });
    return { status: 'success' };
  }
}
