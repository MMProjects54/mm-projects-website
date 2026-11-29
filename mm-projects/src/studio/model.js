import { finishById, profileById, paintById, FINISHES, PAINTS, BACKBOARD_FINISHES } from './materials.js';
// Media Wall Studio: the design, its defaults, sizes and checks.
// A design is plain data (millimetres). Everything else (picture, measurements,
// summary, PDF) is drawn from it.

export const VERSION = 1;

export const LIMITS = {
  width: [1000, 12000],
  height: [1800, 5000],
  depth: [1500, 15000],
  tvSize: [24, 120],
};

export const TYPICAL_ROOM = { width: 3600, height: 2400, depth: 4000 };

export const TV_SIZES = [43, 50, 55, 65, 75, 77, 85, 98];

export const ITEM_TYPES = {
  door: { label: 'Door', w: 838, h: 1981, y: 0, onFloor: true },
  window: { label: 'Window', w: 1200, h: 1200, y: 900 },
  radiator: { label: 'Radiator', w: 1000, h: 600, y: 150 },
  socket: { label: 'Socket', w: 146, h: 86, y: 300 },
};

export const CABLE_OPTIONS = [
  ['chase', 'Hidden in the wall'],
  ['backboard', 'Hidden behind a backboard'],
  ['trunking', 'Neat trunking'],
  ['unsure', 'Not sure yet'],
];

export function defaultDesign() {
  return {
    v: VERSION,
    room: { ...TYPICAL_ROOM, approx: true, items: [] },
    tv: {
      on: true,
      size: 65,
      custom: false,
      w: null,
      h: null,
      mount: 'surface',
      centreY: 1150,
      offsetX: 0,
      soundbar: 'below',
      sbWidth: null,
      cables: 'chase',
      screen: true,
    },
    backboard: {
      on: true,
      auto: true,
      w: 2100,
      h: 1300,
      t: 25,
      offsetX: 0,
      centreY: 1150,
      corners: 'square',
      radius: 40,
      finish: 'paint',
      paint: 'cashmere',
      led: true,
    },
    panels: [
      { id: 'p1', profile: 'slat', finish: 'walnut', paint: 'cashmere', x: 0, w: 3600, fullHeight: true, y: 0, h: 2400 },
    ],
  };
}

export const PLACEMENTS = [
  ['full', 'Full wall'],
  ['left', 'Left side'],
  ['right', 'Right side'],
  ['both', 'Both sides'],
  ['centre', 'Centre'],
  ['behind-tv', 'Behind the TV'],
];

/** Where a new panel section goes for each placement choice (may return two sections). */
export function placementRects(d, kind) {
  const W = d.room.width;
  const side = Math.round(Math.min(900, W * 0.25) / 10) * 10;
  const L = layout(d);
  const bb = L.backboard || L.tv;
  const r = (x, w) => ({ x: Math.max(0, Math.round(x / 10) * 10), w: Math.round(Math.min(w, W) / 10) * 10 });
  if (kind === 'left') return [r(0, side)];
  if (kind === 'right') return [r(W - side, side)];
  if (kind === 'both') return [r(0, side), r(W - side, side)];
  if (kind === 'centre') { const w = Math.min(W * 0.5, 2000); return [r(W / 2 - w / 2, w)]; }
  if (kind === 'behind-tv') {
    if (!bb) { const w = Math.min(W * 0.5, 2000); return [r(W / 2 - w / 2, w)]; }
    const x = Math.max(0, bb.x - 300);
    return [r(x, Math.min(W - x, bb.w + 600))];
  }
  return [r(0, W)];
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v !== null ? Number(v) : d);

