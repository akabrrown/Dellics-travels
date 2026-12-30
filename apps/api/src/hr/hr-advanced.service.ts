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
  upTo: number | null; // monthly upper band limit in currency (null = infinity / Above)
  ratePct: number;
}

interface PayeBandBreakdown {
  from: number;
  to: number | null;
  ratePct: number;
  taxableInBand: number;
  tax: number;
}

interface PayComponentLine {
  id?: string;
  name?: string;
  label?: string;
  amount: number;
  is_taxable?: boolean;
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

  private computePayeWithBreakdown(
    taxableCents: number,
    brackets: PayeBracket[],
  ): { totalCents: number; breakdown: PayeBandBreakdown[] } {
    if (!Array.isArray(brackets) || brackets.length === 0) {
      return { totalCents: 0, breakdown: [] };
    }
    let remaining = Math.max(0, taxableCents);
    let prevCapCents = 0;
    let taxCents = 0;
    const breakdown: PayeBandBreakdown[] = [];

    for (const b of brackets) {
      const rate = Number(b.ratePct || 0);
      if (b.upTo === null || b.upTo === undefined) {
        const bandTaxCents = remaining > 0 ? Math.round((remaining * rate) / 100) : 0;
        taxCents += bandTaxCents;
        breakdown.push({
          from: centsToNum(prevCapCents),
          to: null,
          ratePct: rate,
          taxableInBand: centsToNum(remaining),
          tax: centsToNum(bandTaxCents),
        });
        remaining = 0;
        break;
      }
      const capCents = Math.round(Number(b.upTo) * 100);
      const bandWidth = Math.max(0, capCents - prevCapCents);
      const taxableInBand = remaining > 0 ? Math.min(remaining, bandWidth) : 0;
      const bandTaxCents = Math.round((taxableInBand * rate) / 100);
      taxCents += bandTaxCents;
      breakdown.push({
        from: centsToNum(prevCapCents),
        to: centsToNum(capCents),
        ratePct: rate,
        taxableInBand: centsToNum(taxableInBand),
        tax: centsToNum(bandTaxCents),
      });
      remaining = Math.max(0, remaining - taxableInBand);
      prevCapCents = capCents;
    }
    return { totalCents: Math.max(0, taxCents), breakdown };
  }

