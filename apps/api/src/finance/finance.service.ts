import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import {
  CreateFinanceEntryDto,
  UpdateFinanceEntryDto,
  VoidFinanceEntryDto,
} from './dto/finance.dto';

function toCents(val: number | string | Prisma.Decimal): number {
  const num = typeof val === 'object' ? Number(val.toString()) : Number(val);
  return Math.round((Number.isFinite(num) ? num : 0) * 100);
}

function centsToDecimal(cents: number): Prisma.Decimal {
  const safe = Math.round(cents);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return new Prisma.Decimal(`${sign}${whole}.${frac}`);
}

function centsToNumber(cents: number): number {
  return Number(centsToDecimal(cents).toString());
}

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
  ) {}

  private getMonthBounds(month?: string): { gte: Date; lt: Date } | null {
    if (!month || month === 'ALL') return null;
    const m = /^(\d{4})-(\d{2})$/.exec(month.trim());
    if (!m) return null;
    const year = Number(m[1]);
    const mon = Number(m[2]) - 1;
    const gte = new Date(Date.UTC(year, mon, 1, 0, 0, 0));
    const lt = new Date(Date.UTC(year, mon + 1, 1, 0, 0, 0));
    return { gte, lt };
  }

  async getLedger(query: {
    month?: string;
    currency?: string;
    type?: string;
    category?: string;
    search?: string;
  }) {
    const bounds = this.getMonthBounds(query.month);

    const [webPayments, invoicePayments, standaloneReceipts, manualEntries, openInvoices] =
      await Promise.all([
        this.prisma.payment.findMany({
          where: {
            status: 'SUCCEEDED',
            ...(bounds ? { created_at: bounds } : {}),
          },
          include: {
            booking: {
              select: {
                supplier_ref: true,
                type: true,
                trip: { select: { user: { select: { name: true, email: true } } } },
              },
            },
          },
          orderBy: { created_at: 'desc' },
          take: 500,
        }),
        this.prisma.manualInvoicePayment.findMany({
          where: {
            invoice: { status: { not: 'VOID' } },
            ...(bounds ? { paid_at: bounds } : {}),
          },
          include: {
            invoice: {
              select: {
                invoice_number: true,
                customer_name: true,
                currency: true,
              },
            },
          },
          orderBy: { paid_at: 'desc' },
        }),
        this.prisma.standaloneReceipt.findMany({
          where: {
            status: 'PAID',
            ...(bounds ? { receipt_date: bounds } : {}),
          },
          orderBy: { receipt_date: 'desc' },
        }),
        this.prisma.financeEntry.findMany({
          where: bounds ? { entry_date: bounds } : undefined,
          orderBy: { entry_date: 'desc' },
        }),
        this.prisma.manualInvoice.findMany({
          where: {
            status: { notIn: ['VOID', 'DRAFT'] },
          },
          select: { currency: true, balance_due: true },
        }),
      ]);

    const rows: any[] = [];

    for (const p of webPayments) {
      const cust = p.booking?.trip?.user;
      rows.push({
        id: `web_${p.id}`,
        origin: 'WEBSITE_PAYMENT',
        entryType: 'INCOME',
        category: 'Website Booking',
        description: `Website checkout (${p.booking?.type || 'PAYSTACK'})${
          p.booking?.supplier_ref ? ` · ${p.booking.supplier_ref}` : ''
        }`,
        vendorOrPayer: cust?.name || cust?.email || 'Website Customer',
        amount: Number(p.amount),
        currency: p.currency || 'GHS',
        method: 'PAYSTACK',
        reference: p.paystack_reference,
        entryDate: p.created_at,
        notes: '',
        attachments: [],
        status: 'ACTIVE',
        voidReason: '',
        source: 'WEBSITE',
        sourceLabel: 'Website',
        locked: true,
      });
    }

    for (const ip of invoicePayments) {
      rows.push({
        id: `invpay_${ip.id}`,
        origin: 'INVOICE_PAYMENT',
        entryType: 'INCOME',
        category: 'Invoice Payment',
        description: `Payment on ${ip.invoice.invoice_number}`,
        vendorOrPayer: ip.invoice.customer_name,
        amount: Number(ip.amount.toString()),
        currency: ip.invoice.currency,
        method: ip.method,
        reference: ip.reference || '',
        entryDate: ip.paid_at,
        notes: ip.notes || '',
        attachments: [],
        status: 'ACTIVE',
        voidReason: '',
        source: 'MANUAL',
        sourceLabel: `Manual — added by ${ip.recorded_by || 'Staff'}`,
        locked: true,
      });
    }

    for (const r of standaloneReceipts) {
      rows.push({
        id: `rct_${r.id}`,
        origin: 'STANDALONE_RECEIPT',
        entryType: 'INCOME',
        category: 'Direct Receipt',
        description: `Standalone receipt ${r.receipt_number}`,
        vendorOrPayer: r.customer_name,
        amount: Number(r.amount_paid.toString()),
        currency: r.currency,
        method: r.payment_method,
        reference: r.payment_reference || '',
        entryDate: r.receipt_date,
        notes: r.notes || '',
        attachments: Array.isArray(r.attachments) ? r.attachments : [],
        status: 'ACTIVE',
        voidReason: '',
        source: r.source,
        sourceLabel:
          r.source === 'WEBSITE'
            ? 'Website'
            : `Manual — added by ${r.created_by || 'Staff'}`,
        locked: true,
      });
    }

    for (const e of manualEntries) {
      rows.push({
        id: e.id,
        origin: 'FINANCE_ENTRY',
        entryType: e.entry_type,
        category: e.category,
        description: e.description,
        vendorOrPayer: e.vendor_or_payer || '',
        amount: Number(e.amount.toString()),
        currency: e.currency,
        method: e.method,
        reference: e.reference || '',
        entryDate: e.entry_date,
        notes: e.notes || '',
        attachments: Array.isArray(e.attachments) ? e.attachments : [],
        status: e.status,
        voidReason: e.void_reason || '',
        source: e.source,
        sourceLabel: `Manual — added by ${e.created_by || 'Staff'}`,
        locked: e.status === 'VOID',
      });
    }

    rows.sort(
      (a, b) => new Date(b.entryDate).getTime() - new Date(a.entryDate).getTime(),
    );

    // Compute per-currency report across all ACTIVE rows for the selected month + outstanding invoices
    const reportMap = new Map<
      string,
      { inCents: number; outCents: number; outstandingCents: number }
    >();
    const ensureCur = (c: string) => {
      const k = c || 'GHS';
      if (!reportMap.has(k)) {
        reportMap.set(k, { inCents: 0, outCents: 0, outstandingCents: 0 });
      }
      return reportMap.get(k)!;
    };

    for (const r of rows) {
      if (r.status !== 'ACTIVE') continue;
      const bucket = ensureCur(r.currency);
      if (r.entryType === 'INCOME') bucket.inCents += toCents(r.amount);
      else bucket.outCents += toCents(r.amount);
    }

    for (const inv of openInvoices) {
      const balCents = toCents(inv.balance_due);
      if (balCents > 0) {
        ensureCur(inv.currency).outstandingCents += balCents;
      }
    }

    const reportByCurrency = Array.from(reportMap.entries()).map(([currency, v]) => ({
      currency,
      moneyIn: centsToNumber(v.inCents),
      moneyOut: centsToNumber(v.outCents),
      netProfit: centsToNumber(v.inCents - v.outCents),
      outstandingInvoices: centsToNumber(v.outstandingCents),
    }));

    // Apply view filters
    let filtered = rows;
    if (query.currency && query.currency !== 'ALL') {
      filtered = filtered.filter((r) => r.currency === query.currency);
    }
    if (query.type && query.type !== 'ALL') {
      filtered = filtered.filter((r) => r.entryType === query.type);
    }
    if (query.category && query.category !== 'ALL') {
      const cat = query.category.toLowerCase();
      filtered = filtered.filter((r) => r.category.toLowerCase() === cat);
    }
    if (query.search?.trim()) {
      const q = query.search.trim().toLowerCase();
      filtered = filtered.filter(
        (r) =>
          r.description.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          (r.vendorOrPayer || '').toLowerCase().includes(q) ||
          (r.reference || '').toLowerCase().includes(q),
      );
    }

    return {
      status: 'success',
      data: {
        entries: filtered,
        reportByCurrency,
      },
    };
  }

  async exportCsv(query: { month?: string; currency?: string; type?: string }) {
    const { data } = await this.getLedger(query);
    const esc = (v: any) => {
      const s = String(v ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const header = [
      'Date',
      'Type',
      'Category',
      'Description',
      'Vendor / Payer',
      'Method',
      'Reference',
      'Currency',
      'Amount',
      'Status',
      'Source',
      'Notes',
    ].join(',');
    const lines = data.entries.map((r) =>
      [
        new Date(r.entryDate).toISOString().slice(0, 10),
        r.entryType,
        r.category,
        r.description,
        r.vendorOrPayer,
        r.method,
        r.reference,
        r.currency,
        r.amount.toFixed(2),
        r.status,
        r.sourceLabel,
        r.notes,
      ]
        .map(esc)
        .join(','),
    );
    return [header, ...lines].join('\n');
  }

  async createEntry(dto: CreateFinanceEntryDto, actor: { id: string; email: string }) {
    const created = await this.prisma.financeEntry.create({
      data: {
        entry_type: dto.entryType,
        category: dto.category.trim(),
        description: dto.description.trim(),
        vendor_or_payer: dto.vendorOrPayer?.trim() || null,
        amount: centsToDecimal(toCents(dto.amount)),
        currency: dto.currency || 'GHS',
        method: dto.method || 'BANK_TRANSFER',
        reference: dto.reference?.trim() || null,
        entry_date: dto.entryDate ? new Date(dto.entryDate) : new Date(),
        notes: dto.notes?.trim() || null,
        attachments: (dto.attachments || []) as any,
        status: 'ACTIVE',
        source: 'MANUAL',
        created_by: actor.email,
      },
    });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'FINANCE_ENTRY_CREATED',
      details: {
        entryId: created.id,
        entryType: created.entry_type,
        category: created.category,
        amount: created.amount.toString(),
        currency: created.currency,
      },
    });

    return { status: 'success', data: created };
  }

  async updateEntry(
    id: string,
    dto: UpdateFinanceEntryDto,
    actor: { id: string; email: string },
  ) {
    const existing = await this.prisma.financeEntry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Finance entry not found.');
    if (existing.status === 'VOID') {
      throw new BadRequestException('Voided entries cannot be edited.');
    }

    const updated = await this.prisma.financeEntry.update({
      where: { id },
      data: {
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.vendorOrPayer !== undefined
          ? { vendor_or_payer: dto.vendorOrPayer?.trim() || null }
          : {}),
        ...(dto.amount !== undefined
          ? { amount: centsToDecimal(toCents(dto.amount)) }
          : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.method !== undefined ? { method: dto.method } : {}),
        ...(dto.reference !== undefined ? { reference: dto.reference?.trim() || null } : {}),
        ...(dto.entryDate !== undefined ? { entry_date: new Date(dto.entryDate) } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        ...(dto.attachments !== undefined ? { attachments: dto.attachments as any } : {}),
      },
    });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'FINANCE_ENTRY_UPDATED',
      details: {
        entryId: updated.id,
        entryType: updated.entry_type,
        category: updated.category,
        amount: updated.amount.toString(),
        currency: updated.currency,
      },
    });

    return { status: 'success', data: updated };
  }

  async voidEntry(
    id: string,
    dto: VoidFinanceEntryDto,
    actor: { id: string; email: string },
  ) {
    const existing = await this.prisma.financeEntry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Finance entry not found.');
    if (existing.status === 'VOID') {
      throw new BadRequestException('Finance entry is already voided.');
    }

    const updated = await this.prisma.financeEntry.update({
      where: { id },
      data: {
        status: 'VOID',
        void_reason: dto.reason.trim(),
        voided_at: new Date(),
      },
    });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'FINANCE_ENTRY_VOIDED',
      details: {
        entryId: updated.id,
        entryType: updated.entry_type,
        reason: dto.reason.trim(),
      },
    });

    return { status: 'success', data: updated };
  }
}
