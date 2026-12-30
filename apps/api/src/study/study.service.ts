import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';
import { AttachmentsService } from '../attachments/attachments.service';
import { DELLICS_SHARED } from '@dellics/config';
import {
  StudyApplicationStage,
  StudyApplicationStatus,
  StudyDocumentStatus,
  StudyTestStatus,
  Role,
  MembershipTier,
} from '@prisma/client';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';
import * as fs from 'fs';
import * as path from 'path';
import { createClient } from '@supabase/supabase-js';
import {
  SendCodeDto,
  VerifyCodeDto,
  StudentSignupDto,
  StudentLoginDto,
  StudentForgotPasswordDto,
  StudentResetPasswordDto,
  StudentOnboardingDto,
  CreatePastQuestionDto,
  UpdatePastQuestionDto,
  CreateStudentTestDto,
  UpdateStudentTestDto,
} from './dto/study-student.dto';
import {
  hashPassword,
  verifyPassword,
  validatePasswordPolicy,
  generateResetToken,
  hashToken,
} from '../common/utils/password.util';

/**
 * Welcome bonus points awarded upon new Ecosystem Account registration.
 * Default is 500 (matching Dellics Travels). Set to 0 to disable.
 */
export const ECOSYSTEM_WELCOME_POINTS = Number(process.env.ECOSYSTEM_WELCOME_POINTS ?? 500);

export function buildConsultResetPasswordHtml({
  name,
  resetUrl,
}: {
  name?: string | null;
  resetUrl: string;
}): string {
  const displayName = name ? name.trim() : 'Student';
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>Reset your Dellics Account Password</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.05);">
          <tr>
            <td style="padding:28px 32px;background:#0f172a;border-bottom:3px solid #0284c7;">
              <span style="font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#38bdf8;">DELLICS EDUCATION CONSULT</span>
              <h1 style="margin:8px 0 0;font-size:20px;font-weight:700;color:#ffffff;">Password Reset Request</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">Hello <strong>${displayName}</strong>,</p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
                We received a request to reset the password for your Dellics Ecosystem Account. This account grants you unified access across <strong>Dellics Education Consult</strong> and <strong>Dellics Travels</strong>.
              </p>
              <div style="margin:28px 0;text-align:center;">
                <a href="${resetUrl}" style="display:inline-block;background-color:#0284c7;color:#ffffff;font-size:14px;font-weight:600;padding:12px 28px;text-decoration:none;border-radius:8px;box-shadow:0 2px 4px rgba(2,132,199,0.25);">Reset Password</a>
              </div>
              <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#64748b;">
                This link will expire in <strong>60 minutes</strong>. If you did not request a password reset, you can safely ignore this email — your account remains secure.
              </p>
              <p style="margin:20px 0 0;padding-top:16px;border-top:1px solid #f1f5f9;font-size:12px;line-height:1.5;color:#94a3b8;word-break:break-all;">
                Button not working? Copy and paste this URL into your browser:<br>
                <a href="${resetUrl}" style="color:#0284c7;text-decoration:underline;">${resetUrl}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;">
              <p style="margin:0;font-size:12px;color:#94a3b8;">&copy; ${year} Dellics Education Consult. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

