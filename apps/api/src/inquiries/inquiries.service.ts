import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { AttachmentsService } from '../attachments/attachments.service';
import { ZohoService } from '../zoho/zoho.service';
import { CreateInquiryDto } from './dto/create-inquiry.dto';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class InquiriesService {
  private readonly logger = new Logger(InquiriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly zohoService: ZohoService,
    private readonly rolesService: RolesService,
    private readonly attachmentsService: AttachmentsService,
  ) {}

  async create(dto: CreateInquiryDto): Promise<{ received: true }> {
    if (!EMAIL_RE.test(dto.email)) {
      throw new BadRequestException('Please provide a valid email address.');
    }
    const payload =
      dto.kind === 'INQUIRY'
        ? {
            destination: dto.destination,
            travelDate: dto.travelDate,
            travelers: dto.travelers,
          }
        : undefined;

    const record = await this.prisma.inquiry.create({
      data: {
        kind: dto.kind,
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        message: dto.message,
        payload,
      },
    });

    // Auto-create LeadPipeline and CustomerInteraction in Dellics Travels CRM
    try {
      const emailNorm = dto.email.trim().toLowerCase();
      const phoneNorm = dto.phone?.trim() || null;
      const user = await this.prisma.user.findFirst({
        where: {
          OR: [
            { email: emailNorm },
            ...(phoneNorm ? [{ phone: phoneNorm }] : []),
          ],
        },
      });

      let source: any = 'TOUR_INQUIRY';
      const msgLower = (dto.message || '').toLowerCase();
      const destLower = (dto.destination || '').toLowerCase();
      if (destLower.includes('flight') || msgLower.includes('flight'))
        source = 'FLIGHT_SEARCH';
      else if (destLower.includes('hotel') || msgLower.includes('hotel'))
        source = 'HOTEL_SEARCH';
      else if (
        destLower.includes('visa') ||
        msgLower.includes('visa') ||
        msgLower.includes('consular')
      )
        source = 'VISA_REQUEST';
      else if (destLower.includes('transfer') || msgLower.includes('transfer'))
        source = 'TRANSFER_REQUEST';
      else if (
        destLower.includes('car') ||
        msgLower.includes('car hire') ||
        msgLower.includes('rental')
      )
        source = 'CAR_HIRE';
      else if (
        destLower.includes('corporate') ||
        msgLower.includes('corporate')
      )
        source = 'CORPORATE_INQUIRY';
      else if (
        destLower.includes('diaspora') ||
        msgLower.includes('heritage') ||
        msgLower.includes('pilgrimage')
      )
        source = 'DIASPORA_PACKAGE';
      else if (destLower.includes('esim') || msgLower.includes('airalo'))
        source = 'ESIM_ORDER';

      const createdLead = await this.prisma.leadPipeline.create({
        data: {
          user_id: user?.id || null,
          inquiry_id: record.id,
          stage: 'NEW',
          source,
          source_channel: 'WEBSITE',
          business: 'TRAVELS',
          contact_name: dto.name,
          contact_email: emailNorm,
          contact_phone: phoneNorm,
          destination: dto.destination || null,
          travel_dates: dto.travelDate || null,
          notes: `Auto-created from inquiry: ${dto.message.slice(0, 300)}`,
          currency: 'GHS',
        },
      });

      await this.prisma.leadStageHistory.create({
        data: {
          lead_id: createdLead.id,
          from_stage: null,
          to_stage: 'NEW',
          moved_by: 'Website',
          note: 'Auto-created from Travels website form',
        },
      });

      await this.prisma.customerInteraction.create({
        data: {
          user_id: user?.id || null,
          inquiry_id: record.id,
          channel: 'WEB_INQUIRY',
          subject: `Web Inquiry: ${dto.destination || dto.kind}`,
          content: `${dto.name} submitted an inquiry: ${dto.message.slice(0, 300)}`,
          metadata: {
            email: dto.email,
            phone: dto.phone,
            destination: dto.destination,
          },
        },
      });
    } catch (crmErr) {
      this.logger.warn(`CRM auto-pipeline creation failed: ${crmErr}`);
    }

    // Notify via email and sync to Zoho CRM in parallel
    await Promise.allSettled([
      this.notify(record.id, dto),
      this.syncToZoho(record.id, dto, payload),
    ]);

    return { received: true }; // opaque ack - never echo stored data back
  }

  private async syncToZoho(
    id: string,
    dto: CreateInquiryDto,
    payload?: Record<string, any>,
  ): Promise<void> {
    try {
      let description = `Type: ${dto.kind}\nSubmission ID: ${id}\nMessage: ${dto.message}`;
      if (payload) {
        if (payload.destination)
          description += `\nDestination: ${payload.destination}`;
        if (payload.travelDate)
          description += `\nTravel Date: ${payload.travelDate}`;
        if (payload.travelers)
          description += `\nTravelers: ${payload.travelers}`;
      }

      await this.zohoService.createLead({
        firstName: dto.name,
        email: dto.email,
        phone: dto.phone,
        leadSource: `Dellics Website (${dto.kind})`,
        description,
      });
    } catch (error) {
      this.logger.warn(
        `Inquiry ${id} persisted but Zoho CRM sync failed: ${(error as Error).message}`,
      );
    }
  }

  private async notify(id: string, dto: CreateInquiryDto): Promise<void> {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const to = this.config.get<string>('INQUIRY_NOTIFY_EMAIL');
    if (!apiKey || !to) return; // degrade gracefully: record is already persisted
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Dellics Travels Website <website@dellicstravels.com>',
          to: [to],
          subject: `New ${dto.kind.toLowerCase()} submission (${id})`,
          text: `${dto.name} <${dto.email}>${dto.phone ? ` Â· ${dto.phone}` : ''}\n\n${dto.message}`,
        }),
      });
      if (!res.ok) throw new Error(`Resend responded ${res.status}`);
    } catch (error) {
      this.logger.warn(
        `Inquiry ${id} persisted but email notify failed: ${(error as Error).message}`,
      );
    }
  }

  async findAll(kind?: string, includeVoid?: string) {
    const where: any = {};
    if (kind) {
      where.kind = kind.toUpperCase();
    }
    if (includeVoid !== 'true') {
      where.inquiry_status = { not: 'VOID' };
    }
    const items = await this.prisma.inquiry.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: 200,
    });
    const mapped = items.map((item) => ({
      ...item,
      sourceLabel:
        item.source === 'MANUAL'
          ? `Manual — added by ${item.created_by_name || 'Staff'}`
          : 'Website',
    }));
    return { status: 'success', count: mapped.length, data: mapped };
  }

  async createManual(dto: any, adminUser: any) {
    if (!dto.name?.trim() || !dto.message?.trim()) {
      throw new BadRequestException('Customer name and inquiry message are required.');
    }
    const adminName = adminUser?.name || adminUser?.email || 'Staff';
    const created = await this.prisma.inquiry.create({
      data: {
        kind: dto.kind === 'CONTACT' ? 'CONTACT' : 'INQUIRY',
        user_id: dto.userId || null,
        name: dto.name.trim(),
        email: dto.email?.trim().toLowerCase() || '',
        phone: dto.phone?.trim() || null,
        channel: dto.channel || 'PHONE',
        subject: dto.subject?.trim() || null,
        message: dto.message.trim(),
        priority: dto.priority || 'NORMAL',
        assigned_staff: dto.assignedStaff?.trim() || null,
        inquiry_status: dto.status || 'OPEN',
        notes: dto.notes?.trim() || null,
        attachments: Array.isArray(dto.attachments) ? dto.attachments : [],
        source: 'MANUAL',
        created_by_name: adminName,
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'INQUIRY_LOGGED_MANUAL',
      details: {
        inquiryId: created.id,
        channel: created.channel,
        name: created.name,
      },
    });

    return {
      status: 'success',
      data: {
        ...created,
        sourceLabel: `Manual — added by ${adminName}`,
      },
    };
  }

  async updateManual(id: string, dto: any, adminUser: any) {
    const existing = await this.prisma.inquiry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Inquiry ${id} not found`);
    if (existing.inquiry_status === 'VOID') {
      throw new BadRequestException('Cannot edit a voided inquiry.');
    }

    const updated = await this.prisma.inquiry.update({
      where: { id },
      data: {
        ...(dto.subject !== undefined ? { subject: dto.subject?.trim() || null } : {}),
        ...(dto.message !== undefined ? { message: dto.message.trim() } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.assignedStaff !== undefined
          ? { assigned_staff: dto.assignedStaff?.trim() || null }
          : {}),
        ...(dto.status !== undefined ? { inquiry_status: dto.status } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        ...(dto.attachments !== undefined ? { attachments: dto.attachments } : {}),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'INQUIRY_UPDATED',
      details: { inquiryId: id, status: updated.inquiry_status },
    });

    return { status: 'success', data: updated };
  }

  async voidInquiry(id: string, reason: string, adminUser: any) {
    if (!reason?.trim()) throw new BadRequestException('Void reason is required.');
    const existing = await this.prisma.inquiry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Inquiry ${id} not found`);

    const updated = await this.prisma.inquiry.update({
      where: { id },
      data: {
        inquiry_status: 'VOID',
        void_reason: reason.trim(),
        voided_at: new Date(),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'INQUIRY_VOIDED',
      details: { inquiryId: id, reason: reason.trim() },
    });

    return { status: 'success', data: updated };
  }

  async getStats() {
    const [total, inquiries, contacts] = await Promise.all([
      this.prisma.inquiry.count(),
      this.prisma.inquiry.count({ where: { kind: 'INQUIRY' } }),
      this.prisma.inquiry.count({ where: { kind: 'CONTACT' } }),
    ]);
    return {
      status: 'success',
      data: { total, inquiries, contacts },
    };
  }

  async findOne(id: string) {
    const item = await this.prisma.inquiry.findUnique({ where: { id } });
    if (!item) {
      const { NotFoundException } = await import('@nestjs/common');
      throw new NotFoundException(`Inquiry ${id} not found`);
    }
    return { status: 'success', data: item };
  }

  async remove(id: string, adminUser?: any) {
    const item = await this.prisma.inquiry.findUnique({ where: { id } });
    if (!item) {
      throw new NotFoundException(`Inquiry ${id} not found`);
    }

    const attIds = Array.isArray(item.attachments)
      ? (item.attachments as any[]).map((a) => a?.id).filter(Boolean)
      : [];

    await this.prisma.customerInteraction.deleteMany({
      where: { inquiry_id: id },
    });
    await this.prisma.leadPipeline.deleteMany({
      where: { inquiry_id: id },
    });
    await this.prisma.inquiry.delete({ where: { id } });
    if (attIds.length > 0) {
      await this.attachmentsService.deleteAttachments(attIds);
    }

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'INQUIRY_DELETED',
      targetEmail: item.email || undefined,
      details: {
        inquiryId: id,
        name: item.name,
        channel: item.channel,
        subject: item.subject,
      },
    });

    return { status: 'success', message: 'Inquiry deleted successfully' };
  }
}