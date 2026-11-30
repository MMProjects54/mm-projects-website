// Media Wall Studio: the page controller (steps, options, preview controls, saving).
import { defaultDesign, normalise, checks, layout, summary, tvSize, TV_SIZES, ITEM_TYPES, CABLE_OPTIONS, TYPICAL_ROOM, LIMITS, PLACEMENTS, placementRects, CAB_COLOURS, WORKTOPS, SHELF_TYPES, shelfRect, unitCount, WALL_COLOURS, FLOORS, LIGHT_TEMPS, TEMPLATES, BUILT_IN_TEMPLATES, TEMPLATE_DESIGNS, applyTemplate, FIRE_TYPES, FIRE_WIDTHS, takeoff, fitToWidth } from './model.js';
import { PAINTS, PROFILES, BACKBOARD_FINISHES, finishById, finishesFor, swatchFor, profileSwatch, offeredPaints } from './materials.js';
import { applyCatalogue, applyTemplates, loadPhotos, cachedCatalogue, fetchCatalogue } from './catalogue.js';
import { newForm, enquiryHtml, validate, preparePhoto, sendDesign, tidyPostcode } from './enquiry.js';
import { designPdf, savePdf } from './pdf-design.js';
import { WallView, webglAvailable, renderThumbnail } from './scene.js';
import { dimensionsSvg, partRect, HANDLES, handleKind, handlePoint } from './dimensions.js';

const root = document.getElementById('mw');
const CFG = {
  api: (root.dataset.api || '').replace(/\/+$/, ''),
  phone: root.dataset.phone || '',
  site: root.dataset.site || '',
  business: root.dataset.business || 'MM Projects',
  privacy: root.dataset.privacy || 'privacy.html',
};
// Staff edit mode: opened from the MM Projects dashboard to revise a customer's design.
// It never touches the visitor's own saved design, and only talks to the dashboard that opened it.
const EDIT = new URLSearchParams(location.search).has('edit') && window.opener ? { origin: '', label: '', ready: false } : null;
const ADMIN_ORIGINS = [(() => { try { return new URL(CFG.api).origin; } catch { return ''; } })()].concat(/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? ['http://localhost:8090'] : []).filter(Boolean);
const STORE = EDIT ? 'mm-media-wall:staff-edit' : 'mm-media-wall:v1';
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
  cabFloat: ill(`<rect class="mw-ill__fill" x="8" y="24" width="48" height="6" rx="1"/>${TVR(22, 8, 20, 11)}`),
  cabFloor: ill(`<rect class="mw-ill__fill" x="8" y="26" width="48" height="9" rx="1"/>${TVR(22, 8, 20, 11)}`),
  cabNone: ill(TVR(22, 12)),
  spanFull: ill(`<rect class="mw-ill__fill" x="3" y="25" width="58" height="6"/>`),
  spanBb: ill(`<rect class="mw-ill__soft" x="16" y="6" width="32" height="17"/><rect class="mw-ill__fill" x="14" y="25" width="36" height="6"/>`),
  spanCustom: ill(`<rect class="mw-ill__fill" x="20" y="25" width="24" height="6"/><path class="mw-ill__line" d="M17 28h-5M47 28h5"/>`),
  doors: ill(`<rect class="mw-ill__fill" x="10" y="14" width="44" height="14"/><path class="mw-ill__line" d="M21 14v14M32 14v14M43 14v14"/>`),
  drawers: ill(`<rect class="mw-ill__fill" x="10" y="14" width="44" height="14"/><path class="mw-ill__line" d="M21 14v14M32 14v14M43 14v14M10 21h44"/>`),
  mixed: ill(`<rect class="mw-ill__fill" x="10" y="14" width="44" height="14"/><path class="mw-ill__line" d="M21 14v14M32 14v14M43 14v14M21 21h22"/>`),
  push: ill(`<rect class="mw-ill__fill" x="16" y="12" width="32" height="16"/><path class="mw-ill__line" d="M32 12v16"/>`),
  groove: ill(`<rect class="mw-ill__fill" x="16" y="12" width="32" height="16"/><path class="mw-ill__line" d="M32 12v16"/><rect class="mw-ill__tv" x="16" y="12" width="32" height="2.5"/>`),
  bar: ill(`<rect class="mw-ill__fill" x="16" y="12" width="32" height="16"/><path class="mw-ill__line" d="M32 12v16"/><rect class="mw-ill__tv" x="20" y="15" width="8" height="1.8" rx=".9"/><rect class="mw-ill__tv" x="36" y="15" width="8" height="1.8" rx=".9"/>`),
  knob: ill(`<rect class="mw-ill__fill" x="16" y="12" width="32" height="16"/><path class="mw-ill__line" d="M32 12v16"/><circle class="mw-ill__tv" cx="24" cy="16" r="1.6"/><circle class="mw-ill__tv" cx="40" cy="16" r="1.6"/>`),
  endSquare: ill(`<rect class="mw-ill__fill" x="10" y="16" width="44" height="12"/>`),
  endRound: ill(`<rect class="mw-ill__fill" x="10" y="16" width="44" height="12" rx="5"/>`),
  shLeft: ill(`<rect class="mw-ill__fill" x="5" y="3" width="12" height="32"/><path class="mw-ill__line" d="M5 11h12M5 19h12M5 27h12"/>${TVR(26, 11)}`),
  shRight: ill(`<rect class="mw-ill__fill" x="47" y="3" width="12" height="32"/><path class="mw-ill__line" d="M47 11h12M47 19h12M47 27h12"/>${TVR(18, 11)}`),
  shBoth: ill(`<rect class="mw-ill__fill" x="4" y="3" width="11" height="32"/><rect class="mw-ill__fill" x="49" y="3" width="11" height="32"/><path class="mw-ill__line" d="M4 11h11M4 19h11M4 27h11M49 11h11M49 19h11M49 27h11"/>${TVR()}`),
  open: ill(`<rect class="mw-ill__fill" x="22" y="4" width="20" height="31"/><rect class="mw-ill__tv" x="24" y="6" width="16" height="6"/><rect class="mw-ill__tv" x="24" y="14" width="16" height="6"/><rect class="mw-ill__tv" x="24" y="22" width="16" height="6"/>`),
  glass: ill(`<rect class="mw-ill__fill" x="22" y="4" width="20" height="31"/><rect class="mw-ill__line" x="24" y="6" width="16" height="27"/><path class="mw-ill__line" d="M24 14h16M24 22h16"/>`),
  enclosed: ill(`<rect class="mw-ill__fill" x="22" y="4" width="20" height="31"/><path class="mw-ill__line" d="M32 4v31"/>`),
  fireOn: ill(`${TVR(22, 6, 20, 11)}<rect class="mw-ill__tv" x="18" y="22" width="28" height="8" rx="1"/><path d="M22 29c1-3 2-4 3-6 1 2 2 3 3 6M30 29c1-3 2-4 3-6 1 2 2 3 3 6M38 29c1-3 2-4 2-5 1 2 2 3 2 5" fill="#ff9a45"/>`),
  fireOff: ill(TVR(22, 10)),
  fireLinear: ill(`<rect class="mw-ill__tv" x="16" y="18" width="32" height="9" rx="1"/><path d="M21 26c1-3 2-4 3-6 1 2 2 3 3 6M30 26c1-3 2-4 3-6 1 2 2 3 3 6" fill="#ff9a45"/>`),
  fireRecessed: ill(`<rect class="mw-ill__fill" x="12" y="14" width="40" height="17"/><rect class="mw-ill__tv" x="16" y="18" width="32" height="9"/><path d="M21 26c1-3 2-4 3-6 1 2 2 3 3 6M30 26c1-3 2-4 3-6 1 2 2 3 3 6" fill="#ff9a45"/>`),
  fireCab: ill(`<rect class="mw-ill__fill" x="6" y="18" width="52" height="13"/><rect class="mw-ill__tv" x="20" y="20" width="24" height="8"/><path d="M24 27c1-3 2-4 3-5 1 1 2 3 3 5M33 27c1-3 2-4 3-5 1 1 2 3 3 5" fill="#ff9a45"/>`),
  floating: ill(`<rect class="mw-ill__fill" x="18" y="10" width="28" height="2.5"/><rect class="mw-ill__fill" x="18" y="19" width="28" height="2.5"/><rect class="mw-ill__fill" x="18" y="28" width="28" height="2.5"/>`),
};

