// Media Wall Studio: the page controller (steps, options, preview controls, saving).
import { defaultDesign, normalise, checks, layout, summary, tvSize, TV_SIZES, ITEM_TYPES, CABLE_OPTIONS, TYPICAL_ROOM, LIMITS, PLACEMENTS, placementRects } from './model.js';
import { PAINTS, PROFILES, BACKBOARD_FINISHES, finishById, finishesFor, swatchFor, profileSwatch } from './materials.js';
import { WallView, webglAvailable } from './scene.js';
import { dimensionsSvg } from './dimensions.js';

const STORE = 'mm-media-wall:v1';
const root = document.getElementById('mw');
const $ = (sel, el = root) => el.querySelector(sel);
const $$ = (sel, el = root) => [...el.querySelectorAll(sel)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const ICON = {
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  expand: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  shrink: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  reset: '<path d="M4 4v6h6"/><path d="M5.5 15a7 7 0 1 0 1.6-7.3L4 10"/>',
  star: '<path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>',
};
const icon = (name, size = 18) => `<svg class="mw-i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

// Little front-view drawings for the option cards (64 x 40).
const ill = (inner) => `<svg class="mw-ill" viewBox="0 0 64 40" aria-hidden="true"><rect class="mw-ill__wall" x="2" y="2" width="60" height="33" rx="2"/><path class="mw-ill__floor" d="M2 35.5h60"/>${inner}</svg>`;
const TVR = (x = 22, y = 11, w = 20, h = 11) => `<rect class="mw-ill__tv" x="${x}" y="${y}" width="${w}" height="${h}" rx="1"/>`;
const SLATS = (x0, x1) => Array.from({ length: Math.floor((x1 - x0) / 3) }, (_, i) => `<path class="mw-ill__line" d="M${x0 + 1.5 + i * 3} 3v32"/>`).join('');
const ILL = {
  tvOn: ill(TVR()),
  tvOff: ill(SLATS(4, 60)),
  surface: ill(`<rect class="mw-ill__soft" x="23.5" y="12.5" width="20" height="11" rx="1"/>${TVR()}`),
  recessed: ill(`<rect class="mw-ill__line" x="19.5" y="8.5" width="25" height="17" rx="1"/>${TVR()}`),
  sbNone: ill(TVR(22, 12)),
  sbBelow: ill(`${TVR(22, 9)}<rect class="mw-ill__tv" x="26" y="23" width="12" height="2" rx="1"/>`),
  sbAbove: ill(`${TVR(22, 14)}<rect class="mw-ill__tv" x="26" y="9" width="12" height="2" rx="1"/>`),
  bbOn: ill(`<rect class="mw-ill__fill" x="14" y="6" width="36" height="22" rx="1"/>${TVR()}`),
  bbOff: ill(TVR()),
  bbAuto: ill(`<rect class="mw-ill__fill" x="17" y="7" width="30" height="19" rx="1"/>${TVR()}`),
  bbCustom: ill(`<rect class="mw-ill__fill" x="8" y="5" width="48" height="25" rx="1"/>${TVR()}`),
  square: ill(`<rect class="mw-ill__fill" x="14" y="7" width="36" height="21"/>`),
  rounded: ill(`<rect class="mw-ill__fill" x="14" y="7" width="36" height="21" rx="7"/>`),
  door: ill(`<rect class="mw-ill__fill" x="8" y="12" width="12" height="23"/>`),
  window: ill(`<rect class="mw-ill__fill" x="22" y="8" width="20" height="16"/><path class="mw-ill__line" d="M32 8v16"/>`),
  radiator: ill(`<rect class="mw-ill__fill" x="20" y="25" width="24" height="7"/><path class="mw-ill__line" d="M24 26v5M28 26v5M32 26v5M36 26v5M40 26v5"/>`),
  socket: ill(`<rect class="mw-ill__fill" x="44" y="26" width="6" height="4" rx="1"/>`),
  full: ill(SLATS(3, 61)),
  left: ill(SLATS(3, 19)),
  right: ill(SLATS(45, 61)),
  both: ill(SLATS(3, 17) + SLATS(47, 61)),
  centre: ill(SLATS(18, 46)),
  'behind-tv': ill(SLATS(15, 49) + TVR()),
};

const TABS = [
  { id: 'room', label: 'Room & Dimensions', title: 'Your wall', lead: 'Tell us the size of the wall. Everything in the preview is drawn to scale.' },
  { id: 'tv', label: 'TV', title: 'Your TV', lead: 'Choose a screen size and where it sits on the wall.' },
  { id: 'backboard', label: 'Backboard', title: 'Backboard', lead: 'A feature panel that frames the TV, hides cables and can glow with LED light.' },
  { id: 'cabinets', label: 'Cabinets', soon: true, lead: 'Floating or floor-standing storage, made to fit your wall.', items: ['Width, height, depth and number of units', 'Handleless, push-to-open or handled doors and drawers', 'Rounded or square ends', 'Cashmere, taupe, stone grey, sage, oak, walnut and more'] },
  { id: 'panels', label: 'Wall Panels', title: 'Wall panels', lead: 'Add texture across the whole wall or just parts of it. Mix finishes if you like.' },
  { id: 'shelving', label: 'Shelving', soon: true, lead: 'Tall shelving and display units on one or both sides.', items: ['Open, enclosed or glass-fronted', 'Number of shelves and spacing', 'Lit shelves and vertical LED channels', 'Floating shelves and recessed niches'] },
  { id: 'lighting', label: 'Lighting', soon: true, lead: 'The finishing touch that makes a media wall glow.', items: ['LED behind the backboard, under and over cabinets', 'Shelf, niche and ceiling lighting', 'Warm, natural or cool white', 'Brightness, and compare on and off'] },
  { id: 'fireplace', label: 'Fireplace', soon: true, lead: 'An optional electric fire built into the wall.', items: ['Linear, recessed or built into cabinetry', 'Size and position', 'Stone-effect hearth', 'Clearance guidance (checked at survey)'] },
  { id: 'finishes', label: 'Room Finishes', soon: true, lead: 'Make the room look like yours.', items: ['Wall and ceiling colour', 'Carpet, laminate, LVT, timber, herringbone or tiles', 'Skirting boards'] },
  { id: 'review', label: 'Review & Enquiry', title: 'Your design', lead: 'Check everything looks right. You can go back and change anything.' },
];

// ------------------------------------------------------------------ state
let design = defaultDesign();
const ui = { tab: 'room', measure: false, light: 'day', visited: new Set(['room']), selected: null, restored: false, open: new Set() };
const history = { past: [], future: [] };
let committed = JSON.stringify(design);

function load() {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return;
    const saved = JSON.parse(raw);
    design = normalise(saved.design);
    committed = JSON.stringify(design);
    if (saved.ui) {
      ui.measure = saved.ui.measure === true;
      ui.light = saved.ui.light === 'evening' ? 'evening' : 'day';
      if (TABS.some((t) => t.id === saved.ui.tab)) ui.tab = saved.ui.tab;
      (saved.ui.visited || []).forEach((t) => ui.visited.add(t));
    }
    ui.restored = true;
  } catch { /* storage blocked or old data: start fresh */ }
}

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify({ design, ui: { measure: ui.measure, light: ui.light, tab: ui.tab, visited: [...ui.visited] }, savedAt: new Date().toISOString() }));
  } catch { /* private mode: the design still works, it just isn't remembered */ }
}

/** Record the current design as a step that Undo can go back to. */
function commit() {
  design = normalise(design);
  const now = JSON.stringify(design);
  if (now !== committed) {
    history.past.push(committed);
    if (history.past.length > 80) history.past.shift();
    history.future = [];
    committed = now;
  }
  save();
  refresh();
}

function undo() {
  if (!history.past.length) return;
  history.future.push(committed);
  committed = history.past.pop();
  design = JSON.parse(committed);
  save();
  refresh({ panel: true });
}

function redo() {
  if (!history.future.length) return;
  history.past.push(committed);
  committed = history.future.pop();
  design = JSON.parse(committed);
  save();
  refresh({ panel: true });
}

const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], obj);
  target[last] = value;
}

/** When the wall gets wider or narrower, keep things where they belong. */
function rescaleWidth(prev, next) {
  if (!prev || prev === next) return;
  const k = next / prev;
  for (const s of design.panels) {
    const atLeft = s.x <= 1, atRight = s.x + s.w >= prev - 1;
    if (atLeft && atRight) { s.x = 0; s.w = next; }
    else if (atRight) s.x = Math.max(0, next - s.w);
    else if (!atLeft) s.x = Math.round(((s.x + s.w / 2) * k - s.w / 2) / 10) * 10;
  }
  for (const it of design.room.items) it.x = Math.max(0, Math.round(((it.x + it.w / 2) * k - it.w / 2) / 10) * 10);
  design.tv.offsetX = Math.round((design.tv.offsetX * k) / 10) * 10;
  design.backboard.offsetX = Math.round((design.backboard.offsetX * k) / 10) * 10;
}

/** A TV size that suits the wall and the viewing distance. */
function recommendedTv() {
  const dist = Math.max(1500, design.room.depth - 900);
  const byDistance = dist / 1.8 / 25.4;
  const byWall = (design.room.width * 0.5) / 25.4 / 0.8716;
  const target = Math.min(byDistance, byWall);
  return [...TV_SIZES].reverse().find((n) => n <= target) || TV_SIZES[0];
}

// ------------------------------------------------------------------ preview
let view = null;
const stage = $('#mw-stage');
const overlay = $('#mw-overlay');

function drawOverlay() {
  if (!view) return;
  overlay.setAttribute('viewBox', `0 0 ${view.cw} ${view.ch}`);
  overlay.innerHTML = dimensionsSvg(view, normalise(design), { measure: ui.measure, selected: ui.selected });
}

function startPreview() {
  if (!webglAvailable()) {
    stage.classList.add('is-fallback');
    $('#mw-loading').innerHTML = '<p><strong>The live preview can’t run on this browser.</strong><br>You can still plan your wall here and send it to us.</p>';
    return;
  }
  try {
    view = new WallView(stage, { onRender: drawOverlay });
    view.setLight(ui.light);
    view.setDesign(normalise(design));
    stage.classList.add('is-ready');
  } catch (err) {
    console.error(err);
    stage.classList.add('is-fallback');
    $('#mw-loading').innerHTML = '<p><strong>The live preview couldn’t start.</strong><br>Try refreshing the page.</p>';
  }
}

// ------------------------------------------------------------------ building blocks
const idOf = (path) => path.replace(/\./g, '-');

/** A size or position: slider plus an editable number, always in step. */
const dim = ({ path, label, min, max, step = 10, unit = 'mm', extra = '', hint = '' }) => {
  const v = getPath(design, path);
  const lo = Math.floor(Math.min(min, v) / step) * step, hi = Math.ceil(Math.max(max, v) / step) * step;
  return `<div class="mw-field mw-dim">
  <div class="mw-dim__row"><label for="f-${idOf(path)}">${esc(label)}</label>${extra}
    <div class="mw-num mw-num--compact"><input id="f-${idOf(path)}" type="number" inputmode="numeric" data-path="${path}" min="${min}" step="${step}" value="${esc(v)}"><span class="mw-num__unit">${unit}</span></div></div>
  <input id="s-${idOf(path)}" class="mw-range" type="range" data-path="${path}" min="${lo}" max="${hi}" step="${step}" value="${esc(v)}" aria-label="${esc(label)}">
  ${hint ? `<p class="mw-hint">${hint}</p>` : ''}
</div>`;
};

/** Picture cards for a choice. options: [value, label, illustration, note?] */
const cards = (path, options, label, cls = '') => `<div class="mw-field">
  ${label ? `<span class="mw-label" id="l-${idOf(path)}">${esc(label)}</span>` : ''}
  <div class="mw-cards ${cls}" role="radiogroup"${label ? ` aria-labelledby="l-${idOf(path)}"` : ` aria-label="${esc(path)}"`}>
  ${options.map(([value, text, art, note]) => {
    const on = String(getPath(design, path)) === String(value);
    return `<button type="button" role="radio" aria-checked="${on}" class="mw-card${on ? ' is-on' : ''}" data-set="${path}" data-value="${esc(value)}">${art || ''}<span class="mw-card__text"><span class="mw-card__label">${esc(text)}</span>${note ? `<span class="mw-card__note">${esc(note)}</span>` : ''}</span></button>`;
  }).join('')}
  </div></div>`;

/** Plain buttons that look like cards (actions rather than choices). */
const actionCards = (attr, options, cls = '') => `<div class="mw-cards ${cls}">${options.map(([value, text, art]) => `<button type="button" class="mw-card mw-card--add" ${attr}="${esc(value)}">${art}<span class="mw-card__label">${icon('plus', 14)}${esc(text)}</span></button>`).join('')}</div>`;

const toggle = (path, text) => `<label class="mw-switch"><input type="checkbox" role="switch" data-bool="${path}"${getPath(design, path) ? ' checked' : ''}><span class="mw-switch__track" aria-hidden="true"></span><span>${text}</span></label>`;

const chips = (path, values, fmt, label) => `<div class="mw-field">${label ? `<span class="mw-label">${esc(label)}</span>` : ''}<div class="mw-chips" role="radiogroup"${label ? ` aria-label="${esc(label)}"` : ''}>${values.map((v) => {
  const on = String(getPath(design, path)) === String(v);
  return `<button type="button" role="radio" aria-checked="${on}" class="mw-chip${on ? ' is-on' : ''}" data-set="${path}" data-value="${esc(v)}">${fmt(v)}</button>`;
}).join('')}</div></div>`;

const more = (id, summaryText, body) => `<details class="mw-more" data-more="${id}"${ui.open.has(id) ? ' open' : ''}><summary>${esc(summaryText)}</summary><div class="mw-more__body">${body}</div></details>`;

function notesFor(part) {
  const list = checks(normalise(design)).filter((c) => !part || c.part === part);
  if (!list.length) return '';
  return `<ul class="mw-notes" role="list">${list.map((c) => `<li class="mw-note mw-note--${c.level}">${icon(c.level === 'warn' ? 'alert' : 'info', 16)}<span>${esc(c.msg)}</span></li>`).join('')}</ul>`;
}

// Swatch pictures are painted once, then reused straight away on later redraws (no flicker).
const swatchUrls = new Map();
const swatchStyle = (key, paintHex) => {
  if (paintHex) return ` style="background:${paintHex}"`;
  const url = swatchUrls.get(key);
  return url ? ` style="background-image:url(${url})" data-done="1"` : '';
};

const finishPicker = (path, ids, current, currentPaint) => `<div class="mw-swatches" role="radiogroup" aria-label="Finish">
  ${ids.map((id) => {
    const on = id === current;
    const key = `f:${id}`;
    return `<button type="button" role="radio" aria-checked="${on}" class="mw-sw${on ? ' is-on' : ''}" data-set="${path}" data-value="${id}">
      <span class="mw-sw__img" data-sw="${key}"${swatchStyle(key, id === 'paint' ? PAINTS.find((c) => c.id === currentPaint).hex : null)}></span>
      <span class="mw-sw__name">${esc(id === 'paint' ? 'Painted' : finishById(id).name)}</span></button>`;
  }).join('')}
</div>`;

const paintPicker = (path, current) => `<div class="mw-field"><span class="mw-label">Colour: <strong>${esc(PAINTS.find((c) => c.id === current).name)}</strong></span>
  <div class="mw-colours" role="radiogroup" aria-label="Paint colour">
  ${PAINTS.map((c) => `<button type="button" role="radio" aria-checked="${c.id === current}" class="mw-colour${c.id === current ? ' is-on' : ''}" data-set="${path}" data-value="${c.id}" title="${esc(c.name)}" aria-label="${esc(c.name)}"><span style="background:${c.hex}"></span></button>`).join('')}
  </div></div>`;

const profilePicker = (path, sec) => `<div class="mw-swatches mw-swatches--profiles" role="radiogroup" aria-label="Panel type">
  ${PROFILES.map((p) => {
    const on = p.id === sec.profile;
    const fin = p.finishes.includes(finishById(sec.finish).kind) ? sec.finish : finishesFor(p.id)[0].id;
    const key = `p:${p.id}:${fin}:${sec.paint}`;
    return `<button type="button" role="radio" aria-checked="${on}" class="mw-sw${on ? ' is-on' : ''}" data-set="${path}" data-value="${p.id}">
      <span class="mw-sw__img" data-sw="${key}"${swatchStyle(key, p.id === 'painted' ? PAINTS.find((c) => c.id === sec.paint).hex : null)}></span><span class="mw-sw__name">${esc(p.name)}</span></button>`;
  }).join('')}
</div>`;

function fillSwatches() {
  const todo = $$('[data-sw]').filter((el) => !el.dataset.done && !el.style.background);
  const step = () => {
    const el = todo.shift();
    if (!el) return;
    const key = el.dataset.sw;
    const [kind, a, b, c] = key.split(':');
    const url = kind === 'f' ? swatchFor(a) : kind === 'p' && a !== 'painted' ? profileSwatch(a, b, c) : null;
    if (url) { swatchUrls.set(key, url); el.style.backgroundImage = `url(${url})`; }
    el.dataset.done = '1';
    setTimeout(step, 0);
  };
  setTimeout(step, 20);
}

// ------------------------------------------------------------------ steps
function roomPanel() {
  const r = design.room;
  const counts = {};
  const items = r.items.map((it, i) => {
    counts[it.type] = (counts[it.type] || 0) + 1;
    const t = ITEM_TYPES[it.type];
    const base = `room.items.${i}`;
    return `<li class="mw-item" data-item="${esc(it.id)}">
      <div class="mw-item__head"><strong>${t.label} ${counts[it.type]}</strong>
        <button type="button" class="mw-icon-btn" data-remove="${i}" aria-label="Remove ${t.label} ${counts[it.type]}">${icon('trash', 17)}</button></div>
      ${dim({ path: `${base}.x`, label: 'From the left corner', min: 0, max: Math.max(0, r.width - it.w) })}
      ${t.onFloor ? '' : dim({ path: `${base}.y`, label: 'Up from the floor', min: 0, max: Math.max(0, r.height - it.h) })}
      ${more(`item-${it.id}`, 'Change its size', `${dim({ path: `${base}.w`, label: 'Width', min: 50, max: Math.min(r.width, it.type === 'socket' ? 400 : 3000) })}${dim({ path: `${base}.h`, label: 'Height', min: 50, max: Math.min(r.height, it.type === 'socket' ? 300 : 2400) })}`)}
    </li>`;
  }).join('');
  return `<div class="mw-section">
    ${r.approx ? `<p class="mw-approx">${icon('info', 16)}<span>We’ve started with a typical living room wall. Just change the sizes to match yours.</span></p>` : ''}
    ${dim({ path: 'room.width', label: 'Wall width', min: 1500, max: 8000, hint: 'Corner to corner, along the floor.' })}
    ${dim({ path: 'room.height', label: 'Ceiling height', min: 2000, max: 3600, hint: 'Floor to ceiling. Most UK homes are 2300 to 2500 mm.' })}
    ${r.approx ? '' : '<button type="button" class="mw-link mw-link--small" data-action="typical">Not sure? Use typical sizes</button>'}
    ${more('room-depth', 'Room depth (helps us suggest a TV size)', dim({ path: 'room.depth', label: 'From this wall to the wall opposite', min: 2000, max: 9000 }))}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Anything on this wall?</h3>
    <p class="mw-lead">Add doors, windows, radiators or sockets so the design works around them.</p>
    ${items ? `<ul class="mw-items" role="list">${items}</ul>` : ''}
    ${actionCards('data-add', Object.entries(ITEM_TYPES).map(([k, t]) => [k, t.label, ILL[k]]), 'mw-cards--4')}
    ${notesFor('room')}
  </div>`;
}

function tvPanel() {
  const tv = design.tv;
  const W = design.room.width;
  const s = tvSize(tv);
  const onOff = cards('tv.on', [[true, 'Add a TV', ILL.tvOn], [false, 'No TV', ILL.tvOff, 'Feature wall only']], '', 'mw-cards--2');
  if (!tv.on) return `<div class="mw-section">${onOff}<p class="mw-hint">Without a TV, your wall becomes a decorative feature wall. You can add one back at any time.</p></div>`;
  const rec = recommendedTv();
  return `<div class="mw-section">${onOff}</div>
  <div class="mw-section">
    <h3 class="mw-h3">Screen size</h3>
    <div class="mw-chips" role="radiogroup" aria-label="Screen size">
      ${TV_SIZES.map((n) => { const on = !tv.custom && tv.size === n; return `<button type="button" role="radio" aria-checked="${on}" class="mw-chip mw-chip--tv${on ? ' is-on' : ''}${n === rec ? ' is-rec' : ''}" data-size="${n}">${n}″${n === rec ? '<span class="mw-chip__tag">Suits your room</span>' : ''}</button>`; }).join('')}
    </div>
    <p class="mw-hint">${tv.custom ? 'Your TV is' : `A ${tv.size}″ TV is about`} <strong>${s.w} × ${s.h} mm</strong>.</p>
    ${more('tv-exact', 'Know your TV’s exact size?', `${toggle('tv.custom', 'Use my TV’s exact size')}${tv.custom ? `${dim({ path: 'tv.w', label: 'TV width', min: 500, max: 2500 })}${dim({ path: 'tv.h', label: 'TV height', min: 300, max: 1500 })}` : dim({ path: 'tv.size', label: 'Screen size', unit: 'inch', step: 1, min: LIMITS.tvSize[0], max: 100 })}`)}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Position</h3>
    ${dim({ path: 'tv.centreY', label: 'Height to the middle of the TV', min: 700, max: Math.max(800, design.room.height - 400), hint: 'About 1100 to 1250 mm suits most sofas.' })}
    ${dim({ path: 'tv.offsetX', label: 'Left or right', min: -Math.round(W / 2 - s.w / 2), max: Math.round(W / 2 - s.w / 2), extra: tv.offsetX ? '<button type="button" class="mw-pill-btn" data-action="centre-tv">Centre</button>' : '<span class="mw-tag">Centred</span>' })}
    ${cards('tv.mount', [['surface', 'On the wall', ILL.surface], ['recessed', 'Set into the wall', ILL.recessed]], 'Mounting', 'mw-cards--2')}
  </div>
  <div class="mw-section">
    ${cards('tv.soundbar', [['none', 'None', ILL.sbNone], ['below', 'Below', ILL.sbBelow], ['above', 'Above', ILL.sbAbove]], 'Soundbar', 'mw-cards--3')}
    ${chips('tv.cables', CABLE_OPTIONS.map(([k]) => k), (k) => esc(CABLE_OPTIONS.find(([x]) => x === k)[1]), 'Cables')}
    ${notesFor('tv')}
  </div>`;
}

function backboardPanel() {
  const B = design.backboard;
  const L = layout(normalise(design));
  const onOff = cards('backboard.on', [[true, 'Add a backboard', ILL.bbOn], [false, 'No backboard', ILL.bbOff]], '', 'mw-cards--2');
  if (!B.on) return `<div class="mw-section">${onOff}</div>`;
  const W = design.room.width, H = design.room.height;
  const hasTv = Boolean(L.tv);
  return `<div class="mw-section">${onOff}</div>
  <div class="mw-section">
    <h3 class="mw-h3">Finish</h3>
    ${finishPicker('backboard.finish', BACKBOARD_FINISHES, B.finish, B.paint)}
    ${B.finish === 'paint' ? paintPicker('backboard.paint', B.paint) : ''}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Size</h3>
    ${cards('backboard.auto', [[true, hasTv ? 'Fit around the TV' : 'Standard size', ILL.bbAuto, 'We size it for you'], [false, 'My own size', ILL.bbCustom]], '', 'mw-cards--2')}
    ${B.auto ? `<p class="mw-hint">${Math.round(L.backboard.w)} × ${Math.round(L.backboard.h)} mm${hasTv ? ', centred on the TV' : ''}.</p>` : `
    ${dim({ path: 'backboard.w', label: 'Width', min: 600, max: W })}
    ${dim({ path: 'backboard.h', label: 'Height', min: 400, max: H - 200 })}
    ${dim({ path: 'backboard.centreY', label: 'Height to the middle', min: 400, max: H - 200 })}
    ${dim({ path: 'backboard.offsetX', label: 'Left or right', min: -Math.round(W / 2), max: Math.round(W / 2), extra: B.offsetX ? '<button type="button" class="mw-pill-btn" data-action="centre-bb">Centre</button>' : '<span class="mw-tag">Centred</span>' })}`}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Shape</h3>
    ${cards('backboard.corners', [['square', 'Square corners', ILL.square], ['rounded', 'Rounded corners', ILL.rounded]], '', 'mw-cards--2')}
    ${B.corners === 'rounded' ? dim({ path: 'backboard.radius', label: 'Corner roundness', min: 10, max: 300 }) : ''}
    ${chips('backboard.t', [18, 25, 36, 50, 75, 100], (t) => `${t} mm`, 'How far it stands off the wall')}
  </div>
  <div class="mw-section">
    ${toggle('backboard.led', 'Warm LED glow around the edge')}
    <p class="mw-hint">Tap the moon under the preview to see it in the evening.</p>
    ${notesFor('backboard')}
  </div>`;
}

function panelsPanel() {
  const W = design.room.width, H = design.room.height;
  const placeArt = PLACEMENTS.map(([k, t]) => [k, t, ILL[k]]);
  const sections = design.panels.map((sec, i) => {
    const base = `panels.${i}`;
    const fins = finishesFor(sec.profile).map((f) => f.id);
    return `<li class="mw-item mw-sec" data-section="${esc(sec.id)}">
      <div class="mw-item__head"><strong>${design.panels.length > 1 ? `Section ${i + 1}` : 'Your panelling'}</strong>
        <button type="button" class="mw-icon-btn" data-remove-panel="${i}" aria-label="Remove section ${i + 1}">${icon('trash', 17)}</button></div>
      <span class="mw-label">Style</span>
      ${profilePicker(`${base}.profile`, sec)}
      ${fins[0] !== 'paint' ? `<span class="mw-label">Finish</span>${finishPicker(`${base}.finish`, fins, sec.finish, sec.paint)}` : ''}
      ${sec.finish === 'paint' ? paintPicker(`${base}.paint`, sec.paint) : ''}
      <span class="mw-label">Where</span>
      <div class="mw-cards mw-cards--3 mw-cards--small">${placeArt.filter(([k]) => k !== 'both').map(([k, t, art]) => `<button type="button" class="mw-card" data-place="${i}:${k}">${art}<span class="mw-card__label">${t}</span></button>`).join('')}</div>
      ${more(`sec-${sec.id}`, 'Fine-tune the size and position', `
        ${dim({ path: `${base}.w`, label: 'Width', min: 100, max: W })}
        ${dim({ path: `${base}.x`, label: 'From the left corner', min: 0, max: Math.max(0, W - sec.w) })}
        ${toggle(`${base}.fullHeight`, 'Floor to ceiling')}
        ${sec.fullHeight ? '' : `${dim({ path: `${base}.h`, label: 'Height', min: 100, max: H })}${dim({ path: `${base}.y`, label: 'Up from the floor', min: 0, max: Math.max(0, H - sec.h) })}`}`)}
    </li>`;
  }).join('');
  return `<div class="mw-section">
    ${sections ? `<ul class="mw-items" role="list">${sections}</ul>` : '<p class="mw-hint">No panelling at the moment: the wall is plain plaster. Pick where you’d like some below.</p>'}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">${design.panels.length ? 'Add another section' : 'Add panelling'}</h3>
    ${actionCards('data-addpanel', placeArt, 'mw-cards--3')}
    ${notesFor('panels')}
  </div>`;
}

function reviewPanel() {
  const d = normalise(design);
  return `<div class="mw-section">
    <dl class="mw-summary">${summary(d).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${notesFor(null) || `<p class="mw-ok">${icon('check', 16)}<span>Everything fits. Nice work.</span></p>`}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Send your design</h3>
    <p class="mw-coming">Soon you’ll be able to download your design and send it to us for a free, no-obligation quote here.</p>
  </div>
  <div class="mw-section">
    <div class="mw-reset" id="mw-reset">
      <button type="button" class="mw-link" data-action="ask-reset">Start again with a fresh design</button>
    </div>
  </div>`;
}

function soonPanel(tab) {
  return `<div class="mw-section">
    <p class="mw-lead">${esc(tab.lead)}</p>
    <ul class="mw-next-up" role="list">${tab.items.map((t) => `<li>${icon('check', 16)}<span>${esc(t)}</span></li>`).join('')}</ul>
    <p class="mw-coming">Coming soon to the Design Studio. Tap Continue to carry on.</p>
  </div>`;
}

// ------------------------------------------------------------------ rendering
function renderTabs() {
  const warn = new Set(checks(normalise(design)).filter((c) => c.level === 'warn').map((c) => c.part));
  const nav = $('#mw-tabs');
  nav.innerHTML = TABS.map((t, i) => {
    const on = t.id === ui.tab;
    const done = !on && ui.visited.has(t.id) && !t.soon;
    const mark = warn.has(t.id) ? '<span class="mw-step__dot" title="Something to check"></span>' : done ? `<span class="mw-step__mark">${icon('check', 16)}</span>` : t.soon ? '<span class="mw-step__soon">Soon</span>' : '';
    return `<button type="button" role="tab" id="tab-${t.id}" aria-selected="${on}" aria-controls="mw-body" class="mw-step${on ? ' is-on' : ''}${done ? ' is-done' : ''}${t.soon ? ' is-soon' : ''}" data-tab="${t.id}">
      <span class="mw-step__n">${i + 1}</span><span class="mw-step__label">${esc(t.label)}</span>${mark}
    </button>`;
  }).join('');
  const active = $(`#tab-${ui.tab}`);
  if (active && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: active.offsetLeft - nav.clientWidth / 2 + active.offsetWidth / 2, behavior: 'smooth' });
}

