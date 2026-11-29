// Media Wall Studio: the page controller (panel, preview controls, saving).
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
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  ruler: '<path d="M3 15.5 15.5 3 21 8.5 8.5 21z"/><path d="m7 12 2 2M10 9l2 2M13 6l2 2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  expand: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  shrink: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
  fit: '<rect x="4" y="6" width="16" height="12" rx="1.5"/><path d="M8 10v4M16 10v4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
};
const icon = (name, size = 18) => `<svg class="mw-i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

const TABS = [
  { id: 'room', label: 'Room & Dimensions' },
  { id: 'tv', label: 'TV' },
  { id: 'backboard', label: 'Backboard' },
  { id: 'panels', label: 'Wall Panels' },
  { id: 'cabinets', label: 'Cabinets', soon: true, lead: 'Floating or floor-standing storage, made to fit your wall.', items: ['Width, height, depth and number of units', 'Handleless, push-to-open or handled doors and drawers', 'Rounded or square ends', 'Cashmere, taupe, stone grey, sage, oak, walnut and more'] },
  { id: 'shelving', label: 'Shelving', soon: true, lead: 'Tall shelving and display units on one or both sides.', items: ['Open, enclosed or glass-fronted', 'Number of shelves and spacing', 'Lit shelves and vertical LED channels', 'Floating shelves and recessed niches'] },
  { id: 'fireplace', label: 'Fireplace', soon: true, lead: 'An optional electric fire built into the wall.', items: ['Linear, recessed or built into cabinetry', 'Size and position', 'Stone-effect hearth', 'Clearance guidance (checked at survey)'] },
  { id: 'lighting', label: 'Lighting', soon: true, lead: 'The finishing touch that makes a media wall glow.', items: ['LED behind the backboard, under and over cabinets', 'Shelf, niche and ceiling lighting', 'Warm, natural or cool white', 'Brightness, and compare on and off'] },
  { id: 'finishes', label: 'Room Finishes', soon: true, lead: 'Make the room look like yours.', items: ['Wall and ceiling colour', 'Carpet, laminate, LVT, timber, herringbone or tiles', 'Skirting boards'] },
  { id: 'review', label: 'Review & Enquiry' },
];
const OPEN_TABS = TABS;

// ------------------------------------------------------------------ state
let design = defaultDesign();
const ui = { tab: 'room', measure: false, light: 'day', visited: new Set(['room']), selected: null, restored: false };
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
      if (OPEN_TABS.some((t) => t.id === saved.ui.tab)) ui.tab = saved.ui.tab;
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
    $('#mw-loading').innerHTML = `<p><strong>The live preview can't run on this browser.</strong><br>You can still plan your wall here and send it to us.</p>`;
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

// ------------------------------------------------------------------ panel HTML
const field = ({ path, label, unit = 'mm', min, max, step = 10, hint = '', id }) => {
  const fid = id || `f-${path.replace(/\./g, '-')}`;
  return `<div class="mw-field">
    <label for="${fid}">${esc(label)}</label>
    <div class="mw-num">
      <button type="button" class="mw-num__btn" data-step="-${step}" data-for="${fid}" aria-label="Decrease ${esc(label)}">${icon('minus', 16)}</button>
      <input id="${fid}" type="number" inputmode="numeric" data-path="${path}" min="${min}" max="${max}" step="${step}" value="${esc(getPath(design, path) ?? '')}">
      <span class="mw-num__unit">${unit}</span>
      <button type="button" class="mw-num__btn" data-step="${step}" data-for="${fid}" aria-label="Increase ${esc(label)}">${icon('plus', 16)}</button>
    </div>
    ${hint ? `<p class="mw-hint">${esc(hint)}</p>` : ''}
  </div>`;
};

const segmented = (path, options, label) => `<div class="mw-field">
  ${label ? `<span class="mw-label" id="l-${path.replace(/\./g, '-')}">${esc(label)}</span>` : ''}
  <div class="mw-seg" role="radiogroup"${label ? ` aria-labelledby="l-${path.replace(/\./g, '-')}"` : ''}>
    ${options.map(([value, text]) => {
      const on = String(getPath(design, path)) === String(value);
      return `<button type="button" role="radio" aria-checked="${on}" class="mw-seg__opt${on ? ' is-on' : ''}" data-set="${path}" data-value="${esc(value)}">${esc(text)}</button>`;
    }).join('')}
  </div>
</div>`;

