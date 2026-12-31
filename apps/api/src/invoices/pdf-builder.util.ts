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

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = buf.readUInt16BE(i + 5);
      const width = buf.readUInt16BE(i + 7);
      return { width, height };
    }
    i += 2 + len;
  }
  return null;
}

interface EmbeddedImage {
  name: string;
  width: number;
  height: number;
  data: Buffer;
}

export class SimpleA4Pdf {
  private pages: string[][] = [[]];
  private images: EmbeddedImage[] = [];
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

  box(
    x: number,
    topY: number,
    w: number,
    h: number,
    opts: { fillHex?: string; strokeHex?: string; lineWidth?: number },
  ) {
    const y = this.pageHeight - topY - h;
    const lw = opts.lineWidth ?? 0.75;
    if (opts.fillHex && opts.strokeHex) {
      this.cur.push(
        `${lw} w ${rgbFill(opts.fillHex)} ${rgbStroke(opts.strokeHex)} ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B`,
      );
    } else if (opts.strokeHex) {
      this.cur.push(
        `${lw} w ${rgbStroke(opts.strokeHex)} ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`,
      );
    } else if (opts.fillHex) {
      this.rect(x, topY, w, h, opts.fillHex);
    }
  }

  line(x1: number, topY1: number, x2: number, topY2: number, strokeHex: string, width = 0.75) {
    const y1 = this.pageHeight - topY1;
    const y2 = this.pageHeight - topY2;
    this.cur.push(
      `${width} w ${rgbStroke(strokeHex)} ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`,
    );
  }

  jpegImage(buf: Buffer, x: number, topY: number, maxW: number, maxH: number) {
    const dims = parseJpegDimensions(buf);
    if (!dims || dims.width <= 0 || dims.height <= 0) return;

    const scale = Math.min(maxW / dims.width, maxH / dims.height);
    const drawW = dims.width * scale;
    const drawH = dims.height * scale;
    const y = this.pageHeight - topY - drawH;

    const name = `Im${this.images.length + 1}`;
    this.images.push({
      name,
      width: dims.width,
      height: dims.height,
      data: buf,
    });

    this.cur.push(
      `q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /${name} Do Q`,
    );
  }

  text(
    str: string,
    x: number,
    topY: number,
    opts?: { bold?: boolean; italic?: boolean; size?: number; color?: string; alignRightWidth?: number },
  ) {
    const size = opts?.size ?? 9;
    const font = opts?.italic ? 'F3' : opts?.bold ? 'F2' : 'F1';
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

  static splitLines(str: string, maxChars: number): string[] {
    const paragraphs = String(str || '').split(/\r?\n/);
    const lines: string[] = [];
    for (const para of paragraphs) {
      const words = para.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        if (paragraphs.length > 1) lines.push('');
        continue;
      }
      let current = '';
      for (const rawWord of words) {
        let w = rawWord;
        if (w.length > maxChars) {
          if (current) {
            lines.push(current);
            current = '';
          }
          while (w.length > maxChars) {
            lines.push(w.slice(0, maxChars));
            w = w.slice(maxChars);
          }
        }
        if ((current + ' ' + w).trim().length > maxChars && current) {
          lines.push(current);
          current = w;
        } else {
          current = (current + ' ' + w).trim();
        }
      }
      if (current) lines.push(current);
    }
    return lines;
  }

  wrapText(
    str: string,
    x: number,
    topY: number,
    maxChars: number,
    lineHeight: number,
    opts?: { bold?: boolean; size?: number; color?: string },
  ): number {
    const lines = SimpleA4Pdf.splitLines(str, maxChars);
    let y = topY;
    for (const ln of lines) {
      if (ln) this.text(ln, x, y, opts);
      y += lineHeight;
    }
    return y;
  }

  toBuffer(): Buffer {
    const objects: Buffer[] = [];
    const pageObjIds: number[] = [];

    // 1: Catalog, 2: Pages, 3: Helvetica, 4: Helvetica-Bold, 5: Helvetica-Oblique
    objects.push(Buffer.from('<< /Type /Catalog /Pages 2 0 R >>', 'utf8'));
    objects.push(Buffer.alloc(0)); // placeholder for Pages
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', 'utf8'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>', 'utf8'));
    objects.push(Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>', 'utf8'));

    // Image XObjects
    const xObjectEntries: string[] = [];
    for (const img of this.images) {
      const imgObjId = objects.length + 1;
      const header = Buffer.from(
        `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.data.length} >>\nstream\n`,
        'utf8',
      );
      const footer = Buffer.from('\nendstream', 'utf8');
      objects.push(Buffer.concat([header, img.data, footer]));
      xObjectEntries.push(`/${img.name} ${imgObjId} 0 R`);
    }

    const xObjectDict =
      xObjectEntries.length > 0 ? `/XObject << ${xObjectEntries.join(' ')} >>` : '';

    for (const cmds of this.pages) {
      const streamBuf = Buffer.from(cmds.join('\n'), 'utf8');
      const contentId = objects.length + 1;
      objects.push(
        Buffer.concat([
          Buffer.from(`<< /Length ${streamBuf.length} >>\nstream\n`, 'utf8'),
          streamBuf,
          Buffer.from('\nendstream', 'utf8'),
        ]),
      );

      const pageId = objects.length + 1;
      objects.push(
        Buffer.from(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.pageWidth} ${this.pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> ${xObjectDict} >> /Contents ${contentId} 0 R >>`,
          'utf8',
        ),
      );
      pageObjIds.push(pageId);
    }

    objects[1] = Buffer.from(
      `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`,
      'utf8',
    );

    const parts: Buffer[] = [Buffer.from('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n', 'latin1')];
    let byteLen = parts[0].length;
    const offsets: number[] = [0];

    for (let i = 0; i < objects.length; i++) {
      offsets.push(byteLen);
      const startBuf = Buffer.from(`${i + 1} 0 obj\n`, 'utf8');
      const endBuf = Buffer.from('\nendobj\n', 'utf8');
      parts.push(startBuf, objects[i], endBuf);
      byteLen += startBuf.length + objects[i].length + endBuf.length;
    }

    const xrefStart = byteLen;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
    parts.push(Buffer.from(xref, 'utf8'));

    return Buffer.concat(parts);
  }
}