const RESETTABLE = ['room', 'tv', 'backboard', 'panels'];

function renderPanel() {
  const tab = TABS.find((t) => t.id === ui.tab) || TABS[0];
  const idx = TABS.indexOf(tab);
  const body = $('#mw-body');
  const restore = ui.restored ? `<div class="mw-restored" role="status">${icon('check', 16)}<span>Welcome back. We’ve kept your design.</span><button type="button" class="mw-icon-btn" data-action="dismiss-restored" aria-label="Dismiss">${icon('close', 16)}</button></div>` : '';
  const head = `<div class="mw-head">
    <p class="mw-stepof">Step ${idx + 1} of ${TABS.length}</p>
    <div class="mw-head__row"><h2 class="mw-h">${esc(tab.title || tab.label)}</h2>${RESETTABLE.includes(tab.id) ? `<button type="button" class="mw-pill-btn mw-pill-btn--quiet" data-action="reset-section">${icon('reset', 14)}Reset</button>` : ''}</div>
    ${tab.soon ? '' : `<p class="mw-lead">${esc(tab.lead)}</p>`}
  </div>`;
  const content = tab.soon ? soonPanel(tab) : { room: roomPanel, tv: tvPanel, backboard: backboardPanel, panels: panelsPanel, review: reviewPanel }[tab.id]();
  body.innerHTML = restore + head + content;
  fillSwatches();
  body.setAttribute('aria-labelledby', `tab-${tab.id}`);
  const after = TABS.slice(idx + 1).find((t) => !t.soon);
  const before = [...TABS.slice(0, idx)].reverse().find((t) => !t.soon);
  const pct = Math.round(((idx + 1) / TABS.length) * 100);
  $('#mw-foot').innerHTML = `<div class="mw-progress" role="progressbar" aria-label="Progress" aria-valuemin="1" aria-valuemax="${TABS.length}" aria-valuenow="${idx + 1}"><span style="width:${pct}%"></span></div>
    <div class="mw-foot__btns">
    ${before ? `<button type="button" class="btn btn--outline mw-prev" data-tab="${before.id}">${icon('back', 18)}<span>Back</span></button>` : '<span></span>'}
    ${after ? `<button type="button" class="btn btn--primary mw-next" data-tab="${after.id}"><span>${after.id === 'review' ? 'Review my design' : 'Continue'}</span>${icon('arrow', 18)}</button>` : ''}
    </div>`;
  renderTabs();
}

