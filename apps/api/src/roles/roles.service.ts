import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  OnModuleInit,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { DELLICS_SHARED } from '@dellics/config';
import { PrismaService } from '../prisma/prisma.service';
import { hashPassword, hashToken } from '../common/utils/password.util';
import {
  AdminRole,
  AdminTeamMember,
  CreateRoleDto,
  UpdateRoleDto,
  InviteTeamMemberDto,
  ResetMemberPasswordDto,
  PermissionDefinition,
} from './roles.types';

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // Core
  { key: 'dashboard.view', label: 'Executive Dashboard', category: 'Core', description: 'Access top-level KPI metrics, revenue charts, and operational summary.' },
  { key: 'bookings.view', label: 'View Bookings Hub', category: 'Core', description: 'Inspect flight, hotel, tour, and package reservations.' },
  { key: 'bookings.manage', label: 'Manage & Override Bookings', category: 'Core', description: 'Manually confirm, modify, or cancel reservations.' },
  { key: 'travelers.view', label: 'View Traveler Profiles', category: 'Core', description: 'Read traveler history, passport numbers, and preferences.' },
  { key: 'travelers.manage', label: 'Manage Traveler Profiles', category: 'Core', description: 'Edit customer profile data and loyalty status.' },

  // Content & Commerce
  { key: 'content.view', label: 'View Packages & Destinations', category: 'Content & Commerce', description: 'Browse curated holiday packages and tour catalog.' },
  { key: 'content.create', label: 'Create & Design Packages', category: 'Content & Commerce', description: 'Design custom tours, day itineraries, and components.' },
  { key: 'content.publish', label: 'Publish Packages Live', category: 'Content & Commerce', description: 'Push holiday packages to the public website.' },
  { key: 'content.delete', label: 'Delete Packages', category: 'Content & Commerce', description: 'Remove tour packages from catalog.' },
  { key: 'promotions.manage', label: 'Manage Promo Codes', category: 'Content & Commerce', description: 'Create and activate seasonal discount codes.' },
  { key: 'esims.view', label: 'View eSIM Orders', category: 'Content & Commerce', description: 'Check Airalo eSIM order statuses and ICCIDs.' },
  { key: 'esims.manage', label: 'Reprovision eSIM Orders', category: 'Content & Commerce', description: 'Manually trigger eSIM profile resends.' },

  // Operations & Support
  { key: 'support.view', label: 'View Support Inquiries', category: 'Operations & Support', description: 'Read client inquiries and message threads.' },
  { key: 'support.reply', label: 'Respond to Inquiries', category: 'Operations & Support', description: 'Send official customer responses and quotes.' },
  { key: 'reviews.manage', label: 'Moderate Reviews', category: 'Operations & Support', description: 'Approve, feature, or reject client testimonials.' },

  // Finance & System
  { key: 'finance.view', label: 'View Finance & Reconciliation', category: 'Finance & System', description: 'Inspect Paystack transactions, settlement ledger, and gross revenue.' },
  { key: 'finance.export', label: 'Export Financial Reports', category: 'Finance & System', description: 'Download CSV audit reports and tax statements.' },
  { key: 'refunds.view', label: 'View Refund Queue', category: 'Finance & System', description: 'Read pending refund requests.' },
  { key: 'refunds.approve', label: 'Approve Refunds', category: 'Finance & System', description: 'Trigger Paystack merchant refund settlements.' },
  { key: 'health.view', label: 'View Supplier Health', category: 'Finance & System', description: 'Monitor live latency of GDS, RateHawk, Airalo, and Paystack.' },
  { key: 'analytics.view', label: 'View Analytics & BI', category: 'Finance & System', description: 'Inspect conversion funnels and cohort metrics.' },

  // Administration
  { key: 'membership.manage', label: 'Manage Voyager Club', category: 'Administration', description: 'Grant points, adjust membership tiers.' },
  { key: 'team.view', label: 'View Team & Roles', category: 'Administration', description: 'See admin team member list.' },
  { key: 'team.manage_roles', label: 'Assign & Manage Staff', category: 'Administration', description: 'Invite staff, assign roles, reset passwords, deactivate or remove team members.' },
  { key: 'team.custom_roles', label: 'Manage Custom Roles', category: 'Administration', description: 'Create, edit, and delete role definitions.' },
  { key: 'audit.view', label: 'View Audit Log', category: 'Administration', description: 'Read immutable timeline of sensitive admin actions.' },
  { key: 'settings.manage', label: 'Manage Security Settings', category: 'Administration', description: 'Configure 2FA policy, supplier syncs, and company profile.' },

  // Consult
  { key: 'consult.consultations.view', label: 'View Consultations', category: 'Consult', description: 'Access student consultation booking requests.' },
  { key: 'consult.consultations.assign', label: 'Assign Consultants', category: 'Consult', description: 'Assign certified consultants to student bookings.' },
  { key: 'consult.consultants.manage', label: 'Manage Consultants', category: 'Consult', description: 'Add, edit, or deactivate consultants on the roster.' },
  { key: 'consult.students.view', label: 'View Students & Documents', category: 'Consult', description: 'Access student onboarding files and dossiers.' },
  { key: 'consult.applications.update', label: 'Update Application Status', category: 'Consult', description: 'Advance application pipeline stage and status.' },
  { key: 'consult.catalog.manage', label: 'Manage University Catalog', category: 'Consult', description: 'Add, update, or remove partner universities in the catalog.' },
  { key: 'consult.events.manage', label: 'Manage Consult Events', category: 'Consult', description: 'Create, publish, and manage Consult events and attendee registrations.' },
  { key: 'consult.past_questions.manage', label: 'Manage Past Questions', category: 'Consult', description: 'Upload past question PDFs and administer the Dellics Library.' },
  { key: 'consult.claims_partners.manage', label: 'Manage Claims & Partners', category: 'Consult', description: 'Update homepage claims, accreditations, and official partner institutions.' },
];

