// Media Wall Studio: the finishes customers can choose, from the material
// library in the MM Projects admin dashboard. Only names, colours, photos and
// where each is offered ever reach this page (no suppliers or costs).
// Also the starting designs. If the library can't be reached, the built-ins are used.
import { FINISHES, PAINTS, BACKBOARD_FINISHES, OFFERED, clearTextures } from './materials.js';
import { CAB_COLOURS, WORKTOPS, TEMPLATES, BUILT_IN_TEMPLATES, TEMPLATE_DESIGNS } from './model.js';

const CACHE = 'mm-media-wall:catalogue';
const KINDS = ['wood', 'solid', 'stone', 'metal', 'paint'];
const STYLES = ['marble', 'travertine', 'concrete', 'veneer', 'rough', 'slate', 'bronze'];
// The library gives these paints their own ids (a finish already uses the short name).
const ALIAS = { 'cream-paint': 'cream', 'black-paint': 'black' };
const BUILTIN = { finishes: FINISHES.map((f) => ({ ...f })), paints: PAINTS.map((p) => ({ ...p })), backboard: [...BACKBOARD_FINISHES], cab: [...CAB_COLOURS], tops: [...WORKTOPS] };

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'()<>]+$/.test(u) ? u : typeof u === 'string' && /^http:\/\/localhost(:\d+)?\/[^\s"'()<>]+$/.test(u) && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? u : null);
const replace = (arr, items) => { arr.splice(0, arr.length, ...items); };

/** Checks one row from the library; returns null if it isn't usable. */
function clean(r) {
  if (!r || typeof r !== 'object') return null;
  const id = ALIAS[r.id] || r.id;
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{1,39}$/.test(id) || !KINDS.includes(r.kind)) return null;
  const name = String(r.name || '').replace(/[<>]/g, '').trim().slice(0, 60);
  if (!name) return null;
  const hex = /^#[0-9a-f]{6}$/i.test(r.hex || '') ? r.hex.toLowerCase() : null;
  const tile = Array.isArray(r.tile) && r.tile.length === 2 && r.tile.every((n) => Number.isFinite(n) && n >= 50 && n <= 5000) ? r.tile : null;
  return {
    id, name, kind: r.kind, hex, tile,
    style: STYLES.includes(r.style) ? r.style : null,
    uses: Array.isArray(r.uses) ? r.uses.filter((u) => typeof u === 'string') : [],
    texture: safeUrl(r.texture), thumb: safeUrl(r.thumb),
  };
}

/** Uses a library list (or the built-ins if it's empty or broken). Returns photo jobs to load. */
export function applyCatalogue(list) {
  const rows = Array.isArray(list) ? list.map(clean).filter(Boolean) : [];
  const finishes = BUILTIN.finishes.map((f) => ({ ...f }));
  const paints = BUILTIN.paints.map((p) => ({ ...p }));
  if (!rows.length) {
    replace(FINISHES, finishes); replace(PAINTS, paints);
    replace(BACKBOARD_FINISHES, BUILTIN.backboard); replace(CAB_COLOURS, BUILTIN.cab); replace(WORKTOPS, BUILTIN.tops);
    OFFERED.paints = null; OFFERED.panels = null;
    clearTextures();
    return [];
  }
  const fin = new Map(finishes.filter((f) => f.id !== 'paint').map((f) => [f.id, f]));
  const pnt = new Map(paints.map((p) => [p.id, p]));
  const order = [];
  const paintOrder = [];
  for (const r of rows) {
    if (r.kind === 'paint') {
      const p = pnt.get(r.id) || { id: r.id };
      Object.assign(p, { name: r.name, hex: r.hex || p.hex || '#d6c9b8', uses: r.uses });
      pnt.set(r.id, p);
      paintOrder.push(r.id);
    } else {
      const f = fin.get(r.id) || { id: r.id, grain: 0.9 };
      Object.assign(f, { name: r.name, kind: r.kind, style: r.style || f.style || null, uses: r.uses, tile: r.tile, photoUrl: r.texture, thumbUrl: r.thumb, photo: null, thumbPhoto: null });
      if (r.hex) f.base = rgb(r.hex);
      if (!f.base) f.base = [180, 170, 160];
      fin.set(r.id, f);
      order.push(r.id);
    }
  }
  // Offered first (in the library's order), then hidden built-ins (still drawable for older designs).
  const allFin = [...order.map((id) => fin.get(id)), ...[...fin.values()].filter((f) => !order.includes(f.id)), BUILTIN.finishes.find((f) => f.id === 'paint')];
  const allPaint = [...paintOrder.map((id) => pnt.get(id)), ...[...pnt.values()].filter((p) => !paintOrder.includes(p.id))];
  replace(FINISHES, allFin);
  replace(PAINTS, allPaint);
  const uses = (id, use) => (fin.get(id) || pnt.get(id)).uses?.includes(use);
  const paintsFor = (use) => paintOrder.filter((id) => uses(id, use));
  const finishesFor = (use) => order.filter((id) => uses(id, use));

  const bbPaints = paintsFor('backboard');
  replace(BACKBOARD_FINISHES, [...(bbPaints.length ? ['paint'] : []), ...finishesFor('backboard')]);
  if (!BACKBOARD_FINISHES.length) replace(BACKBOARD_FINISHES, ['paint']);
  OFFERED.paints = [...new Set([...bbPaints, ...paintsFor('panels')])];
  if (!OFFERED.paints.length) OFFERED.paints = paintOrder.length ? paintOrder : null;
  OFFERED.panels = finishesFor('panels');
  const cab = [...new Set([...paintsFor('cabinets'), ...paintsFor('shelving'), ...finishesFor('cabinets'), ...finishesFor('shelving')])];
  replace(CAB_COLOURS, cab.length ? cab : BUILTIN.cab);
  replace(WORKTOPS, ['match', ...finishesFor('worktops')]);
  clearTextures();
  return allFin.filter((f) => f.photoUrl || f.thumbUrl);
}

