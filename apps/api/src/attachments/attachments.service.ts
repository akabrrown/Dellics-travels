import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from '../roles/roles.service';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'application/pdf',
]);
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const PRIVATE_BUCKET = 'admin-private-attachments';

const ENTITY_VIEW_PERMS: Record<string, string[]> = {
  VISA_CASE: ['visa.view'],
  CUSTOMER: ['travelers.view'],
  LEAD: ['travelers.view'],
  INQUIRY: ['support.view'],
  BOOKING: ['bookings.view'],
  FINANCE: ['finance.view'],
  RECEIPT: ['invoices.view'],
  HR_DOCUMENT: ['hr.people.view', 'hr.operations.view'],
  HR_POLICY: ['hr.policies.view'],
  HR_CV: ['hr.hiring.view'],
};

const ENTITY_MANAGE_PERMS: Record<string, string[]> = {
  VISA_CASE: ['visa.manage'],
  CUSTOMER: ['travelers.manage'],
  LEAD: ['travelers.manage'],
  INQUIRY: ['support.reply'],
  BOOKING: ['bookings.manage'],
  FINANCE: ['finance.manage'],
  RECEIPT: ['invoices.manage', 'invoices.record_payment'],
  HR_DOCUMENT: ['hr.people.manage', 'hr.operations.manage'],
  HR_POLICY: ['hr.policies.manage'],
  HR_CV: ['hr.hiring.manage'],
};

@Injectable()
export class AttachmentsService {
  private readonly logger = new Logger(AttachmentsService.name);
  private supabase: SupabaseClient | null = null;
  private bucketEnsured = false;
  private readonly localDir = path.join(process.cwd(), 'private-uploads');

  constructor(
    private readonly prisma: PrismaService,
    private readonly rolesService: RolesService,
  ) {
    const url = process.env.SUPABASE_URL;
    const key =
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
    if (url && key) {
      try {
        this.supabase = createClient(url, key);
      } catch (err: any) {
        this.logger.warn(`Supabase client init failed: ${err?.message}`);
      }
    }
  }

  private getSigningSecret() {
    return (
      process.env.ADMIN_JWT_SECRET ||
      process.env.JWT_SECRET ||
      'dellics-private-attachment-local-key'
    );
  }

  private signLocalDownload(id: string, exp: number) {
    return crypto
      .createHmac('sha256', this.getSigningSecret())
      .update(`${id}:${exp}`)
      .digest('hex');
  }

  private async ensurePrivateBucket() {
    if (!this.supabase || this.bucketEnsured) return;
    try {
      const { data: buckets } = await this.supabase.storage.listBuckets();
      const exists = buckets?.some((b) => b.name === PRIVATE_BUCKET);
      if (!exists) {
        await this.supabase.storage.createBucket(PRIVATE_BUCKET, {
          public: false,
          fileSizeLimit: MAX_SIZE_BYTES,
        });
      }
      this.bucketEnsured = true;
    } catch (err: any) {
      this.logger.warn(`Could not verify Supabase private bucket: ${err?.message}`);
    }
  }

  private async assertPermission(
    adminUser: any,
    entityType: string,
    mode: 'view' | 'manage',
  ) {
    if (!adminUser) throw new ForbiddenException('Admin authentication required.');
    if (adminUser.roleId === 'master_admin' || adminUser.adminRoleId === 'master_admin') {
      return;
    }
    if (mode === 'view' && entityType === 'HR_POLICY') {
      return; // Any authenticated admin staff member can read published HR policies
    }
    const map = mode === 'view' ? ENTITY_VIEW_PERMS : ENTITY_MANAGE_PERMS;
    const allowed = map[entityType] || [];
    if (allowed.length === 0) {
      throw new ForbiddenException('Unsupported attachment entity type.');
    }
    const roleId = adminUser.roleId || adminUser.adminRoleId;
    for (const p of allowed) {
      if (await this.rolesService.hasPermission(roleId, p)) return;
    }
    throw new ForbiddenException('Insufficient permissions for this attachment.');
  }

