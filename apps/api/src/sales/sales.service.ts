import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';

function toCents(val: any): number {
  if (val === null || val === undefined) return 0;
  const num = typeof val === 'object' ? Number(val.toString()) : Number(val);
  return Number.isFinite(num) ? Math.round(num * 100) : 0;
}

function centsToNum(cents: number): number {
  return Math.round(cents) / 100;
}

function pctChange(currentCents: number, prevCents: number): number | null {
  if (prevCents === 0) return null;
  return Math.round(((currentCents - prevCents) / Math.abs(prevCents)) * 1000) / 10;
}

export interface SalesFilterQuery {
  range?: string;
  from?: string;
  to?: string;
  business?: string;
  serviceType?: string;
  staff?: string;
  search?: string;
}

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
  ) {}

  private async hasPerm(adminUser: any, perm: string): Promise<boolean> {
    if (!adminUser) return false;
    const roleId = adminUser.roleId || adminUser.adminRoleId;
    if (roleId === 'master_admin') return true;
    return this.rolesService.hasPermission(roleId, perm);
  }

  private resolveDateBounds(query: SalesFilterQuery): {
    current: { gte: Date; lte: Date } | null;
    previous: { gte: Date; lte: Date } | null;
  } {
    const now = new Date();
    const range = (query.range || 'this_month').toLowerCase();

    if (range === 'all') {
      return { current: null, previous: null };
    }
    if (range === 'custom' && query.from && query.to) {
      const gte = new Date(`${query.from.slice(0, 10)}T00:00:00.000Z`);
      const lte = new Date(`${query.to.slice(0, 10)}T23:59:59.999Z`);
      const spanMs = Math.max(86400000, lte.getTime() - gte.getTime());
      const prevLte = new Date(gte.getTime() - 1);
      const prevGte = new Date(prevLte.getTime() - spanMs);
      return { current: { gte, lte }, previous: { gte: prevGte, lte: prevLte } };
    }
    if (range === 'last_month') {
      const y = now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
      const m = now.getUTCMonth() === 0 ? 11 : now.getUTCMonth() - 1;
      const gte = new Date(Date.UTC(y, m, 1, 0, 0, 0));
      const lte = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
      const py = m === 0 ? y - 1 : y;
      const pm = m === 0 ? 11 : m - 1;
      const prevGte = new Date(Date.UTC(py, pm, 1, 0, 0, 0));
      const prevLte = new Date(Date.UTC(py, pm + 1, 0, 23, 59, 59, 999));
      return { current: { gte, lte }, previous: { gte: prevGte, lte: prevLte } };
    }
    if (range === 'this_year') {
      const y = now.getUTCFullYear();
      const gte = new Date(Date.UTC(y, 0, 1, 0, 0, 0));
      const lte = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
      const prevGte = new Date(Date.UTC(y - 1, 0, 1, 0, 0, 0));
      const prevLte = new Date(Date.UTC(y - 1, 11, 31, 23, 59, 59, 999));
      return { current: { gte, lte }, previous: { gte: prevGte, lte: prevLte } };
    }

    // Default: this_month
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const gte = new Date(Date.UTC(y, m, 1, 0, 0, 0));
    const lte = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
    const py = m === 0 ? y - 1 : y;
    const pm = m === 0 ? 11 : m - 1;
    const prevGte = new Date(Date.UTC(py, pm, 1, 0, 0, 0));
    const prevLte = new Date(Date.UTC(py, pm + 1, 0, 23, 59, 59, 999));
    return { current: { gte, lte }, previous: { gte: prevGte, lte: prevLte } };
  }

  private async fetchUnifiedSales(bounds: { gte: Date; lte: Date } | null, query: SalesFilterQuery) {
    const [bookings, invoices, receipts] = await Promise.all([
      this.prisma.booking.findMany({
        where: {
          linked_invoice_id: null,
          linked_receipt_id: null,
          status: { notIn: ['VOID', 'CANCELLED'] as any },
          ...(bounds ? { created_at: bounds } : {}),
        },
        include: {
          payments: { where: { status: 'SUCCEEDED' } },
          trip: { include: { user: { select: { id: true, name: true, email: true } } } },
        },
        orderBy: { created_at: 'desc' },
      }),
      this.prisma.manualInvoice.findMany({
        where: {
          status: { notIn: ['VOID', 'DRAFT'] },
          ...(bounds ? { issue_date: bounds } : {}),
        },
        include: { payments: true },
        orderBy: { issue_date: 'desc' },
      }),
      this.prisma.standaloneReceipt.findMany({
        where: {
          status: 'PAID',
          ...(bounds ? { receipt_date: bounds } : {}),
        },
        orderBy: { receipt_date: 'desc' },
      }),
    ]);

    const rows: any[] = [];

    for (const b of bookings) {
      const paidCents = b.payments.reduce((s, p) => s + toCents(p.amount), 0);
      const sellCents = b.selling_amount !== null && b.selling_amount !== undefined ? toCents(b.selling_amount) : paidCents;
      if (sellCents <= 0 && paidCents <= 0) continue;
      const balCents = Math.max(0, sellCents - paidCents);
      const costMissing = b.cost_amount === null || b.cost_amount === undefined;
      const costCents = costMissing ? null : toCents(b.cost_amount);
      const commCents = toCents(b.commission_amount);
      const grossProfitCents = costCents !== null ? sellCents - costCents + commCents : null;
      const marginPct =
        grossProfitCents !== null && sellCents > 0
          ? Math.round((grossProfitCents / sellCents) * 1000) / 10
          : null;

      rows.push({
        id: b.id,
        kind: 'BOOKING',
        reference: b.supplier_ref || b.id.slice(0, 8).toUpperCase(),
        date: b.created_at,
        customerId: b.trip?.user?.id || null,
        customerName: b.trip?.user?.name || b.trip?.user?.email || 'Website Customer',
        customerEmail: b.trip?.user?.email || '',
        serviceType: b.type || 'FLIGHT',
        business: b.business || 'TRAVELS',
        staff: b.assigned_staff || b.created_by_name || 'Website',
        currency: b.currency || b.payments[0]?.currency || 'GHS',
        sellingAmount: centsToNum(sellCents),
        amountPaid: centsToNum(paidCents),
        balance: centsToNum(balCents),
        paymentStatus: balCents === 0 ? 'PAID' : paidCents > 0 ? 'PART_PAID' : 'UNPAID',
        costMissing,
        costAmount: costCents !== null ? centsToNum(costCents) : null,
        supplierName: b.supplier_name || '',
        commissionAmount: centsToNum(commCents),
        grossProfit: grossProfitCents !== null ? centsToNum(grossProfitCents) : null,
        marginPct,
        payments: b.payments.map((p) => ({
          id: p.id,
          date: p.created_at,
          amount: Number(p.amount.toString()),
          method: 'PAYSTACK',
          reference: p.paystack_reference,
        })),
      });
    }

    for (const inv of invoices) {
      const sellCents = toCents(inv.total);
      const paidCents = toCents(inv.amount_paid);
      const balCents = toCents(inv.balance_due);
      const costMissing = inv.cost_amount === null || inv.cost_amount === undefined;
      const costCents = costMissing ? null : toCents(inv.cost_amount);
      const commCents = toCents(inv.commission_amount);
      const grossProfitCents = costCents !== null ? sellCents - costCents + commCents : null;
      const marginPct =
        grossProfitCents !== null && sellCents > 0
          ? Math.round((grossProfitCents / sellCents) * 1000) / 10
          : null;

      rows.push({
        id: inv.id,
        kind: 'INVOICE',
        reference: inv.invoice_number,
        date: inv.issue_date,
        customerId: inv.customer_id,
        customerName: inv.customer_name,
        customerEmail: inv.customer_email || '',
        serviceType: inv.service_type || 'FLIGHT',
        business: inv.business || 'TRAVELS',
        staff: inv.assigned_staff || inv.created_by || 'Staff',
        currency: inv.currency || 'GHS',
        sellingAmount: centsToNum(sellCents),
        amountPaid: centsToNum(paidCents),
        balance: centsToNum(balCents),
        paymentStatus: balCents <= 0 ? 'PAID' : paidCents > 0 ? 'PART_PAID' : 'UNPAID',
        costMissing,
        costAmount: costCents !== null ? centsToNum(costCents) : null,
        supplierName: inv.supplier_name || inv.partner_name || '',
        commissionAmount: centsToNum(commCents),
        grossProfit: grossProfitCents !== null ? centsToNum(grossProfitCents) : null,
        marginPct,
        payments: inv.payments.map((p) => ({
          id: p.id,
          date: p.paid_at,
          amount: Number(p.amount.toString()),
          method: p.method,
          reference: p.reference,
        })),
      });
    }

    for (const rct of receipts) {
      const sellCents = toCents(rct.amount_paid);
      const costMissing = rct.cost_amount === null || rct.cost_amount === undefined;
      const costCents = costMissing ? null : toCents(rct.cost_amount);
      const commCents = toCents(rct.commission_amount);
      const grossProfitCents = costCents !== null ? sellCents - costCents + commCents : null;
      const marginPct =
        grossProfitCents !== null && sellCents > 0
          ? Math.round((grossProfitCents / sellCents) * 1000) / 10
          : null;

      rows.push({
        id: rct.id,
        kind: 'RECEIPT',
        reference: rct.receipt_number,
        date: rct.receipt_date,
        customerId: rct.customer_id,
        customerName: rct.customer_name,
        customerEmail: rct.customer_email || '',
        serviceType: rct.service_type || 'FLIGHT',
        business: rct.business || 'TRAVELS',
        staff: rct.assigned_staff || rct.created_by || 'Staff',
        currency: rct.currency || 'GHS',
        sellingAmount: centsToNum(sellCents),
        amountPaid: centsToNum(sellCents),
        balance: 0,
        paymentStatus: 'PAID',
        costMissing,
        costAmount: costCents !== null ? centsToNum(costCents) : null,
        supplierName: rct.supplier_name || rct.partner_name || '',
        commissionAmount: centsToNum(commCents),
        grossProfit: grossProfitCents !== null ? centsToNum(grossProfitCents) : null,
        marginPct,
        payments: [
          {
            id: rct.id,
            date: rct.receipt_date,
            amount: centsToNum(sellCents),
            method: rct.payment_method,
            reference: rct.payment_reference,
          },
        ],
      });
    }

    const biz = (query.business || 'ALL').toUpperCase();
    const svc = (query.serviceType || 'ALL').toUpperCase();
    const staffFilter = (query.staff || '').trim().toLowerCase();
    const search = (query.search || '').trim().toLowerCase();

    return rows
      .filter((r) => {
        if (biz !== 'ALL' && (r.business || '').toUpperCase() !== biz) return false;
        if (svc !== 'ALL' && (r.serviceType || '').toUpperCase() !== svc) return false;
        if (staffFilter && staffFilter !== 'all' && !(r.staff || '').toLowerCase().includes(staffFilter)) return false;
        if (search) {
          const hay = `${r.reference} ${r.customerName} ${r.customerEmail} ${r.serviceType} ${r.staff}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  private async fetchExpenses(bounds: { gte: Date; lte: Date } | null, query: SalesFilterQuery) {
    const entries = await this.prisma.financeEntry.findMany({
      where: {
        entry_type: 'EXPENSE',
        status: 'ACTIVE',
        ...(bounds ? { entry_date: bounds } : {}),
      },
      orderBy: { entry_date: 'desc' },
    });

    const search = (query.search || '').trim().toLowerCase();
    const staffFilter = (query.staff || '').trim().toLowerCase();

    return entries.filter((e) => {
      if (staffFilter && staffFilter !== 'all' && !(e.created_by || '').toLowerCase().includes(staffFilter)) {
        return false;
      }
      if (search) {
        const hay = `${e.category} ${e.description} ${e.vendor_or_payer || ''} ${e.created_by || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }

  async getOverview(query: SalesFilterQuery, adminUser: any) {
    const canViewProfit = await this.hasPerm(adminUser, 'sales.view_profit');
    const canViewExpenses = await this.hasPerm(adminUser, 'expenses.view');
    const { current, previous } = this.resolveDateBounds(query);

    const [sales, prevSales, expenses, prevExpenses] = await Promise.all([
      this.fetchUnifiedSales(current, query),
      previous ? this.fetchUnifiedSales(previous, query) : Promise.resolve([]),
      canViewExpenses || canViewProfit ? this.fetchExpenses(current, query) : Promise.resolve([]),
      (canViewExpenses || canViewProfit) && previous
        ? this.fetchExpenses(previous, query)
        : Promise.resolve([]),
    ]);

    const totalSalesCents = sales.reduce((s, r) => s + toCents(r.sellingAmount), 0);
    const prevSalesCents = prevSales.reduce((s, r) => s + toCents(r.sellingAmount), 0);
    const moneyOwedCents = sales.reduce((s, r) => s + toCents(r.balance), 0);
    const prevOwedCents = prevSales.reduce((s, r) => s + toCents(r.balance), 0);

    const grossProfitCents = sales.reduce(
      (s, r) => s + (r.grossProfit !== null ? toCents(r.grossProfit) : 0),
      0,
    );
    const prevGrossProfitCents = prevSales.reduce(
      (s, r) => s + (r.grossProfit !== null ? toCents(r.grossProfit) : 0),
      0,
    );
    const expensesCents = expenses.reduce((s, e) => s + toCents(e.amount), 0);
    const prevExpensesCents = prevExpenses.reduce((s, e) => s + toCents(e.amount), 0);
    const netProfitCents = grossProfitCents - expensesCents;
    const prevNetProfitCents = prevGrossProfitCents - prevExpensesCents;
    const marginPct =
      totalSalesCents > 0 ? Math.round((grossProfitCents / totalSalesCents) * 1000) / 10 : null;

    // Monthly series
    const monthMap: Record<string, { month: string; sales: number; expenses: number; netProfit: number }> = {};
    for (const s of sales) {
      const m = new Date(s.date).toISOString().slice(0, 7);
      if (!monthMap[m]) monthMap[m] = { month: m, sales: 0, expenses: 0, netProfit: 0 };
      monthMap[m].sales = centsToNum(toCents(monthMap[m].sales) + toCents(s.sellingAmount));
      if (canViewProfit && s.grossProfit !== null) {
        monthMap[m].netProfit = centsToNum(toCents(monthMap[m].netProfit) + toCents(s.grossProfit));
      }
    }
    if (canViewExpenses || canViewProfit) {
      for (const e of expenses) {
        const m = new Date(e.entry_date).toISOString().slice(0, 7);
        if (!monthMap[m]) monthMap[m] = { month: m, sales: 0, expenses: 0, netProfit: 0 };
        monthMap[m].expenses = centsToNum(toCents(monthMap[m].expenses) + toCents(e.amount));
        monthMap[m].netProfit = centsToNum(toCents(monthMap[m].netProfit) - toCents(e.amount));
      }
    }

    const groupTop = (keyFn: (r: any) => string) => {
      const map: Record<string, number> = {};
      for (const r of sales) {
        const k = keyFn(r) || 'Other';
        map[k] = (map[k] || 0) + toCents(r.sellingAmount);
      }
      return Object.entries(map)
        .map(([name, cents]) => ({ name, total: centsToNum(cents) }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);
    };

    return {
      status: 'success',
      data: {
        cards: {
          totalSales: centsToNum(totalSalesCents),
          salesChangePct: pctChange(totalSalesCents, prevSalesCents),
          moneyOwed: centsToNum(moneyOwedCents),
          owedChangePct: pctChange(moneyOwedCents, prevOwedCents),
          grossProfit: canViewProfit ? centsToNum(grossProfitCents) : null,
          grossProfitChangePct: canViewProfit ? pctChange(grossProfitCents, prevGrossProfitCents) : null,
          expenses: canViewExpenses || canViewProfit ? centsToNum(expensesCents) : null,
          expensesChangePct:
            canViewExpenses || canViewProfit ? pctChange(expensesCents, prevExpensesCents) : null,
          netProfit: canViewProfit ? centsToNum(netProfitCents) : null,
          netProfitChangePct: canViewProfit ? pctChange(netProfitCents, prevNetProfitCents) : null,
          profitMarginPct: canViewProfit ? marginPct : null,
        },
        monthlySeries: Object.values(monthMap).sort((a, b) => a.month.localeCompare(b.month)),
        topServices: groupTop((r) => r.serviceType),
        topStaff: groupTop((r) => r.staff),
        topCustomers: groupTop((r) => r.customerName),
        costMissingCount: sales.filter((s) => s.costMissing).length,
      },
    };
  }

  async getSalesList(query: SalesFilterQuery) {
    const { current } = this.resolveDateBounds(query);
    const sales = await this.fetchUnifiedSales(current, query);

    const byService: Record<string, number> = {};
    const byStaff: Record<string, number> = {};
    const byMonth: Record<string, number> = {};
    for (const s of sales) {
      const c = toCents(s.sellingAmount);
      byService[s.serviceType] = (byService[s.serviceType] || 0) + c;
      byStaff[s.staff] = (byStaff[s.staff] || 0) + c;
      const m = new Date(s.date).toISOString().slice(0, 7);
      byMonth[m] = (byMonth[m] || 0) + c;
    }

    return {
      status: 'success',
      data: sales.map(({ costAmount, supplierName, commissionAmount, grossProfit, marginPct, ...safe }) => safe),
      totals: {
        byService: Object.entries(byService).map(([name, c]) => ({ name, total: centsToNum(c) })),
        byStaff: Object.entries(byStaff).map(([name, c]) => ({ name, total: centsToNum(c) })),
        byMonth: Object.entries(byMonth)
          .map(([month, c]) => ({ month, total: centsToNum(c) }))
          .sort((a, b) => a.month.localeCompare(b.month)),
      },
    };
  }

  async getProfitReport(query: SalesFilterQuery) {
    const { current } = this.resolveDateBounds(query);
    const [sales, expenses] = await Promise.all([
      this.fetchUnifiedSales(current, query),
      this.fetchExpenses(current, query),
    ]);

    const grossProfitCents = sales.reduce(
      (s, r) => s + (r.grossProfit !== null ? toCents(r.grossProfit) : 0),
      0,
    );
    const expensesCents = expenses.reduce((s, e) => s + toCents(e.amount), 0);
    const netProfitCents = grossProfitCents - expensesCents;

    const byService: Record<string, number> = {};
    const byStaff: Record<string, number> = {};
    const byMonth: Record<string, number> = {};
    for (const s of sales) {
      if (s.grossProfit === null) continue;
      const c = toCents(s.grossProfit);
      byService[s.serviceType] = (byService[s.serviceType] || 0) + c;
      byStaff[s.staff] = (byStaff[s.staff] || 0) + c;
      const m = new Date(s.date).toISOString().slice(0, 7);
      byMonth[m] = (byMonth[m] || 0) + c;
    }

    return {
      status: 'success',
      data: sales,
      summary: {
        grossProfit: centsToNum(grossProfitCents),
        expenses: centsToNum(expensesCents),
        netProfit: centsToNum(netProfitCents),
        costMissingCount: sales.filter((s) => s.costMissing).length,
      },
      totals: {
        byService: Object.entries(byService).map(([name, c]) => ({ name, profit: centsToNum(c) })),
        byStaff: Object.entries(byStaff).map(([name, c]) => ({ name, profit: centsToNum(c) })),
        byMonth: Object.entries(byMonth)
          .map(([month, c]) => ({ month, profit: centsToNum(c) }))
          .sort((a, b) => a.month.localeCompare(b.month)),
      },
    };
  }

  async updateSaleCost(
    kind: string,
    id: string,
    body: {
      costAmount?: number;
      supplierName?: string;
      commissionAmount?: number;
      business?: string;
      serviceType?: string;
      assignedStaff?: string;
    },
    adminUser: any,
  ) {
    const k = kind.toUpperCase();
    const data: any = {
      ...(body.costAmount !== undefined ? { cost_amount: Number(body.costAmount) } : {}),
      ...(body.supplierName !== undefined ? { supplier_name: body.supplierName?.trim() || null } : {}),
      ...(body.commissionAmount !== undefined ? { commission_amount: Number(body.commissionAmount) || 0 } : {}),
      ...(body.business ? { business: body.business } : {}),
      ...(body.assignedStaff !== undefined ? { assigned_staff: body.assignedStaff?.trim() || null } : {}),
    };

    if (k === 'BOOKING') {
      await this.prisma.booking.update({
        where: { id },
        data: {
          ...data,
          ...(body.serviceType && ['FLIGHT', 'HOTEL', 'TOUR', 'CAR', 'VISA', 'ESIM'].includes(body.serviceType.toUpperCase())
            ? { type: body.serviceType.toUpperCase() }
            : {}),
        },
      });
    } else if (k === 'INVOICE') {
      await this.prisma.manualInvoice.update({
        where: { id },
        data: {
          ...data,
          ...(body.serviceType ? { service_type: body.serviceType.toUpperCase() } : {}),
        },
      });
    } else if (k === 'RECEIPT') {
      await this.prisma.standaloneReceipt.update({
        where: { id },
        data: {
          ...data,
          ...(body.serviceType ? { service_type: body.serviceType.toUpperCase() } : {}),
        },
      });
    } else {
      throw new BadRequestException('Invalid sale kind.');
    }

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'SALE_COST_UPDATED',
      details: { kind: k, id, ...data },
    });
    return { status: 'success' };
  }

  async getExpenses(query: SalesFilterQuery) {
    const { current } = this.resolveDateBounds(query);
    const [entries, categories] = await Promise.all([
      this.fetchExpenses(current, query),
      this.prisma.expenseCategory.findMany({ orderBy: { name: 'asc' } }),
    ]);

    const byCategory: Record<string, number> = {};
    const byMonth: Record<string, number> = {};
    let totalCents = 0;
    for (const e of entries) {
      const c = toCents(e.amount);
      totalCents += c;
      byCategory[e.category] = (byCategory[e.category] || 0) + c;
      const m = new Date(e.entry_date).toISOString().slice(0, 7);
      byMonth[m] = (byMonth[m] || 0) + c;
    }

    return {
      status: 'success',
      data: entries.map((e) => ({
        ...e,
        amount: Number(e.amount.toString()),
        isPayroll: e.source === 'PAYROLL',
      })),
      categories,
      total: centsToNum(totalCents),
      totals: {
        byCategory: Object.entries(byCategory).map(([name, c]) => ({ name, total: centsToNum(c) })),
        byMonth: Object.entries(byMonth)
          .map(([month, c]) => ({ month, total: centsToNum(c) }))
          .sort((a, b) => a.month.localeCompare(b.month)),
      },
    };
  }

  async createExpense(body: any, adminUser: any) {
    if (!body.category?.trim() || !body.description?.trim()) {
      throw new BadRequestException('Category and description are required.');
    }
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Expense amount must be greater than 0.');
    }

    const created = await this.prisma.financeEntry.create({
      data: {
        entry_type: 'EXPENSE',
        category: body.category.trim(),
        description: body.description.trim(),
        vendor_or_payer: body.paidTo?.trim() || body.vendorOrPayer?.trim() || null,
        amount: new Prisma.Decimal(amount.toFixed(2)),
        currency: body.currency || 'GHS',
        method: body.method || 'BANK_TRANSFER',
        reference: body.reference?.trim() || null,
        entry_date: body.entryDate ? new Date(`${body.entryDate.slice(0, 10)}T12:00:00.000Z`) : new Date(),
        notes: body.notes?.trim() || null,
        attachments: Array.isArray(body.attachments) ? body.attachments : [],
        source: 'MANUAL',
        status: 'ACTIVE',
        created_by: adminUser?.name || adminUser?.email || 'Admin',
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'EXPENSE_CREATED',
      details: { id: created.id, category: created.category, amount },
    });
    return { status: 'success', data: created };
  }

  async updateExpense(id: string, body: any, adminUser: any) {
    const existing = await this.prisma.financeEntry.findUnique({ where: { id } });
    if (!existing || existing.entry_type !== 'EXPENSE') throw new NotFoundException('Expense not found.');
    if (existing.source === 'PAYROLL') {
      throw new ForbiddenException('Payroll expenses are read-only.');
    }
    if (existing.status === 'VOID') {
      throw new BadRequestException('Voided expenses cannot be edited.');
    }

    const updated = await this.prisma.financeEntry.update({
      where: { id },
      data: {
        ...(body.category?.trim() ? { category: body.category.trim() } : {}),
        ...(body.description?.trim() ? { description: body.description.trim() } : {}),
        ...(body.paidTo !== undefined ? { vendor_or_payer: body.paidTo?.trim() || null } : {}),
        ...(body.amount !== undefined ? { amount: new Prisma.Decimal(Number(body.amount).toFixed(2)) } : {}),
        ...(body.method ? { method: body.method } : {}),
        ...(body.entryDate ? { entry_date: new Date(`${body.entryDate.slice(0, 10)}T12:00:00.000Z`) } : {}),
        ...(body.notes !== undefined ? { notes: body.notes?.trim() || null } : {}),
        ...(Array.isArray(body.attachments) ? { attachments: body.attachments } : {}),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'EXPENSE_UPDATED',
      details: { id },
    });
    return { status: 'success', data: updated };
  }

  async voidExpense(id: string, reason: string, adminUser: any) {
    if (!reason?.trim()) throw new BadRequestException('A void reason is required.');
    const existing = await this.prisma.financeEntry.findUnique({ where: { id } });
    if (!existing || existing.entry_type !== 'EXPENSE') throw new NotFoundException('Expense not found.');
    if (existing.source === 'PAYROLL') {
      throw new ForbiddenException('Payroll expenses are read-only and cannot be voided here.');
    }

    const voided = await this.prisma.financeEntry.update({
      where: { id },
      data: { status: 'VOID', void_reason: reason.trim(), voided_at: new Date() },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'EXPENSE_VOIDED',
      details: { id, reason: reason.trim() },
    });
    return { status: 'success', data: voided };
  }

  // Expense Categories CRUD (archive if used in finance_entries)
  async listExpenseCategories() {
    const categories = await this.prisma.expenseCategory.findMany({ orderBy: { name: 'asc' } });
    return { status: 'success', data: categories };
  }

  async createExpenseCategory(name: string, adminUser: any) {
    if (!name?.trim()) throw new BadRequestException('Category name is required.');
    const created = await this.prisma.expenseCategory.create({ data: { name: name.trim() } });
    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'EXPENSE_CATEGORY_CREATED',
      details: { id: created.id, name: created.name },
    });
    return { status: 'success', data: created };
  }

  async updateExpenseCategory(id: string, name: string, adminUser: any) {
    if (!name?.trim()) throw new BadRequestException('Category name is required.');
    const updated = await this.prisma.expenseCategory.update({
      where: { id },
      data: { name: name.trim() },
    });
    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'EXPENSE_CATEGORY_UPDATED',
      details: { id, name: updated.name },
    });
    return { status: 'success', data: updated };
  }

  async deleteExpenseCategory(id: string, adminUser: any) {
    const existing = await this.prisma.expenseCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Expense category not found.');
    const usedCount = await this.prisma.financeEntry.count({
      where: { category: { equals: existing.name, mode: 'insensitive' } },
    });
    if (usedCount > 0) {
      const archived = await this.prisma.expenseCategory.update({
        where: { id },
        data: { is_active: false },
      });
      await this.rolesService.logAudit({
        actorId: adminUser?.id || 'system',
        actorEmail: adminUser?.email || 'admin',
        action: 'EXPENSE_CATEGORY_ARCHIVED',
        details: { id, name: existing.name, usedCount },
      });
      return { status: 'success', archived: true, data: archived };
    }
    await this.prisma.expenseCategory.delete({ where: { id } });
    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'EXPENSE_CATEGORY_DELETED',
      details: { id, name: existing.name },
    });
    return { status: 'success', archived: false };
  }

  async exportCsv(tab: string, query: SalesFilterQuery, adminUser: any): Promise<string> {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const { current } = this.resolveDateBounds(query);

    if (tab === 'expenses') {
      if (!(await this.hasPerm(adminUser, 'expenses.view'))) {
        throw new ForbiddenException('Missing expenses.view permission.');
      }
      const rows = await this.fetchExpenses(current, query);
      const header = ['Date', 'Category', 'Description', 'Paid To', 'Method', 'Amount', 'Currency', 'Source', 'Added By'];
      const lines = rows.map((r) =>
        [
          new Date(r.entry_date).toISOString().slice(0, 10),
          r.category,
          r.description,
          r.vendor_or_payer || '',
          r.method,
          Number(r.amount).toFixed(2),
          r.currency,
          r.source,
          r.created_by || '',
        ]
          .map(esc)
          .join(','),
      );
      return [header.join(','), ...lines].join('\n');
    }

    if (tab === 'profit') {
      if (!(await this.hasPerm(adminUser, 'sales.view_profit'))) {
        throw new ForbiddenException('Missing sales.view_profit permission.');
      }
      const rows = await this.fetchUnifiedSales(current, query);
      const header = ['Date', 'Reference', 'Customer', 'Business', 'Service', 'Staff', 'Selling', 'Cost', 'Commission', 'Gross Profit', 'Margin %'];
      const lines = rows.map((r) =>
        [
          new Date(r.date).toISOString().slice(0, 10),
          r.reference,
          r.customerName,
          r.business,
          r.serviceType,
          r.staff,
          r.sellingAmount.toFixed(2),
          r.costMissing ? 'COST MISSING' : Number(r.costAmount).toFixed(2),
          r.commissionAmount.toFixed(2),
          r.grossProfit === null ? 'COST MISSING' : r.grossProfit.toFixed(2),
          r.marginPct === null ? '' : `${r.marginPct}%`,
        ]
          .map(esc)
          .join(','),
      );
      return [header.join(','), ...lines].join('\n');
    }

    const rows = await this.fetchUnifiedSales(current, query);
    const header = ['Date', 'Reference', 'Customer', 'Business', 'Service', 'Staff', 'Currency', 'Total', 'Paid', 'Balance', 'Status'];
    const lines = rows.map((r) =>
      [
        new Date(r.date).toISOString().slice(0, 10),
        r.reference,
        r.customerName,
        r.business,
        r.serviceType,
        r.staff,
        r.currency,
        r.sellingAmount.toFixed(2),
        r.amountPaid.toFixed(2),
        r.balance.toFixed(2),
        r.paymentStatus,
      ]
        .map(esc)
        .join(','),
    );
    return [header.join(','), ...lines].join('\n');
  }
}
