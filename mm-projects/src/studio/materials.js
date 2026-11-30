// Media Wall Studio: the material and profile library.
// Built-in finishes are below. catalogue.js replaces the lists customers can pick
// from with the library kept in the admin dashboard (names, colours, photos and
// where each finish is offered); built-ins stay drawable for older saved designs.
// Textures are painted in code once per finish and cached, unless the library
// has a photo for that finish.
import { makeNoise, seeded } from './textures.js';

/** Finishes. kind: wood | solid | stone | metal | paint. Names are generic until supplier products are confirmed. */
export const FINISHES = [
  { id: 'oak', name: 'Natural oak', kind: 'wood', base: [196, 152, 104], grain: 0.9 },
  { id: 'light-oak', name: 'Light oak', kind: 'wood', base: [222, 194, 152], grain: 0.75 },
  { id: 'smoked-oak', name: 'Smoked oak', kind: 'wood', base: [128, 98, 72], grain: 0.9 },
  { id: 'walnut', name: 'Walnut', kind: 'wood', base: [112, 78, 54], grain: 1 },
  { id: 'dark-walnut', name: 'Dark walnut', kind: 'wood', base: [70, 48, 34], grain: 1 },
  { id: 'black', name: 'Black', kind: 'solid', base: [34, 34, 36] },
  { id: 'grey', name: 'Grey', kind: 'solid', base: [124, 127, 128] },
  { id: 'cream', name: 'White / cream', kind: 'solid', base: [233, 226, 212] },
  { id: 'travertine', name: 'Travertine', kind: 'stone', base: [218, 202, 176], style: 'travertine' },
  { id: 'marble', name: 'Marble effect', kind: 'stone', base: [236, 233, 228], style: 'marble' },
  { id: 'concrete', name: 'Concrete effect', kind: 'stone', base: [166, 162, 155], style: 'concrete' },
  { id: 'stone-veneer', name: 'Natural stone veneer', kind: 'stone', base: [221, 214, 201], style: 'veneer' },
  { id: 'textured-stone', name: 'Textured stone', kind: 'stone', base: [216, 209, 195], style: 'rough' },
  { id: 'slate', name: 'Ivory slate', kind: 'stone', base: [205, 200, 186], style: 'slate' },
  { id: 'bronze', name: 'Aged bronze', kind: 'metal', base: [120, 92, 62], style: 'bronze' },
  { id: 'paint', name: 'Painted', kind: 'paint' },
];

/** Paint colours (also used for cabinets later). */
export const PAINTS = [
  { id: 'warm-white', name: 'Warm white', hex: '#efebe4' },
  { id: 'cream', name: 'Cream', hex: '#e8dfcc' },
  { id: 'cashmere', name: 'Cashmere', hex: '#d6c9b8' },
  { id: 'taupe', name: 'Taupe', hex: '#a69786' },
  { id: 'stone-grey', name: 'Stone grey', hex: '#aeaaa2' },
  { id: 'sage', name: 'Sage green', hex: '#8f9c87' },
  { id: 'anthracite', name: 'Anthracite', hex: '#3d4042' },
  { id: 'black', name: 'Black', hex: '#202021' },
];

/** Panel profiles. pitch in mm; finishes = which finish kinds suit it. */
export const PROFILES = [
  { id: 'slat', name: 'Acoustic slats', pitch: 40, depth: 22, finishes: ['wood', 'solid'], note: 'Timber slats on black acoustic felt' },
  { id: 'arc', name: 'Arc fluted', pitch: 30, depth: 18, finishes: ['wood', 'solid', 'stone', 'metal'] },
  { id: 'concave', name: 'Concave fluted', pitch: 30, depth: 18, finishes: ['wood', 'solid', 'stone', 'metal'] },
  { id: 'large-flute', name: 'Large fluted', pitch: 60, depth: 22, finishes: ['wood', 'solid', 'stone', 'metal'] },
  { id: 'ribbed', name: 'Ribbed', pitch: 20, depth: 12, finishes: ['wood', 'solid', 'stone'] },
  { id: 'flat', name: 'Flat panels', pitch: 1200, depth: 9, finishes: ['wood', 'solid', 'stone'] },
  { id: 'architectural', name: 'Architectural panels', pitch: 600, depth: 12, finishes: ['wood', 'solid', 'stone', 'paint'] },
  { id: 'stone', name: 'Stone veneer', pitch: 1200, depth: 4, finishes: ['stone'] },
  { id: 'painted', name: 'Painted wall', pitch: 0, depth: 0, finishes: ['paint'] },
];

/** What customers can pick from (null = every built-in). Set by catalogue.js. */
export const OFFERED = { paints: null, panels: null };
export const offeredPaints = () => PAINTS.filter((p) => !OFFERED.paints || OFFERED.paints.includes(p.id));

export const BACKBOARD_FINISHES = ['paint', 'oak', 'light-oak', 'walnut', 'dark-walnut', 'concrete', 'marble', 'travertine', 'stone-veneer', 'textured-stone', 'slate', 'bronze'];

