import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { sendResendEmail } from '../common/utils/resend.util';

const DEFAULT_CATEGORIES = [
  'SOP / Guide',
  'Training',
  'Exam preparation',
  'Policies & forms',
  'Other',
];

function getDatePartsInTz(date: Date, timeZone = 'Africa/Accra') {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = fmt.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);
  const weekday = String(map.weekday || '').toUpperCase().slice(0, 3);
  return { dateStr, hour, minute, totalMinutesOfDay: hour * 60 + minute, weekday };
}

function parseHHMM(val: string | null | undefined, fallbackMinutes: number): number {
  const m = String(val || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMinutes;
  return Number(m[1]) * 60 + Number(m[2]);
}

function validateHttpUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestException(`Invalid URL: ${trimmed}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestException('Only http:// and https:// links are allowed.');
  }
  return parsed.toString();
}

@Injectable()
export class HrAttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  private async logAudit(adminUser: any, action: string, targetEmail?: string | null, details?: any) {
    try {
      await this.prisma.adminAuditLog.create({
        data: {
          actor_id: adminUser?.id || 'system',
          actor_email: adminUser?.email || 'system',
          action,
          target_email: targetEmail || null,
          details: details || {},
        },
      });
    } catch {
      // Never block main flow on audit write failure
    }
  }

  private async resolveEmployeeForUser(adminUser: any) {
    const userId = adminUser?.id;
    const email = String(adminUser?.email || '').trim().toLowerCase();
    let emp = userId
      ? await this.prisma.hrEmployee.findFirst({ where: { user_id: userId } })
      : null;
    if (!emp && email) {
      emp = await this.prisma.hrEmployee.findFirst({
        where: { work_email: { equals: email, mode: 'insensitive' } },
      });
    }
    return emp;
  }

  private async notifyStaff(
    recipient: { userId?: string | null; email: string },
    title: string,
    message: string,
    link: string,
    entityType: string,
    entityId: string,
    emailSubject?: string,
    emailHtml?: string,
  ) {
    const cleanEmail = String(recipient.email || '').trim().toLowerCase();
    if (!cleanEmail) return;
    await this.prisma.adminNotification.create({
      data: {
        recipient_user_id: recipient.userId || null,
        recipient_email: cleanEmail,
        title,
        message,
        link,
        entity_type: entityType,
        entity_id: entityId,
      },
    });
    if (emailSubject && emailHtml) {
      await sendResendEmail({
        to: cleanEmail,
        subject: emailSubject,
        html: emailHtml,
      }).catch(() => null);
    }
  }

  // ==========================================
  // KNOWLEDGE HUB: CATEGORIES, SECTIONS, LINKS, ASSIGNMENTS
  // ==========================================
  async listCategories() {
    let cats = await this.prisma.hrKnowledgeCategory.findMany({
      where: { is_active: true },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
    });
    if (cats.length === 0) {
      for (let i = 0; i < DEFAULT_CATEGORIES.length; i++) {
        await this.prisma.hrKnowledgeCategory.upsert({
          where: { name: DEFAULT_CATEGORIES[i] },
          update: {},
          create: { name: DEFAULT_CATEGORIES[i], sort_order: i + 1 },
        });
      }
      cats = await this.prisma.hrKnowledgeCategory.findMany({
        where: { is_active: true },
        orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
      });
    }
    return { status: 'success', data: cats };
  }

  async createCategory(body: { name: string }, adminUser: any) {
    const name = String(body.name || '').trim();
    if (!name) throw new BadRequestException('Category name is required.');
    const existing = await this.prisma.hrKnowledgeCategory.findUnique({ where: { name } });
    if (existing) {
      if (!existing.is_active) {
        const reactivated = await this.prisma.hrKnowledgeCategory.update({
          where: { id: existing.id },
          data: { is_active: true },
        });
        return { status: 'success', data: reactivated };
      }
      throw new BadRequestException('Category already exists.');
    }
    const maxOrder = await this.prisma.hrKnowledgeCategory.count();
    const created = await this.prisma.hrKnowledgeCategory.create({
      data: { name, sort_order: maxOrder + 1 },
    });
    await this.logAudit(adminUser, 'HR_KNOWLEDGE_CATEGORY_CREATED', null, { id: created.id, name });
    return { status: 'success', data: created };
  }

  async updateCategory(id: string, body: { name: string }, adminUser: any) {
    const name = String(body.name || '').trim();
    if (!name) throw new BadRequestException('Category name is required.');
    const existing = await this.prisma.hrKnowledgeCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found.');
    const updated = await this.prisma.$transaction(async (tx) => {
      const cat = await tx.hrKnowledgeCategory.update({ where: { id }, data: { name } });
      if (existing.name !== name) {
        await tx.hrKnowledgeArticle.updateMany({
          where: { category: existing.name },
          data: { category: name },
        });
      }
      return cat;
    });
    await this.logAudit(adminUser, 'HR_KNOWLEDGE_CATEGORY_UPDATED', null, { id, oldName: existing.name, name });
    return { status: 'success', data: updated };
  }

  async deleteCategory(id: string, adminUser: any) {
    const existing = await this.prisma.hrKnowledgeCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found.');
    const inUse = await this.prisma.hrKnowledgeArticle.count({ where: { category: existing.name } });
    if (inUse > 0) {
      throw new BadRequestException(
        `Cannot delete category "${existing.name}" because ${inUse} article(s) use it. Rename it or move those articles first.`,
      );
    }
    await this.prisma.hrKnowledgeCategory.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_KNOWLEDGE_CATEGORY_DELETED', null, { id, name: existing.name });
    return { status: 'success' };
  }

  async listSections(includeInactive = false) {
    const sections = await this.prisma.hrKnowledgeSection.findMany({
      where: includeInactive ? {} : { is_active: true },
      include: {
        articles: {
          where: includeInactive ? {} : { is_published: true },
          orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
          select: { id: true, title: true, category: true, is_published: true },
        },
        _count: { select: { assignments: true } },
      },
      orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
    });
    return { status: 'success', data: sections };
  }

  async createSection(body: { title: string; description?: string; sortOrder?: number }, adminUser: any) {
    const title = String(body.title || '').trim();
    if (!title) throw new BadRequestException('Section title is required.');
    const count = await this.prisma.hrKnowledgeSection.count();
    const created = await this.prisma.hrKnowledgeSection.create({
      data: {
        title,
        description: body.description?.trim() || null,
        sort_order: body.sortOrder ?? count + 1,
        created_by: adminUser?.name || adminUser?.email || 'HR',
      },
    });
    await this.logAudit(adminUser, 'HR_KNOWLEDGE_SECTION_CREATED', null, { id: created.id, title });
    return { status: 'success', data: created };
  }

  async updateSection(id: string, body: { title?: string; description?: string; sortOrder?: number; isActive?: boolean }, adminUser: any) {
    const existing = await this.prisma.hrKnowledgeSection.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Training section not found.');
    const updated = await this.prisma.hrKnowledgeSection.update({
      where: { id },
      data: {
        title: body.title !== undefined ? body.title.trim() : existing.title,
        description: body.description !== undefined ? body.description.trim() || null : existing.description,
        sort_order: body.sortOrder !== undefined ? Number(body.sortOrder) : existing.sort_order,
        is_active: body.isActive !== undefined ? Boolean(body.isActive) : existing.is_active,
      },
    });
    await this.logAudit(adminUser, 'HR_KNOWLEDGE_SECTION_UPDATED', null, { id });
    return { status: 'success', data: updated };
  }

  async deleteOrArchiveSection(id: string, adminUser: any) {
    const existing = await this.prisma.hrKnowledgeSection.findUnique({
      where: { id },
      include: {
        articles: { select: { id: true, _count: { select: { assignments: true } } } },
        _count: { select: { assignments: true } },
      },
    });
    if (!existing) throw new NotFoundException('Training section not found.');
    const hasHistory =
      existing._count.assignments > 0 ||
      existing.articles.some((a) => a._count.assignments > 0);
    if (hasHistory) {
      const archived = await this.prisma.hrKnowledgeSection.update({
        where: { id },
        data: { is_active: false },
      });
      await this.logAudit(adminUser, 'HR_KNOWLEDGE_SECTION_ARCHIVED', null, { id, title: existing.title });
      return { status: 'success', archived: true, data: archived };
    }
    await this.prisma.hrKnowledgeSection.delete({ where: { id } });
    await this.logAudit(adminUser, 'HR_KNOWLEDGE_SECTION_DELETED', null, { id, title: existing.title });
    return { status: 'success', archived: false };
  }

  sanitizeLinks(rawLinks: any): { id: string; title: string; url: string; type: string }[] {
    if (!Array.isArray(rawLinks)) return [];
    const allowedTypes = new Set(['YouTube', 'Video', 'Website', 'Google Drive', 'PDF', 'Other']);
    return rawLinks
      .filter((l) => l && (l.title?.trim() || l.url?.trim()))
      .map((l, idx) => {
        if (!l.title?.trim() || !l.url?.trim()) {
          throw new BadRequestException(`Link row ${idx + 1} requires both title and URL.`);
        }
        return {
          id: String(l.id || `lnk-${Date.now()}-${idx}`),
          title: String(l.title).trim(),
          url: validateHttpUrl(l.url),
          type: allowedTypes.has(l.type) ? l.type : 'Website',
        };
      });
  }

  async assignTraining(
    body: {
      articleId?: string;
      sectionId?: string;
      employeeIds?: string[];
      departmentId?: string;
      dueDate?: string;
    },
    adminUser: any,
  ) {
    let articleIds: string[] = [];
    if (body.articleId) {
      articleIds = [body.articleId];
    } else if (body.sectionId) {
      const arts = await this.prisma.hrKnowledgeArticle.findMany({
        where: { section_id: body.sectionId, is_published: true },
        select: { id: true },
      });
      articleIds = arts.map((a) => a.id);
    }
    if (articleIds.length === 0) {
      throw new BadRequestException('Select an article or a training section with published articles.');
    }

    let employees: any[] = [];
    if (Array.isArray(body.employeeIds) && body.employeeIds.length > 0) {
      employees = await this.prisma.hrEmployee.findMany({
        where: { id: { in: body.employeeIds }, status: { not: 'LEFT' } },
      });
    } else if (body.departmentId) {
      employees = await this.prisma.hrEmployee.findMany({
        where: { department_id: body.departmentId, status: { not: 'LEFT' } },
      });
    }
    if (employees.length === 0) {
      throw new BadRequestException('Select at least one active employee or department.');
    }

    const articles = await this.prisma.hrKnowledgeArticle.findMany({
      where: { id: { in: articleIds } },
      select: { id: true, title: true, section_id: true },
    });
    const due = body.dueDate ? new Date(`${body.dueDate.slice(0, 10)}T00:00:00.000Z`) : null;
    const dueLabel = body.dueDate ? body.dueDate.slice(0, 10) : 'No fixed due date';
    const actor = adminUser?.name || adminUser?.email || 'HR';

    let assignedCount = 0;
    const unlinkedWarnings: string[] = [];

    for (const emp of employees) {
      const user = emp.user_id
        ? await this.prisma.user.findUnique({ where: { id: emp.user_id }, select: { id: true, email: true } })
        : await this.prisma.user.findFirst({
            where: { email: { equals: emp.work_email, mode: 'insensitive' } },
            select: { id: true, email: true },
          });
      if (!user) unlinkedWarnings.push(`${emp.full_name} (${emp.work_email})`);

      for (const art of articles) {
        await this.prisma.hrKnowledgeAssignment.upsert({
          where: { employee_id_article_id: { employee_id: emp.id, article_id: art.id } },
          update: {
            due_date: due,
            assigned_by: actor,
            notified_at: new Date(),
            section_id: art.section_id || body.sectionId || null,
          },
          create: {
            employee_id: emp.id,
            article_id: art.id,
            section_id: art.section_id || body.sectionId || null,
            due_date: due,
            assigned_by: actor,
            notified_at: new Date(),
          },
        });
        assignedCount += 1;
      }

      const titleList = articles.map((a) => a.title).join(', ');
      await this.notifyStaff(
        { userId: user?.id || null, email: emp.work_email },
        `Training Assigned: ${articles.length === 1 ? articles[0].title : `${articles.length} modules`}`,
        `You have been assigned training (${titleList}). Due: ${dueLabel}. Open My HR > My Training to complete it.`,
        '/hr/me',
        'HR_TRAINING_ASSIGNMENT',
        articles[0].id,
        `New Training Assigned — Dellics HR`,
        `<p>Hello ${emp.full_name},</p><p>You have been assigned training in the Knowledge Hub:</p><p><strong>${titleList}</strong></p><p><strong>Due date:</strong> ${dueLabel}</p><p>Please log in to the Admin Portal and open <strong>People &amp; HR &gt; My HR &gt; My Training</strong> to study and mark it as completed.</p>`,
      );
    }

    await this.logAudit(adminUser, 'HR_TRAINING_ASSIGNED', null, {
      articleIds,
      employeeCount: employees.length,
      dueDate: body.dueDate || null,
    });

    return {
      status: 'success',
      data: { assignedCount, employeesCount: employees.length, unlinkedWarnings },
    };
  }

  async getTrainingProgress(articleId?: string, sectionId?: string) {
    const where: any = {};
    if (articleId) where.article_id = articleId;
    if (sectionId) where.section_id = sectionId;
    const rows = await this.prisma.hrKnowledgeAssignment.findMany({
      where,
      include: {
        employee: { select: { id: true, full_name: true, work_email: true, department_name: true } },
        article: { select: { id: true, title: true, category: true } },
        section: { select: { id: true, title: true } },
      },
      orderBy: [{ completed_at: 'desc' }, { created_at: 'desc' }],
    });
    return { status: 'success', data: rows };
  }

  async getMyTraining(adminUser: any) {
    const emp = await this.resolveEmployeeForUser(adminUser);
    const [articles, sections, assignments] = await Promise.all([
      this.prisma.hrKnowledgeArticle.findMany({
        where: { is_published: true },
        include: { section: { select: { id: true, title: true, is_active: true } } },
        orderBy: [{ sort_order: 'asc' }, { updated_at: 'desc' }],
      }),
      this.prisma.hrKnowledgeSection.findMany({
        where: { is_active: true },
        orderBy: [{ sort_order: 'asc' }],
      }),
      emp
        ? this.prisma.hrKnowledgeAssignment.findMany({
            where: { employee_id: emp.id },
            include: {
              article: {
                include: { section: { select: { id: true, title: true } } },
              },
            },
            orderBy: [{ completed_at: 'asc' }, { due_date: 'asc' }],
          })
        : Promise.resolve([]),
    ]);

    return {
      status: 'success',
      data: {
        employeeId: emp?.id || null,
        assignments,
        sections,
        articles,
      },
    };
  }

  async markTrainingCompleted(articleId: string, adminUser: any) {
    const emp = await this.resolveEmployeeForUser(adminUser);
    if (!emp) {
      throw new BadRequestException('Your admin account is not linked to an HR employee profile yet.');
    }
    const art = await this.prisma.hrKnowledgeArticle.findUnique({ where: { id: articleId } });
    if (!art) throw new NotFoundException('Training article not found.');

    const record = await this.prisma.hrKnowledgeAssignment.upsert({
      where: { employee_id_article_id: { employee_id: emp.id, article_id: articleId } },
      update: { completed_at: new Date(), section_id: art.section_id || null },
      create: {
        employee_id: emp.id,
        article_id: articleId,
        section_id: art.section_id || null,
        assigned_by: 'Self-completed',
        completed_at: new Date(),
      },
    });
    await this.logAudit(adminUser, 'HR_TRAINING_COMPLETED', emp.work_email, { articleId, title: art.title });
    return { status: 'success', data: record };
  }

  // ==========================================
  // ATTENDANCE: CLOCK IN / CLOCK OUT / REPORTS
  // ==========================================
  private async getHrSettingsAndPolicyContext() {
    let settings = await this.prisma.hrSettings.findUnique({ where: { id: 'default' } });
    if (!settings) {
      settings = await this.prisma.hrSettings.create({ data: { id: 'default' } });
    }
    const workingDays: string[] = Array.isArray(settings.working_days)
      ? (settings.working_days as string[]).map((d) => String(d).toUpperCase().slice(0, 3))
      : ['MON', 'TUE', 'WED', 'THU', 'FRI'];
    return {
      settings,
      workingDays,
      timezone: settings.timezone || 'Africa/Accra',
      startMinutes: parseHHMM(settings.work_start_time, 8 * 60 + 30),
      endMinutes: parseHHMM(settings.work_end_time, 17 * 60),
    };
  }

  async getMyAttendance(adminUser: any) {
    const emp = await this.resolveEmployeeForUser(adminUser);
    const ctx = await this.getHrSettingsAndPolicyContext();
    const now = new Date();
    const nowParts = getDatePartsInTz(now, ctx.timezone);
    const todayDate = new Date(`${nowParts.dateStr}T00:00:00.000Z`);

    if (!emp) {
      return {
        status: 'success',
        data: {
          employeeLinked: false,
          todayDate: nowParts.dateStr,
          settings: ctx.settings,
          todayRecord: null,
          history: [],
        },
      };
    }

    const [todayRecord, history, holiday, approvedLeave] = await Promise.all([
      this.prisma.hrAttendanceRecord.findUnique({
        where: { employee_id_work_date: { employee_id: emp.id, work_date: todayDate } },
      }),
      this.prisma.hrAttendanceRecord.findMany({
        where: { employee_id: emp.id },
        orderBy: { work_date: 'desc' },
        take: 31,
      }),
      this.prisma.hrPublicHoliday.findFirst({ where: { holiday_date: todayDate } }),
      this.prisma.hrLeaveRequest.findFirst({
        where: {
          employee_id: emp.id,
          status: 'APPROVED',
          start_date: { lte: todayDate },
          end_date: { gte: todayDate },
        },
      }),
    ]);

    return {
      status: 'success',
      data: {
        employeeLinked: true,
        employeeId: emp.id,
        todayDate: nowParts.dateStr,
        isWorkingDay: ctx.workingDays.includes(nowParts.weekday),
        isHoliday: Boolean(holiday),
        holidayName: holiday?.name || null,
        isOnLeave: Boolean(approvedLeave),
        settings: ctx.settings,
        todayRecord,
        history,
      },
    };
  }

  async clockIn(adminUser: any, meta: { deviceInfo?: string; ipAddress?: string }) {
    const emp = await this.resolveEmployeeForUser(adminUser);
    if (!emp) {
      throw new BadRequestException('Your admin login is not linked to an HR employee profile. Contact HR.');
    }
    const ctx = await this.getHrSettingsAndPolicyContext();
    const now = new Date();
    const nowParts = getDatePartsInTz(now, ctx.timezone);
    const workDate = new Date(`${nowParts.dateStr}T00:00:00.000Z`);

    const existing = await this.prisma.hrAttendanceRecord.findUnique({
      where: { employee_id_work_date: { employee_id: emp.id, work_date: workDate } },
    });
    if (existing?.clock_in_at) {
      throw new BadRequestException('You have already clocked in for today.');
    }

    const status = nowParts.totalMinutesOfDay > ctx.startMinutes ? 'LATE' : 'ON_TIME';
    const record = await this.prisma.hrAttendanceRecord.upsert({
      where: { employee_id_work_date: { employee_id: emp.id, work_date: workDate } },
      update: {
        clock_in_at: now,
        status,
        device_info: meta.deviceInfo?.slice(0, 220) || null,
        ip_address: meta.ipAddress?.slice(0, 80) || null,
      },
      create: {
        employee_id: emp.id,
        work_date: workDate,
        clock_in_at: now,
        status,
        device_info: meta.deviceInfo?.slice(0, 220) || null,
        ip_address: meta.ipAddress?.slice(0, 80) || null,
      },
    });
    await this.logAudit(adminUser, 'HR_ATTENDANCE_CLOCK_IN', emp.work_email, {
      workDate: nowParts.dateStr,
      status,
    });
    return { status: 'success', data: record };
  }

  async clockOut(adminUser: any) {
    const emp = await this.resolveEmployeeForUser(adminUser);
    if (!emp) {
      throw new BadRequestException('Your admin login is not linked to an HR employee profile. Contact HR.');
    }
    const ctx = await this.getHrSettingsAndPolicyContext();
    const now = new Date();
    const nowParts = getDatePartsInTz(now, ctx.timezone);
    const workDate = new Date(`${nowParts.dateStr}T00:00:00.000Z`);

    const existing = await this.prisma.hrAttendanceRecord.findUnique({
      where: { employee_id_work_date: { employee_id: emp.id, work_date: workDate } },
    });
    if (!existing || !existing.clock_in_at) {
      throw new BadRequestException('You have not clocked in yet today.');
    }
    if (existing.clock_out_at) {
      throw new BadRequestException('You have already clocked out for today.');
    }

    const totalMinutes = Math.max(
      0,
      Math.round((now.getTime() - new Date(existing.clock_in_at).getTime()) / 60000),
    );
    const status =
      nowParts.totalMinutesOfDay < ctx.endMinutes && existing.status === 'ON_TIME'
        ? 'LEFT_EARLY'
        : existing.status;

    const updated = await this.prisma.hrAttendanceRecord.update({
      where: { id: existing.id },
      data: {
        clock_out_at: now,
        total_minutes: totalMinutes,
        status,
      },
    });
    await this.logAudit(adminUser, 'HR_ATTENDANCE_CLOCK_OUT', emp.work_email, {
      workDate: nowParts.dateStr,
      totalMinutes,
      status,
    });
    return { status: 'success', data: updated };
  }

  async listAdminAttendance(query: {
    from?: string;
    to?: string;
    employeeId?: string;
    departmentId?: string;
  }) {
    const ctx = await this.getHrSettingsAndPolicyContext();
    const nowParts = getDatePartsInTz(new Date(), ctx.timezone);
    const todayStr = nowParts.dateStr;
    const toStr = query.to?.slice(0, 10) || todayStr;
    const fromDefaultDate = new Date(`${toStr}T00:00:00.000Z`);
    fromDefaultDate.setUTCDate(fromDefaultDate.getUTCDate() - 13);
    const fromStr = query.from?.slice(0, 10) || fromDefaultDate.toISOString().slice(0, 10);

    const fromDate = new Date(`${fromStr}T00:00:00.000Z`);
    const toDate = new Date(`${toStr}T00:00:00.000Z`);

    const [employees, dbRecords, holidays, approvedLeaves] = await Promise.all([
      this.prisma.hrEmployee.findMany({
        where: {
          status: { not: 'LEFT' },
          ...(query.employeeId ? { id: query.employeeId } : {}),
          ...(query.departmentId ? { department_id: query.departmentId } : {}),
        },
        orderBy: { full_name: 'asc' },
      }),
      this.prisma.hrAttendanceRecord.findMany({
        where: {
          work_date: { gte: fromDate, lte: toDate },
          ...(query.employeeId ? { employee_id: query.employeeId } : {}),
        },
      }),
      this.prisma.hrPublicHoliday.findMany({
        where: { holiday_date: { gte: fromDate, lte: toDate } },
      }),
      this.prisma.hrLeaveRequest.findMany({
        where: {
          status: 'APPROVED',
          start_date: { lte: toDate },
          end_date: { gte: fromDate },
        },
      }),
    ]);

    const holidayMap = new Map<string, string>();
    for (const h of holidays) {
      holidayMap.set(new Date(h.holiday_date).toISOString().slice(0, 10), h.name);
    }
    const recordMap = new Map<string, any>();
    for (const r of dbRecords) {
      const ds = new Date(r.work_date).toISOString().slice(0, 10);
      recordMap.set(`${r.employee_id}:${ds}`, r);
    }

    const dates: string[] = [];
    const cursor = new Date(fromDate);
    let safety = 0;
    while (cursor <= toDate && safety < 93) {
      dates.push(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      safety++;
    }

    const rows: any[] = [];
    const totalsMap = new Map<string, any>();
    for (const emp of employees) {
      totalsMap.set(emp.id, {
        employeeId: emp.id,
        fullName: emp.full_name,
        workEmail: emp.work_email,
        departmentName: emp.department_name || 'Unassigned',
        daysPresent: 0,
        daysLate: 0,
        daysLeftEarly: 0,
        daysAbsent: 0,
        daysOnLeave: 0,
        daysMissingClockOut: 0,
        totalMinutes: 0,
        totalHours: 0,
      });
    }

    for (const ds of dates) {
      if (ds > todayStr) continue;
      const dObj = new Date(`${ds}T00:00:00.000Z`);
      const wd = getDatePartsInTz(dObj, 'UTC').weekday;
      const isWorking = ctx.workingDays.includes(wd);
      const holidayName = holidayMap.get(ds);

      for (const emp of employees) {
        if (emp.start_date && new Date(emp.start_date).toISOString().slice(0, 10) > ds) {
          continue;
        }
        const rec = recordMap.get(`${emp.id}:${ds}`);
        const t = totalsMap.get(emp.id);

        if (rec) {
          rows.push({
            id: rec.id,
            employeeId: emp.id,
            fullName: emp.full_name,
            workEmail: emp.work_email,
            departmentName: emp.department_name || 'Unassigned',
            workDate: ds,
            clockInAt: rec.clock_in_at,
            clockOutAt: rec.clock_out_at,
            totalMinutes: rec.total_minutes,
            status: rec.status,
            deviceInfo: rec.device_info,
            ipAddress: rec.ip_address,
            originalClockInAt: rec.original_clock_in_at,
            originalClockOutAt: rec.original_clock_out_at,
            correctionReason: rec.correction_reason,
            correctedBy: rec.corrected_by,
            correctedAt: rec.corrected_at,
          });
          if (rec.clock_in_at) t.daysPresent += 1;
          if (rec.status === 'LATE') t.daysLate += 1;
          if (rec.status === 'LEFT_EARLY') t.daysLeftEarly += 1;
          if (rec.status === 'MISSING_CLOCK_OUT') t.daysMissingClockOut += 1;
          t.totalMinutes += Number(rec.total_minutes || 0);
          continue;
        }

        if (holidayName) {
          rows.push({
            id: null,
            employeeId: emp.id,
            fullName: emp.full_name,
            workEmail: emp.work_email,
            departmentName: emp.department_name || 'Unassigned',
            workDate: ds,
            clockInAt: null,
            clockOutAt: null,
            totalMinutes: 0,
            status: 'PUBLIC_HOLIDAY',
            note: holidayName,
          });
          continue;
        }

        const onLeave = approvedLeaves.find(
          (l) =>
            l.employee_id === emp.id &&
            new Date(l.start_date).toISOString().slice(0, 10) <= ds &&
            new Date(l.end_date).toISOString().slice(0, 10) >= ds,
        );
        if (onLeave) {
          t.daysOnLeave += 1;
          rows.push({
            id: null,
            employeeId: emp.id,
            fullName: emp.full_name,
            workEmail: emp.work_email,
            departmentName: emp.department_name || 'Unassigned',
            workDate: ds,
            clockInAt: null,
            clockOutAt: null,
            totalMinutes: 0,
            status: 'ON_LEAVE',
          });
          continue;
        }

        if (isWorking) {
          t.daysAbsent += 1;
          rows.push({
            id: null,
            employeeId: emp.id,
            fullName: emp.full_name,
            workEmail: emp.work_email,
            departmentName: emp.department_name || 'Unassigned',
            workDate: ds,
            clockInAt: null,
            clockOutAt: null,
            totalMinutes: 0,
            status: 'ABSENT',
          });
        }
      }
    }

    const totals = Array.from(totalsMap.values()).map((t) => ({
      ...t,
      totalHours: Number((t.totalMinutes / 60).toFixed(2)),
    }));

    const todayRows = rows.filter((r) => r.workDate === todayStr);
    const todaySummary = {
      date: todayStr,
      totalStaff: employees.length,
      clockedIn: todayRows.filter((r) => r.clockInAt).length,
      late: todayRows.filter((r) => r.status === 'LATE').length,
      absent: todayRows.filter((r) => r.status === 'ABSENT').length,
      onLeave: todayRows.filter((r) => r.status === 'ON_LEAVE').length,
    };

    rows.sort((a, b) => (a.workDate === b.workDate ? a.fullName.localeCompare(b.fullName) : b.workDate.localeCompare(a.workDate)));

    return {
      status: 'success',
      data: {
        from: fromStr,
        to: toStr,
        settings: ctx.settings,
        todaySummary,
        rows,
        totals,
      },
    };
  }

  async correctAttendance(
    body: {
      recordId?: string;
      employeeId: string;
      workDate: string;
      clockInTime?: string;
      clockOutTime?: string;
      status?: string;
      reason: string;
    },
    adminUser: any,
  ) {
    if (!body.employeeId || !body.workDate || !body.reason?.trim()) {
      throw new BadRequestException('Employee, date, and correction reason are required.');
    }
    const ctx = await this.getHrSettingsAndPolicyContext();
    const ds = body.workDate.slice(0, 10);
    const workDate = new Date(`${ds}T00:00:00.000Z`);

    const existing = body.recordId
      ? await this.prisma.hrAttendanceRecord.findUnique({ where: { id: body.recordId } })
      : await this.prisma.hrAttendanceRecord.findUnique({
          where: { employee_id_work_date: { employee_id: body.employeeId, work_date: workDate } },
        });

    const newClockIn = body.clockInTime
      ? new Date(`${ds}T${body.clockInTime.slice(0, 5)}:00.000Z`)
      : existing?.clock_in_at || null;
    const newClockOut = body.clockOutTime
      ? new Date(`${ds}T${body.clockOutTime.slice(0, 5)}:00.000Z`)
      : existing?.clock_out_at || null;

    if (newClockIn && newClockOut && newClockOut < newClockIn) {
      throw new BadRequestException('Clock-out time cannot be earlier than clock-in time.');
    }

    const totalMinutes =
      newClockIn && newClockOut
        ? Math.max(0, Math.round((newClockOut.getTime() - newClockIn.getTime()) / 60000))
        : existing?.total_minutes ?? null;

    let computedStatus = body.status || existing?.status || 'ON_TIME';
    if (!body.status && newClockIn) {
      const inParts = getDatePartsInTz(newClockIn, ctx.timezone);
      computedStatus = inParts.totalMinutesOfDay > ctx.startMinutes ? 'LATE' : 'ON_TIME';
      if (newClockOut) {
        const outParts = getDatePartsInTz(newClockOut, ctx.timezone);
        if (outParts.totalMinutesOfDay < ctx.endMinutes && computedStatus === 'ON_TIME') {
          computedStatus = 'LEFT_EARLY';
        }
      } else if (ds < getDatePartsInTz(new Date(), ctx.timezone).dateStr) {
        computedStatus = 'MISSING_CLOCK_OUT';
      }
    }

    const actor = adminUser?.name || adminUser?.email || 'HR';
    const record = await this.prisma.hrAttendanceRecord.upsert({
      where: { employee_id_work_date: { employee_id: body.employeeId, work_date: workDate } },
      update: {
        original_clock_in_at: existing?.original_clock_in_at ?? existing?.clock_in_at ?? null,
        original_clock_out_at: existing?.original_clock_out_at ?? existing?.clock_out_at ?? null,
        clock_in_at: newClockIn,
        clock_out_at: newClockOut,
        total_minutes: totalMinutes,
        status: computedStatus,
        correction_reason: body.reason.trim(),
        corrected_by: actor,
        corrected_at: new Date(),
      },
      create: {
        employee_id: body.employeeId,
        work_date: workDate,
        clock_in_at: newClockIn,
        clock_out_at: newClockOut,
        total_minutes: totalMinutes,
        status: computedStatus,
        correction_reason: body.reason.trim(),
        corrected_by: actor,
        corrected_at: new Date(),
      },
      include: { employee: { select: { work_email: true } } },
    });

    await this.logAudit(adminUser, 'HR_ATTENDANCE_CORRECTED', record.employee?.work_email || null, {
      recordId: record.id,
      workDate: ds,
      reason: body.reason.trim(),
      status: computedStatus,
    });
    return { status: 'success', data: record };
  }

  // ==========================================
  // DOCUMENT REQUESTS: NOTIFICATIONS, UPLOAD & REVIEW
  // ==========================================
  async notifyDocumentRequested(docRequest: any) {
    const emp = docRequest.employee;
    if (!emp) return { linkedLogin: false };
    const user = emp.user_id
      ? await this.prisma.user.findUnique({ where: { id: emp.user_id }, select: { id: true, email: true } })
      : await this.prisma.user.findFirst({
          where: { email: { equals: emp.work_email, mode: 'insensitive' } },
          select: { id: true, email: true },
        });

    const dueLabel = docRequest.due_date
      ? new Date(docRequest.due_date).toISOString().slice(0, 10)
      : 'No fixed due date';

    await this.notifyStaff(
      { userId: user?.id || null, email: emp.work_email },
      `Document Requested: ${docRequest.document_name}`,
      `HR requested "${docRequest.document_name}" (Due: ${dueLabel}). Open My HR to upload it.`,
      '/hr/me',
      'HR_DOC_REQUEST',
      docRequest.id,
      `Document Request: ${docRequest.document_name} — Dellics HR`,
      `<p>Hello ${emp.full_name},</p><p>HR has requested the following document from you:</p><p><strong>${docRequest.document_name}</strong></p><p><strong>Due date:</strong> ${dueLabel}</p>${docRequest.notes ? `<p><strong>Notes:</strong> ${docRequest.notes}</p>` : ''}<p>Please log in to the Admin Portal and go to <strong>People &amp; HR &gt; My HR &gt; Documents requested from you</strong> to upload it.</p>`,
    );

    return {
      linkedLogin: Boolean(user),
      warning: user
        ? null
        : `No admin login found for ${emp.work_email}. The employee cannot log in to upload until their work email has an admin account.`,
    };
  }

  async uploadMyDocumentRequest(id: string, body: { attachment: any }, adminUser: any) {
    if (!body.attachment) throw new BadRequestException('File attachment is required.');
    const emp = await this.resolveEmployeeForUser(adminUser);
    if (!emp) throw new BadRequestException('Employee profile not found.');

    const reqDoc = await this.prisma.hrDocumentRequest.findUnique({ where: { id } });
    if (!reqDoc) throw new NotFoundException('Document request not found.');
    if (reqDoc.employee_id !== emp.id) {
      throw new ForbiddenException('You can only upload to your own document requests.');
    }

    const updated = await this.prisma.hrDocumentRequest.update({
      where: { id },
      data: {
        attachment: body.attachment,
        status: 'SUBMITTED',
        review_note: null,
      },
    });

    // Notify HR managers
    const hrManagers = await this.prisma.user.findMany({
      where: {
        admin_status: 'ACTIVE',
        admin_role_id: { in: ['master_admin', 'hr_manager'] },
      },
      select: { id: true, email: true },
    });
    for (const mgr of hrManagers) {
      await this.notifyStaff(
        { userId: mgr.id, email: mgr.email },
        `Document Uploaded: ${reqDoc.document_name}`,
        `${emp.full_name} uploaded "${reqDoc.document_name}" for HR review.`,
        '/hr/operations',
        'HR_DOC_SUBMITTED',
        reqDoc.id,
        `Document Uploaded by ${emp.full_name} — Dellics HR`,
        `<p>${emp.full_name} has uploaded <strong>${reqDoc.document_name}</strong>. Please review it under <strong>People &amp; HR &gt; HR Operations</strong>.</p>`,
      );
    }

    await this.logAudit(adminUser, 'HR_DOC_REQUEST_UPLOADED', emp.work_email, {
      docRequestId: id,
      documentName: reqDoc.document_name,
    });
    return { status: 'success', data: updated };
  }

  async reviewDocumentRequest(
    id: string,
    body: { decision: 'APPROVED' | 'REJECTED'; reason?: string },
    adminUser: any,
  ) {
    if (body.decision !== 'APPROVED' && body.decision !== 'REJECTED') {
      throw new BadRequestException('Decision must be APPROVED or REJECTED.');
    }
    if (body.decision === 'REJECTED' && !body.reason?.trim()) {
      throw new BadRequestException('A rejection reason is required.');
    }
    const existing = await this.prisma.hrDocumentRequest.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!existing) throw new NotFoundException('Document request not found.');

    const actor = adminUser?.name || adminUser?.email || 'HR';
    const updated = await this.prisma.hrDocumentRequest.update({
      where: { id },
      data: {
        status: body.decision,
        review_note: body.reason?.trim() || null,
        reviewed_by: actor,
        reviewed_at: new Date(),
      },
    });

    if (existing.employee) {
      const user = existing.employee.user_id
        ? await this.prisma.user.findUnique({ where: { id: existing.employee.user_id }, select: { id: true } })
        : null;
      const isApproved = body.decision === 'APPROVED';
      await this.notifyStaff(
        { userId: user?.id || null, email: existing.employee.work_email },
        `Document ${isApproved ? 'Approved' : 'Rejected'}: ${existing.document_name}`,
        isApproved
          ? `Your "${existing.document_name}" upload was approved.`
          : `Your "${existing.document_name}" upload was rejected: ${body.reason?.trim()}. Please upload a new copy in My HR.`,
        '/hr/me',
        'HR_DOC_REVIEWED',
        existing.id,
        `Document ${isApproved ? 'Approved' : 'Rejected'}: ${existing.document_name} — Dellics HR`,
        `<p>Hello ${existing.employee.full_name},</p><p>Your submitted document <strong>${existing.document_name}</strong> has been <strong>${body.decision}</strong>.</p>${!isApproved ? `<p><strong>Reason:</strong> ${body.reason?.trim()}</p><p>Please upload a corrected copy in <strong>My HR</strong>.</p>` : ''}`,
      );
    }

    await this.logAudit(adminUser, `HR_DOC_REQUEST_${body.decision}`, existing.employee?.work_email || null, {
      docRequestId: id,
      reason: body.reason?.trim() || null,
    });
    return { status: 'success', data: updated };
  }

  // ==========================================
  // VERCEL CRON HANDLERS (IDEMPOTENT)
  // ==========================================
  async runAttendanceReminders() {
    const ctx = await this.getHrSettingsAndPolicyContext();
    const now = new Date();
    const nowParts = getDatePartsInTz(now, ctx.timezone);
    const todayDate = new Date(`${nowParts.dateStr}T00:00:00.000Z`);

    if (!ctx.workingDays.includes(nowParts.weekday)) {
      return { status: 'skipped', reason: 'Not a configured working day' };
    }
    const holiday = await this.prisma.hrPublicHoliday.findFirst({ where: { holiday_date: todayDate } });
    if (holiday) {
      return { status: 'skipped', reason: `Public holiday: ${holiday.name}` };
    }

    const employees = await this.prisma.hrEmployee.findMany({
      where: { status: { not: 'LEFT' } },
    });
    const [todayRecords, approvedLeaves] = await Promise.all([
      this.prisma.hrAttendanceRecord.findMany({ where: { work_date: todayDate } }),
      this.prisma.hrLeaveRequest.findMany({
        where: { status: 'APPROVED', start_date: { lte: todayDate }, end_date: { gte: todayDate } },
      }),
    ]);

    const recByEmp = new Map(todayRecords.map((r) => [r.employee_id, r]));
    const leaveEmpIds = new Set(approvedLeaves.map((l) => l.employee_id));

    let clockInReminded = 0;
    let clockOutReminded = 0;

    // 1) Clock-in reminder: >= start + 15 min and < end
    if (nowParts.totalMinutesOfDay >= ctx.startMinutes + 15 && nowParts.totalMinutesOfDay < ctx.endMinutes) {
      for (const emp of employees) {
        if (leaveEmpIds.has(emp.id)) continue;
        const rec = recByEmp.get(emp.id);
        if (rec?.clock_in_at) continue;
        const entityId = `${emp.id}:${nowParts.dateStr}`;
        const alreadySent = await this.prisma.adminNotification.findFirst({
          where: { entity_type: 'ATTENDANCE_CLOCKIN_REMINDER', entity_id: entityId },
        });
        if (alreadySent) continue;

        await this.notifyStaff(
          { userId: emp.user_id || null, email: emp.work_email },
          'Reminder: Clock in for today',
          `You have not clocked in yet for ${nowParts.dateStr}. Please clock in from the top bar.`,
          '/hr/me',
          'ATTENDANCE_CLOCKIN_REMINDER',
          entityId,
          'Attendance Reminder: Please Clock In — Dellics HR',
          `<p>Hello ${emp.full_name},</p><p>This is a friendly reminder to clock in for today (${nowParts.dateStr}) in the Dellics Admin Portal.</p>`,
        );
        clockInReminded++;
      }
    }

    // 2) Clock-out reminder: >= end time
    if (nowParts.totalMinutesOfDay >= ctx.endMinutes) {
      for (const emp of employees) {
        const rec = recByEmp.get(emp.id);
        if (!rec?.clock_in_at || rec.clock_out_at || rec.clock_out_reminded_at) continue;

        await this.notifyStaff(
          { userId: emp.user_id || null, email: emp.work_email },
          'Reminder: Clock out for today',
          `Please remember to clock out before leaving for ${nowParts.dateStr}.`,
          '/hr/me',
          'ATTENDANCE_CLOCKOUT_REMINDER',
          rec.id,
          'Attendance Reminder: Please Clock Out — Dellics HR',
          `<p>Hello ${emp.full_name},</p><p>You are still clocked in for ${nowParts.dateStr}. Please click <strong>Clock Out</strong> in the top bar before finishing for the day.</p>`,
        );
        await this.prisma.hrAttendanceRecord.update({
          where: { id: rec.id },
          data: { clock_out_reminded_at: new Date() },
        });
        clockOutReminded++;
      }
    }

    return { status: 'success', date: nowParts.dateStr, clockInReminded, clockOutReminded };
  }

  async runAttendanceMidnight() {
    const ctx = await this.getHrSettingsAndPolicyContext();
    const nowParts = getDatePartsInTz(new Date(), ctx.timezone);
    const todayDate = new Date(`${nowParts.dateStr}T00:00:00.000Z`);

    const res = await this.prisma.hrAttendanceRecord.updateMany({
      where: {
        work_date: { lt: todayDate },
        clock_in_at: { not: null },
        clock_out_at: null,
        status: { not: 'MISSING_CLOCK_OUT' },
      },
      data: { status: 'MISSING_CLOCK_OUT' },
    });
    return { status: 'success', markedMissingClockOut: res.count, beforeDate: nowParts.dateStr };
  }

  async runDocumentReminders() {
    const ctx = await this.getHrSettingsAndPolicyContext();
    const nowParts = getDatePartsInTz(new Date(), ctx.timezone);
    const todayStr = nowParts.dateStr;
    const inTwoDays = new Date(`${todayStr}T00:00:00.000Z`);
    inTwoDays.setUTCDate(inTwoDays.getUTCDate() + 2);
    const twoDaysStr = inTwoDays.toISOString().slice(0, 10);

    const pending = await this.prisma.hrDocumentRequest.findMany({
      where: {
        status: { in: ['REQUESTED', 'REJECTED'] },
        due_date: { not: null },
      },
      include: { employee: true },
    });

    let sent2d = 0;
    let sentDue = 0;

    for (const reqDoc of pending) {
      if (!reqDoc.due_date || !reqDoc.employee) continue;
      const dueStr = new Date(reqDoc.due_date).toISOString().slice(0, 10);

      if (dueStr === twoDaysStr && !reqDoc.reminder_2d_sent_at) {
        await this.notifyStaff(
          { userId: reqDoc.employee.user_id || null, email: reqDoc.employee.work_email },
          `Document Due in 2 Days: ${reqDoc.document_name}`,
          `Reminder: "${reqDoc.document_name}" is due on ${dueStr}. Please upload it in My HR.`,
          '/hr/me',
          'HR_DOC_REMINDER_2D',
          reqDoc.id,
          `Reminder (Due in 2 Days): ${reqDoc.document_name} — Dellics HR`,
          `<p>Hello ${reqDoc.employee.full_name},</p><p>Your requested document <strong>${reqDoc.document_name}</strong> is due in 2 days (<strong>${dueStr}</strong>). Please upload it in <strong>My HR</strong>.</p>`,
        );
        await this.prisma.hrDocumentRequest.update({
          where: { id: reqDoc.id },
          data: { reminder_2d_sent_at: new Date() },
        });
        sent2d++;
      } else if (dueStr === todayStr && !reqDoc.reminder_due_sent_at) {
        await this.notifyStaff(
          { userId: reqDoc.employee.user_id || null, email: reqDoc.employee.work_email },
          `Document Due Today: ${reqDoc.document_name}`,
          `Reminder: "${reqDoc.document_name}" is due today (${dueStr}). Please upload it in My HR.`,
          '/hr/me',
          'HR_DOC_REMINDER_DUE',
          reqDoc.id,
          `Reminder (Due Today): ${reqDoc.document_name} — Dellics HR`,
          `<p>Hello ${reqDoc.employee.full_name},</p><p>Your requested document <strong>${reqDoc.document_name}</strong> is due today (<strong>${dueStr}</strong>). Please upload it in <strong>My HR</strong>.</p>`,
        );
        await this.prisma.hrDocumentRequest.update({
          where: { id: reqDoc.id },
          data: { reminder_due_sent_at: new Date() },
        });
        sentDue++;
      }
    }

    return { status: 'success', date: todayStr, sent2d, sentDue };
  }
}
