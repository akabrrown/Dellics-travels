import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  UnauthorizedException,
  HttpException,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { AuthTokenService } from './auth-token.service';
import { buildAdminOtpHtml } from './email';
import { AdminAuthGuard } from './guards/admin-auth.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { RequirePermissions } from './decorators/permissions.decorator';
import { AllowForcePasswordChange } from './decorators/allow-force-password-change.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import {
  hashPassword,
  verifyPassword,
  hashToken,
} from '../common/utils/password.util';
import {
  AdminLoginInitDto,
  AdminLoginDto,
  ChangePasswordDto,
  ForceChangePasswordDto,
  SetupAccountDto,
  AdminForgotPasswordInitDto,
  AdminForgotPasswordResetDto,
} from './dto/admin-login.dto';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

@Controller('auth')
export class AuthController {
  private readonly loginAttempts = new Map<
    string,
    { count: number; lockedUntil: number | null }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: AuthTokenService,
    private readonly rolesService: RolesService,
  ) {}

  private assertNotLocked(email: string) {
    const entry = this.loginAttempts.get(email);
    if (!entry) return;
    if (entry.lockedUntil && entry.lockedUntil > Date.now()) {
      const minsLeft = Math.ceil((entry.lockedUntil - Date.now()) / 60000);
      throw new HttpException(
        `Too many failed login or PIN attempts. Try again in ${minsLeft} minute(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (entry.lockedUntil && entry.lockedUntil <= Date.now()) {
      this.loginAttempts.delete(email);
    }
  }

  private recordFailedAttempt(email: string) {
    const existing = this.loginAttempts.get(email) || {
      count: 0,
      lockedUntil: null,
    };
    const nextCount = existing.count + 1;
    const lockedUntil =
      nextCount >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCKOUT_MS : null;
    this.loginAttempts.set(email, { count: nextCount, lockedUntil });
    if (lockedUntil) {
      throw new HttpException(
        'Too many failed login or PIN attempts. Account locked for 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private clearAttempts(email: string) {
    this.loginAttempts.delete(email);
  }

  @Post('admin/login-init')
  async adminLoginInit(@Body() body: AdminLoginInitDto) {
    const cleanEmail = (body.email || '').trim().toLowerCase();
    this.assertNotLocked(cleanEmail);

    const user = await this.prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' } },
    });

    if (
      !user ||
      user.role !== 'ADMIN' ||
      !user.admin_role_id ||
      user.admin_status === 'DEACTIVATED' ||
      user.admin_status === 'REMOVED'
    ) {
      this.recordFailedAttempt(cleanEmail);
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (!body.password) {
      this.recordFailedAttempt(cleanEmail);
      throw new UnauthorizedException('Password is required.');
    }

    if (
      user.must_change_password &&
      user.admin_otp_expires_at &&
      new Date() > user.admin_otp_expires_at
    ) {
      throw new UnauthorizedException(
        'Your temporary password has expired. Please ask a Master Admin to reset it.',
      );
    }

    const isPasswordValid = verifyPassword(body.password, user.password_hash || '');
    if (!isPasswordValid) {
      this.recordFailedAttempt(cleanEmail);
      throw new UnauthorizedException('Invalid credentials.');
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const otpHash = hashPassword(otp);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        admin_otp_hash: otpHash,
        admin_otp_expires_at: expiresAt,
      },
    });

    const apiKey = process.env.RESEND_API_KEY || process.env.NEXT_PUBLIC_RESEND_API_KEY;
    if (apiKey) {
      const html = buildAdminOtpHtml({ name: user.name, otpCode: otp });
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from:
            process.env.RESEND_FROM_EMAIL ||
            'Dellics Travels <support@dellicstravels.com>',
          to: [user.email],
          subject: 'Your Dellics Admin Login Code',
          html,
        }),
      }).catch((err) => console.error('Failed to send OTP email', err));
    } else {
      console.log(`[DEV OTP] Code for ${user.email} is ${otp}`);
    }

    return { status: 'success', requireOtp: true };
  }

  @Post('admin/login')
  async adminLogin(@Body() body: AdminLoginDto) {
    const cleanEmail = (body.email || '').trim().toLowerCase();
    this.assertNotLocked(cleanEmail);

    const user = await this.prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' } },
      include: { admin_role: true },
    });

    if (
      !user ||
      user.role !== 'ADMIN' ||
      !user.admin_role_id ||
      user.admin_status === 'DEACTIVATED' ||
      user.admin_status === 'REMOVED'
    ) {
      this.recordFailedAttempt(cleanEmail);
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (!body.password || !verifyPassword(body.password, user.password_hash || '')) {
      this.recordFailedAttempt(cleanEmail);
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (!body.otp) {
      this.recordFailedAttempt(cleanEmail);
      throw new UnauthorizedException('OTP Code is required.');
    }

    if (
      !user.admin_otp_hash ||
      !user.admin_otp_expires_at ||
      user.admin_otp_expires_at < new Date()
    ) {
      this.recordFailedAttempt(cleanEmail);
      throw new UnauthorizedException('OTP expired or invalid. Please request a new one.');
    }

    const isOtpValid = verifyPassword(body.otp, user.admin_otp_hash);
    if (!isOtpValid) {
      this.recordFailedAttempt(cleanEmail);
      throw new UnauthorizedException('Invalid OTP code.');
    }

    this.clearAttempts(cleanEmail);

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        admin_otp_hash: null,
        admin_otp_expires_at: null,
        admin_last_login_at: new Date(),
        ...(user.must_change_password ? {} : { admin_status: 'ACTIVE' }),
      },
      include: { admin_role: true },
    });

    const token = this.tokenService.generateAdminToken({
      id: updated.id,
      email: updated.email,
      roleId: updated.admin_role_id!,
      tokenVersion: updated.admin_token_version,
      mustChangePassword: updated.must_change_password,
    });

    const permissions =
      typeof updated.admin_role?.permissions === 'string'
        ? JSON.parse(updated.admin_role.permissions)
        : updated.admin_role?.permissions || {};

    return {
      status: 'success',
      token,
      mustChangePassword: Boolean(updated.must_change_password),
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        roleId: updated.admin_role_id,
        roleTitle: updated.admin_role?.title || updated.admin_role_id,
        permissions,
        adminStatus: updated.admin_status,
        mustChangePassword: Boolean(updated.must_change_password),
        otpEnabled: true,
      },
    };
  }

  @UseGuards(AdminAuthGuard)
  @AllowForcePasswordChange()
  @Get('admin/me')
  async adminMe(@Req() req: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: req.user.id },
      include: { admin_role: true },
    });

    if (
      !user ||
      user.role !== 'ADMIN' ||
      !user.admin_role_id ||
      user.admin_status === 'DEACTIVATED' ||
      user.admin_status === 'REMOVED'
    ) {
      throw new UnauthorizedException('Session account no longer active.');
    }

    const permissions =
      typeof user.admin_role?.permissions === 'string'
        ? JSON.parse(user.admin_role.permissions)
        : user.admin_role?.permissions || {};

    return {
      status: 'success',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        roleId: user.admin_role_id,
        roleTitle: user.admin_role?.title || user.admin_role_id,
        permissions,
        adminStatus: user.admin_status,
        mustChangePassword: Boolean(user.must_change_password),
        otpEnabled: true,
      },
    };
  }

  @UseGuards(AdminAuthGuard)
  @AllowForcePasswordChange()
  @Post('admin/force-change-password')
  async forceChangePassword(
    @Body() body: ForceChangePasswordDto,
    @Req() req: any,
  ) {
    const newHash = hashPassword(body.newPassword);

    const updated = await this.prisma.user.update({
      where: { id: req.user.id },
      data: {
        password_hash: newHash,
        must_change_password: false,
        admin_status: 'ACTIVE',
        admin_otp_hash: null,
        admin_otp_expires_at: null,
        admin_token_version: { increment: 1 },
      },
      include: { admin_role: true },
    });

    await this.rolesService.logAudit({
      actorId: updated.id,
      actorEmail: updated.email,
      action: 'ADMIN_PASSWORD_CHANGED',
      targetUserId: updated.id,
      targetEmail: updated.email,
      details: { via: 'forced_first_login' },
    });

    const token = this.tokenService.generateAdminToken({
      id: updated.id,
      email: updated.email,
      roleId: updated.admin_role_id!,
      tokenVersion: updated.admin_token_version,
      mustChangePassword: false,
    });

    const permissions =
      typeof updated.admin_role?.permissions === 'string'
        ? JSON.parse(updated.admin_role.permissions)
        : updated.admin_role?.permissions || {};

    return {
      status: 'success',
      token,
      user: {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        roleId: updated.admin_role_id,
        roleTitle: updated.admin_role?.title || updated.admin_role_id,
        permissions,
        adminStatus: updated.admin_status,
        mustChangePassword: false,
        otpEnabled: true,
      },
    };
  }

  @Post('sync')
  async syncUser(
    @Body() body: { id: string; name: string; email: string; phone: string },
  ) {
    try {
      const existing = await this.prisma.user.findUnique({
        where: { id: body.id },
      });
      if (!existing) {
        await this.prisma.user.create({
          data: {
            id: body.id,
            name: body.name,
            email: body.email,
            phone: body.phone || null,
            role: 'USER',
            membership_tier: 'EXPLORER',
          },
        });
      }

      if (body.phone && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        const supabaseAdmin = createClient(
          process.env.SUPABASE_URL || 'https://gfypumkjomlvvpiiwdfq.supabase.co',
          process.env.SUPABASE_SERVICE_ROLE_KEY,
        );

        await supabaseAdmin.auth.admin.updateUserById(body.id, {
          phone: body.phone,
          phone_confirm: true,
        });
      }
      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  @UseGuards(AdminAuthGuard, PermissionsGuard)
  @RequirePermissions('travelers.view')
  @Get('admin/users')
  @Post('admin/users')
  async getAdminUsers() {
    try {
      const users = await this.prisma.user.findMany({
        orderBy: { created_at: 'desc' },
        take: 100,
        include: { trips: { include: { bookings: true } } },
      });

      return {
        status: 'success',
        count: users.length,
        data: users.map((u) => {
          const totalBookings = u.trips.reduce((acc, t) => acc + t.bookings.length, 0);
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            phone: u.phone,
            role: u.role,
            membershipTier: u.membership_tier,
            pointsBalance: u.points_balance,
            nationality: u.nationality,
            homeAirport: u.home_airport,
            passportNumber: u.passport_number
              ? `${u.passport_number.slice(0, 2)}****${u.passport_number.slice(-2)}`
              : null,
            passportExpiry: u.passport_expiry,
            passportCountry: u.passport_country,
            onboardingCompleted: u.onboarding_completed,
            totalTrips: u.trips.length,
            totalBookings,
            createdAt: u.created_at,
          };
        }),
      };
    } catch (err: any) {
      return { status: 'error', count: 0, data: [], message: err.message };
    }
  }

  @UseGuards(AdminAuthGuard)
  @Post('admin/change-password')
  async changePassword(@Body() body: ChangePasswordDto, @Req() req: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!user || user.role !== 'ADMIN') {
      throw new UnauthorizedException('Account not found.');
    }

    if (!user.password_hash) {
      throw new UnauthorizedException('No password set. Contact your administrator.');
    }

    const isCurrentValid = verifyPassword(body.currentPassword, user.password_hash);
    if (!isCurrentValid) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const newHash = hashPassword(body.newPassword);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password_hash: newHash,
        must_change_password: false,
        admin_token_version: { increment: 1 },
      },
    });

    await this.rolesService.logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'ADMIN_PASSWORD_CHANGED',
      targetUserId: user.id,
      targetEmail: user.email,
      details: { via: 'self_service' },
    });

    return { status: 'success', message: 'Password updated successfully.' };
  }

  @Post('admin/setup-account')
  async setupAccount(@Body() body: SetupAccountDto) {
    const cleanEmail = (body.email || '').trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' } },
    });

    if (
      !user ||
      user.role !== 'ADMIN' ||
      user.admin_status === 'DEACTIVATED' ||
      user.admin_status === 'REMOVED'
    ) {
      throw new UnauthorizedException('Invalid or expired setup token.');
    }

    if (!user.admin_otp_hash || !user.admin_otp_expires_at) {
      throw new UnauthorizedException('Invalid or expired setup token.');
    }

    if (new Date() > user.admin_otp_expires_at) {
      throw new UnauthorizedException('Setup link has expired.');
    }

    const tokenHash = hashToken(body.token);
    if (tokenHash !== user.admin_otp_hash) {
      throw new UnauthorizedException('Invalid setup token.');
    }

    const newHash = hashPassword(body.newPassword);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password_hash: newHash,
        admin_status: 'ACTIVE',
        must_change_password: false,
        admin_otp_hash: null,
        admin_otp_expires_at: null,
        admin_token_version: { increment: 1 },
      },
    });

    await this.rolesService.logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'ADMIN_ACCOUNT_ACTIVATED',
      targetUserId: user.id,
      targetEmail: user.email,
    });

    return { status: 'success', message: 'Account setup successfully.' };
  }

  @Post('admin/forgot-password-init')
  async adminForgotPasswordInit(@Body() body: AdminForgotPasswordInitDto) {
    const genericResponse = {
      status: 'success',
      message:
        'If an active operations account exists for that work email, a password reset link has been sent.',
    };

    const cleanEmail = (body.email || '').trim().toLowerCase();
    if (!cleanEmail) return genericResponse;

    const user = await this.prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' } },
    });

    if (
      !user ||
      user.role !== 'ADMIN' ||
      !user.admin_role_id ||
      user.admin_status === 'DEACTIVATED' ||
      user.admin_status === 'REMOVED'
    ) {
      return genericResponse;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(resetToken);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48h single-use link

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        admin_otp_hash: tokenHash,
        admin_otp_expires_at: expiresAt,
      },
    });

    const apiKey = process.env.RESEND_API_KEY || process.env.NEXT_PUBLIC_RESEND_API_KEY;
    const adminUrl =
      process.env.NEXT_PUBLIC_ADMIN_URL || 'https://dellics-travels-admin.vercel.app';
    const resetLink = `${adminUrl}/reset-password?email=${encodeURIComponent(user.email)}&token=${resetToken}`;

    if (apiKey) {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from:
            process.env.RESEND_FROM_EMAIL ||
            'Dellics Operations <support@dellicstravels.com>',
          to: [user.email],
          subject: 'Dellics Admin Password Reset Link',
          html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;"><h2>Password Reset Request</h2><p>Hello ${user.name},</p><p>Click the button below to reset your Dellics Admin password. This single-use link expires in 48 hours.</p><a href="${resetLink}" style="display:inline-block;padding:12px 24px;background:#0A0060;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Reset Password</a><p style="margin-top:24px;font-size:12px;color:#666;">If you did not request this, ignore this email.</p></div>`,
        }),
      }).catch((err) => console.error('Failed to send forgot password email:', err));
    } else {
      console.log(`[DEV RESET] Link for ${user.email}: ${resetLink}`);
    }

    return genericResponse;
  }

  @Post('admin/forgot-password-reset')
  async adminForgotPasswordReset(@Body() body: AdminForgotPasswordResetDto) {
    const cleanEmail = (body.email || '').trim().toLowerCase();
    const secret = (body.token || body.otp || '').trim();
    if (!cleanEmail || !secret || !body.newPassword) {
      throw new UnauthorizedException('Invalid or expired reset link.');
    }

    const user = await this.prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' } },
    });

    if (
      !user ||
      user.role !== 'ADMIN' ||
      user.admin_status === 'DEACTIVATED' ||
      user.admin_status === 'REMOVED'
    ) {
      throw new UnauthorizedException('Invalid or expired reset link.');
    }

    if (!user.admin_otp_hash || !user.admin_otp_expires_at) {
      throw new UnauthorizedException('Invalid or expired reset link.');
    }

    if (new Date() > user.admin_otp_expires_at) {
      throw new UnauthorizedException('Reset link has expired.');
    }

    const isTokenMatch = hashToken(secret) === user.admin_otp_hash;
    const isOtpMatch = !isTokenMatch && verifyPassword(secret, user.admin_otp_hash);

    if (!isTokenMatch && !isOtpMatch) {
      throw new UnauthorizedException('Invalid or expired reset link.');
    }

    const hashedNewPassword = hashPassword(body.newPassword);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password_hash: hashedNewPassword,
        must_change_password: false,
        admin_status: 'ACTIVE',
        admin_otp_hash: null,
        admin_otp_expires_at: null,
        admin_token_version: { increment: 1 },
      },
    });

    await this.rolesService.logAudit({
      actorId: user.id,
      actorEmail: user.email,
      action: 'ADMIN_PASSWORD_RESET_SELF',
      targetUserId: user.id,
      targetEmail: user.email,
    });

    return { status: 'success', message: 'Password reset successful.' };
  }
}