  private assertValidPayeBrackets(brackets: PayeBracket[]) {
    if (!Array.isArray(brackets) || brackets.length === 0) {
      throw new BadRequestException('Please add at least one PAYE tax band ending with an "Above" (Remaining income) band.');
    }
    const last = brackets[brackets.length - 1];
    if (last.upTo !== null && last.upTo !== undefined && String(last.upTo).trim() !== '') {
      throw new BadRequestException(
        'PAYE tax bands must end with an "Above" (Remaining income) band so income above the last limit is never taxed at 0%.',
      );
    }
    let prev = 0;
    for (let i = 0; i < brackets.length; i++) {
      const rate = Number(brackets[i].ratePct);
      if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
        throw new BadRequestException(`Tax rate % in band ${i + 1} must be between 0 and 100.`);
      }
      if (i < brackets.length - 1) {
        const upTo = Number(brackets[i].upTo);
        if (!Number.isFinite(upTo) || upTo <= prev) {
          throw new BadRequestException(`Band ${i + 1} "To" limit must be greater than ${prev}.`);
        }
        prev = upTo;
      }
    }
  }

  private calculateItemFigures(params: {
    basicSalary: number;
    allowances: PayComponentLine[];
    deductions: PayComponentLine[];
    ssnitEmpPct: number;
    ssnitErPct: number;
    ssnitTier1Pct?: number;
    ssnitTier2Pct?: number;
    ssnitTier3EmpPct?: number;
    ssnitTier3ErPct?: number;
    ssnitTier3ReliefLimitPct?: number;
    payeBrackets: PayeBracket[];
  }) {
    const basicCents = Math.max(0, toCents(params.basicSalary));
    const allowancesCents = (params.allowances || []).reduce((s, a) => s + Math.max(0, toCents(a.amount)), 0);
    const taxableAllowancesCents = (params.allowances || []).reduce(
      (s, a) => (a.is_taxable === false ? s : s + Math.max(0, toCents(a.amount))),
      0,
    );
    const deductionsCents = (params.deductions || []).reduce((s, d) => s + Math.max(0, toCents(d.amount)), 0);
    const grossCents = basicCents + allowancesCents;

    const ssnitEmpCents = Math.round((basicCents * Number(params.ssnitEmpPct || 0)) / 100);
    const ssnitErCents = Math.round((basicCents * Number(params.ssnitErPct || 0)) / 100);
    const tier1Cents = Math.round((basicCents * Number(params.ssnitTier1Pct || 0)) / 100);
    const tier2Cents = Math.round((basicCents * Number(params.ssnitTier2Pct || 0)) / 100);
    const tier3EmpCents = Math.round((basicCents * Number(params.ssnitTier3EmpPct || 0)) / 100);
    const tier3ErCents = Math.round((basicCents * Number(params.ssnitTier3ErPct || 0)) / 100);

    const reliefLimitPct = Number(params.ssnitTier3ReliefLimitPct || 0);
    const maxTier3ReliefCents = reliefLimitPct > 0 ? Math.round((basicCents * reliefLimitPct) / 100) : 0;
    const tier3ReliefCents = reliefLimitPct > 0 ? Math.min(tier3EmpCents, maxTier3ReliefCents) : 0;

    const taxableCents = Math.max(0, basicCents + taxableAllowancesCents - ssnitEmpCents - tier3ReliefCents);
    const { totalCents: payeCents, breakdown: payeBreakdown } = this.computePayeWithBreakdown(taxableCents, params.payeBrackets);
    const netCents = Math.max(0, grossCents - ssnitEmpCents - tier3EmpCents - payeCents - deductionsCents);

    return {
      basic_salary: centsToNum(basicCents),
      allowances_total: centsToNum(allowancesCents),
      deductions_total: centsToNum(deductionsCents),
      taxable_income: centsToNum(taxableCents),
      ssnit_employee: centsToNum(ssnitEmpCents),
      ssnit_employer: centsToNum(ssnitErCents),
      ssnit_tier1: centsToNum(tier1Cents),
      ssnit_tier2: centsToNum(tier2Cents),
      ssnit_tier3_employee: centsToNum(tier3EmpCents),
      ssnit_tier3_employer: centsToNum(tier3ErCents),
      paye_tax: centsToNum(payeCents),
      paye_breakdown: payeBreakdown as any,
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
  // PAYROLL SETTINGS & IMMUTABLE RATE VERSIONS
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
          ssnit_tier1_pct: 0,
          ssnit_tier2_pct: 0,
          ssnit_tier3_employee_pct: 0,
          ssnit_tier3_employer_pct: 0,
          ssnit_tier3_relief_limit_pct: 0,
          paye_brackets: [],
        },
      });
    }
    const rateVersions = await this.prisma.hrPayrollRateVersion.findMany({
      orderBy: [{ effective_from: 'desc' }, { created_at: 'desc' }],
      take: 30,
    });
    return { status: 'success', data: settings, rateVersions };
  }

  async updatePayrollSettings(body: any, adminUser: any) {
    await this.getPayrollSettings();
    if (Array.isArray(body.payeBrackets)) {
      this.assertValidPayeBrackets(body.payeBrackets);
    }
    const ssnitEmpPct = body.ssnitEmployeePct !== undefined ? Number(body.ssnitEmployeePct) || 0 : undefined;
    const ssnitErPct = body.ssnitEmployerPct !== undefined ? Number(body.ssnitEmployerPct) || 0 : undefined;
    const tier1Pct = body.ssnitTier1Pct !== undefined ? Number(body.ssnitTier1Pct) || 0 : undefined;
    const tier2Pct = body.ssnitTier2Pct !== undefined ? Number(body.ssnitTier2Pct) || 0 : undefined;
    const tier3EmpPct = body.ssnitTier3EmployeePct !== undefined ? Number(body.ssnitTier3EmployeePct) || 0 : undefined;
    const tier3ErPct = body.ssnitTier3EmployerPct !== undefined ? Number(body.ssnitTier3EmployerPct) || 0 : undefined;
    const tier3LimitPct = body.ssnitTier3ReliefLimitPct !== undefined ? Number(body.ssnitTier3ReliefLimitPct) || 0 : undefined;
    const effectiveFrom = body.effectiveFrom !== undefined ? (String(body.effectiveFrom).trim() || null) : undefined;
    const sourceNote = body.sourceNote !== undefined ? (String(body.sourceNote).trim() || null) : undefined;

    const updated = await this.prisma.hrPayrollSettings.update({
      where: { id: 'default' },
      data: {
        ...(body.currency ? { currency: body.currency } : {}),
        ...(ssnitEmpPct !== undefined ? { ssnit_employee_pct: ssnitEmpPct } : {}),
        ...(ssnitErPct !== undefined ? { ssnit_employer_pct: ssnitErPct } : {}),
        ...(tier1Pct !== undefined ? { ssnit_tier1_pct: tier1Pct } : {}),
        ...(tier2Pct !== undefined ? { ssnit_tier2_pct: tier2Pct } : {}),
        ...(tier3EmpPct !== undefined ? { ssnit_tier3_employee_pct: tier3EmpPct } : {}),
        ...(tier3ErPct !== undefined ? { ssnit_tier3_employer_pct: tier3ErPct } : {}),
        ...(tier3LimitPct !== undefined ? { ssnit_tier3_relief_limit_pct: tier3LimitPct } : {}),
        ...(effectiveFrom !== undefined ? { effective_from: effectiveFrom } : {}),
        ...(sourceNote !== undefined ? { source_note: sourceNote } : {}),
        ...(Array.isArray(body.payeBrackets) ? { paye_brackets: body.payeBrackets } : {}),
        updated_by: adminUser?.name || adminUser?.email || 'HR',
      },
    });

    const brackets = Array.isArray(updated.paye_brackets) ? (updated.paye_brackets as any[]) : [];
    const hasRates =
      brackets.length > 0 ||
      Number(updated.ssnit_employee_pct) > 0 ||
      Number(updated.ssnit_employer_pct) > 0 ||
      Number(updated.ssnit_tier3_employee_pct) > 0;

    let createdVersion: any = null;
    if (hasRates) {
      const month = updated.effective_from || new Date().toISOString().slice(0, 7);
      createdVersion = await this.prisma.hrPayrollRateVersion.create({
        data: {
          currency: updated.currency,
          ssnit_employee_pct: updated.ssnit_employee_pct,
          ssnit_employer_pct: updated.ssnit_employer_pct,
          ssnit_tier1_pct: updated.ssnit_tier1_pct,
          ssnit_tier2_pct: updated.ssnit_tier2_pct,
          ssnit_tier3_employee_pct: updated.ssnit_tier3_employee_pct,
          ssnit_tier3_employer_pct: updated.ssnit_tier3_employer_pct,
          ssnit_tier3_relief_limit_pct: updated.ssnit_tier3_relief_limit_pct,
          paye_brackets: brackets,
          effective_from: month,
          source_note: updated.source_note,
          created_by: adminUser?.name || adminUser?.email || 'HR',
        },
      });
    }

    await this.logAudit(adminUser, 'HR_PAYROLL_SETTINGS_UPDATED', null, {
      ssnitEmployeePct: updated.ssnit_employee_pct,
      ssnitEmployerPct: updated.ssnit_employer_pct,
      effectiveFrom: updated.effective_from,
      rateVersionId: createdVersion?.id || null,
    });
    const rateVersions = await this.prisma.hrPayrollRateVersion.findMany({
      orderBy: [{ effective_from: 'desc' }, { created_at: 'desc' }],
      take: 30,
    });
    return { status: 'success', data: updated, rateVersions };
  }

  // ==========================================
  // EMPLOYEE COMPENSATION & PAY COMPONENTS
  // ==========================================
  async listCompensations(adminUser: any) {
    const canSeeSalaries = await this.canViewSalaries(adminUser);
    const employees = await this.prisma.hrEmployee.findMany({
      where: { status: { not: 'LEFT' } },
      include: {
        compensation: true,
        pay_components: { where: { is_active: true }, orderBy: [{ type: 'asc' }, { created_at: 'asc' }] },
      },
      orderBy: { full_name: 'asc' },
    });

    const data = employees.map((e) => {
      const c = e.compensation;
      return {
        employeeId: e.id,
        employeeCode: e.employee_code || '',
        fullName: e.full_name,
        workEmail: e.work_email,
        jobTitle: e.job_title,
        departmentName: e.department_name,
        ssnitNumber: e.ssnit_number || '',
        tinOrGhanaCard: e.tin_or_ghana_card || '',
        currency: c?.currency || 'GHS',
        basicSalary: canSeeSalaries ? Number(c?.basic_salary?.toString() || 0) : null,
        payComponents: canSeeSalaries
          ? (e.pay_components || []).map((p) => ({
              id: p.id,
              type: p.type,
              name: p.name,
              amount: Number(p.amount.toString()),
              isTaxable: p.is_taxable,
              isActive: p.is_active,
            }))
          : [],
        paymentMethod: c?.payment_method || 'BANK_TRANSFER',
        bankName: c?.bank_name || '',
        bankBranch: c?.bank_branch || '',
        accountName: c?.account_name || '',
        accountNumber: canSeeSalaries ? (c?.account_number || '') : maskLast4(c?.account_number),
        momoNetwork: c?.momo_network || '',
        momoNumber: canSeeSalaries ? (c?.momo_number || '') : maskLast4(c?.momo_number),
      };
    });

    return { status: 'success', data, canViewSalaries: canSeeSalaries };
  }

  async upsertCompensation(employeeId: string, body: any, adminUser: any) {
    const emp = await this.prisma.hrEmployee.findUnique({ where: { id: employeeId } });
    if (!emp) throw new NotFoundException('Employee not found.');

    if (body.ssnitNumber !== undefined || body.tinOrGhanaCard !== undefined) {
      await this.prisma.hrEmployee.update({
        where: { id: employeeId },
        data: {
          ...(body.ssnitNumber !== undefined ? { ssnit_number: body.ssnitNumber?.trim() || null } : {}),
          ...(body.tinOrGhanaCard !== undefined ? { tin_or_ghana_card: body.tinOrGhanaCard?.trim() || null } : {}),
        },
      });
    }

    const saved = await this.prisma.hrEmployeeCompensation.upsert({
      where: { employee_id: employeeId },
      update: {
        currency: body.currency || 'GHS',
        basic_salary: Number(body.basicSalary) || 0,
        default_allowances: Array.isArray(body.defaultAllowances) ? body.defaultAllowances : [],
        default_deductions: Array.isArray(body.defaultDeductions) ? body.defaultDeductions : [],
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
        employee_id: employeeId,
        currency: body.currency || 'GHS',
        basic_salary: Number(body.basicSalary) || 0,
        default_allowances: Array.isArray(body.defaultAllowances) ? body.defaultAllowances : [],
        default_deductions: Array.isArray(body.defaultDeductions) ? body.defaultDeductions : [],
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

    await this.logAudit(adminUser, 'HR_COMPENSATION_UPDATED', emp.work_email, {
      employeeId,
      currency: saved.currency,
      paymentMethod: saved.payment_method,
    });
    return { status: 'success', data: saved };
  }

  async createPayComponent(employeeId: string, body: any, adminUser: any) {
    const emp = await this.prisma.hrEmployee.findUnique({ where: { id: employeeId } });
    if (!emp) throw new NotFoundException('Employee not found.');
    const type = String(body.type || '').toUpperCase();
    if (type !== 'ALLOWANCE' && type !== 'DEDUCTION') {
      throw new BadRequestException('Component type must be ALLOWANCE or DEDUCTION.');
    }
    if (!body.name?.trim()) {
      throw new BadRequestException('Component name is required.');
    }
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new BadRequestException('Amount must be 0 or greater.');
    }

    const created = await this.prisma.hrEmployeePayComponent.create({
      data: {
        employee_id: employeeId,
        type,
        name: body.name.trim(),
        amount,
        is_taxable: body.isTaxable !== undefined ? Boolean(body.isTaxable) : true,
        is_active: true,
      },
    });
    await this.logAudit(adminUser, 'HR_PAY_COMPONENT_CREATED', emp.work_email, {
      componentId: created.id,
      type,
      name: created.name,
      amount,
    });
    return { status: 'success', data: created };
  }

  async updatePayComponent(componentId: string, body: any, adminUser: any) {
    const existing = await this.prisma.hrEmployeePayComponent.findUnique({
      where: { id: componentId },
      include: { employee: true },
    });
    if (!existing) throw new NotFoundException('Pay component not found.');

    const updated = await this.prisma.hrEmployeePayComponent.update({
      where: { id: componentId },
      data: {
        ...(body.name !== undefined ? { name: body.name.trim() } : {}),
        ...(body.amount !== undefined ? { amount: Math.max(0, Number(body.amount) || 0) } : {}),
        ...(body.isTaxable !== undefined ? { is_taxable: Boolean(body.isTaxable) } : {}),
        ...(body.isActive !== undefined ? { is_active: Boolean(body.isActive) } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_PAY_COMPONENT_UPDATED', existing.employee.work_email, {
      componentId,
      name: updated.name,
    });
    return { status: 'success', data: updated };
  }

  async deletePayComponent(componentId: string, adminUser: any) {
    const existing = await this.prisma.hrEmployeePayComponent.findUnique({
      where: { id: componentId },
      include: { employee: true },
    });
    if (!existing) throw new NotFoundException('Pay component not found.');

    await this.prisma.hrEmployeePayComponent.delete({ where: { id: componentId } });
    await this.logAudit(adminUser, 'HR_PAY_COMPONENT_DELETED', existing.employee.work_email, {
      componentId,
      name: existing.name,
      type: existing.type,
    });
    return { status: 'success', message: 'Pay component deleted.' };
  }

  // ==========================================
  // PAYROLL RUNS (DRAFT -> APPROVED -> PAID)
  // ==========================================
  async listPayrollRuns(adminUser: any) {
    const canSeeSalaries = await this.canViewSalaries(adminUser);
    const runs = await this.prisma.hrPayrollRun.findMany({
      include: {
        rate_version: true,
        items: { orderBy: { employee_name: 'asc' } },
      },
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
            taxable_income: null,
            ssnit_employee: null,
            ssnit_employer: null,
            ssnit_tier1: null,
            ssnit_tier2: null,
            ssnit_tier3_employee: null,
            ssnit_tier3_employer: null,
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
    const settingsBrackets = Array.isArray(settings.paye_brackets) ? (settings.paye_brackets as any[]) : [];
    const settingsHasRates =
      settingsBrackets.length > 0 ||
      Number(settings.ssnit_employee_pct) > 0 ||
      Number(settings.ssnit_employer_pct) > 0 ||
      Number(settings.ssnit_tier3_employee_pct) > 0;

    if (!settingsHasRates) {
      throw new BadRequestException(
        'Payroll settings are empty. Please configure GRA PAYE tax bands and SSNIT rates in Payroll > Settings before generating a run.',
      );
    }

    // Pick rate version effective for periodMonth (latest with effective_from <= periodMonth)
    const rateVersion =
      (await this.prisma.hrPayrollRateVersion.findFirst({
        where: { effective_from: { lte: periodMonth } },
        orderBy: [{ effective_from: 'desc' }, { created_at: 'desc' }],
      })) ||
      (await this.prisma.hrPayrollRateVersion.findFirst({
        orderBy: [{ created_at: 'desc' }],
      }));

    const activeRates = rateVersion || settings;
    const payeBrackets = Array.isArray(activeRates.paye_brackets)
      ? (activeRates.paye_brackets as unknown as PayeBracket[])
      : [];
    this.assertValidPayeBrackets(payeBrackets);

    const employees = await this.prisma.hrEmployee.findMany({
      where: { status: { not: 'LEFT' } },
      include: {
        compensation: true,
        pay_components: { where: { is_active: true }, orderBy: { created_at: 'asc' } },
      },
      orderBy: { full_name: 'asc' },
    });
    if (employees.length === 0) {
      throw new BadRequestException('No active employees found to generate payroll.');
    }

    const run = await this.prisma.hrPayrollRun.create({
      data: {
        period_month: periodMonth,
        currency: activeRates.currency || 'GHS',
        status: 'DRAFT',
        rate_version_id: rateVersion?.id || null,
        created_by: adminUser?.name || adminUser?.email || 'HR',
      },
    });

    const ssnitEmpPct = Number(activeRates.ssnit_employee_pct.toString());
    const ssnitErPct = Number(activeRates.ssnit_employer_pct.toString());
    const ssnitTier1Pct = Number(activeRates.ssnit_tier1_pct.toString());
    const ssnitTier2Pct = Number(activeRates.ssnit_tier2_pct.toString());
    const ssnitTier3EmpPct = Number(activeRates.ssnit_tier3_employee_pct.toString());
    const ssnitTier3ErPct = Number(activeRates.ssnit_tier3_employer_pct.toString());
    const ssnitTier3ReliefLimitPct = Number(activeRates.ssnit_tier3_relief_limit_pct.toString());

    for (const emp of employees) {
      const comp = emp.compensation;
      const compRows = emp.pay_components || [];
      const allowances: PayComponentLine[] =
        compRows.length > 0
          ? compRows
              .filter((p) => p.type === 'ALLOWANCE')
              .map((p) => ({
                id: p.id,
                name: p.name,
                amount: Number(p.amount.toString()),
                is_taxable: p.is_taxable,
              }))
          : Array.isArray(comp?.default_allowances)
          ? (comp.default_allowances as any[])
          : [];
      const deductions: PayComponentLine[] =
        compRows.length > 0
          ? compRows
              .filter((p) => p.type === 'DEDUCTION')
              .map((p) => ({
                id: p.id,
                name: p.name,
                amount: Number(p.amount.toString()),
                is_taxable: p.is_taxable,
              }))
          : Array.isArray(comp?.default_deductions)
          ? (comp.default_deductions as any[])
          : [];

      const figs = this.calculateItemFigures({
        basicSalary: Number(comp?.basic_salary?.toString() || 0),
        allowances,
        deductions,
        ssnitEmpPct,
        ssnitErPct,
        ssnitTier1Pct,
        ssnitTier2Pct,
        ssnitTier3EmpPct,
        ssnitTier3ErPct,
        ssnitTier3ReliefLimitPct,
        payeBrackets,
      });

      const paymentSnapshot = {
        paymentMethod: comp?.payment_method || 'BANK_TRANSFER',
        bankName: comp?.bank_name || '',
        bankBranch: comp?.bank_branch || '',
        accountName: comp?.account_name || '',
        accountNumberMasked: maskLast4(comp?.account_number),
        momoNetwork: comp?.momo_network || '',
        momoNumberMasked: maskLast4(comp?.momo_number),
      };

      await this.prisma.hrPayrollItem.create({
        data: {
          run_id: run.id,
          employee_id: emp.id,
          employee_name: emp.full_name,
          work_email: emp.work_email,
          allowances_detail: allowances as any,
          deductions_detail: deductions as any,
          payment_snapshot: paymentSnapshot as any,
          ...figs,
        },
      });
    }

    const fullRun = await this.recalculateRunTotals(run.id);
    await this.logAudit(adminUser, 'HR_PAYROLL_GENERATED', null, {
      runId: run.id,
      periodMonth,
      rateVersionId: rateVersion?.id || null,
      employeeCount: employees.length,
    });
    return { status: 'success', data: fullRun };
  }

  async regeneratePayrollRun(runId: string, adminUser: any) {
    const run = await this.prisma.hrPayrollRun.findUnique({ where: { id: runId } });
    if (!run) throw new NotFoundException('Payroll run not found.');
    if (run.status !== 'DRAFT') {
      throw new BadRequestException('Only DRAFT payroll runs can be regenerated. Approved or Paid runs cannot be changed.');
    }

    const settings = (await this.getPayrollSettings()).data;
    const rateVersion =
      (await this.prisma.hrPayrollRateVersion.findFirst({
        where: { effective_from: { lte: run.period_month } },
        orderBy: [{ effective_from: 'desc' }, { created_at: 'desc' }],
      })) ||
      (await this.prisma.hrPayrollRateVersion.findFirst({
        orderBy: [{ created_at: 'desc' }],
      }));

    const activeRates = rateVersion || settings;
    const payeBrackets = Array.isArray(activeRates.paye_brackets)
      ? (activeRates.paye_brackets as unknown as PayeBracket[])
      : [];
    this.assertValidPayeBrackets(payeBrackets);

    const ssnitEmpPct = Number(activeRates.ssnit_employee_pct.toString());
    const ssnitErPct = Number(activeRates.ssnit_employer_pct.toString());
    const ssnitTier1Pct = Number(activeRates.ssnit_tier1_pct.toString());
    const ssnitTier2Pct = Number(activeRates.ssnit_tier2_pct.toString());
    const ssnitTier3EmpPct = Number(activeRates.ssnit_tier3_employee_pct.toString());
    const ssnitTier3ErPct = Number(activeRates.ssnit_tier3_employer_pct.toString());
    const ssnitTier3ReliefLimitPct = Number(activeRates.ssnit_tier3_relief_limit_pct.toString());

    const employees = await this.prisma.hrEmployee.findMany({
      where: { status: { not: 'LEFT' } },
      include: {
        compensation: true,
        pay_components: { where: { is_active: true }, orderBy: { created_at: 'asc' } },
      },
      orderBy: { full_name: 'asc' },
    });

    await this.prisma.hrPayrollRun.update({
      where: { id: run.id },
      data: { rate_version_id: rateVersion?.id || null },
    });

    for (const emp of employees) {
      const comp = emp.compensation;
      const compRows = emp.pay_components || [];
      const allowances: PayComponentLine[] =
        compRows.length > 0
          ? compRows
              .filter((p) => p.type === 'ALLOWANCE')
              .map((p) => ({
                id: p.id,
                name: p.name,
                amount: Number(p.amount.toString()),
                is_taxable: p.is_taxable,
              }))
          : Array.isArray(comp?.default_allowances)
          ? (comp.default_allowances as any[])
          : [];
      const deductions: PayComponentLine[] =
        compRows.length > 0
          ? compRows
              .filter((p) => p.type === 'DEDUCTION')
              .map((p) => ({
                id: p.id,
                name: p.name,
                amount: Number(p.amount.toString()),
                is_taxable: p.is_taxable,
              }))
          : Array.isArray(comp?.default_deductions)
          ? (comp.default_deductions as any[])
          : [];

      const figs = this.calculateItemFigures({
        basicSalary: Number(comp?.basic_salary?.toString() || 0),
        allowances,
        deductions,
        ssnitEmpPct,
        ssnitErPct,
        ssnitTier1Pct,
        ssnitTier2Pct,
        ssnitTier3EmpPct,
        ssnitTier3ErPct,
        ssnitTier3ReliefLimitPct,
        payeBrackets,
      });

      const paymentSnapshot = {
        paymentMethod: comp?.payment_method || 'BANK_TRANSFER',
        bankName: comp?.bank_name || '',
        bankBranch: comp?.bank_branch || '',
        accountName: comp?.account_name || '',
        accountNumberMasked: maskLast4(comp?.account_number),
        momoNetwork: comp?.momo_network || '',
        momoNumberMasked: maskLast4(comp?.momo_number),
      };

      await this.prisma.hrPayrollItem.upsert({
        where: { run_id_employee_id: { run_id: run.id, employee_id: emp.id } },
        update: {
          employee_name: emp.full_name,
          work_email: emp.work_email,
          allowances_detail: allowances as any,
          deductions_detail: deductions as any,
          payment_snapshot: paymentSnapshot as any,
          ...figs,
        },
        create: {
          run_id: run.id,
          employee_id: emp.id,
          employee_name: emp.full_name,
          work_email: emp.work_email,
          allowances_detail: allowances as any,
          deductions_detail: deductions as any,
          payment_snapshot: paymentSnapshot as any,
          ...figs,
        },
      });
    }

    const fullRun = await this.recalculateRunTotals(run.id);
    await this.logAudit(adminUser, 'HR_PAYROLL_REGENERATED', null, {
      runId: run.id,
      periodMonth: run.period_month,
      rateVersionId: rateVersion?.id || null,
    });
    return { status: 'success', data: fullRun };
  }

  async updatePayrollItem(itemId: string, body: any, adminUser: any) {
    const item = await this.prisma.hrPayrollItem.findUnique({
      where: { id: itemId },
      include: { run: { include: { rate_version: true } } },
    });
    if (!item) throw new NotFoundException('Payroll item not found.');
    if (item.run.status !== 'DRAFT') {
      throw new BadRequestException(
        `Cannot edit payroll items when run is ${item.run.status}. Move run back to DRAFT first (not allowed for PAID runs).`,
      );
    }

    const settings = item.run.rate_version || (await this.getPayrollSettings()).data;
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
      ssnitTier1Pct: Number(settings.ssnit_tier1_pct.toString()),
      ssnitTier2Pct: Number(settings.ssnit_tier2_pct.toString()),
      ssnitTier3EmpPct: Number(settings.ssnit_tier3_employee_pct.toString()),
      ssnitTier3ErPct: Number(settings.ssnit_tier3_employer_pct.toString()),
      ssnitTier3ReliefLimitPct: Number(settings.ssnit_tier3_relief_limit_pct.toString()),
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
      include: {
        run: true,
        employee: { include: { compensation: true } },
      },
    });
    if (!item) throw new NotFoundException('Payslip not found.');

    const pdf = new SimpleA4Pdf();
    const navy = '#0A0060';
    const orange = '#F4740D';
    const slate = '#334155';
    const muted = '#64748B';

    pdf.rect(0, 0, 595.28, 90, navy);
    const logoBuf = this.getLogoBuffer();
    if (logoBuf) {
      pdf.jpegImage(logoBuf, 36, 17, 56, 56);
    }
    const textX = logoBuf ? 104 : 36;
    pdf.text('DELLICS TRAVELS', textX, 27, { size: 16, bold: true, color: '#FFFFFF' });
    pdf.text('See the World', textX, 49, { size: 10.5, italic: true, color: '#CBD5E1' });

    const phonesPair = (DELLICS_SHARED.phones as any).displayPair || `${DELLICS_SHARED.phones.primary} | ${DELLICS_SHARED.phones.visaCompliance}`;
    const shortAddr = (DELLICS_SHARED.hq as any).shortAddress || 'Tema Community 25, Accra, Ghana';
    const gpsCode = (DELLICS_SHARED.hq as any).gpsCode || 'GN-0490-2550';

    pdf.text(phonesPair, 300, 18, { size: 8.5, color: '#FFFFFF', alignRightWidth: 260 });
    pdf.text(DELLICS_SHARED.emails.travelsInfo, 300, 31, { size: 8.5, color: '#FFFFFF', alignRightWidth: 260 });
    pdf.text('www.dellicstravels.com', 300, 44, { size: 8.5, color: '#FFFFFF', alignRightWidth: 260 });
    pdf.text(shortAddr, 300, 57, { size: 8.5, color: '#FFFFFF', alignRightWidth: 260 });
    pdf.text(`GPS: ${gpsCode}`, 300, 70, { size: 8.5, color: '#FFFFFF', alignRightWidth: 260 });

    pdf.line(0, 91, 595.28, 91, orange, 2.5);

    pdf.text('PAYSLIP', 45, 106, { size: 15, bold: true, color: navy });
    pdf.text(`Pay Month: ${item.run.period_month}`, 320, 109, { size: 10, bold: true, color: slate, alignRightWidth: 230 });

    // Employee Details
    pdf.text('Employee Details', 45, 130, { size: 10, bold: true, color: navy });
    pdf.text(`Name: ${item.employee_name}`, 45, 146, { size: 9.5, color: slate });
    pdf.text(`Staff ID: ${item.employee.employee_code || '—'}`, 45, 160, { size: 9, color: muted });
    pdf.text(`Job Title: ${item.employee.job_title}`, 45, 174, { size: 9, color: muted });
    pdf.text(`Department: ${item.employee.department_name || '—'}`, 45, 188, { size: 9, color: muted });

    pdf.text(`Status: ${item.run.status}`, 320, 146, { size: 9.5, bold: true, color: navy, alignRightWidth: 230 });
    pdf.text(`SSNIT No: ${item.employee.ssnit_number || '—'}`, 320, 160, { size: 9, color: muted, alignRightWidth: 230 });
    pdf.text(`TIN / Ghana Card: ${item.employee.tin_or_ghana_card || '—'}`, 320, 174, { size: 9, color: muted, alignRightWidth: 230 });
    pdf.text(`Email: ${item.work_email}`, 320, 188, { size: 8.5, color: muted, alignRightWidth: 230 });

    pdf.line(45, 200, 550, 200, '#E2E8F0', 1);

    const cur = item.run.currency;
    const allowances = Array.isArray(item.allowances_detail) ? (item.allowances_detail as any[]) : [];
    const deductions = Array.isArray(item.deductions_detail) ? (item.deductions_detail as any[]) : [];

    // Earnings section
    let y = 216;
    pdf.text('EARNINGS', 45, y, { size: 9.5, bold: true, color: navy });
    y += 16;
    pdf.text('Basic Salary', 50, y, { size: 9.5, color: slate });
    pdf.text(`${cur} ${Number(item.basic_salary).toFixed(2)}`, 50, y, { size: 9.5, bold: true, color: slate, alignRightWidth: 495 });
    y += 16;

    for (const a of allowances) {
      const label = a.name || a.label || 'Allowance';
      const tag = a.is_taxable === false ? ' (Non-taxable)' : '';
      pdf.text(`${label}${tag}`, 50, y, { size: 9.5, color: slate });
      pdf.text(`${cur} ${Number(a.amount || 0).toFixed(2)}`, 50, y, { size: 9.5, color: slate, alignRightWidth: 495 });
      y += 15;
    }

    pdf.line(45, y - 4, 550, y - 4, '#CBD5E1', 0.7);
    y += 10;
    pdf.text('Gross Pay', 50, y, { size: 10, bold: true, color: navy });
    pdf.text(`${cur} ${Number(item.gross_pay).toFixed(2)}`, 50, y, { size: 10, bold: true, color: navy, alignRightWidth: 495 });
    y += 22;

    // Deductions section
    pdf.text('DEDUCTIONS & TAX', 45, y, { size: 9.5, bold: true, color: navy });
    y += 16;
    pdf.text('SSNIT (Employee)', 50, y, { size: 9.5, color: slate });
    pdf.text(`- ${cur} ${Number(item.ssnit_employee).toFixed(2)}`, 50, y, { size: 9.5, color: slate, alignRightWidth: 495 });
    y += 15;

    if (Number(item.ssnit_tier3_employee || 0) > 0) {
      pdf.text('Tier 3 / Provident Fund (Employee)', 50, y, { size: 9.5, color: slate });
      pdf.text(`- ${cur} ${Number(item.ssnit_tier3_employee).toFixed(2)}`, 50, y, { size: 9.5, color: slate, alignRightWidth: 495 });
      y += 15;
    }

    pdf.text('PAYE Income Tax', 50, y, { size: 9.5, color: slate });
    pdf.text(`- ${cur} ${Number(item.paye_tax).toFixed(2)}`, 50, y, { size: 9.5, color: slate, alignRightWidth: 495 });
    y += 15;

    for (const d of deductions) {
      const label = d.name || d.label || 'Deduction';
      pdf.text(label, 50, y, { size: 9.5, color: slate });
      pdf.text(`- ${cur} ${Number(d.amount || 0).toFixed(2)}`, 50, y, { size: 9.5, color: slate, alignRightWidth: 495 });
      y += 15;
    }

    y += 4;
    pdf.text('Taxable Income', 50, y, { size: 9.5, color: muted });
    pdf.text(`${cur} ${Number(item.taxable_income || 0).toFixed(2)}`, 50, y, { size: 9.5, bold: true, color: muted, alignRightWidth: 495 });
    y += 14;

    // NET PAY box
    pdf.box(45, y, 505, 34, { fillHex: '#F0FDF4', strokeHex: '#16A34A', lineWidth: 1 });
    pdf.text('NET PAY', 60, y + 21, { size: 12, bold: true, color: '#166534' });
    pdf.text(`${cur} ${Number(item.net_pay).toFixed(2)}`, 60, y + 21, {
      size: 13,
      bold: true,
      color: '#166534',
      alignRightWidth: 475,
    });
    y += 48;

    // Employer SSNIT (Information)
    pdf.box(45, y, 505, 44, { fillHex: '#F8FAFC', strokeHex: '#E2E8F0', lineWidth: 0.7 });
    pdf.text('EMPLOYER CONTRIBUTIONS (FOR INFORMATION)', 55, y + 15, { size: 8, bold: true, color: muted });
    const erText = `Employer SSNIT Total: ${cur} ${Number(item.ssnit_employer).toFixed(2)}   |   Tier 1: ${cur} ${Number(item.ssnit_tier1 || 0).toFixed(2)}   |   Tier 2: ${cur} ${Number(item.ssnit_tier2 || 0).toFixed(2)}${
      Number(item.ssnit_tier3_employer || 0) > 0 ? `   |   Tier 3: ${cur} ${Number(item.ssnit_tier3_employer).toFixed(2)}` : ''
    }`;
    pdf.text(erText, 55, y + 31, { size: 8.5, color: slate });
    y += 56;

    // Payment Details (masked)
    const snap = (item.payment_snapshot && typeof item.payment_snapshot === 'object' ? item.payment_snapshot : {}) as any;
    const comp = item.employee.compensation;
    const method = snap.paymentMethod || comp?.payment_method || 'BANK_TRANSFER';
    pdf.box(45, y, 505, 46, { fillHex: '#F8FAFC', strokeHex: '#E2E8F0', lineWidth: 0.7 });
    pdf.text('PAYMENT DETAILS', 55, y + 15, { size: 8, bold: true, color: muted });
    if (method === 'MOMO') {
      const netw = snap.momoNetwork || comp?.momo_network || 'MoMo';
      const num = snap.momoNumberMasked || maskLast4(comp?.momo_number) || '—';
      pdf.text(`Mobile Money: ${netw}   |   Number: ${num}`, 55, y + 31, { size: 9, color: slate });
    } else {
      const bName = snap.bankName || comp?.bank_name || '—';
      const bBranch = snap.bankBranch || comp?.bank_branch || '—';
      const accName = snap.accountName || comp?.account_name || item.employee_name;
      const accNum = snap.accountNumberMasked || maskLast4(comp?.account_number) || '—';
      pdf.text(`Bank: ${bName} (${bBranch})   |   Account: ${accName} — ${accNum}`, 55, y + 31, { size: 9, color: slate });
    }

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

  async updateReviewCycle(cycleId: string, body: any, adminUser: any) {
    const existing = await this.prisma.hrReviewCycle.findUnique({ where: { id: cycleId } });
    if (!existing) throw new NotFoundException('Review cycle not found.');
    const updated = await this.prisma.hrReviewCycle.update({
      where: { id: cycleId },
      data: {
        ...(body.title?.trim() ? { title: body.title.trim() } : {}),
        ...(body.startDate ? { start_date: new Date(`${body.startDate.slice(0, 10)}T00:00:00.000Z`) } : {}),
        ...(body.endDate ? { end_date: new Date(`${body.endDate.slice(0, 10)}T00:00:00.000Z`) } : {}),
        ...(body.status ? { status: body.status } : {}),
      },
    });
    await this.logAudit(adminUser, 'HR_REVIEW_CYCLE_UPDATED', null, { cycleId, title: updated.title });
    return { status: 'success', data: updated };
  }

  async deleteReviewCycle(cycleId: string, adminUser: any) {
    const existing = await this.prisma.hrReviewCycle.findUnique({
      where: { id: cycleId },
      include: { _count: { select: { reviews: true } } },
    });
    if (!existing) throw new NotFoundException('Review cycle not found.');
    if (existing._count.reviews > 0) {
      throw new BadRequestException('Cannot delete a review cycle that already has employee reviews. Close it instead.');
    }
    await this.prisma.hrReviewCycle.delete({ where: { id: cycleId } });
    await this.logAudit(adminUser, 'HR_REVIEW_CYCLE_DELETED', null, { cycleId, title: existing.title });
    return { status: 'success', message: 'Review cycle deleted.' };
  }

  async updateReviewGoals(reviewId: string, body: { goals: any[] }, adminUser: any) {
    const review = await this.prisma.hrPerformanceReview.findUnique({
      where: { id: reviewId },
      include: { employee: true },
    });
    if (!review) throw new NotFoundException('Review not found.');
    const updated = await this.prisma.hrPerformanceReview.update({
      where: { id: reviewId },
      data: { goals: Array.isArray(body.goals) ? body.goals : [] },
    });
    await this.logAudit(adminUser, 'HR_REVIEW_GOALS_UPDATED', review.employee.work_email, { reviewId });
    return { status: 'success', data: updated };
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
