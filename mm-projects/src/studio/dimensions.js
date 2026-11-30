// Media Wall Studio: measurement lines and the selection outline, drawn over the preview.
import { layout, ITEM_TYPES } from './model.js';

const r1 = (n) => Math.round(n * 10) / 10;

function pill(x, y, text, { strong = false } = {}) {
  const w = text.length * 6.6 + 16;
  return `<g class="dim__pill${strong ? ' dim__pill--strong' : ''}" transform="translate(${r1(x - w / 2)} ${r1(y - 11)})"><rect width="${r1(w)}" height="22" rx="11"/><text x="${r1(w / 2)}" y="15">${text}</text></g>`;
}

/** A dimension line between two screen points, with end ticks and a centred label. */
function dim(a, b, label) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len * 6, ny = dx / len * 6;
  const path = `M${r1(a.x)} ${r1(a.y)}L${r1(b.x)} ${r1(b.y)}M${r1(a.x - nx)} ${r1(a.y - ny)}L${r1(a.x + nx)} ${r1(a.y + ny)}M${r1(b.x - nx)} ${r1(b.y - ny)}L${r1(b.x + nx)} ${r1(b.y + ny)}`;
  const showLabel = len > 46;
  return `<g class="dim"><path class="dim__shadow" d="${path}"/><path class="dim__line" d="${path}"/>${showLabel ? pill((a.x + b.x) / 2, (a.y + b.y) / 2, label) : ''}</g>`;
}

export function dimensionsSvg(view, d, { measure = true, selected = null } = {}) {
  const W = d.room.width, H = d.room.height;
  const P = (x, y, z = 0) => view.project(x, y, z);
  const approx = d.room.approx ? '≈ ' : '';
  const parts = layout(d);
  let out = '';

  if (measure) {
    const small = view.cw < 520;
    out += dim(P(0, H - 320), P(W, H - 320), `${approx}${W} mm`);
    if (!small) out += dim(P(140, 0), P(140, H), `${approx}${H} mm`);
    if (parts.tv) {
      const t = parts.tv;
      const z = d.tv.mount === 'recessed' ? 10 : 75;
      out += dim(P(t.x, t.y + t.h + 90, z), P(t.x + t.w, t.y + t.h + 90, z), `${Math.round(t.w)} mm`);
      if (!small) out += dim(P(t.x + t.w + 90, t.y, z), P(t.x + t.w + 90, t.y + t.h, z), `${Math.round(t.h)}`);
      const cx = t.x - 120;
      const a = P(cx, 0, z), b = P(cx, d.tv.centreY, z);
      out += `<g class="dim dim--to"><path class="dim__shadow" d="M${r1(a.x)} ${r1(a.y)}L${r1(b.x)} ${r1(b.y)}"/><path class="dim__line dim__line--dash" d="M${r1(a.x)} ${r1(a.y)}L${r1(b.x)} ${r1(b.y)}"/><circle class="dim__dot" cx="${r1(b.x)}" cy="${r1(b.y)}" r="3"/>${pill(a.x, (a.y + b.y) / 2, small ? `${d.tv.centreY}` : `${d.tv.centreY} to centre`)}</g>`;
    }
    if (parts.backboard) {
      const b = parts.backboard;
      out += dim(P(b.x, b.y + b.h + 60), P(b.x + b.w, b.y + b.h + 60), `${Math.round(b.w)} mm`);
      if (!small) out += dim(P(b.x - 70, b.y), P(b.x - 70, b.y + b.h), `${Math.round(b.h)}`);
    }
    if (parts.cabinet) {
      const c = parts.cabinet;
      const top = c.y + c.h + (parts.worktop ? parts.worktop.h : 0);
      if (c.w < W - 1) out += dim(P(c.x, top + 70), P(c.x + c.w, top + 70), `${Math.round(c.w)}`);
      if (!small) out += dim(P(c.x + c.w - 90, 0), P(c.x + c.w - 90, top), `${Math.round(top)}`);
    }
    for (const u of parts.shelving) out += dim(P(u.x, u.y + u.h - 160), P(u.x + u.w, u.y + u.h - 160), `${Math.round(u.w)}`);
    const partial = parts.panels.filter((s) => s.w < W - 1);
    for (const s of partial) out += dim(P(s.x, 260), P(s.x + s.w, 260), `${Math.round(s.w)}`);
    for (const it of d.room.items) {
      if (it.type === 'socket') continue;
      const c = P(it.x + it.w / 2, it.y + it.h / 2, 40);
      out += pill(c.x, c.y, `${ITEM_TYPES[it.type].label} ${it.w} × ${it.h}`);
    }
  }

  if (selected) {
    let rect = null, z = 0;
    if (selected === 'tv' && parts.tv) { rect = parts.tv; z = d.tv.mount === 'recessed' ? 10 : 75; }
    if (selected === 'soundbar' && parts.soundbar) { rect = parts.soundbar; z = 125; }
    if (selected.startsWith('item:')) { rect = d.room.items.find((it) => `item:${it.id}` === selected); z = 40; }
    if (selected === 'backboard') rect = parts.backboard;
    if (selected === 'cabinets') rect = parts.cabinet;
    if (selected.startsWith('shelf:')) rect = parts.shelving.find((u) => `shelf:${u.id}` === selected);
    if (selected.startsWith('panel:')) rect = parts.panels.find((s) => `panel:${s.id}` === selected);
    if (rect) {
      const a = P(rect.x - 25, rect.y + rect.h + 25, z);
      const b = P(rect.x + rect.w + 25, rect.y - 25, z);
      out += `<rect class="sel" x="${r1(a.x)}" y="${r1(a.y)}" width="${r1(b.x - a.x)}" height="${r1(b.y - a.y)}" rx="6"/>`;
    }
  }
  return out;
}