const TABS = [
  { id: 'room', label: 'Room & Dimensions', title: 'Your wall', lead: 'Tell us the size of the wall. Everything in the preview is drawn to scale.' },
  { id: 'tv', label: 'TV', title: 'Your TV', lead: 'Choose a screen size and where it sits on the wall.' },
  { id: 'backboard', label: 'Backboard', title: 'Backboard', lead: 'A feature panel that frames the TV, hides cables and can glow with LED light.' },
  { id: 'cabinets', label: 'Cabinets', title: 'Cabinets', lead: 'Storage under the TV for your media boxes, made to fit your wall.' },
  { id: 'panels', label: 'Wall Panels', title: 'Wall panels', lead: 'Add texture across the whole wall or just parts of it. Mix finishes if you like.' },
  { id: 'shelving', label: 'Shelving', title: 'Shelving', lead: 'Tall shelves or display units beside the TV. Great for books, plants and lighting.' },
  { id: 'lighting', label: 'Lighting', title: 'Lighting', lead: 'Lighting is what makes a media wall glow. The preview switches to evening so you can see it.' },
  { id: 'fireplace', label: 'Fireplace', title: 'Fireplace', lead: 'An electric fire adds a cosy focal point. Totally optional.' },
  { id: 'finishes', label: 'Room Finishes', title: 'Room finishes', lead: 'Match the walls and floor to your room, so you can picture it at home.' },
  { id: 'review', label: 'Review & Enquiry', title: 'Your design', lead: 'Check everything looks right. You can go back and change anything.' },
];

// ------------------------------------------------------------------ state
let design = defaultDesign();
const ui = { tab: 'room', measure: false, light: 'day', visited: new Set(['room']), selected: null, restored: false, open: new Set(), guides: [], form: newForm() };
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
      if (saved.ui.sent && typeof saved.ui.sent === 'object') ui.form.sent = { reference: Number(saved.ui.sent.reference) || null, name: String(saved.ui.sent.name || '').slice(0, 100), photosFailed: false, at: saved.ui.sent.at };
    }
    ui.restored = true;
  } catch { /* storage blocked or old data: start fresh */ }
}

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify({ design, ui: { measure: ui.measure, light: ui.light, tab: ui.tab, visited: [...ui.visited], sent: ui.form.sent }, savedAt: new Date().toISOString() }));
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
  fitToWidth(design, prev, next);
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
  overlay.innerHTML = dimensionsSvg(view, normalise(design), { measure: ui.measure, selected: ui.selected, guides: ui.guides });
  stage.classList.toggle('is-editing', Boolean(ui.selected));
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

const paintPicker = (path, current) => `<div class="mw-field"><span class="mw-label">Colour: <strong>${esc((PAINTS.find((c) => c.id === current) || PAINTS[0]).name)}</strong></span>
  <div class="mw-colours" role="radiogroup" aria-label="Paint colour">
  ${offeredPaints().map((c) => `<button type="button" role="radio" aria-checked="${c.id === current}" class="mw-colour${c.id === current ? ' is-on' : ''}" data-set="${path}" data-value="${c.id}" title="${esc(c.name)}" aria-label="${esc(c.name)}"><span style="background:${c.hex}"></span></button>`).join('')}
  </div></div>`;

/** Cabinet and shelving colours: paints shown as colour, woods as a wood swatch. */
const colourPicker = (path, current, ids = CAB_COLOURS) => `<div class="mw-swatches" role="radiogroup" aria-label="Colour">
  ${ids.map((id) => {
    const on = id === current;
    const paint = PAINTS.find((c) => c.id === id);
    const key = `f:${id}`;
    const name = id === 'match' ? 'Same as cabinets' : id === 'none' ? 'None' : paint ? paint.name : finishById(id).name;
    const style = id === 'none' ? ' style="background:transparent;box-shadow:inset 0 0 0 1px var(--border-strong)"' : id === 'match' ? '' : swatchStyle(key, paint ? paint.hex : null);
    return `<button type="button" role="radio" aria-checked="${on}" class="mw-sw${on ? ' is-on' : ''}" data-set="${path}" data-value="${id}"><span class="mw-sw__img"${id === 'match' || id === 'none' ? '' : ` data-sw="${key}"`}${style}></span><span class="mw-sw__name">${esc(name)}</span></button>`;
  }).join('')}
</div>`;

const profilePicker = (path, sec) => `<div class="mw-swatches mw-swatches--profiles" role="radiogroup" aria-label="Panel type">
  ${PROFILES.map((p) => {
    const on = p.id === sec.profile;
    const fin = p.finishes.includes(finishById(sec.finish).kind) ? sec.finish : finishesFor(p.id)[0].id;
    const key = `p:${p.id}:${fin}:${sec.paint}`;
    return `<button type="button" role="radio" aria-checked="${on}" class="mw-sw${on ? ' is-on' : ''}" data-set="${path}" data-value="${p.id}">
      <span class="mw-sw__img" data-sw="${key}"${swatchStyle(key, p.id === 'painted' ? PAINTS.find((c) => c.id === sec.paint).hex : null)}></span><span class="mw-sw__name">${esc(p.name)}</span></button>`;
  }).join('')}
</div>`;

const thumbs = new Map();
let thumbBusy = false;
let thumbGen = 0;   // bumped when the starting designs change
const thumbKey = (id) => `${thumbGen}:${id}:${design.room.width}x${design.room.height}:${design.room.wall}:${design.room.floor}:${design.tv.size}`;