export const finishById = (id) => FINISHES.find((f) => f.id === id) || FINISHES[0];
export const profileById = (id) => PROFILES.find((p) => p.id === id) || PROFILES[0];
export const paintById = (id) => PAINTS.find((p) => p.id === id) || PAINTS[0];
export const finishesFor = (profileId) => {
  const p = profileById(profileId);
  const list = FINISHES.filter((f) => p.finishes.includes(f.kind) && (!OFFERED.panels || OFFERED.panels.includes(f.id) || (f.id === 'paint' && offeredPaints().length)));
  return list.length ? list : FINISHES.filter((f) => p.finishes.includes(f.kind)).slice(0, 1);
};

// ------------------------------------------------------------------ textures
// Each texture covers TILE mm (width x height) of real surface.
export const TILE = { wood: [600, 3600], stone: [1200, 1200], solid: [600, 600], metal: [800, 800], paint: [700, 700] };

const cache = new Map();
/** Forget painted textures (after the library changes or a photo arrives). */
export function clearTextures() { cache.clear(); }

/** A photo texture from the library, drawn into a canvas (photos must allow cross-site use, which public storage does). */
function photoCanvas(img, max = 1024) {
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * scale));
  c.height = Math.max(1, Math.round(img.naturalHeight * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

function paint(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, gg, b] = fn(x, y);
    const i = (y * w + x) * 4;
    img.data[i] = clamp(r); img.data[i + 1] = clamp(gg); img.data[i + 2] = clamp(b); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Vertical wood grain (grain runs up the slats), tiling seamlessly. */
function wood(f, q) {
  const W = 256 * q, H = 768 * q;
  const { noise, fbm } = makeNoise(f.id.length * 7 + 3);
  const [R, G, B] = f.base;
  const k = f.grain;
  const half = paint(W, H, (x, y) => {
    const u = x / W, v = y / H;
    const warp = (fbm(u * 3, v * 2, 3, 3) - 0.5) * 2.2;
    const ring = Math.sin((u * 46 + warp * 2.6) * Math.PI);
    const line = Math.pow(0.5 + 0.5 * ring, 5);
    const fine = noise(u * 260, v * 7, 260) - 0.5;
    const cloud = fbm(u * 2, v * 3, 2, 2) - 0.5;
    const s = 1 - line * 0.2 * k + fine * 0.1 * k + cloud * 0.12;
    return [R * s, G * s, B * s];
  });
  // mirror the bottom half so the texture repeats without a visible seam
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H * 2;
  const g = c.getContext('2d');
  g.drawImage(half, 0, 0);
  g.save();
  g.translate(0, H * 2);
  g.scale(1, -1);
  g.drawImage(half, 0, 0);
  g.restore();
  return c;
}

function solid(f) {
  const { noise } = makeNoise(5);
  const [R, G, B] = f.base;
  return paint(128, 128, (x, y) => {
    const n = (noise(x / 2, y / 2, 64) - 0.5) * 0.05 + (noise(x / 16, y / 16, 8) - 0.5) * 0.03;
    return [R * (1 + n), G * (1 + n), B * (1 + n)];
  });
}

function stone(f, q) {
  const N = 384 * q;
  const { noise, fbm } = makeNoise(f.id.length * 13 + 1);
  const [R, G, B] = f.base;
  return paint(N, N, (x, y) => {
    const u = x / N, v = y / N;
    let s = 1, tint = [0, 0, 0];
    if (f.style === 'marble') {
      const w = fbm(u * 2, v * 2, 6, 2);
      const vein = Math.abs(Math.sin((u * 1 + v * 1 + w * 1.6) * Math.PI));
      const thin = Math.pow(1 - vein, 16) * 0.32, soft = Math.pow(1 - vein, 3) * 0.09;
      s = 1 - thin - soft + (fbm(u * 6, v * 6, 4, 6) - 0.5) * 0.06;
      tint = [-thin * 6, -thin * 4, 0];
    } else if (f.style === 'travertine') {
      const band = fbm(u * 1, v * 18, 4, 1) - 0.5;
      s = 1 + band * 0.2 + (noise(u * 90, v * 30, 90) - 0.5) * 0.05;
      tint = [band * 10, band * 6, 0];
    } else if (f.style === 'concrete') {
      s = 1 + (fbm(u * 6, v * 6, 5, 6) - 0.5) * 0.22 + (noise(u * 180, v * 180, 180) - 0.5) * 0.07;
      if (noise(u * 120, v * 120, 120) > 0.93) s -= 0.18;
    } else if (f.style === 'veneer' || f.style === 'rough' || f.style === 'slate') {
      // relief lit from the top left
      const amp = f.style === 'rough' ? 0.8 : f.style === 'veneer' ? 0.5 : 0.35;
      const sc = f.style === 'slate' ? 3 : f.style === 'veneer' ? 24 : 18;
      const h = f.style === 'veneer' ? (a, b) => fbm(a * 4, b * 16, 5, 4) : (a, b) => fbm(a * sc, b * sc * (f.style === 'slate' ? 3 : 1), 5, sc);
      const d = 1 / N;
      const dx = h(u + d, v) - h(u - d, v), dy = h(u, v + d) - h(u, v - d);
      s = 1 - (dx + dy) * 9 * amp + (h(u, v) - 0.5) * 0.18 * amp;
      if (f.style === 'slate') tint = [(fbm(u * 2, v * 2, 2, 2) - 0.5) * 18, (fbm(u * 2, v * 2, 2, 2) - 0.5) * 12, 0];
    } else if (f.style === 'bronze') {
      const m = fbm(u * 5, v * 5, 5, 5);
      s = 0.8 + m * 0.5 + (noise(u * 200, v * 30, 200) - 0.5) * 0.12;
      tint = [m * 30, m * 18, m * 2];
    }
    return [R * s + tint[0], G * s + tint[1], B * s + tint[2]];
  });
}

function stoneCanvas(f, q) {
  const c = stone(f, q); // travertine pores are drawn on top

  if (f.style === 'travertine') {
    const g = c.getContext('2d');
    const rand = seeded(3);
    const N = c.width;
    for (let i = 0; i < 150 * q; i++) {
      const x = rand() * N, y = rand() * N, w = (1.2 + rand() * 4) * q, h = (0.4 + rand() * 0.8) * q;
      g.fillStyle = `rgba(150,124,92,${0.12 + rand() * 0.16})`;
      g.beginPath();
      g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

/** Texture canvas for a finish (paint gets a plaster-like tint of its colour). */
export function textureFor(finishId, paintId, q = 1) {
  const key = `${finishId}:${paintId || ''}:${q}`;
  if (cache.has(key)) return cache.get(key);
  const f = finishById(finishId);
  let c;
  if (f.photo && f.kind !== 'paint') c = photoCanvas(f.photo);
  else if (f.kind === 'wood') c = wood(f, q);
  else if (f.kind === 'stone' || f.kind === 'metal') c = stoneCanvas(f, q);
  else if (f.kind === 'paint') {
    const hex = paintById(paintId).hex;
    const base = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    c = solid({ base });
  } else c = solid(f);
  const out = { canvas: c, url: c.toDataURL('image/jpeg', 0.86), tile: (f.photo && f.tile) || TILE[f.kind] || TILE.solid };
  cache.set(key, out);
  return out;
}

/** Small square swatch image (data URL) for a finish or paint, for the picker. */
export function swatchFor(finishId, paintId) {
  const key = `sw:${finishId}:${paintId || ''}`;
  if (cache.has(key)) return cache.get(key);
  const f = finishById(finishId);
  const t = textureFor(finishId, paintId, 1);
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  const src = f.thumbPhoto ? photoCanvas(f.thumbPhoto, 192) : t.canvas;
  const sw = Math.min(src.width, src.height);
  g.drawImage(src, 0, 0, sw, sw, 0, 0, 96, 96);
  const url = c.toDataURL('image/jpeg', 0.85);
  cache.set(key, url);
  return url;
}

/** Swatch showing a profile in a finish (slats, flutes...) for the picker. */
export function profileSwatch(profileId, finishId, paintId) {
  const key = `pf:${profileId}:${finishId}:${paintId || ''}`;
  if (cache.has(key)) return cache.get(key);
  const p = profileById(profileId);
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  g.drawImage(textureFor(finishId, paintId, 1).canvas, 0, 0, 96, 96);
  const px = 96 / 240; // swatch shows 240 mm
  const pitch = p.pitch * px;
  const shade = (x0, w, stops) => {
    const gr = g.createLinearGradient(x0, 0, x0 + w, 0);
    for (const [o, col] of stops) gr.addColorStop(o, col);
    g.fillStyle = gr;
    g.fillRect(x0, 0, w, 96);
  };
  if (p.id === 'slat') for (let x = 0; x < 96; x += pitch) { shade(x, pitch * 0.675, [[0, 'rgba(255,255,255,.14)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.22)']]); g.fillStyle = '#121212'; g.fillRect(x + pitch * 0.675, 0, pitch * 0.325, 96); }
  else if (p.id === 'arc' || p.id === 'large-flute') for (let x = 0; x < 96; x += pitch) shade(x, pitch, [[0, 'rgba(0,0,0,.3)'], [0.3, 'rgba(255,255,255,.16)'], [0.6, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.32)']]);
  else if (p.id === 'concave') for (let x = 0; x < 96; x += pitch) shade(x, pitch, [[0, 'rgba(255,255,255,.2)'], [0.35, 'rgba(0,0,0,.2)'], [0.75, 'rgba(0,0,0,.04)'], [1, 'rgba(255,255,255,.2)']]);
  else if (p.id === 'ribbed') for (let x = 0; x < 96; x += pitch) { shade(x, pitch * 0.7, [[0, 'rgba(255,255,255,.1)'], [1, 'rgba(0,0,0,.1)']]); g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(x + pitch * 0.7, 0, pitch * 0.3, 96); }
  else if (p.id === 'architectural') { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(46, 0, 4, 96); g.fillRect(0, 46, 96, 4); }
  else if (p.id === 'flat' || p.id === 'stone') { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(47, 0, 2, 96); }
  const url = c.toDataURL('image/jpeg', 0.85);
  cache.set(key, url);
  return url;
}