/** Bring any saved or edited design back into a safe, complete shape. */
export function normalise(input) {
  const d = defaultDesign();
  if (!input || typeof input !== 'object') return d;
  const r = input.room || {};
  d.room.width = Math.round(clamp(num(r.width, d.room.width), ...LIMITS.width));
  d.room.height = Math.round(clamp(num(r.height, d.room.height), ...LIMITS.height));
  d.room.depth = Math.round(clamp(num(r.depth, d.room.depth), ...LIMITS.depth));
  d.room.approx = Boolean(r.approx);
  d.room.items = (Array.isArray(r.items) ? r.items : []).slice(0, 12)
    .filter((it) => it && ITEM_TYPES[it.type])
    .map((it, i) => {
      const t = ITEM_TYPES[it.type];
      const w = Math.round(clamp(num(it.w, t.w), 50, d.room.width));
      const h = Math.round(clamp(num(it.h, t.h), 50, d.room.height));
      return {
        id: String(it.id || `${it.type}-${i}`).slice(0, 40),
        type: it.type,
        w,
        h,
        x: Math.round(clamp(num(it.x, 0), 0, d.room.width - w)),
        y: t.onFloor ? 0 : Math.round(clamp(num(it.y, t.y), 0, d.room.height - h)),
      };
    });
  const tv = input.tv || {};
  d.tv.on = tv.on !== false;
  d.tv.size = Math.round(clamp(num(tv.size, d.tv.size), ...LIMITS.tvSize));
  d.tv.custom = Boolean(tv.custom);
  d.tv.w = tv.custom ? Math.round(clamp(num(tv.w, 1450), 300, 3000)) : null;
  d.tv.h = tv.custom ? Math.round(clamp(num(tv.h, 830), 200, 2000)) : null;
  d.tv.mount = tv.mount === 'recessed' ? 'recessed' : 'surface';
  d.tv.centreY = Math.round(clamp(num(tv.centreY, d.tv.centreY), 200, d.room.height - 100));
  d.tv.offsetX = Math.round(clamp(num(tv.offsetX, 0), -d.room.width / 2, d.room.width / 2));
  d.tv.soundbar = ['none', 'below', 'above'].includes(tv.soundbar) ? tv.soundbar : 'below';
  d.tv.sbWidth = tv.sbWidth ? Math.round(clamp(num(tv.sbWidth, 900), 400, 2000)) : null;
  d.tv.cables = CABLE_OPTIONS.some(([k]) => k === tv.cables) ? tv.cables : 'chase';
  d.tv.screen = tv.screen !== false;

  const bb = input.backboard || {};
  const B = d.backboard;
  if (input.backboard) {
    B.on = bb.on !== false;
    B.auto = bb.auto !== false;
    B.w = Math.round(clamp(num(bb.w, B.w), 300, d.room.width + 2000));
    B.h = Math.round(clamp(num(bb.h, B.h), 300, d.room.height + 1000));
    B.t = Math.round(clamp(num(bb.t, B.t), 12, 300));
    B.offsetX = Math.round(clamp(num(bb.offsetX, 0), -d.room.width, d.room.width));
    B.centreY = Math.round(clamp(num(bb.centreY, B.centreY), 0, d.room.height));
    B.corners = bb.corners === 'rounded' ? 'rounded' : 'square';
    B.radius = Math.round(clamp(num(bb.radius, 40), 5, 400));
    B.finish = BACKBOARD_FINISHES.includes(bb.finish) ? bb.finish : 'paint';
    B.paint = PAINTS.some((c) => c.id === bb.paint) ? bb.paint : 'cashmere';
    B.led = bb.led !== false;
  }
  const W = d.room.width, H = d.room.height;
  const list = Array.isArray(input.panels) ? input.panels : input.backboard ? [] : [{ ...d.panels[0], w: W }];
  d.panels = list.slice(0, 8).filter((p) => p && typeof p === 'object').map((p, i) => {
    const prof = profileById(p.profile);
    const allowed = FINISHES.filter((f) => prof.finishes.includes(f.kind));
    const finish = allowed.some((f) => f.id === p.finish) ? p.finish : allowed[0].id;
    const fullHeight = p.fullHeight !== false;
    const x = Math.round(clamp(num(p.x, 0), 0, W - 100));
    return {
      id: String(p.id || `p${i + 1}`).slice(0, 40),
      profile: prof.id,
      finish,
      paint: PAINTS.some((c) => c.id === p.paint) ? p.paint : 'cashmere',
      x,
      w: Math.round(clamp(num(p.w, W), 100, W)),
      fullHeight,
      y: fullHeight ? 0 : Math.round(clamp(num(p.y, 0), 0, H - 100)),
      h: fullHeight ? H : Math.round(clamp(num(p.h, H), 100, H)),
    };
  });
  return d;
}