function syncInputs() {
  for (const el of $$('[data-path]')) {
    if (el === document.activeElement && el.type !== 'range') continue;
    const v = getPath(design, el.dataset.path);
    if (v != null && String(el.value) !== String(v)) el.value = v;
  }
}

function refreshChrome() {
  $('#mw-undo').disabled = !history.past.length;
  $('#mw-redo').disabled = !history.future.length;
  const measure = $('#mw-measure');
  measure.setAttribute('aria-pressed', String(ui.measure));
  for (const b of $$('[data-light]')) {
    const on = b.dataset.light === ui.light;
    b.setAttribute('aria-checked', String(on));
    b.classList.toggle('is-on', on);
  }
  measure.setAttribute('aria-label', ui.measure ? 'Hide measurements' : 'Show measurements');
  measure.title = measure.getAttribute('aria-label');
  renderTabs();
  $('#mw-zoom-level').textContent = `${Math.round((view ? view.zoom.z : 1) * 100)}%`;
}

function refresh({ panel = false } = {}) {
  if (view) view.setDesign(normalise(design));
  if (panel) renderPanelKeepScroll();
  else syncInputs();
  refreshChrome();
}

const isPhone = () => window.matchMedia('(max-width: 960px)').matches;

/** On phones, bring the top of the step into view just under the pinned preview. */
function revealStep() {
  if (!isPhone()) { $('#mw-body').scrollTop = 0; return; }
  const nav = $('#mw-tabs');
  const stuckBottom = parseFloat(getComputedStyle(nav).top) + nav.offsetHeight;
  const top = $('#mw-body').getBoundingClientRect().top + window.scrollY - stuckBottom - 4;
  if (Math.abs(window.scrollY - top) > 4) window.scrollTo({ top, behavior: 'smooth' });
}