const ALL_TRUE_PERMISSIONS: Record<string, boolean> = PERMISSION_CATALOG.reduce(
  (acc, p) => ({ ...acc, [p.key]: true }),
  {},
);

const DEFAULT_DEPARTMENT_ROLES: AdminRole[] = [
  {
    id: 'master_admin',
    title: 'Master Admin',
    description: 'Unrestricted root access to all system modules, finances, team access, and security policies.',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-300',
    isCustom: false,
    permissions: ALL_TRUE_PERMISSIONS,
  },
  {
    id: 'supervisor',
    title: 'Operations Supervisor',
    description: 'Operational team lead: oversees bookings, packages, customer escalations, and reviews.',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-300',
    isCustom: false,
    permissions: {
      'dashboard.view': true,
      'bookings.view': true,
      'bookings.manage': true,
      'travelers.view': true,
      'travelers.manage': true,
      'content.view': true,
      'content.create': true,
      'content.publish': true,
      'promotions.manage': true,
      'esims.view': true,
      'esims.manage': true,
      'support.view': true,
      'support.reply': true,
      'reviews.manage': true,
      'refunds.view': true,
      'health.view': true,
      'analytics.view': true,
      'membership.manage': true,
      'team.view': true,
    },
  },
  {
    id: 'bookings_ticketing',
    title: 'Bookings/Ticketing',
    description: 'Flight, hotel, tour, and eSIM fulfillment desk.',
    badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    isCustom: false,
    permissions: {
      'dashboard.view': true,
      'bookings.view': true,
      'bookings.manage': true,
      'travelers.view': true,
      'esims.view': true,
      'esims.manage': true,
      'support.view': true,
    },
  },
  {
    id: 'customer_service',
    title: 'Customer Support',
    description: 'Client front desk: manages support inquiries, traveler assistance, reviews, and eSIM delivery.',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    isCustom: false,
    permissions: {
      'dashboard.view': true,
      'bookings.view': true,
      'travelers.view': true,
      'esims.view': true,
      'support.view': true,
      'support.reply': true,
      'reviews.manage': true,
      'refunds.view': true,
    },
  },
  {
    id: 'finance_team',
    title: 'Finance',
    description: 'Accounting specialist: manages Paystack reconciliations, settlements, refunds, and revenue reports.',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
    isCustom: false,
    permissions: {
      'dashboard.view': true,
      'bookings.view': true,
      'finance.view': true,
      'finance.export': true,
      'refunds.view': true,
      'refunds.approve': true,
      'analytics.view': true,
    },
  },
  {
    id: 'content_marketing',
    title: 'Content & Marketing',
    description: 'Manages destinations, tour packages, promo codes, and review moderation.',
    badgeColor: 'bg-pink-100 text-pink-800 border-pink-300',
    isCustom: false,
    permissions: {
      'dashboard.view': true,
      'content.view': true,
      'content.create': true,
      'content.publish': true,
      'promotions.manage': true,
      'reviews.manage': true,
    },
  },
  {
    id: 'consult_admin',
    title: 'Consult Admin',
    description: 'Full administrative control over Dellics Education Consult operations, catalog, events, and advisors.',
    badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-300',
    isCustom: false,
    permissions: {
      'dashboard.view': true,
      'consult.consultations.view': true,
      'consult.consultations.assign': true,
      'consult.consultants.manage': true,
      'consult.students.view': true,
      'consult.applications.update': true,
      'consult.catalog.manage': true,
      'consult.events.manage': true,
      'consult.past_questions.manage': true,
      'consult.claims_partners.manage': true,
    },
  },
  {
    id: 'consultant',
    title: 'Consultant',
    description: 'Education advisor: manages assigned student applications, consultations, tests, and visa pipeline.',
    badgeColor: 'bg-teal-100 text-teal-800 border-teal-300',
    isCustom: false,
    permissions: {
      'consult.consultations.view': true,
      'consult.students.view': true,
      'consult.applications.update': true,
    },
  },
];

