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
    room: { ...TYPICAL_ROOM, approx: true, items: [], wall: 'white', floor: 'oak', skirting: 'white' },
    tv: {
      on: true,
      size: 65,
      custom: false,
      w: null,
      h: null,
      mount: 'surface',
      centreY: 1250,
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
      centreY: 1250,
      corners: 'square',
      radius: 40,
      finish: 'paint',
      paint: 'cashmere',
      led: true,
    },
    panels: [
      { id: 'p1', profile: 'slat', finish: 'walnut', paint: 'cashmere', x: 0, w: 3600, fullHeight: true, y: 0, h: 2400 },
    ],
    cabinets: {
      on: true,
      type: 'floating',
      span: 'full',
      w: 2400,
      offsetX: 0,
      h: 400,
      depth: 400,
      lift: 250,
      units: 0,
      fronts: 'doors',
      handles: 'push',
      ends: 'square',
      colour: 'cashmere',
      top: 'match',
      topT: 25,
      led: true,
    },
    shelving: [],
    styling: true,
    lighting: { on: true, temp: 'warm', brightness: 80, downlights: true, cove: false, wallLights: false, aboveCab: false },
    fireplace: { on: false, type: 'linear', w: 1270, h: 400, auto: true, offsetX: 0, y: 400, hearth: false, surround: 'black' },
    template: 'signature',
  };
}

export const FIRE_TYPES = [['linear', 'Wall-mounted linear'], ['recessed', 'Set into the wall'], ['cabinet', 'In the cabinets']];
export const FIRE_WIDTHS = [800, 1000, 1270, 1500, 1800];

/** Starting designs. Each keeps the customer's room and finishes and replaces the wall itself. */
export const TEMPLATES = [
  { id: 'contemporary', name: 'The Contemporary', desc: 'Floating cabinet, lit backboard, slats behind the TV' },
  { id: 'signature', name: 'The Signature', desc: 'Full-width slats, cabinets and a lit backboard' },
  { id: 'asymmetric', name: 'The Asymmetric', desc: 'Tall shelving on one side, offset panels' },
  { id: 'stone', name: 'The Stone Collection', desc: 'Stone panels, textured backboard, warm glow' },
  { id: 'integrated', name: 'The Integrated', desc: 'Recessed TV, electric fire, lit display niches' },
  { id: 'architectural', name: 'The Architectural', desc: 'Flat timber panels, clean concealed details' },
  { id: 'blank', name: 'Blank wall', desc: 'Start from scratch' },
];

/** The studio's own starting designs, before any changes made in the dashboard. */
export const BUILT_IN_TEMPLATES = TEMPLATES.map((t) => ({ ...t }));
/** Layouts saved in the dashboard, by starting design id (set by catalogue.js). */
export const TEMPLATE_DESIGNS = new Map();

/** Moves and stretches things across the wall when its width changes (mm). */
export function fitToWidth(d, prev, next, { items = true } = {}) {
  if (!prev || prev === next) return;
  const k = next / prev;
  for (const s of d.panels) {
    const atLeft = s.x <= 1, atRight = s.x + s.w >= prev - 1;
    if (atLeft && atRight) { s.x = 0; s.w = next; }
    else if (atRight) s.x = Math.max(0, next - s.w);
    else if (!atLeft) s.x = Math.round(((s.x + s.w / 2) * k - s.w / 2) / 10) * 10;
  }
  for (const u of d.shelving) {
    if (u.x + u.w >= prev - 1 && u.x > 1) u.x = Math.max(0, next - u.w);
    else if (u.x > 1) u.x = Math.round(((u.x + u.w / 2) * k - u.w / 2) / 10) * 10;
  }
  d.cabinets.offsetX = Math.round((d.cabinets.offsetX * k) / 10) * 10;
  if (d.cabinets.span === 'custom' && d.cabinets.w >= prev - 1) d.cabinets.w = next;
  if (items) for (const it of d.room.items) it.x = Math.max(0, Math.round(((it.x + it.w / 2) * k - it.w / 2) / 10) * 10);
  d.tv.offsetX = Math.round((d.tv.offsetX * k) / 10) * 10;
  d.backboard.offsetX = Math.round((d.backboard.offsetX * k) / 10) * 10;
  if (d.fireplace) d.fireplace.offsetX = Math.round((d.fireplace.offsetX * k) / 10) * 10;
}

