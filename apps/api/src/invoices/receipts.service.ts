import * as fs from 'fs';
import * as path from 'path';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DELLICS_SHARED } from '@dellics/config';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { getAdminPortalUrl, sendResendEmail } from '../common/utils/resend.util';
import { SimpleA4Pdf } from './pdf-builder.util';
import { CreateReceiptDto, VoidReceiptDto } from './dto/receipt.dto';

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
export class ReceiptsService {
  private readonly logger = new Logger(ReceiptsService.name);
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

  private formatReceipt(r: any) {
    const sourceLabel =
      r.source === 'WEBSITE'
        ? 'Website'
        : `Manual — added by ${r.created_by || 'Staff'}`;
    return {
      id: r.id,
      receiptNumber: r.receipt_number,
      status: r.status,
      receiptDate: r.receipt_date,
      customerId: r.customer_id || null,
      customerName: r.customer_name,
      customerEmail: r.customer_email || null,
      customerPhone: r.customer_phone || '',
      customerAddress: r.customer_address || '',
      partnerId: r.partner_id || null,
      partnerName: r.partner?.name || r.partner_name || '',
      bookingReference: r.booking_reference || '',
      ticketNumbers: r.ticket_numbers || [],
      currency: r.currency,
      subtotal: Number(r.subtotal.toString()),
      discountAmount: Number(r.discount_amount.toString()),
      taxLines: Array.isArray(r.tax_lines) ? r.tax_lines : [],
      taxTotal: Number(r.tax_total.toString()),
      amountPaid: Number(r.amount_paid.toString()),
      paymentMethod: r.payment_method,
      paymentReference: r.payment_reference || '',
      notes: r.notes || '',
      attachments: Array.isArray(r.attachments) ? r.attachments : [],
      source: r.source,
      sourceLabel,
      createdBy: r.created_by || '',
      voidReason: r.void_reason || '',
      voidedAt: r.voided_at,
      sentAt: r.sent_at,
      createdAt: r.created_at,
      items: (r.items || []).map((it: any) => ({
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
    };
  }

  private async getNextReceiptNumber(year: number): Promise<string> {
    const prefix = `DT-RCT-${year}-`;
    const latest = await this.prisma.standaloneReceipt.findFirst({
      where: { receipt_number: { startsWith: prefix } },
      orderBy: { receipt_number: 'desc' },
      select: { receipt_number: true },
    });
    let seq = 1;
    if (latest?.receipt_number) {
      const parsed = parseInt(latest.receipt_number.slice(prefix.length), 10);
      if (!Number.isNaN(parsed)) seq = parsed + 1;
    }
    return `${prefix}${String(seq).padStart(4, '0')}`;
  }

  async findAll(query: { search?: string; status?: string }) {
    const search = query.search?.trim();
    const status = query.status?.trim().toUpperCase();
    const rows = await this.prisma.standaloneReceipt.findMany({
      where: {
        ...(status && status !== 'ALL' ? { status } : {}),
        ...(search
          ? {
              OR: [
                { receipt_number: { contains: search, mode: 'insensitive' } },
                { customer_name: { contains: search, mode: 'insensitive' } },
                { customer_email: { contains: search, mode: 'insensitive' } },
                { booking_reference: { contains: search, mode: 'insensitive' } },
                { payment_reference: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        partner: { select: { id: true, name: true } },
        items: { orderBy: { sort_order: 'asc' } },
      },
      orderBy: { created_at: 'desc' },
    });
    return { status: 'success', data: rows.map((r) => this.formatReceipt(r)) };
  }

  async findOne(id: string) {
    const r = await this.prisma.standaloneReceipt.findUnique({
      where: { id },
      include: {
        partner: { select: { id: true, name: true } },
        items: { orderBy: { sort_order: 'asc' } },
      },
    });
    if (!r) throw new NotFoundException('Receipt not found.');
    return { status: 'success', data: this.formatReceipt(r) };
  }

  async create(dto: CreateReceiptDto, actor: { id: string; email: string }) {
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('At least one line item is required.');
    }

    const receiptDate = dto.receiptDate ? new Date(dto.receiptDate) : new Date();
    const year = receiptDate.getFullYear();

    let partnerName: string | null = null;
    if (dto.partnerId) {
      const partner = await this.prisma.partner.findUnique({ where: { id: dto.partnerId } });
      if (!partner) throw new BadRequestException('Selected partner not found.');
      partnerName = partner.name;
    }

    const computedItems = dto.items.map((item, idx) => {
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
    const discountCents = Math.min(subtotalCents, Math.max(0, toCents(dto.discountAmount || 0)));
    const taxableCents = Math.max(0, subtotalCents - discountCents);

    const computedTaxes = (dto.taxLines || [])
      .filter((t) => t.name && t.name.trim())
      .map((t) => {
        const rate = Math.max(0, Number(t.rate) || 0);
        const taxCents = Math.round((taxableCents * rate) / 100);
        return {
          name: t.name.trim(),
          rate,
          amount: Number(centsToDecimal(taxCents).toString()),
          taxCents,
        };
      });
    const taxTotalCents = computedTaxes.reduce((sum, t) => sum + t.taxCents, 0);
    const totalPaidCents = taxableCents + taxTotalCents;

    const cleanTickets = (dto.ticketNumbers || []).map((t) => t.trim()).filter(Boolean);

    let created: any = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const receiptNumber = await this.getNextReceiptNumber(year);
      try {
        created = await this.prisma.standaloneReceipt.create({
          data: {
            receipt_number: receiptNumber,
            status: 'PAID',
            receipt_date: receiptDate,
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
            subtotal: centsToDecimal(subtotalCents),
            discount_amount: centsToDecimal(discountCents),
            tax_lines: computedTaxes.map(({ name, rate, amount }) => ({ name, rate, amount })),
            tax_total: centsToDecimal(taxTotalCents),
            amount_paid: centsToDecimal(totalPaidCents),
            payment_method: dto.paymentMethod,
            payment_reference: dto.paymentReference?.trim() || null,
            notes: dto.notes?.trim() || null,
            attachments: (dto.attachments || []) as any,
            source: 'MANUAL',
            created_by: actor.email,
            items: {
              create: computedItems.map((i) => ({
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
          },
        });
        break;
      } catch (err: any) {
        if (err?.code === 'P2002' && attempt < 4) continue;
        throw err;
      }
    }

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'RECEIPT_CREATED',
      details: {
        receiptId: created.id,
        receiptNumber: created.receipt_number,
        amountPaid: created.amount_paid.toString(),
        currency: created.currency,
        method: created.payment_method,
      },
    });

    return { status: 'success', data: this.formatReceipt(created) };
  }

  async voidReceipt(id: string, dto: VoidReceiptDto, actor: { id: string; email: string }) {
    const existing = await this.prisma.standaloneReceipt.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Receipt not found.');
    if (existing.status === 'VOID') {
      throw new BadRequestException('Receipt is already voided.');
    }

    const updated = await this.prisma.standaloneReceipt.update({
      where: { id },
      data: {
        status: 'VOID',
        void_reason: dto.reason.trim(),
        voided_at: new Date(),
      },
      include: {
        partner: { select: { id: true, name: true } },
        items: { orderBy: { sort_order: 'asc' } },
      },
    });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'RECEIPT_VOIDED',
      details: {
        receiptId: updated.id,
        receiptNumber: updated.receipt_number,
        reason: dto.reason.trim(),
      },
    });

    return { status: 'success', data: this.formatReceipt(updated) };
  }

  async generatePdfBuffer(id: string): Promise<{ filename: string; buffer: Buffer }> {
    const { data: rec } = await this.findOne(id);
    const pdf = new SimpleA4Pdf();
    const navy = '#0A0060';
    const orange = '#F4740D';
    const slate = '#334155';
    const muted = '#64748B';

    pdf.rect(0, 0, 595.28, 102, navy);
    const logoBuf = this.getLogoBuffer();
    if (logoBuf) {
      pdf.box(45, 21, 58, 58, { fillHex: '#FFFFFF', strokeHex: '#E2E8F0', lineWidth: 0.5 });
      pdf.jpegImage(logoBuf, 47, 23, 54, 54);
    }
    const brandX = logoBuf ? 114 : 45;
    pdf.text('DELLICS TRAVELS', brandX, 24, { bold: true, size: 19, color: '#FFFFFF' });
    pdf.text('OFFICIAL PAYMENT RECEIPT', brandX, 46, { bold: true, size: 8.5, color: orange });
    const iataNumber = (DELLICS_SHARED as any).iataNumber?.trim();
    if (iataNumber) {
      pdf.text(`IATA Accreditation No. ${iataNumber}`, brandX, 60, { size: 8, color: '#E2E8F0' });
    }

    const stamp = rec.status === 'VOID' ? 'VOID' : 'PAID';
    const stampBg = rec.status === 'VOID' ? '#475569' : '#059669';
    pdf.text('RECEIPT', 380, 22, { bold: true, size: 18, color: '#FFFFFF', alignRightWidth: 170 });
    pdf.text(rec.receiptNumber, 380, 44, { size: 10, color: '#CBD5E1', alignRightWidth: 170 });
    pdf.box(455, 62, 95, 22, { fillHex: stampBg, strokeHex: '#FFFFFF', lineWidth: 1 });
    pdf.text(stamp, 455, 68, { bold: true, size: 9.5, color: '#FFFFFF', alignRightWidth: 88 });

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

    pdf.text('RECEIVED FROM:', 320, y, { bold: true, size: 9, color: slate });
    pdf.text(rec.customerName, 320, y + 14, { bold: true, size: 10, color: '#0F172A' });
    let cy = y + 28;
    if (rec.customerEmail) {
      pdf.text(rec.customerEmail, 320, cy, { size: 8.5, color: muted });
      cy += 12;
    }
    if (rec.customerPhone) {
      pdf.text(rec.customerPhone, 320, cy, { size: 8.5, color: muted });
      cy += 12;
    }
    if (rec.customerAddress) {
      cy = pdf.wrapText(rec.customerAddress, 320, cy, 42, 11, { size: 8.5, color: muted });
    }

    y = Math.max(fromEndY + 32, cy + 12);
    pdf.line(45, y, 550, y, '#E2E8F0', 1);
    y += 12;

    pdf.text('RECEIPT DATE', 45, y, { bold: true, size: 8, color: muted });
    pdf.text('PAYMENT METHOD', 145, y, { bold: true, size: 8, color: muted });
    pdf.text('REFERENCE', 265, y, { bold: true, size: 8, color: muted });
    pdf.text('PARTNER / PNR', 390, y, { bold: true, size: 8, color: muted });

    pdf.text(new Date(rec.receiptDate).toLocaleDateString('en-GB'), 45, y + 12, { size: 9 });
    pdf.text(rec.paymentMethod.replace('_', ' '), 145, y + 12, { size: 9 });
    pdf.text(rec.paymentReference || '-', 265, y + 12, { size: 9 });
    pdf.text(
      [rec.partnerName, rec.bookingReference].filter(Boolean).join(' / ') || '-',
      390,
      y + 12,
      { size: 9 },
    );

    y += 34;
    pdf.rect(45, y, 505, 22, '#F1F5F9');
    pdf.text('TYPE', 52, y + 7, { bold: true, size: 8, color: navy });
    pdf.text('DESCRIPTION / PASSENGER', 120, y + 7, { bold: true, size: 8, color: navy });
    pdf.text('QTY', 330, y + 7, { bold: true, size: 8, color: navy, alignRightWidth: 35 });
    pdf.text('UNIT PRICE', 375, y + 7, { bold: true, size: 8, color: navy, alignRightWidth: 80 });
    pdf.text('TOTAL', 460, y + 7, { bold: true, size: 8, color: navy, alignRightWidth: 82 });
    y += 28;

    for (const item of rec.items) {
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
      pdf.text(formatMoney(rec.currency, item.unitPrice), 375, y, {
        size: 8.5,
        alignRightWidth: 80,
      });
      pdf.text(formatMoney(rec.currency, item.lineTotal), 460, y, {
        bold: true,
        size: 8.5,
        alignRightWidth: 82,
      });
      y = Math.max(y + 18, nextY + 4);
      pdf.line(45, y, 550, y, '#F1F5F9', 0.75);
      y += 6;
    }

    y += 10;
    const drawRow = (label: string, val: string, bold = false, color = '#0F172A') => {
      const sz = bold ? 10 : 9;
      pdf.text(label, 330, y, { bold, size: sz, color, alignRightWidth: 120 });
      pdf.text(val, 455, y, { bold, size: sz, color, alignRightWidth: 90 });
      y += bold ? 18 : 15;
    };

    drawRow('Subtotal', formatMoney(rec.currency, rec.subtotal));
    if (rec.discountAmount > 0) {
      drawRow('Discount', `-${formatMoney(rec.currency, rec.discountAmount)}`, false, '#059669');
    }
    for (const tax of rec.taxLines || []) {
      drawRow(`${tax.name} (${tax.rate}%)`, formatMoney(rec.currency, tax.amount));
    }
    pdf.line(330, y, 550, y, '#CBD5E1', 1);
    y += 6;
    drawRow('Amount Paid', formatMoney(rec.currency, rec.amountPaid), true, '#059669');
    drawRow('Balance Remaining', 'Fully paid', false, '#059669');

    if (rec.notes) {
      y += 12;
      pdf.text('NOTES:', 45, y, { bold: true, size: 8.5, color: slate });
      y = pdf.wrapText(rec.notes, 45, y + 12, 90, 11, { size: 8.5, color: muted });
    }
    if (rec.voidReason) {
      y += 12;
      pdf.text(`VOIDED: ${rec.voidReason}`, 45, y, { bold: true, size: 9, color: '#DC2626' });
    }

    return {
      filename: `${rec.receiptNumber}.pdf`,
      buffer: pdf.toBuffer(),
    };
  }

  async sendReceiptEmail(id: string, actor: { id: string; email: string }) {
    const { data: rec } = await this.findOne(id);
    if (rec.status === 'VOID') {
      throw new BadRequestException('Cannot email a voided receipt.');
    }
    if (!rec.customerEmail) {
      throw new BadRequestException(
        'Customer email is empty on this receipt. Add an email address before sending.',
      );
    }

    const { filename, buffer } = await this.generatePdfBuffer(id);
    const adminUrl = getAdminPortalUrl();
    const html = `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
        <div style="background:#0A0060;color:#fff;padding:18px 24px;display:flex;align-items:center;gap:14px;">
          <img src="${adminUrl}/logo.jpeg" alt="Dellics Travels" style="width:44px;height:44px;border-radius:8px;background:#fff;padding:2px;object-fit:contain;" />
          <div>
            <div style="font-size:18px;font-weight:bold;">DELLICS TRAVELS</div>
            <div style="font-size:11px;color:#34d399;font-weight:bold;">PAYMENT RECEIPT · ${rec.receiptNumber} (PAID)</div>
          </div>
        </div>
        <div style="padding:24px;">
          <p>Hello ${rec.customerName},</p>
          <p>Thank you for your payment. Please find attached your official receipt <strong>${rec.receiptNumber}</strong>.</p>
          <p>
            <strong>Amount Paid:</strong> ${formatMoney(rec.currency, rec.amountPaid)}<br/>
            <strong>Method:</strong> ${rec.paymentMethod.replace('_', ' ')}<br/>
            <strong>Date:</strong> ${new Date(rec.receiptDate).toLocaleDateString('en-GB')}
          </p>
          <p style="font-size:12px;color:#64748b;margin-top:20px;">
            ${DELLICS_SHARED.hq.address} | ${DELLICS_SHARED.hq.postalAddress}<br/>
            ${DELLICS_SHARED.phones.primary} | ${DELLICS_SHARED.emails.travelsInfo}
          </p>
        </div>
      </div>
    `;

    if (!process.env.RESEND_API_KEY) {
      this.logger.log(
        `[DEV] Receipt email would be sent to ${rec.customerEmail} (${rec.receiptNumber})`,
      );
      return {
        status: 'failed',
        sent: false,
        message:
          "We couldn't send the email. Download the PDF and send it manually, or try again later.",
      };
    }

    const emailRes = await sendResendEmail({
      to: rec.customerEmail,
      subject: `Dellics Travels Receipt ${rec.receiptNumber}`,
      html,
      attachments: [{ filename, content: buffer.toString('base64') }],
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

    await this.prisma.standaloneReceipt.update({
      where: { id },
      data: { sent_at: new Date() },
    });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'RECEIPT_SENT',
      targetEmail: rec.customerEmail,
      details: { receiptId: id, receiptNumber: rec.receiptNumber, resendId: emailRes.id },
    });

    return {
      status: 'success',
      sent: true,
      message: `Receipt ${rec.receiptNumber} emailed to ${rec.customerEmail}.`,
    };
  }
}