const slider = ({ path, label, min, max, step = 10, unit = 'mm', extra = '' }) => {
  const fid = `s-${path.replace(/\./g, '-')}`;
  return `<div class="mw-field">
  <div class="mw-field__row"><label for="${fid}">${esc(label)}</label>${extra}</div>
  <div class="mw-slider">
    <input id="${fid}" type="range" data-path="${path}" min="${min}" max="${max}" step="${step}" value="${esc(getPath(design, path))}">
    <div class="mw-num mw-num--compact"><input type="number" inputmode="numeric" data-path="${path}" min="${min}" max="${max}" step="${step}" value="${esc(getPath(design, path))}" aria-label="${esc(label)} in ${unit}"><span class="mw-num__unit">${unit}</span></div>
  </div>
</div>`;
};

function notesFor(part) {
  const list = checks(normalise(design)).filter((c) => !part || c.part === part);
  if (!list.length) return '';
  return `<ul class="mw-notes" role="list">${list.map((c) => `<li class="mw-note mw-note--${c.level}">${icon(c.level === 'warn' ? 'alert' : 'info', 16)}<span>${esc(c.msg)}</span></li>`).join('')}</ul>`;
}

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
      <div class="mw-grid2">
        ${field({ path: `${base}.x`, label: 'From left corner', min: 0, max: r.width })}
        ${t.onFloor ? '' : field({ path: `${base}.y`, label: 'From floor', min: 0, max: r.height })}
        ${field({ path: `${base}.w`, label: 'Width', min: 50, max: r.width })}
        ${field({ path: `${base}.h`, label: 'Height', min: 50, max: r.height })}
      </div>
    </li>`;
  }).join('');
  return `<div class="mw-section">
    <h2 class="mw-h">Your wall</h2>
    <p class="mw-lead">Measure the wall you want to design, from corner to corner. The preview scales to your sizes.</p>
    ${r.approx ? `<p class="mw-approx">${icon('info', 16)}<span>Using typical sizes. Swap in your own measurements when you have them.</span></p>` : ''}
    <div class="mw-grid2">
      ${field({ path: 'room.width', label: 'Wall width', min: LIMITS.width[0], max: LIMITS.width[1] })}
      ${field({ path: 'room.height', label: 'Ceiling height', min: LIMITS.height[0], max: LIMITS.height[1] })}
    </div>
    ${field({ path: 'room.depth', label: 'Room depth', min: LIMITS.depth[0], max: LIMITS.depth[1], hint: 'From this wall to the wall opposite. It helps us judge viewing distance.' })}
    <label class="mw-check"><input type="checkbox" data-bool="room.approx"${r.approx ? ' checked' : ''}><span>I’m not sure of the exact sizes</span></label>
    ${r.approx ? '' : `<button type="button" class="mw-link" data-action="typical">Don’t know your sizes? Use a typical room</button>`}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">On this wall</h3>
    <p class="mw-lead">Add anything the design needs to work around.</p>
    ${items ? `<ul class="mw-items" role="list">${items}</ul>` : ''}
    <div class="mw-add">${Object.entries(ITEM_TYPES).map(([k, t]) => `<button type="button" class="mw-chip" data-add="${k}">${icon('plus', 15)}${t.label}</button>`).join('')}</div>
    ${notesFor('room')}
  </div>`;
}

function tvPanel() {
  const tv = design.tv;
  const W = design.room.width;
  const s = tvSize(tv);
  if (!tv.on) {
    return `<div class="mw-section">
      <h2 class="mw-h">TV</h2>
      ${segmented('tv.on', [[true, 'Include a TV'], [false, 'No TV']])}
      <p class="mw-lead">No TV: this will be a decorative feature wall. You can add one back at any time.</p>
    </div>`;
  }
  const preset = !tv.custom && TV_SIZES.includes(tv.size);
  return `<div class="mw-section">
    <h2 class="mw-h">TV</h2>
    ${segmented('tv.on', [[true, 'Include a TV'], [false, 'No TV']])}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Screen size</h3>
    <div class="mw-chips" role="radiogroup" aria-label="Screen size">
      ${TV_SIZES.map((n) => { const on = !tv.custom && tv.size === n; return `<button type="button" role="radio" aria-checked="${on}" class="mw-chip${on ? ' is-on' : ''}" data-size="${n}">${n}″</button>`; }).join('')}
    </div>
    <div class="mw-grid2">
      ${tv.custom ? '' : field({ path: 'tv.size', label: preset ? 'Or another size' : 'Screen size', unit: 'inch', min: LIMITS.tvSize[0], max: LIMITS.tvSize[1], step: 1 })}
    </div>
    <p class="mw-hint">${tv.custom ? 'Your TV' : `A ${tv.size}″ TV`} is about <strong>${s.w} × ${s.h} mm</strong>.</p>
    <label class="mw-check"><input type="checkbox" data-bool="tv.custom"${tv.custom ? ' checked' : ''}><span>Enter my TV’s exact size</span></label>
    ${tv.custom ? `<div class="mw-grid2">${field({ path: 'tv.w', label: 'TV width', min: 300, max: 3000 })}${field({ path: 'tv.h', label: 'TV height', min: 200, max: 2000 })}</div>` : ''}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Position</h3>
    ${segmented('tv.mount', [['surface', 'On the wall'], ['recessed', 'Recessed']], 'Mounting')}
    ${slider({ path: 'tv.centreY', label: 'Height to centre of TV', min: 500, max: Math.max(600, design.room.height - 300) })}
    ${slider({ path: 'tv.offsetX', label: 'Left or right of centre', min: -Math.round(W / 2), max: Math.round(W / 2), extra: tv.offsetX ? '<button type="button" class="mw-link mw-link--small" data-action="centre-tv">Centre it</button>' : '<span class="mw-tag">Centred</span>' })}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Sound and cables</h3>
    ${segmented('tv.soundbar', [['none', 'No soundbar'], ['below', 'Below TV'], ['above', 'Above TV']], 'Soundbar')}
    <div class="mw-field">
      <label for="f-cables">Cables</label>
      <select id="f-cables" class="mw-select" data-path="tv.cables">${CABLE_OPTIONS.map(([k, t]) => `<option value="${k}"${tv.cables === k ? ' selected' : ''}>${t}</option>`).join('')}</select>
    </div>
    <label class="mw-check"><input type="checkbox" data-bool="tv.screen"${tv.screen ? ' checked' : ''}><span>Show a picture on the screen</span></label>
    ${notesFor('tv')}
  </div>`;
}

// Finish and colour pickers. Images are painted after the panel appears (see fillSwatches).
const finishPicker = (path, ids, current, paintPath, currentPaint) => `<div class="mw-swatches" role="radiogroup" aria-label="Finish">
  ${ids.map((id) => {
    const f = finishById(id);
    const on = id === current;
    return `<button type="button" role="radio" aria-checked="${on}" class="mw-sw${on ? ' is-on' : ''}" data-set="${path}" data-value="${id}">
      <span class="mw-sw__img" data-sw="${id === 'paint' ? `paint:${currentPaint}` : `f:${id}`}"${id === 'paint' ? ` style="background:${PAINTS.find((c) => c.id === currentPaint).hex}"` : ''}></span>
      <span class="mw-sw__name">${esc(id === 'paint' ? 'Painted' : f.name)}</span></button>`;
  }).join('')}