/** The backboard's rectangle (auto: framed around the TV). */
function backboardRect(d, tvRect) {
  const B = d.backboard;
  if (!B.on) return null;
  if (B.auto) {
    if (tvRect) {
      const w = Math.round((tvRect.w + 660) / 10) * 10, h = Math.round((tvRect.h + 520) / 10) * 10;
      return { x: tvRect.x + tvRect.w / 2 - w / 2, y: tvRect.y + tvRect.h / 2 - h / 2, w, h };
    }
    return { x: d.room.width / 2 - 900, y: 700, w: 1800, h: 1100 };
  }
  return { x: d.room.width / 2 + B.offsetX - B.w / 2, y: B.centreY - B.h / 2, w: B.w, h: B.h };
}

/** TV size in mm from its diagonal (16:9 panel), or the custom size. */
export function tvSize(tv) {
  if (tv.custom && tv.w && tv.h) return { w: tv.w, h: tv.h };
  const diag = tv.size * 25.4;
  return { w: Math.round(diag * 0.8716), h: Math.round(diag * 0.4903) };
}

/** Rectangles of each part on the wall, in mm from the left corner and the floor. */
export function layout(d) {
  const W = d.room.width;
  const parts = {};
  if (d.tv.on) {
    const s = tvSize(d.tv);
    const cx = W / 2 + d.tv.offsetX;
    parts.tv = { x: cx - s.w / 2, y: d.tv.centreY - s.h / 2, w: s.w, h: s.h };
    if (d.tv.soundbar !== 'none') {
      const sw = d.tv.sbWidth || Math.round(Math.min(Math.max(s.w * 0.72, 700), 1300));
      const sh = 65;
      const gap = 70;
      const y = d.tv.soundbar === 'below' ? parts.tv.y - gap - sh : parts.tv.y + s.h + gap;
      parts.soundbar = { x: cx - sw / 2, y, w: sw, h: sh };
    }
  }
  const bb = backboardRect(d, parts.tv);
  if (bb) parts.backboard = bb;
  parts.panels = (d.panels || []).map((p) => ({ id: p.id, x: p.x, y: p.y, w: Math.min(p.w, d.room.width - p.x), h: p.h, ref: p }));
  return parts;
}

const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Friendly checks. level: 'warn' needs attention, 'info' is advice. */
export function checks(d) {
  const out = [];
  const W = d.room.width;
  const H = d.room.height;
  const p = layout(d);
  const label = (it) => ITEM_TYPES[it.type].label.toLowerCase();
  for (const [key, name] of [['tv', 'The TV'], ['soundbar', 'The soundbar']]) {
    const r = p[key];
    if (!r) continue;
    if (r.x < 0 || r.x + r.w > W) out.push({ level: 'warn', part: 'tv', msg: `${name} runs past the ${r.x < 0 ? 'left' : 'right'} edge of the wall.` });
    if (r.y + r.h > H) out.push({ level: 'warn', part: 'tv', msg: `${name} goes above the ceiling.` });
    if (r.y < 0) out.push({ level: 'warn', part: 'tv', msg: `${name} goes below the floor.` });
    for (const it of d.room.items) {
      if (it.type === 'socket') continue;
      if (overlaps(r, it)) out.push({ level: 'warn', part: 'tv', msg: `${name} overlaps the ${label(it)}.` });
    }
  }
  if (p.tv) {
    if (p.tv.w > W * 0.9 && p.tv.x >= 0 && p.tv.x + p.tv.w <= W) out.push({ level: 'info', part: 'tv', msg: 'The TV fills almost the whole wall. That can look cramped.' });
    if (d.tv.centreY < 900 || d.tv.centreY > 1500) out.push({ level: 'info', part: 'tv', msg: 'From a sofa, a TV centre around 1000–1250 mm from the floor is usually most comfortable.' });
    if (d.tv.mount === 'recessed') out.push({ level: 'info', part: 'tv', msg: 'A recessed TV needs a built-out wall or backboard and space for ventilation. We’ll confirm this at the survey.' });
    const behind = d.room.items.filter((it) => it.type === 'socket' && overlaps(p.tv, it));
    if (behind.length) out.push({ level: 'info', part: 'tv', msg: 'There’s a socket behind the TV, which is handy for power.' });
  }
  for (const it of d.room.items) {
    if (it.x + it.w > W || it.y + it.h > H) out.push({ level: 'warn', part: 'room', msg: `A ${label(it)} doesn’t fit on the wall.` });
  }
  const b = p.backboard;
  if (b) {
    if (b.x < -1 || b.x + b.w > W + 1) out.push({ level: 'warn', part: 'backboard', msg: `The backboard runs past the ${b.x < 0 ? 'left' : 'right'} edge of the wall.` });
    if (b.y + b.h > H + 1) out.push({ level: 'warn', part: 'backboard', msg: 'The backboard goes above the ceiling.' });
    if (b.y < 120) out.push({ level: 'warn', part: 'backboard', msg: b.y < 0 ? 'The backboard goes below the floor.' : 'The backboard clashes with the skirting board.' });
    if (p.tv) {
      if (p.tv.w > b.w || p.tv.h > b.h) out.push({ level: 'warn', part: 'backboard', msg: 'The TV is bigger than the backboard.' });
      else if (!(p.tv.x >= b.x && p.tv.x + p.tv.w <= b.x + b.w && p.tv.y >= b.y && p.tv.y + p.tv.h <= b.y + b.h)) out.push({ level: 'info', part: 'backboard', msg: 'The TV hangs over the edge of the backboard.' });
      if (d.tv.mount === 'recessed' && d.backboard.t < 60) out.push({ level: 'info', part: 'backboard', msg: 'A TV recessed into the backboard usually needs it to be at least 60 mm deep.' });
    }
    for (const it of d.room.items) if (it.type !== 'socket' && overlaps(b, it)) out.push({ level: 'warn', part: 'backboard', msg: `The backboard overlaps the ${label(it)}.` });
  }
  p.panels.forEach((s, i) => {
    const name = p.panels.length > 1 ? `Panel section ${i + 1}` : 'The panelling';
    if (s.ref.x + s.ref.w > W + 1) out.push({ level: 'warn', part: 'panels', msg: `${name} runs past the right edge of the wall.` });
    p.panels.forEach((o, j) => { if (j > i && overlaps(s, o)) out.push({ level: 'warn', part: 'panels', msg: `Panel sections ${i + 1} and ${j + 1} overlap.` }); });
    for (const it of d.room.items) if (['door', 'window'].includes(it.type) && overlaps(s, it)) out.push({ level: 'info', part: 'panels', msg: `${name} will be cut neatly around the ${label(it)}.` });
  });
  return out;
}

