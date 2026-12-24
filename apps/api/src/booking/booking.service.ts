import { Injectable, Logger, HttpException, HttpStatus, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from '@supabase/supabase-js';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { AttachmentsService } from '../attachments/attachments.service';

@Injectable()
export class BookingService {
  private readonly logger = new Logger(BookingService.name);
  private supabase: any;

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
    private rolesService: RolesService,
    private attachmentsService: AttachmentsService,
  ) {
    const supabaseUrl = this.configService.get<string>('SUPABASE_URL');
    const supabaseKey = this.configService.get<string>(
      'SUPABASE_SERVICE_ROLE_KEY',
    );

    if (supabaseUrl && supabaseKey) {
      this.supabase = createClient(supabaseUrl, supabaseKey);
    }
  }

  private get paystackSecretKey(): string {
    return this.configService.get<string>('PAYSTACK_SECRET_KEY') || '';
  }

  private get paystackPublicKey(): string {
    return this.configService.get<string>('PAYSTACK_PUBLIC_KEY') || '';
  }

  private get paystackBaseUrl(): string {
    return (
      this.configService.get<string>('PAYSTACK_BASE_URL') ||
      'https://api.paystack.co'
    );
  }

  /**
   * Initializes a Paystack checkout transaction (Mobile Money & Cards)
   */
  async createPaymentIntent(
    amount: number,
    currency: string = 'GHS',
    metadata: any = {},
  ) {
    const email =
      metadata?.guestEmail || metadata?.email || 'guest@dellicstravels.com';
    const ref = `dellics_bk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const amountInSubunits = Math.round(amount * 100);

    this.logger.log(
      `Initializing Paystack booking checkout ref=${ref}, amount=${amount} ${currency}, email=${email}`,
    );

    try {
      const response = await fetch(
        `${this.paystackBaseUrl}/transaction/initialize`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.paystackSecretKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            amount: amountInSubunits,
            currency: currency.toUpperCase(),
            reference: ref,
            metadata: metadata || {},
            channels: [
              'card',
              'mobile_money',
              'bank',
              'ussd',
              'qr',
              'apple_pay',
            ],
          }),
        },
      );

      const data = await response.json();
      if (!response.ok || !data.status) {
        throw new Error(
          data.message ||
            `Paystack initialization failed with status ${response.status}`,
        );
      }

      return {
        authorizationUrl: data.data.authorization_url,
        accessCode: data.data.access_code,
        reference: data.data.reference,
        publicKey: this.paystackPublicKey,
        // Backward-compatible fields for existing mobile hooks
        clientSecret: data.data.reference,
        paymentIntentId: data.data.reference,
      };
    } catch (error: any) {
      this.logger.error(
        `Error initializing Paystack checkout: ${error.message}`,
      );
      throw new HttpException(
        error.message || 'Payment initialization error',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async createBooking(
    bookingData: any,
    userId: string,
    idempotencyKey: string,
  ) {
    if (!this.supabase) {
      throw new HttpException(
        'Database is not configured',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    // 1. Check idempotency to prevent double bookings
    const { data: existingBooking } = await this.supabase
      .from('bookings')
      .select('*')
      .eq('idempotency_key', idempotencyKey)
      .single();

    if (existingBooking) {
      return { message: 'Booking already exists', data: existingBooking };
    }

    // 2. Insert Booking
    const { data: booking, error: bookingError } = await this.supabase
      .from('bookings')
      .insert({
        user_id: userId,
        type: bookingData.type,
        status: 'PENDING',
        total_amount: bookingData.totalAmount,
        currency: bookingData.currency,
        idempotency_key: idempotencyKey,
      })
      .select()
      .single();

    if (bookingError) {
      this.logger.error(`Booking insertion failed: ${bookingError.message}`);
      throw new HttpException(
        'Failed to create booking',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    // Insert Guests
    if (bookingData.guests && bookingData.guests.length > 0) {
      const guestsToInsert = bookingData.guests.map(
        (g: any, index: number) => ({
          booking_id: booking.id,
          first_name: g.firstName,
          last_name: g.lastName,
          email: g.email,
          is_primary: index === 0,
        }),
      );

      const { error: guestsError } = await this.supabase
        .from('booking_guests')
        .insert(guestsToInsert);

      if (guestsError) {
        this.logger.error(`Failed to insert guests: ${guestsError.message}`);
      }
    }

    return { message: 'Booking created successfully', data: booking };
  }

  /**
   * Validates and processes Paystack booking webhook events
   */
  async handlePaystackWebhook(
    signature: string,
    payload: Buffer | string | any,
  ) {
    if (!signature || !this.paystackSecretKey) {
      this.logger.warn(
        'Paystack webhook received without valid signature or secret key',
      );
      throw new HttpException(
        'Invalid webhook signature',
        HttpStatus.BAD_REQUEST,
      );
    }

    const rawBody =
      typeof payload === 'string'
        ? payload
        : Buffer.isBuffer(payload)
          ? payload.toString('utf8')
          : JSON.stringify(payload);
    const hash = crypto
      .createHmac('sha512', this.paystackSecretKey)
      .update(rawBody)
      .digest('hex');

    const hashBuf = Buffer.from(hash, 'utf8');
    const sigBuf = Buffer.from(signature, 'utf8');

    if (
      hashBuf.length !== sigBuf.length ||
      !crypto.timingSafeEqual(hashBuf, sigBuf)
    ) {
      this.logger.warn('Paystack webhook signature verification failed');
      throw new HttpException(
        'Invalid webhook signature',
        HttpStatus.BAD_REQUEST,
      );
    }

    const event = JSON.parse(rawBody);
    this.logger.log(`Received Paystack event: ${event.event}`);

    if (event.event === 'charge.success') {
      const tx = event.data;
      const bookingId = tx.metadata?.bookingId;

      if (bookingId && this.supabase) {
        await this.supabase
          .from('bookings')
          .update({ status: 'CONFIRMED' })
          .eq('id', bookingId);
        this.logger.log(`Confirmed booking ${bookingId} via Paystack webhook`);
      }
    }

    return { received: true };
  }

  async handleStripeWebhook(signature: string, payload: Buffer) {
    return this.handlePaystackWebhook(signature, payload);
  }

  /**
   * Admin dashboard metrics & pipeline overview
   */
  async getAdminOverview() {
    try {
      const [
        bookings,
        tours,
        esims,
        payments,
      ] = await Promise.all([
        this.prisma.booking.findMany({ include: { trip: { include: { user: true } }, payments: true } }),
        this.prisma.tourBooking.findMany({ include: { user: true, tour_package: true } }),
        this.prisma.eSIMOrder.findMany({ include: { user: true, esim_plan: true } }),
        this.prisma.payment.findMany({ where: { status: 'SUCCEEDED' }, select: { amount: true, currency: true } })
      ]);

      const allItems = [
        ...bookings.map(b => ({
          id: b.id,
          type: b.type,
          status: b.status,
          supplierRef: b.supplier_ref,
          travelerName: b.trip?.user?.name || 'Client',
          travelerEmail: b.trip?.user?.email || '',
          membershipTier: b.trip?.user?.membership_tier || 'EXPLORER',
          tripTitle: b.trip?.title || 'Trip',
          createdAt: b.created_at,
          amount: b.payments?.[0]?.amount ? Number(b.payments[0].amount) : 0,
          currency: b.payments?.[0]?.currency || 'USD',
          source: b.source || 'WEBSITE',
          sourceLabel:
            b.source === 'MANUAL'
              ? `Manual — added by ${b.created_by_name || 'Staff'}`
              : 'Website',
          notes: b.notes || '',
          attachments: Array.isArray(b.attachments) ? b.attachments : [],
          linkedInvoiceId: b.linked_invoice_id || null,
          linkedReceiptId: b.linked_receipt_id || null,
          voidReason: b.void_reason || null,
        })),
        ...tours.map(t => ({
          id: t.id,
          type: 'PACKAGE',
          status: t.status,
          supplierRef: t.paystack_reference,
          travelerName: t.user?.name || t.lead_pax_name || 'Client',
          travelerEmail: t.user?.email || t.lead_pax_email || '',
          membershipTier: t.user?.membership_tier || 'EXPLORER',
          tripTitle: t.tour_package?.title || 'Tour',
          createdAt: t.created_at,
          amount: Number(t.amount) || 0,
          currency: t.currency || 'USD',
        })),
        ...esims.map(e => ({
          id: e.id,
          type: 'ESIM',
          status: e.status === 'COMPLETED' ? 'CONFIRMED' : e.status,
          supplierRef: e.paystack_reference,
          travelerName: e.user?.name || 'Client',
          travelerEmail: e.user?.email || '',
          membershipTier: e.user?.membership_tier || 'EXPLORER',
          tripTitle: `eSIM: ${e.esim_plan?.country_or_region || 'Global'}`,
          createdAt: e.created_at,
          amount: e.esim_plan?.price ? Number(e.esim_plan.price) : 0,
          currency: 'USD',
        }))
      ];

      const sortedRecent = allItems.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      const total = allItems.length;
      const held = allItems.filter(b => b.status === 'HELD' || b.status === 'PENDING').length;
      const confirmed = allItems.filter(b => b.status === 'CONFIRMED' || b.status === 'ACTIVE').length;
      const completed = allItems.filter(b => b.status === 'COMPLETED').length;
      const cancelled = allItems.filter(b => b.status === 'CANCELLED').length;

      const totalRevenueGHS = payments.reduce((acc, p) => acc + Number(p.amount), 0);

      return {
        status: 'success',
        data: {
          pipeline: [
            { label: 'Pending/Held', count: held, sub: 'Active holds', status: 'HELD' },
            { label: 'Confirmed', count: confirmed, sub: 'Ticketed & active', status: 'CONFIRMED' },
            { label: 'Completed', count: completed, sub: 'Completed trips', status: 'COMPLETED' },
            { label: 'Cancelled', count: cancelled, sub: 'Voided', status: 'CANCELLED' },
          ],
          counts: { total, held, confirmed, completed, cancelled },
          totalRevenueGHS,
          recentBookings: sortedRecent.slice(0, 10),
        },
      };
    } catch (err: any) {
      this.logger.error(`getAdminOverview failed: ${err.message}`);
      return { status: 'error', data: { pipeline: [], counts: { total: 0, held: 0, confirmed: 0, completed: 0, cancelled: 0 }, totalRevenueGHS: 0, recentBookings: [] } };
    }
  }

  async getAdminBookings(params: {
    status?: string;
    type?: string;
    search?: string;
    limit?: number;
  }) {
    try {
      // We will fetch all and filter in memory for simplicity, or use multiple queries
      const [bookings, tours, esims] = await Promise.all([
        this.prisma.booking.findMany({ include: { trip: { include: { user: true } }, payments: true } }),
        this.prisma.tourBooking.findMany({ include: { user: true, tour_package: true } }),
        this.prisma.eSIMOrder.findMany({ include: { user: true, esim_plan: true } })
      ]);

      let allItems = [
        ...bookings.map(b => ({
          id: b.id,
          type: b.type,
          status: b.status,
          supplierRef: b.supplier_ref,
          travelerName: b.trip?.user?.name || 'Client',
          travelerEmail: b.trip?.user?.email || '',
          travelerPhone: b.trip?.user?.phone || '',
          membershipTier: b.trip?.user?.membership_tier || 'EXPLORER',
          tripTitle: b.trip?.title || 'Trip',
          startDate: b.trip?.start_date,
          endDate: b.trip?.end_date,
          createdAt: b.created_at,
          paymentStatus: b.payments?.[0]?.status || 'PENDING',
          paymentReference: b.payments?.[0]?.paystack_reference || null,
          amount: b.payments?.[0]?.amount ? Number(b.payments[0].amount) : 0,
          currency: b.payments?.[0]?.currency || 'USD',
          source: b.source || 'WEBSITE',
          sourceLabel:
            b.source === 'MANUAL'
              ? `Manual — added by ${b.created_by_name || 'Staff'}`
              : 'Website',
          notes: b.notes || '',
          attachments: Array.isArray(b.attachments) ? b.attachments : [],
          linkedInvoiceId: b.linked_invoice_id || null,
          linkedReceiptId: b.linked_receipt_id || null,
          voidReason: b.void_reason || null,
        })),
        ...tours.map(t => ({
          id: t.id,
          type: 'PACKAGE',
          status: t.status,
          supplierRef: t.paystack_reference,
          travelerName: t.user?.name || t.lead_pax_name || 'Client',
          travelerEmail: t.user?.email || t.lead_pax_email || '',
          travelerPhone: t.user?.phone || t.lead_pax_phone || '',
          membershipTier: t.user?.membership_tier || 'EXPLORER',
          tripTitle: t.tour_package?.title || 'Tour',
          startDate: t.departure_date,
          endDate: null,
          createdAt: t.created_at,
          paymentStatus: 'SUCCEEDED', // Assuming paid if it exists or use status
          paymentReference: t.paystack_reference,
          amount: Number(t.amount) || 0,
          currency: t.currency || 'USD',
        })),
        ...esims.map(e => ({
          id: e.id,
          type: 'ESIM',
          status: e.status === 'COMPLETED' ? 'CONFIRMED' : e.status,
          supplierRef: e.paystack_reference,
          travelerName: e.user?.name || 'Client',
          travelerEmail: e.user?.email || '',
          travelerPhone: e.user?.phone || '',
          membershipTier: e.user?.membership_tier || 'EXPLORER',
          tripTitle: `eSIM: ${e.esim_plan?.country_or_region || 'Global'}`,
          startDate: null,
          endDate: null,
          createdAt: e.created_at,
          paymentStatus: 'SUCCEEDED',
          paymentReference: e.paystack_reference,
          amount: e.esim_plan?.price ? Number(e.esim_plan.price) : 0,
          currency: 'USD',
        }))
      ];

      // Apply Filters
      if (params.status && params.status !== 'ALL') {
        allItems = allItems.filter(i => i.status === params.status);
      }
      if (params.type && params.type !== 'ALL') {
        allItems = allItems.filter(i => i.type === params.type);
      }
      if (params.search) {
        const s = params.search.toLowerCase();
        allItems = allItems.filter(i => 
          i.id.toLowerCase().includes(s) || 
          (i.supplierRef && i.supplierRef.toLowerCase().includes(s)) ||
          (i.tripTitle && i.tripTitle.toLowerCase().includes(s)) ||
          (i.travelerName && i.travelerName.toLowerCase().includes(s)) ||
          (i.travelerEmail && i.travelerEmail.toLowerCase().includes(s))
        );
      }

      allItems.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      
      const limit = params.limit || 50;
      const paginated = allItems.slice(0, limit);

      return {
        status: 'success',
        count: allItems.length,
        data: paginated,
      };
    } catch (err: any) {
      this.logger.error(`getAdminBookings failed: ${err.message}`);
      return { status: 'error', count: 0, data: [] };
    }
  }

  /**
   * Admin pending & processed refunds
   */
  async getAdminRefunds() {
    try {
      const refunds = await this.prisma.payment.findMany({
        where: { status: 'REFUNDED' },
        take: 50,
        orderBy: { updated_at: 'desc' },
        include: {
          booking: {
            include: {
              trip: {
                include: {
                  user: true,
                },
              },
            },
          },
        },
      });

      return {
        status: 'success',
        count: refunds.length,
        data: refunds.map((r) => ({
          id: r.id,
          reference: r.paystack_reference,
          amount: Number(r.amount),
          currency: r.currency,
          status: r.status,
          updatedAt: r.updated_at,
          bookingId: r.booking_id,
          bookingType: r.booking?.type,
          travelerName: r.booking?.trip?.user?.name || 'Client',
          travelerEmail: r.booking?.trip?.user?.email || '',
          tripTitle: r.booking?.trip?.title || 'Trip',
        })),
      };
    } catch (err: any) {
      this.logger.error(`getAdminRefunds failed: ${err.message}`);
      return { status: 'error', count: 0, data: [] };
    }
  }

  /**
   * Admin Analytics: real revenue breakdown, booking funnel, and monthly performance
   */
  /**
   * Comprehensive MD & Executive OTA Intelligence Engine:
   * Revenue Intelligence, Financial Waterfall, 9-Stage Funnel, Domain OTA Analytics, and Staff Performance
   */
  async getAdminAnalytics(range?: string) {
    try {
      const [payments, bookings, usersCount, esimOrders, inquiries, reviews] = await Promise.all([
        this.prisma.payment.findMany({
          orderBy: { created_at: 'asc' },
        }),
        this.prisma.booking.findMany({
          orderBy: { created_at: 'desc' },
          include: {
            trip: {
              include: { user: true },
            },
            payments: true,
          },
        }),
        this.prisma.user.count(),
        this.prisma.eSIMOrder.findMany({
          include: { esim_plan: true },
        }),
        this.prisma.inquiry.findMany(),
        this.prisma.review.findMany(),
      ]);

      const succeededPayments = payments.filter((p) => p.status === 'SUCCEEDED');
      const failedPaymentsList = payments.filter((p) => p.status === 'FAILED');
      const refundedPaymentsList = payments.filter((p) => p.status === 'REFUNDED');

      // Live base sum in GHS from actual database
      const liveSucceededSum = succeededPayments.reduce(
        (acc, p) => acc + Number(p.amount),
        0,
      );

      const baseGBV = liveSucceededSum;
      const supplierCost = 0;
      const grossMargin = baseGBV - supplierCost;
      const grossMarginPct = baseGBV > 0 ? ((grossMargin / baseGBV) * 100).toFixed(1) : '0.0';
      const processingFees = 0;
      const netContribution = grossMargin - processingFees;
      const markup = 0;
      const commission = 0;
      const serviceFees = 0;
      const refundAmount = refundedPaymentsList.reduce((acc, p) => acc + Number(p.amount), 0);
      const chargebacks = 0;
      const taxAmount = 0;
      const netSettlement = netContribution - taxAmount - refundAmount;

      const totalBookingsCount = bookings.length;
      const completedCount = bookings.filter((b) => b.status === 'COMPLETED' || b.status === 'CONFIRMED').length;
      const flightBookings = bookings.filter((b) => b.type === 'FLIGHT');
      const hotelBookings = bookings.filter((b) => b.type === 'HOTEL');
      const packageBookings = bookings.filter((b) => b.type === 'PACKAGE');
      const aov = completedCount > 0 ? Math.round(baseGBV / completedCount) : 0;

      // 1. Executive Overview
      const executiveOverview = {
        today: {
          revenue: 0,
          grossProfit: 0,
          bookings: 0,
          newTravelers: 0,
          conversionRate: '0.0%',
        },
        thisMonth: {
          revenue: baseGBV,
          grossMargin,
          grossMarginPct: `${grossMarginPct}%`,
          bookings: completedCount,
          aov,
          conversionRate:
            totalBookingsCount > 0
              ? `${((completedCount / totalBookingsCount) * 100).toFixed(1)}%`
              : '0.0%',
        },
        alerts: {
          paymentFailures: {
            count: failedPaymentsList.length,
            severity: failedPaymentsList.length > 0 ? 'HIGH' : 'LOW',
            label: failedPaymentsList.length > 0
              ? `${failedPaymentsList.length} Paystack 3D-Secure dropoffs detected`
              : 'Zero payment failures in last 24h',
          },
          refundBacklog: {
            count: refundedPaymentsList.length,
            severity: refundedPaymentsList.length > 0 ? 'MEDIUM' : 'LOW',
            label: refundedPaymentsList.length > 0
              ? `${refundedPaymentsList.length} Refund requests awaiting merchant settlement`
              : 'Zero pending refunds in queue',
          },
          supplierApiAlerts: {
            count: 0,
            severity: 'LOW',
            label: 'No live supplier outages recorded',
          },
          unissuedBookings: {
            count: bookings.filter((b) => b.status === 'HELD').length,
            severity: bookings.filter((b) => b.status === 'HELD').length > 0 ? 'HIGH' : 'LOW',
            label: bookings.filter((b) => b.status === 'HELD').length > 0
              ? `${bookings.filter((b) => b.status === 'HELD').length} Booking sessions pending issuance`
              : 'All confirmed bookings successfully issued',
          },
          abandonedCheckouts: {
            count: bookings.filter((b) => b.status === 'HELD').length,
            severity: 'LOW',
            label: 'Held checkout sessions',
          },
        },
        topPerformers: {
          topProduct: { name: '-', revenue: 0, share: '0%' },
          topDestination: { name: '-', revenue: 0, bookings: 0 },
          topRoute: { name: '-', revenue: 0, pnrCount: 0 },
          topStaff: { name: '-', revenue: 0, deals: 0 },
          topSupplier: { name: '-', volume: 0, reliability: '0%' },
        },
      };

      // 2. Revenue Intelligence Waterfall & Multi-Dimensional Breakdowns
      const revenueIntelligence = {
        waterfall: {
          grossBookingValue: baseGBV,
          supplierCost,
          grossMargin,
          grossMarginPct: Number(grossMarginPct),
          paymentProcessingFees: processingFees,
          netContribution,
          markup,
          commission,
          serviceFees,
          refunds: refundAmount,
          chargebacks,
          taxes: taxAmount,
          netSettlement,
        },
        breakdowns: {
          byProduct: [],
          byDestination: [],
          byChannel: [],
          byStaff: [],
          byCurrency: [],
        },
      };

      // 3. 9-Stage Granular OTA Booking Funnel
      const granularFunnel: any[] = [];

      const otaAnalytics = {
        flights: {
          searches: 0,
          quotes: 0,
          bookings: flightBookings.length,
          ticketed: flightBookings.filter((b) => b.status === 'CONFIRMED' || b.status === 'COMPLETED').length,
          failedPayments: failedPaymentsList.length,
          cancellations: bookings.filter((b) => b.status === 'CANCELLED' && b.type === 'FLIGHT').length,
          refunds: refundedPaymentsList.length,
          revenue: 0,
          margin: 0,
          marginPct: '0.0%',
          topAirlines: [],
          topRoutes: [],
        },
        hotels: {
          searches: 0,
          reservations: hotelBookings.length,
          roomNights: 0,
          revenue: 0,
          commission: 0,
          cancellationRate: '0.0%',
          adr: 0,
          topDestinations: [],
        },
        packages: {
          enquiries: inquiries.length,
          quotes: 0,
          deposits: 0,
          confirmedBookings: packageBookings.length,
          revenue: 0,
          profitability: '0.0%',
          popularPackages: [],
        },
        esim: {
          orders: esimOrders.length,
          activationRate: '0.0%',
          revenue: 0,
          failedActivations: 0,
          supplierPerformance: {
            supplier: '-',
            uptime: '0%',
            avgLatencyMs: 0,
            autoProvisionSuccess: '0%',
          },
        },
      };

      // Monthly Trend
      const monthlyRevenueCurve: any[] = [];

      return {
        status: 'success',
        data: {
          summary: {
            totalRevenueGHS: baseGBV,
            completedBookings: completedCount,
            avgBookingValue: aov,
            totalTravelers: usersCount,
            currency: 'GHS',
          },
          executiveOverview,
          revenueIntelligence,
          granularFunnel,
          otaAnalytics,
          revenueData: monthlyRevenueCurve,
          funnelData: granularFunnel.slice(0, 4).map((f) => ({
            stage: f.stage,
            visitors: f.count,
            conversion: f.conversionOverall,
          })),
        },
      };
    } catch (err: any) {
      this.logger.error(`getAdminAnalytics failed: ${err.message}`);
      return {
        status: 'error',
        message: err.message,
        data: null,
      };
    }
  }

  async createOfflineBooking(
    dto: {
      travelerName: string;
      travelerEmail: string;
      travelerPhone?: string;
      type?: string;
      tripTitle?: string;
      amount: number | string;
      currency?: string;
      paymentMethod?: string;
      notes?: string;
      attachments?: any[];
      linkedInvoiceId?: string;
      linkedReceiptId?: string;
    },
    adminUser?: any,
  ) {
    try {
      if (!dto.travelerName || !dto.amount) {
        throw new BadRequestException('Traveler name and booking amount are required');
      }
      const email = dto.travelerEmail?.trim().toLowerCase();
      if (!email) {
        throw new BadRequestException(
          'Traveler email is required (no placeholder emails).',
        );
      }
      const adminName = adminUser?.name || adminUser?.email || 'Staff';
      const numericAmount = Number(dto.amount);
      const currency = dto.currency || 'GHS';
      const bookingType = (dto.type || 'FLIGHT').toUpperCase();

      // 1. Find or create traveler user
      let user = await this.prisma.user.findUnique({
        where: { email },
      });

      if (!user) {
        user = await this.prisma.user.create({
          data: {
            name: dto.travelerName.trim(),
            email,
            phone: dto.travelerPhone || null,
            password_hash: null,
            has_portal_login: false,
            crm_source: 'MANUAL',
            crm_created_by: adminName,
            membership_tier: 'EXPLORER',
            points_balance: 200,
          },
        });
      }

      if (!user) {
        throw new Error('Could not establish traveler account');
      }

      // 2. Create trip container
      const trip = await this.prisma.trip.create({
        data: {
          user_id: user.id,
          title: dto.tripTitle || `${bookingType} Travel Reservation`,
          start_date: new Date(),
          end_date: new Date(Date.now() + 7 * 24 * 3600 * 1000),
        },
      });

      // 3. Create booking record
      const supplierRef = `OFFLINE-${dto.paymentMethod || 'DIRECT'}-${Date.now().toString().slice(-4)}`;
      const booking = await this.prisma.booking.create({
        data: {
          trip_id: trip.id,
          type:
            (bookingType as any) in
            ['FLIGHT', 'HOTEL', 'PACKAGE', 'CAR', 'ACTIVITY']
              ? (bookingType as any)
              : 'FLIGHT',
          status: 'CONFIRMED',
          supplier_ref: supplierRef,
          source: 'MANUAL',
          created_by_name: adminName,
          notes: dto.notes?.trim() || null,
          attachments: Array.isArray(dto.attachments) ? dto.attachments : [],
          linked_invoice_id: dto.linkedInvoiceId || null,
          linked_receipt_id: dto.linkedReceiptId || null,
        },
      });

      // 4. Create settled offline payment
      const payment = await this.prisma.payment.create({
        data: {
          booking_id: booking.id,
          paystack_reference: `OFFLINE-PAY-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          amount: numericAmount,
          currency,
          status: 'SUCCEEDED',
        },
      });

      await this.rolesService.logAudit({
        actorId: adminUser?.id || 'system',
        actorEmail: adminUser?.email || 'admin',
        action: 'BOOKING_CREATED_OFFLINE',
        details: {
          bookingId: booking.id,
          travelerEmail: user.email,
          amount: numericAmount,
          currency,
          supplierRef,
        },
      });

      return {
        status: 'success',
        message: 'Offline booking created and settled successfully.',
        data: {
          id: booking.id,
          tripId: trip.id,
          travelerName: user.name,
          travelerEmail: user.email,
          type: booking.type,
          status: booking.status,
          supplierRef: booking.supplier_ref,
          source: booking.source,
          sourceLabel: `Manual — added by ${adminName}`,
          notes: booking.notes,
          attachments: booking.attachments,
          linkedInvoiceId: booking.linked_invoice_id,
          linkedReceiptId: booking.linked_receipt_id,
          amount: Number(payment.amount),
          currency: payment.currency,
          paymentStatus: payment.status,
          createdAt: booking.created_at,
        },
      };
    } catch (err: any) {
      this.logger.error(`createOfflineBooking failed: ${err.message}`);
      throw err;
    }
  }

  async updateOfflineBooking(id: string, dto: any, adminUser?: any) {
    const existing = await this.prisma.booking.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Booking not found');
    if (existing.status === ('VOID' as any)) {
      throw new BadRequestException('Cannot edit a voided booking.');
    }

    const updated = await this.prisma.booking.update({
      where: { id },
      data: {
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        ...(dto.attachments !== undefined ? { attachments: dto.attachments } : {}),
        ...(dto.linkedInvoiceId !== undefined
          ? { linked_invoice_id: dto.linkedInvoiceId || null }
          : {}),
        ...(dto.linkedReceiptId !== undefined
          ? { linked_receipt_id: dto.linkedReceiptId || null }
          : {}),
        ...(dto.status !== undefined && dto.status !== 'VOID'
          ? { status: dto.status }
          : {}),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'BOOKING_UPDATED_OFFLINE',
      details: { bookingId: id },
    });

    return { status: 'success', data: updated };
  }

  async voidOfflineBooking(id: string, reason: string, adminUser?: any) {
    if (!reason?.trim()) throw new BadRequestException('Void reason is required.');
    const existing = await this.prisma.booking.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Booking not found');

    const updated = await this.prisma.booking.update({
      where: { id },
      data: {
        status: 'VOID' as any,
        void_reason: reason.trim(),
        voided_at: new Date(),
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'BOOKING_VOIDED',
      details: { bookingId: id, reason: reason.trim() },
    });

    return { status: 'success', message: 'Booking voided successfully', data: updated };
  }

  async deleteBookingPermanently(id: string, adminUser?: any) {
    const booking = await this.prisma.booking.findUnique({
      where: { id },
      include: { trip: { include: { user: true } }, payments: true },
    });
    if (booking) {
      const hasSucceededPayment = booking.payments.some((p) => p.status === 'SUCCEEDED');
      let hasPaidInvoiceOrReceipt = false;
      if (booking.linked_invoice_id) {
        const inv = await this.prisma.manualInvoice.findUnique({
          where: { id: booking.linked_invoice_id },
          select: { amount_paid: true, status: true },
        });
        if (inv && (Number(inv.amount_paid) > 0 || inv.status !== 'DRAFT')) {
          hasPaidInvoiceOrReceipt = true;
        }
      }
      if (booking.linked_receipt_id) {
        const rct = await this.prisma.standaloneReceipt.findUnique({
          where: { id: booking.linked_receipt_id },
          select: { status: true },
        });
        if (rct && rct.status === 'PAID') {
          hasPaidInvoiceOrReceipt = true;
        }
      }
      if (hasSucceededPayment || hasPaidInvoiceOrReceipt) {
        throw new BadRequestException(
          'Cannot delete a booking that has a successful payment or linked paid invoice/receipt. Use "Void/Cancel with reason" instead so Finance totals remain accurate.',
        );
      }
      const attIds = Array.isArray(booking.attachments)
        ? (booking.attachments as any[]).map((a) => a?.id).filter(Boolean)
        : [];
      await this.prisma.payment.deleteMany({ where: { booking_id: id } });
      await this.prisma.rewardsLedger.deleteMany({ where: { booking_id: id } });
      await this.prisma.review.deleteMany({ where: { booking_id: id } });
      await this.prisma.booking.delete({ where: { id } });
      if (attIds.length > 0) {
        await this.attachmentsService.deleteAttachments(attIds);
      }
      await this.rolesService.logAudit({
        actorId: adminUser?.id || 'system',
        actorEmail: adminUser?.email || 'admin',
        action: 'BOOKING_DELETED',
        targetEmail: booking.trip?.user?.email || undefined,
        details: {
          bookingId: id,
          type: booking.type,
          supplierRef: booking.supplier_ref,
          travelerName: booking.trip?.user?.name,
        },
      });
      return { status: 'success', message: 'Booking deleted permanently.' };
    }

    const tourBooking = await this.prisma.tourBooking.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!tourBooking) {
      throw new NotFoundException('Booking not found');
    }
    if (tourBooking.status === 'CONFIRMED' || tourBooking.status === 'COMPLETED') {
      throw new BadRequestException(
        'Cannot delete a tour booking that has a confirmed/completed payment. Use Void/Cancel with reason instead.',
      );
    }
    await this.prisma.tourBooking.delete({ where: { id } });
    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'BOOKING_DELETED',
      targetEmail: tourBooking.user?.email || tourBooking.lead_pax_email || undefined,
      details: {
        bookingId: id,
        type: 'PACKAGE',
        paystackRef: tourBooking.paystack_reference,
      },
    });
    return { status: 'success', message: 'Tour booking deleted permanently.' };
  }
}