  async uploadFile(
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    entityType: string,
    entityId: string,
    adminUser: any,
  ) {
    const cleanType = (entityType || '').trim().toUpperCase();
    await this.assertPermission(adminUser, cleanType, 'manage');

    if (!file) throw new BadRequestException('No file provided.');
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(
        'Unsupported file type. Allowed: PNG, JPG, WEBP, PDF.',
      );
    }
    if (file.size > MAX_SIZE_BYTES) {
      throw new BadRequestException('File too large. Maximum size is 5 MB.');
    }

    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${cleanType.toLowerCase()}/${entityId || 'draft'}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${safeName}`;

    let bucket = PRIVATE_BUCKET;
    const isProd = process.env.NODE_ENV === 'production';

    if (this.supabase) {
      await this.ensurePrivateBucket();
      const { error } = await this.supabase.storage
        .from(PRIVATE_BUCKET)
        .upload(storagePath, file.buffer, {
          contentType: file.mimetype,
          upsert: false,
        });
      if (error) {
        if (isProd) {
          this.logger.error(`Supabase private upload failed in production: ${error.message}`);
          throw new ServiceUnavailableException('File uploads are not available right now');
        }
        this.logger.warn(
          `Supabase private upload failed (${error.message}); using local private storage fallback.`,
        );
        bucket = 'local-private';
      }
    } else {
      if (isProd) {
        this.logger.error('Supabase env vars missing in production; blocking local disk upload.');
        throw new ServiceUnavailableException('File uploads are not available right now');
      }
      bucket = 'local-private';
    }

    if (bucket === 'local-private') {
      const fullPath = path.join(this.localDir, storagePath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, file.buffer);
    }

    const record = await this.prisma.privateAttachment.create({
      data: {
        entity_type: cleanType,
        entity_id: entityId || 'unassigned',
        file_name: file.originalname,
        mime_type: file.mimetype,
        size_bytes: file.size,
        storage_bucket: bucket,
        storage_path: storagePath,
        uploaded_by_id: adminUser?.id || null,
        uploaded_by_name: adminUser?.name || adminUser?.email || 'Admin',
      },
    });

    await this.rolesService.logAudit({
      actorId: adminUser?.id || 'system',
      actorEmail: adminUser?.email || 'admin',
      action: 'PRIVATE_ATTACHMENT_UPLOADED',
      details: {
        attachmentId: record.id,
        entityType: cleanType,
        entityId: record.entity_id,
        fileName: record.file_name,
        storageBucket: bucket,
      },
    });

    return {
      status: 'success',
      data: {
        id: record.id,
        name: record.file_name,
        mimeType: record.mime_type,
        sizeBytes: record.size_bytes,
        storageBucket: record.storage_bucket,
        createdAt: record.created_at,
      },
    };
  }

  async getSignedUrl(id: string, adminUser: any) {
    const att = await this.prisma.privateAttachment.findUnique({ where: { id } });
    if (!att) throw new NotFoundException('Attachment not found.');
    await this.assertPermission(adminUser, att.entity_type, 'view');

    const expiresInSeconds = 900; // 15 minutes

    if (att.storage_bucket !== 'local-private' && this.supabase) {
      const { data, error } = await this.supabase.storage
        .from(att.storage_bucket)
        .createSignedUrl(att.storage_path, expiresInSeconds);
      if (error || !data?.signedUrl) {
        throw new BadRequestException(
          error?.message || 'Unable to generate expiring download link.',
        );
      }
      return {
        status: 'success',
        data: {
          url: data.signedUrl,
          expiresInSeconds,
          fileName: att.file_name,
          mimeType: att.mime_type,
          isPrivateBucket: true,
        },
      };
    }

    const exp = Date.now() + expiresInSeconds * 1000;
    const sig = this.signLocalDownload(att.id, exp);
    const apiBase =
      process.env.API_PUBLIC_URL ||
      `http://127.0.0.1:${process.env.PORT || 3000}`;
    return {
      status: 'success',
      data: {
        url: `${apiBase}/attachments/download?id=${encodeURIComponent(att.id)}&exp=${exp}&sig=${sig}`,
        expiresInSeconds,
        fileName: att.file_name,
        mimeType: att.mime_type,
        isPrivateBucket: true,
      },
    };
  }

  async verifyAndReadLocalFile(id: string, expStr: string, sig: string) {
    const exp = Number(expStr);
    if (!id || !Number.isFinite(exp) || Date.now() > exp) {
      throw new ForbiddenException('Attachment link has expired.');
    }
    const expected = this.signLocalDownload(id, exp);
    if (
      !sig ||
      sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
    ) {
      throw new ForbiddenException('Invalid attachment signature.');
    }
    const att = await this.prisma.privateAttachment.findUnique({ where: { id } });
    if (!att) throw new NotFoundException('Attachment not found.');
    const fullPath = path.join(this.localDir, att.storage_path);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundException('Stored file not found.');
    }
    return {
      buffer: fs.readFileSync(fullPath),
      mimeType: att.mime_type,
      fileName: att.file_name,
    };
  }

  async deleteAttachments(ids: string[]) {
    const cleanIds = (ids || []).filter(Boolean);
    if (cleanIds.length === 0) return;
    const records = await this.prisma.privateAttachment.findMany({
      where: { id: { in: cleanIds } },
    });
    for (const att of records) {
      if (att.storage_bucket !== 'local-private' && this.supabase) {
        await this.supabase.storage
          .from(att.storage_bucket)
          .remove([att.storage_path])
          .catch(() => {});
      } else if (att.storage_bucket === 'local-private') {
        const fullPath = path.join(this.localDir, att.storage_path);
        if (fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      }
    }
    await this.prisma.privateAttachment.deleteMany({
      where: { id: { in: cleanIds } },
    });
  }
}
