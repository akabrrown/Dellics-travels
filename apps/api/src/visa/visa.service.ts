import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { AttachmentsService } from '../attachments/attachments.service';

export const VISA_STAGES = [
  'ENQUIRY',
  'COLLECTING_DOCUMENTS',
  'APPLICATION_SUBMITTED',
  'APPOINTMENT_BOOKED',
  'AWAITING_DECISION',
  'APPROVED',
  'REFUSED',
  'WITHDRAWN',
] as const;

export function maskPassport(passport?: string | null, showFull = false) {
  if (!passport) return null;
  if (showFull) return passport;
  const trimmed = passport.trim();
  if (trimmed.length <= 4) return '****';
  return `${'*'.repeat(Math.max(4, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

@Injectable()
export class VisaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
    private readonly attachmentsService: AttachmentsService,
  ) {}

  private async canViewFullPassport(adminUser: any): Promise<boolean> {
    if (
      adminUser?.roleId === 'master_admin' ||
      adminUser?.adminRoleId === 'master_admin'
    ) {
      return true;
    }
    const roleId = adminUser?.roleId || adminUser?.adminRoleId;
    return this.rolesService.hasPermission(roleId, 'travelers.view_full_passport');
  }

  private isConsultantOnly(adminUser: any): boolean {
    const rid = adminUser?.roleId || adminUser?.adminRoleId;
    return rid === 'consultant';
  }

  private async getConsultantAssignedEmails(adminUser: any): Promise<Set<string>> {
    const emailSet = new Set<string>();
    const consultant = await this.prisma.consultant.findFirst({
      where: { email: { equals: adminUser?.email || '', mode: 'insensitive' } },
      select: { id: true },
    });
    if (!consultant) return emailSet;
    const reqs = await this.prisma.consultationRequest.findMany({
      where: { consultant_id: consultant.id },
      select: { email: true },
    });
    for (const r of reqs) {
      if (r.email) emailSet.add(r.email.toLowerCase());
    }
    return emailSet;
  }

  async listCases(
    query: {
      stage?: string;
      country?: string;
      visaType?: string;
      staffId?: string;
      source?: string;
      search?: string;
      includeVoid?: string;
    },
    adminUser: any,
  ) {
    const showFullPassport = await this.canViewFullPassport(adminUser);
    const consultantOnly = this.isConsultantOnly(adminUser);
    const assignedEmails = consultantOnly
      ? await this.getConsultantAssignedEmails(adminUser)
      : null;

    const where: any = {};
    if (query.includeVoid !== 'true') {
      where.status = 'ACTIVE';
    }
    if (query.stage && query.stage !== 'ALL') where.stage = query.stage;
    if (query.country && query.country !== 'ALL') {
      where.destination_country = { equals: query.country, mode: 'insensitive' };
    }
    if (query.visaType && query.visaType !== 'ALL') {
      where.visa_type = { equals: query.visaType, mode: 'insensitive' };
    }
    if (query.staffId && query.staffId !== 'ALL') {
      where.assigned_staff_id = query.staffId;
    }
    if (query.source && query.source !== 'ALL') {
      where.source = query.source;
    }

    const [cases, studyApps] = await Promise.all([
      this.prisma.visaCase.findMany({
        where,
        include: {
          user: { select: { id: true, passport_number: true } },
          history: { orderBy: { created_at: 'desc' } },
        },
        orderBy: { last_activity_at: 'desc' },
      }),
      this.prisma.studyApplication.findMany({
        orderBy: { updated_at: 'desc' },
        take: 200,
      }),
    ]);

    const linkedStudyIds = new Set(
      cases.map((c) => c.study_application_id).filter(Boolean) as string[],
    );

    const mappedCases = cases
      .filter((c) => {
        if (!consultantOnly) return true;
        if (c.assigned_staff_id === adminUser.id) return true;
        if (c.client_email && assignedEmails?.has(c.client_email.toLowerCase())) {
          return true;
        }
        return false;
      })
      .map((c) => ({
        id: c.id,
        isConsultRecord: false,
        caseNumber: c.case_number,
        clientType: c.client_type,
        userId: c.user_id,
        studyApplicationId: c.study_application_id,
        clientName: c.client_name,
        clientEmail: c.client_email,
        clientPhone: c.client_phone,
        passportMasked: maskPassport(c.user?.passport_number, showFullPassport),
        destinationCountry: c.destination_country,
        visaType: c.visa_type,
        purpose: c.purpose,
        plannedTravelStart: c.planned_travel_start,
        plannedTravelEnd: c.planned_travel_end,
        applicationRef: c.application_ref,
        appointmentDate: c.appointment_date,
        appointmentLocation: c.appointment_location,
        embassyOrCentre: c.embassy_or_centre,
        feePaid: Number(c.fee_paid || 0),
        feeCurrency: c.fee_currency,
        linkedInvoiceId: c.linked_invoice_id,
        linkedReceiptId: c.linked_receipt_id,
        assignedStaffId: c.assigned_staff_id,
        assignedStaffName: c.assigned_staff_name,
        stage: c.stage,
        status: c.status,
        voidReason: c.void_reason,
        source: c.source,
        sourceLabel:
          c.source === 'WEBSITE'
            ? 'Website'
            : c.source === 'CONSULT'
            ? 'Consult'
            : `Manual — added by ${c.created_by_name || 'Staff'}`,
        notes: c.notes,
        attachments: Array.isArray(c.attachments) ? c.attachments : [],
        lastActivityAt: c.last_activity_at,
        createdAt: c.created_at,
        history: c.history.map((h) => ({
          id: h.id,
          fromStage: h.from_stage,
          toStage: h.to_stage,
          note: h.note,
          changedByName: h.changed_by_name,
          createdAt: h.created_at,
        })),
      }));

    // Include Consult StudyApplications not yet materialized as VisaCase
    const mappedConsult = studyApps
      .filter((s) => !linkedStudyIds.has(s.id))
      .filter((s) => {
        if (query.source && query.source !== 'ALL' && query.source !== 'CONSULT') {
          return false;
        }
        if (query.country && query.country !== 'ALL') {
          if (s.destination.toLowerCase() !== query.country.toLowerCase()) return false;
        }
        if (query.visaType && query.visaType !== 'ALL' && query.visaType.toLowerCase() !== 'student') {
          return false;
        }
        if (!consultantOnly) return true;
        return assignedEmails?.has((s.applicant_email || '').toLowerCase()) ?? false;
      })
      .map((s) => ({
        id: `consult_${s.id}`,
        isConsultRecord: true,
        caseNumber: `CONSULT-${s.id.slice(0, 8).toUpperCase()}`,
        clientType: 'STUDENT',
        userId: s.user_id,
        studyApplicationId: s.id,
        clientName: s.applicant_name,
        clientEmail: s.applicant_email,
        clientPhone: s.applicant_phone,
        passportMasked: null,
        destinationCountry: s.destination,
        visaType: 'Student',
        purpose: s.course ? `Study: ${s.course} (${s.intake})` : `Study intake ${s.intake}`,
        plannedTravelStart: null,
        plannedTravelEnd: null,
        applicationRef: null,
        appointmentDate: null,
        appointmentLocation: null,
        embassyOrCentre: null,
        feePaid: 0,
        feeCurrency: 'GHS',
        linkedInvoiceId: null,
        linkedReceiptId: null,
        assignedStaffId: null,
        assignedStaffName: null,
        stage: s.stage === 'VISA_APPLICATION' ? 'AWAITING_DECISION' : 'ENQUIRY',
        status: 'ACTIVE',
        voidReason: null,
        source: 'CONSULT',
        sourceLabel: 'Consult',
        notes: s.visa_status ? `Consult visa status: ${s.visa_status}` : null,
        attachments: [],
        lastActivityAt: s.updated_at,
        createdAt: s.created_at,
        history: [],
      }));

    let combined = [...mappedCases, ...mappedConsult];

    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      combined = combined.filter(
        (c) =>
          c.clientName.toLowerCase().includes(q) ||
          (c.clientEmail || '').toLowerCase().includes(q) ||
          (c.clientPhone || '').toLowerCase().includes(q) ||
          c.destinationCountry.toLowerCase().includes(q) ||
          c.caseNumber.toLowerCase().includes(q) ||
          (c.applicationRef || '').toLowerCase().includes(q),
      );
    }

    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;

    const upcomingAppointments = combined.filter((c) => {
      if (c.status !== 'ACTIVE' || !c.appointmentDate) return false;
      const t = new Date(c.appointmentDate).getTime();
      return t >= now - 86400000 && t <= now + sevenDaysMs;
    });

    const staleCases = combined.filter((c) => {
      if (c.status !== 'ACTIVE') return false;
      if (['APPROVED', 'REFUSED', 'WITHDRAWN'].includes(c.stage)) return false;
      const t = new Date(c.lastActivityAt).getTime();
      return now - t >= fourteenDaysMs;
    });

    return {
      status: 'success',
      data: {
        cases: combined,
        reminders: {
          upcomingAppointments,
          staleCases,
        },
      },
    };
  }

  private async generateCaseNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `DT-VISA-${year}-`;
    const latest = await this.prisma.visaCase.findFirst({
      where: { case_number: { startsWith: prefix } },
      orderBy: { case_number: 'desc' },
      select: { case_number: true },
    });
    const lastSeq = latest
      ? parseInt(latest.case_number.replace(prefix, ''), 10) || 0
      : 0;
    return `${prefix}${String(lastSeq + 1).padStart(4, '0')}`;
  }

  async createCase(dto: any, adminUser: any) {
    if (!dto.clientName?.trim() || !dto.destinationCountry?.trim() || !dto.visaType?.trim()) {
      throw new BadRequestException(
        'Client name, destination country, and visa type are required.',
      );
    }
    const stage = VISA_STAGES.includes(dto.stage) ? dto.stage : 'ENQUIRY';

    let created: any = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const caseNumber = await this.generateCaseNumber();
        created = await this.prisma.visaCase.create({
          data: {
            case_number: caseNumber,
            client_type: dto.clientType || 'CUSTOMER',
            user_id: dto.userId || null,
            study_application_id: dto.studyApplicationId || null,
            client_name: dto.clientName.trim(),
            client_email: dto.clientEmail?.trim() || null,
            client_phone: dto.clientPhone?.trim() || null,
            destination_country: dto.destinationCountry.trim(),
            visa_type: dto.visaType.trim(),
            purpose: dto.purpose?.trim() || null,
            planned_travel_start: dto.plannedTravelStart
              ? new Date(dto.plannedTravelStart)
              : null,
            planned_travel_end: dto.plannedTravelEnd
              ? new Date(dto.plannedTravelEnd)
              : null,
            application_ref: dto.applicationRef?.trim() || null,
            appointment_date: dto.appointmentDate
              ? new Date(dto.appointmentDate)
              : null,
            appointment_location: dto.appointmentLocation?.trim() || null,
            embassy_or_centre: dto.embassyOrCentre?.trim() || null,
            fee_paid: Number(dto.feePaid || 0),
            fee_currency: dto.feeCurrency || 'GHS',
            linked_invoice_id: dto.linkedInvoiceId || null,
            linked_receipt_id: dto.linkedReceiptId || null,
            assigned_staff_id: dto.assignedStaffId || null,
            assigned_staff_name: dto.assignedStaffName?.trim() || null,
            stage,
            source: dto.studyApplicationId ? 'CONSULT' : 'MANUAL',
            created_by_id: adminUser?.id || null,
            created_by_name: adminUser?.name || adminUser?.email || 'Staff',
            notes: dto.notes?.trim() || null,
            attachments: Array.isArray(dto.attachments) ? dto.attachments : [],
            history: {
              create: {
                from_stage: null,
                to_stage: stage,
                note: 'Visa case created',
                changed_by_id: adminUser?.id || null,
                changed_by_name: adminUser?.name || adminUser?.email || 'Staff',
              },
            },
          },
        });
        break;
      } catch (err: any) {
        if (err?.code === 'P2002' && attempt < 3) continue;
        throw err;
      }
    }

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'VISA_CASE_CREATED',
      details: {
        visaCaseId: created.id,
        caseNumber: created.case_number,
        clientName: created.client_name,
        destinationCountry: created.destination_country,
        visaType: created.visa_type,
      },
    });

    return { status: 'success', data: created };
  }

  private async assertCaseAccess(id: string, adminUser: any) {
    const existing = await this.prisma.visaCase.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Visa case not found.');
    if (this.isConsultantOnly(adminUser)) {
      const assignedEmails = await this.getConsultantAssignedEmails(adminUser);
      const ok =
        existing.assigned_staff_id === adminUser.id ||
        (existing.client_email &&
          assignedEmails.has(existing.client_email.toLowerCase()));
      if (!ok) {
        throw new ForbiddenException(
          'Consultants can only access visa cases for students assigned to them.',
        );
      }
    }
    return existing;
  }

  async updateCase(id: string, dto: any, adminUser: any) {
    const existing = await this.assertCaseAccess(id, adminUser);
    if (existing.status === 'VOID') {
      throw new BadRequestException('Cannot edit a voided visa case.');
    }

    const updated = await this.prisma.visaCase.update({
      where: { id },
      data: {
        ...(dto.clientName !== undefined ? { client_name: dto.clientName.trim() } : {}),
        ...(dto.clientEmail !== undefined
          ? { client_email: dto.clientEmail?.trim() || null }
          : {}),
        ...(dto.clientPhone !== undefined
          ? { client_phone: dto.clientPhone?.trim() || null }
          : {}),
        ...(dto.destinationCountry !== undefined
          ? { destination_country: dto.destinationCountry.trim() }
          : {}),
        ...(dto.visaType !== undefined ? { visa_type: dto.visaType.trim() } : {}),
        ...(dto.purpose !== undefined ? { purpose: dto.purpose?.trim() || null } : {}),
        ...(dto.applicationRef !== undefined
          ? { application_ref: dto.applicationRef?.trim() || null }
          : {}),
        ...(dto.appointmentDate !== undefined
          ? {
              appointment_date: dto.appointmentDate
                ? new Date(dto.appointmentDate)
                : null,
            }
          : {}),
        ...(dto.appointmentLocation !== undefined
          ? { appointment_location: dto.appointmentLocation?.trim() || null }
          : {}),
        ...(dto.embassyOrCentre !== undefined
          ? { embassy_or_centre: dto.embassyOrCentre?.trim() || null }
          : {}),
        ...(dto.feePaid !== undefined ? { fee_paid: Number(dto.feePaid || 0) } : {}),
        ...(dto.feeCurrency !== undefined ? { fee_currency: dto.feeCurrency } : {}),
        ...(dto.linkedInvoiceId !== undefined
          ? { linked_invoice_id: dto.linkedInvoiceId || null }
          : {}),
        ...(dto.linkedReceiptId !== undefined
          ? { linked_receipt_id: dto.linkedReceiptId || null }
          : {}),
        ...(dto.assignedStaffId !== undefined
          ? { assigned_staff_id: dto.assignedStaffId || null }
          : {}),
        ...(dto.assignedStaffName !== undefined
          ? { assigned_staff_name: dto.assignedStaffName?.trim() || null }
          : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        ...(dto.attachments !== undefined ? { attachments: dto.attachments } : {}),
        last_activity_at: new Date(),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'VISA_CASE_UPDATED',
      details: { visaCaseId: id, caseNumber: existing.case_number },
    });

    return { status: 'success', data: updated };
  }

  async changeStage(
    id: string,
    dto: { stage: string; note?: string },
    adminUser: any,
  ) {
    const existing = await this.assertCaseAccess(id, adminUser);
    if (existing.status === 'VOID') {
      throw new BadRequestException('Cannot change stage of a voided visa case.');
    }
    if (!VISA_STAGES.includes(dto.stage as any)) {
      throw new BadRequestException('Invalid visa stage.');
    }

    const updated = await this.prisma.visaCase.update({
      where: { id },
      data: {
        stage: dto.stage,
        last_activity_at: new Date(),
        history: {
          create: {
            from_stage: existing.stage,
            to_stage: dto.stage,
            note: dto.note?.trim() || null,
            changed_by_id: adminUser?.id || null,
            changed_by_name: adminUser?.name || adminUser?.email || 'Staff',
          },
        },
      },
      include: { history: { orderBy: { created_at: 'desc' } } },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'VISA_CASE_STAGE_CHANGED',
      details: {
        visaCaseId: id,
        caseNumber: existing.case_number,
        fromStage: existing.stage,
        toStage: dto.stage,
      },
    });

    return { status: 'success', data: updated };
  }

  async voidCase(id: string, reason: string, adminUser: any) {
    if (!reason?.trim()) {
      throw new BadRequestException('Void reason is required.');
    }
    const existing = await this.assertCaseAccess(id, adminUser);
    const updated = await this.prisma.visaCase.update({
      where: { id },
      data: {
        status: 'VOID',
        void_reason: reason.trim(),
        voided_at: new Date(),
        voided_by: adminUser?.email || 'admin',
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'VISA_CASE_VOIDED',
      details: {
        visaCaseId: id,
        caseNumber: existing.case_number,
        reason: reason.trim(),
      },
    });

    return { status: 'success', data: updated };
  }

  async deleteCase(id: string, adminUser: any) {
    const existing = await this.assertCaseAccess(id, adminUser);
    const attIds = Array.isArray(existing.attachments)
      ? (existing.attachments as any[]).map((a) => a?.id).filter(Boolean)
      : [];

    await this.prisma.visaCaseHistory.deleteMany({ where: { visa_case_id: id } });
    await this.prisma.visaCase.delete({ where: { id } });
    if (attIds.length > 0) {
      await this.attachmentsService.deleteAttachments(attIds);
    }

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'VISA_CASE_DELETED',
      targetEmail: existing.client_email || undefined,
      details: {
        visaCaseId: id,
        caseNumber: existing.case_number,
        clientName: existing.client_name,
        destinationCountry: existing.destination_country,
        visaType: existing.visa_type,
      },
    });

    return { status: 'success', message: 'Visa case deleted permanently.' };
  }
}
