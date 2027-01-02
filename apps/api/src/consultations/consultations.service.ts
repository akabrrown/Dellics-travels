import { BadRequestException, Injectable, Logger, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { CreateConsultationDto } from './dto/create-consultation.dto';
import { UpdateConsultationDto } from './dto/update-consultation.dto';
import { CreateConsultantDto } from './dto/create-consultant.dto';
import { UpdateConsultantDto } from './dto/update-consultant.dto';
import { ConsultationStatus } from '@prisma/client';


import { sendResendEmail } from '../common/utils/resend.util';

@Injectable()
export class ConsultationsService {
  private readonly logger = new Logger(ConsultationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
  ) {}

  private generateReference(): string {
    const randomDigits = Math.floor(100000 + Math.random() * 900000);
    return `DEC-GH-${randomDigits}`;
  }

  async create(dto: CreateConsultationDto) {
    let reference = this.generateReference();

    // Ensure uniqueness
    let exists = await this.prisma.consultationRequest.findUnique({
      where: { reference },
    });
    let attempts = 0;
    while (exists && attempts < 5) {
      reference = this.generateReference();
      exists = await this.prisma.consultationRequest.findUnique({
        where: { reference },
      });
      attempts++;
    }

    const created = await this.prisma.consultationRequest.create({
      data: {
        reference,
        first_name: dto.firstName,
        last_name: dto.lastName,
        email: dto.email,
        phone: dto.phone,
        current_education: dto.currentEducation || null,
        desired_degree: dto.desiredDegree || null,
        desired_program: dto.desiredProgram,
        preferred_destination: dto.preferredDestination,
        target_intake: dto.targetIntake || null,
        test_status: dto.testStatus || null,
        budget_range: dto.budgetRange || null,
        consultation_mode: dto.consultationMode,
        preferred_date: dto.preferredDate || null,
        notes: dto.notes || null,
        status: ConsultationStatus.PENDING,
      },
    });

    this.logger.log(`Created consultation request reference=${reference} email=${dto.email}`);

    // Auto-create LeadPipeline entry in Enquiry Pipeline (Consult) without duplicating customer
    try {
      const emailNorm = dto.email.trim().toLowerCase();
      const phoneNorm = dto.phone?.trim() || null;
      const existingUser = await this.prisma.user.findFirst({
        where: {
          OR: [
            { email: emailNorm },
            ...(phoneNorm ? [{ phone: phoneNorm }] : []),
          ],
        },
        select: { id: true },
      });
      const lead = await this.prisma.leadPipeline.create({
        data: {
          user_id: existingUser?.id || null,
          stage: 'NEW',
          source: 'DIRECT_SIGNUP',
          source_channel: 'WEBSITE_CONSULT',
          business: 'CONSULT',
          contact_name: `${dto.firstName} ${dto.lastName}`.trim(),
          contact_email: emailNorm,
          contact_phone: phoneNorm,
          interest: 'study_abroad',
          destination: dto.preferredDestination,
          notes: `Consultation ${reference}: ${dto.desiredProgram}`,
          currency: 'GHS',
        },
      });
      await this.prisma.leadStageHistory.create({
        data: {
          lead_id: lead.id,
          from_stage: null,
          to_stage: 'NEW',
          moved_by: 'Website',
          note: `Auto-created from Consult form (${reference})`,
        },
      });
    } catch (err) {
      this.logger.warn(`Consult LeadPipeline auto-create failed: ${err}`);
    }

    return {
      success: true,
      reference: created.reference,
      data: created,
    };
  }

  async findAll(status?: string, consultantEmail?: string) {
    const where: any = {};
    if (status && status !== 'all' && status !== 'ALL') {
      const normalized = status.toUpperCase().replace(/\s+/g, '_') as ConsultationStatus;
      if (Object.values(ConsultationStatus).includes(normalized)) {
        where.status = normalized;
      }
    }

    if (consultantEmail) {
      where.OR = [
        { consultant: { email: { equals: consultantEmail, mode: 'insensitive' } } },
        { assigned_consultant: { path: ['email'], equals: consultantEmail } },
      ];
    }

    const records = await this.prisma.consultationRequest.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: { consultant: true },
    });


    return {
      status: 'success',
      data: records,
    };
  }

  async findOne(id: string) {
    const record = await this.prisma.consultationRequest.findUnique({
      where: { id },
    });
    if (!record) {
      throw new NotFoundException(`Consultation request with id ${id} not found`);
    }
    return {
      status: 'success',
      data: record,
    };
  }

  async update(id: string, dto: UpdateConsultationDto) {
    const existing = await this.prisma.consultationRequest.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Consultation request with id ${id} not found`);
    }

    const data: any = {};
    if (dto.status) {
      data.status = dto.status as ConsultationStatus;
    }
    if (dto.assignedConsultant !== undefined) {
      data.assigned_consultant = dto.assignedConsultant;
    }
    if (dto.consultantId !== undefined) {
      data.consultant_id = dto.consultantId || null;
    }
    if (dto.internalNotes !== undefined) {
      data.internal_notes = dto.internalNotes;
    }

    const updated = await this.prisma.consultationRequest.update({
      where: { id },
      data,
      include: { consultant: true },
    });

    if (dto.assignedConsultant !== undefined || dto.consultantId !== undefined) {
      const staffName =
        updated.consultant?.full_name ||
        (updated.assigned_consultant as any)?.name ||
        updated.consultant?.email ||
        (updated.assigned_consultant as any)?.email ||
        null;
      const staffEmail = updated.consultant?.email || (updated.assigned_consultant as any)?.email || null;
      const matchedUser = staffEmail
        ? await this.prisma.user.findFirst({
            where: { email: { equals: staffEmail, mode: 'insensitive' }, admin_status: { not: 'REMOVED' } },
            select: { id: true, name: true, email: true },
          })
        : null;
      const canonicalAgent = matchedUser?.name || staffName || staffEmail || null;
      await this.prisma.leadPipeline.updateMany({
        where: { contact_email: { equals: updated.email, mode: 'insensitive' } },
        data: { assigned_agent: canonicalAgent },
      });
      if (staffEmail) {
        const title = `Consultation assigned: ${updated.first_name} ${updated.last_name}`;
        const message = `You were assigned to consultation ${updated.reference} (${updated.email}).`;
        await this.prisma.adminNotification.create({
          data: {
            recipient_user_id: matchedUser?.id || null,
            recipient_email: staffEmail.toLowerCase(),
            title,
            message,
            link: '/consultant?tab=consultations',
            entity_type: 'CONSULTATION',
            entity_id: updated.id,
          },
        }).catch(() => {});
        await sendResendEmail({
          to: staffEmail,
          subject: `${title} — Dellics Admin`,
          html: `<p>Hello ${canonicalAgent || staffEmail},</p><p>${message}</p>`,
        }).catch(() => {});
      }
    }

    return {
      status: 'success',
      data: updated,
    };
  }

  // --- CONSULTANTS CRUD (Admin Only, No hard delete) ---

  async findAllConsultants(activeOnly = false) {
    const where: any = {};
    if (activeOnly) {
      where.is_active = true;
    }
    const consultants = await this.prisma.consultant.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        _count: {
          select: { consultation_requests: true },
        },
      },
    });

    return {
      status: 'success',
      data: consultants,
    };
  }

  async findOneConsultant(id: string) {
    const consultant = await this.prisma.consultant.findUnique({
      where: { id },
    });
    if (!consultant) {
      throw new NotFoundException(`Consultant with id ${id} not found`);
    }
    return {
      status: 'success',
      data: consultant,
    };
  }

  async createConsultant(dto: CreateConsultantDto) {
    const existing = await this.prisma.consultant.findUnique({
      where: { email: dto.email.trim().toLowerCase() },
    });
    if (existing) {
      throw new ConflictException(`Consultant with email ${dto.email} already exists`);
    }

    const created = await this.prisma.consultant.create({
      data: {
        full_name: dto.fullName.trim(),
        email: dto.email.trim().toLowerCase(),
        phone: dto.phone.trim(),
        specialty: dto.specialty?.trim() || null,
        photo_url: dto.photoUrl?.trim() || null,
        is_active: dto.isActive !== undefined ? dto.isActive : true,
      },
    });

    this.logger.log(`Created consultant id=${created.id} name=${created.full_name}`);
    return {
      status: 'success',
      data: created,
    };
  }

  async updateConsultant(id: string, dto: UpdateConsultantDto) {
    const existing = await this.prisma.consultant.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Consultant with id ${id} not found`);
    }

    const data: any = {};
    if (dto.fullName !== undefined) data.full_name = dto.fullName.trim();
    if (dto.email !== undefined) {
      const emailLower = dto.email.trim().toLowerCase();
      if (emailLower !== existing.email) {
        const dup = await this.prisma.consultant.findUnique({ where: { email: emailLower } });
        if (dup) throw new ConflictException(`Consultant with email ${dto.email} already exists`);
      }
      data.email = emailLower;
    }
    if (dto.phone !== undefined) data.phone = dto.phone.trim();
    if (dto.specialty !== undefined) data.specialty = dto.specialty?.trim() || null;
    if (dto.photoUrl !== undefined) data.photo_url = dto.photoUrl?.trim() || null;
    if (dto.isActive !== undefined) data.is_active = dto.isActive;

    const updated = await this.prisma.consultant.update({
      where: { id },
      data,
    });

    this.logger.log(`Updated consultant id=${id} isActive=${updated.is_active}`);
    return {
      status: 'success',
      data: updated,
    };
  }

  async deleteConsultant(id: string, adminUser?: any) {
    const existing = await this.prisma.consultant.findUnique({
      where: { id },
      include: {
        _count: { select: { consultation_requests: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException(`Consultant with id ${id} not found`);
    }

    const linkedStudyApps = await this.prisma.studyApplication.count({
      where: { assigned_consultant_id: id },
    });

    if (existing._count.consultation_requests > 0 || linkedStudyApps > 0) {
      throw new BadRequestException(
        'This consultant has existing consultations or assigned cases and cannot be deleted. Set them Inactive instead so history is preserved.',
      );
    }

    await this.prisma.consultant.delete({ where: { id } });
    try {
      await this.prisma.adminAuditLog.create({
        data: {
          actor_id: adminUser?.id || 'system',
          actor_email: adminUser?.email || 'admin',
          action: 'CONSULTANT_DELETED',
          target_email: existing.email,
          details: { id, fullName: existing.full_name },
        },
      });
    } catch {
      // Ignore audit error
    }
    return { status: 'success', message: 'Consultant deleted.' };
  }

  async createManual(dto: any, adminUser: any) {
    if (!dto.firstName?.trim() || !dto.email?.trim() || !dto.phone?.trim()) {
      throw new BadRequestException('First name, email, and phone are required.');
    }
    const adminName = adminUser?.name || adminUser?.email || 'Staff';
    let reference = this.generateReference();
    let exists = await this.prisma.consultationRequest.findUnique({ where: { reference } });
    while (exists) {
      reference = this.generateReference();
      exists = await this.prisma.consultationRequest.findUnique({ where: { reference } });
    }

    const created = await this.prisma.consultationRequest.create({
      data: {
        reference,
        first_name: dto.firstName.trim(),
        last_name: dto.lastName?.trim() || '',
        email: dto.email.trim().toLowerCase(),
        phone: dto.phone.trim(),
        preferred_destination: dto.destination?.trim() || 'General',
        desired_program: dto.course?.trim() || 'General Study Advisory',
        desired_degree: dto.studyLevel?.trim() || null,
        consultation_mode: dto.channel?.trim() || 'In-Person',
        preferred_date: dto.preferredDate?.trim() || null,
        notes: dto.notes?.trim() || null,
        internal_notes: `Manual — added by ${adminName}`,
        status: 'PENDING',
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CONSULTATION_CREATED_MANUAL',
      targetEmail: created.email,
      details: { consultationId: created.id, reference: created.reference },
    });

    return { status: 'success', data: created };
  }

  async deleteConsultation(id: string, adminUser: any) {
    const existing = await this.prisma.consultationRequest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`Consultation ${id} not found`);

    await this.prisma.consultationRequest.delete({ where: { id } });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CONSULTATION_DELETED',
      targetEmail: existing.email,
      details: {
        consultationId: id,
        reference: existing.reference,
        name: `${existing.first_name} ${existing.last_name}`.trim(),
      },
    });

    return { status: 'success', message: 'Consultation deleted permanently.' };
  }
}