function goTab(id) {
  const tab = TABS.find((t) => t.id === id);
  if (!tab) return;
  const y = window.scrollY;
  ui.tab = id;
  ui.visited.add(id);
  save();
  renderPanel();
  refreshChrome();
  if (isPhone()) revealStep();
  else { $('#mw-body').scrollTop = 0; if (window.scrollY !== y) window.scrollTo(0, y); }
}

let toastTimer = null;
function toast(msg, withUndo = false) {
  const t = $('#mw-toast');
  t.innerHTML = `<span>${esc(msg)}</span>${withUndo ? '<button type="button" class="mw-link mw-link--small" data-action="toast-undo">Undo</button>' : ''}`;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 5000);
}

function resetSection(id) {
  const fresh = defaultDesign();
  if (id === 'room') {
    const prev = design.room.width;
    design.room = { ...fresh.room, items: [] };
    rescaleWidth(prev, design.room.width);
  } else if (id === 'tv') design.tv = fresh.tv;
  else if (id === 'backboard') design.backboard = fresh.backboard;
  else if (id === 'panels') design.panels = [{ ...fresh.panels[0], w: design.room.width, h: design.room.height }];
  commit();
  renderPanelKeepScroll();
  toast(`${TABS.find((t) => t.id === id).label} reset to our suggestion.`, true);
}