/** A starting design saved in the dashboard, fitted to this customer's wall (their room and TV size are kept). */
function fromSaved(design, saved, id) {
  const s = normalise(JSON.parse(JSON.stringify(saved)));
  const d = { ...s, room: { ...s.room, width: design.room.width, height: design.room.height, depth: design.room.depth, approx: design.room.approx, items: design.room.items.map((it) => ({ ...it })), wall: design.room.wall, floor: design.room.floor, skirting: design.room.skirting }, template: id };
  if (s.tv.on && design.tv) Object.assign(d.tv, { size: design.tv.size, custom: design.tv.custom, w: design.tv.w, h: design.tv.h });
  fitToWidth(d, s.room.width, design.room.width, { items: false });
  return normalise(d);
}

export function applyTemplate(design, id, { builtIn = false } = {}) {
  const saved = !builtIn && TEMPLATE_DESIGNS.get(id);
  if (saved) return fromSaved(design, saved, id);
  const base = defaultDesign();
  const d = { ...base, room: design.room, tv: { ...base.tv, size: design.tv.size, custom: design.tv.custom, w: design.tv.w, h: design.tv.h, on: id === 'blank' ? design.tv.on : true }, template: id };
  const W = design.room.width, H = design.room.height;
  const side = Math.round(Math.min(700, Math.max(450, W * 0.17)) / 10) * 10;
  const full = (profile, finish, extra = {}) => ({ id: `p${id}1`, profile, finish, paint: 'warm-white', x: 0, w: W, fullHeight: true, y: 0, h: H, ...extra });
  const shelf = (x, w, extra = {}) => ({ id: `s${id}${x}`, x, w, type: 'open', shelves: 4, colour: 'walnut', back: 'dark', base: 'auto', toCeiling: true, h: 1600, led: true, ...extra });
  if (id === 'blank') {
    d.backboard = { ...base.backboard, on: false };
    d.cabinets = { ...base.cabinets, on: false };
    d.panels = [];
    d.shelving = [];
    d.lighting = { ...base.lighting };
  } else if (id === 'contemporary') {
    d.backboard = { ...base.backboard, paint: 'warm-white', t: 36 };
    d.cabinets = { ...base.cabinets, span: 'backboard', colour: 'stone-grey', handles: 'push', units: 0 };
    const pw = Math.min(W, 3000);
    d.panels = [full('slat', 'light-oak', { x: Math.round((W - pw) / 2 / 10) * 10, w: pw })];
  } else if (id === 'signature') {
    d.backboard = { ...base.backboard, paint: 'cashmere' };
    d.cabinets = { ...base.cabinets, colour: 'cashmere' };
    d.panels = [full('slat', 'walnut')];
  } else if (id === 'asymmetric') {
    const sw = Math.round(Math.min(900, Math.max(600, W * 0.22)) / 10) * 10;
    d.tv.offsetX = -Math.round(sw / 2 / 10) * 10;
    d.backboard = { ...base.backboard, on: false };
    d.panels = [full('slat', 'smoked-oak', { w: Math.round(W * 0.38 / 10) * 10 })];
    d.cabinets = { ...base.cabinets, span: 'custom', w: W - sw, offsetX: -Math.round(sw / 2), colour: 'anthracite', handles: 'groove' };
    d.shelving = [shelf(W - sw, sw, { colour: 'smoked-oak', base: 'floor', shelves: 5 })];
    d.lighting = { ...base.lighting, aboveCab: true };
  } else if (id === 'stone') {
    d.panels = [full('stone', 'stone-veneer')];
    d.backboard = { ...base.backboard, finish: 'travertine', t: 50, corners: 'square' };
    d.cabinets = { ...base.cabinets, colour: 'dark-walnut', ends: 'rounded', top: 'marble', handles: 'push', span: 'backboard' };
    d.lighting = { ...base.lighting, cove: true };
  } else if (id === 'integrated') {
    d.tv.mount = 'recessed';
    d.tv.centreY = Math.min(H - 600, 1450);
    d.tv.soundbar = 'none';
    d.backboard = { ...base.backboard, on: false };
    d.panels = [full('flat', 'paint', { paint: 'warm-white', profile: 'painted' })];
    d.cabinets = { ...base.cabinets, on: false };
    d.shelving = [shelf(0, side, { type: 'open', colour: 'warm-white', back: 'match', base: 'floor', shelves: 4 }), shelf(W - side, side, { type: 'open', colour: 'warm-white', back: 'match', base: 'floor', shelves: 4 })];
    d.fireplace = { ...base.fireplace, on: true, type: 'recessed', w: 1270, auto: true, hearth: false };
  } else if (id === 'architectural') {
    d.panels = [full('architectural', 'oak')];
    d.backboard = { ...base.backboard, finish: 'concrete', t: 18 };
    d.cabinets = { ...base.cabinets, colour: 'black', handles: 'groove', top: 'none', lift: 300 };
    d.lighting = { ...base.lighting, cove: true, downlights: false };
  }
  return normalise(d);
}