async function fillTemplateThumbs() {
  if (thumbBusy) return;
  thumbBusy = true;
  try {
    for (const el of $$('[data-tpl]')) {
      const key = thumbKey(el.dataset.tpl);
      if (!thumbs.has(key)) {
        thumbs.set(key, await renderThumbnail(applyTemplate(normalise(design), el.dataset.tpl), 320, 200));
        await new Promise((r) => setTimeout(r, 0));
      }
      for (const img of $$(`[data-tpl="${el.dataset.tpl}"]`)) img.style.backgroundImage = `url(${thumbs.get(key)})`;
    }
  } catch (err) { console.warn(err); }
  thumbBusy = false;
  if ($$('[data-tpl]').some((el) => !el.style.backgroundImage)) setTimeout(fillTemplateThumbs, 50);
}

const templatePicker = () => `<div class="mw-tpls" role="list">
  ${TEMPLATES.map((t) => {
    const on = design.template === t.id;
    const url = thumbs.get(thumbKey(t.id));
    return `<button type="button" role="listitem" class="mw-tpl${on ? ' is-on' : ''}" data-template="${t.id}"><span class="mw-tpl__img" data-tpl="${t.id}"${url ? ` style="background-image:url(${url})"` : ''}></span><span class="mw-tpl__name">${esc(t.name)}</span><span class="mw-tpl__desc">${esc(t.desc)}</span></button>`;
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
    <h3 class="mw-h3">Start from a design</h3>
    <p class="mw-lead">Pick a look to start from. You can change every part of it afterwards.</p>
    ${templatePicker()}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Your wall size</h3>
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

function cabinetsPanel() {
  const C = design.cabinets;
  const L = layout(normalise(design));
  const W = design.room.width, H = design.room.height;
  const typeCards = cards('cabinets.type', [['floating', 'Floating', ILL.cabFloat, 'Wall-hung'], ['floor', 'On the floor', ILL.cabFloor]], '', 'mw-cards--2');
  const onOff = `<div class="mw-field">${C.on ? typeCards : ''}<button type="button" class="mw-link mw-link--small" data-set="cabinets.on" data-value="${C.on ? 'false' : 'true'}">${C.on ? 'No cabinets, thanks' : 'Add cabinets'}</button></div>`;
  if (!C.on) return `<div class="mw-section">${cards('cabinets.on', [[true, 'Add cabinets', ILL.cabFloat], [false, 'No cabinets', ILL.cabNone]], '', 'mw-cards--2')}</div>`;
  const n = unitCount(C, L.cabinet.w);
  const worktopIds = ['none', ...WORKTOPS];
  return `<div class="mw-section">${onOff}</div>
  <div class="mw-section">
    <h3 class="mw-h3">Colour</h3>
    ${colourPicker('cabinets.colour', C.colour)}
  </div>
  <div class="mw-section">
    ${cards('cabinets.span', [['full', 'Full width', ILL.spanFull], ['backboard', 'Under the TV', ILL.spanBb], ['custom', 'My own size', ILL.spanCustom]], 'Width', 'mw-cards--3')}
    ${C.span === 'custom' ? `${dim({ path: 'cabinets.w', label: 'Width', min: 600, max: W })}${dim({ path: 'cabinets.offsetX', label: 'Left or right', min: -Math.round(W / 2), max: Math.round(W / 2), extra: C.offsetX ? '<button type="button" class="mw-pill-btn" data-action="centre-cab">Centre</button>' : '<span class="mw-tag">Centred</span>' })}` : `<p class="mw-hint">${Math.round(L.cabinet.w)} mm wide.</p>`}
    <div class="mw-field"><span class="mw-label">Units: <strong>${n}</strong>, each about ${Math.round(L.cabinet.w / n)} mm</span>
      <div class="mw-chips" role="radiogroup" aria-label="Number of units">
        <button type="button" role="radio" aria-checked="${!C.units}" class="mw-chip${!C.units ? ' is-on' : ''}" data-set="cabinets.units" data-value="0">Auto</button>
        ${[2, 3, 4, 5, 6, 7, 8].map((k) => `<button type="button" role="radio" aria-checked="${C.units === k}" class="mw-chip${C.units === k ? ' is-on' : ''}" data-set="cabinets.units" data-value="${k}">${k}</button>`).join('')}
      </div></div>
  </div>
  <div class="mw-section">
    ${cards('cabinets.fronts', [['doors', 'Doors', ILL.doors], ['drawers', 'Drawers', ILL.drawers], ['mixed', 'Both', ILL.mixed]], 'Fronts', 'mw-cards--3')}
    ${cards('cabinets.handles', [['push', 'Push to open', ILL.push], ['groove', 'Handleless', ILL.groove], ['bar', 'Bar handles', ILL.bar], ['knob', 'Knobs', ILL.knob]], 'Opening', 'mw-cards--4')}
    ${cards('cabinets.ends', [['square', 'Square ends', ILL.endSquare], ['rounded', 'Rounded ends', ILL.endRound]], 'Ends', 'mw-cards--2')}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Top</h3>
    ${colourPicker('cabinets.top', C.top, worktopIds)}
    ${C.top !== 'none' ? chips('cabinets.topT', [18, 25, 30, 40, 60], (t) => `${t} mm`, 'Thickness') : ''}
    ${toggle('cabinets.led', C.type === 'floating' ? 'LED glow underneath' : 'LED glow along the plinth')}
  </div>
  <div class="mw-section">
    ${more('cab-size', 'Height, depth and position', `
      ${dim({ path: 'cabinets.h', label: 'Height', min: 200, max: C.type === 'floating' ? 700 : 900 })}
      ${dim({ path: 'cabinets.depth', label: 'Depth', min: 250, max: 600, hint: '400 mm fits most media boxes and consoles.' })}
      ${C.type === 'floating' ? dim({ path: 'cabinets.lift', label: 'Gap from the floor', min: 100, max: Math.max(200, H - 1500) }) : ''}`)}
    ${notesFor('cabinets')}
  </div>`;
}

function shelvingPanel() {
  const W = design.room.width, H = design.room.height;
  const L = layout(normalise(design));
  const units = design.shelving.map((u, i) => {
    const base = `shelving.${i}`;
    const lu = L.shelving[i];
    const canSit = Boolean(L.cabinet);
    return `<li class="mw-item mw-sec" data-shelf="${esc(u.id)}">
      <div class="mw-item__head"><strong>${design.shelving.length > 1 ? `Unit ${i + 1}` : 'Your shelving'}</strong>
        <button type="button" class="mw-icon-btn" data-remove-shelf="${i}" aria-label="Remove shelving unit ${i + 1}">${icon('trash', 17)}</button></div>
      ${cards(`${base}.type`, SHELF_TYPES.map(([k, t]) => [k, t, ILL[k]]), 'Style', 'mw-cards--4 mw-cards--small')}
      <span class="mw-label">Colour</span>
      ${colourPicker(`${base}.colour`, u.colour)}
      ${u.type === 'floating' || u.type === 'enclosed' ? '' : cards(`${base}.back`, [['dark', 'Dark back', ''], ['light', 'Light back', ''], ['match', 'Matching', '']], 'Back panel', 'mw-cards--3 mw-cards--text')}
      ${chips(`${base}.shelves`, [2, 3, 4, 5, 6], (k) => `${k}`, u.type === 'floating' ? 'Shelves' : 'Compartments')}
      ${u.type === 'enclosed' ? '' : toggle(`${base}.led`, 'Lit shelves')}
      ${canSit ? cards(`${base}.base`, [['auto', 'On the cabinets', ''], ['floor', 'From the floor', '']], 'Sits', 'mw-cards--2 mw-cards--text') : ''}
      ${more(`sh-${u.id}`, 'Fine-tune the size and position', `
        ${dim({ path: `${base}.w`, label: 'Width', min: 300, max: Math.min(2400, W) })}
        ${dim({ path: `${base}.x`, label: 'From the left corner', min: 0, max: Math.max(0, W - u.w) })}
        ${toggle(`${base}.toCeiling`, 'Up to the ceiling')}
        ${u.toCeiling ? '' : dim({ path: `${base}.h`, label: 'Height', min: 400, max: H - (lu ? lu.y : 0) })}`)}
    </li>`;
  }).join('');
  return `<div class="mw-section">
    ${units ? `<ul class="mw-items" role="list">${units}</ul>` : '<p class="mw-hint">No shelving yet. Choose where you\u2019d like some.</p>'}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">${design.shelving.length ? 'Add more shelving' : 'Add shelving'}</h3>
    ${actionCards('data-addshelf', [['left', 'Left side', ILL.shLeft], ['right', 'Right side', ILL.shRight], ['both', 'Both sides', ILL.shBoth]], 'mw-cards--3')}
    ${design.shelving.length ? toggle('styling', 'Show books, plants and vases') : ''}
    ${notesFor('shelving')}
  </div>`;
}

const tempArt = { warm: '#ffc98a', natural: '#ffeccf', cool: '#dde8ff' };

function lightingPanel() {
  const Li = design.lighting;
  const L = layout(normalise(design));
  const shelvesLit = design.shelving.length && design.shelving.every((u) => u.led);
  const row = (path, text, hint, checked) => `<label class="mw-switch mw-switch--row"><input type="checkbox" role="switch" data-bool="${path}"${checked ? ' checked' : ''}><span class="mw-switch__track" aria-hidden="true"></span><span><span class="mw-switch__text">${text}</span>${hint ? `<span class="mw-switch__hint">${hint}</span>` : ''}</span></label>`;
  const feature = [
    L.backboard && row('backboard.led', 'Behind the backboard', 'A soft halo around the TV', design.backboard.led),
    L.cabinet && row('cabinets.led', design.cabinets.type === 'floating' ? 'Under the cabinets' : 'Along the plinth', 'Makes the cabinets look like they float', design.cabinets.led),
    L.cabinet && row('lighting.aboveCab', 'Above the cabinets', 'Washes the wall just above the top', Li.aboveCab),
    design.shelving.length && row('_shelves', 'Shelf lighting', 'Lights up each shelf', shelvesLit),
  ].filter(Boolean).join('');
  return `<div class="mw-section">
    ${cards('lighting.on', [[true, 'Lights on', ill('<circle cx="32" cy="18" r="9" fill="#ffc98a"/><circle cx="32" cy="18" r="15" fill="#ffc98a" opacity=".3"/>')], [false, 'Lights off', ill('<circle cx="32" cy="18" r="9" class="mw-ill__fill"/>')]], 'Compare', 'mw-cards--2')}
  </div>
  <div class="mw-section">
    ${cards('lighting.temp', LIGHT_TEMPS.map(([k, t, n]) => [k, t, ill(`<circle cx="32" cy="18" r="11" fill="${tempArt[k]}"/><circle cx="32" cy="18" r="16" fill="${tempArt[k]}" opacity=".35"/>`), n]), 'Light colour', 'mw-cards--3')}
    ${dim({ path: 'lighting.brightness', label: 'Brightness', min: 20, max: 100, step: 5, unit: '%' })}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">On your wall</h3>
    ${feature ? `<div class="mw-switches">${feature}</div>` : '<p class="mw-hint">Add a backboard, cabinets or shelving to light them up.</p>'}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">In the room</h3>
    <div class="mw-switches">
      ${row('lighting.downlights', 'Ceiling downlights', 'Pools of light washing down the wall', Li.downlights)}
      ${row('lighting.cove', 'Ceiling edge lighting', 'A hidden LED strip along the top of the wall', Li.cove)}
      ${row('lighting.wallLights', 'Wall lights', 'A pair of up-and-down lights either side', Li.wallLights)}
    </div>
  </div>`;
}

const floorSwatch = {
  wood: 'repeating-linear-gradient(180deg, rgba(0,0,0,.12) 0 1px, transparent 1px 16px), repeating-linear-gradient(90deg, rgba(0,0,0,.05) 0 2px, transparent 2px 9px)',
  herringbone: 'repeating-linear-gradient(45deg, rgba(0,0,0,.18) 0 1px, transparent 1px 12px), repeating-linear-gradient(-45deg, rgba(0,0,0,.12) 0 1px, transparent 1px 24px)',
  carpet: 'radial-gradient(rgba(255,255,255,.18) 1px, transparent 1.5px) 0 0 / 4px 4px',
  tiles: 'linear-gradient(90deg, rgba(0,0,0,.25) 0 1.5px, transparent 1.5px) 0 0 / 48px 100%, linear-gradient(rgba(0,0,0,.25) 0 1.5px, transparent 1.5px) 0 0 / 100% 48px',
};

function finishesPanel() {
  const r = design.room;
  return `<div class="mw-section">
    <h3 class="mw-h3">Wall colour</h3>
    <div class="mw-swatches mw-swatches--round" role="radiogroup" aria-label="Wall colour">
      ${WALL_COLOURS.map((c) => `<button type="button" role="radio" aria-checked="${r.wall === c.id}" class="mw-sw${r.wall === c.id ? ' is-on' : ''}" data-set="room.wall" data-value="${c.id}"><span class="mw-sw__img" style="background:${c.hex}"></span><span class="mw-sw__name">${esc(c.name)}</span></button>`).join('')}
    </div>
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Flooring</h3>
    <div class="mw-swatches" role="radiogroup" aria-label="Flooring">
      ${FLOORS.map((f) => `<button type="button" role="radio" aria-checked="${r.floor === f.id}" class="mw-sw${r.floor === f.id ? ' is-on' : ''}" data-set="room.floor" data-value="${f.id}"><span class="mw-sw__img" style="background:${floorSwatch[f.tex]}, ${f.base}"></span><span class="mw-sw__name">${esc(f.name)}</span></button>`).join('')}
    </div>
  </div>
  <div class="mw-section">
    ${cards('room.skirting', [['white', 'White', ''], ['wall', 'Same as walls', ''], ['none', 'None', '']], 'Skirting boards', 'mw-cards--3 mw-cards--text')}
  </div>`;
}

function fireplacePanel() {
  const F = design.fireplace;
  const W = design.room.width, H = design.room.height;
  const onOff = cards('fireplace.on', [[true, 'Add a fire', ILL.fireOn], [false, 'No fire', ILL.fireOff]], '', 'mw-cards--2');
  if (!F.on) return `<div class="mw-section">${onOff}</div>`;
  return `<div class="mw-section">${onOff}</div>
  <div class="mw-section">
    ${cards('fireplace.type', [['linear', 'On the wall', ILL.fireLinear], ['recessed', 'Set into the wall', ILL.fireRecessed], ['cabinet', 'In the cabinets', ILL.fireCab]], 'Type', 'mw-cards--3')}
    ${chips('fireplace.w', FIRE_WIDTHS, (w) => `${w} mm`, 'Width')}
    ${chips('fireplace.h', [300, 400, 500], (h) => `${h} mm`, 'Height')}
    ${cards('fireplace.surround', [['black', 'Black trim', ''], ['none', 'Frameless', '']], 'Frame', 'mw-cards--2 mw-cards--text')}
  </div>
  ${F.type === 'cabinet' ? '' : `<div class="mw-section">
    ${cards('fireplace.auto', [[true, 'Below the TV', '', 'We place it for you'], [false, 'My own position', '']], 'Position', 'mw-cards--2 mw-cards--text')}
    ${F.auto ? '' : `${dim({ path: 'fireplace.y', label: 'Height off the floor', min: 0, max: Math.max(100, H - F.h - 200) })}${dim({ path: 'fireplace.offsetX', label: 'Left or right', min: -Math.round(W / 2), max: Math.round(W / 2), extra: F.offsetX ? '<button type="button" class="mw-pill-btn" data-action="centre-fire">Centre</button>' : '<span class="mw-tag">Centred</span>' })}`}
    ${toggle('fireplace.hearth', 'Stone-effect hearth')}
  </div>`}
  <div class="mw-section">
    ${notesFor('fireplace')}
  </div>`;
}

function reviewPanel() {
  const d = normalise(design);
  const send = EDIT
    ? `<div class="mw-section mw-staff">
    <h3 class="mw-h3">Staff: save your changes</h3>
    ${EDIT.mode === 'template'
    ? `<p class="mw-hint">Editing ${esc(EDIT.label || 'a starting design')}. Customers who pick it get this layout, fitted to their own wall size. Their room colours and TV size are kept.</p>`
    : `<p class="mw-hint">Editing ${esc(EDIT.label || 'a customer design')}. Saving adds a new version in the dashboard. The customer’s original is kept.</p>
    <label class="mw-ff" for="e-note"><span>What changed? <span class="mw-opt">(optional)</span></span><input id="e-note" maxlength="200" placeholder="e.g. Wider backboard after survey"></label>`}
    <div class="mw-form__btns"><button type="button" class="btn btn--primary" data-action="staff-save">${EDIT.mode === 'template' ? 'Save as starting design' : 'Save as new version'}</button><button type="button" class="btn btn--outline" data-action="pdf">Download (PDF)</button></div>
    <p class="mw-form__msg" id="mw-staff-msg" role="status"></p>
  </div>`
    : `<div class="mw-section" id="mw-send">
    <h3 class="mw-h3">Send your design</h3>
    ${CFG.api ? enquiryHtml(ui.form, { privacyUrl: CFG.privacy, phone: CFG.phone }) : '<p class="mw-coming">Sending designs online isn’t available just now. Download your design and call us to talk it through.</p><button type="button" class="btn btn--outline" data-action="pdf">Download (PDF)</button>'}
  </div>`;
  return `<div class="mw-section">
    <dl class="mw-summary">${summary(d).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${notesFor(null) || `<p class="mw-ok">${icon('check', 16)}<span>Everything fits. Nice work.</span></p>`}
  </div>
  ${send}
  ${EDIT ? '' : `<div class="mw-section">
    <div class="mw-reset" id="mw-reset">
      <button type="button" class="mw-link" data-action="ask-reset">Start again with a fresh design</button>
    </div>
  </div>`}`;
}

// ------------------------------------------------------------------ sending, PDF and staff edits
async function makePdf(btn) {
  if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = 'Preparing…'; }
  try {
    const d = normalise(design);
    const picture = await renderThumbnail(d, 900, Math.round(900 * Math.min(0.75, d.room.height / d.room.width + 0.08)), { scale: 2, quality: 0.86 });
    const bytes = designPdf({
      picture, summary: summary(d), notes: checks(d).filter((c) => c.level === 'warn').map((c) => c.msg),
      reference: ui.form.sent && ui.form.sent.reference, business: CFG.business, phone: CFG.phone, site: CFG.site.replace(/^https?:\/\//, ''),
    });
    savePdf(bytes);
  } catch (err) {
    console.error(err);
    toast('Sorry, the PDF couldn’t be made on this device.');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label; }
  }
}

function readForm() {
  const f = ui.form;
  const form = $('#mw-enquiry');
  if (!form) return f;
  for (const k of ['name', 'email', 'phone', 'postcode', 'budget', 'timeframe', 'notes', 'website']) if (form.elements[k]) f[k] = form.elements[k].value;
  f.consent = form.elements.consent.checked;
  return f;
}

function redrawSend(focus) {
  const box = $('#mw-send');
  if (!box) return;
  box.innerHTML = `<h3 class="mw-h3">Send your design</h3>${enquiryHtml(ui.form, { privacyUrl: CFG.privacy, phone: CFG.phone })}`;
  if (focus) $(focus)?.focus();
}

async function submitEnquiry() {
  const f = readForm();
  f.postcode = tidyPostcode(f.postcode);
  f.errors = validate(f);
  f.message = '';
  if (Object.keys(f.errors).length) {
    f.status = 'error';
    f.message = 'Please check the highlighted details.';
    redrawSend(`#e-${Object.keys(f.errors)[0]}`);
    return;
  }
  f.status = 'sending';
  redrawSend();
  const d = normalise(design);
  let preview = null;
  try {
    preview = await renderThumbnail(d, 640, 400, { scale: 2, quality: 0.78 });
    if (preview.length > 500000) preview = await renderThumbnail(d, 480, 300, { scale: 2, quality: 0.72 });
  } catch { /* send without a picture */ }
  const msg = (text) => { const el = $('#mw-send .mw-form__msg') || $('#mw-send button[type=submit]'); if (el) el.textContent = text; };
  const r = await sendDesign(CFG.api, f, { design: d, summary: summary(d), takeoff: takeoff(d), preview }, msg);
  if (!r.ok) {
    f.status = 'error';
    f.message = r.message;
    if (r.fields) f.errors = Object.fromEntries(Object.entries(r.fields).filter(([k]) => ['name', 'email', 'phone', 'postcode', 'budget', 'timeframe', 'consent', 'photos'].includes(k)));
    redrawSend();
    return;
  }
  f.status = 'sent';
  f.sent = { reference: r.reference, name: f.name.trim(), photosFailed: r.photosFailed, at: Date.now() };
  f.show = false;
  f.ref = null;
  f.photos.forEach((p) => URL.revokeObjectURL(p.url));
  f.photos = [];
  save();
  redrawSend();
  $('#mw-send')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