// ------------------------------------------------------------------ panel events
const panel = $('#mw-panel');

function liveSet(el) {
  const path = el.dataset.path;
  const v = Number(el.value);
  if (path === 'room.width') rescaleWidth(design.room.width, v);
  setPath(design, path, v);
  if (path === 'tv.size') design.tv.custom = false;
  if (path === 'room.width' || path === 'room.height') design.room.approx = false;
}

panel.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset.path || el.tagName === 'SELECT') return;
  if (el.value === '' || !Number.isFinite(Number(el.value))) return;
  liveSet(el);
  // keep the twin control (slider/number) in step, then redraw without saving a history step yet
  for (const twin of $$(`[data-path="${el.dataset.path}"]`)) if (twin !== el) twin.value = el.value;
  if (view) view.setDesign(normalise(design));
});

panel.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.bool) {
    setPath(design, el.dataset.bool, el.checked);
    if (el.dataset.bool === 'tv.custom' && el.checked) {
      const s = tvSize({ ...design.tv, custom: false });
      design.tv.w = s.w;
      design.tv.h = s.h;
    }
    commit();
    renderPanelKeepScroll();
    return;
  }
  if (!el.dataset.path) return;
  if (el.value === '' || !Number.isFinite(Number(el.value))) { syncInputs(); return; }
  liveSet(el);
  commit();
  // redraw the step so limits, notes and hints follow the new value
  renderPanelKeepScroll(el.id);
});

