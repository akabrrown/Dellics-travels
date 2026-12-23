import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Query,
  UseGuards,
  Req,
  Headers,
  Delete,
  Param,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { BookingService } from './booking.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('booking')
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('bookings.view')
  @Get('admin/overview')
  async getAdminOverview() {
    return this.bookingService.getAdminOverview();
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('bookings.view')
  @Get('admin/all')
  async getAdminBookings(
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
  ) {
    return this.bookingService.getAdminBookings({
      status,
      type,
      search,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('refunds.view')
  @Get('admin/refunds')
  async getAdminRefunds() {
    return this.bookingService.getAdminRefunds();
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('analytics.view')
  @Get('admin/analytics')
  async getAdminAnalytics(@Query('range') range?: string) {
    return this.bookingService.getAdminAnalytics(range);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('bookings.manage')
  @Delete('admin/offline/:id')
  async deleteOfflineBooking(@Param('id') id: string, @Req() req: any) {
    return this.bookingService.voidOfflineBooking(
      id,
      'Voided via admin action',
      req.user,
    );
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('bookings.manage')
  @Patch('admin/offline/:id')
  async updateOfflineBooking(
    @Param('id') id: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.bookingService.updateOfflineBooking(id, body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('bookings.manage')
  @Post('admin/offline/:id/void')
  async voidOfflineBooking(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    return this.bookingService.voidOfflineBooking(id, body.reason, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('bookings.manage')
  @Post('admin/create-offline')
  async createOfflineBooking(@Body() body: any, @Req() req: any) {
    return this.bookingService.createOfflineBooking(body, req.user);
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('bookings.delete')
  @Delete('admin/:id')
  async deleteBookingPermanently(@Param('id') id: string, @Req() req: any) {
    return this.bookingService.deleteBookingPermanently(id, req.user);
  }

  @UseGuards(JwtAuthGuard)
  @Post('payment-intent')
  async createPaymentIntent(@Body() body: any) {
    return this.bookingService.createPaymentIntent(
      body.amount,
      body.currency,
      body.metadata,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('create')
  async createBooking(
    @Req() req: any,
    @Body() body: any,
    @Headers('idempotency-key') idempotencyKey: string,
  ) {
    if (!idempotencyKey) {
      throw new Error('idempotency-key header is required');
    }
    return this.bookingService.createBooking(body, req.user.id, idempotencyKey);
  }

  @Post('webhook/paystack')
  @Post('webhook/stripe')
  async paystackWebhook(
    @Headers('x-paystack-signature') paystackSig: string,
    @Headers('stripe-signature') stripeSig: string,
    @Req() req: RawBodyRequest<Request>,
  ) {
    const signature = paystackSig || stripeSig || '';
    return this.bookingService.handlePaystackWebhook(
      signature,
      req.rawBody as unknown as Buffer,
    );
  }
}


