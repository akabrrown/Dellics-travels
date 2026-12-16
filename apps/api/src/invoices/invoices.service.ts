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

    const navy = '#0A0060';
    const orange = '#F4740D';
    const slate = '#334155';
    const muted = '#64748B';

    // Header Banner with embedded Dellics logo at top-left
    pdf.rect(0, 0, 595.28, 102, navy);
    const logoBuf = this.getLogoBuffer();
    if (logoBuf) {
      pdf.box(45, 21, 58, 58, { fillHex: '#FFFFFF', strokeHex: '#E2E8F0', lineWidth: 0.5 });
      pdf.jpegImage(logoBuf, 47, 23, 54, 54);
    }
    const brandX = logoBuf ? 114 : 45;
    pdf.text('DELLICS TRAVELS', brandX, 24, { bold: true, size: 19, color: '#FFFFFF' });
    pdf.text('CORPORATE & LEISURE TRAVEL MANAGEMENT', brandX, 46, {
      bold: true,
      size: 8.5,
      color: orange,
    });

    const iataNumber = (DELLICS_SHARED as any).iataNumber?.trim();
    if (iataNumber) {
      pdf.text(`IATA Accreditation No. ${iataNumber}`, brandX, 60, {
        size: 8,
        color: '#E2E8F0',
      });
    }

    const pdfStamp = this.getPdfStatusStamp(inv);
    const stampBg =
      pdfStamp === 'PAID'
        ? '#059669'
        : pdfStamp === 'PART-PAID'
        ? '#D97706'
        : pdfStamp === 'VOID'
        ? '#475569'
        : '#DC2626';

    pdf.text('INVOICE', 380, 22, {
      bold: true,
      size: 18,
      color: '#FFFFFF',
      alignRightWidth: 170,
    });
    pdf.text(inv.invoiceNumber, 380, 44, {
      size: 10,
      color: '#CBD5E1',
      alignRightWidth: 170,
    });
    pdf.box(455, 62, 95, 22, { fillHex: stampBg, strokeHex: '#FFFFFF', lineWidth: 1 });
    pdf.text(pdfStamp, 455, 68, {
      bold: true,
      size: 9.5,
      color: '#FFFFFF',
      alignRightWidth: 88,
    });

    // Company & Customer Blocks
    let y = 120;
    pdf.text('FROM:', 45, y, { bold: true, size: 9, color: slate });
    const fromEndY = pdf.wrapText(DELLICS_SHARED.hq.address, 45, y + 14, 45, 11, {
      size: 8.5,
      color: muted,
    });
    pdf.text(DELLICS_SHARED.hq.postalAddress, 45, fromEndY + 2, { size: 8.5, color: muted });
    pdf.text(
      `Tel: ${DELLICS_SHARED.phones.primary}  |  ${DELLICS_SHARED.emails.travelsInfo}`,
      45,
      fromEndY + 14,
      { size: 8.5, color: muted },
    );

    pdf.text('BILL TO:', 320, y, { bold: true, size: 9, color: slate });
    pdf.text(inv.customerName, 320, y + 14, { bold: true, size: 10, color: '#0F172A' });
    let cy = y + 28;
    if (inv.customerEmail) {
      pdf.text(inv.customerEmail, 320, cy, { size: 8.5, color: muted });
      cy += 12;
    }
    if (inv.customerPhone) {
      pdf.text(inv.customerPhone, 320, cy, { size: 8.5, color: muted });
      cy += 12;
    }
    if (inv.customerAddress) {
      cy = pdf.wrapText(inv.customerAddress, 320, cy, 42, 11, { size: 8.5, color: muted });
    }

    y = Math.max(fromEndY + 32, cy + 12);
    pdf.line(45, y, 550, y, '#E2E8F0', 1);
    y += 12;

    // Metadata Strip
    pdf.text('ISSUE DATE', 45, y, { bold: true, size: 8, color: muted });
    pdf.text('DUE DATE', 145, y, { bold: true, size: 8, color: muted });
    pdf.text('PARTNER / SUPPLIER', 245, y, { bold: true, size: 8, color: muted });
    pdf.text('BOOKING REF / PNR', 390, y, { bold: true, size: 8, color: muted });

    pdf.text(new Date(inv.issueDate).toLocaleDateString('en-GB'), 45, y + 12, { size: 9 });
    pdf.text(new Date(inv.dueDate).toLocaleDateString('en-GB'), 145, y + 12, { size: 9 });
    pdf.text(inv.partnerName || '-', 245, y + 12, { size: 9 });
    pdf.text(inv.bookingReference || '-', 390, y + 12, { size: 9 });

    y += 32;
    if (inv.ticketNumbers && inv.ticketNumbers.length > 0) {
      pdf.text(`TICKET NUMBERS: ${inv.ticketNumbers.join(', ')}`, 45, y, {
        bold: true,
        size: 8,
        color: slate,
      });
      y += 16;
    }

    // Items Table Header
    y += 6;
    pdf.rect(45, y, 505, 22, '#F1F5F9');
    pdf.text('TYPE', 52, y + 7, { bold: true, size: 8, color: navy });
    pdf.text('DESCRIPTION / PASSENGER', 120, y + 7, { bold: true, size: 8, color: navy });
    pdf.text('QTY', 330, y + 7, { bold: true, size: 8, color: navy, alignRightWidth: 35 });
    pdf.text('UNIT PRICE', 375, y + 7, { bold: true, size: 8, color: navy, alignRightWidth: 80 });
    pdf.text('TOTAL', 460, y + 7, { bold: true, size: 8, color: navy, alignRightWidth: 82 });
    y += 28;

    for (const item of inv.items) {
      if (y > 720) {
        pdf.addPage();
        y = 50;
      }
      pdf.text(item.itemType.replace('_', ' '), 52, y, { size: 8.5 });
      let nextY = pdf.wrapText(item.description, 120, y, 38, 11, { size: 8.5 });
      if (item.passengerName) {
        pdf.text(`Passenger: ${item.passengerName}`, 120, nextY, { size: 8, color: muted });
        nextY += 11;
      }
      const flightMeta = [
        item.airline ? `Airline: ${item.airline}` : '',
        item.route ? `Route: ${item.route}` : '',
        item.travelDate ? `Date: ${item.travelDate}` : '',
        item.ticketNumber ? `Ticket: ${item.ticketNumber}` : '',
      ]
        .filter(Boolean)
        .join(' | ');
      if (flightMeta) {
        nextY = pdf.wrapText(flightMeta, 120, nextY, 42, 10, { size: 7.5, color: muted });
      }
      pdf.text(String(item.quantity), 330, y, { size: 8.5, alignRightWidth: 35 });
      pdf.text(formatMoney(inv.currency, item.unitPrice), 375, y, {
        size: 8.5,
        alignRightWidth: 80,
      });
      pdf.text(formatMoney(inv.currency, item.lineTotal), 460, y, {
        bold: true,
        size: 8.5,
        alignRightWidth: 82,
      });

      y = Math.max(y + 18, nextY + 4);
      pdf.line(45, y, 550, y, '#F1F5F9', 0.75);
      y += 6;
    }

    // Totals Summary
    y += 10;
    const drawSummaryRow = (label: string, val: string, bold = false, color = '#0F172A') => {
      const sz = bold ? 10 : 9;
      pdf.text(label, 330, y, { bold, size: sz, color, alignRightWidth: 120 });
      pdf.text(val, 455, y, { bold, size: sz, color, alignRightWidth: 90 });
      y += bold ? 18 : 15;
    };

    drawSummaryRow('Subtotal', formatMoney(inv.currency, inv.subtotal));
    if (inv.discountAmount > 0) {
      drawSummaryRow('Discount', `-${formatMoney(inv.currency, inv.discountAmount)}`, false, '#059669');
    }
    for (const tax of inv.taxLines || []) {
      drawSummaryRow(`${tax.name} (${tax.rate}%)`, formatMoney(inv.currency, tax.amount));
    }
    pdf.line(330, y, 550, y, '#CBD5E1', 1);
    y += 6;
    drawSummaryRow('Total', formatMoney(inv.currency, inv.total), true, navy);

    // Boxed PAYMENT SUMMARY section
    if (y > 600) {
      pdf.addPage();
      y = 50;
    }
    y += 10;
    const statementDateStr = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const dueDateStr = new Date(inv.dueDate).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const hasBalance = toCents(inv.balanceDue) > 0 && inv.status !== 'VOID';
    const boxHeight = hasBalance ? 116 : 96;
    pdf.box(45, y, 505, boxHeight, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 1 });

    pdf.text('PAYMENT SUMMARY', 58, y + 10, { bold: true, size: 10, color: navy });
    pdf.text(`Statement as of ${statementDateStr}`, 340, y + 11, {
      size: 8,
      color: muted,
      alignRightWidth: 196,
    });

    const col1X = 58;
    const col2X = 225;
    const col3X = 390;
    pdf.text('Total amount due', col1X, y + 32, { size: 8, color: muted });
    pdf.text(formatMoney(inv.currency, inv.total), col1X, y + 44, {
      bold: true,
      size: 10.5,
      color: '#0F172A',
    });

    pdf.text('Amount paid so far', col2X, y + 32, { size: 8, color: muted });
    pdf.text(formatMoney(inv.currency, inv.amountPaid), col2X, y + 44, {
      bold: true,
      size: 10.5,
      color: '#059669',
    });

    pdf.text('Balance remaining', col3X, y + 32, { size: 8, color: muted });
    const isPaidFull = toCents(inv.balanceDue) <= 0 && inv.status !== 'VOID';
    const balColor = isPaidFull
      ? '#059669'
      : inv.status === 'OVERDUE'
      ? '#DC2626'
      : orange;
    pdf.text(
      isPaidFull ? 'Fully paid' : formatMoney(inv.currency, inv.balanceDue),
      col3X,
      y + 43,
      { bold: true, size: 12, color: balColor },
    );

    // Progress bar (% paid)
    const barW = 400;
    const pct = Math.max(0, Math.min(100, inv.percentPaid || 0));
    const fillW = Math.round((barW * pct) / 100);
    pdf.box(58, y + 68, barW, 8, { fillHex: '#E2E8F0', strokeHex: '#CBD5E1', lineWidth: 0.4 });
    if (fillW > 0) {
      pdf.rect(58, y + 68, fillW, 8, isPaidFull ? '#059669' : navy);
    }
    pdf.text(`${pct}% paid`, 468, y + 67, {
      bold: true,
      size: 8.5,
      color: isPaidFull ? '#059669' : navy,
      alignRightWidth: 68,
    });

    if (hasBalance) {
      pdf.text(
        `Due date: ${dueDateStr} - Please pay the balance of ${formatMoney(inv.currency, inv.balanceDue)} by ${dueDateStr}.`,
        58,
        y + 88,
        { bold: true, size: 8.5, color: inv.status === 'OVERDUE' ? '#DC2626' : slate },
      );
    }

    y += boxHeight + 14;

    if (inv.payments && inv.payments.length > 0) {
      if (y > 680) {
        pdf.addPage();
        y = 50;
      }
      pdf.text('PAYMENT HISTORY', 45, y, { bold: true, size: 9, color: navy });
      y += 14;
      pdf.rect(45, y, 505, 20, '#F1F5F9');
      pdf.text('DATE', 52, y + 6, { bold: true, size: 7.5, color: slate });
      pdf.text('AMOUNT', 135, y + 6, { bold: true, size: 7.5, color: slate, alignRightWidth: 75 });
      pdf.text('METHOD', 225, y + 6, { bold: true, size: 7.5, color: slate });
      pdf.text('REFERENCE', 325, y + 6, { bold: true, size: 7.5, color: slate });
      pdf.text('BALANCE AFTER', 450, y + 6, {
        bold: true,
        size: 7.5,
        color: slate,
        alignRightWidth: 92,
      });
      y += 24;

      // Chronological order for payment table so Balance After reads cleanly top-to-bottom
      const chronoRows = [...inv.payments].reverse();
      for (const p of chronoRows) {
        if (y > 740) {
          pdf.addPage();
          y = 50;
        }
        pdf.text(new Date(p.paidAt).toLocaleDateString('en-GB'), 52, y, { size: 8 });
        pdf.text(formatMoney(inv.currency, p.amount), 135, y, {
          bold: true,
          size: 8,
          color: '#059669',
          alignRightWidth: 75,
        });
        pdf.text(p.method.replace('_', ' '), 225, y, { size: 8 });
        pdf.text(p.reference || '-', 325, y, { size: 8, color: muted });
        pdf.text(formatMoney(inv.currency, p.balanceAfter ?? 0), 450, y, {
          bold: true,
          size: 8,
          alignRightWidth: 92,
        });
        y += 15;
        pdf.line(45, y, 550, y, '#F1F5F9', 0.5);
        y += 4;
      }
    }

    if (inv.notes) {
      y += 10;
      pdf.text('NOTES:', 45, y, { bold: true, size: 8.5, color: slate });
      y = pdf.wrapText(inv.notes, 45, y + 12, 90, 11, { size: 8.5, color: muted });
    }

    if (inv.voidReason) {
      y += 14;
      pdf.text(`VOIDED: ${inv.voidReason}`, 45, y, { bold: true, size: 9, color: '#DC2626' });
    }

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
    const navy = '#0A0060';
    const orange = '#F4740D';
    const slate = '#334155';
    const muted = '#64748B';

    pdf.rect(0, 0, 595.28, 96, navy);
    const logoBuf = this.getLogoBuffer();
    if (logoBuf) {
      pdf.box(45, 20, 54, 54, { fillHex: '#FFFFFF', strokeHex: '#E2E8F0', lineWidth: 0.5 });
      pdf.jpegImage(logoBuf, 47, 22, 50, 50);
    }
    const brandX = logoBuf ? 110 : 45;
    pdf.text('DELLICS TRAVELS', brandX, 24, { bold: true, size: 18, color: '#FFFFFF' });
    pdf.text('OFFICIAL PAYMENT RECEIPT', brandX, 46, {
      bold: true,
      size: 9,
      color: orange,
    });
    pdf.text(
      `${DELLICS_SHARED.hq.postalAddress} | ${DELLICS_SHARED.phones.primary}`,
      brandX,
      62,
      { size: 8, color: '#E2E8F0' },
    );

    const receiptCode = `REC-${inv.invoiceNumber}-${payment.id.slice(0, 6).toUpperCase()}`;
    pdf.text('RECEIPT', 380, 24, { bold: true, size: 16, color: '#FFFFFF', alignRightWidth: 170 });
    pdf.text(receiptCode, 380, 44, { size: 9, color: '#CBD5E1', alignRightWidth: 170 });

    let y = 118;
    pdf.text('RECEIVED FROM:', 45, y, { bold: true, size: 9, color: slate });
    pdf.text(inv.customerName, 45, y + 14, { bold: true, size: 11, color: '#0F172A' });
    if (inv.customerEmail) pdf.text(inv.customerEmail, 45, y + 29, { size: 8.5, color: muted });
    if (inv.customerPhone) pdf.text(inv.customerPhone, 45, y + 41, { size: 8.5, color: muted });

    pdf.text('INVOICE REFERENCE:', 340, y, { bold: true, size: 9, color: slate });
    pdf.text(inv.invoiceNumber, 340, y + 14, { bold: true, size: 10.5, color: navy });
    pdf.text(
      `Payment Date: ${new Date(payment.paidAt).toLocaleDateString('en-GB')}`,
      340,
      y + 29,
      { size: 8.5, color: muted },
    );
    pdf.text(`Method: ${payment.method.replace('_', ' ')}`, 340, y + 41, {
      size: 8.5,
      color: muted,
    });
    if (payment.reference) {
      pdf.text(`Reference: ${payment.reference}`, 340, y + 53, { size: 8.5, color: muted });
    }

    y += 78;
    pdf.box(45, y, 505, 118, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 1 });
    pdf.text('PAYMENT RECEIVED', 60, y + 14, { bold: true, size: 9, color: muted });
    pdf.text(formatMoney(inv.currency, payment.amount), 60, y + 28, {
      bold: true,
      size: 18,
      color: '#059669',
    });

    pdf.line(60, y + 58, 535, y + 58, '#E2E8F0', 0.75);

    pdf.text('Invoice Total', 60, y + 70, { size: 8.5, color: muted });
    pdf.text(formatMoney(inv.currency, inv.total), 60, y + 83, { bold: true, size: 10 });

    pdf.text('Total Paid So Far', 225, y + 70, { size: 8.5, color: muted });
    pdf.text(formatMoney(inv.currency, inv.amountPaid), 225, y + 83, {
      bold: true,
      size: 10,
      color: '#059669',
    });

    const isFullyPaid = toCents(inv.balanceDue) <= 0;
    pdf.text('Balance Remaining', 390, y + 70, { size: 8.5, color: muted });
    pdf.text(
      isFullyPaid ? 'Fully paid' : formatMoney(inv.currency, inv.balanceDue),
      390,
      y + 83,
      { bold: true, size: 10.5, color: isFullyPaid ? '#059669' : orange },
    );

    y += 138;
    pdf.text(
      `Thank you for your payment. Issued on ${new Date().toLocaleDateString('en-GB')} (${DELLICS_SHARED.hq.address}).`,
      45,
      y,
      { size: 8.5, color: muted },
    );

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
