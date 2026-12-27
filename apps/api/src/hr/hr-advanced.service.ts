import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { DELLICS_SHARED } from '@dellics/config';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { SimpleA4Pdf } from '../invoices/pdf-builder.util';
import { sendResendEmail } from '../common/utils/resend.util';

function toCents(val: any): number {
  const num = typeof val === 'object' && val !== null ? Number(val.toString()) : Number(val || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function centsToNum(cents: number): number {
  return Math.round(cents) / 100;
}

function maskLast4(val: string | null | undefined): string {
  if (!val) return '';
  const s = String(val).trim();
  if (s.length <= 4) return '****';
  return `****${s.slice(-4)}`;
}

interface PayeBracket {
  upTo: number | null; // monthly upper band limit in currency (null = infinity)
  ratePct: number;
}

@Injectable()
export class HrAdvancedService {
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

  private async logAudit(adminUser: any, action: string, targetEmail: string | null, details: any) {
    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action,
      targetEmail: targetEmail || undefined,
      details,
    });
  }

  private async canViewSalaries(adminUser: any): Promise<boolean> {
    if (!adminUser) return false;
    const roleId = adminUser.roleId || adminUser.adminRoleId;
    if (roleId === 'master_admin') return true;
    return this.rolesService.hasPermission(roleId, 'hr.payroll.view_salaries');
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

  private computePayeCents(taxableCents: number, brackets: PayeBracket[]): number {
    if (taxableCents <= 0 || !Array.isArray(brackets) || brackets.length === 0) return 0;
    let remaining = taxableCents;
    let prevCapCents = 0;
    let taxCents = 0;

    for (const b of brackets) {
      if (remaining <= 0) break;
      const rate = Number(b.ratePct || 0);
      if (b.upTo === null || b.upTo === undefined) {
        taxCents += Math.round((remaining * rate) / 100);
        remaining = 0;
        break;
      }
      const capCents = Math.round(Number(b.upTo) * 100);
      const bandWidth = Math.max(0, capCents - prevCapCents);
      const taxableInBand = Math.min(remaining, bandWidth);
      taxCents += Math.round((taxableInBand * rate) / 100);
      remaining -= taxableInBand;
      prevCapCents = capCents;
    }
    return Math.max(0, taxCents);
  }

  private calculateItemFigures(params: {
    basicSalary: number;
    allowances: Array<{ label: string; amount: number }>;
    deductions: Array<{ label: string; amount: number }>;
    ssnitEmpPct: number;
    ssnitErPct: number;
    payeBrackets: PayeBracket[];
  }) {
    const basicCents = Math.max(0, toCents(params.basicSalary));
    const allowancesCents = (params.allowances || []).reduce((s, a) => s + Math.max(0, toCents(a.amount)), 0);
    const deductionsCents = (params.deductions || []).reduce((s, d) => s + Math.max(0, toCents(d.amount)), 0);
    const grossCents = basicCents + allowancesCents;
    const ssnitEmpCents = Math.round((basicCents * Number(params.ssnitEmpPct || 0)) / 100);
    const ssnitErCents = Math.round((basicCents * Number(params.ssnitErPct || 0)) / 100);
    const taxableCents = Math.max(0, grossCents - ssnitEmpCents);
    const payeCents = this.computePayeCents(taxableCents, params.payeBrackets);
    const netCents = Math.max(0, grossCents - ssnitEmpCents - payeCents - deductionsCents);

    return {
      basic_salary: centsToNum(basicCents),
      allowances_total: centsToNum(allowancesCents),
      deductions_total: centsToNum(deductionsCents),
      ssnit_employee: centsToNum(ssnitEmpCents),
      ssnit_employer: centsToNum(ssnitErCents),
      paye_tax: centsToNum(payeCents),
      gross_pay: centsToNum(grossCents),
      net_pay: centsToNum(netCents),
    };
  }

  private async recalculateRunTotals(runId: string) {
    const items = await this.prisma.hrPayrollItem.findMany({ where: { run_id: runId } });
    let gross = 0;
    let ssnitEmp = 0;
    let ssnitEr = 0;
    let paye = 0;
    let deductions = 0;
    let net = 0;

    for (const it of items) {
      gross += toCents(it.gross_pay);
      ssnitEmp += toCents(it.ssnit_employee);
      ssnitEr += toCents(it.ssnit_employer);
      paye += toCents(it.paye_tax);
      deductions += toCents(it.deductions_total);
      net += toCents(it.net_pay);
    }

    return this.prisma.hrPayrollRun.update({
      where: { id: runId },
      data: {
        total_gross: centsToNum(gross),
        total_ssnit_employee: centsToNum(ssnitEmp),
        total_ssnit_employer: centsToNum(ssnitEr),
        total_paye: centsToNum(paye),
        total_deductions: centsToNum(deductions),
        total_net: centsToNum(net),
      },
      include: { items: { orderBy: { employee_name: 'asc' } } },
    });
  }

  // ==========================================
  // PAYROLL SETTINGS (No hardcoded tax/SSNIT)
  // ==========================================
  async getPayrollSettings() {
    let settings = await this.prisma.hrPayrollSettings.findUnique({ where: { id: 'default' } });
    if (!settings) {
      settings = await this.prisma.hrPayrollSettings.create({
        data: {
          id: 'default',
          currency: 'GHS',
          ssnit_employee_pct: 0,
          ssnit_employer_pct: 0,
          paye_brackets: [],
        },
      });
    }
    return { status: 'success', data: settings };
  }

  async updatePayrollSettings(body: any, adminUser: any) {
    await this.getPayrollSettings();
    const updated = await this.prisma.hrPayrollSettings.update({
      where: { id: 'default' },
      data: {
        ...(body.currency ? { currency: body.currency } : {}),
        ...(body.ssnitEmployeePct !== undefined
          ? { ssnit_employee_pct: Number(body.ssnitEmployeePct) || 0 }
          : {}),
        ...(body.ssnitEmployerPct !== undefined
          ? { ssnit_employer_pct: Number(body.ssnitEmployerPct) || 0 }
          : {}),
        ...(Array.isArray(body.payeBrackets) ? { paye_brackets: body.payeBrackets } : {}),
        updated_by: adminUser?.name || adminUser?.email || 'HR',
      },
    });
    await this.logAudit(adminUser, 'HR_PAYROLL_SETTINGS_UPDATED', null, {
      ssnitEmployeePct: updated.ssnit_employee_pct,
      ssnitEmployerPct: updated.ssnit_employer_pct,
    });
    return { status: 'success', data: updated };
  }

  // ==========================================
  // EMPLOYEE COMPENSATION (MASKED WITHOUT PERM)
  // ==========================================
  async listCompensations(adminUser: any) {
    const canSeeSalaries = await this.canViewSalaries(adminUser);
    const employees = await this.prisma.hrEmployee.findMany({
      where: { status: { not: 'LEFT' } },
      include: { compensation: true },
      orderBy: { full_name: 'asc' },
    });

    const data = employees.map((e) => {
      const c = e.compensation;
      return {
        employeeId: e.id,
        fullName: e.full_name,
        workEmail: e.work_email,
        jobTitle: e.job_title,
        departmentName: e.department_name,
        currency: c?.currency || 'GHS',
        basicSalary: canSeeSalaries ? Number(c?.basic_salary?.toString() || 0) : null,
        defaultAllowances: canSeeSalaries ? (c?.default_allowances || []) : [],
        defaultDeductions: canSeeSalaries ? (c?.default_deductions || []) : [],
        paymentMethod: c?.payment_method || 'BANK_TRANSFER',
        bankName: c?.bank_name || '',
        accountNumber: canSeeSalaries ? (c?.account_number || '') : maskLast4(c?.account_number),
        momoNumber: canSeeSalaries ? (c?.momo_number || '') : maskLast4(c?.momo_number),
      };
    });

    return { status: 'success', data, canViewSalaries: canSeeSalaries };
  }

  async upsertCompensation(employeeId: string, body: any, adminUser: any) {
    const emp = await this.prisma.hrEmployee.findUnique({ where: { id: employeeId } });
    if (!emp) throw new NotFoundException('Employee not found.');

    const saved = await this.prisma.hrEmployeeCompensation.upsert({
      where: { employee_id: employeeId },
      update: {
        currency: body.currency || 'GHS',
        basic_salary: Number(body.basicSalary) || 0,
        default_allowances: Array.isArray(body.defaultAllowances) ? body.defaultAllowances : [],
        default_deductions: Array.isArray(body.defaultDeductions) ? body.defaultDeductions : [],
        payment_method: body.paymentMethod || 'BANK_TRANSFER',
        bank_name: body.bankName?.trim() || null,
        account_number: body.accountNumber?.trim() || null,
        momo_number: body.momoNumber?.trim() || null,
        updated_by: adminUser?.name || adminUser?.email || 'HR',
      },
      create: {
        employee_id: employeeId,
        currency: body.currency || 'GHS',
        basic_salary: Number(body.basicSalary) || 0,
        default_allowances: Array.isArray(body.defaultAllowances) ? body.defaultAllowances : [],
        default_deductions: Array.isArray(body.defaultDeductions) ? body.defaultDeductions : [],
        payment_method: body.paymentMethod || 'BANK_TRANSFER',
        bank_name: body.bankName?.trim() || null,
        account_number: body.accountNumber?.trim() || null,
        momo_number: body.momoNumber?.trim() || null,
        updated_by: adminUser?.name || adminUser?.email || 'HR',
      },
    });

    await this.logAudit(adminUser, 'HR_COMPENSATION_UPDATED', emp.work_email, {
      employeeId,
      currency: saved.currency,
    });
    return { status: 'success', data: saved };
  }

  // ==========================================
  // PAYROLL RUNS (DRAFT -> APPROVED -> PAID)
  // ==========================================
  async listPayrollRuns(adminUser: any) {
    const canSeeSalaries = await this.canViewSalaries(adminUser);
    const runs = await this.prisma.hrPayrollRun.findMany({
      include: { items: { orderBy: { employee_name: 'asc' } } },
      orderBy: { period_month: 'desc' },
    });

    const data = runs.map((r) => ({
      ...r,
      items: canSeeSalaries
        ? r.items
        : r.items.map((it) => ({
            ...it,
            basic_salary: null,
            allowances_total: null,
            deductions_total: null,
            ssnit_employee: null,
            ssnit_employer: null,
            paye_tax: null,
            gross_pay: null,
            net_pay: null,
          })),
    }));

    return { status: 'success', data, canViewSalaries: canSeeSalaries };
  }

  async generatePayrollRun(periodMonth: string, adminUser: any) {
    if (!/^\d{4}-\d{2}$/.test(periodMonth || '')) {
      throw new BadRequestException('periodMonth must be in YYYY-MM format.');
    }
    const existing = await this.prisma.hrPayrollRun.findUnique({ where: { period_month: periodMonth } });
    if (existing) {
      throw new BadRequestException(`Payroll run for ${periodMonth} already exists.`);
    }

    const settings = (await this.getPayrollSettings()).data;
    const employees = await this.prisma.hrEmployee.findMany({
      where: { status: { not: 'LEFT' } },
      include: { compensation: true },
      orderBy: { full_name: 'asc' },
    });
    if (employees.length === 0) {
      throw new BadRequestException('No active employees found to generate payroll.');
    }

    const run = await this.prisma.hrPayrollRun.create({
      data: {
        period_month: periodMonth,
        currency: settings.currency || 'GHS',
        status: 'DRAFT',
        created_by: adminUser?.name || adminUser?.email || 'HR',
      },
    });

    const payeBrackets = Array.isArray(settings.paye_brackets)
      ? (settings.paye_brackets as unknown as PayeBracket[])
      : [];
    const ssnitEmpPct = Number(settings.ssnit_employee_pct.toString());
    const ssnitErPct = Number(settings.ssnit_employer_pct.toString());

    for (const emp of employees) {
      const comp = emp.compensation;
      const allowances = Array.isArray(comp?.default_allowances) ? (comp.default_allowances as any[]) : [];
      const deductions = Array.isArray(comp?.default_deductions) ? (comp.default_deductions as any[]) : [];
      const figs = this.calculateItemFigures({
        basicSalary: Number(comp?.basic_salary?.toString() || 0),
        allowances,
        deductions,
        ssnitEmpPct,
        ssnitErPct,
        payeBrackets,
      });

      await this.prisma.hrPayrollItem.create({
        data: {
          run_id: run.id,
          employee_id: emp.id,
          employee_name: emp.full_name,
          work_email: emp.work_email,
          allowances_detail: allowances,
          deductions_detail: deductions,
          ...figs,
        },
      });
    }

    const fullRun = await this.recalculateRunTotals(run.id);
    await this.logAudit(adminUser, 'HR_PAYROLL_GENERATED', null, {
      runId: run.id,
      periodMonth,
      employeeCount: employees.length,
    });
    return { status: 'success', data: fullRun };
  }

  async updatePayrollItem(itemId: string, body: any, adminUser: any) {
    const item = await this.prisma.hrPayrollItem.findUnique({
      where: { id: itemId },
      include: { run: true },
    });
    if (!item) throw new NotFoundException('Payroll item not found.');
    if (item.run.status !== 'DRAFT') {
      throw new BadRequestException(
        `Cannot edit payroll items when run is ${item.run.status}. Move run back to DRAFT first (not allowed for PAID runs).`,
      );
    }

    const settings = (await this.getPayrollSettings()).data;
    const payeBrackets = Array.isArray(settings.paye_brackets)
      ? (settings.paye_brackets as unknown as PayeBracket[])
      : [];
    const allowances = Array.isArray(body.allowancesDetail)
      ? body.allowancesDetail
      : (item.allowances_detail as any[]);
    const deductions = Array.isArray(body.deductionsDetail)
      ? body.deductionsDetail
      : (item.deductions_detail as any[]);

    const figs = this.calculateItemFigures({
      basicSalary: body.basicSalary !== undefined ? Number(body.basicSalary) : Number(item.basic_salary.toString()),
      allowances,
      deductions,
      ssnitEmpPct: Number(settings.ssnit_employee_pct.toString()),
      ssnitErPct: Number(settings.ssnit_employer_pct.toString()),
      payeBrackets,
    });

    await this.prisma.hrPayrollItem.update({
      where: { id: itemId },
      data: {
        allowances_detail: allowances,
        deductions_detail: deductions,
        ...figs,
      },
    });

    const fullRun = await this.recalculateRunTotals(item.run_id);
    await this.logAudit(adminUser, 'HR_PAYROLL_ITEM_UPDATED', item.work_email, { itemId, runId: item.run_id });
    return { status: 'success', data: fullRun };
  }

  async approvePayrollRun(runId: string, adminUser: any) {
    const run = await this.prisma.hrPayrollRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundException('Payroll run not found.');
    if (run.status !== 'DRAFT') {
      throw new BadRequestException('Only DRAFT payroll runs can be approved.');
    }

    const updated = await this.prisma.hrPayrollRun.update({
      where: { id: runId },
      data: {
        status: 'APPROVED',
        approved_by: adminUser?.name || adminUser?.email || 'Admin',
        approved_at: new Date(),
      },
      include: { items: { orderBy: { employee_name: 'asc' } } },
    });

    await this.logAudit(adminUser, 'HR_PAYROLL_APPROVED', null, { runId, periodMonth: run.period_month });
    return { status: 'success', data: updated };
  }

  async reopenPayrollRun(runId: string, reason: string, adminUser: any) {
    const run = await this.prisma.hrPayrollRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundException('Payroll run not found.');
    if (run.status === 'PAID') {
      throw new BadRequestException('Paid payroll runs are locked and cannot be reopened. Post an adjustment in the next month.');
    }
    if (run.status !== 'APPROVED') {
      throw new BadRequestException('Only APPROVED payroll runs can be moved back to DRAFT.');
    }
    if (!reason?.trim()) {
      throw new BadRequestException('A reason is required to move an approved payroll run back to DRAFT.');
    }

    const updated = await this.prisma.hrPayrollRun.update({
      where: { id: runId },
      data: { status: 'DRAFT' },
      include: { items: { orderBy: { employee_name: 'asc' } } },
    });

    await this.logAudit(adminUser, 'HR_PAYROLL_REOPENED_TO_DRAFT', null, {
      runId,
      periodMonth: run.period_month,
      reason: reason.trim(),
    });
    return { status: 'success', data: updated };
  }

  async deletePayrollRun(runId: string, adminUser: any) {
    const run = await this.prisma.hrPayrollRun.findUnique({
      where: { id: runId },
      include: { items: true },
    });
    if (!run) throw new NotFoundException('Payroll run not found.');
    if (run.status !== 'DRAFT') {
      throw new BadRequestException('Only DRAFT payroll runs can be deleted.');
    }
    if (run.items.some((it) => it.payslip_sent_at !== null)) {
      throw new BadRequestException('Cannot delete a payroll run after payslips have been sent.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.hrPayrollItem.deleteMany({ where: { run_id: runId } });
      await tx.hrPayrollRun.delete({ where: { id: runId } });
    });

    await this.logAudit(adminUser, 'HR_PAYROLL_DRAFT_DELETED', null, { runId, periodMonth: run.period_month });
    return { status: 'success', message: 'Draft payroll run deleted.' };
  }

  async markPayrollRunPaid(runId: string, adminUser: any) {
    const run = await this.prisma.hrPayrollRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundException('Payroll run not found.');
    if (run.status === 'PAID' || run.finance_entry_id) {
      throw new BadRequestException('This payroll run is already Paid and posted to Finance.');
    }
    if (run.status !== 'APPROVED') {
      throw new BadRequestException('Payroll run must be APPROVED before marking Paid.');
    }

    const actor = adminUser?.name || adminUser?.email || 'Finance';
    const netCents = toCents(run.total_net);
    const payeCents = toCents(run.total_paye);
    const ssnitCombinedCents = toCents(run.total_ssnit_employee) + toCents(run.total_ssnit_employer);

    const updated = await this.prisma.$transaction(async (tx) => {
      // Idempotency guard inside transaction
      const fresh = await tx.hrPayrollRun.findUnique({ where: { id: runId } });
      if (!fresh || fresh.finance_entry_id || fresh.status === 'PAID') {
        throw new BadRequestException('Payroll run has already been posted to Finance.');
      }

      const netEntry = await tx.financeEntry.create({
        data: {
          entry_type: 'EXPENSE',
          category: 'Salaries',
          description: `Net salaries — Payroll ${run.period_month}`,
          vendor_or_payer: 'Staff Payroll',
          amount: centsToNum(netCents),
          currency: run.currency,
          method: 'BANK_TRANSFER',
          reference: `${run.period_month}-NET`,
          entry_date: new Date(),
          source: 'PAYROLL',
          created_by: actor,
        },
      });

      const extraEntries: Array<{
        entry_type: string;
        category: string;
        description: string;
        vendor_or_payer: string;
        amount: number;
        currency: string;
        method: string;
        reference: string;
        entry_date: Date;
        source: string;
        created_by: string;
      }> = [];

      if (payeCents > 0) {
        extraEntries.push({
          entry_type: 'EXPENSE',
          category: 'Salaries',
          description: `PAYE tax (owed to GRA) — Payroll ${run.period_month}`,
          vendor_or_payer: 'Ghana Revenue Authority (GRA)',
          amount: centsToNum(payeCents),
          currency: run.currency,
          method: 'BANK_TRANSFER',
          reference: `${run.period_month}-PAYE`,
          entry_date: new Date(),
          source: 'PAYROLL',
          created_by: actor,
        });
      }

      if (ssnitCombinedCents > 0) {
        extraEntries.push({
          entry_type: 'EXPENSE',
          category: 'Salaries',
          description: `SSNIT (employee + employer, owed to SSNIT) — Payroll ${run.period_month}`,
          vendor_or_payer: 'SSNIT',
          amount: centsToNum(ssnitCombinedCents),
          currency: run.currency,
          method: 'BANK_TRANSFER',
          reference: `${run.period_month}-SSNIT`,
          entry_date: new Date(),
          source: 'PAYROLL',
          created_by: actor,
        });
      }

      if (extraEntries.length > 0) {
        await tx.financeEntry.createMany({ data: extraEntries });
      }

      return tx.hrPayrollRun.update({
        where: { id: runId },
        data: {
          status: 'PAID',
          paid_by: actor,
          paid_at: new Date(),
          finance_entry_id: netEntry.id,
        },
        include: { items: { orderBy: { employee_name: 'asc' } } },
      });
    }, { maxWait: 10000, timeout: 25000 });

    await this.logAudit(adminUser, 'HR_PAYROLL_PAID_POSTED_TO_FINANCE', null, {
      runId,
      periodMonth: run.period_month,
      financeEntryId: updated.finance_entry_id,
      totalNet: updated.total_net,
      totalPaye: updated.total_paye,
      totalSsnitCombined: centsToNum(ssnitCombinedCents),
    });

    return { status: 'success', data: updated };
  }

  // ==========================================
  // PAYSLIP PDF & EMAIL
  // ==========================================
  async buildPayslipPdf(itemId: string): Promise<{ filename: string; buffer: Buffer; item: any }> {
    const item = await this.prisma.hrPayrollItem.findUnique({
      where: { id: itemId },
      include: { run: true, employee: true },
    });
    if (!item) throw new NotFoundException('Payslip not found.');

    const pdf = new SimpleA4Pdf();
    const navy = '#0A0060';
    const orange = '#F4740D';
    const slate = '#334155';
    const muted = '#64748B';

    pdf.rect(0, 0, 595.28, 96, navy);
    const logoBuf = this.getLogoBuffer();
    if (logoBuf) {
      pdf.box(45, 20, 54, 54, { fillHex: '#FFFFFF', strokeHex: '#E2E8F0', lineWidth: 0.5 });
      pdf.jpegImage(logoBuf, 48, 23, 48, 48);
    }
    const textX = logoBuf ? 112 : 45;
    pdf.text('DELLICS TRAVELS', textX, 34, { size: 15, bold: true, color: '#FFFFFF' });
    pdf.text(DELLICS_SHARED.hq.address, textX, 50, { size: 8, color: '#CBD5E1' });
    pdf.text(
      `Postal: ${DELLICS_SHARED.hq.postalAddress} | ${DELLICS_SHARED.phones.primary}`,
      textX,
      62,
      { size: 8, color: '#CBD5E1' },
    );
    pdf.text('PAYSLIP', 45, 36, { size: 18, bold: true, color: orange, alignRightWidth: 505 });
    pdf.text(`Period: ${item.run.period_month}`, 45, 56, { size: 10, bold: true, color: '#FFFFFF', alignRightWidth: 505 });

    pdf.text('Employee Details', 45, 120, { size: 11, bold: true, color: navy });
    pdf.text(`Name: ${item.employee_name}`, 45, 138, { size: 10, color: slate });
    pdf.text(`Email: ${item.work_email}`, 45, 153, { size: 9, color: muted });
    pdf.text(`Job Title: ${item.employee.job_title}`, 45, 167, { size: 9, color: muted });
    pdf.text(`Status: ${item.run.status}`, 45, 138, { size: 10, bold: true, color: navy, alignRightWidth: 505 });

    pdf.line(45, 190, 550, 190, '#E2E8F0', 1);

    const cur = item.run.currency;
    const rows: Array<[string, string]> = [
      ['Basic Salary', `${cur} ${Number(item.basic_salary).toFixed(2)}`],
      ['Allowances', `${cur} ${Number(item.allowances_total).toFixed(2)}`],
      ['Gross Pay', `${cur} ${Number(item.gross_pay).toFixed(2)}`],
      ['SSNIT (Employee)', `- ${cur} ${Number(item.ssnit_employee).toFixed(2)}`],
      ['PAYE Income Tax', `- ${cur} ${Number(item.paye_tax).toFixed(2)}`],
      ['Other Deductions', `- ${cur} ${Number(item.deductions_total).toFixed(2)}`],
      ['SSNIT (Employer Contribution)', `${cur} ${Number(item.ssnit_employer).toFixed(2)}`],
    ];

    let y = 212;
    for (const [label, val] of rows) {
      pdf.text(label, 50, y, { size: 10, color: slate });
      pdf.text(val, 50, y, { size: 10, bold: true, color: slate, alignRightWidth: 495 });
      y += 22;
    }

    pdf.box(45, y + 8, 505, 36, { fillHex: '#F0FDF4', strokeHex: '#16A34A', lineWidth: 1 });
    pdf.text('NET PAY', 60, y + 30, { size: 12, bold: true, color: '#166534' });
    pdf.text(`${cur} ${Number(item.net_pay).toFixed(2)}`, 60, y + 30, {
      size: 13,
      bold: true,
      color: '#166534',
      alignRightWidth: 475,
    });

    return {
      filename: `Payslip-${item.run.period_month}-${item.employee_name.replace(/[^a-z0-9]+/gi, '-')}.pdf`,
      buffer: pdf.toBuffer(),
      item,
    };
  }

  async sendRunPayslips(runId: string, adminUser: any) {
    const run = await this.prisma.hrPayrollRun.findUnique({
      where: { id: runId },
      include: { items: true },
    });
    if (!run) throw new NotFoundException('Payroll run not found.');
    if (run.status === 'DRAFT') {
      throw new BadRequestException('Approve the payroll run before sending payslips.');
    }

    let sentCount = 0;
    for (const item of run.items) {
      const { filename, buffer } = await this.buildPayslipPdf(item.id);
      const res = await sendResendEmail({
        to: item.work_email,
        subject: `Your Payslip for ${run.period_month} — Dellics Travels`,
        html: `<p>Hello ${item.employee_name},</p><p>Please find attached your payslip for <strong>${run.period_month}</strong> (Net Pay: <strong>${run.currency} ${Number(item.net_pay).toFixed(2)}</strong>).</p>`,
        attachments: [{ filename, content: buffer.toString('base64') }],
      });
      if (res.sent) {
        sentCount++;
        await this.prisma.hrPayrollItem.update({
          where: { id: item.id },
          data: { payslip_sent_at: new Date() },
        });
      }
    }

    await this.logAudit(adminUser, 'HR_PAYSLIPS_SENT', null, { runId, periodMonth: run.period_month, sentCount });
    return { status: 'success', sentCount };
  }

  async getMyPayslips(adminUser: any) {
    const emp = await this.getEmployeeForUser(adminUser);
    if (!emp) return { status: 'success', data: [] };
    const items = await this.prisma.hrPayrollItem.findMany({
      where: {
        employee_id: emp.id,
        run: { status: { in: ['APPROVED', 'PAID'] } },
      },
      include: { run: { select: { period_month: true, currency: true, status: true, paid_at: true } } },
      orderBy: { created_at: 'desc' },
    });
    return { status: 'success', data: items };
  }

  async buildMyPayslipPdf(itemId: string, adminUser: any) {
    const emp = await this.getEmployeeForUser(adminUser);
    if (!emp) throw new ForbiddenException('No linked employee profile found.');
    const item = await this.prisma.hrPayrollItem.findUnique({ where: { id: itemId } });
    if (!item || item.employee_id !== emp.id) {
      throw new ForbiddenException('You can only download your own payslips.');
    }
    return this.buildPayslipPdf(itemId);
  }

  // ==========================================
  // PERFORMANCE
  // ==========================================
  async listPerformance() {
    const cycles = await this.prisma.hrReviewCycle.findMany({
      include: {
        reviews: {
          include: {
            employee: { select: { id: true, full_name: true, job_title: true, department_name: true } },
          },
          orderBy: { created_at: 'desc' },
        },
      },
      orderBy: { start_date: 'desc' },
    });
    return { status: 'success', data: cycles };
  }

  async createReviewCycle(body: any, adminUser: any) {
    if (!body.title?.trim() || !body.startDate || !body.endDate) {
      throw new BadRequestException('Cycle title, start date, and end date are required.');
    }
    const created = await this.prisma.hrReviewCycle.create({
      data: {
        title: body.title.trim(),
        start_date: new Date(`${body.startDate.slice(0, 10)}T00:00:00.000Z`),
        end_date: new Date(`${body.endDate.slice(0, 10)}T00:00:00.000Z`),
        created_by: adminUser?.name || adminUser?.email || 'HR',
      },
    });
    await this.logAudit(adminUser, 'HR_REVIEW_CYCLE_CREATED', null, { cycleId: created.id, title: created.title });
    return { status: 'success', data: created };
  }

  async assignReviewGoals(cycleId: string, body: { employeeId: string; goals: any[] }, adminUser: any) {
    const emp = await this.prisma.hrEmployee.findUnique({ where: { id: body.employeeId } });
    if (!emp) throw new NotFoundException('Employee not found.');

    const review = await this.prisma.hrPerformanceReview.upsert({
      where: { cycle_id_employee_id: { cycle_id: cycleId, employee_id: body.employeeId } },
      update: { goals: Array.isArray(body.goals) ? body.goals : [] },
      create: {
        cycle_id: cycleId,
        employee_id: body.employeeId,
        goals: Array.isArray(body.goals) ? body.goals : [],
      },
    });
    await this.logAudit(adminUser, 'HR_REVIEW_GOALS_ASSIGNED', emp.work_email, { cycleId, reviewId: review.id });
    return { status: 'success', data: review };
  }

  async updateManagerReview(reviewId: string, body: { managerRating: number; managerComments: string }, adminUser: any) {
    const review = await this.prisma.hrPerformanceReview.findUnique({
      where: { id: reviewId },
      include: { employee: true },
    });
    if (!review) throw new NotFoundException('Review not found.');

    const updated = await this.prisma.hrPerformanceReview.update({
      where: { id: reviewId },
      data: {
        manager_rating: Number(body.managerRating) || null,
        manager_comments: body.managerComments?.trim() || null,
        reviewed_by: adminUser?.name || adminUser?.email || 'Manager',
        reviewed_at: new Date(),
        status: 'COMPLETED',
      },
    });
    await this.logAudit(adminUser, 'HR_MANAGER_REVIEW_SUBMITTED', review.employee.work_email, { reviewId });
    return { status: 'success', data: updated };
  }

  async getMyReviews(adminUser: any) {
    const emp = await this.getEmployeeForUser(adminUser);
    if (!emp) return { status: 'success', data: [] };
    const reviews = await this.prisma.hrPerformanceReview.findMany({
      where: { employee_id: emp.id },
      include: { cycle: true },
      orderBy: { created_at: 'desc' },
    });
    return { status: 'success', data: reviews };
  }

  async submitMySelfReview(reviewId: string, body: { selfReviewText: string; selfRating: number }, adminUser: any) {
    const emp = await this.getEmployeeForUser(adminUser);
    if (!emp) throw new ForbiddenException('No linked employee profile found.');
    const review = await this.prisma.hrPerformanceReview.findUnique({ where: { id: reviewId } });
    if (!review || review.employee_id !== emp.id) {
      throw new ForbiddenException('You can only submit your own self-review.');
    }

    const updated = await this.prisma.hrPerformanceReview.update({
      where: { id: reviewId },
      data: {
        self_review_text: body.selfReviewText?.trim() || null,
        self_rating: Number(body.selfRating) || null,
        self_submitted_at: new Date(),
        status: review.status === 'COMPLETED' ? 'COMPLETED' : 'SELF_SUBMITTED',
      },
    });
    return { status: 'success', data: updated };
  }

  // ==========================================
  // HR INSIGHTS (REAL DATA ONLY)
  // ==========================================
  async getInsights() {
    const [employees, leaveRequests, openJobs, applicantsCount, paidRuns] = await Promise.all([
      this.prisma.hrEmployee.findMany({
        select: { status: true, department_name: true, start_date: true },
      }),
      this.prisma.hrLeaveRequest.findMany({
        where: { status: 'APPROVED' },
        include: { leave_type: { select: { name: true } } },
      }),
      this.prisma.hrJobOpening.count({ where: { status: 'OPEN' } }),
      this.prisma.hrJobApplicant.count(),
      this.prisma.hrPayrollRun.findMany({
        where: { status: { in: ['APPROVED', 'PAID'] } },
        orderBy: { period_month: 'asc' },
      }),
    ]);

    const activeCount = employees.filter((e) => e.status !== 'LEFT').length;
    const leftCount = employees.filter((e) => e.status === 'LEFT').length;

    const deptMap: Record<string, number> = {};
    for (const e of employees) {
      if (e.status === 'LEFT') continue;
      const d = e.department_name || 'Unassigned';
      deptMap[d] = (deptMap[d] || 0) + 1;
    }

    const leaveByType: Record<string, number> = {};
    for (const l of leaveRequests) {
      const k = l.leave_type?.name || 'Leave';
      leaveByType[k] = (leaveByType[k] || 0) + Number(l.days_requested.toString());
    }

    const payrollByMonth = paidRuns.map((r) => ({
      month: r.period_month,
      currency: r.currency,
      status: r.status,
      employerCost: centsToNum(toCents(r.total_gross) + toCents(r.total_ssnit_employer)),
      netPay: Number(r.total_net.toString()),
    }));

    return {
      status: 'success',
      data: {
        activeHeadcount: activeCount,
        leaversCount: leftCount,
        openRoles: openJobs,
        totalApplicants: applicantsCount,
        headcountByDepartment: Object.entries(deptMap).map(([department, count]) => ({ department, count })),
        leaveTakenByType: Object.entries(leaveByType).map(([type, days]) => ({ type, days })),
        payrollByMonth,
      },
    };
  }
}