async function addPhotos(files) {
  const f = readForm();
  f.errors = { ...f.errors };
  delete f.errors.photos;
  for (const file of files) {
    if (f.photos.length >= 8) { f.errors.photos = 'You can add up to 8 photos.'; break; }
    try {
      const blob = await preparePhoto(file);
      f.photos.push({ blob, name: file.name || 'photo.jpg', url: URL.createObjectURL(blob) });
    } catch (err) { f.errors.photos = err.message; }
  }
  redrawSend();
}

function staffSave(btn) {
  if (!EDIT || !EDIT.origin) return;
  const d = normalise(design);
  btn.disabled = true;
  $('#mw-staff-msg').textContent = 'Saving…';
  window.opener.postMessage({ type: 'mm-studio:save', design: d, summary: summary(d), takeoff: takeoff(d), note: ($('#e-note')?.value || '').trim().slice(0, 200) }, EDIT.origin);
  setTimeout(() => { btn.disabled = false; }, 1500);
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

const RESETTABLE = ['room', 'tv', 'backboard', 'cabinets', 'panels', 'shelving', 'lighting', 'fireplace', 'finishes'];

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
  const content = tab.soon ? soonPanel(tab) : { room: roomPanel, tv: tvPanel, backboard: backboardPanel, cabinets: cabinetsPanel, panels: panelsPanel, shelving: shelvingPanel, lighting: lightingPanel, fireplace: fireplacePanel, finishes: finishesPanel, review: reviewPanel }[tab.id]();
  body.innerHTML = restore + head + content;
  fillSwatches();
  if (tab.id === 'room') fillTemplateThumbs();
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
  if (id === 'lighting' && ui.light !== 'evening') {
    ui.light = 'evening';
    view?.setLight('evening');
    save();
    refreshChrome();
    toast('Switched to evening so you can see the lighting.');
  }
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
    design.room = { ...fresh.room, items: [], wall: design.room.wall, floor: design.room.floor, skirting: design.room.skirting };
    rescaleWidth(prev, design.room.width);
  } else if (id === 'tv') design.tv = fresh.tv;
  else if (id === 'backboard') design.backboard = fresh.backboard;
  else if (id === 'panels') design.panels = [{ ...fresh.panels[0], w: design.room.width, h: design.room.height }];
  else if (id === 'cabinets') design.cabinets = fresh.cabinets;
  else if (id === 'shelving') design.shelving = [];
  else if (id === 'fireplace') design.fireplace = fresh.fireplace;
  else if (id === 'lighting') {
    design.lighting = fresh.lighting;
    design.backboard.led = true;
    design.cabinets.led = true;
    for (const u of design.shelving) u.led = true;
  } else if (id === 'finishes') Object.assign(design.room, { wall: fresh.room.wall, floor: fresh.room.floor, skirting: fresh.room.skirting });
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
  if (el.dataset.bool === '_shelves') {
    for (const u of design.shelving) u.led = el.checked;
    commit();
    renderPanelKeepScroll();
    return;
  }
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