/**
 * Starting designs from the dashboard: renamed, reordered, hidden, redesigned or new.
 * A design saved there replaces the built-in layout; without one the built-in is used.
 */
export function applyTemplates(list) {
  TEMPLATE_DESIGNS.clear();
  const rows = (Array.isArray(list) ? list : []).filter((t) => t && typeof t.id === 'string' && /^[a-z0-9][a-z0-9-]{1,39}$/.test(t.id));
  const byId = new Map(rows.map((t) => [t.id, t]));
  const text = (v, max) => String(v || '').replace(/[<>]/g, '').trim().slice(0, max);
  const out = [];
  BUILT_IN_TEMPLATES.forEach((b, i) => {
    const r = byId.get(b.id);
    out.push({ id: b.id, name: (r && text(r.name, 60)) || b.name, desc: r ? text(r.desc, 120) : b.desc, sort: r && Number.isFinite(r.sort) ? r.sort : (i + 1) * 10, active: r ? r.active !== false : true });
  });
  for (const r of rows) {
    if (BUILT_IN_TEMPLATES.some((b) => b.id === r.id)) continue;
    if (!r.design || typeof r.design !== 'object' || !text(r.name, 60)) continue;   // a new one needs a layout
    out.push({ id: r.id, name: text(r.name, 60), desc: text(r.desc, 120), sort: Number.isFinite(r.sort) ? r.sort : 500, active: r.active !== false });
  }
  for (const r of rows) if (r.design && typeof r.design === 'object' && !Array.isArray(r.design)) TEMPLATE_DESIGNS.set(r.id, r.design);
  let shown = out.filter((t) => t.active).sort((a, b) => a.sort - b.sort);
  if (!shown.length) shown = BUILT_IN_TEMPLATES.map((t) => ({ ...t }));
  TEMPLATES.splice(0, TEMPLATES.length, ...shown.map(({ id, name, desc }) => ({ id, name, desc })));
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** Loads library photos in the background; onReady runs once some have arrived. */
export async function loadPhotos(jobs, onReady) {
  let any = false;
  await Promise.all(jobs.map(async (f) => {
    const [photo, thumb] = await Promise.all([f.photoUrl ? loadImage(f.photoUrl) : null, f.thumbUrl ? loadImage(f.thumbUrl) : null]);
    if (photo) { f.photo = photo; any = true; }
    if (thumb) { f.thumbPhoto = thumb; any = true; }
  }));
  if (any) { clearTextures(); onReady(); }
}

/** The library last seen on this device (so the studio opens straight away). */
export function cachedCatalogue() {
  try { const c = JSON.parse(localStorage.getItem(CACHE)); return c && Array.isArray(c.finishes) ? { finishes: c.finishes, templates: Array.isArray(c.templates) ? c.templates : [] } : null; } catch { return null; }
}

/** Fetches the latest library. Resolves to { finishes, templates }, or null if unavailable. */
export async function fetchCatalogue(api, timeout = 5000) {
  if (!api) return null;
  try {
    const res = await fetch(`${api}/studio-catalogue`, { signal: AbortSignal.timeout(timeout), credentials: 'omit' });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data && data.finishes)) return null;
    const lib = { finishes: data.finishes, templates: Array.isArray(data.templates) ? data.templates : [] };
    try { localStorage.setItem(CACHE, JSON.stringify({ ...lib, at: Date.now() })); } catch { /* fine */ }
    return lib;
  } catch { return null; }
}