export const WALL_COLOURS = [
  { id: 'white', name: 'White', hex: '#f7f6f3' },
  { id: 'warm-white', name: 'Warm white', hex: '#f1ebe1' },
  { id: 'soft-grey', name: 'Soft grey', hex: '#dddbd6' },
  { id: 'greige', name: 'Greige', hex: '#d2c9bc' },
  { id: 'sage', name: 'Sage', hex: '#c3cabb' },
  { id: 'pale-blue', name: 'Pale blue', hex: '#d3dce1' },
  { id: 'taupe', name: 'Taupe', hex: '#b9ad9f' },
  { id: 'deep-green', name: 'Deep green', hex: '#3f4b42' },
  { id: 'charcoal', name: 'Charcoal', hex: '#3a3b3c' },
];
export const FLOORS = [
  { id: 'oak', name: 'Oak boards', base: '#cdb497', tex: 'wood' },
  { id: 'light-oak', name: 'Light oak laminate', base: '#e2d0b6', tex: 'wood' },
  { id: 'dark-wood', name: 'Dark timber', base: '#86664c', tex: 'wood' },
  { id: 'grey-lvt', name: 'Grey LVT', base: '#bab5ae', tex: 'wood' },
  { id: 'herringbone', name: 'Herringbone', base: '#caa985', tex: 'herringbone' },
  { id: 'carpet', name: 'Carpet', base: '#beb5a9', tex: 'carpet' },
  { id: 'tiles', name: 'Stone tiles', base: '#d5d0c7', tex: 'tiles' },
];
export const LIGHT_TEMPS = [['warm', 'Warm white', '2700\u20133000K'], ['natural', 'Natural white', 'About 4000K'], ['cool', 'Cool white', 'About 6000K']];

/** Cabinet colours: paints plus wood finishes (ids from materials.js). */
export const CAB_COLOURS = ['cashmere', 'taupe', 'warm-white', 'cream', 'stone-grey', 'anthracite', 'black', 'sage', 'oak', 'walnut', 'dark-walnut'];
export const WORKTOPS = ['match', 'oak', 'walnut', 'marble', 'concrete', 'travertine', 'slate'];
export const SHELF_TYPES = [['open', 'Open shelves'], ['glass', 'Glass doors'], ['enclosed', 'Cupboard'], ['floating', 'Floating shelves']];

