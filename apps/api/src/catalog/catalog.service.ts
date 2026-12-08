import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { normalizeCatalogBadges } from '@dellics/config';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_CATALOG_SCHOOLS } from './default-catalog';
import { CreateCatalogSchoolDto } from './dto/create-school.dto';

@Injectable()
export class CatalogService {
  private readonly logger = new Logger(CatalogService.name);

  constructor(private readonly prisma: PrismaService) {}

  private formatSchool(s: any) {
    let meta: any = {};
    if (s.flag && typeof s.flag === 'string' && s.flag.startsWith('{')) {
      try {
        meta = JSON.parse(s.flag);
      } catch {}
    }

    const programmes =
      Array.isArray(s.popular_programs) && s.popular_programs.length > 0
        ? s.popular_programs
        : Array.isArray(meta.programmes) && meta.programmes.length > 0
        ? meta.programmes
        : [];

    return {
      id: s.id,
      name: s.name,
      country: s.country,
      location: s.country,
      city: meta.city || s.city || '',
      level: meta.level || s.level || 'Undergraduate & Postgraduate',
      flag: meta.flag || (s.flag && !s.flag.startsWith('{') ? s.flag : '🎓'),
      programs_count: s.programs_count || programmes.length || 0,
      tuition: s.tuition,
      applicationFee: meta.applicationFee || s.application_fee || 'Free',
      application_fee: meta.applicationFee || s.application_fee || 'Free',
      intake: meta.intake || s.intake || 'Fall 2026',
      ranking: meta.ranking || s.ranking || '',
      scholarshipCoverage: meta.scholarshipCoverage || s.scholarship_coverage || '',
      scholarship_coverage: meta.scholarshipCoverage || s.scholarship_coverage || '',
      successChance: meta.successChance || s.success_chance || '',
      programmes: programmes,
      popular_programs: programmes,
      badges: normalizeCatalogBadges(meta.badges || s.badges),
      createdAt: s.created_at ? new Date(s.created_at).toISOString() : new Date().toISOString(),
      updatedAt: s.updated_at ? new Date(s.updated_at).toISOString() : new Date().toISOString(),
    };
  }

  async getSchools(country?: string) {
    try {
      const where: any = {};
      if (country && country !== 'all') {
        where.country = { equals: country, mode: 'insensitive' };
      }

      const schools = await this.prisma.catalogSchool.findMany({
        where,
        orderBy: { created_at: 'desc' },
      });

      if (schools.length === 0) {
        let filtered = DEFAULT_CATALOG_SCHOOLS;
        if (country && country !== 'all') {
          filtered = filtered.filter(
            (s) =>
              s.country.toLowerCase() === country.toLowerCase() ||
              s.location?.toLowerCase() === country.toLowerCase()
          );
        }
        return { success: true, data: filtered, source: 'default_fallback' };
      }

      const formatted = schools.map((s) => this.formatSchool(s));
      // Merge database schools with default catalog schools so seed universities remain accessible
      const dbSchoolNames = new Set(formatted.map((s) => s.name.toLowerCase().trim()));
      const remainingDefaults = DEFAULT_CATALOG_SCHOOLS.filter(
        (def) => !dbSchoolNames.has(def.name.toLowerCase().trim())
      );
      const combined = [...formatted, ...remainingDefaults];

      return { success: true, data: combined, source: 'database' };
    } catch (err: any) {
      this.logger.warn(`Catalog query fallback triggered: ${err.message}`);
      let filtered = DEFAULT_CATALOG_SCHOOLS;
      if (country && country !== 'all') {
        filtered = filtered.filter(
          (s) =>
            s.country.toLowerCase() === country.toLowerCase() ||
            s.location?.toLowerCase() === country.toLowerCase()
        );
      }
      return { success: true, data: filtered, source: 'default_fallback' };
    }
  }