panel.addEventListener('toggle', (e) => {
  const d = e.target.closest && e.target.closest('details[data-more]');
  if (!d) return;
  if (d.open) ui.open.add(d.dataset.more); else ui.open.delete(d.dataset.more);
}, true);

$('#mw-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (b) goTab(b.dataset.tab);
});

panel.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab) { goTab(b.dataset.tab); return; }
  if (b.dataset.set) {
    let v = b.dataset.value;
    if (v === 'true') v = true; else if (v === 'false') v = false; else if (/^-?\d+$/.test(v)) v = Number(v);
    if (b.dataset.set === 'backboard.auto' && v === false && design.backboard.auto) {
      const bb = layout(normalise(design)).backboard;
      if (bb) Object.assign(design.backboard, { w: Math.round(bb.w), h: Math.round(bb.h), centreY: Math.round(bb.y + bb.h / 2), offsetX: Math.round(bb.x + bb.w / 2 - design.room.width / 2) });
    }
    setPath(design, b.dataset.set, v);
    commit();
    renderPanelKeepScroll();
    return;
  }
  if (b.dataset.size) {
    design.tv.size = Number(b.dataset.size);
    design.tv.custom = false;
    commit();
    renderPanelKeepScroll();
    return;
  }
  if (b.dataset.add) {
    const t = ITEM_TYPES[b.dataset.add];
    const W = design.room.width;
    const id = `${b.dataset.add}-${Date.now().toString(36)}`;
    const x = b.dataset.add === 'door' ? 150 : b.dataset.add === 'socket' ? Math.round(W * 0.75 / 10) * 10 : Math.round((W - t.w) / 2 / 10) * 10;
    design.room.items.push({ id, type: b.dataset.add, w: t.w, h: t.h, x, y: t.y });
    commit();
    renderPanelKeepScroll();
    return;
  }
  if (b.dataset.addpanel) {
    const d = normalise(design);
    const last = design.panels[design.panels.length - 1];
    for (const r of placementRects(d, b.dataset.addpanel)) {
      if (design.panels.length >= 8) break;
      design.panels.push({ id: `p${Date.now().toString(36)}${design.panels.length}`, profile: last?.profile || 'slat', finish: last?.finish || 'walnut', paint: last?.paint || 'cashmere', x: r.x, w: r.w, fullHeight: true, y: 0, h: design.room.height });
    }
    commit();
    renderPanelKeepScroll();
    return;
  }
  if (b.dataset.removePanel) {
    design.panels.splice(Number(b.dataset.removePanel), 1);
    commit();
    renderPanelKeepScroll();
    toast('Section removed.', true);
    return;
  }
  if (b.dataset.place) {
    const [i, kind] = b.dataset.place.split(':');
    const r = placementRects(normalise(design), kind)[0];
    Object.assign(design.panels[Number(i)], { x: r.x, w: r.w });
    commit();
    renderPanelKeepScroll();
    return;
  }
  if (b.dataset.remove) {
    design.room.items.splice(Number(b.dataset.remove), 1);
    commit();
    renderPanelKeepScroll();
    toast('Removed.', true);
    return;
  }
  const a = b.dataset.action;
  if (a === 'typical') {
    const prev = design.room.width;
    Object.assign(design.room, TYPICAL_ROOM, { approx: true });
    rescaleWidth(prev, design.room.width);
    commit();
    renderPanelKeepScroll();
  } else if (a === 'centre-bb') {
    design.backboard.offsetX = 0;
    commit();
    renderPanelKeepScroll();
  } else if (a === 'centre-tv') {
    design.tv.offsetX = 0;
    commit();
    renderPanelKeepScroll();
  } else if (a === 'reset-section') {
    resetSection(ui.tab);
  } else if (a === 'toast-undo') {
    undo();
    $('#mw-toast').hidden = true;
  } else if (a === 'dismiss-restored') {
    ui.restored = false;
    renderPanelKeepScroll();
  } else if (a === 'ask-reset') {
    const target = $('#mw-reset');
    if (target) {
      target.innerHTML = `<p class="mw-confirm">Clear your whole design and start again?</p>
        <div class="mw-confirm__btns"><button type="button" class="btn btn--outline" data-action="cancel-reset">Keep my design</button><button type="button" class="btn btn--primary" data-action="do-reset">Start again</button></div>`;
    }
  } else if (a === 'cancel-reset') {
    renderPanelKeepScroll();
  } else if (a === 'do-reset') {
    history.past.push(committed);
    design = defaultDesign();
    ui.restored = false;
    ui.selected = null;
    ui.open.clear();
    commit();
    goTab('room');
    toast('Fresh start. Tap Undo to bring your old design back.', true);
  }
});

