import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { EnquiriesService } from './enquiries.service';
import { SimpleA4Pdf } from '../invoices/pdf-builder.util';
import {
  DOC_NAVY,
  DOC_ORANGE,
  DOC_SLATE,
  DOC_MUTED,
  drawDellicsDocFooter,
  drawDellicsDocHeader,
} from '../invoices/doc-templates.util';
import { sendResendEmail } from '../common/utils/resend.util';

@Injectable()
export class TourPackagesService {
  private cachedLogoBuffer: Buffer | null | undefined;

  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
    private readonly enquiriesService: EnquiriesService,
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

  private async canViewCosting(adminUser: any): Promise<boolean> {
    if (!adminUser) return false;
    const roleId = adminUser.roleId || adminUser.adminRoleId;
    if (roleId === 'master_admin') return true;
    return this.rolesService.hasPermission(roleId, 'crm.packages.view_costing');
  }

  private sanitizePackage(pkg: any, allowCosting: boolean) {
    const base = {
      ...pkg,
      selling_price: Number(pkg.selling_price?.toString() || 0),
      price_per_pax: Number(pkg.price_per_pax?.toString() || 0),
    };
    if (allowCosting) {
      return {
        ...base,
        total_cost: Number(pkg.total_cost?.toString() || 0),
        markup_amount: Number(pkg.markup_amount?.toString() || 0),
        gross_profit: Number(pkg.gross_profit?.toString() || 0),
        margin_pct: Number(pkg.margin_pct?.toString() || 0),
      };
    }
    const { total_cost, markup_amount, gross_profit, margin_pct, costing_data, ...safe } = base;
    return safe;
  }

  private computeCosting(costingData: any, paxCount: number) {
    const lines = Array.isArray(costingData?.lines) ? costingData.lines : [];
    let totalCostCents = 0;
    const cleanLines = lines.map((ln: any) => {
      const qty = Math.max(0, Number(ln.qty) || 0);
      const unitCents = Math.max(0, Math.round((Number(ln.unitCost) || 0) * 100));
      const lineCents = Math.round(qty * unitCents);
      totalCostCents += lineCents;
      return {
        component: String(ln.component || 'Component'),
        qty,
        unitCost: Number((unitCents / 100).toFixed(2)),
        totalCost: Number((lineCents / 100).toFixed(2)),
        notes: String(ln.notes || ''),
      };
    });
    const markupCents = Math.max(0, Math.round((Number(costingData?.markupAmount) || 0) * 100));
    const sellingCents = totalCostCents + markupCents;
    const profitCents = sellingCents - totalCostCents;
    const marginPct = sellingCents > 0 ? Math.round((profitCents / sellingCents) * 10000) / 100 : 0;
    const payingPax = Math.max(1, Number(costingData?.payingPax) || paxCount || 1);
    const pricePerPaxCents = Math.round(sellingCents / payingPax);

    return {
      totalCost: Number((totalCostCents / 100).toFixed(2)),
      markupAmount: Number((markupCents / 100).toFixed(2)),
      sellingPrice: Number((sellingCents / 100).toFixed(2)),
      grossProfit: Number((profitCents / 100).toFixed(2)),
      marginPct,
      pricePerPax: Number((pricePerPaxCents / 100).toFixed(2)),
      cleanCostingData: {
        ...(costingData && typeof costingData === 'object' ? costingData : {}),
        payingPax,
        lines: cleanLines,
      },
    };
  }

  async list(adminUser: any, leadId?: string, includeArchived?: string) {
    const allowCosting = await this.canViewCosting(adminUser);
    const rows = await this.prisma.crmTourPackage.findMany({
      where: {
        ...(leadId ? { lead_id: leadId } : {}),
        ...(includeArchived === 'true' ? {} : { is_archived: false }),
      },
      orderBy: { updated_at: 'desc' },
    });
    return {
      status: 'success',
      canViewCosting: allowCosting,
      data: rows.map((r) => this.sanitizePackage(r, allowCosting)),
    };
  }

  async findOne(id: string, adminUser: any) {
    const allowCosting = await this.canViewCosting(adminUser);
    const pkg = await this.prisma.crmTourPackage.findUnique({ where: { id } });
    if (!pkg) throw new NotFoundException('Tour package not found.');
    return { status: 'success', canViewCosting: allowCosting, data: this.sanitizePackage(pkg, allowCosting) };
  }

