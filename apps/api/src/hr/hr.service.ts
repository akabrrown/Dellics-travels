import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { HrAttendanceService } from './hr-attendance.service';

const DAY_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

@Injectable()
export class HrService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
    private readonly hrAttendance: HrAttendanceService,
  ) {}

  private async logAudit(adminUser: any, action: string, targetEmail: string | null, details: any) {
    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action,
      targetEmail: targetEmail || undefined,
      details,
    });
  }

  private async ensureDefaults() {
    let settings = await this.prisma.hrSettings.findUnique({ where: { id: 'default' } });
    if (!settings) {
      settings = await this.prisma.hrSettings.create({
        data: {
          id: 'default',
          working_days: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
          work_start_time: '08:30',
          work_end_time: '17:00',
          timezone: 'Africa/Accra',
        },
      });
    }

    const leaveCount = await this.prisma.hrLeaveType.count();
    if (leaveCount === 0) {
      await this.prisma.hrLeaveType.createMany({
        data: [
          { name: 'Annual Leave', code: 'ANNUAL', days_per_year: 15, is_paid: true },
          { name: 'Sick Leave', code: 'SICK', days_per_year: 10, is_paid: true },
          { name: 'Maternity / Paternity Leave', code: 'PARENTAL', days_per_year: 84, is_paid: true },
          { name: 'Unpaid Leave', code: 'UNPAID', days_per_year: 0, is_paid: false },
          { name: 'Other Leave', code: 'OTHER', days_per_year: 5, is_paid: true },
        ],
        skipDuplicates: true,
      });
    }
    return settings;
  }

  private async calculateWorkingDays(startDateStr: string, endDateStr: string): Promise<number> {
    const start = new Date(`${startDateStr.slice(0, 10)}T00:00:00.000Z`);
    const end = new Date(`${endDateStr.slice(0, 10)}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Invalid leave start or end date.');
    }
    if (end < start) {
      throw new BadRequestException('End date cannot be before start date.');
    }

    const settings = await this.ensureDefaults();
    const workingDays = new Set<string>(
      Array.isArray(settings.working_days)
        ? (settings.working_days as string[])
        : ['MON', 'TUE', 'WED', 'THU', 'FRI'],
    );

    const holidays = await this.prisma.hrPublicHoliday.findMany({
      where: {
        holiday_date: { gte: start, lte: end },
      },
      select: { holiday_date: true },
    });
    const holidaySet = new Set(
      holidays.map((h) => h.holiday_date.toISOString().slice(0, 10)),
    );

    let count = 0;
    const cur = new Date(start);
    while (cur <= end) {
      const iso = cur.toISOString().slice(0, 10);
      const dayCode = DAY_CODES[cur.getUTCDay()];
      if (workingDays.has(dayCode) && !holidaySet.has(iso)) {
        count++;
      }
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    return count;
  }

  private async getEmployeeForUser(adminUser: any) {
    const email = (adminUser?.email || '').toLowerCase();
    return this.prisma.hrEmployee.findFirst({
      where: {
        OR: [
          ...(adminUser?.id ? [{ user_id: adminUser.id }] : []),
          ...(email ? [{ work_email: { equals: email, mode: 'insensitive' as const } }] : []),
        ],
      },
    });
  }

  // ==========================================
  // SELF-SERVICE (/hr/me)
  // ==========================================
  async getMyHrSummary(adminUser: any) {
    await this.ensureDefaults();
    const employee = await this.getEmployeeForUser(adminUser);
    const leaveTypes = await this.prisma.hrLeaveType.findMany({
      where: { is_active: true },
      orderBy: { name: 'asc' },
    });
    const holidays = await this.prisma.hrPublicHoliday.findMany({
      orderBy: { holiday_date: 'asc' },
    });
    const activePolicies = await this.prisma.hrPolicy.findMany({
      where: { is_active: true },
      orderBy: { effective_date: 'desc' },
    });

    if (!employee) {
      return {
        status: 'success',
        data: {
          employee: null,
          leaveBalances: [],
          leaveRequests: [],
          leaveTypes,
          holidays,
          policies: activePolicies.map((p) => ({ ...p, acknowledgedAt: null })),
          documentRequests: [],
        },
      };
    }

    const currentYear = new Date().getUTCFullYear();
    const yearStart = new Date(`${currentYear}-01-01T00:00:00.000Z`);
    const yearEnd = new Date(`${currentYear}-12-31T23:59:59.999Z`);

    const [leaveRequests, acks, documentRequests] = await Promise.all([
      this.prisma.hrLeaveRequest.findMany({
        where: { employee_id: employee.id },
        include: { leave_type: true },
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.hrPolicyAcknowledgement.findMany({
        where: { employee_id: employee.id },
      }),
      this.prisma.hrDocumentRequest.findMany({
        where: { employee_id: employee.id },
        orderBy: { created_at: 'desc' },
      }),
    ]);

    const ackMap = new Map(acks.map((a) => [a.policy_id, a.acknowledged_at]));

    const leaveBalances = leaveTypes.map((lt) => {
      const used = leaveRequests
        .filter(
          (r) =>
            r.leave_type_id === lt.id &&
            r.status === 'APPROVED' &&
            r.start_date >= yearStart &&
            r.start_date <= yearEnd,
        )
        .reduce((sum, r) => sum + Number(r.days_requested.toString()), 0);
      const pending = leaveRequests
        .filter(
          (r) =>
            r.leave_type_id === lt.id &&
            r.status === 'PENDING' &&
            r.start_date >= yearStart &&
            r.start_date <= yearEnd,
        )
        .reduce((sum, r) => sum + Number(r.days_requested.toString()), 0);
      return {
        leaveTypeId: lt.id,
        name: lt.name,
        code: lt.code,
        entitlement: lt.days_per_year,
        used,
        pending,
        remaining: lt.days_per_year > 0 ? Math.max(0, lt.days_per_year - used) : null,
      };
    });

    return {
      status: 'success',
      data: {
        employee,
        leaveBalances,
        leaveRequests,
        leaveTypes,
        holidays,
        policies: activePolicies.map((p) => ({
          ...p,
          acknowledgedAt: ackMap.get(p.id) || null,
        })),
        documentRequests,
      },
    };
  }

  async requestMyLeave(
    body: { leaveTypeId: string; startDate: string; endDate: string; reason?: string },
    adminUser: any,
  ) {
    const employee = await this.getEmployeeForUser(adminUser);
    if (!employee) {
      throw new BadRequestException(
        'Your admin account is not linked to an HR employee profile yet. Ask HR to add or link your profile.',
      );
    }
    if (employee.status === 'LEFT') {
      throw new BadRequestException('Offboarded employees cannot request leave.');
    }
    const leaveType = await this.prisma.hrLeaveType.findUnique({
      where: { id: body.leaveTypeId },
    });
    if (!leaveType || !leaveType.is_active) {
      throw new NotFoundException('Leave type not found.');
    }

    const days = await this.calculateWorkingDays(body.startDate, body.endDate);
    if (days <= 0) {
      throw new BadRequestException(
        'Selected dates fall entirely on non-working days or public holidays.',
      );
    }

    const created = await this.prisma.hrLeaveRequest.create({
      data: {
        employee_id: employee.id,
        leave_type_id: leaveType.id,
        start_date: new Date(`${body.startDate.slice(0, 10)}T00:00:00.000Z`),
        end_date: new Date(`${body.endDate.slice(0, 10)}T00:00:00.000Z`),
        days_requested: days,
        reason: body.reason?.trim() || null,
        status: 'PENDING',
      },
      include: { leave_type: true },
    });

    await this.logAudit(adminUser, 'HR_LEAVE_REQUESTED', employee.work_email, {
      leaveRequestId: created.id,
      leaveType: leaveType.name,
      days,
    });

    return { status: 'success', data: created };
  }

  async acknowledgePolicy(policyId: string, adminUser: any) {
    const employee = await this.getEmployeeForUser(adminUser);
    if (!employee) {
      throw new BadRequestException('Your account must be linked to an HR employee profile first.');
    }
    const policy = await this.prisma.hrPolicy.findUnique({ where: { id: policyId } });
    if (!policy || !policy.is_active) {
      throw new NotFoundException('Active policy not found.');
    }

    const ack = await this.prisma.hrPolicyAcknowledgement.upsert({
      where: { policy_id_employee_id: { policy_id: policyId, employee_id: employee.id } },
      update: { acknowledged_at: new Date() },
      create: { policy_id: policyId, employee_id: employee.id },
    });

    await this.logAudit(adminUser, 'HR_POLICY_ACKNOWLEDGED', employee.work_email, {
      policyId,
      title: policy.title,
      version: policy.version,
    });

    return { status: 'success', data: ack };
  }

  // ==========================================
  // PEOPLE (EMPLOYEES)
  // ==========================================
  async listEmployees(search?: string, departmentId?: string, status?: string) {
    const where: any = {};
    if (status && status !== 'ALL') where.status = status;
    if (departmentId && departmentId !== 'ALL') where.department_id = departmentId;
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { full_name: { contains: q, mode: 'insensitive' } },
        { work_email: { contains: q, mode: 'insensitive' } },
        { job_title: { contains: q, mode: 'insensitive' } },
      ];
    }

    const employees = await this.prisma.hrEmployee.findMany({
      where,
      include: {
        department: true,
        manager: { select: { id: true, full_name: true } },
        user: { select: { id: true, email: true, role: true, admin_status: true } },
        _count: {
          select: {
            leave_requests: true,
            checklists: true,
            document_requests: true,
            policy_acknowledgements: true,
          },
        },
      },
      orderBy: { full_name: 'asc' },
    });

    return { status: 'success', data: employees };
  }

  async createEmployee(body: any, adminUser: any) {
    const email = (body.workEmail || '').trim().toLowerCase();
    if (!body.fullName?.trim() || !email || !body.jobTitle?.trim()) {
      throw new BadRequestException('Full name, work email, and job title are required.');
    }

    const existing = await this.prisma.hrEmployee.findUnique({ where: { work_email: email } });
    if (existing) {
      throw new BadRequestException('An employee with this work email already exists.');
    }

    let linkedUserId = body.userId || null;
    if (!linkedUserId) {
      const matchingAdmin = await this.prisma.user.findUnique({
        where: { email },
        select: { id: true, role: true },
      });
      if (matchingAdmin?.role === 'ADMIN') linkedUserId = matchingAdmin.id;
    }

    let deptName = body.departmentName?.trim() || null;
    if (body.departmentId) {
      const dept = await this.prisma.hrDepartment.findUnique({ where: { id: body.departmentId } });
      if (dept) deptName = dept.name;
    }

    const created = await this.prisma.hrEmployee.create({
      data: {
        user_id: linkedUserId,
        employee_code: body.employeeCode?.trim() || `DT-EMP-${Math.floor(1000 + Math.random() * 9000)}`,
        full_name: body.fullName.trim(),
        photo_url: body.photoUrl?.trim() || null,
        work_email: email,
        phone: body.phone?.trim() || null,
        department_id: body.departmentId || null,
        department_name: deptName,
        job_title: body.jobTitle.trim(),
        manager_id: body.managerId || null,
        start_date: body.startDate ? new Date(`${body.startDate.slice(0, 10)}T00:00:00.000Z`) : null,
        employment_type: body.employmentType || 'FULL_TIME',
        status: body.status || 'ACTIVE',
        emergency_contact_name: body.emergencyContactName?.trim() || null,
        emergency_contact_phone: body.emergencyContactPhone?.trim() || null,
        emergency_contact_relation: body.emergencyContactRelation?.trim() || null,
        documents: Array.isArray(body.documents) ? body.documents : [],
        notes: body.notes?.trim() || null,
        ssnit_number: body.ssnitNumber?.trim() || null,
        tin_or_ghana_card: body.tinOrGhanaCard?.trim() || null,
        first_name: body.firstName?.trim() || null,
        last_name: body.lastName?.trim() || null,
        date_of_birth: body.dateOfBirth ? new Date(`${body.dateOfBirth.slice(0, 10)}T00:00:00.000Z`) : null,
        gender: body.gender?.trim() || null,
        marital_status: body.maritalStatus?.trim() || null,
        job_grade_id: body.jobGradeId || null,
      },
    });

    if (
      body.basicSalary !== undefined ||
      body.paymentMethod ||
      body.bankName ||
      body.accountNumber ||
      body.momoNumber
    ) {
      await this.prisma.hrEmployeeCompensation.upsert({
        where: { employee_id: created.id },
        update: {
          basic_salary: Number(body.basicSalary) || 0,
          payment_method: body.paymentMethod || 'BANK_TRANSFER',
          bank_name: body.bankName?.trim() || null,
          bank_branch: body.bankBranch?.trim() || null,
          account_name: body.accountName?.trim() || null,
          account_number: body.accountNumber?.trim() || null,
          momo_network: body.momoNetwork?.trim() || null,
          momo_number: body.momoNumber?.trim() || null,
          updated_by: adminUser?.name || adminUser?.email || 'HR',
        },
        create: {
          employee_id: created.id,
          currency: 'GHS',
          basic_salary: Number(body.basicSalary) || 0,
          payment_method: body.paymentMethod || 'BANK_TRANSFER',
          bank_name: body.bankName?.trim() || null,
          bank_branch: body.bankBranch?.trim() || null,
          account_name: body.accountName?.trim() || null,
          account_number: body.accountNumber?.trim() || null,
          momo_network: body.momoNetwork?.trim() || null,
          momo_number: body.momoNumber?.trim() || null,
          updated_by: adminUser?.name || adminUser?.email || 'HR',
        },
      });
    }

    await this.logAudit(adminUser, 'HR_EMPLOYEE_CREATED', email, {
      employeeId: created.id,
      jobTitle: created.job_title,
    });

    return { status: 'success', data: created };
  }

  async updateEmployee(id: string, body: any, adminUser: any) {
    const existing = await this.prisma.hrEmployee.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Employee not found.');

    let deptName = body.departmentName !== undefined ? body.departmentName : existing.department_name;
    if (body.departmentId) {
      const dept = await this.prisma.hrDepartment.findUnique({ where: { id: body.departmentId } });
      if (dept) deptName = dept.name;
    }

    const updated = await this.prisma.hrEmployee.update({
      where: { id },
      data: {
        full_name: body.fullName !== undefined ? body.fullName.trim() : existing.full_name,
        phone: body.phone !== undefined ? body.phone?.trim() || null : existing.phone,
        department_id: body.departmentId !== undefined ? body.departmentId || null : existing.department_id,
        department_name: deptName,
        job_title: body.jobTitle !== undefined ? body.jobTitle.trim() : existing.job_title,
        manager_id: body.managerId !== undefined ? body.managerId || null : existing.manager_id,
        start_date:
          body.startDate !== undefined
            ? body.startDate
              ? new Date(`${body.startDate.slice(0, 10)}T00:00:00.000Z`)
              : null
            : existing.start_date,
        employment_type: body.employmentType ?? existing.employment_type,
        status: body.status ?? existing.status,
        user_id: body.userId !== undefined ? body.userId || null : existing.user_id,
        emergency_contact_name:
          body.emergencyContactName !== undefined
            ? body.emergencyContactName?.trim() || null
            : existing.emergency_contact_name,
        emergency_contact_phone:
          body.emergencyContactPhone !== undefined
            ? body.emergencyContactPhone?.trim() || null
            : existing.emergency_contact_phone,
        emergency_contact_relation:
          body.emergencyContactRelation !== undefined
            ? body.emergencyContactRelation?.trim() || null
            : existing.emergency_contact_relation,
        documents: Array.isArray(body.documents) ? body.documents : existing.documents,
        notes: body.notes !== undefined ? body.notes?.trim() || null : existing.notes,
        ssnit_number: body.ssnitNumber !== undefined ? body.ssnitNumber?.trim() || null : existing.ssnit_number,
        tin_or_ghana_card:
          body.tinOrGhanaCard !== undefined ? body.tinOrGhanaCard?.trim() || null : existing.tin_or_ghana_card,
        first_name: body.firstName !== undefined ? body.firstName?.trim() || null : existing.first_name,
        last_name: body.lastName !== undefined ? body.lastName?.trim() || null : existing.last_name,
        date_of_birth:
          body.dateOfBirth !== undefined
            ? body.dateOfBirth
              ? new Date(`${body.dateOfBirth.slice(0, 10)}T00:00:00.000Z`)
              : null
            : existing.date_of_birth,
        gender: body.gender !== undefined ? body.gender?.trim() || null : existing.gender,
        marital_status:
          body.maritalStatus !== undefined ? body.maritalStatus?.trim() || null : existing.marital_status,
        job_grade_id: body.jobGradeId !== undefined ? body.jobGradeId || null : existing.job_grade_id,
      },
    });

    await this.logAudit(adminUser, 'HR_EMPLOYEE_UPDATED', updated.work_email, { employeeId: id });
    return { status: 'success', data: updated };
  }

  async offboardEmployee(
    id: string,
    body: { leavingDate: string; leavingReason: string },
    adminUser: any,
  ) {
    const existing = await this.prisma.hrEmployee.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Employee not found.');
    if (!body.leavingDate || !body.leavingReason?.trim()) {
      throw new BadRequestException('Leaving date and reason are required to offboard an employee.');
    }

    const offboardNote = `[OFFBOARDED ${body.leavingDate}] Reason: ${body.leavingReason.trim()}`;
    const updated = await this.prisma.hrEmployee.update({
      where: { id },
      data: {
        status: 'LEFT',
        notes: existing.notes ? `${existing.notes}\n${offboardNote}` : offboardNote,
      },
    });

    await this.logAudit(adminUser, 'HR_EMPLOYEE_OFFBOARDED', existing.work_email, {
      employeeId: id,
      leavingDate: body.leavingDate,
      leavingReason: body.leavingReason.trim(),
    });

    return { status: 'success', data: updated };
  }

  async deleteEmployee(id: string, adminUser: any) {
    const existing = await this.prisma.hrEmployee.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            leave_requests: true,
            checklists: true,
            document_requests: true,
            policy_acknowledgements: true,
            payroll_items: true,
            performance_reviews: true,
          },
        },
        compensation: { select: { id: true } },
      },
    });
    if (!existing) throw new NotFoundException('Employee not found.');

    const docsCount = Array.isArray(existing.documents) ? existing.documents.length : 0;
    const hasHistory =
      existing._count.leave_requests > 0 ||
      existing._count.checklists > 0 ||
      existing._count.document_requests > 0 ||
      existing._count.policy_acknowledgements > 0 ||
      existing._count.payroll_items > 0 ||
      existing._count.performance_reviews > 0 ||
      Boolean(existing.compensation) ||
      docsCount > 0;

    if (hasHistory) {
      throw new BadRequestException(
        'Cannot delete an employee who has leave requests, checklists, documents, or policy acknowledgements. Use Offboard (status LEFT) instead.',
      );
    }

    await this.prisma.hrEmployee.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_EMPLOYEE_DELETED', existing.work_email, {
      employeeId: id,
      fullName: existing.full_name,
    });

    return { status: 'success', message: 'Employee profile deleted.' };
  }

  // ==========================================
  // TIME & LEAVE
  // ==========================================
  async listLeaveRequests(status?: string) {
    await this.ensureDefaults();
    const requests = await this.prisma.hrLeaveRequest.findMany({
      where: status && status !== 'ALL' ? { status } : undefined,
      include: {
        employee: { select: { id: true, full_name: true, department_name: true, job_title: true, work_email: true } },
        leave_type: true,
      },
      orderBy: { created_at: 'desc' },
    });
    return { status: 'success', data: requests };
  }

  async reviewLeaveRequest(
    id: string,
    body: { decision: 'APPROVED' | 'REJECTED'; reviewNotes?: string },
    adminUser: any,
  ) {
    const existing = await this.prisma.hrLeaveRequest.findUnique({
      where: { id },
      include: { employee: true, leave_type: true },
    });
    if (!existing) throw new NotFoundException('Leave request not found.');
    if (!['APPROVED', 'REJECTED'].includes(body.decision)) {
      throw new BadRequestException('Decision must be APPROVED or REJECTED.');
    }

    const updated = await this.prisma.hrLeaveRequest.update({
      where: { id },
      data: {
        status: body.decision,
        reviewed_by_id: adminUser?.id || null,
        reviewed_by_name: adminUser?.name || adminUser?.email || 'HR',
        review_notes: body.reviewNotes?.trim() || null,
        reviewed_at: new Date(),
      },
      include: { employee: true, leave_type: true },
    });

    await this.logAudit(adminUser, `HR_LEAVE_${body.decision}`, existing.employee.work_email, {
      leaveRequestId: id,
      days: Number(existing.days_requested.toString()),
    });

    return { status: 'success', data: updated };
  }

  // ==========================================
  // HR OPERATIONS (CHECKLISTS & DOC REQUESTS)
  // ==========================================
  async getOperationsData() {
    const [checklists, docRequests] = await Promise.all([
      this.prisma.hrChecklist.findMany({
        include: {
          employee: { select: { id: true, full_name: true, job_title: true } },
          tasks: { orderBy: { created_at: 'asc' } },
        },
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.hrDocumentRequest.findMany({
        include: {
          employee: { select: { id: true, full_name: true, work_email: true } },
        },
        orderBy: { created_at: 'desc' },
      }),
    ]);
    return { status: 'success', data: { checklists, docRequests } };
  }

  async createChecklist(
    body: {
      employeeId: string;
      type: 'ONBOARDING' | 'OFFBOARDING';
      title: string;
      tasks: Array<{ title: string; ownerName?: string; dueDate?: string }>;
    },
    adminUser: any,
  ) {
    if (!body.employeeId || !body.title?.trim()) {
      throw new BadRequestException('Employee and checklist title are required.');
    }
    const created = await this.prisma.hrChecklist.create({
      data: {
        employee_id: body.employeeId,
        type: body.type || 'ONBOARDING',
        title: body.title.trim(),
        created_by: adminUser?.name || adminUser?.email || 'HR',
        tasks: {
          create: (body.tasks || [])
            .filter((t) => t.title?.trim())
            .map((t) => ({
              title: t.title.trim(),
              owner_name: t.ownerName?.trim() || null,
              due_date: t.dueDate ? new Date(`${t.dueDate.slice(0, 10)}T00:00:00.000Z`) : null,
            })),
        },
      },
      include: { tasks: true, employee: true },
    });

    await this.logAudit(adminUser, 'HR_CHECKLIST_CREATED', created.employee.work_email, {
      checklistId: created.id,
      type: created.type,
    });
    return { status: 'success', data: created };
  }

  async toggleChecklistTask(taskId: string, isCompleted: boolean, adminUser: any) {
    const task = await this.prisma.hrChecklistTask.update({
      where: { id: taskId },
      data: {
        is_completed: isCompleted,
        completed_at: isCompleted ? new Date() : null,
        completed_by: isCompleted ? adminUser?.name || adminUser?.email || 'Staff' : null,
      },
    });
    return { status: 'success', data: task };
  }

  async createDocumentRequest(
    body: { employeeId: string; documentName: string; notes?: string; dueDate?: string },
    adminUser: any,
  ) {
    if (!body.employeeId || !body.documentName?.trim()) {
      throw new BadRequestException('Employee and document name are required.');
    }
    const created = await this.prisma.hrDocumentRequest.create({
      data: {
        employee_id: body.employeeId,
        document_name: body.documentName.trim(),
        notes: body.notes?.trim() || null,
        due_date: body.dueDate ? new Date(`${body.dueDate.slice(0, 10)}T00:00:00.000Z`) : null,
        requested_by: adminUser?.name || adminUser?.email || 'HR',
      },
      include: { employee: true },
    });
    await this.logAudit(adminUser, 'HR_DOC_REQUESTED', created.employee.work_email, {
      docRequestId: created.id,
      documentName: created.document_name,
    });
    const notifyRes = await this.hrAttendance.notifyDocumentRequested(created);
    return { status: 'success', data: created, warning: notifyRes?.warning || null, linkedLogin: notifyRes?.linkedLogin };
  }

  async updateDocumentRequest(id: string, body: { status?: string; attachment?: any }, adminUser: any) {
    const updated = await this.prisma.hrDocumentRequest.update({
      where: { id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.attachment !== undefined ? { attachment: body.attachment } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_DOC_REQUEST_UPDATED', null, { docRequestId: id, status: updated.status });
    return { status: 'success', data: updated };
  }

  // ==========================================
  // POLICY GOVERNANCE
  // ==========================================
  async listPolicies() {
    const [policies, activeEmployees] = await Promise.all([
      this.prisma.hrPolicy.findMany({
        include: {
          acknowledgements: {
            include: {
              employee: { select: { id: true, full_name: true, work_email: true } },
            },
          },
        },
        orderBy: [{ is_active: 'desc' }, { effective_date: 'desc' }],
      }),
      this.prisma.hrEmployee.count({ where: { status: { not: 'LEFT' } } }),
    ]);

    return { status: 'success', data: { policies, activeEmployeesCount: activeEmployees } };
  }

  async createPolicy(body: any, adminUser: any) {
    if (!body.title?.trim() || !body.effectiveDate || !body.attachment) {
      throw new BadRequestException('Title, effective date, and PDF attachment are required.');
    }
    const created = await this.prisma.hrPolicy.create({
      data: {
        title: body.title.trim(),
        version: body.version?.trim() || '1.0',
        effective_date: new Date(`${body.effectiveDate.slice(0, 10)}T00:00:00.000Z`),
        summary: body.summary?.trim() || null,
        attachment: body.attachment,
        requires_ack: body.requiresAck !== false,
        is_active: true,
        created_by: adminUser?.name || adminUser?.email || 'HR',
      },
    });
    await this.logAudit(adminUser, 'HR_POLICY_CREATED', null, {
      policyId: created.id,
      title: created.title,
      version: created.version,
    });
    return { status: 'success', data: created };
  }

  async archivePolicy(id: string, adminUser: any) {
    const existing = await this.prisma.hrPolicy.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Policy not found.');
    const updated = await this.prisma.hrPolicy.update({
      where: { id },
      data: { is_active: false },
    });
    await this.logAudit(adminUser, 'HR_POLICY_ARCHIVED', null, {
      policyId: id,
      title: existing.title,
    });
    return { status: 'success', data: updated };
  }

  // ==========================================
  // KNOWLEDGE HUB
  // ==========================================
  async listKnowledge(search?: string, category?: string, includeArchived = false) {
    const where: any = includeArchived ? {} : { is_published: true };
    if (category && category !== 'ALL') where.category = category;
    const articles = await this.prisma.hrKnowledgeArticle.findMany({
      where,
      include: {
        section: { select: { id: true, title: true, is_active: true } },
        _count: { select: { assignments: true } },
      },
      orderBy: [{ sort_order: 'asc' }, { updated_at: 'desc' }],
    });
    const q = search?.trim().toLowerCase() || '';
    const filtered = q
      ? articles.filter((a) => {
          const linkText = Array.isArray(a.links)
            ? (a.links as any[]).map((l) => `${l?.title || ''} ${l?.type || ''}`).join(' ').toLowerCase()
            : '';
          return (
            a.title.toLowerCase().includes(q) ||
            a.content.toLowerCase().includes(q) ||
            a.category.toLowerCase().includes(q) ||
            (a.section?.title || '').toLowerCase().includes(q) ||
            linkText.includes(q)
          );
        })
      : articles;
    return { status: 'success', data: filtered };
  }

  async createKnowledge(body: any, adminUser: any) {
    if (!body.title?.trim() || !body.content?.trim()) {
      throw new BadRequestException('Title and content are required.');
    }
    const links = this.hrAttendance.sanitizeLinks(body.links);
    const created = await this.prisma.hrKnowledgeArticle.create({
      data: {
        title: body.title.trim(),
        category: body.category?.trim() || 'SOP / Guide',
        section_id: body.sectionId || null,
        sort_order: Number(body.sortOrder) || 0,
        content: body.content.trim(),
        tags: Array.isArray(body.tags) ? body.tags : [],
        links,
        attachments: Array.isArray(body.attachments) ? body.attachments : [],
        is_published: body.isPublished !== false,
        author_name: adminUser?.name || adminUser?.email || 'HR',
      },
    });
    await this.logAudit(adminUser, 'HR_KNOWLEDGE_CREATED', null, { articleId: created.id, title: created.title });
    return { status: 'success', data: created };
  }

  async updateKnowledge(id: string, body: any, adminUser: any) {
    const existing = await this.prisma.hrKnowledgeArticle.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Article not found.');
    const links = body.links !== undefined ? this.hrAttendance.sanitizeLinks(body.links) : undefined;
    const updated = await this.prisma.hrKnowledgeArticle.update({
      where: { id },
      data: {
        title: body.title !== undefined ? body.title.trim() : existing.title,
        category: body.category !== undefined ? body.category.trim() : existing.category,
        section_id: body.sectionId !== undefined ? body.sectionId || null : existing.section_id,
        sort_order: body.sortOrder !== undefined ? Number(body.sortOrder) || 0 : existing.sort_order,
        content: body.content !== undefined ? body.content.trim() : existing.content,
        tags: Array.isArray(body.tags) ? body.tags : existing.tags,
        links: links !== undefined ? links : existing.links ?? [],
        attachments: Array.isArray(body.attachments) ? body.attachments : existing.attachments ?? [],
        is_published: body.isPublished !== undefined ? Boolean(body.isPublished) : existing.is_published,
      },
    });
    await this.logAudit(adminUser, 'HR_KNOWLEDGE_UPDATED', null, { articleId: id });
    return { status: 'success', data: updated };
  }

  async deleteKnowledge(id: string, adminUser: any) {
    const existing = await this.prisma.hrKnowledgeArticle.findUnique({
      where: { id },
      include: { _count: { select: { assignments: true } } },
    });
    if (!existing) throw new NotFoundException('Article not found.');
    if (existing._count.assignments > 0) {
      const archived = await this.prisma.hrKnowledgeArticle.update({
        where: { id },
        data: { is_published: false },
      });
      await this.logAudit(adminUser, 'HR_KNOWLEDGE_ARCHIVED', null, { articleId: id, title: existing.title });
      return {
        status: 'success',
        archived: true,
        message: 'Article archived (has staff training assignment/completion history).',
        data: archived,
      };
    }
    await this.prisma.hrKnowledgeArticle.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_KNOWLEDGE_DELETED', null, { articleId: id, title: existing.title });
    return { status: 'success', archived: false, message: 'Article deleted.' };
  }

  // ==========================================
  // HIRING
  // ==========================================
  async listHiringData() {
    const jobs = await this.prisma.hrJobOpening.findMany({
      include: {
        department: true,
        applicants: { orderBy: { created_at: 'desc' } },
      },
      orderBy: { created_at: 'desc' },
    });
    return { status: 'success', data: jobs };
  }

  async createJobOpening(body: any, adminUser: any) {
    if (!body.title?.trim() || !body.description?.trim()) {
      throw new BadRequestException('Job title and description are required.');
    }
    let deptName = body.departmentName?.trim() || null;
    if (body.departmentId) {
      const d = await this.prisma.hrDepartment.findUnique({ where: { id: body.departmentId } });
      if (d) deptName = d.name;
    }
    const created = await this.prisma.hrJobOpening.create({
      data: {
        title: body.title.trim(),
        department_id: body.departmentId || null,
        department_name: deptName,
        employment_type: body.employmentType || 'FULL_TIME',
        location: body.location?.trim() || 'Tema / Accra, Ghana',
        description: body.description.trim(),
        status: body.status || 'OPEN',
        created_by: adminUser?.name || adminUser?.email || 'HR',
      },
    });
    await this.logAudit(adminUser, 'HR_JOB_CREATED', null, { jobId: created.id, title: created.title });
    return { status: 'success', data: created };
  }

  async addJobApplicant(jobId: string, body: any, adminUser: any) {
    const job = await this.prisma.hrJobOpening.findUnique({ where: { id: jobId } });
    if (!job) throw new NotFoundException('Job opening not found.');
    if (!body.fullName?.trim() || !body.email?.trim()) {
      throw new BadRequestException('Applicant name and email are required.');
    }
    const created = await this.prisma.hrJobApplicant.create({
      data: {
        job_id: jobId,
        full_name: body.fullName.trim(),
        email: body.email.trim().toLowerCase(),
        phone: body.phone?.trim() || null,
        stage: body.stage || 'APPLIED',
        cv_attachment: body.cvAttachment || null,
        interview_notes: body.interviewNotes?.trim() || null,
      },
    });
    await this.logAudit(adminUser, 'HR_APPLICANT_ADDED', created.email, { jobId, applicantId: created.id });
    return { status: 'success', data: created };
  }

  async updateApplicantStage(
    applicantId: string,
    body: { stage: string; interviewNotes?: string },
    adminUser: any,
  ) {
    const validStages = ['APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED'];
    if (!validStages.includes(body.stage)) {
      throw new BadRequestException(`Invalid stage: ${body.stage}`);
    }
    const applicant = await this.prisma.hrJobApplicant.findUnique({
      where: { id: applicantId },
      include: { job: true },
    });
    if (!applicant) throw new NotFoundException('Applicant not found.');

    let hiredEmployeeId = applicant.hired_employee_id;
    if (body.stage === 'HIRED' && !hiredEmployeeId) {
      const existingEmp = await this.prisma.hrEmployee.findUnique({
        where: { work_email: applicant.email.toLowerCase() },
      });
      if (existingEmp) {
        hiredEmployeeId = existingEmp.id;
      } else {
        const emp = await this.prisma.hrEmployee.create({
          data: {
            employee_code: `DT-EMP-${Math.floor(1000 + Math.random() * 9000)}`,
            full_name: applicant.full_name,
            work_email: applicant.email.toLowerCase(),
            phone: applicant.phone,
            department_id: applicant.job.department_id,
            department_name: applicant.job.department_name,
            job_title: applicant.job.title,
            employment_type: applicant.job.employment_type,
            status: 'ACTIVE',
            start_date: new Date(),
            documents: applicant.cv_attachment ? [applicant.cv_attachment] : [],
          },
        });
        hiredEmployeeId = emp.id;
      }
    }

    const updated = await this.prisma.hrJobApplicant.update({
      where: { id: applicantId },
      data: {
        stage: body.stage,
        ...(body.interviewNotes !== undefined ? { interview_notes: body.interviewNotes } : {}),
        hired_employee_id: hiredEmployeeId,
      },
    });

    await this.logAudit(adminUser, 'HR_APPLICANT_STAGE_UPDATED', applicant.email, {
      applicantId,
      stage: body.stage,
      hiredEmployeeId,
    });
    return { status: 'success', data: updated };
  }

  // ==========================================
  // WORKSPACE SETTINGS (HR)
  // ==========================================
  async getSettings() {
    const settings = await this.ensureDefaults();
    const [departments, jobTitles, jobGrades, leaveTypes, holidays] = await Promise.all([
      this.prisma.hrDepartment.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.hrJobTitle.findMany({ include: { department: true }, orderBy: { title: 'asc' } }),
      this.prisma.hrJobGrade.findMany({ orderBy: { min_salary: 'asc' } }),
      this.prisma.hrLeaveType.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.hrPublicHoliday.findMany({ orderBy: { holiday_date: 'asc' } }),
    ]);
    return {
      status: 'success',
      data: { settings, departments, jobTitles, jobGrades, leaveTypes, holidays },
    };
  }

  async updateSettings(body: any, adminUser: any) {
    await this.ensureDefaults();
    const updated = await this.prisma.hrSettings.update({
      where: { id: 'default' },
      data: {
        ...(Array.isArray(body.workingDays) ? { working_days: body.workingDays } : {}),
        ...(body.workStartTime ? { work_start_time: body.workStartTime } : {}),
        ...(body.workEndTime ? { work_end_time: body.workEndTime } : {}),
        ...(body.timezone ? { timezone: body.timezone } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_SETTINGS_UPDATED', null, body);
    return { status: 'success', data: updated };
  }

  async createDepartment(body: { name: string; description?: string }, adminUser: any) {
    if (!body.name?.trim()) throw new BadRequestException('Department name is required.');
    const created = await this.prisma.hrDepartment.create({
      data: { name: body.name.trim(), description: body.description?.trim() || null },
    });
    await this.logAudit(adminUser, 'HR_DEPARTMENT_CREATED', null, { name: created.name });
    return { status: 'success', data: created };
  }

  async createJobTitle(body: { title: string; departmentId?: string }, adminUser: any) {
    if (!body.title?.trim()) throw new BadRequestException('Job title is required.');
    const created = await this.prisma.hrJobTitle.create({
      data: { title: body.title.trim(), department_id: body.departmentId || null },
    });
    await this.logAudit(adminUser, 'HR_JOB_TITLE_CREATED', null, { title: created.title });
    return { status: 'success', data: created };
  }

  async upsertLeaveType(
    body: { id?: string; name: string; code: string; daysPerYear: number; isPaid?: boolean },
    adminUser: any,
  ) {
    if (!body.name?.trim() || !body.code?.trim()) {
      throw new BadRequestException('Leave type name and code are required.');
    }
    const cleanCode = body.code.trim().toUpperCase();
    const record = body.id
      ? await this.prisma.hrLeaveType.update({
          where: { id: body.id },
          data: {
            name: body.name.trim(),
            code: cleanCode,
            days_per_year: Number(body.daysPerYear) || 0,
            is_paid: body.isPaid !== false,
          },
        })
      : await this.prisma.hrLeaveType.create({
          data: {
            name: body.name.trim(),
            code: cleanCode,
            days_per_year: Number(body.daysPerYear) || 0,
            is_paid: body.isPaid !== false,
          },
        });
    await this.logAudit(adminUser, 'HR_LEAVE_TYPE_SAVED', null, { name: record.name, days: record.days_per_year });
    return { status: 'success', data: record };
  }

  async createHoliday(body: { name: string; holidayDate: string }, adminUser: any) {
    if (!body.name?.trim() || !body.holidayDate) {
      throw new BadRequestException('Holiday name and date are required.');
    }
    const created = await this.prisma.hrPublicHoliday.create({
      data: {
        name: body.name.trim(),
        holiday_date: new Date(`${body.holidayDate.slice(0, 10)}T00:00:00.000Z`),
      },
    });
    await this.logAudit(adminUser, 'HR_HOLIDAY_CREATED', null, { name: created.name, date: body.holidayDate });
    return { status: 'success', data: created };
  }

  async deleteHoliday(id: string, adminUser: any) {
    await this.prisma.hrPublicHoliday.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_HOLIDAY_DELETED', null, { holidayId: id });
    return { status: 'success' };
  }

  async updateHoliday(id: string, body: { name?: string; holidayDate?: string }, adminUser: any) {
    const existing = await this.prisma.hrPublicHoliday.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Holiday not found.');
    const updated = await this.prisma.hrPublicHoliday.update({
      where: { id },
      data: {
        ...(body.name?.trim() ? { name: body.name.trim() } : {}),
        ...(body.holidayDate ? { holiday_date: new Date(`${body.holidayDate.slice(0, 10)}T00:00:00.000Z`) } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_HOLIDAY_UPDATED', null, { holidayId: id, name: updated.name });
    return { status: 'success', data: updated };
  }

  async updateDepartment(id: string, body: { name?: string; description?: string }, adminUser: any) {
    const existing = await this.prisma.hrDepartment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Department not found.');
    const updated = await this.prisma.hrDepartment.update({
      where: { id },
      data: {
        ...(body.name?.trim() ? { name: body.name.trim() } : {}),
        ...(body.description !== undefined ? { description: body.description?.trim() || null } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_DEPARTMENT_UPDATED', null, { departmentId: id, name: updated.name });
    return { status: 'success', data: updated };
  }

  async deleteDepartment(id: string, adminUser: any) {
    const existing = await this.prisma.hrDepartment.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } },
    });
    if (!existing) throw new NotFoundException('Department not found.');
    if (existing._count.employees > 0) {
      throw new BadRequestException(`Cannot delete department with ${existing._count.employees} assigned employee(s).`);
    }
    await this.prisma.hrDepartment.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_DEPARTMENT_DELETED', null, { departmentId: id, name: existing.name });
    return { status: 'success' };
  }

  async updateJobTitle(id: string, body: { title?: string; departmentId?: string }, adminUser: any) {
    const existing = await this.prisma.hrJobTitle.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Job title not found.');
    const updated = await this.prisma.hrJobTitle.update({
      where: { id },
      data: {
        ...(body.title?.trim() ? { title: body.title.trim() } : {}),
        ...(body.departmentId !== undefined ? { department_id: body.departmentId || null } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_JOB_TITLE_UPDATED', null, { jobTitleId: id, title: updated.title });
    return { status: 'success', data: updated };
  }

  async deleteJobTitle(id: string, adminUser: any) {
    const existing = await this.prisma.hrJobTitle.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Job title not found.');
    await this.prisma.hrJobTitle.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_JOB_TITLE_DELETED', null, { jobTitleId: id, title: existing.title });
    return { status: 'success' };
  }

  async deleteLeaveType(id: string, adminUser: any) {
    const existing = await this.prisma.hrLeaveType.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Leave type not found.');
    const reqCount = await this.prisma.hrLeaveRequest.count({ where: { leave_type_id: id } });
    if (reqCount > 0) {
      throw new BadRequestException('Cannot delete a leave type that has leave requests.');
    }
    await this.prisma.hrLeaveType.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_LEAVE_TYPE_DELETED', null, { leaveTypeId: id, name: existing.name });
    return { status: 'success' };
  }

  async updatePolicy(id: string, body: any, adminUser: any) {
    const existing = await this.prisma.hrPolicy.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Policy not found.');
    const updated = await this.prisma.hrPolicy.update({
      where: { id },
      data: {
        ...(body.title?.trim() ? { title: body.title.trim() } : {}),
        ...(body.version?.trim() ? { version: body.version.trim() } : {}),
        ...(body.effectiveDate ? { effective_date: new Date(`${body.effectiveDate.slice(0, 10)}T00:00:00.000Z`) } : {}),
        ...(body.description !== undefined ? { description: body.description?.trim() || null } : {}),
        ...(body.requiresAck !== undefined ? { requires_ack: Boolean(body.requiresAck) } : {}),
        ...(body.fileUrl !== undefined ? { file_url: body.fileUrl } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_POLICY_UPDATED', null, { policyId: id, title: updated.title });
    return { status: 'success', data: updated };
  }

  async updateJobOpening(id: string, body: any, adminUser: any) {
    const existing = await this.prisma.hrJobOpening.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Job opening not found.');
    const updated = await this.prisma.hrJobOpening.update({
      where: { id },
      data: {
        ...(body.title?.trim() ? { title: body.title.trim() } : {}),
        ...(body.departmentName !== undefined ? { department_name: body.departmentName?.trim() || null } : {}),
        ...(body.location !== undefined ? { location: body.location?.trim() || null } : {}),
        ...(body.employmentType ? { employment_type: body.employmentType } : {}),
        ...(body.description !== undefined ? { description: body.description?.trim() || null } : {}),
        ...(body.status ? { status: body.status } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_JOB_UPDATED', null, { jobId: id, title: updated.title });
    return { status: 'success', data: updated };
  }

  async deleteJobOpening(id: string, adminUser: any) {
    const existing = await this.prisma.hrJobOpening.findUnique({
      where: { id },
      include: { _count: { select: { applicants: true } } },
    });
    if (!existing) throw new NotFoundException('Job opening not found.');
    if (existing._count.applicants > 0) {
      const closed = await this.prisma.hrJobOpening.update({ where: { id }, data: { status: 'CLOSED' } });
      await this.logAudit(adminUser, 'HR_JOB_CLOSED', null, { jobId: id, title: existing.title });
      return { status: 'success', data: closed, archived: true };
    }
    await this.prisma.hrJobOpening.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_JOB_DELETED', null, { jobId: id, title: existing.title });
    return { status: 'success' };
  }

  async updateApplicant(id: string, body: any, adminUser: any) {
    const existing = await this.prisma.hrJobApplicant.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Applicant not found.');
    const updated = await this.prisma.hrJobApplicant.update({
      where: { id },
      data: {
        ...(body.fullName?.trim() ? { full_name: body.fullName.trim() } : {}),
        ...(body.email?.trim() ? { email: body.email.trim().toLowerCase() } : {}),
        ...(body.phone !== undefined ? { phone: body.phone?.trim() || null } : {}),
        ...(body.interviewNotes !== undefined ? { interview_notes: body.interviewNotes?.trim() || null } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_APPLICANT_UPDATED', updated.email, { applicantId: id });
    return { status: 'success', data: updated };
  }

  async deleteApplicant(id: string, adminUser: any) {
    const existing = await this.prisma.hrJobApplicant.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Applicant not found.');
    if (existing.hired_employee_id) {
      throw new BadRequestException('Cannot delete a hired applicant linked to an employee profile.');
    }
    await this.prisma.hrJobApplicant.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_APPLICANT_DELETED', existing.email, { applicantId: id });
    return { status: 'success' };
  }

  async addChecklistTask(checklistId: string, body: { title: string; ownerName?: string; dueDate?: string }, adminUser: any) {
    if (!body.title?.trim()) throw new BadRequestException('Task title is required.');
    const created = await this.prisma.hrChecklistTask.create({
      data: {
        checklist_id: checklistId,
        title: body.title.trim(),
        owner_name: body.ownerName?.trim() || null,
        due_date: body.dueDate ? new Date(`${body.dueDate.slice(0, 10)}T00:00:00.000Z`) : null,
      },
    });
    await this.logAudit(adminUser, 'HR_CHECKLIST_TASK_ADDED', null, { checklistId, taskId: created.id });
    return { status: 'success', data: created };
  }

  async deleteChecklistTask(taskId: string, adminUser: any) {
    const existing = await this.prisma.hrChecklistTask.findUnique({ where: { id: taskId } });
    if (!existing) throw new NotFoundException('Checklist task not found.');
    await this.prisma.hrChecklistTask.delete({ where: { id: taskId } });
    await this.logAudit(adminUser, 'HR_CHECKLIST_TASK_DELETED', null, { taskId });
    return { status: 'success' };
  }

  async deleteChecklist(id: string, adminUser: any) {
    const existing = await this.prisma.hrChecklist.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Checklist not found.');
    await this.prisma.$transaction([
      this.prisma.hrChecklistTask.deleteMany({ where: { checklist_id: id } }),
      this.prisma.hrChecklist.delete({ where: { id } }),
    ]);
    await this.logAudit(adminUser, 'HR_CHECKLIST_DELETED', null, { checklistId: id });
    return { status: 'success' };
  }

  async deleteDocumentRequest(id: string, adminUser: any) {
    const existing = await this.prisma.hrDocumentRequest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Document request not found.');
    await this.prisma.hrDocumentRequest.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_DOC_REQUEST_DELETED', null, { docRequestId: id });
    return { status: 'success' };
  }

  async createJobGrade(body: { name: string; minSalary?: number; maxSalary?: number; currency?: string }, adminUser: any) {
    if (!body.name?.trim()) throw new BadRequestException('Job grade name is required.');
    const created = await this.prisma.hrJobGrade.create({
      data: {
        name: body.name.trim(),
        currency: body.currency || 'GHS',
        min_salary: Number(body.minSalary) || 0,
        max_salary: Number(body.maxSalary) || 0,
      },
    });
    await this.logAudit(adminUser, 'HR_JOB_GRADE_CREATED', null, { id: created.id, name: created.name });
    return { status: 'success', data: created };
  }

  async updateJobGrade(id: string, body: { name?: string; minSalary?: number; maxSalary?: number }, adminUser: any) {
    const updated = await this.prisma.hrJobGrade.update({
      where: { id },
      data: {
        ...(body.name?.trim() ? { name: body.name.trim() } : {}),
        ...(body.minSalary !== undefined ? { min_salary: Number(body.minSalary) || 0 } : {}),
        ...(body.maxSalary !== undefined ? { max_salary: Number(body.maxSalary) || 0 } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_JOB_GRADE_UPDATED', null, { id, name: updated.name });
    return { status: 'success', data: updated };
  }

  async deleteJobGrade(id: string, adminUser: any) {
    const count = await this.prisma.hrEmployee.count({ where: { job_grade_id: id } });
    if (count > 0) {
      throw new BadRequestException(`Cannot delete job grade assigned to ${count} employee(s).`);
    }
    await this.prisma.hrJobGrade.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_JOB_GRADE_DELETED', null, { id });
    return { status: 'success' };
  }
}
