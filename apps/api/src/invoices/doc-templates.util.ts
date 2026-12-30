import { DELLICS_SHARED } from '@dellics/config';
import { SimpleA4Pdf } from './pdf-builder.util';

export const DOC_NAVY = '#0A0060';
export const DOC_ORANGE = '#F4740D';
export const DOC_SLATE = '#334155';
export const DOC_MUTED = '#64748B';
export const DOC_BORDER = '#CBD5E1';
export const DOC_LIGHT_BG = '#F8FAFC';

export function getCompanyPaymentLines(): string[] {
  const pd = (DELLICS_SHARED as any).paymentDetails || {};
  const lines: string[] = [];
  const bankParts = [
    pd.bankName ? `Bank: ${pd.bankName}` : '',
    pd.bankBranch ? `Branch: ${pd.bankBranch}` : '',
    pd.accountName ? `Acct Name: ${pd.accountName}` : '',
    pd.accountNumber ? `Acct No: ${pd.accountNumber}` : '',
  ].filter(Boolean);
  if (bankParts.length > 0) lines.push(bankParts.join(' | '));

  const momoParts = [
    pd.momoNetwork ? `MoMo: ${pd.momoNetwork}` : '',
    pd.momoNumber ? `Number: ${pd.momoNumber}` : '',
  ].filter(Boolean);
  if (momoParts.length > 0) lines.push(momoParts.join(' | '));

  if (lines.length === 0) {
    return ['Payment details: contact Dellics Travels'];
  }
  return lines;
}

export function drawDellicsDocHeader(
  pdf: SimpleA4Pdf,
  logoBuf: Buffer | null,
  opts?: { subtitleLeft?: string; rightTopLabel?: string; accentHex?: string },
) {
  const accent = opts?.accentHex || DOC_ORANGE;
  pdf.rect(0, 0, 595.28, 88, DOC_NAVY);
  if (logoBuf) {
    pdf.jpegImage(logoBuf, 36, 16, 54, 54);
  }
  const textX = logoBuf ? 102 : 36;
  pdf.text('DELLICS TRAVELS', textX, 24, { size: 16, bold: true, color: '#FFFFFF' });
  pdf.text('See the World', textX, 45, { size: 10, italic: true, color: '#CBD5E1' });
  if (opts?.subtitleLeft) {
    pdf.text(opts.subtitleLeft, textX, 62, { size: 8, color: '#E2E8F0' });
  }

  const phonesPair =
    (DELLICS_SHARED.phones as any).displayPair ||
    `${DELLICS_SHARED.phones.primary} | ${DELLICS_SHARED.phones.visaCompliance}`;
  const shortAddr = (DELLICS_SHARED.hq as any).shortAddress || 'Tema Community 25, Accra, Ghana';
  const gpsCode = (DELLICS_SHARED.hq as any).gpsCode || 'GN-0490-2550';

  if (opts?.rightTopLabel) {
    pdf.text(opts.rightTopLabel, 300, 14, { size: 8, bold: true, color: accent, alignRightWidth: 260 });
  }
  pdf.text(phonesPair, 300, opts?.rightTopLabel ? 26 : 16, { size: 8.2, color: '#FFFFFF', alignRightWidth: 260 });
  pdf.text(DELLICS_SHARED.emails.travelsInfo, 300, opts?.rightTopLabel ? 38 : 29, {
    size: 8.2,
    color: '#FFFFFF',
    alignRightWidth: 260,
  });
  pdf.text('www.dellicstravels.com', 300, opts?.rightTopLabel ? 50 : 42, {
    size: 8.2,
    color: '#FFFFFF',
    alignRightWidth: 260,
  });
  pdf.text(shortAddr, 300, opts?.rightTopLabel ? 62 : 55, {
    size: 8.2,
    color: '#FFFFFF',
    alignRightWidth: 260,
  });
  pdf.text(`GPS: ${gpsCode}`, 300, opts?.rightTopLabel ? 74 : 68, {
    size: 8.2,
    color: '#FFFFFF',
    alignRightWidth: 260,
  });

  pdf.line(0, 89, 595.28, 89, accent, 2.5);
}

export function drawDellicsDocFooter(pdf: SimpleA4Pdf, rightLabel: string) {
  const phonesPair =
    (DELLICS_SHARED.phones as any).displayPair ||
    `${DELLICS_SHARED.phones.primary} / ${DELLICS_SHARED.phones.visaCompliance}`;
  const shortAddr = (DELLICS_SHARED.hq as any).shortAddress || 'Tema Community 25, Accra, Ghana';
  const gpsCode = (DELLICS_SHARED.hq as any).gpsCode || 'GN-0490-2550';

  pdf.line(36, 792, 559, 792, '#CBD5E1', 0.75);
  pdf.text('DELLICS TRAVELS | See the World', 36, 799, { size: 8, bold: true, color: DOC_NAVY });
  pdf.text(rightLabel, 330, 799, { size: 8, bold: true, color: DOC_MUTED, alignRightWidth: 229 });
  pdf.text(`${phonesPair} | ${DELLICS_SHARED.emails.travelsInfo}`, 36, 811, { size: 7.5, color: DOC_MUTED });
  pdf.text(`www.dellicstravels.com | ${shortAddr} | GPS: ${gpsCode}`, 36, 822, {
    size: 7.5,
    color: DOC_MUTED,
  });
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function intToWords(n: number): string {
  if (n === 0) return 'Zero';
  const chunk = (num: number): string => {
    const parts: string[] = [];
    if (num >= 100) {
      parts.push(`${ONES[Math.floor(num / 100)]} Hundred`);
      num %= 100;
    }
    if (num >= 20) {
      parts.push(TENS[Math.floor(num / 10)] + (num % 10 ? `-${ONES[num % 10]}` : ''));
    } else if (num > 0) {
      parts.push(ONES[num]);
    }
    return parts.join(' ');
  };

  const scales = ['', 'Thousand', 'Million', 'Billion'];
  let rem = Math.floor(Math.abs(n));
  let idx = 0;
  const out: string[] = [];
  while (rem > 0) {
    const c = rem % 1000;
    if (c > 0) {
      const w = chunk(c);
      out.unshift(scales[idx] ? `${w} ${scales[idx]}` : w);
    }
    rem = Math.floor(rem / 1000);
    idx++;
  }
  return out.join(' ');
}

export function amountToWords(amount: number, currency: string): string {
  const cur = (currency || 'GHS').toUpperCase();
  const names: Record<string, { major: string; minor: string }> = {
    GHS: { major: 'Ghana Cedis', minor: 'Pesewas' },
    USD: { major: 'US Dollars', minor: 'Cents' },
    GBP: { major: 'Pounds Sterling', minor: 'Pence' },
    EUR: { major: 'Euros', minor: 'Cents' },
  };
  const label = names[cur] || { major: cur, minor: 'Cents' };
  const cents = Math.round(Math.max(0, Number(amount || 0)) * 100);
  const whole = Math.floor(cents / 100);
  const frac = cents % 100;
  const main = `${intToWords(whole)} ${label.major}`;
  return frac > 0 ? `${main} and ${intToWords(frac)} ${label.minor} Only` : `${main} Only`;
}
