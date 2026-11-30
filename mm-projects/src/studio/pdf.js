// A small PDF writer (no outside code), shared with the MM Projects admin dashboard. Draws text in the built-in Helvetica
// fonts, filled/outlined boxes, lines and JPEG images on A4 pages.
// Coordinates are in points from the TOP-LEFT of the page.
import { HELVETICA, HELVETICA_BOLD } from './pdf-metrics.js';

export const A4 = { width: 595.28, height: 841.89 };

// Windows-1252 bytes for the characters that differ from Latin-1.
const CP1252 = { 0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94,
  0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f };
const FALLBACK = { 0x2212: '-', 0x00a0: ' ', 0x2010: '-', 0x2011: '-', 0x2032: "'", 0x2033: '"' };

/** Converts text to Windows-1252 codes (unknown characters become "?"). */
export function toCodes(text) {
  const out = [];
  for (const ch of String(text ?? '').normalize('NFC')) {
    let c = ch.codePointAt(0);
    if (FALLBACK[c] && FALLBACK[c].codePointAt(0) !== c) c = FALLBACK[c].codePointAt(0);
    if (c === 9) c = 32;
    if (c >= 32 && c <= 126) out.push(c);
    else if (c >= 0xa0 && c <= 0xff) out.push(c);
    else if (CP1252[c]) out.push(CP1252[c]);
    else if (c >= 32) out.push(63);
  }
  return out;
}

/** Width of text in points. */
export function measure(text, size, bold = false, spacing = 0) {
  const table = bold ? HELVETICA_BOLD : HELVETICA;
  const codes = toCodes(text);
  let w = 0;
  for (const c of codes) w += table[c - 32] || 0;
  return (w * size) / 1000 + spacing * Math.max(0, codes.length - 1);
}

/** Splits text into lines no wider than `width` (keeps existing line breaks). */
export function wrap(text, width, size, bold = false) {
  const lines = [];
  for (const para of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const words = para.split(/ +/).filter((x) => x !== '');
    if (!words.length) { lines.push(''); continue; }
    let line = '';
    for (let word of words) {
      // Break very long words (e.g. links)
      while (measure(word, size, bold) > width) {
        let cut = word.length - 1;
        while (cut > 1 && measure(word.slice(0, cut), size, bold) > width) cut -= 1;
        if (line) { lines.push(line); line = ''; }
        lines.push(word.slice(0, cut)); word = word.slice(cut);
      }
      const next = line ? `${line} ${word}` : word;
      if (measure(next, size, bold) <= width) line = next;
      else { lines.push(line); line = word; }
    }
    lines.push(line);
  }
  return lines;
}

const num = (n) => (Math.round(n * 100) / 100).toString();
function rgb(hex) {
  const h = String(hex || '#000000').replace('#', '');
  return [0, 2, 4].map((i) => num(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
}
function pdfString(codes) {
  let s = '(';
  for (const c of codes) {
    if (c === 40 || c === 41 || c === 92) s += `\\${String.fromCharCode(c)}`;
    else if (c < 32 || c > 126) s += `\\${c.toString(8).padStart(3, '0')}`;
    else s += String.fromCharCode(c);
  }
  return `${s})`;
}

/** Reads width/height from a JPEG file. */
export function jpegSize(bytes) {
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) { i += 1; continue; }
    const marker = bytes[i + 1];
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8], components: bytes[i + 9] };
    }
    i += 2 + len;
  }
  throw new Error('Not a JPEG image');
}

export class PdfDoc {
  constructor({ title = '', author = '' } = {}) {
    this.title = title; this.author = author;
    this.pages = []; this.images = [];
    this.addPage();
  }

  addPage() { this.page = { ops: [] }; this.pages.push(this.page); return this.page; }

  /** Registers a JPEG; returns a name to use with drawImage. */
  addJpeg(bytes) {
    const size = jpegSize(bytes);
    const name = `Im${this.images.length + 1}`;
    this.images.push({ name, bytes, ...size });
    return name;
  }

  y(top) { return A4.height - top; }

  text(str, x, top, { size = 10, bold = false, color = '#1b1f1c', align = 'left', spacing = 0 } = {}) {
    const codes = toCodes(str);
    if (!codes.length) return 0;
    const w = measure(str, size, bold, spacing);
    const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    this.page.ops.push(`BT /${bold ? 'F2' : 'F1'} ${num(size)} Tf ${num(spacing)} Tc ${rgb(color)} rg ${num(left)} ${num(this.y(top + size * 0.8))} Td ${pdfString(codes)} Tj ET`);
    return w;
  }

  rect(x, top, w, h, { fill = null, stroke = null, width = 0.75 } = {}) {
    const parts = [];
    if (fill) parts.push(`${rgb(fill)} rg`);
    if (stroke) parts.push(`${rgb(stroke)} RG ${num(width)} w`);
    parts.push(`${num(x)} ${num(this.y(top + h))} ${num(w)} ${num(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
    this.page.ops.push(`q ${parts.join(' ')} Q`);
  }

  line(x1, top1, x2, top2, { color = '#d5dad5', width = 0.75 } = {}) {
    this.page.ops.push(`q ${rgb(color)} RG ${num(width)} w ${num(x1)} ${num(this.y(top1))} m ${num(x2)} ${num(this.y(top2))} l S Q`);
  }

  drawImage(name, x, top, w, h) {
    this.page.ops.push(`q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(this.y(top + h))} cm /${name} Do Q`);
  }

  /** Returns the finished PDF as bytes. */
  output() {
    const chunks = []; const offsets = []; let length = 0;
    const enc = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i += 1) b[i] = s.charCodeAt(i) & 0xff; return b; };
    const push = (b) => { chunks.push(b); length += b.length; };
    const obj = (n, body, stream = null) => {
      offsets[n] = length;
      if (stream) { push(enc(`${n} 0 obj\n${body}\nstream\n`)); push(stream); push(enc('\nendstream\nendobj\n')); }
      else push(enc(`${n} 0 obj\n${body}\nendobj\n`));
    };
    push(enc('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));
    const fontObj = 3; const boldObj = 4; const infoObj = 5;
    let next = 6;
    const imageObjs = this.images.map((im) => ({ ...im, n: next++ }));
    const pageObjs = this.pages.map(() => { const p = next; next += 2; return p; });

    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${pageObjs.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjs.length} >>`);
    obj(fontObj, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj(boldObj, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    obj(infoObj, `<< /Title ${pdfString(toCodes(this.title))} /Author ${pdfString(toCodes(this.author))} /Producer (MM Projects Design Studio) >>`);
    for (const im of imageObjs) {
      const cs = im.components === 1 ? '/DeviceGray' : im.components === 4 ? '/DeviceCMYK' : '/DeviceRGB';
      obj(im.n, `<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>`, im.bytes);
    }
    const xobjects = imageObjs.length ? ` /XObject << ${imageObjs.map((im) => `/${im.name} ${im.n} 0 R`).join(' ')} >>` : '';
    this.pages.forEach((p, i) => {
      const n = pageObjs[i];
      const content = enc(p.ops.join('\n'));
      obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /Font << /F1 ${fontObj} 0 R /F2 ${boldObj} 0 R >>${xobjects} >> /Contents ${n + 1} 0 R >>`);
      obj(n + 1, `<< /Length ${content.length} >>`, content);
    });
    const xref = length;
    let table = `xref\n0 ${next}\n0000000000 65535 f \n`;
    for (let i = 1; i < next; i += 1) table += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    push(enc(`${table}trailer\n<< /Size ${next} /Root 1 0 R /Info ${infoObj} 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
    const out = new Uint8Array(length); let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }
}
