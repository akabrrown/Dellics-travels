import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { Prisma } from '@prisma/client';
import { DELLICS_SHARED } from '@dellics/config';
import { SimpleA4Pdf } from './pdf-builder.util';
import {
  amountToWords,
  DOC_NAVY,
  DOC_ORANGE,
  DOC_SLATE,
  DOC_MUTED,
  drawDellicsDocFooter,
  drawDellicsDocHeader,
  getCompanyPaymentLines,
} from './doc-templates.util';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { getAdminPortalUrl, sendResendEmail } from '../common/utils/resend.util';
import {
  CreateInvoiceDto,
  InvoiceItemDto,
  RecordPaymentDto,
  TaxLineDto,
  UpdateInvoiceDto,
  VoidInvoiceDto,
} from './dto/invoice.dto';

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

function formatMoney(currency: string, val: number | string | Prisma.Decimal): string {
  const num = Number(typeof val === 'object' ? val.toString() : val) || 0;
  return `${currency} ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

@Injectable()
export class InvoicesService {
  private readonly logger = new Logger(InvoicesService.name);
  private cachedLogoBuffer: Buffer | null | undefined = undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
  ) {}

  private getLogoBuffer(): Buffer | null {
    if (this.cachedLogoBuffer !== undefined) return this.cachedLogoBuffer;
    const candidates = [
      path.join(__dirname, 'assets', 'logo.jpeg'),
      path.resolve(process.cwd(), 'src', 'invoices', 'assets', 'logo.jpeg'),
      path.resolve(process.cwd(), 'apps', 'api', 'src', 'invoices', 'assets', 'logo.jpeg'),
      path.resolve(process.cwd(), '..', 'admin', 'public', 'logo.jpeg'),
      path.resolve(process.cwd(), 'apps', 'admin', 'public', 'logo.jpeg'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        try {
          this.cachedLogoBuffer = fs.readFileSync(p);
          return this.cachedLogoBuffer;
        } catch {
          // try next path
        }
      }
    }
    this.cachedLogoBuffer = null;
    return null;
  }

  private getPdfStatusStamp(inv: {
    status: string;
    amountPaid: number;
    balanceDue: number;
  }): 'UNPAID' | 'PART-PAID' | 'PAID' | 'VOID' {
    if (inv.status === 'VOID') return 'VOID';
    if (toCents(inv.balanceDue) <= 0) return 'PAID';
    if (toCents(inv.amountPaid) > 0) return 'PART-PAID';
    return 'UNPAID';
  }

  private computeTotals(
    items: InvoiceItemDto[],
    discountAmount: number,
    taxLines: TaxLineDto[],
    amountPaidCents = 0,
  ) {
    if (!items || items.length === 0) {
      throw new BadRequestException('At least one line item is required.');
    }

    const computedItems = items.map((item, idx) => {
      const unitCents = toCents(item.unitPrice);
      const lineCents = unitCents * item.quantity;
      return {
        item_type: item.itemType || 'FLIGHT',
        description: item.description.trim(),
        passenger_name: item.passengerName?.trim() || null,
        quantity: item.quantity,
        unit_price: centsToDecimal(unitCents),
        line_total: centsToDecimal(lineCents),
        airline: item.airline?.trim() || null,
        route: item.route?.trim() || null,
        travel_date: item.travelDate?.trim() || null,
        ticket_number: item.ticketNumber?.trim() || null,
        lineCents,
        sort_order: idx,
      };
    });

    const subtotalCents = computedItems.reduce((sum, i) => sum + i.lineCents, 0);
    const discountCents = Math.min(subtotalCents, Math.max(0, toCents(discountAmount || 0)));
    const taxableBaseCents = Math.max(0, subtotalCents - discountCents);

    const computedTaxes = (taxLines || [])
      .filter((t) => t.name && t.name.trim())
      .map((t) => {
        const rate = Math.max(0, Number(t.rate) || 0);
        const taxCents = Math.round((taxableBaseCents * rate) / 100);
        return {
          name: t.name.trim(),
          rate,
          amount: Number(centsToDecimal(taxCents).toString()),
          taxCents,
        };
      });

    const taxTotalCents = computedTaxes.reduce((sum, t) => sum + t.taxCents, 0);
    const totalCents = taxableBaseCents + taxTotalCents;
    const balanceDueCents = Math.max(0, totalCents - amountPaidCents);

    return {
      computedItems,
      subtotal: centsToDecimal(subtotalCents),
      discount_amount: centsToDecimal(discountCents),
      tax_lines: computedTaxes.map(({ name, rate, amount }) => ({ name, rate, amount })),
      tax_total: centsToDecimal(taxTotalCents),
      total: centsToDecimal(totalCents),
      balance_due: centsToDecimal(balanceDueCents),
      totalCents,
      balanceDueCents,
    };
  }

  private resolveStatus(params: {
    baseStatus: string;
    dueDate: Date;
    amountPaidCents: number;
    balanceDueCents: number;
  }): string {
    if (params.baseStatus === 'VOID') return 'VOID';
    if (params.baseStatus === 'DRAFT') return 'DRAFT';
    if (params.balanceDueCents <= 0) return 'PAID';
    if (params.amountPaidCents > 0) {
      return params.dueDate < new Date() ? 'OVERDUE' : 'PART_PAID';
    }
    if (params.dueDate < new Date()) return 'OVERDUE';
    return 'SENT';
  }

  private formatInvoice(inv: any) {
    const amountPaidCents = toCents(inv.amount_paid);
    const balanceDueCents = toCents(inv.balance_due);
    const effectiveStatus = this.resolveStatus({
      baseStatus: inv.status,
      dueDate: new Date(inv.due_date),
      amountPaidCents,
      balanceDueCents,
    });

    const totalCents = toCents(inv.total);
    const percentPaid =
      totalCents > 0
        ? Math.min(100, Math.round((amountPaidCents / totalCents) * 100))
        : 0;

    // Compute running balanceAfter chronologically in exact integer cents
    const chronoPayments = [...(inv.payments || [])].sort((a: any, b: any) => {
      const da = new Date(a.paid_at).getTime();
      const db = new Date(b.paid_at).getTime();
      if (da !== db) return da - db;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
    let runningPaidCents = 0;
    const chronoWithBalance = chronoPayments.map((p: any) => {
      const payCents = toCents(p.amount);
      runningPaidCents += payCents;
      const balanceAfterCents = Math.max(0, totalCents - runningPaidCents);
      return {
        id: p.id,
        paidAt: p.paid_at,
        amount: Number(p.amount.toString()),
        method: p.method,
        reference: p.reference || '',
        notes: p.notes || '',
        recordedBy: p.recorded_by || '',
        balanceAfter: Number(centsToDecimal(balanceAfterCents).toString()),
      };
    });
    const paymentsNewestFirst = [...chronoWithBalance].reverse();

    return {
      id: inv.id,
      invoiceNumber: inv.invoice_number,
      status: effectiveStatus,
      storedStatus: inv.status,
      percentPaid,
      issueDate: inv.issue_date,
      dueDate: inv.due_date,
      customerId: inv.customer_id || null,
      customerName: inv.customer_name,
      customerEmail: inv.customer_email || null,
      customerPhone: inv.customer_phone || '',
      customerAddress: inv.customer_address || '',
      partnerId: inv.partner_id || null,
      partnerName: inv.partner?.name || inv.partner_name || '',
      bookingReference: inv.booking_reference || '',
      ticketNumbers: inv.ticket_numbers || [],
      currency: inv.currency,
      subtotal: Number(inv.subtotal.toString()),
      discountAmount: Number(inv.discount_amount.toString()),
      taxLines: Array.isArray(inv.tax_lines) ? inv.tax_lines : [],
      taxTotal: Number(inv.tax_total.toString()),
      total: Number(inv.total.toString()),
      amountPaid: Number(inv.amount_paid.toString()),
      balanceDue: Number(inv.balance_due.toString()),
      notes: inv.notes || '',
      voidReason: inv.void_reason || '',
      sentAt: inv.sent_at,
      voidedAt: inv.voided_at,
      createdBy: inv.created_by || '',
      createdAt: inv.created_at,
      updatedAt: inv.updated_at,
      items: (inv.items || []).map((it: any) => ({
        id: it.id,
        itemType: it.item_type,
        description: it.description,
        passengerName: it.passenger_name || '',
        quantity: it.quantity,
        unitPrice: Number(it.unit_price.toString()),
        lineTotal: Number(it.line_total.toString()),
        airline: it.airline || '',
        route: it.route || '',
        travelDate: it.travel_date || '',
        ticketNumber: it.ticket_number || '',
      })),
      payments: paymentsNewestFirst,
    };
  }

  private async getNextInvoiceNumber(year: number): Promise<string> {
    const prefix = `DT-INV-${year}-`;
    const latest = await this.prisma.manualInvoice.findFirst({
      where: { invoice_number: { startsWith: prefix } },
      orderBy: { invoice_number: 'desc' },
      select: { invoice_number: true },
    });

    let seq = 1;
    if (latest?.invoice_number) {
      const tail = latest.invoice_number.slice(prefix.length);
      const parsed = parseInt(tail, 10);
      if (!Number.isNaN(parsed)) seq = parsed + 1;
    }
    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  async findAll(query: { search?: string; status?: string }) {
    const search = query.search?.trim();
    const status = query.status?.trim().toUpperCase();

    const rows = await this.prisma.manualInvoice.findMany({
      where: {
        ...(search
          ? {
              OR: [
                { invoice_number: { contains: search, mode: 'insensitive' } },
                { customer_name: { contains: search, mode: 'insensitive' } },
                { customer_email: { contains: search, mode: 'insensitive' } },
                { booking_reference: { contains: search, mode: 'insensitive' } },
                { partner_name: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        partner: { select: { id: true, name: true } },
        items: { orderBy: { sort_order: 'asc' } },
        payments: { orderBy: { paid_at: 'desc' } },
      },
      orderBy: { created_at: 'desc' },
    });

    const allFormatted = rows.map((r) => this.formatInvoice(r));

    const currencyMap = new Map<
      string,
      { invoicedCents: number; receivedCents: number; outstandingCents: number; overdueCount: number }
    >();
    let totalOverdueCount = 0;
    for (const inv of allFormatted) {
      if (inv.status === 'VOID') continue;
      const cur = inv.currency || 'GHS';
      const entry = currencyMap.get(cur) || {
        invoicedCents: 0,
        receivedCents: 0,
        outstandingCents: 0,
        overdueCount: 0,
      };
      entry.invoicedCents += toCents(inv.total);
      entry.receivedCents += toCents(inv.amountPaid);
      entry.outstandingCents += toCents(inv.balanceDue);
      if (inv.status === 'OVERDUE') {
        entry.overdueCount += 1;
        totalOverdueCount += 1;
      }
      currencyMap.set(cur, entry);
    }

    const byCurrency = Array.from(currencyMap.entries()).map(([cur, v]) => ({
      currency: cur,
      totalInvoiced: Number(centsToDecimal(v.invoicedCents).toString()),
      totalReceived: Number(centsToDecimal(v.receivedCents).toString()),
      totalOutstanding: Number(centsToDecimal(v.outstandingCents).toString()),
      overdueCount: v.overdueCount,
    }));

    let formatted = allFormatted;
    if (status && status !== 'ALL') {
      if (status === 'UNPAID') {
        formatted = formatted.filter(
          (inv) =>
            inv.status !== 'DRAFT' &&
            inv.status !== 'VOID' &&
            toCents(inv.amountPaid) === 0 &&
            toCents(inv.balanceDue) > 0,
        );
      } else {
        formatted = formatted.filter((inv) => inv.status === status);
      }
    }

    return {
      status: 'success',
      data: formatted,
      summary: {
        byCurrency,
        overdueCount: totalOverdueCount,
      },
    };
  }

  async findOne(id: string) {
    const inv = await this.prisma.manualInvoice.findUnique({
      where: { id },
      include: {
        partner: { select: { id: true, name: true } },
        items: { orderBy: { sort_order: 'asc' } },
        payments: { orderBy: { paid_at: 'desc' } },
      },
    });
    if (!inv) throw new NotFoundException('Invoice not found.');

    const logs = await this.prisma.adminAuditLog.findMany({
      where: {
        action: {
          in: [
            'INVOICE_CREATED',
            'INVOICE_UPDATED',
            'INVOICE_PAYMENT_RECORDED',
            'INVOICE_SENT',
            'INVOICE_REMINDER_SENT',
            'INVOICE_RECEIPT_DOWNLOADED',
            'INVOICE_VOIDED',
          ],
        },
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    const activity = logs
      .filter((l: any) => l?.details?.invoiceId === id)
      .map((l: any) => ({
        id: l.id,
        action: l.action,
        actorEmail: l.actor_email,
        targetEmail: l.target_email || null,
        details: l.details || {},
        createdAt: l.created_at,
      }));

    return {
      status: 'success',
      data: {
        ...this.formatInvoice(inv),
        activity,
      },
    };
  }

  async create(dto: CreateInvoiceDto, actor: { id: string; email: string }) {
    const issueDate = dto.issueDate ? new Date(dto.issueDate) : new Date();
    const dueDate = new Date(dto.dueDate);
    const year = issueDate.getFullYear();

    let partnerName: string | null = null;
    if (dto.partnerId) {
      const partner = await this.prisma.partner.findUnique({
        where: { id: dto.partnerId },
      });
      if (!partner) throw new BadRequestException('Selected partner not found.');
      partnerName = partner.name;
    }

    const totals = this.computeTotals(
      dto.items,
      dto.discountAmount || 0,
      dto.taxLines || [],
      0,
    );

    const requestedStatus = dto.status === 'SENT' ? 'SENT' : 'DRAFT';
    const finalStatus = this.resolveStatus({
      baseStatus: requestedStatus,
      dueDate,
      amountPaidCents: 0,
      balanceDueCents: totals.balanceDueCents,
    });

    const cleanTickets = (dto.ticketNumbers || [])
      .map((t) => t.trim())
      .filter(Boolean);

    let created: any = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const invoiceNumber = await this.getNextInvoiceNumber(year);
      try {
        created = await this.prisma.manualInvoice.create({
          data: {
            invoice_number: invoiceNumber,
            status: finalStatus,
            issue_date: issueDate,
            due_date: dueDate,
            customer_id: dto.customerId || null,
            customer_name: dto.customerName.trim(),
            customer_email: dto.customerEmail?.trim() || null,
            customer_phone: dto.customerPhone?.trim() || null,
            customer_address: dto.customerAddress?.trim() || null,
            partner_id: dto.partnerId || null,
            partner_name: partnerName,
            booking_reference: dto.bookingReference?.trim() || null,
            ticket_numbers: cleanTickets,
            currency: dto.currency || 'GHS',
            subtotal: totals.subtotal,
            discount_amount: totals.discount_amount,
            tax_lines: totals.tax_lines,
            tax_total: totals.tax_total,
            total: totals.total,
            amount_paid: centsToDecimal(0),
            balance_due: totals.balance_due,
            notes: dto.notes?.trim() || null,
            sent_at: finalStatus === 'SENT' ? new Date() : null,
            created_by: actor.email,
            items: {
              create: totals.computedItems.map((i) => ({
                item_type: i.item_type,
                description: i.description,
                passenger_name: i.passenger_name,
                quantity: i.quantity,
                unit_price: i.unit_price,
                line_total: i.line_total,
                airline: i.airline,
                route: i.route,
                travel_date: i.travel_date,
                ticket_number: i.ticket_number,
                sort_order: i.sort_order,
              })),
            },
          },
          include: {
            partner: { select: { id: true, name: true } },
            items: { orderBy: { sort_order: 'asc' } },
            payments: { orderBy: { paid_at: 'desc' } },
          },
        });
        break;
      } catch (err: any) {
        if (err?.code === 'P2002' && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'INVOICE_CREATED',
      details: {
        invoiceId: created.id,
        invoiceNumber: created.invoice_number,
        total: created.total.toString(),
        currency: created.currency,
        status: created.status,
      },
    });

    return { status: 'success', data: this.formatInvoice(created) };
  }

  async update(
    id: string,
    dto: UpdateInvoiceDto,
    actor: { id: string; email: string },
  ) {
    const existing = await this.prisma.manualInvoice.findUnique({
      where: { id },
      include: { items: { orderBy: { sort_order: 'asc' } } },
    });
    if (!existing) throw new NotFoundException('Invoice not found.');
    if (existing.status === 'VOID') {
      throw new BadRequestException('Voided invoices cannot be edited.');
    }

    let partnerId = existing.partner_id;
    let partnerName = existing.partner_name;
    if (dto.partnerId !== undefined) {
      if (!dto.partnerId) {
        partnerId = null;
        partnerName = null;
      } else {
        const partner = await this.prisma.partner.findUnique({
          where: { id: dto.partnerId },
        });
        if (!partner) throw new BadRequestException('Selected partner not found.');
        partnerId = partner.id;
        partnerName = partner.name;
      }
    }

    const itemsToUse: InvoiceItemDto[] =
      dto.items ??
      existing.items.map((it) => ({
        itemType: it.item_type,
        description: it.description,
        passengerName: it.passenger_name || undefined,
        quantity: it.quantity,
        unitPrice: Number(it.unit_price.toString()),
        airline: it.airline || undefined,
        route: it.route || undefined,
        travelDate: it.travel_date || undefined,
        ticketNumber: it.ticket_number || undefined,
      }));

    const discountToUse =
      dto.discountAmount !== undefined
        ? dto.discountAmount
        : Number(existing.discount_amount.toString());

    const taxLinesToUse: TaxLineDto[] =
      dto.taxLines !== undefined
        ? dto.taxLines
        : Array.isArray(existing.tax_lines)
        ? (existing.tax_lines as any[])
        : [];

    const amountPaidCents = toCents(existing.amount_paid);
    const totals = this.computeTotals(
      itemsToUse,
      discountToUse,
      taxLinesToUse,
      amountPaidCents,
    );

    const dueDate = dto.dueDate ? new Date(dto.dueDate) : existing.due_date;
    const baseStatus = dto.status ?? existing.status;
    const nextStatus = this.resolveStatus({
      baseStatus,
      dueDate,
      amountPaidCents,
      balanceDueCents: totals.balanceDueCents,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.items !== undefined) {
        await tx.manualInvoiceItem.deleteMany({ where: { invoice_id: id } });
      }
      return tx.manualInvoice.update({
        where: { id },
        data: {
          ...(dto.issueDate !== undefined ? { issue_date: new Date(dto.issueDate) } : {}),
          ...(dto.dueDate !== undefined ? { due_date: dueDate } : {}),
          ...(dto.customerId !== undefined ? { customer_id: dto.customerId || null } : {}),
          ...(dto.customerName !== undefined
            ? { customer_name: dto.customerName.trim() }
            : {}),
          ...(dto.customerEmail !== undefined
            ? { customer_email: dto.customerEmail?.trim() || null }
            : {}),
          ...(dto.customerPhone !== undefined
            ? { customer_phone: dto.customerPhone?.trim() || null }
            : {}),
          ...(dto.customerAddress !== undefined
            ? { customer_address: dto.customerAddress?.trim() || null }
            : {}),
          partner_id: partnerId,
          partner_name: partnerName,
          ...(dto.bookingReference !== undefined
            ? { booking_reference: dto.bookingReference?.trim() || null }
            : {}),
          ...(dto.ticketNumbers !== undefined
            ? {
                ticket_numbers: dto.ticketNumbers
                  .map((t) => t.trim())
                  .filter(Boolean),
              }
            : {}),
          ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
          status: nextStatus,
          subtotal: totals.subtotal,
          discount_amount: totals.discount_amount,
          tax_lines: totals.tax_lines,
          tax_total: totals.tax_total,
          total: totals.total,
          balance_due: totals.balance_due,
          ...(dto.items !== undefined
            ? {
                items: {
                  create: totals.computedItems.map((i) => ({
                    item_type: i.item_type,
                    description: i.description,
                    passenger_name: i.passenger_name,
                    quantity: i.quantity,
                    unit_price: i.unit_price,
                    line_total: i.line_total,
                    airline: i.airline,
                    route: i.route,
                    travel_date: i.travel_date,
                    ticket_number: i.ticket_number,
                    sort_order: i.sort_order,
                  })),
                },
              }
            : {}),
        },
        include: {
          partner: { select: { id: true, name: true } },
          items: { orderBy: { sort_order: 'asc' } },
          payments: { orderBy: { paid_at: 'desc' } },
        },
      });
    }, { maxWait: 10000, timeout: 20000 });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'INVOICE_UPDATED',
      details: {
        invoiceId: updated.id,
        invoiceNumber: updated.invoice_number,
        total: updated.total.toString(),
        status: updated.status,
      },
    });

    return { status: 'success', data: this.formatInvoice(updated) };
  }

  async recordPayment(
    id: string,
    dto: RecordPaymentDto,
    actor: { id: string; email: string },
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const inv = await tx.manualInvoice.findUnique({ where: { id } });
      if (!inv) throw new NotFoundException('Invoice not found.');
      if (inv.status === 'VOID') {
        throw new BadRequestException('Cannot record payment on a voided invoice.');
      }

      const payCents = toCents(dto.amount);
      if (payCents <= 0) {
        throw new BadRequestException('Payment amount must be greater than 0.');
      }

      const currentBalanceCents = toCents(inv.balance_due);
      if (payCents > currentBalanceCents) {
        throw new BadRequestException(
          `Payment (${centsToDecimal(payCents)}) cannot exceed balance due (${centsToDecimal(currentBalanceCents)}).`,
        );
      }

      const newPaidCents = toCents(inv.amount_paid) + payCents;
      const newBalanceCents = Math.max(0, toCents(inv.total) - newPaidCents);
      const nextStatus = this.resolveStatus({
        baseStatus: inv.status === 'DRAFT' ? 'SENT' : inv.status,
        dueDate: new Date(inv.due_date),
        amountPaidCents: newPaidCents,
        balanceDueCents: newBalanceCents,
      });

      await tx.manualInvoicePayment.create({
        data: {
          invoice_id: id,
          paid_at: dto.paidAt ? new Date(dto.paidAt) : new Date(),
          amount: centsToDecimal(payCents),
          method: dto.method,
          reference: dto.reference?.trim() || null,
          notes: dto.notes?.trim() || null,
          recorded_by: actor.email,
        },
      });

      return tx.manualInvoice.update({
        where: { id },
        data: {
          amount_paid: centsToDecimal(newPaidCents),
          balance_due: centsToDecimal(newBalanceCents),
          status: nextStatus,
        },
        include: {
          partner: { select: { id: true, name: true } },
          items: { orderBy: { sort_order: 'asc' } },
          payments: { orderBy: { paid_at: 'desc' } },
        },
      });
    }, { maxWait: 10000, timeout: 20000 });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'INVOICE_PAYMENT_RECORDED',
      details: {
        invoiceId: updated.id,
        invoiceNumber: updated.invoice_number,
        paymentAmount: dto.amount,
        method: dto.method,
        balanceDue: updated.balance_due.toString(),
        status: updated.status,
      },
    });

    return { status: 'success', data: this.formatInvoice(updated) };
  }

  async voidInvoice(
    id: string,
    dto: VoidInvoiceDto,
    actor: { id: string; email: string },
  ) {
    const existing = await this.prisma.manualInvoice.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Invoice not found.');
    if (existing.status === 'VOID') {
      throw new BadRequestException('Invoice is already voided.');
    }

    const updated = await this.prisma.manualInvoice.update({
      where: { id },
      data: {
        status: 'VOID',
        void_reason: dto.reason.trim(),
        voided_at: new Date(),
      },
      include: {
        partner: { select: { id: true, name: true } },
        items: { orderBy: { sort_order: 'asc' } },
        payments: { orderBy: { paid_at: 'desc' } },
      },
    });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'INVOICE_VOIDED',
      details: {
        invoiceId: updated.id,
        invoiceNumber: updated.invoice_number,
        reason: dto.reason.trim(),
      },
    });

    return { status: 'success', data: this.formatInvoice(updated) };
  }

  async removeDraft(id: string, actor: { id: string; email: string }) {
    const existing = await this.prisma.manualInvoice.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Invoice not found.');
    if (existing.status !== 'DRAFT') {
      throw new BadRequestException(
        'Issued invoices cannot be deleted. Use Void with a reason instead.',
      );
    }

    await this.prisma.manualInvoice.delete({ where: { id } });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'INVOICE_DRAFT_DELETED',
      details: {
        invoiceId: id,
        invoiceNumber: existing.invoice_number,
      },
    });

    return {
      status: 'success',
      message: `Draft invoice ${existing.invoice_number} deleted.`,
    };
  }

  async generatePdfBuffer(id: string): Promise<{ filename: string; buffer: Buffer }> {
    const { data: inv } = await this.findOne(id);
    const pdf = new SimpleA4Pdf();
    const logoBuf = this.getLogoBuffer();

    drawDellicsDocHeader(pdf, logoBuf);

    // Title & Top Reference Boxes
    pdf.text('INVOICE', 36, 102, { bold: true, size: 17, color: DOC_NAVY });
    pdf.text('Customer copy | Travel services and payment details', 36, 122, {
      size: 8.5,
      color: DOC_MUTED,
    });

    const pdfStamp = this.getPdfStatusStamp(inv);
    const stampBg =
      pdfStamp === 'PAID'
        ? '#059669'
        : pdfStamp === 'PART-PAID'
        ? '#D97706'
        : pdfStamp === 'VOID'
        ? '#475569'
        : '#DC2626';
    pdf.box(464, 102, 95, 20, { fillHex: stampBg, strokeHex: '#FFFFFF', lineWidth: 0.75 });
    pdf.text(pdfStamp, 464, 107, { bold: true, size: 9, color: '#FFFFFF', alignRightWidth: 88 });

    let y = 138;
    const drawMetaBox = (x: number, w: number, label: string, val: string) => {
      pdf.text(label, x, y, { size: 7.5, bold: true, color: DOC_MUTED });
      pdf.box(x, y + 10, w, 20, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.6 });
      pdf.text(val || '-', x + 6, y + 16, { size: 8.5, bold: true, color: '#0F172A' });
    };
    drawMetaBox(36, 168, 'Invoice number', inv.invoiceNumber);
    drawMetaBox(212, 168, 'Issue date', new Date(inv.issueDate).toLocaleDateString('en-GB'));
    drawMetaBox(388, 171, 'Payment due date', new Date(inv.dueDate).toLocaleDateString('en-GB'));

    // 01 Bill to / booking details
    y += 40;
    pdf.rect(36, y, 4, 14, DOC_ORANGE);
    pdf.text('01  Bill to / booking details', 46, y + 2, { bold: true, size: 10, color: DOC_NAVY });
    y += 20;

    const drawField = (x: number, w: number, label: string, val: string) => {
      pdf.text(label, x, y, { size: 7.5, color: DOC_MUTED });
      pdf.box(x, y + 9, w, 19, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
      pdf.text((val || '-').slice(0, 48), x + 6, y + 14.5, { size: 8.5, color: '#0F172A' });
    };

    drawField(36, 256, 'Customer / company name', inv.customerName);
    drawField(302, 257, 'Booking / quotation reference', inv.bookingReference || '-');
    y += 34;
    drawField(36, 256, 'Email address', inv.customerEmail || '-');
    drawField(302, 257, 'Phone / WhatsApp', inv.customerPhone || '-');
    y += 34;
    drawField(
      36,
      190,
      'Destination / route',
      (inv as any).destinationRoute || inv.items?.[0]?.route || '-',
    );
    drawField(
      234,
      180,
      'Travel / service dates',
      (inv as any).travelDates || inv.items?.[0]?.travelDate || '-',
    );
    drawField(422, 137, 'Currency', inv.currency);
    y += 36;

    // 02 Itemized services
    pdf.rect(36, y, 4, 14, DOC_ORANGE);
    pdf.text('02  Itemized services', 46, y + 2, { bold: true, size: 10, color: DOC_NAVY });
    y += 20;

    pdf.rect(36, y, 523, 21, DOC_NAVY);
    pdf.text('#', 44, y + 6.5, { bold: true, size: 8, color: '#FFFFFF' });
    pdf.text('Service / description', 68, y + 6.5, { bold: true, size: 8, color: '#FFFFFF' });
    pdf.text('Qty', 345, y + 6.5, { bold: true, size: 8, color: '#FFFFFF', alignRightWidth: 35 });
    pdf.text('Unit price', 390, y + 6.5, { bold: true, size: 8, color: '#FFFFFF', alignRightWidth: 75 });
    pdf.text('Amount', 475, y + 6.5, { bold: true, size: 8, color: '#FFFFFF', alignRightWidth: 76 });
    y += 24;

    inv.items.forEach((item: any, idx: number) => {
      if (y > 620) {
        drawDellicsDocFooter(pdf, 'CUSTOMER INVOICE');
        pdf.addPage();
        drawDellicsDocHeader(pdf, logoBuf);
        y = 104;
      }
      pdf.text(String(idx + 1), 44, y + 2, { size: 8.5, color: DOC_MUTED });
      let nextY = pdf.wrapText(item.description, 68, y + 2, 46, 10.5, { size: 8.5, color: '#0F172A' });
      const meta = [
        item.passengerName ? `Pax: ${item.passengerName}` : '',
        item.airline ? `Airline: ${item.airline}` : '',
        item.route ? `Route: ${item.route}` : '',
        item.ticketNumber ? `Ticket: ${item.ticketNumber}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      if (meta) {
        nextY = pdf.wrapText(meta, 68, nextY, 48, 9.5, { size: 7.5, color: DOC_MUTED });
      }
      pdf.text(String(item.quantity), 345, y + 2, { size: 8.5, alignRightWidth: 35 });
      pdf.text(formatMoney(inv.currency, item.unitPrice), 390, y + 2, {
        size: 8.5,
        alignRightWidth: 75,
      });
      pdf.text(formatMoney(inv.currency, item.lineTotal), 475, y + 2, {
        bold: true,
        size: 8.5,
        alignRightWidth: 76,
      });
      y = Math.max(y + 18, nextY + 3);
      pdf.line(36, y, 559, y, '#E2E8F0', 0.6);
      y += 4;
    });

    if (y > 570) {
      drawDellicsDocFooter(pdf, 'CUSTOMER INVOICE');
      pdf.addPage();
      drawDellicsDocHeader(pdf, logoBuf);
      y = 104;
    }

    y += 10;
    const leftY = y;
    const paymentLines = getCompanyPaymentLines();

    // Left: PAYMENT INSTRUCTIONS
    pdf.text('PAYMENT INSTRUCTIONS', 36, y, { bold: true, size: 8.5, color: DOC_NAVY });
    pdf.text('Payment method / reference', 36, y + 14, { size: 7.5, color: DOC_MUTED });
    pdf.box(36, y + 23, 255, 19, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
    pdf.text(inv.bookingReference || inv.invoiceNumber, 42, y + 29, { size: 8.2, color: '#0F172A' });

    pdf.text('Approved bank / mobile money', 36, y + 48, { size: 7.5, color: DOC_MUTED });
    pdf.box(36, y + 57, 255, 34, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
    let py = y + 63;
    for (const ln of paymentLines.slice(0, 2)) {
      py = pdf.wrapText(ln, 42, py, 44, 10, { size: 7.5, color: '#0F172A' });
    }

    pdf.text('Terms / cancellation conditions / notes', 36, y + 97, { size: 7.5, color: DOC_MUTED });
    pdf.box(36, y + 106, 255, 36, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
    if (inv.notes) {
      pdf.wrapText(inv.notes, 42, y + 112, 44, 10, { size: 7.5, color: DOC_SLATE });
    }

    // Right: INVOICE SUMMARY
    let sy = leftY;
    pdf.text('INVOICE SUMMARY', 308, sy, { bold: true, size: 8.5, color: DOC_NAVY });
    sy += 14;
    const drawSumRow = (label: string, val: string, bold = false, color = '#0F172A') => {
      pdf.text(label, 308, sy + 5, { bold, size: bold ? 9 : 8.5, color });
      pdf.box(432, sy, 127, 19, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
      pdf.text(val, 436, sy + 5.5, { bold, size: bold ? 9 : 8.5, color, alignRightWidth: 118 });
      sy += 22;
    };
    drawSumRow('Subtotal', formatMoney(inv.currency, inv.subtotal));
    drawSumRow('Discount (-)', formatMoney(inv.currency, inv.discountAmount || 0));
    drawSumRow('Taxes / fees (+)', formatMoney(inv.currency, inv.taxTotal || 0));
    drawSumRow('Invoice total', formatMoney(inv.currency, inv.total), true, DOC_NAVY);
    drawSumRow('Amount paid (-)', formatMoney(inv.currency, inv.amountPaid || 0), false, '#059669');
    drawSumRow(
      'Balance due',
      toCents(inv.balanceDue) <= 0 && inv.status !== 'VOID'
        ? 'Fully paid'
        : formatMoney(inv.currency, inv.balanceDue),
      true,
      toCents(inv.balanceDue) <= 0 ? '#059669' : '#DC2626',
    );

    y = Math.max(leftY + 150, sy + 8);
    pdf.text(`Prepared by: ${inv.createdBy || 'Dellics Travels'}`, 36, y, { size: 8.5, color: DOC_SLATE });
    pdf.text(`Payment status: ${pdfStamp}`, 308, y, { size: 8.5, bold: true, color: DOC_NAVY });
    if (inv.voidReason) {
      y += 14;
      pdf.text(`VOIDED: ${inv.voidReason}`, 36, y, { bold: true, size: 8.5, color: '#DC2626' });
    }
    y += 16;
    pdf.text(
      'Thank you for choosing Dellics Travels. This invoice is not a payment receipt or booking confirmation.',
      36,
      y,
      { size: 8, color: DOC_MUTED },
    );

    drawDellicsDocFooter(pdf, 'CUSTOMER INVOICE');

    return {
      filename: `${inv.invoiceNumber}.pdf`,
      buffer: pdf.toBuffer(),
    };
  }

  private buildInvoiceEmailHtml(inv: any, isReminder = false): string {
    const adminUrl = getAdminPortalUrl();
    const logoUrl = `${adminUrl}/logo.jpeg`;
    const statementDate = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const dueDate = new Date(inv.dueDate).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const isPaid = toCents(inv.balanceDue) <= 0;
    const pct = inv.percentPaid || 0;
    const chronoPayments = [...(inv.payments || [])].reverse();
    const paymentRowsHtml =
      chronoPayments.length > 0
        ? `
          <table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:12px;">
            <thead>
              <tr style="background:#f1f5f9;text-align:left;color:#475569;">
                <th style="padding:6px 8px;">Date</th>
                <th style="padding:6px 8px;">Amount</th>
                <th style="padding:6px 8px;">Method</th>
                <th style="padding:6px 8px;">Reference</th>
                <th style="padding:6px 8px;text-align:right;">Balance After</th>
              </tr>
            </thead>
            <tbody>
              ${chronoPayments
                .map(
                  (p: any) => `
                <tr style="border-bottom:1px solid #e2e8f0;">
                  <td style="padding:6px 8px;">${new Date(p.paidAt).toLocaleDateString('en-GB')}</td>
                  <td style="padding:6px 8px;color:#059669;font-weight:bold;">${formatMoney(inv.currency, p.amount)}</td>
                  <td style="padding:6px 8px;">${p.method.replace('_', ' ')}</td>
                  <td style="padding:6px 8px;color:#64748b;">${p.reference || '-'}</td>
                  <td style="padding:6px 8px;text-align:right;font-weight:bold;">${formatMoney(inv.currency, p.balanceAfter ?? 0)}</td>
                </tr>`,
                )
                .join('')}
            </tbody>
          </table>`
        : '';

    return `
      <div style="font-family:sans-serif;max-width:640px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
        <div style="background:#0A0060;color:#fff;padding:18px 24px;display:flex;align-items:center;gap:14px;">
          <img src="${logoUrl}" alt="Dellics Travels" style="width:48px;height:48px;border-radius:8px;background:#fff;padding:2px;object-fit:contain;" />
          <div>
            <div style="font-size:18px;font-weight:bold;">DELLICS TRAVELS</div>
            <div style="font-size:11px;color:#F4740D;font-weight:bold;">${isReminder ? 'BALANCE REMINDER' : 'INVOICE'} · ${inv.invoiceNumber}</div>
          </div>
        </div>
        <div style="padding:24px;">
          <p>Hello ${inv.customerName},</p>
          <p>${
            isReminder
              ? `This is a friendly reminder regarding the outstanding balance on your invoice <strong>${inv.invoiceNumber}</strong>.`
              : `Please find attached your invoice <strong>${inv.invoiceNumber}</strong>.`
          }</p>
          <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:16px;margin:16px 0;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <strong style="color:#0A0060;font-size:13px;">PAYMENT SUMMARY</strong>
              <span style="font-size:11px;color:#64748b;">Statement as of ${statementDate}</span>
            </div>
            <p style="margin:4px 0;font-size:13px;"><strong>Total amount due:</strong> ${formatMoney(inv.currency, inv.total)}</p>
            <p style="margin:4px 0;font-size:13px;color:#059669;"><strong>Amount paid so far:</strong> ${formatMoney(inv.currency, inv.amountPaid)} (${pct}% paid)</p>
            <p style="margin:6px 0;font-size:15px;color:${isPaid ? '#059669' : inv.status === 'OVERDUE' ? '#dc2626' : '#F4740D'};">
              <strong>Balance remaining: ${isPaid ? 'Fully paid' : formatMoney(inv.currency, inv.balanceDue)}</strong>
            </p>
            ${
              !isPaid
                ? `<p style="margin:8px 0 0;font-size:12px;color:#334155;"><strong>Due date:</strong> ${dueDate} — Please pay the balance of <strong>${formatMoney(inv.currency, inv.balanceDue)}</strong> by ${dueDate}.</p>`
                : ''
            }
            ${paymentRowsHtml}
          </div>
          <p style="font-size:12px;color:#64748b;margin-top:20px;">
            ${DELLICS_SHARED.hq.address} | ${DELLICS_SHARED.hq.postalAddress}<br/>
            ${DELLICS_SHARED.phones.primary} | ${DELLICS_SHARED.emails.travelsInfo}
          </p>
        </div>
      </div>
    `;
  }

  async sendInvoiceEmail(id: string, actor: { id: string; email: string }) {
    const { data: inv } = await this.findOne(id);
    if (inv.status === 'VOID') {
      throw new BadRequestException('Cannot email a voided invoice.');
    }
    if (!inv.customerEmail) {
      throw new BadRequestException(
        'Customer email is empty on this invoice. Add an email address before sending.',
      );
    }

    const { filename, buffer } = await this.generatePdfBuffer(id);
    const html = this.buildInvoiceEmailHtml(inv, false);

    if (!process.env.RESEND_API_KEY) {
      this.logger.log(
        `[DEV] Invoice email would be sent to ${inv.customerEmail} (${inv.invoiceNumber})`,
      );
      return {
        status: 'failed',
        sent: false,
        message:
          "We couldn't send the email. Download the PDF and send it manually, or try again later.",
      };
    }

    const emailRes = await sendResendEmail({
      to: inv.customerEmail,
      subject: `Dellics Travels Invoice ${inv.invoiceNumber}`,
      html,
      attachments: [
        {
          filename,
          content: buffer.toString('base64'),
        },
      ],
      logger: this.logger,
    });

    if (!emailRes.sent) {
      return {
        status: 'failed',
        sent: false,
        message:
          "We couldn't send the email. Download the PDF and send it manually, or try again later.",
      };
    }

    const nextStatus =
      inv.storedStatus === 'DRAFT'
        ? this.resolveStatus({
            baseStatus: 'SENT',
            dueDate: new Date(inv.dueDate),
            amountPaidCents: toCents(inv.amountPaid),
            balanceDueCents: toCents(inv.balanceDue),
          })
        : inv.storedStatus;

    await this.prisma.manualInvoice.update({
      where: { id },
      data: {
        sent_at: new Date(),
        status: nextStatus,
      },
    });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'INVOICE_SENT',
      targetEmail: inv.customerEmail,
      details: {
        invoiceId: id,
        invoiceNumber: inv.invoiceNumber,
        resendId: emailRes.id,
      },
    });

    return {
      status: 'success',
      sent: true,
      message: `Invoice ${inv.invoiceNumber} emailed to ${inv.customerEmail}.`,
    };
  }

  async sendBalanceReminder(id: string, actor: { id: string; email: string }) {
    const { data: inv } = await this.findOne(id);
    if (inv.status === 'VOID') {
      throw new BadRequestException('Cannot send a reminder for a voided invoice.');
    }
    if (toCents(inv.balanceDue) <= 0) {
      throw new BadRequestException('This invoice is already fully paid.');
    }
    if (!inv.customerEmail) {
      throw new BadRequestException(
        'Customer email is empty on this invoice. Add an email address before sending a reminder.',
      );
    }

    const { filename, buffer } = await this.generatePdfBuffer(id);
    const html = this.buildInvoiceEmailHtml(inv, true);

    if (!process.env.RESEND_API_KEY) {
      this.logger.log(
        `[DEV] Balance reminder email would be sent to ${inv.customerEmail} (${inv.invoiceNumber}, balance ${formatMoney(inv.currency, inv.balanceDue)})`,
      );
      return {
        status: 'failed',
        sent: false,
        message:
          "We couldn't send the email. Download the PDF and send it manually, or try again later.",
      };
    }

    const emailRes = await sendResendEmail({
      to: inv.customerEmail,
      subject: `Balance Reminder: Dellics Travels Invoice ${inv.invoiceNumber}`,
      html,
      attachments: [
        {
          filename,
          content: buffer.toString('base64'),
        },
      ],
      logger: this.logger,
    });

    if (!emailRes.sent) {
      return {
        status: 'failed',
        sent: false,
        message:
          "We couldn't send the email. Download the PDF and send it manually, or try again later.",
      };
    }

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'INVOICE_REMINDER_SENT',
      targetEmail: inv.customerEmail,
      details: {
        invoiceId: id,
        invoiceNumber: inv.invoiceNumber,
        balanceDue: inv.balanceDue,
        resendId: emailRes.id,
      },
    });

    return {
      status: 'success',
      sent: true,
      message: `Balance reminder emailed to ${inv.customerEmail}.`,
    };
  }

  async generatePaymentReceiptPdf(
    invoiceId: string,
    paymentId: string,
    actor: { id: string; email: string },
  ): Promise<{ filename: string; buffer: Buffer }> {
    const { data: inv } = await this.findOne(invoiceId);
    const payment = inv.payments.find((p: any) => p.id === paymentId);
    if (!payment) {
      throw new NotFoundException('Payment record not found on this invoice.');
    }

    const pdf = new SimpleA4Pdf();
    const logoBuf = this.getLogoBuffer();
    const receiptCode = `REC-${inv.invoiceNumber}-${payment.id.slice(0, 6).toUpperCase()}`;

    drawDellicsDocHeader(pdf, logoBuf);
    pdf.text('CUSTOMER PAYMENT RECEIPT', 36, 102, { bold: true, size: 15.5, color: DOC_NAVY });
    pdf.text('Verified payment acknowledgement for customer travel services.', 36, 120, {
      size: 8.5,
      color: DOC_MUTED,
    });

    let y = 136;
    pdf.rect(36, y, 523, 18, DOC_NAVY);
    pdf.text('01  Receipt & customer details', 44, y + 5, { bold: true, size: 9, color: '#FFFFFF' });
    y += 24;

    const drawBox = (x: number, w: number, label: string, val: string) => {
      pdf.text(label, x, y, { size: 7.5, color: DOC_MUTED });
      pdf.box(x, y + 9, w, 19, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
      pdf.text((val || '-').slice(0, 48), x + 6, y + 14.5, { size: 8.5, color: '#0F172A' });
    };
    drawBox(36, 168, 'Receipt No.', receiptCode);
    drawBox(212, 168, 'Date (DD/MM/YYYY)', new Date(payment.paidAt).toLocaleDateString('en-GB'));
    drawBox(388, 171, 'Booking / Invoice Ref.', inv.invoiceNumber);
    y += 33;
    drawBox(36, 256, 'Customer / Company Name', inv.customerName);
    drawBox(302, 257, 'Phone Number', inv.customerPhone || '-');
    y += 33;
    drawBox(36, 256, 'Email Address', inv.customerEmail || '-');
    drawBox(302, 257, 'Address (optional)', inv.customerAddress || '-');
    y += 36;

    pdf.rect(36, y, 523, 18, DOC_NAVY);
    pdf.text('02  Travel services & charges', 44, y + 5, { bold: true, size: 9, color: '#FFFFFF' });
    y += 22;

    pdf.rect(36, y, 523, 18, '#1E293B');
    pdf.text('No.', 44, y + 5, { bold: true, size: 7.8, color: '#FFFFFF' });
    pdf.text('Service / Description', 72, y + 5, { bold: true, size: 7.8, color: '#FFFFFF' });
    pdf.text('Qty', 350, y + 5, { bold: true, size: 7.8, color: '#FFFFFF', alignRightWidth: 30 });
    pdf.text('Unit price', 390, y + 5, { bold: true, size: 7.8, color: '#FFFFFF', alignRightWidth: 75 });
    pdf.text('Amount', 475, y + 5, { bold: true, size: 7.8, color: '#FFFFFF', alignRightWidth: 76 });
    y += 21;

    (inv.items || []).slice(0, 6).forEach((item: any, idx: number) => {
      pdf.text(String(idx + 1), 44, y + 2, { size: 8, color: DOC_MUTED });
      pdf.text(String(item.description || '').slice(0, 50), 72, y + 2, { size: 8 });
      pdf.text(String(item.quantity), 350, y + 2, { size: 8, alignRightWidth: 30 });
      pdf.text(formatMoney(inv.currency, item.unitPrice), 390, y + 2, { size: 8, alignRightWidth: 75 });
      pdf.text(formatMoney(inv.currency, item.lineTotal), 475, y + 2, { bold: true, size: 8, alignRightWidth: 76 });
      y += 16;
      pdf.line(36, y, 559, y, '#E2E8F0', 0.5);
      y += 3;
    });

    y += 8;
    pdf.rect(36, y, 523, 18, DOC_NAVY);
    pdf.text('03  Payment & balance', 44, y + 5, { bold: true, size: 9, color: '#FFFFFF' });
    y += 24;

    const pLeftY = y;
    drawBox(36, 170, 'Payment Method', payment.method.replace('_', ' '));
    drawBox(214, 78, 'Currency', inv.currency);
    y += 33;
    drawBox(36, 256, 'Transaction / Payment Reference', payment.reference || '-');
    y += 33;
    const isFullyPaid = toCents(inv.balanceDue) <= 0;
    drawBox(36, 256, 'Payment Status', isFullyPaid ? 'Paid in full' : 'Part-paid');

    let ry = pLeftY;
    const drawBal = (label: string, val: string, highlight = false) => {
      pdf.text(label, 308, ry + 5, { bold: highlight, size: 8.5, color: highlight ? DOC_NAVY : DOC_SLATE });
      pdf.box(432, ry, 127, 19, {
        fillHex: highlight ? '#FFF7ED' : '#F8FAFC',
        strokeHex: highlight ? DOC_ORANGE : '#CBD5E1',
        lineWidth: highlight ? 0.9 : 0.5,
      });
      pdf.text(val, 436, ry + 5.5, { bold: highlight, size: 8.5, color: '#0F172A', alignRightWidth: 118 });
      ry += 23;
    };
    const prevPaid = Math.max(0, Number(inv.amountPaid || 0) - Number(payment.amount || 0));
    drawBal('Total payable', formatMoney(inv.currency, inv.total));
    drawBal('Previously paid', formatMoney(inv.currency, prevPaid));
    drawBal('Received now', formatMoney(inv.currency, payment.amount), true);
    drawBal('Outstanding balance', isFullyPaid ? '0.00 (Paid)' : formatMoney(inv.currency, inv.balanceDue));

    y = Math.max(y + 34, ry + 4);
    pdf.text('Amount Received Now (in words, including currency)', 36, y, { size: 7.5, color: DOC_MUTED });
    pdf.box(36, y + 9, 523, 20, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
    pdf.text(amountToWords(Number(payment.amount || 0), inv.currency), 42, y + 15, {
      bold: true,
      size: 8.5,
      color: DOC_NAVY,
    });
    y += 36;

    pdf.rect(36, y, 523, 18, DOC_NAVY);
    pdf.text('04  Acknowledgement & authorization', 44, y + 5, { bold: true, size: 9, color: '#FFFFFF' });
    y += 24;

    drawBox(36, 220, 'Received / Issued By', payment.recordedBy || actor.email);
    drawBox(264, 130, 'Date Issued', new Date().toLocaleDateString('en-GB'));
    pdf.box(406, y + 6, 153, 52, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.8 });
    pdf.text('OFFICIAL STAMP', 406, y + 28, { size: 8, bold: true, color: DOC_MUTED, alignRightWidth: 112 });
    y += 34;
    drawBox(36, 220, 'Authorized Signature / Name', payment.recordedBy || 'Dellics Travels');
    y += 34;
    pdf.text(
      'Receipt acknowledges only the amount received above; it is not a booking confirmation or travel document.',
      36,
      y,
      { size: 7.5, color: DOC_MUTED },
    );

    drawDellicsDocFooter(pdf, 'SEE THE WORLD');

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'INVOICE_RECEIPT_DOWNLOADED',
      details: {
        invoiceId,
        invoiceNumber: inv.invoiceNumber,
        paymentId,
        amount: payment.amount,
      },
    });

    return {
      filename: `${receiptCode}.pdf`,
      buffer: pdf.toBuffer(),
    };
  }
}
