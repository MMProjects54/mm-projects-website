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
  };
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
  return d;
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
  return lines;
}