/** Redraw the current step without the page or the panel jumping. */
function renderPanelKeepScroll(focusId) {
  const y = window.scrollY;
  const body = $('#mw-body');
  const bodyScroll = body.scrollTop;
  const active = focusId || (document.activeElement && root.contains(document.activeElement) ? document.activeElement.id : '');
  renderPanel();
  body.scrollTop = bodyScroll;
  if (window.scrollY !== y) window.scrollTo(0, y);
  if (active) document.getElementById(active)?.focus({ preventScroll: true });
}

// ------------------------------------------------------------------ preview controls
$('#mw-undo').addEventListener('click', undo);
$('#mw-redo').addEventListener('click', redo);
$('#mw-measure').addEventListener('click', () => { ui.measure = !ui.measure; save(); refreshChrome(); drawOverlay(); });
for (const b of $$('[data-light]')) b.addEventListener('click', () => { ui.light = b.dataset.light; save(); view?.setLight(ui.light); refreshChrome(); });
$('#mw-zoom-in').addEventListener('click', () => { view?.setZoom(view.zoom.z * 1.4); refreshChrome(); });
$('#mw-zoom-out').addEventListener('click', () => { view?.setZoom(view.zoom.z / 1.4); refreshChrome(); });
$('#mw-zoom-fit').addEventListener('click', () => { view?.setZoom(1); refreshChrome(); });