  async createSchool(dto: CreateCatalogSchoolDto) {
    const country = dto.country || dto.location || 'Global';
    const progs =
      Array.isArray(dto.popular_programs) && dto.popular_programs.length > 0
        ? dto.popular_programs
        : Array.isArray(dto.programmes) && dto.programmes.length > 0
        ? dto.programmes
        : typeof dto.programmes === 'string'
        ? (dto.programmes as string)
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean)
        : [];

    const meta = {
      level: dto.level || 'Undergraduate & Postgraduate',
      city: dto.city || '',
      applicationFee: dto.applicationFee || dto.application_fee || 'Free',
      intake: dto.intake || 'Fall 2026',
      ranking: dto.ranking || '',
      scholarshipCoverage: dto.scholarshipCoverage || dto.scholarship_coverage || '',
      successChance: dto.successChance ?? dto.success_chance ?? '',
      badges: normalizeCatalogBadges(dto.badges),
      flag: dto.flag || '🎓',
      programmes: progs,
    };

    const school = await this.prisma.catalogSchool.create({
      data: {
        name: dto.name,
        country: country,
        flag: JSON.stringify(meta),
        programs_count: dto.programs_count || progs.length || 10,
        tuition: dto.tuition || 'Contact for Fees',
        popular_programs: progs,
      },
    });

    return { success: true, data: this.formatSchool(school) };
  }

  async updateSchool(id: string, dto: CreateCatalogSchoolDto) {
    const existing = await this.prisma.catalogSchool.findUnique({ where: { id } });
    if (!existing) {
      return this.createSchool(dto);
    }

    const country = dto.country || dto.location || existing.country;
    const progs =
      Array.isArray(dto.popular_programs) && dto.popular_programs.length > 0
        ? dto.popular_programs
        : Array.isArray(dto.programmes) && dto.programmes.length > 0
        ? dto.programmes
        : typeof dto.programmes === 'string'
        ? (dto.programmes as string)
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean)
        : existing.popular_programs;

    let existingMeta: any = {};
    if (existing.flag && existing.flag.startsWith('{')) {
      try {
        existingMeta = JSON.parse(existing.flag);
      } catch {}
    }

    const meta = {
      ...existingMeta,
      level: dto.level !== undefined ? dto.level : existingMeta.level || 'Undergraduate & Postgraduate',
      city: dto.city !== undefined ? dto.city : existingMeta.city || '',
      applicationFee: dto.applicationFee || dto.application_fee || existingMeta.applicationFee || 'Free',
      intake: dto.intake !== undefined ? dto.intake : existingMeta.intake || 'Fall 2026',
      ranking: dto.ranking !== undefined ? dto.ranking : existingMeta.ranking || '',
      scholarshipCoverage: dto.scholarshipCoverage !== undefined ? dto.scholarshipCoverage : existingMeta.scholarshipCoverage || '',
      successChance:
        dto.successChance !== undefined
          ? dto.successChance
          : dto.success_chance !== undefined
          ? dto.success_chance
          : existingMeta.successChance || '',
      badges: normalizeCatalogBadges(dto.badges ?? existingMeta.badges),
      flag: dto.flag || existingMeta.flag || '🎓',
      programmes: progs,
    };

    const updated = await this.prisma.catalogSchool.update({
      where: { id },
      data: {
        name: dto.name || existing.name,
        country: country,
        flag: JSON.stringify(meta),
        programs_count: dto.programs_count || progs.length || existing.programs_count,
        tuition: dto.tuition || existing.tuition,
        popular_programs: progs,
      },
    });

    return { success: true, data: this.formatSchool(updated) };
  }

  async deleteSchool(id: string) {
    const existing = await this.prisma.catalogSchool.findUnique({ where: { id } });
    if (!existing) {
      // In case the id is from the default seed (e.g. oxford-01), don't crash
      return { success: true, message: `School ${id} acknowledged for removal.` };
    }

    await this.prisma.catalogSchool.delete({ where: { id } });
    return { success: true, message: `School ${existing.name} removed from catalog.` };
  }
}
