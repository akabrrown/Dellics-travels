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

    const computedItems = items.map((it: any, idx: number) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const unit = Math.max(0, Number(it.unitPrice) || 0);
      const lineTotal = Math.round(qty * unit * 100) / 100;
      return {
        item_type: it.itemType || 'FLIGHT',
        description: String(it.description || 'Travel Service').trim(),
        quantity: qty,
        unit_price: new Prisma.Decimal(unit.toFixed(2)),
        line_total: new Prisma.Decimal(lineTotal.toFixed(2)),
        sort_order: idx,
      };
    });

    const total = computedItems.reduce((s, it) => s + Number(it.line_total.toString()), 0);
    const year = new Date().getUTCFullYear();
    const count = await this.prisma.quotation.count();
    const quoteNumber = `DT-QT-${year}-${String(count + 1).padStart(4, '0')}-${Math.floor(10 + Math.random() * 89)}`;
    const actor = adminUser?.name || adminUser?.email || 'Staff';

    const quotation = await this.prisma.quotation.create({
      data: {
        quote_number: quoteNumber,
        lead_id: leadId,
        customer_id: lead.user_id,
        customer_name: lead.contact_name || lead.user?.name || 'Customer',
        customer_email: lead.contact_email || lead.user?.email || null,
        customer_phone: lead.contact_phone || lead.user?.phone || null,
        currency: body.currency || lead.currency || 'GHS',
        subtotal: new Prisma.Decimal(total.toFixed(2)),
        total: new Prisma.Decimal(total.toFixed(2)),
        valid_until: body.validUntil ? new Date(`${body.validUntil.slice(0, 10)}T00:00:00.000Z`) : null,
        status: 'DRAFT',
        notes: body.notes?.trim() || null,
        created_by: actor,
        items: { create: computedItems },
      },
      include: { items: true },
    });

    // Update estimated_value and advance stage if NEW/CONTACTED
    const currentDisplay = normalizeStage(lead.stage);
    const shouldAdvance = currentDisplay === 'NEW' || currentDisplay === 'CONTACTED';
    await this.prisma.leadPipeline.update({
      where: { id: leadId },
      data: {
        estimated_value: new Prisma.Decimal(total.toFixed(2)),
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

  async buildQuotationPdf(quoteId: string): Promise<{ filename: string; buffer: Buffer; quote: any }> {
    const quote = await this.prisma.quotation.findUnique({
      where: { id: quoteId },
      include: { items: { orderBy: { sort_order: 'asc' } } },
    });
    if (!quote) throw new NotFoundException('Quotation not found.');

    const pdf = new SimpleA4Pdf();
    const navy = '#0A0060';
    const orange = '#F4740D';
    const slate = '#334155';
    const muted = '#64748B';

    pdf.rect(0, 0, 595.28, 92, navy);
    const logoBuf = this.getLogoBuffer();
    if (logoBuf) {
      pdf.box(45, 18, 54, 54, { fillHex: '#FFFFFF', strokeHex: '#E2E8F0', lineWidth: 0.5 });
      pdf.jpegImage(logoBuf, 48, 21, 48, 48);
    }
    const textX = logoBuf ? 112 : 45;
    pdf.text('DELLICS TRAVELS', textX, 32, { size: 15, bold: true, color: '#FFFFFF' });
    pdf.text(DELLICS_SHARED.hq.address, textX, 48, { size: 8, color: '#CBD5E1' });
    pdf.text(`Postal: ${DELLICS_SHARED.hq.postalAddress} | ${DELLICS_SHARED.phones.primary}`, textX, 60, { size: 8, color: '#CBD5E1' });
    pdf.text('QUOTATION', 45, 34, { size: 18, bold: true, color: orange, alignRightWidth: 505 });
    pdf.text(quote.quote_number, 45, 54, { size: 10, bold: true, color: '#FFFFFF', alignRightWidth: 505 });

    pdf.text('Prepared For', 45, 118, { size: 10, bold: true, color: navy });
    pdf.text(quote.customer_name, 45, 134, { size: 10, bold: true, color: slate });
    if (quote.customer_email) pdf.text(quote.customer_email, 45, 148, { size: 9, color: muted });
    if (quote.customer_phone) pdf.text(quote.customer_phone, 45, 161, { size: 9, color: muted });
    pdf.text(
      `Date: ${new Date(quote.created_at).toISOString().slice(0, 10)}${quote.valid_until ? ` | Valid Until: ${new Date(quote.valid_until).toISOString().slice(0, 10)}` : ''}`,
      45,
      134,
      { size: 9, color: muted, alignRightWidth: 505 },
    );

    pdf.line(45, 178, 550, 178, '#E2E8F0', 1);
    let y = 198;
    pdf.text('Item / Description', 48, y, { size: 9, bold: true, color: navy });
    pdf.text('Total', 48, y, { size: 9, bold: true, color: navy, alignRightWidth: 498 });
    y += 16;

    for (const it of quote.items) {
      pdf.text(`[${it.item_type}] ${it.description} (x${it.quantity} @ ${quote.currency} ${Number(it.unit_price).toFixed(2)})`, 48, y, { size: 9, color: slate });
      pdf.text(`${quote.currency} ${Number(it.line_total).toFixed(2)}`, 48, y, { size: 9, bold: true, color: slate, alignRightWidth: 498 });
      y += 18;
    }

    pdf.box(45, y + 10, 505, 34, { fillHex: '#F8FAFC', strokeHex: navy, lineWidth: 1 });
    pdf.text('QUOTED TOTAL', 60, y + 31, { size: 11, bold: true, color: navy });
    pdf.text(`${quote.currency} ${Number(quote.total).toFixed(2)}`, 60, y + 31, {
      size: 12,
      bold: true,
      color: navy,
      alignRightWidth: 475,
    });

    if (quote.notes) {
      pdf.text(`Notes: ${quote.notes}`, 45, y + 62, { size: 8.5, color: muted });
    }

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