  async create(dto: any, adminUser: any) {
    if (!dto.title?.trim()) {
      throw new BadRequestException('Package title is required.');
    }
    const allowCosting = await this.canViewCosting(adminUser);
    if (dto.costingData && !allowCosting) {
      throw new ForbiddenException('You do not have permission to edit package costing.');
    }

    let lead: any = null;
    if (dto.leadId) {
      lead = await this.prisma.leadPipeline.findUnique({ where: { id: dto.leadId }, include: { user: true } });
    }

    const adults = Math.max(1, Number(dto.adults ?? lead?.people_count ?? 1));
    const children = Math.max(0, Number(dto.children ?? 0));
    const infants = Math.max(0, Number(dto.infants ?? 0));
    const costing = this.computeCosting(dto.costingData || {}, adults + children);

    const year = new Date().getUTCFullYear();
    const count = await this.prisma.crmTourPackage.count();
    const packageRef = `DT-PKG-${year}-${String(count + 1).padStart(4, '0')}-${Math.floor(10 + Math.random() * 89)}`;
    const actor = adminUser?.name || adminUser?.email || 'Staff';

    const created = await this.prisma.crmTourPackage.create({
      data: {
        package_ref: packageRef,
        lead_id: lead?.id || null,
        title: dto.title.trim(),
        status: dto.status || 'DRAFT',
        version: dto.version || 'v1.0',
        client_name: dto.clientName?.trim() || lead?.contact_name || lead?.user?.name || null,
        client_email: dto.clientEmail?.trim() || lead?.contact_email || lead?.user?.email || null,
        client_phone: dto.clientPhone?.trim() || lead?.contact_phone || lead?.user?.phone || null,
        origin: dto.origin?.trim() || null,
        destination: dto.destination?.trim() || lead?.destination || null,
        departure_date: dto.departureDate ? new Date(`${dto.departureDate.slice(0, 10)}T00:00:00.000Z`) : null,
        return_date: dto.returnDate ? new Date(`${dto.returnDate.slice(0, 10)}T00:00:00.000Z`) : null,
        days_count: Math.max(1, Number(dto.daysCount) || 1),
        nights_count: Math.max(0, Number(dto.nightsCount) || 0),
        adults,
        children,
        infants,
        currency: dto.currency || lead?.currency || 'GHS',
        total_cost: new Prisma.Decimal(costing.totalCost.toFixed(2)),
        markup_amount: new Prisma.Decimal(costing.markupAmount.toFixed(2)),
        selling_price: new Prisma.Decimal(costing.sellingPrice.toFixed(2)),
        gross_profit: new Prisma.Decimal(costing.grossProfit.toFixed(2)),
        margin_pct: new Prisma.Decimal(costing.marginPct.toFixed(2)),
        price_per_pax: new Prisma.Decimal(costing.pricePerPax.toFixed(2)),
        brief_data: dto.briefData || {},
        routing_data: dto.routingData || {},
        outline_days: Array.isArray(dto.outlineDays) ? dto.outlineDays : [],
        suppliers_data: dto.suppliersData || {},
        daily_itinerary: Array.isArray(dto.dailyItinerary) ? dto.dailyItinerary : [],
        costing_data: costing.cleanCostingData,
        inclusions_data: dto.inclusionsData || {},
        qa_data: dto.qaData || {},
        created_by: actor,
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'TOUR_PACKAGE_CREATED',
      details: { id: created.id, packageRef, title: created.title },
    });

    return { status: 'success', data: this.sanitizePackage(created, allowCosting) };
  }

  async update(id: string, dto: any, adminUser: any) {
    const existing = await this.prisma.crmTourPackage.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Tour package not found.');

    const allowCosting = await this.canViewCosting(adminUser);
    if (dto.costingData !== undefined && !allowCosting) {
      throw new ForbiddenException('You do not have permission to edit package costing.');
    }

    const adults = dto.adults !== undefined ? Math.max(1, Number(dto.adults) || 1) : existing.adults;
    const children = dto.children !== undefined ? Math.max(0, Number(dto.children) || 0) : existing.children;
    const costing = dto.costingData !== undefined
      ? this.computeCosting(dto.costingData, adults + children)
      : null;

    const actor = adminUser?.name || adminUser?.email || 'Staff';
    const isApproving = dto.status === 'APPROVED' && existing.status !== 'APPROVED';

    const updated = await this.prisma.crmTourPackage.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() || existing.title } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.version !== undefined ? { version: dto.version } : {}),
        ...(dto.leadId !== undefined ? { lead_id: dto.leadId || null } : {}),
        ...(dto.clientName !== undefined ? { client_name: dto.clientName?.trim() || null } : {}),
        ...(dto.clientEmail !== undefined ? { client_email: dto.clientEmail?.trim() || null } : {}),
        ...(dto.clientPhone !== undefined ? { client_phone: dto.clientPhone?.trim() || null } : {}),
        ...(dto.origin !== undefined ? { origin: dto.origin?.trim() || null } : {}),
        ...(dto.destination !== undefined ? { destination: dto.destination?.trim() || null } : {}),
        ...(dto.departureDate !== undefined
          ? { departure_date: dto.departureDate ? new Date(`${dto.departureDate.slice(0, 10)}T00:00:00.000Z`) : null }
          : {}),
        ...(dto.returnDate !== undefined
          ? { return_date: dto.returnDate ? new Date(`${dto.returnDate.slice(0, 10)}T00:00:00.000Z`) : null }
          : {}),
        ...(dto.daysCount !== undefined ? { days_count: Math.max(1, Number(dto.daysCount) || 1) } : {}),
        ...(dto.nightsCount !== undefined ? { nights_count: Math.max(0, Number(dto.nightsCount) || 0) } : {}),
        adults,
        children,
        ...(dto.infants !== undefined ? { infants: Math.max(0, Number(dto.infants) || 0) } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency || 'GHS' } : {}),
        ...(dto.briefData !== undefined ? { brief_data: dto.briefData } : {}),
        ...(dto.routingData !== undefined ? { routing_data: dto.routingData } : {}),
        ...(dto.outlineDays !== undefined ? { outline_days: dto.outlineDays } : {}),
        ...(dto.suppliersData !== undefined ? { suppliers_data: dto.suppliersData } : {}),
        ...(dto.dailyItinerary !== undefined ? { daily_itinerary: dto.dailyItinerary } : {}),
        ...(dto.inclusionsData !== undefined ? { inclusions_data: dto.inclusionsData } : {}),
        ...(dto.qaData !== undefined ? { qa_data: dto.qaData } : {}),
        ...(costing
          ? {
              total_cost: new Prisma.Decimal(costing.totalCost.toFixed(2)),
              markup_amount: new Prisma.Decimal(costing.markupAmount.toFixed(2)),
              selling_price: new Prisma.Decimal(costing.sellingPrice.toFixed(2)),
              gross_profit: new Prisma.Decimal(costing.grossProfit.toFixed(2)),
              margin_pct: new Prisma.Decimal(costing.marginPct.toFixed(2)),
              price_per_pax: new Prisma.Decimal(costing.pricePerPax.toFixed(2)),
              costing_data: costing.cleanCostingData,
            }
          : {}),
        ...(isApproving ? { approved_by: actor, approved_at: new Date() } : {}),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'TOUR_PACKAGE_UPDATED',
      details: { id, packageRef: existing.package_ref, status: updated.status },
    });

    return { status: 'success', data: this.sanitizePackage(updated, allowCosting) };
  }

  async duplicate(id: string, adminUser: any) {
    const existing = await this.prisma.crmTourPackage.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Tour package not found.');
    const allowCosting = await this.canViewCosting(adminUser);

    const year = new Date().getUTCFullYear();
    const count = await this.prisma.crmTourPackage.count();
    const packageRef = `DT-PKG-${year}-${String(count + 1).padStart(4, '0')}-${Math.floor(10 + Math.random() * 89)}`;
    const actor = adminUser?.name || adminUser?.email || 'Staff';

    const cloned = await this.prisma.crmTourPackage.create({
      data: {
        package_ref: packageRef,
        lead_id: existing.lead_id,
        title: `${existing.title} (Copy)`,
        status: 'DRAFT',
        version: existing.version,
        client_name: existing.client_name,
        client_email: existing.client_email,
        client_phone: existing.client_phone,
        origin: existing.origin,
        destination: existing.destination,
        departure_date: existing.departure_date,
        return_date: existing.return_date,
        days_count: existing.days_count,
        nights_count: existing.nights_count,
        adults: existing.adults,
        children: existing.children,
        infants: existing.infants,
        currency: existing.currency,
        total_cost: existing.total_cost,
        markup_amount: existing.markup_amount,
        selling_price: existing.selling_price,
        gross_profit: existing.gross_profit,
        margin_pct: existing.margin_pct,
        price_per_pax: existing.price_per_pax,
        brief_data: existing.brief_data as any,
        routing_data: existing.routing_data as any,
        outline_days: existing.outline_days as any,
        suppliers_data: existing.suppliers_data as any,
        daily_itinerary: existing.daily_itinerary as any,
        costing_data: existing.costing_data as any,
        inclusions_data: existing.inclusions_data as any,
        qa_data: {},
        created_by: actor,
      },
    });
    return { status: 'success', data: this.sanitizePackage(cloned, allowCosting) };
  }

  async removeOrArchive(id: string, adminUser: any) {
    const existing = await this.prisma.crmTourPackage.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Tour package not found.');

    if (existing.status !== 'DRAFT' || existing.quotation_id) {
      await this.prisma.crmTourPackage.update({
        where: { id },
        data: { is_archived: true, archived_at: new Date() },
      });
      await this.rolesService.logAudit({
        actorId: adminUser?.id || 'system',
        actorEmail: adminUser?.email || 'admin',
        action: 'TOUR_PACKAGE_ARCHIVED',
        details: { id, packageRef: existing.package_ref },
      });
      return { status: 'success', archived: true };
    }

    await this.prisma.crmTourPackage.delete({ where: { id } });
    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'TOUR_PACKAGE_DELETED',
      details: { id, packageRef: existing.package_ref },
    });
    return { status: 'success', deleted: true };
  }

  async convertToQuotation(id: string, adminUser: any) {
    const pkg = await this.prisma.crmTourPackage.findUnique({ where: { id } });
    if (!pkg) throw new NotFoundException('Tour package not found.');
    if (!pkg.lead_id) {
      throw new BadRequestException('Link this tour package to an Enquiry before converting it to a quotation.');
    }

    const inc: any = pkg.inclusions_data || {};
    const costing: any = pkg.costing_data || {};
    const totalPax = Math.max(1, (pkg.adults || 1) + (pkg.children || 0));
    const selling = Number(pkg.selling_price?.toString() || 0);

    const qRes = await this.enquiriesService.createQuotation(
      pkg.lead_id,
      {
        currency: pkg.currency,
        validUntil: costing.quoteValidUntil || undefined,
        depositRequired: Number(costing.depositRequired) || 0,
        dueDates: costing.dueDates || undefined,
        specificConditions: inc.paymentTerms || undefined,
        proposedItinerary: {
          summary: `${pkg.title} (${pkg.days_count} days / ${pkg.nights_count} nights) — ${pkg.destination || ''}`,
          included: inc.included || '',
          excluded: inc.excluded || '',
        },
        items: [
          {
            itemType: 'TOUR',
            description: `${pkg.title} (${pkg.package_ref}) — ${totalPax} pax`,
            quantity: 1,
            unitPrice: selling,
          },
        ],
      },
      adminUser,
    );

    await this.prisma.crmTourPackage.update({
      where: { id },
      data: { quotation_id: qRes.data.id, status: 'QUOTED' },
    });

    return { status: 'success', data: qRes.data };
  }

  // CUSTOMER COPY PDF (Pages 9-10 ONLY — NEVER includes supplier costs or margins)
  async buildCustomerCopyPdf(id: string): Promise<{ filename: string; buffer: Buffer; pkg: any }> {
    const pkg = await this.prisma.crmTourPackage.findUnique({ where: { id } });
    if (!pkg) throw new NotFoundException('Tour package not found.');

    const pdf = new SimpleA4Pdf();
    const logoBuf = this.getLogoBuffer();
    const brief: any = pkg.brief_data || {};
    const inc: any = pkg.inclusions_data || {};
    const costing: any = pkg.costing_data || {};
    const routing: any = pkg.routing_data || {};
    const suppliers: any = pkg.suppliers_data || {};
    const daily: any[] = Array.isArray(pkg.daily_itinerary) && pkg.daily_itinerary.length > 0
      ? pkg.daily_itinerary
      : Array.isArray(pkg.outline_days)
      ? pkg.outline_days
      : [];

    const drawBox = (x: number, y: number, wBox: number, label: string, val: string, h = 19) => {
      pdf.text(label, x, y, { size: 7.5, color: DOC_MUTED });
      pdf.box(x, y + 9, wBox, h, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.5 });
      if (val) {
        pdf.wrapText(String(val), x + 5, y + 14, Math.max(18, Math.floor(wBox / 5.2)), 9.5, {
          size: 8.2,
          color: '#0F172A',
        });
      }
    };

    // PAGE 1 (Template 09/10: Package Overview)
    drawDellicsDocHeader(pdf, logoBuf, {
      subtitleLeft: 'YOUR TRAVEL EXPERIENCE — CUSTOMER COPY',
      rightTopLabel: 'PACKAGE OVERVIEW',
    });

    let y = 104;
    pdf.text('Your travel experience', 36, y, { bold: true, size: 16, color: DOC_NAVY });
    pdf.text('A professionally prepared travel proposal from Dellics Travels.', 36, y + 20, { size: 8.5, color: DOC_MUTED });
    y += 38;

    drawBox(36, y, 256, 'Package title / destination', `${pkg.title}${pkg.destination ? ` — ${pkg.destination}` : ''}`);
    drawBox(302, y, 257, 'Prepared for / reference', `${pkg.client_name || 'Valued Client'} (${pkg.package_ref})`);
    y += 34;

    const travelDatesStr = [
      pkg.departure_date ? new Date(pkg.departure_date).toLocaleDateString('en-GB') : '',
      pkg.return_date ? new Date(pkg.return_date).toLocaleDateString('en-GB') : '',
    ]
      .filter(Boolean)
      .join(' to ');
    drawBox(36, y, 180, 'Travel dates', travelDatesStr || 'To be confirmed');
    drawBox(224, y, 160, 'Duration (days / nights)', `${pkg.days_count} days / ${pkg.nights_count} nights`);
    drawBox(392, y, 167, 'Number of travellers', `${pkg.adults} adult(s), ${pkg.children} child(ren), ${pkg.infants} infant(s)`);
    y += 34;
    drawBox(36, y, 523, 'Experience overview / highlights', brief.preferences || '', 42);
    y += 58;

    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('Accommodation & transport', 46, y + 1.5, { bold: true, size: 10, color: DOC_NAVY });
    y += 18;
    const accomSummary = [
      Array.isArray(suppliers.hotels) && suppliers.hotels.length > 0
        ? `Hotels: ${suppliers.hotels.map((h: any) => h.hotel || h.city).filter(Boolean).join(', ')}`
        : '',
      Array.isArray(routing.sectors) && routing.sectors.length > 0
        ? `Transport: ${routing.sectors.map((s: any) => `${s.origin || ''}->${s.destination || ''}`).join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join(' | ');
    drawBox(36, y, 523, 'Hotels / room category / meal basis / flights or transfers', accomSummary || 'As detailed in your daily programme', 34);
    y += 50;

    pdf.rect(36, y, 4, 13, DOC_ORANGE);
    pdf.text('Package price & inclusions', 46, y + 1.5, { bold: true, size: 10, color: DOC_NAVY });
    y += 18;
    drawBox(36, y, 256, 'Price per person / currency', `${pkg.currency} ${Number(pkg.price_per_pax || 0).toFixed(2)}`);
    drawBox(302, y, 257, 'Total package price / currency', `${pkg.currency} ${Number(pkg.selling_price || 0).toFixed(2)}`);
    y += 34;
    drawBox(36, y, 256, 'Deposit / balance due', costing.dueDates || 'Per quotation terms');
    drawBox(302, y, 257, 'Offer validity / booking status', `${pkg.status}${costing.quoteValidUntil ? ` (Valid until ${costing.quoteValidUntil})` : ''}`);
    y += 34;
    drawBox(36, y, 256, 'Included services', inc.included || '', 54);
    drawBox(302, y, 257, 'Excluded services', inc.excluded || '', 54);
    y += 70;
    drawBox(36, y, 523, 'Key booking conditions, travel requirements and contact details', inc.paymentTerms || inc.entryRequirements || '', 38);
    y += 52;
    pdf.text('Services and prices are subject to the stated quotation terms and availability until confirmed.', 36, y, {
      size: 7.8,
      color: DOC_MUTED,
    });
    drawDellicsDocFooter(pdf, 'CLIENT COPY | OVERVIEW');

    // PAGE 2+ (Template 10/10: Day-by-Day Itinerary, 4 days per page)
    const daysToRender = daily.length > 0 ? daily : [{ dayNumber: 1, title: 'Day 1', city: pkg.destination || '', narrative: 'Itinerary details to be finalised.' }];
    for (let i = 0; i < daysToRender.length; i += 4) {
      pdf.addPage();
      drawDellicsDocHeader(pdf, logoBuf, {
        subtitleLeft: 'YOUR DAY-BY-DAY ITINERARY — CUSTOMER COPY',
        rightTopLabel: 'DAILY PROGRAMME',
      });
      let dy = 102;
      pdf.text('Your day-by-day itinerary', 36, dy, { bold: true, size: 15, color: DOC_NAVY });
      pdf.text(`Package: ${pkg.package_ref} — ${pkg.destination || pkg.title}`, 36, dy + 19, { size: 8.5, color: DOC_MUTED });
      dy += 36;

      const chunk = daysToRender.slice(i, i + 4);
      chunk.forEach((d: any, idx: number) => {
        pdf.box(36, dy, 523, 146, { fillHex: '#F8FAFC', strokeHex: '#CBD5E1', lineWidth: 0.7 });
        pdf.text(`Day ${d.dayNumber || i + idx + 1}${d.date ? ` (${d.date})` : ''} — ${d.city || ''}`, 46, dy + 10, {
          bold: true,
          size: 9.5,
          color: DOC_NAVY,
        });
        if (d.title) {
          pdf.text(String(d.title), 320, dy + 10, { bold: true, size: 8.5, color: DOC_ORANGE, alignRightWidth: 228 });
        }
        const acts = Array.isArray(d.schedule) && d.schedule.length > 0
          ? d.schedule.map((s: any) => `${s.start || ''}: ${s.activity || ''}`).join(' | ')
          : d.activities || d.narrative || '';
        pdf.wrapText(acts, 46, dy + 28, 92, 11, { size: 8.2, color: DOC_SLATE });
        const footMeta = [
          d.hotel ? `Overnight: ${d.hotel}` : '',
          d.meals ? `Meals: ${d.meals}` : '',
        ]
          .filter(Boolean)
          .join(' | ');
        if (footMeta) {
          pdf.text(footMeta, 46, dy + 126, { size: 7.8, bold: true, color: DOC_MUTED });
        }
        dy += 156;
      });
      pdf.text('Times are local and may change for operational reasons; follow confirmed arrangements and booking terms.', 36, 772, {
        size: 7.5,
        color: DOC_MUTED,
      });
      drawDellicsDocFooter(pdf, 'CLIENT COPY | DAILY PROGRAMME');
    }

    return {
      filename: `${pkg.package_ref}-Customer-Copy.pdf`,
      buffer: pdf.toBuffer(),
      pkg,
    };
  }

  async emailCustomerCopy(id: string, adminUser: any) {
    const { filename, buffer, pkg } = await this.buildCustomerCopyPdf(id);
    if (!pkg.client_email) {
      throw new BadRequestException('Client email is required to send this itinerary package.');
    }
    const res = await sendResendEmail({
      to: pkg.client_email,
      subject: `Your Travel Itinerary: ${pkg.title} (${pkg.package_ref}) — Dellics Travels`,
      html: `<p>Hello ${pkg.client_name || 'Valued Client'},</p><p>Please find attached your travel itinerary proposal <strong>${pkg.title}</strong> (${pkg.package_ref}).</p>`,
      attachments: [{ filename, content: buffer.toString('base64') }],
    });
    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'TOUR_PACKAGE_EMAILED',
      details: { id, packageRef: pkg.package_ref, sent: res.sent },
    });
    return { status: 'success', sent: res.sent };
  }
}