</div>`;

const paintPicker = (path, current) => `<div class="mw-field"><span class="mw-label">Colour: ${esc(PAINTS.find((c) => c.id === current).name)}</span>
  <div class="mw-colours" role="radiogroup" aria-label="Paint colour">
  ${PAINTS.map((c) => `<button type="button" role="radio" aria-checked="${c.id === current}" class="mw-colour${c.id === current ? ' is-on' : ''}" data-set="${path}" data-value="${c.id}" title="${esc(c.name)}" aria-label="${esc(c.name)}"><span style="background:${c.hex}"></span></button>`).join('')}
  </div></div>`;

const profilePicker = (path, sec) => `<div class="mw-swatches mw-swatches--profiles" role="radiogroup" aria-label="Panel type">
  ${PROFILES.map((p) => {
    const on = p.id === sec.profile;
    const fin = p.finishes.includes(finishById(sec.finish).kind) ? sec.finish : finishesFor(p.id)[0].id;
    return `<button type="button" role="radio" aria-checked="${on}" class="mw-sw${on ? ' is-on' : ''}" data-set="${path}" data-value="${p.id}">
      <span class="mw-sw__img" data-sw="p:${p.id}:${fin}:${sec.paint}"${p.id === 'painted' ? ` style="background:${PAINTS.find((c) => c.id === sec.paint).hex}"` : ''}></span><span class="mw-sw__name">${esc(p.name)}</span></button>`;
  }).join('')}
