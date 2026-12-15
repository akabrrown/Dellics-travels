import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { CreatePartnerDto, UpdatePartnerDto } from './dto/partner.dto';

@Injectable()
export class PartnersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
  ) {}

  private normalizeTypes(types?: string[], fallbackType?: string): string[] {
    const cleaned = (types || [])
      .map((t) => String(t).trim())
      .filter(Boolean);
    if (cleaned.length > 0) return Array.from(new Set(cleaned));
    if (fallbackType && fallbackType.trim()) return [fallbackType.trim()];
    return ['Other'];
  }

  private formatPartner(p: any) {
    const resolvedTypes =
      Array.isArray(p.types) && p.types.length > 0
        ? p.types
        : p.type
        ? [p.type]
        : ['Other'];
    return {
      id: p.id,
      name: p.name,
      type: resolvedTypes[0] || p.type,
      types: resolvedTypes,
      logoUrl: p.logo_url || '',
      website: p.website || '',
      contactPerson: p.contact_person || '',
      email: p.email || '',
      phone: p.phone || '',
      notes: p.notes || '',
      showOnWebsite: p.show_on_website,
      isActive: p.is_active,
      invoiceCount: p._count?.invoices ?? 0,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    };
  }

  async findAll(activeOnly = false, typeFilter?: string) {
    const rows = await this.prisma.partner.findMany({
      where: activeOnly ? { is_active: true } : undefined,
      include: { _count: { select: { invoices: true } } },
      orderBy: [{ is_active: 'desc' }, { name: 'asc' }],
    });
    let formatted = rows.map((r) => this.formatPartner(r));
    if (typeFilter && typeFilter !== 'ALL') {
      const target = typeFilter.trim().toLowerCase();
      formatted = formatted.filter((p) =>
        p.types.some((t: string) => t.toLowerCase() === target),
      );
    }
    return {
      status: 'success',
      data: formatted,
    };
  }

  async findPublic() {
    const rows = await this.prisma.partner.findMany({
      where: { is_active: true, show_on_website: true },
      orderBy: { name: 'asc' },
    });
    return {
      status: 'success',
      data: rows.map((p) => ({
        id: p.id,
        name: p.name,
        type: p.type,
        logoUrl: p.logo_url || '',
        website: p.website || '',
      })),
    };
  }

  async create(dto: CreatePartnerDto, actor: { id: string; email: string }) {
    const resolvedTypes = this.normalizeTypes(dto.types, dto.type);
    const created = await this.prisma.partner.create({
      data: {
        name: dto.name.trim(),
        type: resolvedTypes[0],
        types: resolvedTypes,
        logo_url: dto.logoUrl?.trim() || null,
        website: dto.website?.trim() || null,
        contact_person: dto.contactPerson?.trim() || null,
        email: dto.email?.trim() || null,
        phone: dto.phone?.trim() || null,
        notes: dto.notes?.trim() || null,
        show_on_website: Boolean(dto.showOnWebsite),
        is_active: dto.isActive !== undefined ? Boolean(dto.isActive) : true,
      },
      include: { _count: { select: { invoices: true } } },
    });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'PARTNER_CREATED',
      details: { partnerId: created.id, name: created.name, type: created.type },
    });

    return { status: 'success', data: this.formatPartner(created) };
  }

  async update(
    id: string,
    dto: UpdatePartnerDto,
    actor: { id: string; email: string },
  ) {
    const existing = await this.prisma.partner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Partner not found.');

    const nextTypes =
      dto.types !== undefined || dto.type !== undefined
        ? this.normalizeTypes(dto.types, dto.type ?? existing.type)
        : undefined;

    const updated = await this.prisma.partner.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(nextTypes !== undefined ? { type: nextTypes[0], types: nextTypes } : {}),
        ...(dto.logoUrl !== undefined ? { logo_url: dto.logoUrl.trim() || null } : {}),
        ...(dto.website !== undefined ? { website: dto.website.trim() || null } : {}),
        ...(dto.contactPerson !== undefined
          ? { contact_person: dto.contactPerson.trim() || null }
          : {}),
        ...(dto.email !== undefined ? { email: dto.email.trim() || null } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
        ...(dto.showOnWebsite !== undefined
          ? { show_on_website: Boolean(dto.showOnWebsite) }
          : {}),
        ...(dto.isActive !== undefined ? { is_active: Boolean(dto.isActive) } : {}),
      },
      include: { _count: { select: { invoices: true } } },
    });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'PARTNER_UPDATED',
      details: { partnerId: updated.id, name: updated.name, isActive: updated.is_active },
    });

    return { status: 'success', data: this.formatPartner(updated) };
  }

  async remove(id: string, actor: { id: string; email: string }) {
    const existing = await this.prisma.partner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Partner not found.');

    const invoiceCount = await this.prisma.manualInvoice.count({
      where: { partner_id: id },
    });

    if (invoiceCount > 0) {
      const deactivated = await this.prisma.partner.update({
        where: { id },
        data: { is_active: false },
        include: { _count: { select: { invoices: true } } },
      });

      await this.rolesService.logAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'PARTNER_DEACTIVATED',
        details: {
          partnerId: id,
          name: existing.name,
          reason: `Referenced by ${invoiceCount} invoice(s)`,
        },
      });

      return {
        status: 'success',
        deactivated: true,
        message: `"${existing.name}" is used on ${invoiceCount} invoice(s), so it was deactivated instead of deleted.`,
        data: this.formatPartner(deactivated),
      };
    }

    await this.prisma.partner.delete({ where: { id } });

    await this.rolesService.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'PARTNER_DELETED',
      details: { partnerId: id, name: existing.name },
    });

    return {
      status: 'success',
      deactivated: false,
      message: `Partner "${existing.name}" deleted.`,
    };
  }
}
