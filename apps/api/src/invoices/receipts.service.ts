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
import {
  amountToWords,
  DOC_NAVY,
  DOC_ORANGE,
  DOC_SLATE,
  DOC_MUTED,
  drawDellicsDocFooter,
  drawDellicsDocHeader,
} from './doc-templates.util';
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
    const logoBuf = this.getLogoBuffer();

    drawDellicsDocHeader(pdf, logoBuf);
    pdf.text('CUSTOMER PAYMENT RECEIPT', 36, 102, { bold: true, size: 15.5, color: DOC_NAVY });
    pdf.text('Complete payment verification for customer travel services.', 36, 120, {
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
    drawBox(36, 168, 'Receipt No.', rec.receiptNumber);
    drawBox(212, 168, 'Date (DD/MM/YYYY)', new Date(rec.receiptDate).toLocaleDateString('en-GB'));
    drawBox(388, 171, 'Booking / Invoice Ref.', rec.bookingReference || '-');
    y += 33;
    drawBox(36, 256, 'Customer / Company Name', rec.customerName);
    drawBox(302, 257, 'Phone Number', rec.customerPhone || '-');
    y += 33;
    drawBox(36, 256, 'Email Address', rec.customerEmail || '-');
    drawBox(302, 257, 'Address (optional)', rec.customerAddress || '-');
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

    (rec.items || []).slice(0, 6).forEach((item: any, idx: number) => {
      pdf.text(String(idx + 1), 44, y + 2, { size: 8, color: DOC_MUTED });
      pdf.text(String(item.description || '').slice(0, 50), 72, y + 2, { size: 8 });
      pdf.text(String(item.quantity), 350, y + 2, { size: 8, alignRightWidth: 30 });
      pdf.text(formatMoney(rec.currency, item.unitPrice), 390, y + 2, { size: 8, alignRightWidth: 75 });
      pdf.text(formatMoney(rec.currency, item.lineTotal), 475, y + 2, { bold: true, size: 8, alignRightWidth: 76 });
      y += 16;
      pdf.line(36, y, 559, y, '#E2E8F0', 0.5);
      y += 3;
    });

    y += 8;
    pdf.rect(36, y, 523, 18, DOC_NAVY);
    pdf.text('03  Payment & balance', 44, y + 5, { bold: true, size: 9, color: '#FFFFFF' });
    y += 24;

    const pLeftY = y;
    drawBox(36, 170, 'Payment Method', rec.paymentMethod.replace('_', ' '));
    drawBox(214, 78, 'Currency', rec.currency);
    y += 33;
    drawBox(36, 256, 'Transaction / Payment Reference', rec.paymentReference || '-');
    y += 33;
    drawBox(36, 256, 'Payment Status', rec.status === 'VOID' ? 'VOID' : 'Paid in full');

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
    drawBal('Total payable', formatMoney(rec.currency, rec.amountPaid));
    drawBal('Previously paid', formatMoney(rec.currency, 0));
    drawBal('Received now', formatMoney(rec.currency, rec.amountPaid), true);
    drawBal('Outstanding balance', rec.status === 'VOID' ? 'VOID' : '0.00 (Paid)');

    y = Math.max(y + 34, ry + 4);
    pdf.text('Amount Received Now (in words, including currency)', 36, y, { size: 7.5, color: DOC_MUTED });
    pdf.box(36, y + 9, 523, 20, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
    pdf.text(amountToWords(Number(rec.amountPaid || 0), rec.currency), 42, y + 15, {
      bold: true,
      size: 8.5,
      color: DOC_NAVY,
    });
    y += 36;

    pdf.rect(36, y, 523, 18, DOC_NAVY);
    pdf.text('04  Acknowledgement & authorization', 44, y + 5, { bold: true, size: 9, color: '#FFFFFF' });
    y += 24;

    drawBox(36, 220, 'Received / Issued By', rec.createdBy || 'Dellics Travels');
    drawBox(264, 130, 'Date Issued', new Date(rec.receiptDate).toLocaleDateString('en-GB'));
    pdf.box(406, y + 6, 153, 52, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.8 });
    pdf.text('OFFICIAL STAMP', 406, y + 28, { size: 8, bold: true, color: DOC_MUTED, alignRightWidth: 112 });
    y += 34;
    drawBox(36, 220, 'Authorized Signature / Name', rec.createdBy || 'Dellics Travels');
    y += 34;
    if (rec.voidReason) {
      pdf.text(`VOIDED: ${rec.voidReason}`, 36, y, { bold: true, size: 8.5, color: '#DC2626' });
      y += 12;
    }
    pdf.text(
      'Receipt acknowledges only the amount received above; it is not a booking confirmation or travel document.',
      36,
      y,
      { size: 7.5, color: DOC_MUTED },
    );

    drawDellicsDocFooter(pdf, 'SEE THE WORLD');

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