</div>`;

function fillSwatches() {
  const todo = $$('[data-sw]').filter((el) => !el.dataset.done && !el.dataset.sw.startsWith('paint:'));
  const step = () => {
    const el = todo.shift();
    if (!el) return;
    const [kind, a, b, c] = el.dataset.sw.split(':');
    const url = kind === 'f' ? swatchFor(a) : kind === 'p' && a !== 'painted' ? profileSwatch(a, b, c) : null;
    if (url) el.style.backgroundImage = `url(${url})`;
    el.dataset.done = '1';
    setTimeout(step, 0);
  };
  setTimeout(step, 30);
}

function backboardPanel() {
  const B = design.backboard;
  const L = layout(normalise(design));
  if (!B.on) {
    return `<div class="mw-section"><h2 class="mw-h">Backboard</h2>
      <p class="mw-lead">A feature panel behind the TV that frames it, hides the cables and can glow with LED light.</p>
      ${segmented('backboard.on', [[true, 'Add a backboard'], [false, 'No backboard']])}</div>`;
  }
  const W = design.room.width, H = design.room.height;
  return `<div class="mw-section">
    <h2 class="mw-h">Backboard</h2>
    <p class="mw-lead">A feature panel behind the TV that frames it, hides the cables and can glow with LED light.</p>
    ${segmented('backboard.on', [[true, 'Add a backboard'], [false, 'No backboard']])}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Finish</h3>
    ${finishPicker('backboard.finish', BACKBOARD_FINISHES, B.finish, 'backboard.paint', B.paint)}
    ${B.finish === 'paint' ? paintPicker('backboard.paint', B.paint) : ''}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Size and position</h3>
    <label class="mw-check"><input type="checkbox" data-bool="backboard.auto"${B.auto ? ' checked' : ''}><span>Size it around the TV for me</span></label>
    ${B.auto ? `<p class="mw-hint">Currently <strong>${Math.round(L.backboard.w)} × ${Math.round(L.backboard.h)} mm</strong>, centred on the TV. Untick to set your own size.</p>` : `
    <div class="mw-grid2">${field({ path: 'backboard.w', label: 'Width', min: 300, max: W })}${field({ path: 'backboard.h', label: 'Height', min: 300, max: H })}</div>
    ${slider({ path: 'backboard.centreY', label: 'Height to centre', min: 300, max: H - 150 })}
    ${slider({ path: 'backboard.offsetX', label: 'Left or right of centre', min: -Math.round(W / 2), max: Math.round(W / 2), extra: B.offsetX ? '<button type="button" class="mw-link mw-link--small" data-action="centre-bb">Centre it</button>' : '<span class="mw-tag">Centred</span>' })}`}
    <div class="mw-field"><span class="mw-label" id="l-bb-t">Depth from the wall</span>
      <div class="mw-chips" role="radiogroup" aria-labelledby="l-bb-t">${[18, 25, 36, 50, 75, 100].map((t) => `<button type="button" role="radio" aria-checked="${B.t === t}" class="mw-chip${B.t === t ? ' is-on' : ''}" data-set="backboard.t" data-value="${t}">${t} mm</button>`).join('')}</div>
      <p class="mw-hint">Deeper boards float further off the wall and hide more cabling.</p></div>
    ${segmented('backboard.corners', [['square', 'Square corners'], ['rounded', 'Rounded corners']], 'Corners')}
    ${B.corners === 'rounded' ? slider({ path: 'backboard.radius', label: 'Corner radius', min: 10, max: 300 }) : ''}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Lighting</h3>
    <label class="mw-check"><input type="checkbox" data-bool="backboard.led"${B.led ? ' checked' : ''}><span>Warm LED glow behind the backboard</span></label>
    <p class="mw-hint">Switch the preview to <strong>Evening</strong> to see it glow.</p>
    ${notesFor('backboard')}
  </div>`;
}

function panelsPanel() {
  const W = design.room.width, H = design.room.height;
  const cards = design.panels.map((sec, i) => {
    const base = `panels.${i}`;
    const fins = finishesFor(sec.profile).map((f) => f.id);
    const full = sec.x === 0 && sec.w >= W;
    return `<li class="mw-item mw-sec" data-section="${esc(sec.id)}">
      <div class="mw-item__head"><strong>${design.panels.length > 1 ? `Section ${i + 1}` : 'Panelling'}</strong>
        <button type="button" class="mw-icon-btn" data-remove-panel="${i}" aria-label="Remove section ${i + 1}">${icon('trash', 17)}</button></div>
      <span class="mw-label">Panel type</span>
      ${profilePicker(`${base}.profile`, sec)}
      ${fins.length > 1 || fins[0] !== 'paint' ? `<span class="mw-label">Finish</span>${finishPicker(`${base}.finish`, fins, sec.finish, `${base}.paint`, sec.paint)}` : ''}
      ${sec.finish === 'paint' ? paintPicker(`${base}.paint`, sec.paint) : ''}
      <span class="mw-label">Where</span>
      <div class="mw-chips">${PLACEMENTS.filter(([k]) => k !== 'both').map(([k, t]) => `<button type="button" class="mw-chip mw-chip--sm" data-place="${i}:${k}">${t}</button>`).join('')}</div>
      <div class="mw-grid2">${field({ path: `${base}.x`, label: 'From left corner', min: 0, max: W - 100 })}${field({ path: `${base}.w`, label: full ? 'Width (full wall)' : 'Width', min: 100, max: W })}</div>
      <label class="mw-check"><input type="checkbox" data-bool="${base}.fullHeight"${sec.fullHeight ? ' checked' : ''}><span>Floor to ceiling</span></label>
      ${sec.fullHeight ? '' : `<div class="mw-grid2">${field({ path: `${base}.y`, label: 'From floor', min: 0, max: H - 100 })}${field({ path: `${base}.h`, label: 'Height', min: 100, max: H })}</div>`}
    </li>`;
  }).join('');
  return `<div class="mw-section">
    <h2 class="mw-h">Wall panels</h2>
    <p class="mw-lead">Add texture across the whole wall or just parts of it. You can mix different panels and finishes.</p>
    ${cards ? `<ul class="mw-items" role="list">${cards}</ul>` : '<p class="mw-coming">No panelling yet. The wall is plain painted plaster.</p>'}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">${design.panels.length ? 'Add another section' : 'Add panelling'}</h3>
    <div class="mw-add">${PLACEMENTS.map(([k, t]) => `<button type="button" class="mw-chip" data-addpanel="${k}">${icon('plus', 15)}${t}</button>`).join('')}</div>
    ${notesFor('panels')}
  </div>`;
}

function reviewPanel() {
  const d = normalise(design);
  return `<div class="mw-section">
    <h2 class="mw-h">Your design so far</h2>
    <dl class="mw-summary">${summary(d).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${notesFor(null) || `<p class="mw-ok">${icon('check', 16)}<span>No problems spotted.</span></p>`}
  </div>
  <div class="mw-section">
    <h3 class="mw-h3">Send your design</h3>
    <p class="mw-coming">You\u2019ll be able to download your design and send it to us for a free, no-obligation quote here.</p>
  </div>
  <div class="mw-section">
    <div class="mw-reset" id="mw-reset">
      <button type="button" class="mw-link" data-action="ask-reset">Start again with a blank design</button>
    </div>
  </div>`;
}

function soonPanel(tab) {
  return `<div class="mw-section">
    <h2 class="mw-h">${esc(tab.label)}</h2>
    <p class="mw-lead">${esc(tab.lead)}</p>
    <ul class="mw-next-up" role="list">${tab.items.map((t) => `<li>${icon('check', 16)}<span>${esc(t)}</span></li>`).join('')}</ul>
    <p class="mw-coming">These options are being added to the Design Studio next.</p>
  </div>`;
}

function renderTabs() {
  const warn = new Set(checks(normalise(design)).filter((c) => c.level === 'warn').map((c) => c.part));
  const nav = $('#mw-tabs');
  nav.innerHTML = TABS.map((t, i) => {
    const on = t.id === ui.tab;
    const done = !on && ui.visited.has(t.id) && !t.soon;
    const mark = warn.has(t.id) ? '<span class="mw-step__dot" title="Something to check"></span>' : done ? `<span class="mw-step__mark">${icon('check', 16)}</span>` : '';
    return `<button type="button" role="tab" id="tab-${t.id}" aria-selected="${on}" aria-controls="mw-body" class="mw-step${on ? ' is-on' : ''}${done ? ' is-done' : ''}" data-tab="${t.id}">
      <span class="mw-step__n">${i + 1}</span><span class="mw-step__label">${esc(t.label)}</span>${mark}
    </button>`;
  }).join('');
  const active = $(`#tab-${ui.tab}`);
  if (active && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = active.offsetLeft - nav.clientWidth / 2 + active.offsetWidth / 2;
}

function renderPanel() {
  const tab = TABS.find((t) => t.id === ui.tab) || TABS[0];
  const body = $('#mw-body');
  const restore = ui.restored ? `<div class="mw-restored" role="status">${icon('check', 16)}<span>We’ve brought back your last design.</span><button type="button" class="mw-link mw-link--small" data-action="ask-reset">Start again</button><button type="button" class="mw-icon-btn" data-action="dismiss-restored" aria-label="Dismiss">${icon('close', 16)}</button></div>` : '';
  body.innerHTML = restore + (tab.soon ? soonPanel(tab) : tab.id === 'room' ? roomPanel() : tab.id === 'tv' ? tvPanel() : tab.id === 'backboard' ? backboardPanel() : tab.id === 'panels' ? panelsPanel() : reviewPanel());
  fillSwatches();
  body.setAttribute('aria-labelledby', `tab-${tab.id}`);
  const idx = OPEN_TABS.findIndex((t) => t.id === tab.id);
  const next = OPEN_TABS[idx + 1];
  const prev = OPEN_TABS[idx - 1];
  $('#mw-foot').innerHTML = `${prev ? `<button type="button" class="btn btn--outline mw-prev" data-tab="${prev.id}">Back</button>` : '<span></span>'}
    ${next ? `<button type="button" class="btn btn--primary mw-next" data-tab="${next.id}">Next: ${esc(next.label)}${icon('arrow', 18)}</button>` : ''}`;
  renderTabs();
}

function syncInputs() {
  for (const el of $$('[data-path]')) {
    if (el === document.activeElement) continue;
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
  if (panel) renderPanel();
  else syncInputs();
  refreshChrome();
}

function goTab(id) {
  const tab = TABS.find((t) => t.id === id);
  if (!tab) return;
  ui.tab = id;
  ui.visited.add(id);
  save();
  renderPanel();
  refreshChrome();
  $('#mw-body').scrollTop = 0;
}

// ------------------------------------------------------------------ panel events
const panel = $('#mw-panel');

panel.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.dataset.path || el.tagName === 'SELECT') return;
  if (el.value === '' || !Number.isFinite(Number(el.value))) return;
  setPath(design, el.dataset.path, Number(el.value));
  if (el.dataset.path === 'tv.size') design.tv.custom = false;
  // keep the twin control (slider/number) in step, then redraw without saving a history step yet
  for (const twin of $$(`[data-path="${el.dataset.path}"]`)) if (twin !== el) twin.value = el.value;
  if (view) view.setDesign(normalise(design));
  refreshChrome();
});