@Injectable()
export class StudyService {
  private readonly logger = new Logger(StudyService.name);
  private supabase: any = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
    private readonly attachmentsService: AttachmentsService,
  ) {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    if (supabaseUrl && supabaseKey) {
      try {
        this.supabase = createClient(supabaseUrl, supabaseKey);
      } catch (err: any) {
        this.logger.warn(`Failed to initialize Supabase client: ${err.message}`);
      }
    }
  }

  async getStorageSignedUrl(storagePath: string, expiresIn: number = 3600): Promise<string> {
    if (!storagePath) return '';
    if (
      storagePath.startsWith('http://') ||
      storagePath.startsWith('https://') ||
      storagePath.startsWith('data:')
    ) {
      return storagePath;
    }
    if (this.supabase) {
      try {
        const { data } = await this.supabase.storage
          .from('consult-documents')
          .createSignedUrl(storagePath, expiresIn);
        if (data?.signedUrl) return data.signedUrl;
      } catch (e: any) {
        this.logger.warn(`Supabase createSignedUrl warning: ${e.message}`);
      }
    }
    return '';
  }

  async deleteStorageFile(storagePath: string): Promise<void> {
    if (!storagePath || storagePath.startsWith('http://') || storagePath.startsWith('https://')) return;
    if (this.supabase) {
      try {
        await this.supabase.storage.from('consult-documents').remove([storagePath]);
      } catch (e: any) {
        this.logger.warn(`Supabase delete file warning: ${e.message}`);
      }
    }
    try {
      await this.prisma.$executeRawUnsafe(
        `DELETE FROM storage.objects WHERE bucket_id = 'consult-documents' AND name = $1;`,
        storagePath,
      );
    } catch { }
  }

  // ==========================================
  // STUDENT AUTH & VERIFICATION
  // ==========================================

  private hashVerificationCode(code: string): string {
    return crypto.createHash('sha256').update(code.trim()).digest('hex');
  }

  async sendVerificationCode(dto: SendCodeDto) {
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new BadRequestException('A valid email address is required.');
    }

    // 1. Generate 6-digit code
    const rawCode = Math.floor(100000 + Math.random() * 900000).toString();
    const codeHash = this.hashVerificationCode(rawCode);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // 2. Persist in student_verifications table
    await this.prisma.studentVerification.create({
      data: {
        id: crypto.randomUUID(),
        email: cleanEmail,
        code_hash: codeHash,
        attempts: 0,
        expires_at: expiresAt,
      },
    });

    this.logger.log(`[STUDENT VERIFICATION CODE DISPATCH] To: ${cleanEmail} | Code: ${rawCode} (Expires in 10 mins)`);

    // 3. Dispatch via Resend API if configured
    const apiKey = process.env.CONSULT_RESEND_API_KEY || process.env.RESEND_API_KEY;
    const fromAddress = process.env.CONSULT_RESEND_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || 'Dellics Education Consult <admissions@dellics.com>';

    if (apiKey) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddress,
            to: cleanEmail,
            subject: `${rawCode} is your Dellics Education Consult verification code`,
            html: `
              <div style="font-family: sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 16px;">
                <h2 style="color: #0A0060; margin-bottom: 8px;">Dellics Education Consult</h2>
                <p style="color: #64748b; font-size: 14px; margin-top: 0;">Guiding Futures. Building Global Success.</p>
                <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
                <p style="font-size: 15px; color: #1e293b;">Hello ${dto.name || 'Applicant'},</p>
                <p style="font-size: 14px; color: #334155;">Thank you for registering with Dellics Education Consult. Use the 6-digit verification code below to verify your email address and continue your study abroad application:</p>
                <div style="background-color: #f8fafc; border: 2px dashed #0A0060; border-radius: 12px; padding: 18px; text-align: center; margin: 24px 0;">
                  <span style="font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #EA580C; font-family: monospace;">${rawCode}</span>
                </div>
                <p style="font-size: 12px; color: #64748b;">This code expires in 10 minutes. If you did not request this code, please disregard this email.</p>
                <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
                <p style="font-size: 11px; color: #94a3b8;">${DELLICS_SHARED.hq.address} | ${DELLICS_SHARED.emails.consultAdmissions}</p>
              </div>
            `,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          this.logger.error(`Resend API dispatch error: ${JSON.stringify(errData)}`);
          throw new BadRequestException("We couldn't send the code. Please try again.");
        }
      } catch (err: any) {
        if (err instanceof BadRequestException) {
          throw err;
        }
        this.logger.error(`Resend email delivery failed: ${err.message}`);
        throw new BadRequestException("We couldn't send the code. Please try again.");
      }
    } else {
      if (process.env.NODE_ENV === 'production') {
        this.logger.error('CONSULT_RESEND_API_KEY / RESEND_API_KEY is not configured in production environment.');
        throw new BadRequestException("We couldn't send the code. Please try again.");
      } else {
        this.logger.warn(`=================================================================`);
        this.logger.warn(`[LOCAL DEV ONLY - NO RESEND CONFIGURED]`);
        this.logger.warn(`Verification code for ${cleanEmail}: ${rawCode}`);
        this.logger.warn(`=================================================================`);
      }
    }

    return {
      success: true,
      message: `A 6-digit verification code has been dispatched to ${cleanEmail}`,
      email: cleanEmail,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async verifyCode(dto: VerifyCodeDto) {
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    const cleanCode = (dto.code || '').trim();

    if (!cleanEmail || !cleanCode || cleanCode.length !== 6) {
      throw new BadRequestException('Valid email and 6-digit code are required.');
    }

    const codeHash = this.hashVerificationCode(cleanCode);
    const now = new Date();

    // Find valid pending verification
    const record = await this.prisma.studentVerification.findFirst({
      where: {
        email: cleanEmail,
        code_hash: codeHash,
        verified_at: null,
        expires_at: { gt: now },
      },
      orderBy: { created_at: 'desc' },
    });

    if (!record) {
      // Increment attempts on latest record for this email
      const latest = await this.prisma.studentVerification.findFirst({
        where: { email: cleanEmail, verified_at: null },
        orderBy: { created_at: 'desc' },
      });
      if (latest) {
        await this.prisma.studentVerification.update({
          where: { id: latest.id },
          data: { attempts: latest.attempts + 1 },
        });
      }
      throw new BadRequestException('Invalid or expired verification code.');
    }

    // Mark as verified
    await this.prisma.studentVerification.update({
      where: { id: record.id },
      data: { verified_at: now },
    });

    return {
      success: true,
      message: 'Email successfully verified.',
      email: cleanEmail,
    };
  }

  async studentSignup(dto: StudentSignupDto) {
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    const fullName = `${dto.firstName || ''} ${dto.lastName || ''}`.trim() || 'Student';

    if (!cleanEmail) {
      throw new BadRequestException('Email address is required.');
    }

    if (!dto.password || !dto.password.trim()) {
      throw new BadRequestException('Password is required.');
    }

    // Under-18 verification & parental consent enforcement
    if (dto.isUnder18) {
      if (!dto.parentName?.trim() || !dto.parentEmail?.trim() || !dto.parentConsent) {
        throw new BadRequestException('Applicants under 18 must provide parent/guardian name, email, and consent.');
      }
    }

    // Password policy check
    const policy = validatePasswordPolicy(dto.password);
    if (!policy.isValid) {
      throw new BadRequestException(policy.errors[0] || 'Password does not meet requirements.');
    }

    // Check if user already exists across the Dellics Ecosystem
    const existing = await this.prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (existing) {
      if (!existing.password_hash) {
        await this.studentForgotPassword({ email: cleanEmail });
        throw new BadRequestException(
          "We already have your details. We've emailed you a link to set your password.",
        );
      }
      throw new BadRequestException(
        'You already have a Dellics account. Please log in with your Dellics email and password.',
      );
    }

    // 1. Hash password matching Dellics Travels scrypt ecosystem standard
    const passwordHash = hashPassword(dto.password);

    const initialProfileData = {
      firstName: dto.firstName.trim(),
      lastName: dto.lastName.trim(),
      email: cleanEmail,
      phone: dto.phone?.trim() || null,
      isUnder18: !!dto.isUnder18,
      parentName: dto.parentName?.trim() || null,
      parentEmail: dto.parentEmail?.trim() || null,
      parentConsent: !!dto.parentConsent,
      isVerified: true,
      isCompleted: false,
    };

    // 2. Create user in public."User" (Keep role "USER" so all Travels & Consult features are accessible)
    const dbUser = await this.prisma.user.create({
      data: {
        id: crypto.randomUUID(),
        email: cleanEmail,
        name: fullName,
        phone: dto.phone?.trim() || null,
        role: Role.USER,
        membership_tier: MembershipTier.EXPLORER,
        points_balance: ECOSYSTEM_WELCOME_POINTS,
        password_hash: passwordHash,
        student_profile: initialProfileData,
        onboarding_completed: false,
      },
    });

    // 3. Automatically sync to Supabase auth.users & auth.identities
    try {
      const userMeta = JSON.stringify({
        full_name: fullName,
        name: fullName,
        phone: dto.phone?.trim() || '',
        role: 'USER',
        membership_tier: 'EXPLORER',
      });

      await this.prisma.$executeRawUnsafe(`
        INSERT INTO auth.users (
          instance_id,
          id,
          aud,
          role,
          email,
          encrypted_password,
          email_confirmed_at,
          invited_at,
          confirmation_token,
          confirmation_sent_at,
          recovery_token,
          recovery_sent_at,
          email_change_token_new,
          email_change,
          email_change_sent_at,
          last_sign_in_at,
          raw_app_meta_data,
          raw_user_meta_data,
          is_super_admin,
          created_at,
          updated_at,
          phone,
          phone_confirmed_at,
          phone_change,
          phone_change_token,
          phone_change_sent_at,
          email_change_token_current,
          email_change_confirm_status,
          banned_until,
          reauthentication_token,
          reauthentication_sent_at,
          is_sso_user,
          deleted_at
        ) VALUES (
          '00000000-0000-0000-0000-000000000000',
          '${dbUser.id}'::uuid,
          'authenticated',
          'authenticated',
          '${cleanEmail}',
          '$2a$10$placeholderencryptedpasswordhashforemailrecoveryonly0000',
          NOW(),
          NULL,
          '',
          NULL,
          '',
          NULL,
          '',
          '',
          NULL,
          NOW(),
          '{"provider":"email","providers":["email"]}',
          '${userMeta.replace(/'/g, "''")}',
          false,
          NOW(),
          NOW(),
          ${dto.phone ? `'${dto.phone.trim().replace(/'/g, "''")}'` : 'NULL'},
          ${dto.phone ? 'NOW()' : 'NULL'},
          '',
          '',
          NULL,
          '',
          0,
          NULL,
          '',
          NULL,
          false,
          NULL
        )
        ON CONFLICT (id) DO UPDATE SET
          email = EXCLUDED.email,
          raw_user_meta_data = EXCLUDED.raw_user_meta_data,
          updated_at = NOW();
      `);

      await this.prisma.$executeRawUnsafe(`
        INSERT INTO auth.identities (
          id,
          user_id,
          identity_data,
          provider,
          provider_id,
          last_sign_in_at,
          created_at,
          updated_at
        ) VALUES (
          '${dbUser.id}',
          '${dbUser.id}'::uuid,
          jsonb_build_object('sub', '${dbUser.id}', 'email', '${cleanEmail}'),
          'email',
          '${dbUser.id}',
          NOW(),
          NOW(),
          NOW()
        )
        ON CONFLICT (id) DO NOTHING;
      `);
    } catch (authSyncErr: any) {
      this.logger.warn(`Auto-sync to Supabase auth.users notice: ${authSyncErr.message}`);
    }

    this.logger.log(`Created new ecosystem user account: ${dbUser.email} (${dbUser.id})`);

    return {
      success: true,
      user: {
        id: dbUser.id,
        email: dbUser.email,
        name: dbUser.name,
        role: dbUser.role,
        profile: dbUser.student_profile,
        onboardingCompleted: dbUser.onboarding_completed,
      },
    };
  }

  async studentLogin(dto: StudentLoginDto) {
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      throw new BadRequestException('Email address is required.');
    }

    if (!dto.password || !dto.password.trim()) {
      throw new BadRequestException('Password is required.');
    }

    // Locate user in public."User"
    const user = await this.prisma.user.findUnique({
      where: { email: cleanEmail },
      include: {
        study_applications: {
          include: { documents: true, tests: true, notes: { orderBy: { created_at: 'desc' } } },
          orderBy: { updated_at: 'desc' },
        },
      },
    });

    if (!user || !user.password_hash) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    // Unified password verification (supports Travels scrypt and bcrypt)
    const isPasswordValid = verifyPassword(dto.password.trim(), user.password_hash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    // On first consult login: add student_profile if missing
    let profile = user.student_profile as Record<string, any> | null;
    if (!profile || Object.keys(profile).length === 0) {
      const nameParts = (user.name || '').trim().split(' ');
      const firstName = nameParts[0] || 'Student';
      const lastName = nameParts.slice(1).join(' ') || '';
      profile = {
        firstName,
        lastName,
        email: cleanEmail,
        phone: user.phone || '',
        isUnder18: false,
        isVerified: true,
        isCompleted: false,
      };
      await this.prisma.user.update({
        where: { id: user.id },
        data: { student_profile: profile },
      });
      this.logger.log(`Initialized first-time student profile for ecosystem user: ${cleanEmail}`);
    }

    const nameParts = (user.name || '').trim().split(' ');
    const firstName = profile.firstName || nameParts[0] || 'Student';
    const lastName = profile.lastName || nameParts.slice(1).join(' ') || '';

    return {
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        firstName,
        lastName,
        phone: user.phone,
        role: user.role,
        profile,
        profileCompleted: user.onboarding_completed || !!profile?.isCompleted,
        applications: user.study_applications,
      },
    };
  }

  async studentForgotPassword(dto: StudentForgotPasswordDto) {
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      throw new BadRequestException('Email address is required.');
    }

    const user = await this.prisma.user.findUnique({
      where: { email: cleanEmail },
      select: { id: true, name: true, email: true },
    });

    let debugResetUrl: string | undefined;

    if (user) {
      const { token, tokenHash, expiresAt } = generateResetToken();

      await this.prisma.passwordResetToken.deleteMany({
        where: { user_id: user.id },
      });

      await this.prisma.passwordResetToken.create({
        data: {
          user_id: user.id,
          email: cleanEmail,
          token_hash: tokenHash,
          expires_at: expiresAt,
        },
      });

      const consultBaseUrl =
        process.env.NEXT_PUBLIC_CONSULT_URL ||
        process.env.CONSULT_URL ||
        (process.env.NODE_ENV === 'production' ? 'https://www.dellicseducation.com' : 'http://localhost:3003');

      const resetUrl = `${consultBaseUrl.replace(/\/$/, '')}/reset-password?token=${token}&email=${encodeURIComponent(cleanEmail)}`;
      debugResetUrl = resetUrl;

      const apiKey = process.env.CONSULT_RESEND_API_KEY || process.env.RESEND_API_KEY;
      const fromAddress =
        process.env.CONSULT_RESEND_FROM_EMAIL ||
        process.env.RESEND_FROM_EMAIL ||
        'Dellics Education Consult <admissions@dellics.com>';

      if (apiKey) {
        try {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: fromAddress,
              to: cleanEmail,
              subject: 'Reset your Dellics Account Password',
              html: buildConsultResetPasswordHtml({ name: user.name, resetUrl }),
            }),
          });
        } catch (err: any) {
          this.logger.error(`Resend password reset dispatch error: ${err.message}`);
        }
      } else if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(`=================================================================`);
        this.logger.warn(`[LOCAL DEV ONLY - PASSWORD RESET LINK GENERATED]`);
        this.logger.warn(`To: ${cleanEmail}`);
        this.logger.warn(`Reset URL: ${resetUrl}`);
        this.logger.warn(`=================================================================`);
      }
    }

    return {
      success: true,
      message: 'If an account exists for this email, a reset link has been sent.',
      ...(process.env.NODE_ENV !== 'production' && debugResetUrl ? { debugResetUrl } : {}),
    };
  }

  async studentResetPassword(dto: StudentResetPasswordDto) {
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    if (!cleanEmail || !dto.token || !dto.password) {
      throw new BadRequestException('Email, reset token, and new password are required.');
    }

    const policy = validatePasswordPolicy(dto.password);
    if (!policy.isValid) {
      throw new BadRequestException(policy.errors[0] || 'Password does not meet requirements.');
    }

    const tokenHash = hashToken(dto.token.trim());
    const tokenRecord = await this.prisma.passwordResetToken.findFirst({
      where: {
        email: cleanEmail,
        token_hash: tokenHash,
        used_at: null,
      },
      include: { user: true },
    });

    if (!tokenRecord) {
      throw new BadRequestException('Invalid or expired password reset link. Please request a new recovery link.');
    }

    if (new Date() > new Date(tokenRecord.expires_at)) {
      await this.prisma.passwordResetToken.update({
        where: { id: tokenRecord.id },
        data: { used_at: new Date() },
      });
      throw new BadRequestException('This password reset link has expired. Please request a new link.');
    }

    const newPasswordHash = hashPassword(dto.password);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: tokenRecord.user_id },
        data: { password_hash: newPasswordHash },
      });
      await tx.passwordResetToken.update({
        where: { id: tokenRecord.id },
        data: { used_at: new Date() },
      });
    });

    try {
      await this.prisma.$executeRawUnsafe(`
        UPDATE auth.users
        SET updated_at = NOW()
        WHERE id = '${tokenRecord.user_id}'::uuid;
      `);
    } catch { }

    return {
      success: true,
      message: 'Password updated successfully. You can now log in with your new password.',
    };
  }

  async saveOnboarding(dto: StudentOnboardingDto) {
    const cleanEmail = (dto.email || '').trim().toLowerCase();
    const profile = dto.profile || {};

    if (!cleanEmail) {
      throw new BadRequestException('Email is required.');
    }

    let user = await this.prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    const fullName = `${profile.firstName || ''} ${profile.lastName || ''}`.trim() || user?.name || 'Student';

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          id: crypto.randomUUID(),
          email: cleanEmail,
          name: fullName,
          phone: profile.phone || null,
          role: Role.USER, // Requirement 1: Keep role "USER"
          student_profile: profile,
          onboarding_completed: true,
        },
      });
    } else {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          name: fullName,
          phone: profile.phone || user.phone,
          student_profile: profile,
          onboarding_completed: true,
        },
      });
    }

    // Create or link StudyApplication
    const destination = profile.preferredDestination || 'International';
    const course = profile.preferredFieldOfStudy || profile.currentProgramme || 'Undergraduate Study';
    const intake = profile.intendedIntake || 'Fall 2026';

    let application = await this.prisma.studyApplication.findFirst({
      where: { applicant_email: cleanEmail },
      include: { documents: true, tests: true, notes: true },
    });

    if (!application) {
      application = await this.prisma.studyApplication.create({
        data: {
          id: crypto.randomUUID(),
          user_id: user.id,
          applicant_name: fullName,
          applicant_email: cleanEmail,
          applicant_phone: profile.phone || null,
          city: profile.city || null,
          destination,
          course,
          intake,
          stage: StudyApplicationStage.INITIAL_CONSULTATION,
          journey_stage: 'COUNSELLING',
          stage_entered_at: new Date(),
          source: 'WEBSITE',
          status: StudyApplicationStatus.IN_PROGRESS,
        },
        include: { documents: true, tests: true, notes: true },
      });
    } else {
      application = await this.prisma.studyApplication.update({
        where: { id: application.id },
        data: {
          user_id: user.id,
          applicant_name: fullName,
          applicant_phone: profile.phone || application.applicant_phone,
          city: profile.city || application.city,
          destination,
          course,
          intake,
        },
        include: { documents: true, tests: true, notes: true },
      });
    }

    // Auto-create initial tests if specified in profile
    if (Array.isArray(profile.standardisedTests) && profile.standardisedTests.length > 0) {
      for (const testName of profile.standardisedTests) {
        const existingTest = await this.prisma.studyTest.findFirst({
          where: { study_application_id: application.id, test_type: testName },
        });
        if (!existingTest) {
          await this.prisma.studyTest.create({
            data: {
              study_application_id: application.id,
              test_type: testName,
              status: StudyTestStatus.PREP_ARRANGED,
            },
          });
        }
      }
    }

    return {
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        profile: user.student_profile,
        profileCompleted: true,
      },
      application,
    };
  }

  // ==========================================
  // STUDENT PORTAL DATA & DOCUMENTS
  // ==========================================

  async getStudentPortalData(email: string) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: cleanEmail },
      include: {
        study_applications: {
          include: {
            documents: true,
            tests: true,
            notes: { orderBy: { created_at: 'desc' } },
          },
          orderBy: { updated_at: 'desc' },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Student account not found.');
    }

    // Also fetch consultation requests for this email
    const consultations = await this.prisma.consultationRequest.findMany({
      where: { email: cleanEmail },
      include: { consultant: true },
      orderBy: { created_at: 'desc' },
    });

    return {
      success: true,
      profile: user.student_profile,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        onboardingCompleted: user.onboarding_completed,
      },
      applications: user.study_applications,
      consultations,
    };
  }

  async uploadStudentDocument(
    applicationId: string,
    email: string,
    docData: { name: string; file_url: string; size_bytes?: number; mime_type?: string },
  ) {
    const cleanEmail = (email || '').trim().toLowerCase();
    // Security check: ensure student owns this application
    const app = await this.prisma.studyApplication.findUnique({
      where: { id: applicationId },
    });

    if (!app || app.applicant_email.toLowerCase() !== cleanEmail) {
      throw new UnauthorizedException('Access denied: You can only upload documents for your own application.');
    }

    const docId = crypto.randomUUID();
    const storagePath = `${cleanEmail}/${docId}_${docData.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

    // Upload raw bytes to Supabase Storage private bucket 'consult-documents'
    try {
      const buffer = Buffer.from(docData.file_url.split(',')[1] || docData.file_url, 'base64');
      await this.prisma.$executeRawUnsafe(`
        INSERT INTO storage.objects (id, bucket_id, name, owner_id, metadata)
        VALUES (
          $1::uuid,
          'consult-documents',
          $2,
          $3,
          $4::jsonb
        )
        ON CONFLICT (bucket_id, name) DO UPDATE
        SET metadata = $4::jsonb, updated_at = NOW();
      `, crypto.randomUUID(), storagePath, app.user_id || cleanEmail, JSON.stringify({
        mimetype: docData.mime_type || 'application/pdf',
        size: docData.size_bytes || buffer.length,
      }));
    } catch (storageErr: any) {
      this.logger.warn(`Storage object insert warning: ${storageErr.message}`);
    }

    const doc = await this.prisma.studyDocument.create({
      data: {
        id: docId,
        study_application_id: applicationId,
        name: docData.name,
        file_url: storagePath,
        size_bytes: docData.size_bytes || null,
        mime_type: docData.mime_type || null,
        status: StudyDocumentStatus.PENDING,
      },
    });

    return { success: true, document: doc };
  }

  async deleteStudentDocument(docId: string, email: string) {
    const cleanEmail = (email || '').trim().toLowerCase();
    const doc = await this.prisma.studyDocument.findUnique({
      where: { id: docId },
      include: { study_application: true },
    });

    if (!doc || doc.study_application.applicant_email.toLowerCase() !== cleanEmail) {
      throw new UnauthorizedException('Access denied: You can only delete your own documents.');
    }

    try {
      await this.prisma.$executeRawUnsafe(`
        DELETE FROM storage.objects 
        WHERE bucket_id = 'consult-documents' AND name = $1;
      `, doc.file_url);
    } catch (e: any) {
      this.logger.warn(`Storage object delete warning: ${e.message}`);
    }

    await this.prisma.studyDocument.delete({ where: { id: docId } });
    return { success: true, message: 'Document deleted successfully.' };
  }

  async getDocumentSignedUrl(docId: string, email?: string, isAdmin: boolean = false) {
    const doc = await this.prisma.studyDocument.findUnique({
      where: { id: docId },
      include: { study_application: true },
    });

    if (!doc) {
      throw new NotFoundException('Document not found.');
    }

    if (!isAdmin) {
      const cleanEmail = (email || '').trim().toLowerCase();
      if (!cleanEmail || doc.study_application.applicant_email.toLowerCase() !== cleanEmail) {
        throw new UnauthorizedException('Access denied: You cannot view this document.');
      }
    }

    // Generate signed URL (expires in 1 hour)
    const signedUrl = await this.getStorageSignedUrl(doc.file_url, 3600);
    if (!signedUrl) {
      throw new NotFoundException('Document file is not available in storage.');
    }
    const expiresAt = new Date(Date.now() + 3600 * 1000).toISOString();

    return {
      success: true,
      url: signedUrl,
      expiresAt,
      name: doc.name,
      status: doc.status,
    };
  }

  // ==========================================
  // ADMIN STUDY APPLICATION CRM
  // ==========================================

  async getAllApplications(search?: string, stage?: string, consultantEmail?: string) {
    const where: any = {};
    if (search) {
      where.OR = [
        { applicant_name: { contains: search, mode: 'insensitive' } },
        { applicant_email: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (stage && stage !== 'all') {
      where.OR = [
        ...(where.OR || []),
        { journey_stage: stage },
        { stage },
      ];
    }

    if (consultantEmail) {
      // Find consultation requests or directly assigned student cases for this consultant
      const assignedConsultations = await this.prisma.consultationRequest.findMany({
        where: {
          OR: [
            { consultant: { email: { equals: consultantEmail, mode: 'insensitive' } } },
            { assigned_consultant: { path: ['email'], equals: consultantEmail } },
          ],
        },
        select: { email: true },
      });
      const assignedEmails = assignedConsultations.map(c => c.email.toLowerCase());
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { applicant_email: { in: assignedEmails } },
            { assigned_consultant_name: { contains: consultantEmail, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const applications = await this.prisma.studyApplication.findMany({
      where,
      orderBy: { updated_at: 'desc' },
      include: {
        documents: true,
        tests: true,
        notes: { orderBy: { created_at: 'desc' } },
        stage_history: { orderBy: { created_at: 'desc' } },
        visa_cases: { select: { id: true, stage: true, status: true }, take: 1 },
        user: { select: { student_profile: true } },
      },
    });

    const nowMs = Date.now();
    const enriched = applications.map((app) => {
      const enteredAt = app.stage_entered_at || app.updated_at || app.created_at;
      const daysInStage = Math.max(0, Math.floor((nowMs - new Date(enteredAt).getTime()) / 86400000));
      const daysSinceUpdate = Math.max(0, Math.floor((nowMs - new Date(app.updated_at).getTime()) / 86400000));
      const isTerminal = app.journey_stage === 'ENROLLED' || app.journey_stage === 'CLOSED';
      const missingDocs = app.documents.length === 0 || app.documents.some((d) => d.status === 'REJECTED');
      const stale = daysSinceUpdate >= 14;
      const needsAttention = !isTerminal && (stale || missingDocs);
      const reasons: string[] = [];
      if (stale) reasons.push(`No update in ${daysSinceUpdate}d`);
      if (app.documents.length === 0) reasons.push('No documents uploaded');
      else if (app.documents.some((d) => d.status === 'REJECTED')) reasons.push('Rejected document');

      return {
        ...app,
        daysInStage,
        needsAttention,
        needsAttentionReason: reasons.join(' · '),
        linkedVisaCaseId: app.visa_cases?.[0]?.id || null,
        sourceLabel: app.source === 'MANUAL' ? `Manual — added by ${app.created_by || 'Staff'}` : 'Website',
      };
    });

    return {
      status: 'success',
      data: enriched,
    };
  }

  private mapJourneyToLegacy(journeyStage: string): {
    stage: StudyApplicationStage;
    status: StudyApplicationStatus;
  } {
    switch (journeyStage) {
      case 'COLLECTING_DOCUMENTS':
        return { stage: StudyApplicationStage.DOCUMENT_COLLATION, status: StudyApplicationStatus.IN_PROGRESS };
      case 'APPLICATION_SUBMITTED':
        return { stage: StudyApplicationStage.UNIVERSITY_SUBMISSION, status: StudyApplicationStatus.IN_PROGRESS };
      case 'OFFER_RECEIVED':
        return { stage: StudyApplicationStage.OFFER_RECEIVED, status: StudyApplicationStatus.IN_PROGRESS };
      case 'VISA_PROCESSING':
        return { stage: StudyApplicationStage.VISA_APPLICATION, status: StudyApplicationStatus.IN_PROGRESS };
      case 'ENROLLED':
        return { stage: StudyApplicationStage.COMPLETED, status: StudyApplicationStatus.COMPLETED };
      case 'CLOSED':
        return { stage: StudyApplicationStage.COMPLETED, status: StudyApplicationStatus.CANCELLED };
      case 'COUNSELLING':
      default:
        return { stage: StudyApplicationStage.INITIAL_CONSULTATION, status: StudyApplicationStatus.IN_PROGRESS };
    }
  }

  async updateJourneyStage(
    id: string,
    dto: {
      journeyStage?: string;
      notes?: string;
      assignedConsultantId?: string;
      assignedConsultantName?: string;
    },
    adminUser: any,
  ) {
    const validStages = [
      'COUNSELLING',
      'COLLECTING_DOCUMENTS',
      'APPLICATION_SUBMITTED',
      'OFFER_RECEIVED',
      'VISA_PROCESSING',
      'ENROLLED',
      'CLOSED',
    ];
    const existing = await this.prisma.studyApplication.findUnique({
      where: { id },
      include: { visa_cases: { take: 1 } },
    });
    if (!existing) throw new NotFoundException('Student case not found.');

    const nextStage = dto.journeyStage || existing.journey_stage;
    if (!validStages.includes(nextStage)) {
      throw new BadRequestException(`Invalid student journey stage: ${nextStage}`);
    }

    const stageChanged = nextStage !== existing.journey_stage;
    const legacy = this.mapJourneyToLegacy(nextStage);
    const actorName = adminUser?.name || adminUser?.email || 'Admin';

    const updated = await this.prisma.studyApplication.update({
      where: { id },
      data: {
        journey_stage: nextStage,
        stage: legacy.stage,
        status: legacy.status,
        ...(stageChanged ? { stage_entered_at: new Date() } : {}),
        ...(dto.assignedConsultantId !== undefined ? { assigned_consultant_id: dto.assignedConsultantId || null } : {}),
        ...(dto.assignedConsultantName !== undefined ? { assigned_consultant_name: dto.assignedConsultantName || null } : {}),
      },
      include: {
        documents: true,
        tests: true,
        notes: { orderBy: { created_at: 'desc' } },
        stage_history: { orderBy: { created_at: 'desc' } },
        visa_cases: { select: { id: true, stage: true, status: true }, take: 1 },
      },
    });

    if (stageChanged) {
      await this.prisma.studyStageHistory.create({
        data: {
          study_application_id: id,
          from_stage: existing.journey_stage,
          to_stage: nextStage,
          changed_by_id: adminUser?.id || null,
          changed_by_name: actorName,
          notes: dto.notes?.trim() || null,
        },
      });
    }

    let linkedVisaCaseId = updated.visa_cases?.[0]?.id || null;
    if (nextStage === 'VISA_PROCESSING' && !linkedVisaCaseId) {
      const visaCase = await this.prisma.visaCase.create({
        data: {
          case_number: `DT-VISA-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          study_application_id: id,
          user_id: existing.user_id,
          client_name: existing.applicant_name,
          client_email: existing.applicant_email,
          client_phone: existing.applicant_phone,
          destination_country: existing.destination,
          visa_type: 'Student',
          purpose: existing.course ? `Study: ${existing.course}` : 'Study Abroad',
          stage: 'ENQUIRY',
          source: 'CONSULT',
          created_by_id: adminUser?.id || null,
          created_by_name: actorName,
          assigned_staff_id: dto.assignedConsultantId || existing.assigned_consultant_id || null,
          assigned_staff_name: dto.assignedConsultantName || existing.assigned_consultant_name || null,
        },
      });
      linkedVisaCaseId = visaCase.id;
    }

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'STUDY_JOURNEY_STAGE_UPDATED',
      targetEmail: existing.applicant_email,
      details: {
        applicationId: id,
        fromStage: existing.journey_stage,
        toStage: nextStage,
        linkedVisaCaseId,
      },
    });

    if (dto.assignedConsultantName !== undefined && existing.applicant_email) {
      await this.prisma.leadPipeline.updateMany({
        where: { contact_email: { equals: existing.applicant_email, mode: 'insensitive' } },
        data: { assigned_agent: dto.assignedConsultantName?.trim() || null },
      });
    }

    return {
      status: 'success',
      data: {
        ...updated,
        linkedVisaCaseId,
      },
    };
  }

  async updateApplication(id: string, data: any) {
    const existing = await this.prisma.studyApplication.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Study application not found');

    const updated = await this.prisma.studyApplication.update({
      where: { id },
      data,
      include: { documents: true, tests: true, notes: { orderBy: { created_at: 'desc' } } },
    });
    return { status: 'success', data: updated };
  }

  async createDocument(applicationId: string, data: { name: string; file_url: string }) {
    const doc = await this.prisma.studyDocument.create({
      data: {
        study_application_id: applicationId,
        name: data.name,
        file_url: data.file_url,
      },
    });
    return { status: 'success', data: doc };
  }

  async updateDocumentStatus(id: string, docId: string, status: StudyDocumentStatus) {
    const doc = await this.prisma.studyDocument.update({
      where: { id: docId },
      data: { status },
    });
    return { status: 'success', data: doc };
  }

  async updateTestStatus(id: string, testId: string, data: { status?: StudyTestStatus; score?: string }) {
    const test = await this.prisma.studyTest.update({
      where: { id: testId },
      data,
    });
    return { status: 'success', data: test };
  }

  async addNote(applicationId: string, data: { author_name: string; text: string }) {
    const note = await this.prisma.studyNote.create({
      data: {
        study_application_id: applicationId,
        author_name: data.author_name,
        text: data.text,
      },
    });
    return { status: 'success', data: note };
  }

  async getMetrics() {
    const total = await this.prisma.studyApplication.count();
    const active = await this.prisma.studyApplication.count({ where: { status: 'IN_PROGRESS' } });
    const testsPending = await this.prisma.studyTest.count({ where: { status: { not: 'COMPLETED' } } });
    const submissions = await this.prisma.studyApplication.count({ where: { stage: 'UNIVERSITY_SUBMISSION' } });
    const visa = await this.prisma.studyApplication.count({ where: { stage: 'VISA_APPLICATION' } });

    // Real consultation bookings count for today
    const todayStr = new Date().toISOString().split('T')[0];
    const appointmentsToday = await this.prisma.consultationRequest.count({
      where: {
        preferred_date: {
          contains: todayStr,
        },
      },
    });

    return {
      total,
      active,
      testsPending,
      submissions,
      visa,
      appointments: appointmentsToday,
    };
  }

  // ==========================================
  // PAST QUESTIONS MODULE
  // ==========================================

  async getPastQuestions(exam?: string) {
    const where: any = { is_active: true };
    if (exam && exam !== 'all') {
      where.exam = { equals: exam, mode: 'insensitive' };
    }
    const items = await this.prisma.pastQuestion.findMany({
      where,
      orderBy: [{ year: 'desc' }, { created_at: 'desc' }],
    });

    const enriched = await Promise.all(
      items.map(async (item) => {
        let download_url = item.file_url;
        if (item.resource_type === 'PDF' && !item.file_url.startsWith('http://') && !item.file_url.startsWith('https://')) {
          download_url = await this.getStorageSignedUrl(item.file_url, 3600);
        }
        return {
          ...item,
          download_url,
        };
      }),
    );

    return {
      success: true,
      data: enriched,
    };
  }

  async getAllPastQuestionsAdmin(exam?: string) {
    const where: any = {};
    if (exam && exam !== 'all') {
      where.exam = { equals: exam, mode: 'insensitive' };
    }
    const items = await this.prisma.pastQuestion.findMany({
      where,
      orderBy: [{ year: 'desc' }, { created_at: 'desc' }],
    });

    const enriched = await Promise.all(
      items.map(async (item) => {
        let download_url = item.file_url;
        if (item.resource_type === 'PDF' && !item.file_url.startsWith('http://') && !item.file_url.startsWith('https://')) {
          download_url = await this.getStorageSignedUrl(item.file_url, 3600);
        }
        return {
          ...item,
          download_url,
        };
      }),
    );

    return {
      success: true,
      data: enriched,
    };
  }

  async createPastQuestion(dto: CreatePastQuestionDto) {
    if (!dto.exam || !dto.title || !dto.file_url) {
      throw new BadRequestException('Exam, title, and file/link are required.');
    }
    const created = await this.prisma.pastQuestion.create({
      data: {
        exam: dto.exam.trim(),
        title: dto.title.trim(),
        year: dto.year ? Number(dto.year) : null,
        file_url: dto.file_url.trim(),
        resource_type: dto.resource_type || 'PDF',
        is_active: dto.is_active !== undefined ? dto.is_active : true,
      },
    });
    return { success: true, data: created };
  }

  async uploadPastQuestionFile(file: any) {
    if (!file) throw new BadRequestException('File is required.');
    const sanitizedName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `past-questions/${Date.now()}_${sanitizedName}`;

    if (this.supabase) {
      try {
        await this.supabase.storage.from('consult-documents').upload(storagePath, file.buffer, {
          contentType: file.mimetype || 'application/pdf',
          upsert: true,
        });
      } catch (e: any) {
        this.logger.warn(`Supabase past question upload error: ${e.message}`);
      }
    }

    try {
      await this.prisma.$executeRawUnsafe(
        `INSERT INTO storage.objects (id, bucket_id, name, owner_id, metadata)
         VALUES ($1::uuid, 'consult-documents', $2, 'admin', $3::jsonb)
         ON CONFLICT (bucket_id, name) DO UPDATE SET metadata = $3::jsonb, updated_at = NOW();`,
        crypto.randomUUID(),
        storagePath,
        JSON.stringify({ mimetype: file.mimetype, size: file.size }),
      );
    } catch { }

    const signedUrl = await this.getStorageSignedUrl(storagePath, 3600);

    return {
      success: true,
      filePath: storagePath,
      fileName: file.originalname,
      signedUrl,
    };
  }

  async updatePastQuestion(id: string, dto: UpdatePastQuestionDto) {
    const existing = await this.prisma.pastQuestion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Past question not found.');

    const data: any = {};
    if (dto.exam !== undefined) data.exam = dto.exam.trim();
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.year !== undefined) data.year = dto.year ? Number(dto.year) : null;
    if (dto.file_url !== undefined) data.file_url = dto.file_url.trim();
    if (dto.resource_type !== undefined) data.resource_type = dto.resource_type;
    if (dto.is_active !== undefined) data.is_active = dto.is_active;

    const updated = await this.prisma.pastQuestion.update({
      where: { id },
      data,
    });
    return { success: true, data: updated };
  }

  async deletePastQuestion(id: string, adminUser?: any) {
    const existing = await this.prisma.pastQuestion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Past question not found.');

    if (existing.resource_type === 'PDF' && !existing.file_url.startsWith('http')) {
      await this.deleteStorageFile(existing.file_url);
    }

    await this.prisma.pastQuestion.delete({ where: { id } });
    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'PAST_QUESTION_DELETED',
      details: { id, title: existing.title, exam: existing.exam },
    });
    return { success: true };
  }

  // ==========================================
  // STUDENT TESTS MODULE
  // ==========================================

  async createStudentTest(applicationId: string, dto: CreateStudentTestDto) {
    if (!dto.test_type) {
      throw new BadRequestException('Test type is required.');
    }

    if (dto.email) {
      const app = await this.prisma.studyApplication.findUnique({ where: { id: applicationId } });
      if (!app || app.applicant_email.toLowerCase() !== dto.email.trim().toLowerCase()) {
        throw new UnauthorizedException('Not authorized to add test to this application.');
      }
    }

    const test = await this.prisma.studyTest.create({
      data: {
        study_application_id: applicationId,
        test_type: dto.test_type.trim(),
        status: (dto.status as StudyTestStatus) || StudyTestStatus.PREP_ARRANGED,
        test_date: dto.test_date ? new Date(dto.test_date) : null,
        score: dto.score ? dto.score.trim() : null,
        notes: dto.notes ? dto.notes.trim() : null,
      },
    });

    return { success: true, data: test };
  }

  async updateStudentTest(applicationId: string, testId: string, dto: UpdateStudentTestDto) {
    const test = await this.prisma.studyTest.findUnique({
      where: { id: testId },
      include: { study_application: true },
    });

    if (!test || test.study_application_id !== applicationId) {
      throw new NotFoundException('Test not found for this application.');
    }

    if (dto.email && test.study_application.applicant_email.toLowerCase() !== dto.email.trim().toLowerCase()) {
      throw new UnauthorizedException('Not authorized to update this test.');
    }

    const data: any = {};
    if (dto.test_type !== undefined) data.test_type = dto.test_type.trim();
    if (dto.status !== undefined) data.status = dto.status as StudyTestStatus;
    if (dto.test_date !== undefined) data.test_date = dto.test_date ? new Date(dto.test_date) : null;
    if (dto.score !== undefined) data.score = dto.score ? dto.score.trim() : null;
    if (dto.notes !== undefined) data.notes = dto.notes ? dto.notes.trim() : null;

    const updated = await this.prisma.studyTest.update({
      where: { id: testId },
      data,
    });

    return { success: true, data: updated };
  }

  async deleteStudentTest(applicationId: string, testId: string, email?: string) {
    const test = await this.prisma.studyTest.findUnique({
      where: { id: testId },
      include: { study_application: true },
    });

    if (!test || test.study_application_id !== applicationId) {
      throw new NotFoundException('Test not found for this application.');
    }

    if (email && test.study_application.applicant_email.toLowerCase() !== email.trim().toLowerCase()) {
      throw new UnauthorizedException('Not authorized to delete this test.');
    }

    await this.prisma.studyTest.delete({ where: { id: testId } });
    return { success: true };
  }

  // ==========================================
  // CLAIMS & EVIDENCE MANAGEMENT
  // ==========================================
  private getClaimsFilePath(): string {
    const dir = path.join(process.cwd(), 'data', 'consult');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return path.join(dir, 'consult-claims.json');
  }

  async getClaims() {
    try {
      const filePath = this.getClaimsFilePath();
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(raw);
      }
    } catch (err: any) {
      this.logger.warn(`Failed to read consult claims file: ${err.message}`);
    }

    // Default: claims are empty/unfilled until evidence is provided
    return {
      visaSuccessRate: '',
      visaSuccessEvidence: '',
      partnerUnisCount: '',
      partnerUnisEvidence: '',
      updatedAt: null,
    };
  }

  async updateClaims(dto: {
    visaSuccessRate?: string;
    visaSuccessEvidence?: string;
    partnerUnisCount?: string;
    partnerUnisEvidence?: string;
  }) {
    const filePath = this.getClaimsFilePath();
    const current = await this.getClaims();

    const updated = {
      ...current,
      visaSuccessRate: dto.visaSuccessRate !== undefined ? dto.visaSuccessRate.trim() : current.visaSuccessRate,
      visaSuccessEvidence: dto.visaSuccessEvidence !== undefined ? dto.visaSuccessEvidence.trim() : current.visaSuccessEvidence,
      partnerUnisCount: dto.partnerUnisCount !== undefined ? dto.partnerUnisCount.trim() : current.partnerUnisCount,
      partnerUnisEvidence: dto.partnerUnisEvidence !== undefined ? dto.partnerUnisEvidence.trim() : current.partnerUnisEvidence,
      updatedAt: new Date().toISOString(),
    };

    try {
      fs.writeFileSync(filePath, JSON.stringify(updated, null, 2), 'utf-8');
    } catch (err: any) {
      this.logger.error(`Failed to write consult claims file: ${err.message}`);
      throw new BadRequestException('Could not persist claims data.');
    }

    return { success: true, data: updated };
  }

  // ==========================================
  // OFFICIAL PARTNER UNIVERSITIES
  // ==========================================
  private getPartnersFilePath(): string {
    const dir = path.join(process.cwd(), 'data', 'consult');
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return path.join(dir, 'official-partners.json');
  }

  async getOfficialPartners() {
    try {
      const filePath = this.getPartnersFilePath();
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const list = JSON.parse(raw);
        return Array.isArray(list) ? list.filter((p: any) => p.isActive !== false) : [];
      }
    } catch (err: any) {
      this.logger.warn(`Failed to read official partners file: ${err.message}`);
    }
    return [];
  }

  async getOfficialPartnersAdmin() {
    try {
      const filePath = this.getPartnersFilePath();
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        const list = JSON.parse(raw);
        return Array.isArray(list) ? list : [];
      }
    } catch (err: any) {
      this.logger.warn(`Failed to read official partners file: ${err.message}`);
    }
    return [];
  }

  async createOfficialPartner(dto: {
    name: string;
    country: string;
    logoUrl?: string;
    websiteUrl?: string;
    partnershipTier?: string;
    accreditationNote?: string;
  }) {
    if (!dto.name?.trim() || !dto.country?.trim()) {
      throw new BadRequestException('Institution name and country are required.');
    }

    const partners = await this.getOfficialPartnersAdmin();
    const newPartner = {
      id: `partner_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      name: dto.name.trim(),
      country: dto.country.trim(),
      logoUrl: dto.logoUrl?.trim() || null,
      websiteUrl: dto.websiteUrl?.trim() || null,
      partnershipTier: dto.partnershipTier?.trim() || 'Official Representative',
      accreditationNote: dto.accreditationNote?.trim() || null,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    partners.push(newPartner);
    fs.writeFileSync(this.getPartnersFilePath(), JSON.stringify(partners, null, 2), 'utf-8');
    return { success: true, data: newPartner };
  }

  async updateOfficialPartner(id: string, dto: any) {
    const partners = await this.getOfficialPartnersAdmin();
    const idx = partners.findIndex((p: any) => p.id === id);
    if (idx === -1) {
      throw new NotFoundException('Partner university not found.');
    }

    partners[idx] = {
      ...partners[idx],
      ...dto,
      updatedAt: new Date().toISOString(),
    };

    fs.writeFileSync(this.getPartnersFilePath(), JSON.stringify(partners, null, 2), 'utf-8');
    return { success: true, data: partners[idx] };
  }

  async deleteOfficialPartner(id: string) {
    const partners = await this.getOfficialPartnersAdmin();
    const filtered = partners.filter((p: any) => p.id !== id);
    if (filtered.length === partners.length) {
      throw new NotFoundException('Partner university not found.');
    }

    fs.writeFileSync(this.getPartnersFilePath(), JSON.stringify(filtered, null, 2), 'utf-8');
    return { success: true };
  }

  async createManualStudent(dto: any, adminUser: any) {
    if (!dto.name?.trim()) {
      throw new BadRequestException('Student name is required.');
    }
    const cleanEmail = dto.email?.trim().toLowerCase();
    if (!cleanEmail) {
      throw new BadRequestException('Student email is required.');
    }
    const existing = await this.prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      throw new BadRequestException(
        `A student/customer with email ${cleanEmail} already exists (${existing.name}).`,
      );
    }

    const adminName = adminUser?.name || adminUser?.email || 'Staff';
    const parts = dto.name.trim().split(/\s+/);
    const firstName = parts[0] || dto.name.trim();
    const lastName = parts.slice(1).join(' ') || '';

    const profileData = {
      firstName,
      lastName,
      email: cleanEmail,
      phone: dto.phone?.trim() || null,
      dateOfBirth: dto.dateOfBirth || null,
      school: dto.school?.trim() || null,
      studyLevel: dto.studyLevel?.trim() || null,
      destination: dto.destination?.trim() || null,
      course: dto.course?.trim() || null,
      intake: dto.intake?.trim() || null,
      isUnder18: Boolean(dto.isUnder18),
      parentName: dto.guardianName?.trim() || null,
      parentEmail: dto.guardianEmail?.trim() || null,
      parentPhone: dto.guardianPhone?.trim() || null,
      notes: dto.notes?.trim() || null,
      documents: Array.isArray(dto.attachments) ? dto.attachments : [],
      source: 'MANUAL',
      createdByName: adminName,
      isVerified: true,
      isCompleted: true,
    };

    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email: cleanEmail,
        phone: dto.phone?.trim() || null,
        date_of_birth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
        password_hash: null,
        has_portal_login: false,
        role: 'USER',
        crm_source: 'MANUAL',
        crm_created_by: adminName,
        crm_notes: dto.notes?.trim() || null,
        crm_attachments: Array.isArray(dto.attachments) ? dto.attachments : [],
        student_profile: profileData as any,
      },
    });

    let application: any = null;
    if (dto.destination?.trim()) {
      application = await this.prisma.studyApplication.create({
        data: {
          user_id: user.id,
          applicant_name: user.name,
          applicant_email: user.email,
          applicant_phone: user.phone,
          destination: dto.destination.trim(),
          course: dto.course?.trim() || null,
          intake: dto.intake?.trim() || 'Upcoming Intake',
          stage: 'INITIAL_CONSULTATION',
          journey_stage: 'COUNSELLING',
          stage_entered_at: new Date(),
          source: 'MANUAL',
          created_by: adminName,
          status: 'IN_PROGRESS',
        },
      });
    }

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CONSULT_STUDENT_CREATED_MANUAL',
      targetEmail: user.email,
      details: { userId: user.id, applicationId: application?.id, destination: dto.destination },
    });

    return {
      status: 'success',
      data: {
        user,
        application,
        sourceLabel: `Manual — added by ${adminName}`,
      },
    };
  }

  async createManualApplication(dto: any, adminUser: any) {
    if (!dto.applicantName?.trim() || !dto.applicantEmail?.trim() || !dto.destination?.trim()) {
      throw new BadRequestException('Student name, email, and destination are required.');
    }
    const cleanEmail = dto.applicantEmail.trim().toLowerCase();
    const adminName = adminUser?.name || adminUser?.email || 'Staff';

    let user = await this.prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          name: dto.applicantName.trim(),
          email: cleanEmail,
          phone: dto.applicantPhone?.trim() || null,
          password_hash: null,
          has_portal_login: false,
          role: 'USER',
          crm_source: 'MANUAL',
          crm_created_by: adminName,
        },
      });
    }

    const journeyStage = dto.journeyStage || 'COUNSELLING';
    const legacy = this.mapJourneyToLegacy(journeyStage);

    const app = await this.prisma.studyApplication.create({
      data: {
        user_id: user.id,
        applicant_name: dto.applicantName.trim(),
        applicant_email: cleanEmail,
        applicant_phone: dto.applicantPhone?.trim() || user.phone,
        destination: dto.destination.trim(),
        course: dto.course?.trim() || null,
        intake: dto.intake?.trim() || 'Upcoming Intake',
        stage: legacy.stage,
        journey_stage: journeyStage,
        stage_entered_at: new Date(),
        assigned_consultant_id: dto.assignedConsultantId || null,
        assigned_consultant_name: dto.assignedConsultantName?.trim() || null,
        source: 'MANUAL',
        created_by: adminName,
        status: legacy.status,
      },
    });

    await this.prisma.studyStageHistory.create({
      data: {
        study_application_id: app.id,
        from_stage: null,
        to_stage: journeyStage,
        changed_by_id: adminUser?.id || null,
        changed_by_name: adminName,
        notes: 'Manual student case created',
      },
    });

    if (dto.notes?.trim()) {
      await this.prisma.studyNote.create({
        data: {
          study_application_id: app.id,
          author_name: adminName,
          text: `${dto.notes.trim()} [Manual — added by ${adminName}]`,
        },
      });
    }

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CONSULT_APPLICATION_CREATED_MANUAL',
      targetEmail: cleanEmail,
      details: { applicationId: app.id, destination: app.destination, course: app.course },
    });

    return {
      status: 'success',
      data: { ...app, sourceLabel: `Manual — added by ${adminName}` },
    };
  }

  async deleteStudent(userId: string, adminUser: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        trips: { include: { bookings: { include: { payments: true } } } },
        tourBookings: true,
        ota_bookings: true,
        study_applications: { include: { documents: true } },
      },
    });
    if (!user) throw new NotFoundException('Student not found.');
    if (user.role === 'ADMIN') throw new BadRequestException('Cannot delete an admin user.');

    const bookingCount =
      user.trips.reduce((s, t) => s + t.bookings.length, 0) +
      user.tourBookings.length +
      user.ota_bookings.length;
    const paymentCount = user.trips.reduce(
      (s, t) => s + t.bookings.reduce((ps, b) => ps + b.payments.length, 0),
      0,
    );
    const [invoiceCount, receiptCount] = await Promise.all([
      this.prisma.manualInvoice.count({ where: { customer_id: userId } }),
      this.prisma.standaloneReceipt.count({ where: { customer_id: userId } }),
    ]);

    if (bookingCount > 0 || paymentCount > 0 || invoiceCount > 0 || receiptCount > 0) {
      throw new BadRequestException(
        `Cannot delete student because they have linked records (${bookingCount} booking(s), ${invoiceCount} invoice(s), ${receiptCount} receipt(s), ${paymentCount} payment(s)). Delete or void those first, or deactivate instead.`,
      );
    }

    for (const app of user.study_applications) {
      for (const doc of app.documents) {
        await this.deleteStorageFile(doc.file_url);
      }
      await this.prisma.studyDocument.deleteMany({ where: { study_application_id: app.id } });
      await this.prisma.studyTest.deleteMany({ where: { study_application_id: app.id } });
      await this.prisma.studyNote.deleteMany({ where: { study_application_id: app.id } });
    }
    await this.prisma.studyApplication.deleteMany({ where: { user_id: userId } });
    await this.prisma.passwordResetToken.deleteMany({ where: { user_id: userId } });
    await this.prisma.customerInteraction.deleteMany({ where: { user_id: userId } });
    await this.prisma.leadPipeline.deleteMany({ where: { user_id: userId } });
    await this.prisma.user.delete({ where: { id: userId } });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CONSULT_STUDENT_DELETED',
      targetEmail: user.email,
      details: { userId, name: user.name, applicationsDeleted: user.study_applications.length },
    });

    return { status: 'success', message: 'Student deleted permanently.' };
  }

  async deleteApplication(id: string, adminUser: any) {
    const app = await this.prisma.studyApplication.findUnique({
      where: { id },
      include: { documents: true },
    });
    if (!app) throw new NotFoundException('Application not found.');

    for (const doc of app.documents) {
      await this.deleteStorageFile(doc.file_url);
    }
    await this.prisma.studyDocument.deleteMany({ where: { study_application_id: id } });
    await this.prisma.studyTest.deleteMany({ where: { study_application_id: id } });
    await this.prisma.studyNote.deleteMany({ where: { study_application_id: id } });
    await this.prisma.studyApplication.delete({ where: { id } });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CONSULT_APPLICATION_DELETED',
      targetEmail: app.applicant_email,
      details: { applicationId: id, applicantName: app.applicant_name, destination: app.destination },
    });

    return { status: 'success', message: 'Application deleted permanently.' };
  }

  async adminDeleteDocument(docId: string, adminUser: any) {
    const doc = await this.prisma.studyDocument.findUnique({
      where: { id: docId },
      include: { study_application: true },
    });
    if (!doc) throw new NotFoundException('Document not found.');
    await this.deleteStorageFile(doc.file_url);
    await this.prisma.studyDocument.delete({ where: { id: docId } });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'CONSULT_DOCUMENT_DELETED',
      targetEmail: doc.study_application?.applicant_email,
      details: { docId, docName: doc.name, applicationId: doc.study_application_id },
    });

    return { status: 'success', message: 'Document deleted permanently.' };
  }
}
