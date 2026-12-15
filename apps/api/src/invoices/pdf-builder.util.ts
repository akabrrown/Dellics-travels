function escapePdfText(text: string): string {
  return String(text || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function rgbFill(hex: string): string {
  const clean = hex.replace('#', '');
  const r = (parseInt(clean.slice(0, 2), 16) / 255).toFixed(3);
  const g = (parseInt(clean.slice(2, 4), 16) / 255).toFixed(3);
  const b = (parseInt(clean.slice(4, 6), 16) / 255).toFixed(3);
  return `${r} ${g} ${b} rg`;
}

function rgbStroke(hex: string): string {
  const clean = hex.replace('#', '');
  const r = (parseInt(clean.slice(0, 2), 16) / 255).toFixed(3);
  const g = (parseInt(clean.slice(2, 4), 16) / 255).toFixed(3);
  const b = (parseInt(clean.slice(4, 6), 16) / 255).toFixed(3);
  return `${r} ${g} ${b} RG`;
}

export class SimpleA4Pdf {
  private pages: string[][] = [[]];
  private readonly pageWidth = 595.28;
  private readonly pageHeight = 841.89;

  private get cur(): string[] {
    return this.pages[this.pages.length - 1];
  }

  addPage() {
    this.pages.push([]);
  }

  rect(x: number, topY: number, w: number, h: number, fillHex: string) {
    const y = this.pageHeight - topY - h;
    this.cur.push(`${rgbFill(fillHex)} ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }

  line(x1: number, topY1: number, x2: number, topY2: number, strokeHex: string, width = 0.75) {
    const y1 = this.pageHeight - topY1;
    const y2 = this.pageHeight - topY2;
    this.cur.push(
      `${width} w ${rgbStroke(strokeHex)} ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`,
    );
  }

  text(
    str: string,
    x: number,
    topY: number,
    opts?: { bold?: boolean; size?: number; color?: string; alignRightWidth?: number },
  ) {
    const size = opts?.size ?? 9;
    const font = opts?.bold ? 'F2' : 'F1';
    const color = opts?.color ?? '#0F172A';
    const clean = escapePdfText(str);
    let drawX = x;
    if (opts?.alignRightWidth) {
      const approxCharW = size * 0.52;
      const textW = clean.length * approxCharW;
      drawX = Math.max(x, x + opts.alignRightWidth - textW);
    }
    const y = this.pageHeight - topY - size;
    this.cur.push(
      `BT /${font} ${size} Tf ${rgbFill(color)} 1 0 0 1 ${drawX.toFixed(2)} ${y.toFixed(2)} Tm (${clean}) Tj ET`,
    );
  }

  wrapText(
    str: string,
    x: number,
    topY: number,
    maxChars: number,
    lineHeight: number,
    opts?: { bold?: boolean; size?: number; color?: string },
  ): number {
    const words = String(str || '').split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).trim().length > maxChars && current) {
        lines.push(current);
        current = w;
      } else {
        current = (current + ' ' + w).trim();
      }
    }
    if (current) lines.push(current);
    let y = topY;
    for (const ln of lines) {
      this.text(ln, x, y, opts);
      y += lineHeight;
    }
    return y;
  }

  toBuffer(): Buffer {
    const objects: string[] = [];
    const pageObjIds: number[] = [];

    // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold
    objects.push('<< /Type /Catalog /Pages 2 0 R >>');
    objects.push(''); // placeholder for Pages
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

    for (const cmds of this.pages) {
      const stream = cmds.join('\n');
      const contentId = objects.length + 1;
      objects.push(`<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream`);

      const pageId = objects.length + 1;
      objects.push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.pageWidth} ${this.pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
      );
      pageObjIds.push(pageId);
    }

    objects[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    for (let i = 0; i < objects.length; i++) {
      offsets.push(Buffer.byteLength(pdf, 'utf8'));
      pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }

    const xrefStart = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

    return Buffer.from(pdf, 'utf8');
  }
}