const previewEl = $('#mw-preview');
const fullBtn = $('#mw-full');
function setFull(on) {
  previewEl.classList.toggle('is-full', on);
  document.documentElement.classList.toggle('mw-lock', on);
  fullBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
  fullBtn.innerHTML = icon(on ? 'shrink' : 'expand', 20);
  fullBtn.title = on ? 'Exit full screen' : 'Full screen';
  if (on) fullBtn.focus();
}
fullBtn.addEventListener('click', () => setFull(!previewEl.classList.contains('is-full')));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && previewEl.classList.contains('is-full')) setFull(false);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) {
    e.preventDefault();
    if (e.shiftKey) redo(); else undo();
  }
});

// touch and mouse on the preview: tap to select, pinch or ctrl+scroll to zoom, drag to pan when zoomed
const pointers = new Map();
let gesture = null;
stage.addEventListener('pointerdown', (e) => {
  if (!view) return;
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pointers.size === 1) gesture = { type: 'tap', x: e.offsetX, y: e.offsetY, t: Date.now(), moved: 0 };
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    gesture = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: view.zoom.z };
  }
});
stage.addEventListener('pointermove', (e) => {
  if (!view || !pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const cur = { x: e.offsetX, y: e.offsetY };
  pointers.set(e.pointerId, cur);
  if (gesture?.type === 'pinch' && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    view.setZoom(gesture.z * (d / gesture.d), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    refreshChrome();
  } else if (gesture && pointers.size === 1) {
    gesture.moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
    if (view.zoom.z > 1) view.panBy(cur.x - prev.x, cur.y - prev.y);
  }
});
const endPointer = (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (gesture?.type === 'tap' && gesture.moved < 8 && Date.now() - gesture.t < 500 && e.type === 'pointerup') select(view.pick(gesture.x, gesture.y));
  if (!pointers.size) gesture = null;
  stage.classList.toggle('is-zoomed', view && view.zoom.z > 1);
};
stage.addEventListener('pointerup', endPointer);
stage.addEventListener('pointercancel', endPointer);
stage.addEventListener('wheel', (e) => {
  if (!view || !(e.ctrlKey || e.metaKey)) return;
  e.preventDefault();
  view.setZoom(view.zoom.z * Math.exp(-e.deltaY * 0.01), { x: e.offsetX, y: e.offsetY });
  stage.classList.toggle('is-zoomed', view.zoom.z > 1);
  refreshChrome();
}, { passive: false });
stage.addEventListener('dblclick', (e) => {
  if (!view) return;
  view.setZoom(view.zoom.z > 1 ? 1 : 2, { x: e.offsetX, y: e.offsetY });
  stage.classList.toggle('is-zoomed', view.zoom.z > 1);
  refreshChrome();
});

function select(part) {
  ui.selected = part;
  drawOverlay();
  if (!part) return;
  if (part === 'tv' || part === 'soundbar') {
    if (ui.tab !== 'tv') goTab('tv');
  } else if (part === 'backboard') {
    if (ui.tab !== 'backboard') goTab('backboard');
  } else if (part.startsWith('item:') || part.startsWith('panel:')) {
    const isPanel = part.startsWith('panel:');
    if (ui.tab !== (isPanel ? 'panels' : 'room')) goTab(isPanel ? 'panels' : 'room');
    const card = $(isPanel ? `[data-section="${CSS.escape(part.slice(6))}"]` : `[data-item="${CSS.escape(part.slice(5))}"]`);
    if (card) {
      card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      card.classList.remove('is-flash');
      void card.offsetWidth;
      card.classList.add('is-flash');
    }
  }
}


// ------------------------------------------------------------------ start
load();
ui.visited.add(ui.tab);
renderPanel();
refreshChrome();
startPreview();
refreshChrome();
window.MMStudio = { get design() { return normalise(design); }, view: () => view, layout: () => layout(normalise(design)) };