@Injectable()
export class RolesService implements OnModuleInit {
  private readonly logger = new Logger(RolesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    try {
      await this.ensureDefaultRolesSeeded();
    } catch (err: any) {
      this.logger.warn(`Failed to seed default roles on startup: ${err?.message}`);
    }
  }

  private async ensureDefaultRolesSeeded() {
    for (const def of DEFAULT_DEPARTMENT_ROLES) {
      const existing = await this.prisma.adminRole.findUnique({ where: { id: def.id } });
      if (!existing) {
        await this.prisma.adminRole.create({
          data: {
            id: def.id,
            title: def.title,
            description: def.description,
            badgeColor: def.badgeColor,
            isCustom: false,
            permissions: def.permissions,
          },
        });
      } else if (def.id === 'master_admin') {
        await this.prisma.adminRole.update({
          where: { id: 'master_admin' },
          data: { permissions: ALL_TRUE_PERMISSIONS, isCustom: false },
        });
      }
    }
  }

  async logAudit(params: {
    actorId?: string | null;
    actorEmail: string;
    action: string;
    targetUserId?: string | null;
    targetEmail?: string | null;
    details?: Record<string, any>;
  }) {
    try {
      await this.prisma.adminAuditLog.create({
        data: {
          actor_id: params.actorId || null,
          actor_email: params.actorEmail,
          action: params.action,
          target_user_id: params.targetUserId || null,
          target_email: params.targetEmail || null,
          details: params.details || {},
        },
      });
    } catch (err: any) {
      this.logger.error(`Audit log write failed (${params.action}): ${err?.message}`);
    }
  }

  getPermissions(): PermissionDefinition[] {
    return PERMISSION_CATALOG;
  }