panel.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.bool) {
    if (el.dataset.bool === 'backboard.auto' && !el.checked) {
      const b = layout(normalise(design)).backboard;
      if (b) Object.assign(design.backboard, { w: Math.round(b.w), h: Math.round(b.h), centreY: Math.round(b.y + b.h / 2), offsetX: Math.round(b.x + b.w / 2 - design.room.width / 2) });
    }
    setPath(design, el.dataset.bool, el.checked);
    if (el.dataset.bool === 'tv.custom' && el.checked) {
      const s = tvSize({ ...design.tv, custom: false });
      design.tv.w = s.w;
      design.tv.h = s.h;
    }
    commit();
    renderPanel();
    return;
  }
  if (!el.dataset.path) return;
  if (el.tagName === 'SELECT') setPath(design, el.dataset.path, el.value);
  else if (el.value === '' || !Number.isFinite(Number(el.value))) { syncInputs(); return; }
  else setPath(design, el.dataset.path, Number(el.value));
  if (el.dataset.path === 'room.width') {
    const prev = JSON.parse(committed).room.width;
    for (const sec of design.panels) if (sec.x === 0 && sec.w >= prev) sec.w = design.room.width;
  }
  const structural = ['room.width', 'room.height', 'tv.size', 'backboard.w', 'backboard.h'].includes(el.dataset.path) || el.dataset.path.startsWith('room.items') || el.dataset.path.startsWith('panels.');
  commit();
  const notes = el.type === 'range' || structural;
  if (notes) {
    const y = window.scrollY;
    const focusId = document.activeElement && document.activeElement.id;
    renderPanel();
    window.scrollTo(0, y);
    if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
  }
});

