import { Logger } from '@nestjs/common';

export function getAdminPortalUrl(): string {
  const raw =
    process.env.ADMIN_URL ||
    process.env.NEXT_PUBLIC_ADMIN_URL ||
    process.env.FRONTEND_URL ||
    'https://admin.dellicstravels.com';
  return raw.trim().replace(/\/+$/, '');
}

export function getResendFromAddress(): string {
  return (
    process.env.RESEND_FROM_EMAIL?.trim() ||
    'Dellics Operations <support@dellicstravels.com>'
  );
}

export interface ResendAttachment {
  filename: string;
  content: string; // base64
}

export async function sendResendEmail(params: {
  to: string | string[];
  subject: string;
  html: string;
  attachments?: ResendAttachment[];
  logger?: Logger;
}): Promise<{ sent: boolean; status?: number; error?: string; id?: string }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const recipients = Array.isArray(params.to) ? params.to : [params.to];

  if (!apiKey) {
    params.logger?.warn(
      `RESEND_API_KEY is not configured; skipped sending "${params.subject}" to ${recipients.join(', ')}`,
    );
    return { sent: false, error: 'RESEND_API_KEY is not configured' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: getResendFromAddress(),
        to: recipients,
        subject: params.subject,
        html: params.html,
        ...(params.attachments && params.attachments.length > 0
          ? { attachments: params.attachments }
          : {}),
      }),
    });

    const bodyText = await res.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      // non-JSON response
    }

    if (!res.ok) {
      const errMsg = parsed?.message || bodyText || `HTTP ${res.status}`;
      params.logger?.error(
        `Resend API rejected "${params.subject}" to ${recipients.join(', ')} (${res.status}): ${errMsg}`,
      );
      return { sent: false, status: res.status, error: errMsg };
    }

    params.logger?.log(
      `Resend email sent "${params.subject}" to ${recipients.join(', ')} (id=${parsed?.id || 'ok'})`,
    );
    return { sent: true, status: res.status, id: parsed?.id };
  } catch (err: any) {
    const msg = err?.message || 'Network error calling Resend API';
    params.logger?.error(
      `Resend request failed for "${params.subject}" to ${recipients.join(', ')}: ${msg}`,
    );
    return { sent: false, error: msg };
  }
}