  async getRoles(): Promise<AdminRole[]> {
    const roles = await this.prisma.adminRole.findMany({
      orderBy: [{ isCustom: 'asc' }, { created_at: 'asc' }],
    });
    return roles.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description || '',
      badgeColor: r.badgeColor || 'bg-slate-100 text-slate-800 border-slate-300',
      isCustom: r.isCustom,
      permissions:
        typeof r.permissions === 'string'
          ? JSON.parse(r.permissions)
          : ((r.permissions as Record<string, boolean>) || {}),
    }));
  }

  async getRoleById(id: string): Promise<AdminRole> {
    const role = await this.prisma.adminRole.findUnique({ where: { id } });
    if (!role) {
      throw new NotFoundException(`Role '${id}' not found.`);
    }
    return {
      id: role.id,
      title: role.title,
      description: role.description || '',
      badgeColor: role.badgeColor || 'bg-slate-100 text-slate-800 border-slate-300',
      isCustom: role.isCustom,
      permissions:
        typeof role.permissions === 'string'
          ? JSON.parse(role.permissions)
          : ((role.permissions as Record<string, boolean>) || {}),
    };
  }

  async createCustomRole(
    dto: CreateRoleDto,
    actor?: { id: string; email: string },
  ): Promise<AdminRole> {
    if (!dto.title?.trim()) {
      throw new BadRequestException('Role title is required.');
    }

    const id = (
      dto.id ||
      dto.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/(^_|_$)/g, '')
    ).slice(0, 64);

    if (!id) {
      throw new BadRequestException('Valid role identifier could not be derived.');
    }

    const existing = await this.prisma.adminRole.findUnique({ where: { id } });
    if (existing) {
      throw new BadRequestException(`A role with identifier '${id}' already exists.`);
    }

    const created = await this.prisma.adminRole.create({
      data: {
        id,
        title: dto.title.trim(),
        description: dto.description?.trim() || 'Custom administrative role.',
        badgeColor: dto.badgeColor || 'bg-slate-100 text-slate-900 border-slate-300',
        isCustom: true,
        permissions: dto.permissions || {},
      },
    });

    if (actor) {
      await this.logAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'ROLE_CREATED',
        details: { roleId: created.id, title: created.title },
      });
    }

    return this.getRoleById(created.id);
  }

  async updateRole(
    id: string,
    dto: UpdateRoleDto,
    actor?: { id: string; email: string },
  ): Promise<AdminRole> {
    const role = await this.getRoleById(id);

    if (id === 'master_admin' && dto.permissions) {
      throw new BadRequestException('Master Admin permissions cannot be restricted.');
    }

    const nextPermissions =
      dto.permissions !== undefined ? dto.permissions : role.permissions;

    await this.prisma.adminRole.update({
      where: { id },
      data: {
        title: dto.title !== undefined ? dto.title.trim() : role.title,
        description: dto.description !== undefined ? dto.description.trim() : role.description,
        badgeColor: dto.badgeColor !== undefined ? dto.badgeColor : role.badgeColor,
        permissions: nextPermissions,
      },
    });

    if (actor) {
      await this.logAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'ROLE_PERMISSIONS_UPDATED',
        details: { roleId: id, title: dto.title || role.title },
      });
    }

    return this.getRoleById(id);
  }

  async deleteCustomRole(
    id: string,
    actor?: { id: string; email: string },
  ): Promise<{ success: boolean; message: string }> {
    const role = await this.getRoleById(id);
    if (!role.isCustom) {
      throw new BadRequestException(`Cannot delete built-in department role '${role.title}'.`);
    }

    await this.prisma.user.updateMany({
      where: { admin_role_id: id },
      data: { admin_role_id: 'customer_service' },
    });

    await this.prisma.adminRole.delete({ where: { id } });

    if (actor) {
      await this.logAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'ROLE_DELETED',
        details: { roleId: id, title: role.title },
      });
    }

    return { success: true, message: `Custom role '${role.title}' deleted successfully.` };
  }

  async deleteRole(id: string, actor?: { id: string; email: string }) {
    return this.deleteCustomRole(id, actor);
  }

  async getTeamMembers(): Promise<AdminTeamMember[]> {
    const dbUsers = await this.prisma.user.findMany({
      where: {
        role: 'ADMIN',
        admin_status: { not: 'REMOVED' },
      },
      include: { admin_role: true },
      orderBy: { updated_at: 'desc' },
    });

    return dbUsers.map((u) => {
      const normalizedStatus =
        u.admin_status === 'DEACTIVATED'
          ? 'DEACTIVATED'
          : u.admin_status === 'INVITED' || !u.password_hash
          ? 'INVITED'
          : 'ACTIVE';

      return {
        id: u.id,
        name: u.name || u.email.split('@')[0],
        email: u.email,
        roleId: u.admin_role_id || 'customer_service',
        roleTitle: u.admin_role?.title || 'Unassigned',
        status: normalizedStatus,
        otpEnabled: true,
        mustChangePassword: Boolean(u.must_change_password),
        lastLoginAt: u.admin_last_login_at ? u.admin_last_login_at.toISOString() : null,
        lastLogin: u.admin_last_login_at
          ? u.admin_last_login_at.toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })
          : normalizedStatus === 'INVITED'
          ? 'Pending setup'
          : 'Not signed in yet',
      };
    });
  }

  private assertWorkEmail(email: string) {
    const clean = (email || '').trim().toLowerCase();
    if (!clean.endsWith('@dellicstravels.com')) {
      throw new BadRequestException(
        'Staff accounts must use a @dellicstravels.com work email address.',
      );
    }
    return clean;
  }

  private async countActiveMasterAdmins(excludeUserId?: string): Promise<number> {
    return this.prisma.user.count({
      where: {
        role: 'ADMIN',
        admin_role_id: 'master_admin',
        admin_status: { notIn: ['DEACTIVATED', 'REMOVED'] },
        ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
      },
    });
  }

  async inviteTeamMember(
    dto: InviteTeamMemberDto,
    actor?: { id: string; email: string },
  ): Promise<AdminTeamMember> {
    const cleanEmail = this.assertWorkEmail(dto.email);
    const role = await this.getRoleById(dto.roleId);
    const mode = dto.mode || 'invite';

    if (mode === 'temp_password') {
      if (!dto.tempPassword || dto.tempPassword.length < 8) {
        throw new BadRequestException('Temporary password must be at least 8 characters.');
      }
    }

    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours
    let setupToken: string | null = null;
    const updateData =
      mode === 'temp_password'
        ? {
            name: dto.name.trim(),
            role: 'ADMIN' as const,
            admin_role_id: role.id,
            admin_status: 'INVITED',
            password_hash: hashPassword(dto.tempPassword!),
            must_change_password: true,
            admin_otp_hash: null,
            admin_otp_expires_at: expiresAt,
          }
        : (() => {
            setupToken = crypto.randomBytes(32).toString('hex');
            return {
              name: dto.name.trim(),
              role: 'ADMIN' as const,
              admin_role_id: role.id,
              admin_status: 'INVITED',
              must_change_password: false,
              admin_otp_hash: hashToken(setupToken),
              admin_otp_expires_at: expiresAt,
            };
          })();

    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: 'insensitive' } },
    });
    let user;
    if (!existing) {
      user = await this.prisma.user.create({
        data: {
          email: cleanEmail,
          ...updateData,
        },
      });
    } else {
      user = await this.prisma.user.update({
        where: { id: existing.id },
        data: {
          ...updateData,
          admin_token_version: { increment: 1 },
        },
      });
    }

    const apiKey = process.env.RESEND_API_KEY || process.env.NEXT_PUBLIC_RESEND_API_KEY;
    const adminUrl =
      process.env.NEXT_PUBLIC_ADMIN_URL || 'https://dellics-travels-admin.vercel.app';

    if (apiKey && mode === 'invite' && setupToken) {
      const setupLink = `${adminUrl}/setup-account?email=${encodeURIComponent(cleanEmail)}&token=${setupToken}`;
      const htmlContent = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Invitation to Dellics Travels Admin</h2>
          <p>Hello ${dto.name.trim()},</p>
          <p>You have been added to the Dellics Travels Administrative Operations portal as <strong>${role.title}</strong>.</p>
          <p>Click the button below to set your password. This single-use link expires in 48 hours.</p>
          <a href="${setupLink}" style="display: inline-block; padding: 12px 24px; background-color: #0A0060; color: #fff; text-decoration: none; border-radius: 6px; font-weight: bold; margin-top: 16px;">Set Up My Account</a>
          <p style="margin-top: 32px; font-size: 12px; color: #666;">If you did not expect this invitation, please ignore this email.</p>
        </div>
      `;
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from:
            process.env.RESEND_FROM_EMAIL ||
            `Dellics Travels <${DELLICS_SHARED.emails.travelsInfo}>`,
          to: [cleanEmail],
          subject: 'Invitation to Dellics Travels Admin',
          html: htmlContent,
        }),
      }).catch((err) => this.logger.error('Failed to send invite email', err));
    } else if (!apiKey && setupToken) {
      this.logger.log(`[DEV INVITE] Setup token issued for ${cleanEmail}`);
    }

    if (actor) {
      await this.logAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'ADMIN_USER_ADDED',
        targetUserId: user.id,
        targetEmail: user.email,
        details: { roleId: role.id, roleTitle: role.title, mode },
      });
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      roleId: role.id,
      roleTitle: role.title,
      status: 'INVITED',
      otpEnabled: true,
      mustChangePassword: Boolean(user.must_change_password),
      lastLogin: 'Pending setup',
      lastLoginAt: null,
    };
  }

  async resetMemberPassword(
    memberId: string,
    dto: ResetMemberPasswordDto,
    actor: { id: string; email: string },
  ): Promise<{ status: string; message: string }> {
    const dbUser = await this.prisma.user.findUnique({ where: { id: memberId } });
    if (!dbUser || dbUser.role !== 'ADMIN' || dbUser.admin_status === 'REMOVED') {
      throw new NotFoundException('Administrative user not found.');
    }

    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    if (dto.mode === 'temp_password') {
      if (!dto.tempPassword || dto.tempPassword.length < 8) {
        throw new BadRequestException('Temporary password must be at least 8 characters.');
      }
      const hashedTemp = hashPassword(dto.tempPassword);
      await this.prisma.user.update({
        where: { id: memberId },
        data: {
          password_hash: hashedTemp,
          must_change_password: true,
          admin_otp_hash: null,
          admin_otp_expires_at: expiresAt,
          admin_token_version: { increment: 1 },
        },
      });
    } else {
      const resetToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(resetToken);
      await this.prisma.user.update({
        where: { id: memberId },
        data: {
          admin_otp_hash: tokenHash,
          admin_otp_expires_at: expiresAt,
          must_change_password: false,
          admin_token_version: { increment: 1 },
        },
      });

      const apiKey = process.env.RESEND_API_KEY || process.env.NEXT_PUBLIC_RESEND_API_KEY;
      const adminUrl =
        process.env.NEXT_PUBLIC_ADMIN_URL || 'https://dellics-travels-admin.vercel.app';
      const resetLink = `${adminUrl}/reset-password?email=${encodeURIComponent(dbUser.email)}&token=${resetToken}`;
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
              `Dellics Travels <${DELLICS_SHARED.emails.travelsInfo}>`,
            to: [dbUser.email],
            subject: 'Admin Password Reset Link',
            html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;"><h2>Password Reset</h2><p>Hello ${dbUser.name},</p><p>Your administrator initiated a password reset for your Dellics Admin account. Click below to set a new password (valid for 48 hours, single use):</p><a href="${resetLink}" style="display:inline-block;padding:12px 24px;background:#0A0060;color:#fff;text-decoration:none;border-radius:6px;font-weight:bold;">Reset Password</a></div>`,
          }),
        }).catch((err) => this.logger.error('Failed to send reset link email', err));
      }
    }

    await this.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_PASSWORD_RESET',
      targetUserId: dbUser.id,
      targetEmail: dbUser.email,
      details: { mode: dto.mode },
    });

    return {
      status: 'success',
      message:
        dto.mode === 'temp_password'
          ? 'Temporary password set. User must change it on next login (valid 48h).'
          : 'Single-use password reset link sent to work email (valid 48h).',
    };
  }

  async updateMemberRole(
    memberId: string,
    roleId: string,
    actor?: { id: string; email: string },
  ): Promise<AdminTeamMember> {
    const role = await this.getRoleById(roleId);

    const dbUser = await this.prisma.user.findUnique({ where: { id: memberId } });
    if (!dbUser || dbUser.role !== 'ADMIN' || dbUser.admin_status === 'REMOVED') {
      throw new NotFoundException(`Administrative user ${memberId} not found.`);
    }

    if (actor && actor.id === memberId && roleId !== dbUser.admin_role_id) {
      throw new BadRequestException('You cannot reassign or demote your own role.');
    }

    if (dbUser.admin_role_id === 'master_admin' && roleId !== 'master_admin') {
      const remainingMasters = await this.countActiveMasterAdmins(memberId);
      if (remainingMasters < 1) {
        throw new BadRequestException('Cannot demote the last active Master Admin.');
      }
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: memberId },
      data: {
        role: 'ADMIN',
        admin_role_id: role.id,
        admin_token_version: { increment: 1 },
      },
    });

    if (actor) {
      await this.logAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'ADMIN_ROLE_UPDATED',
        targetUserId: updatedUser.id,
        targetEmail: updatedUser.email,
        details: { previousRoleId: dbUser.admin_role_id, newRoleId: role.id },
      });
    }

    return {
      id: updatedUser.id,
      name: updatedUser.name || updatedUser.email.split('@')[0],
      email: updatedUser.email,
      roleId: role.id,
      roleTitle: role.title,
      status:
        updatedUser.admin_status === 'DEACTIVATED'
          ? 'DEACTIVATED'
          : updatedUser.admin_status === 'INVITED' || !updatedUser.password_hash
          ? 'INVITED'
          : 'ACTIVE',
      otpEnabled: true,
      mustChangePassword: Boolean(updatedUser.must_change_password),
      lastLogin: 'Role updated',
      lastLoginAt: updatedUser.admin_last_login_at
        ? updatedUser.admin_last_login_at.toISOString()
        : null,
    };
  }

  async updateMemberStatus(
    memberId: string,
    status: 'ACTIVE' | 'DEACTIVATED',
    actor: { id: string; email: string },
  ): Promise<{ status: string; adminStatus: string }> {
    const dbUser = await this.prisma.user.findUnique({ where: { id: memberId } });
    if (!dbUser || dbUser.role !== 'ADMIN' || dbUser.admin_status === 'REMOVED') {
      throw new NotFoundException('Administrative user not found.');
    }

    if (actor.id === memberId && status === 'DEACTIVATED') {
      throw new BadRequestException('You cannot deactivate your own account.');
    }

    if (status === 'DEACTIVATED' && dbUser.admin_role_id === 'master_admin') {
      const remainingMasters = await this.countActiveMasterAdmins(memberId);
      if (remainingMasters < 1) {
        throw new BadRequestException('Cannot deactivate the last active Master Admin.');
      }
    }

    await this.prisma.user.update({
      where: { id: memberId },
      data: {
        admin_status: status,
        ...(status === 'DEACTIVATED' ? { admin_token_version: { increment: 1 } } : {}),
      },
    });

    await this.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: status === 'DEACTIVATED' ? 'ADMIN_DEACTIVATED' : 'ADMIN_REACTIVATED',
      targetUserId: dbUser.id,
      targetEmail: dbUser.email,
      details: { status },
    });

    return { status: 'success', adminStatus: status };
  }

  async removeTeamMember(
    memberId: string,
    mode: 'remove' | 'delete',
    actor: { id: string; email: string },
  ): Promise<{ status: string; message: string }> {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: memberId },
      include: {
        _count: {
          select: {
            trips: true,
            ota_bookings: true,
            tourBookings: true,
            study_applications: true,
            esim_orders: true,
            reviews: true,
            memberships: true,
          },
        },
      },
    });

    if (!dbUser) {
      throw new NotFoundException('User not found.');
    }

    if (actor.id === memberId) {
      throw new BadRequestException('You cannot remove or delete your own account.');
    }

    if (dbUser.admin_role_id === 'master_admin' && dbUser.admin_status !== 'REMOVED') {
      const remainingMasters = await this.countActiveMasterAdmins(memberId);
      if (remainingMasters < 1) {
        throw new BadRequestException('Cannot remove the last active Master Admin.');
      }
    }

    if (mode === 'delete') {
      const c = dbUser._count;
      const totalRecords =
        c.trips +
        c.ota_bookings +
        c.tourBookings +
        c.study_applications +
        c.esim_orders +
        c.reviews +
        c.memberships;

      if (totalRecords > 0) {
        throw new BadRequestException(
          'This user has existing bookings, payments, or student records. Use "Remove from Team" instead to revoke admin access safely.',
        );
      }

      await this.prisma.user.delete({ where: { id: memberId } });
      await this.logAudit({
        actorId: actor.id,
        actorEmail: actor.email,
        action: 'ADMIN_USER_DELETED',
        targetUserId: dbUser.id,
        targetEmail: dbUser.email,
        details: { previousRoleId: dbUser.admin_role_id },
      });

      return { status: 'success', message: `User ${dbUser.email} permanently deleted.` };
    }

    // Default safe operation: revoke admin access & hide from Active Administrative Operators
    await this.prisma.user.update({
      where: { id: memberId },
      data: {
        role: 'USER',
        admin_role_id: null,
        admin_status: 'REMOVED',
        admin_otp_hash: null,
        admin_otp_expires_at: null,
        must_change_password: false,
        admin_token_version: { increment: 1 },
      },
    });

    await this.logAudit({
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'ADMIN_REMOVED_FROM_TEAM',
      targetUserId: dbUser.id,
      targetEmail: dbUser.email,
      details: { previousRoleId: dbUser.admin_role_id },
    });

    return {
      status: 'success',
      message: `${dbUser.email} removed from the admin team (customer/student records preserved).`,
    };
  }

  async getAuditLogs(action?: string, search?: string) {
    const where: any = {};
    if (action && action !== 'ALL') {
      where.action = action;
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { actor_email: { contains: q, mode: 'insensitive' } },
        { target_email: { contains: q, mode: 'insensitive' } },
        { action: { contains: q, mode: 'insensitive' } },
      ];
    }

    const logs = await this.prisma.adminAuditLog.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: 200,
    });

    return logs.map((l) => ({
      id: l.id,
      actorId: l.actor_id,
      actorEmail: l.actor_email,
      action: l.action,
      targetUserId: l.target_user_id,
      targetEmail: l.target_email,
      details: l.details,
      createdAt: l.created_at.toISOString(),
    }));
  }

  async hasPermission(roleId: string, permissionKey: string): Promise<boolean> {
    if (roleId === 'master_admin') return true;
    try {
      const role = await this.getRoleById(roleId);
      return !!role.permissions[permissionKey];
    } catch {
      return false;
    }
  }
}