$('#mw-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (b) goTab(b.dataset.tab);
});

panel.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.tab) {
    goTab(b.dataset.tab);
    if (window.innerWidth <= 960) window.scrollTo({ top: $('#mw-body').getBoundingClientRect().top + window.scrollY - (window.innerHeight * 0.55), behavior: 'smooth' });
    return;
  }
  if (b.dataset.step) {
    const input = document.getElementById(b.dataset.for);
    const step = Number(b.dataset.step);
    const v = Number(input.value || 0) + step;
    setPath(design, input.dataset.path, v);
    if (input.dataset.path === 'tv.size') design.tv.custom = false;
    commit();
    if (input.dataset.path === 'tv.size' || input.dataset.path.startsWith('room.')) renderPanelKeepScroll();
    return;
  }
  if (b.dataset.set) {
    let v = b.dataset.value;
    if (v === 'true') v = true; else if (v === 'false') v = false; else if (/^-?\d+$/.test(v)) v = Number(v);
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
    const x = b.dataset.add === 'door' ? 150 : Math.round((W - t.w) / 2 / 10) * 10;
    design.room.items.push({ id, type: b.dataset.add, w: t.w, h: t.h, x: b.dataset.add === 'socket' ? Math.round(W * 0.75) : x, y: t.y });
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
    return;
  }
  const a = b.dataset.action;
  if (a === 'typical') {
    Object.assign(design.room, TYPICAL_ROOM, { approx: true });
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
  } else if (a === 'dismiss-restored') {
    ui.restored = false;
    renderPanelKeepScroll();
  } else if (a === 'ask-reset') {
    const box = $('#mw-reset') || $('.mw-restored');
    const target = $('#mw-reset');
    if (target) {
      target.innerHTML = `<p class="mw-confirm">Clear this design and start again? This can’t be undone.</p>
        <div class="mw-confirm__btns"><button type="button" class="btn btn--outline" data-action="cancel-reset">Keep my design</button><button type="button" class="btn btn--primary" data-action="do-reset">Start again</button></div>`;
    } else if (box) {
      goTab('review');
      $('#mw-reset')?.querySelector('button')?.click();
    }
  } else if (a === 'cancel-reset') {
    renderPanelKeepScroll();
  } else if (a === 'do-reset') {
    history.past.push(committed);
    design = defaultDesign();
    ui.restored = false;
    ui.selected = null;
    commit();
    goTab('room');
  }
});

function renderPanelKeepScroll() {
  const y = window.scrollY;
  const bodyScroll = $('#mw-body').scrollTop;
  renderPanel();
  window.scrollTo(0, y);
  $('#mw-body').scrollTop = bodyScroll;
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
