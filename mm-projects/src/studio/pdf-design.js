// Media Wall Studio: a branded PDF of the customer's design (picture, choices,
// things to check). Made in the browser; no prices, ever.
import { PdfDoc, A4, wrap } from './pdf.js';

const INK = '#1b1f1c';
const MUTED = '#646d66';
const SAGE = '#536253';
const LINE = '#dfe3de';

function dataUrlBytes(url) {
  const b64 = url.slice(url.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/** Builds the PDF. Returns its bytes. */
export function designPdf({ picture, summary, notes = [], reference = null, business = 'MM Projects', phone = '', site = '', date = new Date() }) {
  const doc = new PdfDoc({ title: 'Media wall design', author: business });
  const M = 42;
  const W = A4.width - M * 2;
  const when = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  // Header band
  doc.rect(0, 0, A4.width, 74, { fill: '#121513' });
  doc.text(business.toUpperCase(), M, 24, { size: 13, bold: true, color: '#f3f5f2', spacing: 1.2 });
  doc.text('DESIGN STUDIO', M, 43, { size: 8.5, bold: true, color: '#a9bba9', spacing: 1.6 });
  doc.text(when, A4.width - M, 26, { size: 9, color: '#c9cfca', align: 'right' });
  if (reference) doc.text(`Reference MW-${String(reference).padStart(4, '0')}`, A4.width - M, 42, { size: 9, color: '#c9cfca', align: 'right' });

  let y = 98;
  doc.text('Your media wall design', M, y, { size: 20, bold: true, color: INK });
  y += 30;

  if (picture) {
    const img = doc.addJpeg(dataUrlBytes(picture));
    const im = doc.images[doc.images.length - 1];
    const h = Math.round((W * im.height) / im.width);
    doc.rect(M - 0.5, y - 0.5, W + 1, h + 1, { stroke: LINE });
    doc.drawImage(img, M, y, W, h);
    y += h + 8;
    doc.text('Computer-generated picture for planning. Not a photograph of a finished wall.', M, y, { size: 7.5, color: MUTED });
    y += 22;
  }

  const ensure = (needed) => {
    if (y + needed > A4.height - 70) { footer(); doc.addPage(); y = 50; }
  };
  function footer() {
    const fy = A4.height - 46;
    doc.line(M, fy, A4.width - M, fy, { color: LINE });
    doc.text('This is a concept design to help plan your wall. It is not a quotation. Sizes, materials, electrics and prices are', M, fy + 10, { size: 7.5, color: MUTED });
    doc.text('confirmed after a free site survey. Suppliers and product availability are confirmed before any work is agreed.', M, fy + 20, { size: 7.5, color: MUTED });
    const contact = [phone, site].filter(Boolean).join('   ·   ');
    if (contact) doc.text(contact, A4.width - M, fy + 30, { size: 8, bold: true, color: SAGE, align: 'right' });
  }

  doc.text('WHAT YOU CHOSE', M, y, { size: 8.5, bold: true, color: SAGE, spacing: 1.4 });
  y += 16;
  const keyW = 120;
  for (const [k, v] of summary) {
    const lines = wrap(v, W - keyW, 9.5);
    ensure(lines.length * 13 + 8);
    doc.text(k, M, y, { size: 9.5, bold: true, color: INK });
    lines.forEach((l, i) => doc.text(l, M + keyW, y + i * 13, { size: 9.5, color: INK }));
    y += lines.length * 13 + 5;
    doc.line(M, y, A4.width - M, y, { color: LINE, width: 0.5 });
    y += 7;
  }

  if (notes.length) {
    y += 8;
    ensure(40);
    doc.text('WORTH CHECKING', M, y, { size: 8.5, bold: true, color: SAGE, spacing: 1.4 });
    y += 16;
    for (const n of notes) {
      const lines = wrap(n, W - 14, 9);
      ensure(lines.length * 12 + 6);
      doc.text('•', M, y, { size: 9, color: SAGE });
      lines.forEach((l, i) => doc.text(l, M + 14, y + i * 12, { size: 9, color: INK }));
      y += lines.length * 12 + 5;
    }
  }

  y += 14;
  ensure(60);
  doc.rect(M, y, W, 50, { fill: '#eef1ed' });
  doc.text('Next step: send us your design for a free, no-obligation quote.', M + 14, y + 13, { size: 10, bold: true, color: INK });
  doc.text(reference ? 'We have your design and will be in touch to arrange a free site survey.' : 'Use "Send my design" in the Design Studio, or call us and mention this design.', M + 14, y + 29, { size: 9, color: MUTED });
  footer();
  return doc.output();
}

/** Saves the PDF on the visitor's device (opens it on phones). */
export function savePdf(bytes, name = 'MM-Projects-media-wall-design.pdf') {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