/** Suggested shelving unit position for a side. */
export function shelfRect(d, side) {
  const W = d.room.width;
  const w = Math.round(Math.min(700, Math.max(400, W * 0.17)) / 10) * 10;
  return side === 'right' ? { x: W - w, w } : { x: 0, w };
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
  d.room.wall = WALL_COLOURS.some((c) => c.id === r.wall) ? r.wall : 'white';
  d.room.floor = FLOORS.some((f) => f.id === r.floor) ? r.floor : 'oak';
  d.room.skirting = ['white', 'wall', 'none'].includes(r.skirting) ? r.skirting : 'white';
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
  const C = d.cabinets;
  if (input.cabinets && typeof input.cabinets === 'object') {
    const c = input.cabinets;
    C.on = c.on !== false;
    C.type = c.type === 'floor' ? 'floor' : 'floating';
    C.span = ['full', 'backboard', 'custom'].includes(c.span) ? c.span : 'full';
    C.w = Math.round(clamp(num(c.w, C.w), 300, W));
    C.offsetX = Math.round(clamp(num(c.offsetX, 0), -W / 2, W / 2));
    C.h = Math.round(clamp(num(c.h, C.h), 150, 1200));
    C.depth = Math.round(clamp(num(c.depth, C.depth), 150, 800));
    C.lift = Math.round(clamp(num(c.lift, C.lift), 0, 1200));
    C.units = Math.round(clamp(num(c.units, 0), 0, 12));
    C.fronts = ['doors', 'drawers', 'mixed'].includes(c.fronts) ? c.fronts : 'doors';
    C.handles = ['push', 'groove', 'bar', 'knob'].includes(c.handles) ? c.handles : 'push';
    C.ends = c.ends === 'rounded' ? 'rounded' : 'square';
    C.colour = CAB_COLOURS.includes(c.colour) ? c.colour : 'cashmere';
    C.top = WORKTOPS.includes(c.top) || c.top === 'none' ? c.top : 'match';
    C.topT = Math.round(clamp(num(c.topT, 25), 12, 80));
    C.led = c.led !== false;
  } else if (input.backboard) C.on = false; // designs saved before cabinets existed
  d.shelving = (Array.isArray(input.shelving) ? input.shelving : []).slice(0, 4).filter((u) => u && typeof u === 'object').map((u, i) => ({
    id: String(u.id || `s${i + 1}`).slice(0, 40),
    x: Math.round(clamp(num(u.x, 0), 0, W - 200)),
    w: Math.round(clamp(num(u.w, 600), 200, Math.min(2400, W))),
    type: SHELF_TYPES.some(([k]) => k === u.type) ? u.type : 'open',
    shelves: Math.round(clamp(num(u.shelves, 4), 2, 8)),
    colour: CAB_COLOURS.includes(u.colour) ? u.colour : C.colour,
    back: ['match', 'dark', 'light'].includes(u.back) ? u.back : 'dark',
    base: u.base === 'floor' ? 'floor' : 'auto',
    toCeiling: u.toCeiling !== false,
    h: Math.round(clamp(num(u.h, 1600), 300, H)),
    led: u.led !== false,
  }));
  d.styling = input.styling !== false;
  const li = input.lighting || {};
  d.lighting = {
    on: li.on !== false,
    temp: LIGHT_TEMPS.some(([k]) => k === li.temp) ? li.temp : 'warm',
    brightness: Math.round(clamp(num(li.brightness, 80), 20, 100)),
    downlights: li.downlights !== false,
    cove: Boolean(li.cove),
    wallLights: Boolean(li.wallLights),
    aboveCab: Boolean(li.aboveCab),
  };
  const f = input.fireplace || {};
  d.fireplace = {
    on: Boolean(f.on),
    type: FIRE_TYPES.some(([k]) => k === f.type) ? f.type : 'linear',
    w: Math.round(clamp(num(f.w, 1270), 500, 2500)),
    h: Math.round(clamp(num(f.h, 400), 200, 700)),
    auto: f.auto !== false,
    offsetX: Math.round(clamp(num(f.offsetX, 0), -W / 2, W / 2)),
    y: Math.round(clamp(num(f.y, 400), 0, H - 200)),
    hearth: Boolean(f.hearth),
    surround: ['black', 'none'].includes(f.surround) ? f.surround : 'black',
  };
  d.template = typeof input.template === 'string' && /^[a-z0-9][a-z0-9-]{1,39}$/.test(input.template) ? input.template : 'signature';
  return d;
}

/** Number of cabinet units: chosen, or about 600 mm each. */
export function unitCount(c, w) {
  return c.units || Math.max(1, Math.min(10, Math.round(w / 600)));
}