panel.addEventListener('submit', (e) => {
  if (e.target.id !== 'mw-enquiry') return;
  e.preventDefault();
  if (ui.form.status !== 'sending') submitEnquiry();
});
// Clear a field's message as soon as it's corrected.
panel.addEventListener('input', (e) => {
  const ff = e.target.closest && e.target.closest('#mw-enquiry .mw-ff.has-error');
  if (!ff) return;
  ff.classList.remove('has-error');
  ff.querySelector('.mw-ff__err')?.remove();
  e.target.removeAttribute('aria-invalid');
  delete ui.form.errors[e.target.name];
}, true);
panel.addEventListener('change', (e) => {
  if (e.target.id === 'e-photos' && e.target.files) addPhotos([...e.target.files]);
}, true);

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
    if (b.dataset.set === 'cabinets.span' && v === 'custom' && design.cabinets.span !== 'custom') {
      const c = layout(normalise(design)).cabinet;
      if (c) Object.assign(design.cabinets, { w: Math.round(c.w), offsetX: Math.round(c.x + c.w / 2 - design.room.width / 2) });
    }
    if (b.dataset.set === 'fireplace.auto' && v === false && design.fireplace.auto) {
      const f = layout(normalise(design)).fireplace;
      if (f) Object.assign(design.fireplace, { y: Math.round(f.y), offsetX: Math.round(f.x + f.w / 2 - design.room.width / 2) });
    }
    if (b.dataset.set === 'cabinets.type' && v === 'floor' && design.cabinets.h < 450) design.cabinets.h = 500;
    if (b.dataset.set === 'cabinets.type' && v === 'floating' && design.cabinets.h > 500) design.cabinets.h = 400;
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
  if (b.dataset.template) {
    const t = TEMPLATES.find((x) => x.id === b.dataset.template);
    design = applyTemplate(normalise(design), t.id);
    ui.selected = null;
    commit();
    renderPanelKeepScroll();
    toast(`${t.name} applied.`, true);
    return;
  }
  if (b.dataset.addshelf) {
    const d = normalise(design);
    const sides = b.dataset.addshelf === 'both' ? ['left', 'right'] : [b.dataset.addshelf];
    const last = design.shelving[design.shelving.length - 1];
    for (const side of sides) {
      if (design.shelving.length >= 4) break;
      const r = shelfRect(d, side);
      design.shelving.push({ id: `s${Date.now().toString(36)}${design.shelving.length}`, x: r.x, w: r.w, type: last?.type || 'open', shelves: last?.shelves || 4, colour: last?.colour || design.cabinets.colour, back: last?.back || 'dark', base: 'auto', toCeiling: true, h: 1600, led: true });
    }
    commit();
    renderPanelKeepScroll();
    return;
  }
  if (b.dataset.removeShelf) {
    design.shelving.splice(Number(b.dataset.removeShelf), 1);
    commit();
    renderPanelKeepScroll();
    toast('Shelving removed.', true);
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
  if (b.dataset.removePhoto) {
    const f = readForm();
    const [gone] = f.photos.splice(Number(b.dataset.removePhoto), 1);
    if (gone) URL.revokeObjectURL(gone.url);
    redrawSend();
    return;
  }
  const a = b.dataset.action;
  if (a === 'pdf') { readForm(); makePdf(b); return; }
  if (a === 'send-again') { ui.form.show = true; ui.form.status = ''; ui.form.message = ''; ui.form.started = Date.now() - 60000; redrawSend('#e-name'); return; }
  if (a === 'staff-save') { staffSave(b); return; }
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
  } else if (a === 'centre-fire') {
    design.fireplace.offsetX = 0;
    commit();
    renderPanelKeepScroll();
  } else if (a === 'centre-cab') {
    design.cabinets.offsetX = 0;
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
// Tap a part to select it; drag it to move; drag a round handle to resize.
// On touch screens a part must be selected first, so swiping over the picture still scrolls the page.
const pointers = new Map();
let gesture = null;
const pxPerMm = () => (view.project(1000, 0).x - view.project(0, 0).x) / 1000;
const SNAP_PX = 10;
const round10 = (v) => Math.round(v / 10) * 10;

function handleAt(x, y) {
  if (!ui.selected) return null;
  const rect = partRect(normalise(design), layout(normalise(design)), ui.selected);
  if (!rect) return null;
  const a = view.project(rect.x, rect.y + rect.h), b = view.project(rect.x + rect.w, rect.y);
  for (const h of HANDLES[handleKind(ui.selected)] || []) {
    const c = handlePoint(a, b, h);
    if (Math.hypot(c.x - x, c.y - y) < 22) return h;
  }
  return null;
}

/** Lines a moving part can snap to: wall edges and centre, the floor, and other parts' edges and centres. */
function snapLines(self) {
  const d = normalise(design), L = layout(d);
  const xs = [0, d.room.width, d.room.width / 2], ys = [0, d.room.height];
  const ids = ['tv', 'backboard', 'cabinets', 'fireplace', ...L.shelving.map((u) => `shelf:${u.id}`), ...L.panels.map((s) => `panel:${s.id}`)];
  for (const id of ids) {
    if (id === self || (self === 'soundbar' && id === 'tv')) continue;
    const r = partRect(d, L, id);
    if (!r) continue;
    xs.push(r.x, r.x + r.w, r.x + r.w / 2);
    ys.push(r.y, r.y + r.h);
  }
  return { xs, ys };
}

function snap(values, lines, tol) {
  let best = null;
  for (const v of values) for (const l of lines) {
    const dlt = l - v;
    if (Math.abs(dlt) <= tol && (!best || Math.abs(dlt) < Math.abs(best.d))) best = { d: dlt, at: l };
  }
  return best;
}

/** Starting values for a drag, and whether the part can be dragged at all. */
function dragStart(part) {
  const d = normalise(design), L = layout(d);
  const rect = partRect(d, L, part);
  if (!rect) return null;
  if (part === 'backboard' && design.backboard.auto) Object.assign(design.backboard, { auto: false, w: Math.round(rect.w), h: Math.round(rect.h), centreY: Math.round(rect.y + rect.h / 2), offsetX: Math.round(rect.x + rect.w / 2 - d.room.width / 2) });
  if (part === 'cabinets' && design.cabinets.span !== 'custom') Object.assign(design.cabinets, { span: 'custom', w: Math.round(rect.w), offsetX: Math.round(rect.x + rect.w / 2 - d.room.width / 2) });
  if (part === 'fireplace' && design.fireplace.auto && design.fireplace.type !== 'cabinet') Object.assign(design.fireplace, { auto: false, y: Math.round(rect.y), offsetX: Math.round(rect.x + rect.w / 2 - d.room.width / 2) });
  return { rect: { ...rect }, snapshot: JSON.parse(JSON.stringify(design)), lines: snapLines(part) };
}

/** Apply a drag of (dx, dy) mm to a part. mode: 'move' or a handle l/r/t/b. */
function dragApply(part, mode, st, dx, dy, tol) {
  const W = design.room.width;
  const r0 = st.rect;
  let { x, y, w, h } = r0;
  ui.guides = [];
  if (mode === 'move') {
    x += dx; y += dy;
    const sx = snap([x, x + w / 2, x + w], st.lines.xs, tol);
    if (sx) { x += sx.d; ui.guides.push({ x: sx.at }); }
    const sy = snap([y, y + h], st.lines.ys, tol);
    if (sy && part !== 'cabinets') { y += sy.d; ui.guides.push({ y: sy.at }); }
  } else {
    if (mode === 'l') { const nx = Math.min(x + dx, x + w - 100); w += x - nx; x = nx; const s1 = snap([x], st.lines.xs, tol); if (s1) { w -= s1.d; x += s1.d; ui.guides.push({ x: s1.at }); } }
    if (mode === 'r') { w = Math.max(100, w + dx); const s1 = snap([x + w], st.lines.xs, tol); if (s1) { w += s1.d; ui.guides.push({ x: s1.at }); } }
    if (mode === 't') { h = Math.max(100, h + dy); }
    if (mode === 'b') { const ny = Math.min(y + dy, y + h - 100); h += y - ny; y = ny; }
  }
  x = round10(x); y = round10(y); w = round10(w); h = round10(h);
  const centreOff = round10(x + w / 2 - W / 2);
  if (part === 'tv' || part === 'soundbar') {
    const s0 = st.snapshot.tv;
    design.tv.offsetX = round10(s0.offsetX + (x - r0.x));
    design.tv.centreY = round10(s0.centreY + (y - r0.y));
  } else if (part === 'backboard') {
    Object.assign(design.backboard, { w, h, offsetX: centreOff, centreY: round10(y + h / 2) });
  } else if (part === 'cabinets') {
    Object.assign(design.cabinets, { w: Math.min(w, W), offsetX: centreOff });
    if (design.cabinets.type === 'floating' && mode === 'move') design.cabinets.lift = Math.max(0, round10(st.snapshot.cabinets.lift + dy));
  } else if (part === 'fireplace') {
    if (design.fireplace.type === 'cabinet') design.fireplace.w = w;
    else Object.assign(design.fireplace, { w, offsetX: centreOff, y: Math.max(0, y), auto: false });
    if (mode !== 'move') design.fireplace.w = w;
  } else if (part.startsWith('shelf:')) {
    const u = design.shelving.find((v) => `shelf:${v.id}` === part);
    if (u) Object.assign(u, { x: Math.max(0, x), w });
  } else if (part.startsWith('panel:')) {
    const sec = design.panels.find((v) => `panel:${v.id}` === part);
    if (sec) Object.assign(sec, { x: Math.max(0, x), w: Math.min(w, W) });
  } else if (part.startsWith('item:')) {
    const it = design.room.items.find((v) => `item:${v.id}` === part);
    if (it) Object.assign(it, { x: Math.max(0, x), y: it.type === 'door' ? 0 : Math.max(0, y), w, h: it.type === 'door' ? it.h : h });
  }
}

const DRAGGABLE = (part) => part && part !== 'lighting';

stage.addEventListener('pointerdown', (e) => {
  if (!view) return;
  stage.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (pointers.size === 1) {
    const handle = handleAt(e.offsetX, e.offsetY);
    const hit = handle ? ui.selected : view.pick(e.offsetX, e.offsetY);
    const canDrag = DRAGGABLE(hit) && (e.pointerType !== 'touch' || hit === ui.selected);
    gesture = { type: 'tap', x: e.offsetX, y: e.offsetY, t: Date.now(), moved: 0, part: hit, handle, canDrag };
  }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    gesture = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: view.zoom.z };
  }
});
stage.addEventListener('pointermove', (e) => {
  if (!view || !pointers.has(e.pointerId)) {
    if (view && e.pointerType === 'mouse' && !pointers.size) {
      const h = handleAt(e.offsetX, e.offsetY);
      stage.style.cursor = h ? (h === 'l' || h === 'r' ? 'ew-resize' : 'ns-resize') : '';
    }
    return;
  }
  const prev = pointers.get(e.pointerId);
  const cur = { x: e.offsetX, y: e.offsetY };
  pointers.set(e.pointerId, cur);
  if (gesture?.type === 'pinch' && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dd = Math.hypot(a.x - b.x, a.y - b.y);
    view.setZoom(gesture.z * (dd / gesture.d), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    refreshChrome();
    return;
  }
  if (!gesture || pointers.size !== 1) return;
  gesture.moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
  if (gesture.type === 'tap' && gesture.moved > 6 && gesture.canDrag) {
    const st = dragStart(gesture.part);
    if (st) { gesture = { ...gesture, type: 'drag', st }; ui.selected = gesture.part; stage.classList.add('is-dragging'); }
  }
  if (gesture.type === 'drag') {
    const s = pxPerMm();
    dragApply(gesture.part, gesture.handle || 'move', gesture.st, (cur.x - gesture.x) / s, -(cur.y - gesture.y) / s, SNAP_PX / s);
    if (view) view.setDesign(normalise(design));
    return;
  }
  if (gesture.type === 'tap' && view.zoom.z > 1 && !gesture.canDrag) view.panBy(cur.x - prev.x, cur.y - prev.y);
});
const endPointer = (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (gesture?.type === 'drag') {
    ui.guides = [];
    stage.classList.remove('is-dragging');
    const part = gesture.part;
    gesture = null;
    commit();
    if (tabFor(part) !== ui.tab) select(part); else { renderPanelKeepScroll(); drawOverlay(); }
    return;
  }
  if (gesture?.type === 'tap' && gesture.moved < 8 && Date.now() - gesture.t < 600 && e.type === 'pointerup') select(gesture.part || null);
  if (!pointers.size) gesture = null;
  stage.classList.toggle('is-zoomed', view && view.zoom.z > 1);
};
stage.addEventListener('pointerup', endPointer);
stage.addEventListener('pointercancel', endPointer);

function tabFor(part) {
  if (!part) return null;
  if (part === 'tv' || part === 'soundbar') return 'tv';
  if (part.startsWith('item:')) return 'room';
  if (part.startsWith('panel:')) return 'panels';
  if (part.startsWith('shelf:')) return 'shelving';
  return { backboard: 'backboard', cabinets: 'cabinets', fireplace: 'fireplace', lighting: 'lighting' }[part] || null;
}

// arrow keys nudge the selected part by 10 mm (50 mm with Shift)
document.addEventListener('keydown', (e) => {
  if (!ui.selected || !DRAGGABLE(ui.selected) || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
  const step = e.shiftKey ? 50 : 10;
  const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
  if (e.key === 'Escape' && !$('#mw-preview').classList.contains('is-full')) { ui.selected = null; drawOverlay(); return; }
  if (!k) return;
  const st = dragStart(ui.selected);
  if (!st) return;
  e.preventDefault();
  dragApply(ui.selected, 'move', st, k[0], k[1], 0);
  ui.guides = [];
  commit();
  drawOverlay();
});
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
  } else if (part === 'fireplace') {
    if (ui.tab !== 'fireplace') goTab('fireplace');
  } else if (part === 'lighting') {
    if (ui.tab !== 'lighting') goTab('lighting');
  } else if (part === 'cabinets') {
    if (ui.tab !== 'cabinets') goTab('cabinets');
  } else if (part.startsWith('shelf:')) {
    if (ui.tab !== 'shelving') goTab('shelving');
    const card = $(`[data-shelf="${CSS.escape(part.slice(6))}"]`);
    if (card) { card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); card.classList.remove('is-flash'); void card.offsetWidth; card.classList.add('is-flash'); }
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
// The finish library: last copy on this device straight away, the latest in the background.
function useCatalogue(list, templates) {
  applyTemplates(templates);
  thumbGen += 1;
  const jobs = applyCatalogue(list);
  if (jobs.length) loadPhotos(jobs, () => { swatchUrls.clear(); refresh({ panel: true }); view?.requestRender(); });
}
const cachedLib = cachedCatalogue();
if (cachedLib) useCatalogue(cachedLib.finishes, cachedLib.templates);
fetchCatalogue(CFG.api).then((lib) => {
  if (!lib || JSON.stringify(lib) === JSON.stringify(cachedLib)) return;
  useCatalogue(lib.finishes, lib.templates);
  swatchUrls.clear();
  freshStart();
  design = normalise(design);
  refresh({ panel: true });
  view?.requestRender();
});

load();
/** A first-time visitor starts from the starting design as edited in the dashboard (until they change anything). */
function freshStart() {
  if (ui.restored || EDIT || history.past.length || committed !== JSON.stringify(design)) return;
  const first = TEMPLATES.some((t) => t.id === design.template) ? design.template : TEMPLATES[0]?.id;
  if (!first || !TEMPLATE_DESIGNS.has(first)) return;
  design = applyTemplate(design, first);
  committed = JSON.stringify(design);
}
freshStart();
ui.visited.add(ui.tab);
if (EDIT) {
  ui.restored = false;
  root.classList.add('is-staff-edit');
  window.addEventListener('message', (e) => {
    if (!ADMIN_ORIGINS.includes(e.origin) || e.source !== window.opener) return;
    const m = e.data;
    if (!m || typeof m !== 'object') return;
    EDIT.origin = e.origin;
    const builtIn = typeof m.template === 'string' && TEMPLATES.concat(BUILT_IN_TEMPLATES).some((t) => t.id === m.template) ? m.template : 'blank';
    if (m.type === 'mm-studio:load' && (m.design && typeof m.design === 'object' || m.mode === 'template')) {
      EDIT.mode = m.mode === 'template' ? 'template' : 'enquiry';
      design = m.design && typeof m.design === 'object' ? normalise(m.design) : applyTemplate(defaultDesign(), builtIn, { builtIn: true });
      if (EDIT.mode === 'template') ui.tab = 'room';
      EDIT.label = String(m.label || '').slice(0, 120);
      committed = JSON.stringify(design);
      history.past = []; history.future = [];
      save();
      if (EDIT.mode !== 'template') ui.tab = 'review';
      ui.visited = new Set(TABS.map((t) => t.id));
      renderPanel();
      refresh();
      toast(`Editing ${EDIT.label || 'the customer design'}. Make your changes, then save on the Review step.`);
    } else if (m.type === 'mm-studio:saved') {
      const el = $('#mw-staff-msg');
      if (el) el.textContent = typeof m.message === 'string' ? m.message.slice(0, 200) : `Saved as version ${Number(m.version) || ''} in the dashboard.`;
      toast('Saved to the dashboard.');
    } else if (m.type === 'mm-studio:error') {
      const el = $('#mw-staff-msg');
      if (el) el.textContent = String(m.message || 'Could not save.').slice(0, 200);
    }
  });
  for (const o of ADMIN_ORIGINS) { try { window.opener.postMessage({ type: 'mm-studio:ready' }, o); } catch { /* not that one */ } }
}
renderPanel();
refreshChrome();
startPreview();
refreshChrome();
try {
  if (!EDIT && !localStorage.getItem('mm-media-wall:tip')) {
    setTimeout(() => toast(isPhone() ? 'Tip: tap anything in the picture to select it, then drag to move it.' : 'Tip: drag anything in the picture to move it, or its round handles to resize it.'), 1500);
    localStorage.setItem('mm-media-wall:tip', '1');
  }
} catch { /* no storage: skip the tip */ }
window.MMStudio = { get design() { return normalise(design); }, view: () => view, layout: () => layout(normalise(design)) };