/** Short text summary, used by the review step and later the PDF. */
export function summary(d) {
  const lines = [];
  const a = d.room.approx ? ' (approximate)' : '';
  lines.push(['Wall', `${d.room.width} × ${d.room.height} mm${a}`]);
  if (d.room.items.length) lines.push(['On the wall', d.room.items.map((it) => ITEM_TYPES[it.type].label).join(', ')]);
  if (d.tv.on) {
    const s = tvSize(d.tv);
    lines.push(['TV', `${d.tv.custom ? 'Custom' : `${d.tv.size}″`} (${s.w} × ${s.h} mm), ${d.tv.mount === 'recessed' ? 'recessed' : 'wall-mounted'}, centre ${d.tv.centreY} mm from floor`]);
    lines.push(['Soundbar', d.tv.soundbar === 'none' ? 'None' : `${d.tv.soundbar === 'below' ? 'Below' : 'Above'} the TV`]);
    lines.push(['Cables', CABLE_OPTIONS.find(([k]) => k === d.tv.cables)[1]]);
  } else {
    lines.push(['TV', 'No TV (feature wall)']);
  }
  const p = layout(d);
  if (p.backboard) {
    const B = d.backboard;
    const fin = B.finish === 'paint' ? `painted ${paintById(B.paint).name.toLowerCase()}` : finishById(B.finish).name.toLowerCase();
    lines.push(['Backboard', `${Math.round(p.backboard.w)} \u00d7 ${Math.round(p.backboard.h)} mm, ${B.t} mm deep, ${fin}, ${B.corners} corners${B.led ? ', LED backlight' : ''}`]);
  } else lines.push(['Backboard', 'None']);
  if (d.panels.length) {
    d.panels.forEach((s, i) => {
      const prof = profileById(s.profile);
      const fin = s.finish === 'paint' ? paintById(s.paint).name.toLowerCase() : finishById(s.finish).name.toLowerCase();
      const where = s.w >= d.room.width ? 'full width' : `${s.w} mm wide, ${s.x} mm from the left`;
      lines.push([d.panels.length > 1 ? `Panels ${i + 1}` : 'Wall panels', `${prof.name} in ${fin}, ${where}${s.fullHeight ? ', floor to ceiling' : `, ${s.h} mm high`}`]);
    });
  } else lines.push(['Wall panels', 'None']);
  return lines;
}