/** The backboard's rectangle (auto: framed around the TV). */
function backboardRect(d, tvRect) {
  const B = d.backboard;
  if (!B.on) return null;
  if (B.auto) {
    if (tvRect) {
      const w = Math.round((tvRect.w + 660) / 10) * 10;
      const top = tvRect.y + tvRect.h + 260;
      let bottom = tvRect.y - 260;
      const floor = d._cabTop || 0;
      if (floor && bottom < floor + 80) bottom = Math.max(floor, Math.min(tvRect.y - 120, floor + 80));
      return { x: tvRect.x + tvRect.w / 2 - w / 2, y: bottom, w, h: Math.round((top - bottom) / 10) * 10 };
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
  const C = d.cabinets;
  if (C && C.on) {
    let x, w;
    if (C.span === 'full') { x = 0; w = W; }
    else if (C.span === 'backboard') {
      const ref = backboardRect({ ...d, _cabTop: 0 }, parts.tv) || parts.tv;
      w = ref ? Math.min(W, Math.round((ref.w + 200) / 10) * 10) : Math.min(W, 2000);
      x = ref ? Math.max(0, Math.min(W - w, ref.x + ref.w / 2 - w / 2)) : (W - w) / 2;
    } else { w = Math.min(C.w, W); x = W / 2 + C.offsetX - w / 2; }
    const y = C.type === 'floating' ? C.lift : 0;
    parts.cabinet = { x, y, w, h: C.h };
    parts.worktop = C.top === 'none' ? null : { x: x - (C.ends === 'rounded' ? 0 : 0), y: y + C.h, w, h: C.topT };
    d._cabTop = y + C.h + (C.top === 'none' ? 0 : C.topT);
    d._cabX = [x, x + w];
  } else { d._cabTop = 0; d._cabX = null; }
  const bb = backboardRect(d, parts.tv);
  if (bb) parts.backboard = bb;
  const top = d._cabTop, cx = d._cabX;
  parts.shelving = (d.shelving || []).map((u) => {
    const onCab = u.base === 'auto' && cx && u.x >= cx[0] - 1 && u.x + u.w <= cx[1] + 1;
    const y = onCab ? top : 0;
    const h = u.toCeiling ? d.room.height - y : Math.min(u.h, d.room.height - y);
    return { id: u.id, x: u.x, y, w: u.w, h, ref: u, onCab };
  });
  const F = d.fireplace;
  if (F && F.on) {
    const W = d.room.width;
    let w = Math.min(F.w, W - 100), h = F.h, x, y;
    if (F.type === 'cabinet' && parts.cabinet) {
      const c = parts.cabinet;
      w = Math.min(w, c.w - 200);
      h = Math.min(h, c.h - 60);
      x = c.x + c.w / 2 - w / 2 + (F.auto ? 0 : F.offsetX);
      y = c.y + (c.h - h) / 2;
    } else if (F.auto) {
      const cx = parts.tv ? parts.tv.x + parts.tv.w / 2 : W / 2;
      x = cx - w / 2;
      y = top ? top + 150 : F.hearth ? 260 : 300;
    } else {
      x = W / 2 + F.offsetX - w / 2;
      y = F.y;
    }
    parts.fireplace = { x, y, w, h };
    if (F.hearth && F.type !== 'cabinet') parts.hearth = { x: x - 150, y: 0, w: w + 300, h: 60 };
  }
  delete d._cabTop;
  delete d._cabX;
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
    if (d.tv.centreY < 900 || d.tv.centreY > 1500) out.push({ level: 'info', part: 'tv', msg: 'From a sofa, a TV centre around 1100–1300 mm from the floor is usually most comfortable.' });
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
  const cab = p.cabinet;
  if (cab) {
    const C = d.cabinets;
    const n = unitCount(C, cab.w);
    if (cab.x < -1 || cab.x + cab.w > W + 1) out.push({ level: 'warn', part: 'cabinets', msg: 'The cabinets are wider than the wall.' });
    if (cab.w / n > 1000) out.push({ level: 'warn', part: 'cabinets', msg: `Each unit would be ${Math.round(cab.w / n)} mm wide. Add more units so doors stay under 1000 mm.` });
    if (cab.w / n < 250) out.push({ level: 'warn', part: 'cabinets', msg: 'The units are too narrow to be practical. Try fewer units.' });
    if (C.depth > 600) out.push({ level: 'info', part: 'cabinets', msg: 'Cabinets deeper than 600 mm stick out a long way into the room.' });
    if (C.depth < 250) out.push({ level: 'info', part: 'cabinets', msg: 'Cabinets shallower than 250 mm won\u2019t fit most media boxes.' });
    if (C.type === 'floating' && C.h > 700) out.push({ level: 'info', part: 'cabinets', msg: 'Tall floating cabinets need very strong wall fixings. We\u2019ll check your wall at the survey.' });
    if (C.type === 'floating' && C.lift < 100) out.push({ level: 'info', part: 'cabinets', msg: 'Leave at least 100 mm under floating cabinets for cleaning and the LED glow.' });
    const cabTop = cab.y + cab.h + (p.worktop ? p.worktop.h : 0);
    const block = { ...cab, h: cabTop - cab.y };
    if (p.tv && overlaps(block, p.tv)) out.push({ level: 'warn', part: 'cabinets', msg: 'The TV overlaps the cabinets. Lower the cabinets or raise the TV.' });
    else if (p.soundbar && overlaps(block, p.soundbar)) out.push({ level: 'warn', part: 'cabinets', msg: 'The soundbar clashes with the cabinets. Try the soundbar above the TV, or raise the TV.' });
    if (cabTop > H) out.push({ level: 'warn', part: 'cabinets', msg: 'The cabinets go above the ceiling.' });
    if (b && overlaps(block, b)) out.push({ level: 'warn', part: 'backboard', msg: 'The backboard overlaps the cabinets.' });
    for (const it of d.room.items) if (['door', 'window', 'radiator'].includes(it.type) && overlaps(block, it)) out.push({ level: 'warn', part: 'cabinets', msg: `The cabinets overlap the ${label(it)}.` });
  }
  p.shelving.forEach((u, i) => {
    const name = p.shelving.length > 1 ? `Shelving unit ${i + 1}` : 'The shelving';
    if (u.x + u.w > W + 1) out.push({ level: 'warn', part: 'shelving', msg: `${name} runs past the edge of the wall.` });
    if (!u.ref.toCeiling && u.y + u.ref.h > H) out.push({ level: 'warn', part: 'shelving', msg: `${name} is taller than the ceiling.` });
    for (const [r, nm] of [[p.tv, 'TV'], [b, 'backboard']]) if (r && overlaps(u, r)) out.push({ level: 'warn', part: 'shelving', msg: `${name} overlaps the ${nm}.` });
    p.shelving.forEach((o, j) => { if (j > i && overlaps(u, o)) out.push({ level: 'warn', part: 'shelving', msg: `Shelving units ${i + 1} and ${j + 1} overlap.` }); });
    for (const it of d.room.items) if (['door', 'window', 'radiator'].includes(it.type) && overlaps(u, it)) out.push({ level: 'warn', part: 'shelving', msg: `${name} overlaps the ${label(it)}.` });
    if (u.w > 1200 && u.ref.type !== 'floating') out.push({ level: 'info', part: 'shelving', msg: `${name} is over 1200 mm wide, so we\u2019d add a divider in the middle.` });
  });
  const fp = p.fireplace;
  if (fp) {
    const F = d.fireplace;
    if (F.type === 'cabinet' && !p.cabinet) out.push({ level: 'warn', part: 'fireplace', msg: 'Add cabinets for a fire that sits in the cabinets, or pick another type.' });
    if (fp.x < -1 || fp.x + fp.w > W + 1) out.push({ level: 'warn', part: 'fireplace', msg: 'The fire runs past the edge of the wall.' });
    if (p.tv && overlaps(fp, p.tv)) out.push({ level: 'warn', part: 'fireplace', msg: 'The fire overlaps the TV.' });
    else if (p.tv && p.tv.y > fp.y + fp.h && p.tv.y - (fp.y + fp.h) < 300) out.push({ level: 'warn', part: 'fireplace', msg: 'The TV is very close above the fire. Most makers ask for at least 300 mm, so raise the TV or lower the fire.' });
    if (p.soundbar && overlaps(fp, p.soundbar)) out.push({ level: 'warn', part: 'fireplace', msg: 'The soundbar clashes with the fire.' });
    if (F.type !== 'cabinet' && p.cabinet && overlaps(fp, { ...p.cabinet, h: p.cabinet.h + (p.worktop ? p.worktop.h : 0) })) out.push({ level: 'warn', part: 'fireplace', msg: 'The fire overlaps the cabinets. Try \u2018In the cabinets\u2019 instead.' });
    for (const u of p.shelving) if (overlaps(fp, u)) out.push({ level: 'warn', part: 'fireplace', msg: 'The fire overlaps the shelving.' });
    if (F.hearth && fp.y > 600) out.push({ level: 'info', part: 'fireplace', msg: 'A hearth normally sits under a fire close to the floor.' });
    out.push({ level: 'info', part: 'fireplace', msg: 'Electric fires need the ventilation, clearances and power supply the manufacturer specifies. We\u2019ll check all of this at your survey.' });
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
  if (p.cabinet) {
    const C = d.cabinets;
    const col = colourName(C.colour);
    const fronts = { doors: 'doors', drawers: 'drawers', mixed: 'doors and drawers' }[C.fronts];
    const handles = { push: 'push to open', groove: 'handleless groove', bar: 'bar handles', knob: 'knobs' }[C.handles];
    const top = C.top === 'none' ? 'no worktop' : C.top === 'match' ? `matching ${C.topT} mm top` : `${finishById(C.top).name.toLowerCase()} ${C.topT} mm top`;
    lines.push(['Cabinets', `${C.type === 'floating' ? 'Floating' : 'Floor-standing'}, ${Math.round(p.cabinet.w)} \u00d7 ${C.h} \u00d7 ${C.depth} mm deep${C.type === 'floating' ? `, ${C.lift} mm off the floor` : ''}, ${unitCount(C, p.cabinet.w)} units with ${fronts}, ${handles}, ${C.ends} ends, ${col}, ${top}${C.led ? ', LED underneath' : ''}`]);
  } else lines.push(['Cabinets', 'None']);
  if (p.shelving.length) p.shelving.forEach((u, i) => {
    const t = SHELF_TYPES.find(([k]) => k === u.ref.type)[1].toLowerCase();
    lines.push([p.shelving.length > 1 ? `Shelving ${i + 1}` : 'Shelving', `${t}, ${u.w} mm wide, ${u.ref.shelves} shelves, ${colourName(u.ref.colour)}, ${u.ref.toCeiling ? 'to the ceiling' : `${Math.round(u.h)} mm tall`}${u.onCab ? ', on the cabinets' : ''}${u.ref.led ? ', lit' : ''}`]);
  });
  else lines.push(['Shelving', 'None']);
  const Li = d.lighting;
  const lights = [p.backboard && d.backboard.led && 'behind the backboard', p.cabinet && d.cabinets.led && 'under the cabinets', p.cabinet && Li.aboveCab && 'above the cabinets', p.shelving.some((u) => u.ref.led) && 'in the shelves', Li.downlights && 'ceiling downlights', Li.cove && 'ceiling edge (cove)', Li.wallLights && 'wall lights'].filter(Boolean);
  lines.push(['Lighting', lights.length ? `${LIGHT_TEMPS.find(([k]) => k === Li.temp)[1]}: ${lights.join(', ')}` : 'None']);
  if (p.fireplace) {
    const F = d.fireplace;
    lines.push(['Fireplace', `${FIRE_TYPES.find(([k]) => k === F.type)[1]} electric fire, ${Math.round(p.fireplace.w)} mm wide${F.hearth && F.type !== 'cabinet' ? ', stone-effect hearth' : ''}`]);
  } else lines.push(['Fireplace', 'None']);
  if (TEMPLATES.some((t) => t.id === d.template && t.id !== 'blank')) lines.unshift(['Started from', TEMPLATES.find((t) => t.id === d.template).name]);
  lines.push(['Room', `${WALL_COLOURS.find((c) => c.id === d.room.wall).name} walls, ${FLOORS.find((f) => f.id === d.room.floor).name.toLowerCase()} floor, ${d.room.skirting === 'none' ? 'no skirting' : d.room.skirting === 'wall' ? 'skirting painted to match' : 'white skirting'}`]);
  return lines;
}

export function colourName(id) {
  const p = PAINTS.find((c) => c.id === id);
  return (p ? p.name : finishById(id).name).toLowerCase();
}

// Paints whose id in the admin library differs (a finish already uses the short name).
const LIB_ID = { cream: 'cream-paint', black: 'black-paint' };
const libColour = (id) => (PAINTS.some((c) => c.id === id) ? LIB_ID[id] || id : id);

/**
 * A first materials list worked out from the design, for MM Projects staff
 * (never shown with prices to customers). Quantities are approximate and are
 * checked on survey. Each line: { item, qty, unit: 'm²' | 'm' | 'each', finish?, size? }
 */
export function takeoff(d) {
  const p = layout(d);
  const out = [];
  const r2 = (n) => Math.round(n * 100) / 100;
  const add = (line) => { if (line.qty > 0) out.push({ ...line, qty: r2(line.qty) }); };
  const W = d.room.width;
  if (p.backboard) {
    const B = d.backboard;
    add({ item: 'Backboard', qty: (p.backboard.w * p.backboard.h) / 1e6, unit: 'm²', finish: B.finish === 'paint' ? libColour(B.paint) : B.finish, size: `${Math.round(p.backboard.w)} × ${Math.round(p.backboard.h)} × ${B.t} mm, ${B.corners} corners` });
  }
  const groups = new Map();
  for (const s of p.panels) {
    const ref = s.ref;
    const prof = profileById(ref.profile);
    const finish = ref.finish === 'paint' || prof.id === 'painted' ? libColour(ref.paint) : ref.finish;
    const key = `${prof.id}:${finish}`;
    const g = groups.get(key) || { item: prof.id === 'painted' ? 'Painted wall' : `Wall panels (${prof.name.toLowerCase()})`, qty: 0, unit: 'm²', finish, sizes: [] };
    g.qty += (s.w * s.h) / 1e6;
    g.sizes.push(`${Math.round(s.w)} × ${Math.round(s.h)}`);
    groups.set(key, g);
  }
  for (const g of groups.values()) add({ item: g.item, qty: g.qty, unit: g.unit, finish: g.finish, size: `${g.sizes.join(', ')} mm` });
  if (p.cabinet) {
    const C = d.cabinets;
    const fronts = { doors: 'doors', drawers: 'drawers', mixed: 'doors and drawers' }[C.fronts];
    add({ item: `${C.type === 'floating' ? 'Floating' : 'Floor-standing'} cabinets (${unitCount(C, p.cabinet.w)} units, ${fronts})`, qty: p.cabinet.w / 1000, unit: 'm', finish: libColour(C.colour), size: `${Math.round(p.cabinet.w)} × ${C.h} × ${C.depth} mm` });
    if (C.top !== 'none') add({ item: 'Cabinet top', qty: p.cabinet.w / 1000, unit: 'm', finish: C.top === 'match' ? libColour(C.colour) : C.top, size: `${Math.round(p.cabinet.w)} × ${C.depth} × ${C.topT} mm` });
    if (C.handles === 'bar' || C.handles === 'knob') add({ item: C.handles === 'bar' ? 'Bar handles' : 'Knobs', qty: unitCount(C, p.cabinet.w) * (C.fronts === 'doors' ? 1 : 2), unit: 'each' });
  }
  for (const u of p.shelving) {
    const t = SHELF_TYPES.find(([k]) => k === u.ref.type)[1].toLowerCase();
    add({ item: `Shelving unit (${t}, ${u.ref.shelves} shelves)`, qty: 1, unit: 'each', finish: libColour(u.ref.colour), size: `${Math.round(u.w)} × ${Math.round(u.h)} mm` });
  }
  const Li = d.lighting;
  if (Li.on !== false) {
    let led = 0;
    if (p.backboard && d.backboard.led) led += (2 * (p.backboard.w + p.backboard.h)) / 1000;
    if (p.cabinet && d.cabinets.led) led += p.cabinet.w / 1000;
    if (p.cabinet && Li.aboveCab) led += p.cabinet.w / 1000;
    for (const u of p.shelving) if (u.ref.led) led += (u.ref.type === 'floating' ? u.ref.shelves : Math.max(1, u.ref.shelves - 1)) * u.w / 1000;
    if (Li.cove) led += W / 1000;
    if (led) {
      add({ item: `LED strip (${LIGHT_TEMPS.find(([k]) => k === Li.temp)[1].toLowerCase()})`, qty: led, unit: 'm' });
      add({ item: 'LED driver and controls', qty: Math.max(1, Math.ceil(led / 10)), unit: 'each' });
    }
    if (Li.downlights) add({ item: 'Ceiling downlights', qty: Math.max(2, Math.round(W / 900)), unit: 'each' });
    if (Li.wallLights) add({ item: 'Wall lights', qty: 2, unit: 'each' });
  }
  if (d.tv.on) {
    add({ item: d.tv.mount === 'recessed' ? 'TV recess and bracket' : 'TV wall bracket', qty: 1, unit: 'each', size: `${d.tv.custom ? 'Custom' : `${d.tv.size}″`} TV` });
    add({ item: `Cable management (${CABLE_OPTIONS.find(([k]) => k === d.tv.cables)[1].toLowerCase()})`, qty: 1, unit: 'each' });
  }
  if (p.fireplace) {
    const F = d.fireplace;
    add({ item: `Electric fire (${FIRE_TYPES.find(([k]) => k === F.type)[1].toLowerCase()})`, qty: 1, unit: 'each', size: `${Math.round(p.fireplace.w)} mm wide` });
    if (p.hearth) add({ item: 'Stone-effect hearth', qty: 1, unit: 'each', size: `${Math.round(p.hearth.w)} mm` });
  }
  return out.slice(0, 60);
}
