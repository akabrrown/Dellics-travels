import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { AttachmentsService } from '../attachments/attachments.service';
import { maskPassport } from '../visa/visa.service';

@Injectable()
export class CrmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
    private readonly attachmentsService: AttachmentsService,
  ) {}

  private async canViewFullPassport(adminUser?: any): Promise<boolean> {
    if (!adminUser) return false;
    if (
      adminUser.roleId === 'master_admin' ||
      adminUser.adminRoleId === 'master_admin'
    ) {
      return true;
    }
    const roleId = adminUser.roleId || adminUser.adminRoleId;
    return this.rolesService.hasPermission(roleId, 'travelers.view_full_passport');
  }

  async getCustomers(
    params: {
      search?: string;
      segment?: string;
      tier?: string;
      source?: string;
      includeVoid?: string;
      page?: number;
      limit?: number;
    },
    adminUser?: any,
  ) {
    const showFullPassport = await this.canViewFullPassport(adminUser);
    const { search, segment, tier, source, includeVoid, page = 1, limit = 50 } = params;
    const skip = (page - 1) * limit;

    const where: Record<string, any> = {};
    if (includeVoid !== 'true') {
      where.crm_status = 'ACTIVE';
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (tier && tier !== 'ALL') {
      where.membership_tier = tier;
    }

    if (segment === 'VIP') {
      where.membership_tier = 'ELITE';
    } else if (segment === 'LEADS') {
      where.leads = {
        some: {
          stage: {
            in: [
              'NEW',
              'CONTACTED',
              'QUALIFIED',
              'PROPOSAL_SENT',
              'NEGOTIATING',
            ],
          },
        },
      };
    } else if (segment === 'ESIM') {
      where.esim_orders = { some: {} };
    } else if (segment === 'AT_RISK') {
      const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
      where.updated_at = { lt: sixtyDaysAgo };
      where.trips = { some: {} };
    } else if (segment === 'DORMANT') {
      const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      where.updated_at = { lt: ninetyDaysAgo };
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updated_at: 'desc' },
        include: {
          trips: {
            include: {
              bookings: {
                include: { payments: true },
              },
            },
          },
          esim_orders: true,
          leads: true,
          interactions: {
            orderBy: { created_at: 'desc' },
            take: 1,
          },
          rewards: {
            orderBy: { created_at: 'desc' },
            take: 5,
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    const customers = users.map((u) => {
      const allBookings = u.trips.flatMap((t) => t.bookings);
      const allPayments = allBookings.flatMap((b) => b.payments);
      const succeededPayments = allPayments.filter(
        (p) => p.status === 'SUCCEEDED',
      );

      const lifetimeGhs = succeededPayments
        .filter((p) => p.currency === 'GHS')
        .reduce((sum, p) => sum + Number(p.amount), 0);
      const lifetimeUsd = succeededPayments
        .filter((p) => p.currency === 'USD')
        .reduce((sum, p) => sum + Number(p.amount), 0);

      const activeProducts: string[] = [];
      const bookingTypes = new Set(allBookings.map((b) => b.type));
      if (bookingTypes.has('FLIGHT')) activeProducts.push('FLIGHTS');
      if (bookingTypes.has('HOTEL')) activeProducts.push('HOTELS');
      if (bookingTypes.has('PACKAGE')) activeProducts.push('TOURS');
      if (bookingTypes.has('ACTIVITY')) activeProducts.push('TOURS');
      if (u.esim_orders.length > 0) activeProducts.push('ESIM');
      if (u.leads.some((l) => l.source === 'VISA_REQUEST'))
        activeProducts.push('VISA');
      if (u.leads.some((l) => l.source === 'DIASPORA_PACKAGE'))
        activeProducts.push('DIASPORA');

      const openLeads = u.leads.filter((l) =>
        [
          'NEW',
          'CONTACTED',
          'QUALIFIED',
          'PROPOSAL_SENT',
          'NEGOTIATING',
        ].includes(l.stage),
      );

      let currentStatus = 'INACTIVE';
      const confirmedBookings = allBookings.filter(
        (b) => b.status === 'CONFIRMED',
      );
      const completedBookings = allBookings.filter(
        (b) => b.status === 'COMPLETED',
      );
      if (confirmedBookings.length > 0) currentStatus = 'CONFIRMED';
      if (completedBookings.length > 0 && confirmedBookings.length === 0)
        currentStatus = 'COMPLETED';
      if (openLeads.length > 0 && allBookings.length === 0)
        currentStatus = 'LEAD';

      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        country: u.passport_country || u.nationality || 'Ghana',
        countryCode: (u.nationality || 'GH').substring(0, 2).toUpperCase(),
        membershipTier: u.membership_tier,
        pointsBalance: u.points_balance,
        totalTrips: u.trips.length,
        totalBookings: allBookings.length,
        lifetimeSpendGhs: Math.round(lifetimeGhs),
        lifetimeSpendUsd: Math.round(lifetimeUsd),
        activeProducts,
        currentStatus,
        primaryRouteOrInterest:
          u.interactions[0]?.subject || openLeads[0]?.notes || '-',
        lastActive: u.interactions[0]?.created_at || u.updated_at,
        passportVerified: !!u.passport_number,
        passportNumber: maskPassport(u.passport_number, showFullPassport),
        passportExpiry: u.passport_expiry || '',
        nationality: u.nationality || '',
        address: u.address || '',
        dateOfBirth: u.date_of_birth,
        preferredContactMethod: u.preferred_contact_method || '',
        referralSource: u.referral_source || '',
        marketingOptIn: u.marketing_opt_in,
        hasPortalLogin: u.has_portal_login,
        crmNotes: u.crm_notes || '',
        crmAttachments: Array.isArray(u.crm_attachments) ? u.crm_attachments : [],
        source: u.crm_source || 'WEBSITE',
        sourceLabel:
          u.crm_source === 'MANUAL'
            ? `Manual — added by ${u.crm_created_by || 'Staff'}`
            : 'Website',
        crmStatus: u.crm_status || 'ACTIVE',
        crmVoidReason: u.crm_void_reason || '',
        hasOpenInquiry: openLeads.length > 0,
        inquirySummary: openLeads[0]?.notes || undefined,
        eSimActive: u.esim_orders.some((o) => o.status === 'ACTIVE'),
        leadSource: u.leads[0]?.source || null,
        churnRiskDays: Math.floor(
          (Date.now() -
            new Date(u.interactions[0]?.created_at || u.updated_at).getTime()) /
            (1000 * 60 * 60 * 24),
        ),
      };
    });

    return { data: customers, total, page, limit };
  }

  async getCustomerById(id: string, adminUser?: any) {
    const showFullPassport = await this.canViewFullPassport(adminUser);
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        trips: {
          include: {
            bookings: {
              include: { payments: true, reviews: true },
            },
          },
        },
        memberships: true,
        rewards: { orderBy: { created_at: 'desc' } },
        esim_orders: { include: { esim_plan: true } },
        interactions: { orderBy: { created_at: 'desc' } },
        leads: { orderBy: { created_at: 'desc' } },
        price_alerts: true,
        fare_freezes: true,
      },
    });

    if (!user) return null;

    const allBookings = user.trips.flatMap((t) => t.bookings);
    const allPayments = allBookings.flatMap((b) => b.payments);
    const succeededPayments = allPayments.filter(
      (p) => p.status === 'SUCCEEDED',
    );

    const revenueByProduct: Record<string, number> = {};
    for (const booking of allBookings) {
      const bookingPayments = booking.payments.filter(
        (p) => p.status === 'SUCCEEDED',
      );
      const revenue = bookingPayments.reduce((s, p) => s + Number(p.amount), 0);
      const key = booking.type;
      revenueByProduct[key] = (revenueByProduct[key] || 0) + revenue;
    }

    return {
      profile: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        membershipTier: user.membership_tier,
        pointsBalance: user.points_balance,
        nationality: user.nationality,
        homeAirport: user.home_airport,
        seatPreference: user.seat_preference,
        mealPreference: user.meal_preference,
        emergencyContact: user.emergency_contact,
        emergencyPhone: user.emergency_phone,
        passportNumber: maskPassport(user.passport_number, showFullPassport),
        passportExpiry: user.passport_expiry,
        passportCountry: user.passport_country,
        onboardingCompleted: user.onboarding_completed,
        createdAt: user.created_at,
        updatedAt: user.updated_at,
      },
      bookings: allBookings.map((b) => ({
        id: b.id,
        type: b.type,
        status: b.status,
        supplierRef: b.supplier_ref,
        payments: b.payments.map((p) => ({
          amount: Number(p.amount),
          currency: p.currency,
          status: p.status,
          reference: p.paystack_reference,
          createdAt: p.created_at,
        })),
        reviews: b.reviews,
        createdAt: b.created_at,
      })),
      esimOrders: user.esim_orders.map((o) => ({
        id: o.id,
        plan: o.esim_plan,
        status: o.status,
        iccid: o.iccid,
        airtimeMinutes: o.airtime_minutes,
        createdAt: o.created_at,
      })),
      interactions: user.interactions,
      leads: user.leads,
      revenueByProduct,
      totalRevenue: succeededPayments.reduce((s, p) => s + Number(p.amount), 0),
      rewards: user.rewards,
      memberships: user.memberships,
      priceAlerts: user.price_alerts,
    };
  }

  async getCustomerInteractions(userId: string, limit = 50) {
    return this.prisma.customerInteraction.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      take: limit,
    });
  }

  async getInteractionsByInquiry(inquiryId: string) {
    return this.prisma.customerInteraction.findMany({
      where: { inquiry_id: inquiryId },
      orderBy: { created_at: 'asc' },
    });
  }

  async getCustomerRevenue(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        trips: {
          include: {
            bookings: {
              include: { payments: { where: { status: 'SUCCEEDED' } } },
            },
          },
        },
        esim_orders: { include: { esim_plan: true } },
      },
    });

    if (!user) return null;

    const allBookings = user.trips.flatMap((t) => t.bookings);
    const byType: Record<
      string,
      { count: number; totalGhs: number; totalUsd: number }
    > = {};

    for (const booking of allBookings) {
      if (!byType[booking.type]) {
        byType[booking.type] = { count: 0, totalGhs: 0, totalUsd: 0 };
      }
      byType[booking.type].count++;
      for (const p of booking.payments) {
        if (p.currency === 'GHS')
          byType[booking.type].totalGhs += Number(p.amount);
        else if (p.currency === 'USD')
          byType[booking.type].totalUsd += Number(p.amount);
      }
    }

    return { userId, revenueByProduct: byType };
  }

  async getPipeline(params: {
    source?: string;
    agent?: string;
    stage?: string;
    includeVoid?: string;
  }) {
    const where: Record<string, any> = {};
    if (params.includeVoid !== 'true') where.status = 'ACTIVE';
    if (params.source && params.source !== 'ALL') where.source = params.source;
    if (params.agent) where.assigned_agent = params.agent;
    if (params.stage && params.stage !== 'ALL') where.stage = params.stage;

    const leads = await this.prisma.leadPipeline.findMany({
      where,
      orderBy: { updated_at: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            membership_tier: true,
          },
        },
        inquiry: true,
      },
    });

    const stages = [
      'NEW',
      'CONTACTED',
      'QUALIFIED',
      'PROPOSAL_SENT',
      'NEGOTIATING',
      'WON',
      'LOST',
      'DORMANT',
    ];
    const pipeline: Record<string, typeof leads> = {};
    for (const stage of stages) {
      pipeline[stage] = leads.filter((l) => l.stage === stage);
    }

    const stageValues: Record<string, number> = {};
    for (const stage of stages) {
      stageValues[stage] = pipeline[stage].reduce(
        (sum, l) => sum + Number(l.estimated_value || 0),
        0,
      );
    }

    return { pipeline, stageValues, total: leads.length };
  }

  async updateLeadStage(
    leadId: string,
    data: {
      stage: string;
      assigned_agent?: string;
      notes?: string;
      lost_reason?: string;
    },
  ) {
    return this.prisma.leadPipeline.update({
      where: { id: leadId },
      data: {
        stage: data.stage as any,
        ...(data.assigned_agent !== undefined
          ? { assigned_agent: data.assigned_agent }
          : {}),
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        ...(data.lost_reason !== undefined
          ? { lost_reason: data.lost_reason }
          : {}),
      },
    });
  }

  async logInteraction(data: {
    user_id?: string;
    channel: string;
    subject: string;
    content: string;
    metadata?: Record<string, any>;
    agent_id?: string;
    inquiry_id?: string;
    booking_id?: string;
  }) {
    return this.prisma.customerInteraction.create({
      data: {
        user_id: data.user_id || null,
        channel: data.channel as any,
        subject: data.subject,
        content: data.content,
        metadata: data.metadata || undefined,
        agent_id: data.agent_id || null,
        inquiry_id: data.inquiry_id || null,
        booking_id: data.booking_id || null,
      },
    });
  }

  async getStats() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

    const [
      totalCustomers,
      activeThisMonth,
      newLeads7d,
      wonLeads,
      totalLeads,
      activeEsims,
      openInquiriesCount,
      atRiskCount,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: 'USER' } }),
      this.prisma.customerInteraction
        .groupBy({
          by: ['user_id'],
          where: { created_at: { gte: thirtyDaysAgo }, user_id: { not: null } },
        })
        .then((r) => r.length),
      this.prisma.leadPipeline.count({
        where: { stage: 'NEW', created_at: { gte: sevenDaysAgo } },
      }),
      this.prisma.leadPipeline.count({ where: { stage: 'WON' } }),
      this.prisma.leadPipeline.count({
        where: { stage: { notIn: ['WON', 'LOST', 'DORMANT'] } },
      }),
      this.prisma.eSIMOrder.count({ where: { status: 'ACTIVE' } }),
      this.prisma.leadPipeline.count({
        where: {
          stage: {
            in: [
              'NEW',
              'CONTACTED',
              'QUALIFIED',
              'PROPOSAL_SENT',
              'NEGOTIATING',
            ],
          },
        },
      }),
      this.prisma.user.count({
        where: {
          role: 'USER',
          updated_at: { lt: sixtyDaysAgo },
          trips: { some: {} },
        },
      }),
    ]);

    const conversionRate =
      totalLeads > 0
        ? Math.round((wonLeads / (wonLeads + totalLeads)) * 100)
        : 0;

    return {
      totalCustomers,
      activeThisMonth,
      newLeads7d,
      conversionRate,
      activeEsims,
      openInquiries: openInquiriesCount,
      atRiskCount,
      wonLeads,
    };
  }

  async checkDuplicateCustomer(email?: string, phone?: string) {
    const cleanEmail = email?.trim().toLowerCase() || '';
    const cleanPhone = phone?.trim() || '';
    if (!cleanEmail && !cleanPhone) {
      return { matches: [] };
    }
    const orConds: any[] = [];
    if (cleanEmail) {
      orConds.push({ email: { equals: cleanEmail, mode: 'insensitive' } });
    }
    if (cleanPhone) {
      orConds.push({ phone: cleanPhone });
    }
    const matches = await this.prisma.user.findMany({
      where: { OR: orConds },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        crm_source: true,
        crm_status: true,
      },
      take: 10,
    });
    return { matches };
  }

  async createManualCustomer(dto: any, adminUser: any) {
    if (!dto.name?.trim()) {
      throw new BadRequestException('Customer name is required.');
    }
    const cleanEmail = dto.email?.trim().toLowerCase();
    if (!cleanEmail) {
      throw new BadRequestException(
        'Email is required for CRM customers. Add phone-only walk-ins as a Lead instead.',
      );
    }

    const adminName = adminUser?.name || adminUser?.email || 'Staff';

    if (dto.mergeExistingId) {
      return this.updateManualCustomer(dto.mergeExistingId, dto, adminUser);
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: cleanEmail },
      select: { id: true, name: true, email: true, phone: true },
    });
    if (existing) {
      throw new BadRequestException(
        `A customer with email ${cleanEmail} already exists (${existing.name}). Open or merge their profile instead.`,
      );
    }

    const created = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email: cleanEmail,
        phone: dto.phone?.trim() || null,
        nationality: dto.nationality?.trim() || null,
        address: dto.address?.trim() || null,
        date_of_birth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
        passport_number: dto.passportNumber?.trim() || null,
        passport_expiry: dto.passportExpiry?.trim() || null,
        preferred_contact_method: dto.preferredContactMethod?.trim() || null,
        referral_source: dto.referralSource?.trim() || null,
        marketing_opt_in: Boolean(dto.marketingOptIn),
        has_portal_login: false,
        password_hash: null,
        role: 'USER',
        crm_notes: dto.notes?.trim() || null,
        crm_attachments: Array.isArray(dto.attachments) ? dto.attachments : [],
        crm_source: 'MANUAL',
        crm_created_by: adminName,
        crm_status: 'ACTIVE',
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CUSTOMER_CREATED_MANUAL',
      details: {
        customerId: created.id,
        name: created.name,
        email: created.email,
      },
    });

    return { status: 'success', data: created };
  }

  async updateManualCustomer(id: string, dto: any, adminUser: any) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Customer not found.');
    if (existing.crm_status === 'VOID') {
      throw new BadRequestException('Cannot edit a voided customer record.');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone?.trim() || null } : {}),
        ...(dto.nationality !== undefined
          ? { nationality: dto.nationality?.trim() || null }
          : {}),
        ...(dto.address !== undefined
          ? { address: dto.address?.trim() || null }
          : {}),
        ...(dto.dateOfBirth !== undefined
          ? { date_of_birth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null }
          : {}),
        ...(dto.passportNumber !== undefined
          ? { passport_number: dto.passportNumber?.trim() || null }
          : {}),
        ...(dto.passportExpiry !== undefined
          ? { passport_expiry: dto.passportExpiry?.trim() || null }
          : {}),
        ...(dto.preferredContactMethod !== undefined
          ? { preferred_contact_method: dto.preferredContactMethod?.trim() || null }
          : {}),
        ...(dto.referralSource !== undefined
          ? { referral_source: dto.referralSource?.trim() || null }
          : {}),
        ...(dto.marketingOptIn !== undefined
          ? { marketing_opt_in: Boolean(dto.marketingOptIn) }
          : {}),
        ...(dto.notes !== undefined
          ? { crm_notes: dto.notes?.trim() || null }
          : {}),
        ...(dto.attachments !== undefined ? { crm_attachments: dto.attachments } : {}),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CUSTOMER_UPDATED_MANUAL',
      details: { customerId: id, email: updated.email },
    });

    return { status: 'success', data: updated };
  }

  async voidCustomer(id: string, reason: string, adminUser: any) {
    if (!reason?.trim()) throw new BadRequestException('Void reason is required.');
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Customer not found.');

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        crm_status: 'VOID',
        crm_void_reason: reason.trim(),
        crm_voided_at: new Date(),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CUSTOMER_VOIDED',
      details: { customerId: id, email: existing.email, reason: reason.trim() },
    });

    return { status: 'success', data: updated };
  }

  async createManualLead(dto: any, adminUser: any) {
    if (!dto.contactName?.trim()) {
      throw new BadRequestException('Lead name is required.');
    }
    const adminName = adminUser?.name || adminUser?.email || 'Staff';
    const allowedSources = [
      'FLIGHT_SEARCH',
      'HOTEL_SEARCH',
      'TOUR_INQUIRY',
      'ESIM_ORDER',
      'VISA_REQUEST',
      'DIASPORA_PACKAGE',
      'CORPORATE_INQUIRY',
      'TRANSFER_REQUEST',
      'CAR_HIRE',
      'DIRECT_SIGNUP',
      'REFERRAL',
      'WALK_IN',
      'WHATSAPP',
      'SOCIAL_MEDIA',
      'PHONE_CALL',
      'MANUAL_ADMIN',
    ];
    const sourceEnum = allowedSources.includes(dto.source)
      ? dto.source
      : 'MANUAL_ADMIN';

    const created = await this.prisma.leadPipeline.create({
      data: {
        user_id: dto.userId || null,
        stage: dto.stage || 'NEW',
        source: sourceEnum as any,
        source_channel: dto.sourceChannel?.trim() || null,
        contact_name: dto.contactName.trim(),
        contact_email: dto.contactEmail?.trim().toLowerCase() || null,
        contact_phone: dto.contactPhone?.trim() || null,
        interest: dto.interest?.trim() || 'other',
        estimated_value:
          dto.estimatedValue !== undefined && dto.estimatedValue !== ''
            ? Number(dto.estimatedValue)
            : null,
        currency: dto.currency || 'GHS',
        next_followup: dto.nextFollowup ? new Date(dto.nextFollowup) : null,
        assigned_agent: dto.assignedAgent?.trim() || null,
        notes: dto.notes?.trim() || null,
        attachments: Array.isArray(dto.attachments) ? dto.attachments : [],
        source_type: 'MANUAL',
        created_by_name: adminName,
        status: 'ACTIVE',
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'LEAD_CREATED_MANUAL',
      details: {
        leadId: created.id,
        contactName: created.contact_name,
        interest: created.interest,
      },
    });

    return { status: 'success', data: created };
  }

  async updateManualLead(id: string, dto: any, adminUser: any) {
    const existing = await this.prisma.leadPipeline.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Lead not found.');
    if (existing.status === 'VOID') {
      throw new BadRequestException('Cannot edit a voided lead.');
    }

    const updated = await this.prisma.leadPipeline.update({
      where: { id },
      data: {
        ...(dto.contactName !== undefined
          ? { contact_name: dto.contactName?.trim() || null }
          : {}),
        ...(dto.contactEmail !== undefined
          ? { contact_email: dto.contactEmail?.trim().toLowerCase() || null }
          : {}),
        ...(dto.contactPhone !== undefined
          ? { contact_phone: dto.contactPhone?.trim() || null }
          : {}),
        ...(dto.interest !== undefined
          ? { interest: dto.interest?.trim() || null }
          : {}),
        ...(dto.sourceChannel !== undefined
          ? { source_channel: dto.sourceChannel?.trim() || null }
          : {}),
        ...(dto.estimatedValue !== undefined
          ? {
              estimated_value:
                dto.estimatedValue === '' || dto.estimatedValue === null
                  ? null
                  : Number(dto.estimatedValue),
            }
          : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.nextFollowup !== undefined
          ? { next_followup: dto.nextFollowup ? new Date(dto.nextFollowup) : null }
          : {}),
        ...(dto.assignedAgent !== undefined
          ? { assigned_agent: dto.assignedAgent?.trim() || null }
          : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        ...(dto.attachments !== undefined ? { attachments: dto.attachments } : {}),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'LEAD_UPDATED_MANUAL',
      details: { leadId: id },
    });

    return { status: 'success', data: updated };
  }

  async voidLead(id: string, reason: string, adminUser: any) {
    if (!reason?.trim()) throw new BadRequestException('Void reason is required.');
    const existing = await this.prisma.leadPipeline.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Lead not found.');

    const updated = await this.prisma.leadPipeline.update({
      where: { id },
      data: {
        status: 'VOID',
        void_reason: reason.trim(),
        voided_at: new Date(),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'LEAD_VOIDED',
      details: { leadId: id, reason: reason.trim() },
    });

    return { status: 'success', data: updated };
  }

  async convertLeadToCustomer(
    id: string,
    dto: { email?: string; name?: string; phone?: string },
    adminUser: any,
  ) {
    const lead = await this.prisma.leadPipeline.findUnique({
      where: { id },
      include: { user: true, inquiry: true },
    });
    if (!lead) throw new NotFoundException('Lead not found.');

    if (lead.user_id && lead.user) {
      return { status: 'success', data: { lead, customer: lead.user, alreadyLinked: true } };
    }

    const email = (
      dto.email ||
      lead.contact_email ||
      lead.inquiry?.email ||
      ''
    )
      .trim()
      .toLowerCase();
    if (!email) {
      throw new BadRequestException(
        'Customer email is required to convert this lead to a CRM customer.',
      );
    }

    const name = (
      dto.name ||
      lead.contact_name ||
      lead.inquiry?.name ||
      email.split('@')[0]
    ).trim();
    const phone = (
      dto.phone ||
      lead.contact_phone ||
      lead.inquiry?.phone ||
      ''
    ).trim() || null;

    let customer = await this.prisma.user.findUnique({ where: { email } });
    if (!customer) {
      customer = await this.prisma.user.create({
        data: {
          name,
          email,
          phone,
          role: 'USER',
          password_hash: null,
          has_portal_login: false,
          marketing_opt_in: false,
          crm_source: 'MANUAL',
          crm_created_by: adminUser?.name || adminUser?.email || 'Staff',
          crm_status: 'ACTIVE',
          crm_notes: lead.notes || null,
        },
      });
    }

    const updatedLead = await this.prisma.leadPipeline.update({
      where: { id },
      data: { user_id: customer.id },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'LEAD_CONVERTED_TO_CUSTOMER',
      details: { leadId: id, customerId: customer.id, email: customer.email },
    });

    return { status: 'success', data: { lead: updatedLead, customer } };
  }

  async deleteCustomer(id: string, adminUser: any) {
    const existing = await this.prisma.user.findUnique({
      where: { id },
      include: {
        trips: { include: { bookings: { include: { payments: true } } } },
        tourBookings: true,
        ota_bookings: true,
      },
    });
    if (!existing) throw new NotFoundException('Customer not found.');
    if (existing.role === 'ADMIN') {
      throw new BadRequestException('Admin accounts cannot be deleted here.');
    }

    const bookingCount =
      existing.trips.reduce((s, t) => s + t.bookings.length, 0) +
      existing.tourBookings.length +
      existing.ota_bookings.length;
    const paymentCount = existing.trips.reduce(
      (s, t) => s + t.bookings.reduce((ps, b) => ps + b.payments.length, 0),
      0,
    );
    const [invoiceCount, receiptCount] = await Promise.all([
      this.prisma.manualInvoice.count({ where: { customer_id: id } }),
      this.prisma.standaloneReceipt.count({ where: { customer_id: id } }),
    ]);

    if (bookingCount > 0 || paymentCount > 0 || invoiceCount > 0 || receiptCount > 0) {
      throw new BadRequestException(
        `Cannot delete customer because they have linked records (${bookingCount} booking(s), ${invoiceCount} invoice(s), ${receiptCount} receipt(s), ${paymentCount} payment(s)). Delete or void those records first, or deactivate/void the customer instead.`,
      );
    }

    const attIds = Array.isArray(existing.crm_attachments)
      ? (existing.crm_attachments as any[]).map((a) => a?.id).filter(Boolean)
      : [];

    await this.prisma.passwordResetToken.deleteMany({ where: { user_id: id } });
    await this.prisma.customerInteraction.deleteMany({ where: { user_id: id } });
    await this.prisma.leadPipeline.deleteMany({ where: { user_id: id } });
    await this.prisma.trip.deleteMany({ where: { user_id: id } });
    await this.prisma.user.delete({ where: { id } });
    if (attIds.length > 0) {
      await this.attachmentsService.deleteAttachments(attIds);
    }

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CUSTOMER_DELETED',
      targetEmail: existing.email,
      details: {
        customerId: id,
        name: existing.name,
        email: existing.email,
        phone: existing.phone,
      },
    });

    return { status: 'success', message: 'Customer deleted permanently.' };
  }

  async deleteLead(id: string, adminUser: any) {
    const existing = await this.prisma.leadPipeline.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Lead not found.');

    const attIds = Array.isArray(existing.attachments)
      ? (existing.attachments as any[]).map((a) => a?.id).filter(Boolean)
      : [];

    await this.prisma.leadPipeline.delete({ where: { id } });
    if (attIds.length > 0) {
      await this.attachmentsService.deleteAttachments(attIds);
    }

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'LEAD_DELETED',
      targetEmail: existing.contact_email || undefined,
      details: {
        leadId: id,
        contactName: existing.contact_name,
        interest: existing.interest,
        stage: existing.stage,
      },
    });

    return { status: 'success', message: 'Lead deleted permanently.' };
  }
}
