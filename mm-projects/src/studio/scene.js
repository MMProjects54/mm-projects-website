// Media Wall Studio: the live front elevation.
// A flat, straight-on, to-scale drawing of the wall (SVG, in millimetres).
// Redrawn instantly on every change; crisp at any size and easy to export later.
import { layout, unitCount, WALL_COLOURS, FLOORS } from './model.js';
import { oakFloor, plaster, floorTexture } from './textures.js';
import { textureFor, profileById, paintById, PAINTS } from './materials.js';

const NS = 'http://www.w3.org/2000/svg';
// The TV picture, turned into a data URL once so snapshots (thumbnails, PDF) include it.
const TV_PICTURE = { url: 'images/studio/tv-screen.jpg' };
const SHARED = { urls: null, floorTex: {} };
fetch(TV_PICTURE.url).then((r) => r.blob()).then((b) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); })).then((u) => { TV_PICTURE.url = u; }).catch(() => {});
// Warm-white light colours used in the drawing, and what they become for natural or cool white.
const WARM = ['#ffbe72', '#ffd9a8', '#ffcf94', '#ffc07a', '#ffd6a0', '#ffc98a', '#ffe2b8'];
const TEMPS = {
  natural: WARM.map((c, i) => [c, ['#ffe4c2', '#fff0dc', '#ffeacc', '#ffe2bd', '#ffeccf', '#ffe5c4', '#fff3e2'][i]]),
  cool: WARM.map((c, i) => [c, ['#dfeaff', '#eef4ff', '#e4edff', '#d9e6ff', '#e8f0ff', '#dde8ff', '#f2f6ff'][i]]),
};
const r1 = (n) => Math.round(n * 10) / 10;

export function webglAvailable() {
  return true; // kept for compatibility: the elevation needs no 3D support
}

export class WallView {
  constructor(host, { onRender } = {}) {
    this.host = host;
    this.onRender = onRender || (() => {});
    this.light = 'day';
    this.zoom = { z: 1, cx: 0.5, cy: 0.5 };
    this.refined = true;
    this.pending = false;

    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'wall-view__canvas');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Front view of your wall design');
    host.prepend(svg);
    this.svg = svg;

    if (!SHARED.urls) {
      const wood = oakFloor(window.innerWidth > 760 ? 2 : 1);
      const pl = plaster();
      SHARED.urls = { wood: wood.map.toDataURL('image/jpeg', 0.85), plaster: pl.map.toDataURL('image/jpeg', 0.85) };
    }
    this.urls = SHARED.urls;
    this.floorTex = SHARED.floorTex;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }

  // ------------------------------------------------------------------ drawing
  setDesign(d) {
    this.design = d;
    this.requestRender();
  }

  setLight(mode) {
    this.light = mode === 'evening' ? 'evening' : 'day';
    this.requestRender();
  }

  requestRender() {
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.draw();
    });
  }

  /** The area shown when not zoomed: the whole wall, a margin and a strip of floor. */
  baseBox() {
    const W = this.design.room.width, H = this.design.room.height;
    const m = Math.max(140, Math.max(W, H) * 0.05);
    const floor = Math.max(180, H * 0.1);
    let x = -m, y = -m, w = W + 2 * m, h = H + m + floor;
    // keep the wall centred in the preview's shape
    const aspect = this.cw / this.ch || 1.6;
    if (w / h < aspect) { const nw = h * aspect; x -= (nw - w) / 2; w = nw; } else { const nh = w / aspect; y -= (nh - h) / 2; h = nh; }
    return { x, y, w, h };
  }

  viewBox() {
    const b = this.baseBox();
    const z = this.zoom.z;
    if (z <= 1.001) return b;
    const w = b.w / z, h = b.h / z;
    return { x: b.x + this.zoom.cx * b.w - w / 2, y: b.y + this.zoom.cy * b.h - h / 2, w, h };
  }

  draw() {
    if (!this.design) return;
    const d = this.design;
    const W = d.room.width, H = d.room.height;
    const Y = (y) => H - y; // mm from floor -> svg y
    const vb = this.viewBox();
    this.vb = vb;
    this.svg.setAttribute('viewBox', `${r1(vb.x)} ${r1(vb.y)} ${r1(vb.w)} ${r1(vb.h)}`);
    const evening = this.light === 'evening';
    const big = { x: -W * 2 - 5000, w: W * 5 + 10000 };
    const p = layout(d);
    const floorH = Math.max(180, H * 0.1) + 4000;
    const items = d.room.items.map((it) => this.item(it, Y)).join('');
    const q = this.cw > 700 ? 2 : 1;
    const extra = []; // per-part defs (texture and profile patterns)
    const panels = p.panels.map((sec, i) => this.panel(sec, i, Y, q, extra, evening)).join('');
    const board = p.backboard ? this.backboard(d, p.backboard, Y, q, extra, evening) : null;
    const shelves = p.shelving.map((u, i) => this.shelfUnit(d, u, i, Y, q, extra, evening));
    const cab = p.cabinet ? this.cabinets(d, p, Y, q, extra, evening) : null;
    const fire = p.fireplace ? this.fireplace(d, p, Y, q, extra) : null;
    const wallHex = (WALL_COLOURS.find((c) => c.id === d.room.wall) || WALL_COLOURS[0]).hex;
    const floor = FLOORS.find((f) => f.id === d.room.floor) || FLOORS[0];
    this.host.style.background = wallHex;
    const sconces = this.wallLightSpots(d, p);
    let out = `<defs>
  <pattern id="mw-plaster" patternUnits="userSpaceOnUse" width="700" height="700"><image href="${this.urls.plaster}" width="700" height="700" preserveAspectRatio="none"/></pattern>
  ${this.floorPattern(floor, H)}
  <linearGradient id="mw-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6e2dc"/><stop offset="1" stop-color="#dcd7cf"/></linearGradient>
  <linearGradient id="mw-wallshade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.07"/><stop offset="0.25" stop-color="#000" stop-opacity="0"/><stop offset="0.85" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.05"/></linearGradient>
  <linearGradient id="mw-corner-l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.08"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="mw-corner-r" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.08"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="mw-floorshade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.18"/><stop offset="0.06" stop-color="#000" stop-opacity="0.04"/><stop offset="1" stop-color="#000" stop-opacity="0.12"/></linearGradient>
  <linearGradient id="mw-gloss" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.10"/><stop offset="0.45" stop-color="#fff" stop-opacity="0.02"/><stop offset="0.46" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="mw-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bcd2e6"/><stop offset="0.6" stop-color="#e9f0f3"/><stop offset="0.62" stop-color="#b7c4a7"/><stop offset="1" stop-color="#8d9e7d"/></linearGradient>
  <radialGradient id="mw-wash" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#ffd6a0" stop-opacity="0.62"/><stop offset="0.35" stop-color="#ffc98a" stop-opacity="0.34"/><stop offset="0.7" stop-color="#ffc07a" stop-opacity="0.1"/><stop offset="1" stop-color="#ffc07a" stop-opacity="0"/></radialGradient>
  <clipPath id="mw-wallclip"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>
  <filter id="mw-shadow" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#2a2018" flood-opacity="0.22"/></filter>
  <filter id="mw-shadow-sm" x="-20%" y="-50%" width="140%" height="220%"><feDropShadow dx="0" dy="5" stdDeviation="6" flood-color="#2a2018" flood-opacity="0.25"/></filter>
  <linearGradient id="g-slat" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0.16"/><stop offset="0.12" stop-color="#fff" stop-opacity="0.04"/><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.24"/></linearGradient>
  <linearGradient id="g-gap" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#050505"/><stop offset="0.5" stop-color="#141414"/><stop offset="1" stop-color="#1b1b1b"/></linearGradient>
  <linearGradient id="g-arc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.34"/><stop offset="0.12" stop-color="#000" stop-opacity="0.08"/><stop offset="0.32" stop-color="#fff" stop-opacity="0.2"/><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="0.9" stop-color="#000" stop-opacity="0.22"/><stop offset="1" stop-color="#000" stop-opacity="0.4"/></linearGradient>
  <linearGradient id="g-concave" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0.26"/><stop offset="0.08" stop-color="#000" stop-opacity="0.06"/><stop offset="0.38" stop-color="#000" stop-opacity="0.26"/><stop offset="0.75" stop-color="#000" stop-opacity="0.06"/><stop offset="0.96" stop-color="#fff" stop-opacity="0.18"/><stop offset="1" stop-color="#fff" stop-opacity="0.3"/></linearGradient>
  <linearGradient id="g-rib" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0.14"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.14"/></linearGradient>
  <linearGradient id="g-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.09"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.07"/></linearGradient>
  <linearGradient id="g-capl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.32"/><stop offset="0.45" stop-color="#000" stop-opacity="0.08"/><stop offset="0.75" stop-color="#fff" stop-opacity="0.1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="g-capr" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.38"/><stop offset="0.45" stop-color="#000" stop-opacity="0.12"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="g-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.35"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
  <linearGradient id="g-up" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffcf94" stop-opacity="0.9"/><stop offset="0.4" stop-color="#ffc07a" stop-opacity="0.35"/><stop offset="1" stop-color="#ffc07a" stop-opacity="0"/></linearGradient>
  <linearGradient id="g-firebox" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d0a09"/><stop offset="0.7" stop-color="#22140c"/><stop offset="1" stop-color="#3a1c0c"/></linearGradient>
  <linearGradient id="g-embers" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a24" stop-opacity="0.85"/><stop offset="0.5" stop-color="#c2420f"/><stop offset="1" stop-color="#5a1d08"/></linearGradient>
  <radialGradient id="g-flame" cx="0.5" cy="0.95" r="0.9"><stop offset="0" stop-color="#fff3c4"/><stop offset="0.25" stop-color="#ffc24a"/><stop offset="0.6" stop-color="#ff7a1c" stop-opacity="0.85"/><stop offset="1" stop-color="#d9410a" stop-opacity="0"/></radialGradient>
  <linearGradient id="g-down" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf94" stop-opacity="0.95"/><stop offset="0.35" stop-color="#ffc07a" stop-opacity="0.45"/><stop offset="1" stop-color="#ffc07a" stop-opacity="0"/></linearGradient>
  <filter id="mw-edge" x="-10%" y="-5%" width="120%" height="110%"><feDropShadow dx="6" dy="4" stdDeviation="7" flood-color="#21180f" flood-opacity="0.3"/></filter>
  <filter id="mw-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="70"/></filter>
  <filter id="mw-glow-tight" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16"/></filter>
  __EXTRA__
</defs>
<rect x="${big.x}" y="${-H * 3 - 5000}" width="${big.w}" height="${H * 6 + 10000}" fill="url(#mw-bg)"/>
<g class="mw-wall">
  <rect x="${big.x}" y="${-H * 3 - 5000}" width="${big.w}" height="${H * 4 + 5000}" fill="${wallHex}"/>
  <rect x="${big.x}" y="${-H * 3 - 5000}" width="${big.w}" height="${H * 4 + 5000}" fill="url(#mw-plaster)" style="mix-blend-mode:multiply" opacity="0.35"/>
</g>
<g class="mw-floor">
  <rect x="${big.x}" y="${H}" width="${big.w}" height="${floorH}" fill="${floor.base}"/>
  <rect x="${big.x}" y="${H}" width="${big.w}" height="${floorH}" fill="url(#mw-floortex)" style="mix-blend-mode:multiply" opacity="${floor.tex === 'wood' ? 0.6 : 0.8}"/>
  <rect x="${big.x}" y="${H}" width="${big.w}" height="${Math.max(180, H * 0.1)}" fill="url(#mw-floorshade)"/>
</g>
${this.skirting(d, Y, wallHex)}
${panels}
${items}
${shelves.map((x) => x.face).join('')}
${cab ? cab.face : ''}
${board ? board.face : ''}
${fire ? fire.face : ''}
${sconces.map((c) => `<g data-part="lighting"><rect x="${r1(c.x - 45)}" y="${r1(Y(c.y) - 40)}" width="90" height="80" rx="8" fill="#b08d5e"/><rect x="${r1(c.x - 30)}" y="${r1(Y(c.y) - 170)}" width="60" height="340" rx="30" fill="#c9a774" filter="url(#mw-shadow-sm)"/><rect x="${r1(c.x - 30)}" y="${r1(Y(c.y) - 170)}" width="18" height="340" rx="9" fill="#fff" opacity="0.25"/></g>`).join('')}`;
    // parts in front of the wall
    if (p.soundbar) {
      const r = p.soundbar;
      out += `<g data-part="soundbar" filter="url(#mw-shadow-sm)"><rect x="${r1(r.x)}" y="${r1(Y(r.y + r.h))}" width="${r1(r.w)}" height="${r1(r.h)}" rx="${r1(Math.min(22, r.h / 2))}" fill="#26272a"/>
        <rect x="${r1(r.x + 14)}" y="${r1(Y(r.y + r.h) + 8)}" width="${r1(r.w - 28)}" height="${r1(r.h - 22)}" rx="10" fill="#2f3033"/>
        <rect x="${r1(r.x + r.w / 2 - 30)}" y="${r1(Y(r.y) - 8)}" width="60" height="3" rx="1.5" fill="#55575b"/></g>`;
    }
    if (p.tv) out += this.tv(d, p.tv, Y, evening);
    if (evening) {
      const Li = d.lighting;
      out += `<rect class="mw-night" x="${big.x}" y="${-H * 3 - 5000}" width="${big.w}" height="${H * 6 + 10000}" fill="#0d0907" opacity="${Li.on ? 0.66 : 0.8}" pointer-events="none"/>`;
      if (Li.on) {
        let lights = '';
        const wallW = { x: big.x, w: big.w };
        if (Li.downlights) {
          const n = Math.max(2, Math.min(5, Math.round(W / 1200)));
          for (let i = 0; i < n; i++) {
            const x = (W * (i + 0.5)) / n;
            lights += `<ellipse cx="${r1(x)}" cy="${r1(-H * 0.05)}" rx="${r1(Math.min(W / n, 1500) * 0.62)}" ry="${r1(H * 0.85)}" fill="url(#mw-wash)"/>`;
          }
        }
        if (Li.cove) lights += `<rect x="${wallW.x}" y="0" width="${wallW.w}" height="${r1(H * 0.32)}" fill="url(#g-down)" opacity="0.8"/><rect x="${wallW.x}" y="-6" width="${wallW.w}" height="24" fill="#ffe2b8" filter="url(#mw-glow-tight)"/>`;
        if (Li.aboveCab && p.cabinet) {
          const c = p.cabinet, t = Y(c.y + c.h + (p.worktop ? p.worktop.h : 0));
          lights += `<rect x="${r1(c.x + 40)}" y="${r1(t - 320)}" width="${r1(c.w - 80)}" height="320" fill="url(#g-up)" filter="url(#mw-glow-tight)"/>`;
        }
        for (const c of sconces) {
          const cy = Y(c.y);
          lights += `<path d="M${r1(c.x - 40)} ${r1(cy - 170)}L${r1(c.x - 260)} ${r1(cy - 900)}H${r1(c.x + 260)}L${r1(c.x + 40)} ${r1(cy - 170)}Z" fill="url(#g-up)" filter="url(#mw-glow)"/><path d="M${r1(c.x - 40)} ${r1(cy + 170)}L${r1(c.x - 260)} ${r1(cy + 900)}H${r1(c.x + 260)}L${r1(c.x + 40)} ${r1(cy + 170)}Z" fill="url(#g-down)" filter="url(#mw-glow)"/><rect x="${r1(c.x - 30)}" y="${r1(cy - 170)}" width="60" height="340" rx="30" fill="#ffe2b8" opacity="0.5"/>`;
        }
        lights = `<g clip-path="url(#mw-wallclip)">${lights}</g>`;
        if (board) lights += board.night;
        if (cab) lights += cab.night;
        lights += shelves.map((x) => x.night).join('');
        out += `<g class="mw-lights" pointer-events="none" opacity="${(0.35 + Li.brightness / 100 * 0.65).toFixed(2)}">${lights}</g>`;
      }
      if (fire) out += `<g pointer-events="none">${fire.night}</g>`;
      if (p.tv && d.tv.screen) out += this.screen(p.tv, Y, 0.9);
    }
    // light colour (the drawing uses warm white; swap for natural or cool)
    const tint = TEMPS[d.lighting.temp];
    if (tint) for (const [from, to] of tint) out = out.split(from).join(to);
    this.svg.innerHTML = out.replace('__EXTRA__', extra.join(''));
    this.onRender(this);
    this.host.dispatchEvent(new CustomEvent('refined'));
  }

  /** Pattern filling a surface with a finish's texture, anchored at (x, top). */
  texPattern(id, finish, paint, x, top, q) {
    const t = textureFor(finish, paint, q);
    const [tw, th] = t.tile;
    return `<pattern id="${id}" patternUnits="userSpaceOnUse" x="${r1(x)}" y="${r1(top)}" width="${tw}" height="${th}"><image href="${t.url}" width="${tw}" height="${th}" preserveAspectRatio="none"/></pattern>`;
  }

  /** Pattern drawing a profile's relief (slats, flutes...) over the finish. */
  profilePattern(id, prof, x) {
    const P = prof.pitch;
    const tall = 400;
    let body = '';
    if (prof.id === 'slat') {
      const s = 27;
      body = `<rect width="${s}" height="${tall}" fill="url(#g-slat)"/><rect x="${s}" width="${P - s}" height="${tall}" fill="url(#g-gap)"/>`;
    } else if (prof.id === 'arc' || prof.id === 'large-flute') body = `<rect width="${P}" height="${tall}" fill="url(#g-arc)"/>`;
    else if (prof.id === 'concave') body = `<rect width="${P}" height="${tall}" fill="url(#g-concave)"/>`;
    else if (prof.id === 'ribbed') body = `<rect width="14" height="${tall}" fill="url(#g-rib)"/><rect x="14" width="6" height="${tall}" fill="#000" opacity="0.36"/>`;
    else if (prof.id === 'flat') body = `<rect width="2.5" height="${tall}" fill="#000" opacity="0.26"/><rect x="2.5" width="2" height="${tall}" fill="#fff" opacity="0.12"/>`;
    else if (prof.id === 'stone') body = `<rect width="2" height="${tall}" fill="#000" opacity="0.08"/>`;
    else if (prof.id === 'architectural') {
      return `<pattern id="${id}" patternUnits="userSpaceOnUse" x="${r1(x)}" y="0" width="600" height="1200"><rect width="8" height="1200" fill="#000" opacity="0.28"/><rect x="8" width="3" height="1200" fill="#fff" opacity="0.14"/><rect width="600" height="8" fill="#000" opacity="0.28"/><rect y="8" width="600" height="3" fill="#fff" opacity="0.14"/></pattern>`;
    } else return '';
    return `<pattern id="${id}" patternUnits="userSpaceOnUse" x="${r1(x)}" y="0" width="${P}" height="${tall}">${body}</pattern>`;
  }

  panel(sec, i, Y, q, extra, evening) {
    const s = sec.ref;
    const prof = profileById(s.profile);
    const top = Y(sec.y + sec.h);
    const rect = (fill, more = '') => `<rect x="${r1(sec.x)}" y="${r1(top)}" width="${r1(sec.w)}" height="${r1(sec.h)}" fill="${fill}"${more}/>`;
    let fill;
    if (s.finish === 'paint') fill = paintById(s.paint).hex;
    else { extra.push(this.texPattern(`tx-p${i}`, s.finish, s.paint, sec.x, top, q)); fill = `url(#tx-p${i})`; }
    let out = rect(fill);
    if (s.finish === 'paint') out += rect('url(#mw-plaster)', ' style="mix-blend-mode:multiply" opacity="0.6"');
    const pp = this.profilePattern(`pf-p${i}`, prof, sec.x);
    if (pp) { extra.push(pp); out += rect(`url(#pf-p${i})`); }
    out += rect('url(#mw-wallshade)');
    const edge = prof.depth > 6 ? ' filter="url(#mw-edge)"' : '';
    return `<g data-part="panel:${s.id}"${edge}>${out}</g>`;
  }

  /** Fill for a cabinet colour id (paint colour or a wood finish). */
  colourFill(id, key, x, top, q, extra) {
    const paint = PAINTS.find((c) => c.id === id);
    if (paint) return { fill: paint.hex, paint: true };
    extra.push(this.texPattern(key, id, null, x, top, q));
    return { fill: `url(#${key})`, paint: false };
  }

  handle(kind, cx, cy, horizontal = true) {
    if (kind === 'bar') return horizontal ? `<rect x="${r1(cx - 80)}" y="${r1(cy - 5)}" width="160" height="10" rx="5" fill="#a9a59d"/><rect x="${r1(cx - 80)}" y="${r1(cy - 5)}" width="160" height="3" rx="1.5" fill="#fff" opacity="0.45"/>`
      : `<rect x="${r1(cx - 5)}" y="${r1(cy - 80)}" width="10" height="160" rx="5" fill="#a9a59d"/>`;
    if (kind === 'knob') return `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="15" fill="#a9a59d"/><circle cx="${r1(cx - 4)}" cy="${r1(cy - 4)}" r="5" fill="#fff" opacity="0.4"/>`;
    return '';
  }

  cabinets(d, p, Y, q, extra, evening) {
    const C = d.cabinets;
    const r = p.cabinet;
    const top = Y(r.y + r.h);
    const col = this.colourFill(C.colour, 'tx-cab', r.x, top, q, extra);
    const n = unitCount(C, r.w);
    const cap = C.ends === 'rounded' ? Math.min(180, C.depth / 2, r.w / 6) : 0;
    const fx = r.x + cap, fw = r.w - 2 * cap;
    const gap = 3;
    let face = `<g data-part="cabinets">`;
    // shadow on the wall beneath floating units, plinth for floor units
    if (C.type === 'floating') face += `<rect x="${r1(r.x + 20)}" y="${r1(top + r.h - 10)}" width="${r1(r.w - 40)}" height="40" fill="#2a2018" opacity="${evening ? 0.15 : 0.22}" filter="url(#mw-glow-tight)"/>`;
    else face += `<rect x="${r1(r.x + 30)}" y="${r1(Y(90))}" width="${r1(r.w - 60)}" height="90" fill="#1e1c1a"/>`;
    const bodyH = C.type === 'floating' ? r.h : r.h - 90;
    const bodyTop = top;
    face += `<g filter="url(#mw-edge)"><rect x="${r1(r.x)}" y="${r1(bodyTop)}" width="${r1(r.w)}" height="${r1(bodyH)}" rx="${cap ? r1(Math.min(cap, bodyH / 2) * 0.35) : 2}" fill="${col.fill}"/></g>`;
    if (col.paint) face += `<rect x="${r1(r.x)}" y="${r1(bodyTop)}" width="${r1(r.w)}" height="${r1(bodyH)}" fill="url(#mw-plaster)" style="mix-blend-mode:multiply" opacity="0.4"/>`;
    // rounded ends: curved end panels shaded like a cylinder
    if (cap) {
      face += `<rect x="${r1(r.x)}" y="${r1(bodyTop)}" width="${r1(cap)}" height="${r1(bodyH)}" fill="url(#g-capl)"/>`;
      face += `<rect x="${r1(r.x + r.w - cap)}" y="${r1(bodyTop)}" width="${r1(cap)}" height="${r1(bodyH)}" fill="url(#g-capr)"/>`;
    }
    // fronts
    const uw = fw / n;
    const drawerUnit = (i) => C.fronts === 'drawers' || (C.fronts === 'mixed' && n >= 3 && i > 0 && i < n - 1) || (C.fronts === 'mixed' && n < 3 && i === 0);
    for (let i = 0; i < n; i++) {
      const x0 = fx + i * uw;
      if (i > 0) face += `<rect x="${r1(x0 - gap / 2)}" y="${r1(bodyTop)}" width="${gap}" height="${r1(bodyH)}" fill="#000" opacity="0.38"/>`;
      if (drawerUnit(i)) {
        const dh = bodyH / 2;
        face += `<rect x="${r1(x0)}" y="${r1(bodyTop + dh - gap / 2)}" width="${r1(uw)}" height="${gap}" fill="#000" opacity="0.38"/>`;
        if (C.handles === 'bar' || C.handles === 'knob') for (const k of [0, 1]) face += this.handle(C.handles, x0 + uw / 2, bodyTop + dh * k + 60);
      } else if (C.handles === 'bar' || C.handles === 'knob') {
        face += this.handle(C.handles, x0 + uw / 2, bodyTop + 60);
      }
    }
    if (C.handles === 'groove') face += `<rect x="${r1(fx)}" y="${r1(bodyTop)}" width="${r1(fw)}" height="22" fill="#000" opacity="0.32"/><rect x="${r1(fx)}" y="${r1(bodyTop + 22)}" width="${r1(fw)}" height="3" fill="#fff" opacity="0.18"/>`;
    face += `<rect x="${r1(r.x)}" y="${r1(bodyTop)}" width="${r1(r.w)}" height="${r1(bodyH)}" fill="url(#g-face)"/>`;
    // worktop
    if (p.worktop) {
      const wt = p.worktop;
      const wy = Y(wt.y + wt.h);
      let wfill = col.fill;
      if (C.top !== 'match') { extra.push(this.texPattern('tx-top', C.top, null, wt.x, wy, q)); wfill = 'url(#tx-top)'; }
      const rx = cap ? Math.min(cap * 0.35, wt.h / 2) : 2;
      face += `<rect x="${r1(wt.x)}" y="${r1(wy)}" width="${r1(wt.w)}" height="${r1(wt.h)}" rx="${r1(rx)}" fill="${wfill}"/>`;
      face += `<rect x="${r1(wt.x)}" y="${r1(wy)}" width="${r1(wt.w)}" height="${r1(Math.min(4, wt.h / 3))}" fill="#fff" opacity="0.3"/><rect x="${r1(wt.x)}" y="${r1(wy + wt.h - 3)}" width="${r1(wt.w)}" height="3" fill="#000" opacity="0.25"/>`;
      if (C.top === 'match') face += `<rect x="${r1(wt.x)}" y="${r1(wy + wt.h)}" width="${r1(wt.w)}" height="2" fill="#000" opacity="0.3"/>`;
    }
    face += '</g>';
    // LED strip under floating cabinets
    let night = '';
    if (C.led && C.type === 'floating') {
      const glow = `<rect x="${r1(r.x + 40)}" y="${r1(top + r.h)}" width="${r1(r.w - 80)}" height="${r1(Math.min(r.y, 260))}" fill="url(#g-down)"/>`;
      extra.push(`<mask id="mw-cabmask" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000"><rect x="-100000" y="-100000" width="200000" height="200000" fill="#fff"/><rect x="${r1(r.x)}" y="${r1(top)}" width="${r1(r.w)}" height="${r1(r.h)}" fill="#000"/></mask>`);
      night = `<g mask="url(#mw-cabmask)" pointer-events="none"><g filter="url(#mw-glow-tight)" opacity="0.95">${glow}</g><rect x="${r1(r.x + 30)}" y="${r1(top + r.h - 2)}" width="${r1(r.w - 60)}" height="6" fill="#ffe2b8" filter="url(#mw-glow-tight)"/></g>`;
      if (!evening) face = face.replace('<g data-part="cabinets">', `<g data-part="cabinets"><g opacity="0.25" filter="url(#mw-glow-tight)">${glow}</g>`);
    }
    return { face, night };
  }

  /** Simple shelf styling: books, vases, plants and bowls, always the same for a given spot. */
  decor(x, yBase, w, h, k) {
    const kind = k % 4;
    const cx = x + w / 2;
    if (h < 160 || w < 180) return '';
    if (kind === 0) {
      const cols = ['#7c6650', '#c9b8a0', '#3f4a44', '#a48a6c', '#e4dccf'];
      let out = '', bx = cx - Math.min(w * 0.3, 120);
      for (let i = 0; i < 5; i++) { const bh = Math.min(h * 0.62, 180 + ((i * 37) % 50)), bw = 28 + ((i * 13) % 14); out += `<rect x="${r1(bx)}" y="${r1(yBase - bh)}" width="${bw}" height="${r1(bh)}" rx="2" fill="${cols[i]}"/>`; bx += bw + 2; }
      return out;
    }
    if (kind === 1) {
      const vh = Math.min(h * 0.55, 200), vw = vh * 0.55;
      return `<path d="M${r1(cx - vw / 2)} ${r1(yBase)}c${r1(-vw * 0.15)} ${r1(-vh * 0.55)} ${r1(vw * 0.1)} ${r1(-vh * 0.75)} ${r1(vw * 0.3)} ${r1(-vh)}h${r1(vw * 0.4)}c${r1(vw * 0.2)} ${r1(vh * 0.25)} ${r1(vw * 0.45)} ${r1(vh * 0.45)} ${r1(vw * 0.3)} ${r1(vh)}z" fill="#e8e2d8"/><path d="M${r1(cx - vw * 0.12)} ${r1(yBase - vh)}l-20 -60M${r1(cx)} ${r1(yBase - vh)}l10 -80M${r1(cx + vw * 0.1)} ${r1(yBase - vh)}l30 -50" stroke="#8a7a62" stroke-width="5" fill="none"/>`;
    }
    if (kind === 2) {
      const ph = Math.min(h * 0.45, 150);
      return `<rect x="${r1(cx - 60)}" y="${r1(yBase - ph * 0.55)}" width="120" height="${r1(ph * 0.55)}" rx="10" fill="#d9d2c6"/><circle cx="${r1(cx - 30)}" cy="${r1(yBase - ph * 0.7)}" r="${r1(ph * 0.3)}" fill="#5f7656"/><circle cx="${r1(cx + 25)}" cy="${r1(yBase - ph * 0.8)}" r="${r1(ph * 0.33)}" fill="#6f8a64"/><circle cx="${r1(cx)}" cy="${r1(yBase - ph)}" r="${r1(ph * 0.28)}" fill="#7f9a72"/>`;
    }
    return `<ellipse cx="${r1(cx)}" cy="${r1(yBase - 28)}" rx="${r1(Math.min(w * 0.3, 130))}" ry="28" fill="#b8a991"/><rect x="${r1(cx - Math.min(w * 0.3, 130))}" y="${r1(yBase - 30)}" width="${r1(Math.min(w * 0.6, 260))}" height="30" fill="#b8a991"/>`;
  }

  shelfUnit(d, u, i, Y, q, extra, evening) {
    const U = u.ref;
    const top = Y(u.y + u.h);
    const col = this.colourFill(U.colour, `tx-sh${i}`, u.x, top, q, extra);
    const T = 30; // board thickness
    const n = U.shelves;
    const backFill = U.back === 'dark' ? '#2a2724' : U.back === 'light' ? '#ece7df' : col.fill;
    let face = `<g data-part="shelf:${U.id}">`;
    let night = '';
    if (U.type === 'floating') {
      const step = u.h / (n + 1);
      for (let k = 1; k <= n; k++) {
        const y = top + u.h - step * k;
        face += `<rect x="${r1(u.x)}" y="${r1(y + T)}" width="${r1(u.w)}" height="40" fill="#2a2018" opacity="0.18" filter="url(#mw-glow-tight)"/>`;
        face += `<rect x="${r1(u.x)}" y="${r1(y)}" width="${r1(u.w)}" height="${T + 10}" fill="${col.fill}" filter="url(#mw-edge)"/><rect x="${r1(u.x)}" y="${r1(y)}" width="${r1(u.w)}" height="4" fill="#fff" opacity="0.3"/>`;
        if (d.styling) face += this.decor(u.x, y, u.w, step - T - 20, k + i);
        if (U.led) night += `<rect x="${r1(u.x + 20)}" y="${r1(y + T + 10)}" width="${r1(u.w - 40)}" height="${r1(Math.min(step * 0.7, 300))}" fill="url(#g-down)" filter="url(#mw-glow-tight)"/>`;
      }
      face += '</g>';
      return { face, night: night ? `<g pointer-events="none">${night}</g>` : '' };
    }
    face += `<g filter="url(#mw-edge)"><rect x="${r1(u.x)}" y="${r1(top)}" width="${r1(u.w)}" height="${r1(u.h)}" fill="${col.fill}"/></g>`;
    const inner = { x: u.x + T, y: top + T, w: u.w - 2 * T, h: u.h - 2 * T };
    const divider = u.w > 1200;
    const cols = divider ? 2 : 1;
    const cw = (inner.w - (cols - 1) * T) / cols;
    const step = (inner.h - (n - 1) * T) / n;
    for (let c = 0; c < cols; c++) {
      const cx0 = inner.x + c * (cw + T);
      for (let k = 0; k < n; k++) {
        const oy = inner.y + k * (step + T);
        face += `<rect x="${r1(cx0)}" y="${r1(oy)}" width="${r1(cw)}" height="${r1(step)}" fill="${backFill}"/>`;
        if (U.back === 'match' && !col.paint) face += `<rect x="${r1(cx0)}" y="${r1(oy)}" width="${r1(cw)}" height="${r1(step)}" fill="#000" opacity="0.18"/>`;
        face += `<rect x="${r1(cx0)}" y="${r1(oy)}" width="${r1(cw)}" height="${r1(Math.min(60, step / 3))}" fill="url(#g-shade)"/>`;
        if (U.type !== 'enclosed' && d.styling) face += this.decor(cx0, oy + step, cw, step - 30, k + c * 3 + i * 2);
        if (U.led && U.type !== 'enclosed') night += `<rect x="${r1(cx0)}" y="${r1(oy)}" width="${r1(cw)}" height="${r1(step)}" fill="url(#g-down)"/>`;
      }
    }
    if (U.type === 'glass') {
      const doors = u.w > 700 ? 2 : 1;
      const dw = (u.w - 2 * 12) / doors;
      for (let k = 0; k < doors; k++) {
        const x0 = u.x + 12 + k * dw;
        face += `<rect x="${r1(x0)}" y="${r1(top + 12)}" width="${r1(dw - 3)}" height="${r1(u.h - 24)}" fill="#cfe0e6" opacity="0.16"/><rect x="${r1(x0)}" y="${r1(top + 12)}" width="${r1(dw - 3)}" height="${r1(u.h - 24)}" fill="none" stroke="#3b3935" stroke-width="16"/>`;
        face += `<path d="M${r1(x0 + dw * 0.15)} ${r1(top + u.h * 0.2)}l${r1(dw * 0.4)} ${r1(-u.h * 0.12)}v${r1(u.h * 0.08)}l${r1(-dw * 0.4)} ${r1(u.h * 0.12)}z" fill="#fff" opacity="0.08"/>`;
        if (d.cabinets.handles === 'bar') face += this.handle('bar', k === 0 && doors === 2 ? x0 + dw - 40 : x0 + 40, top + u.h / 2, false);
      }
    }
    if (U.type === 'enclosed') {
      const doors = u.w > 600 ? 2 : 1;
      const dw = u.w / doors;
      for (let k = 0; k < doors; k++) {
        const x0 = u.x + k * dw;
        face += `<rect x="${r1(x0 + 1.5)}" y="${r1(top)}" width="${r1(dw - 3)}" height="${r1(u.h)}" fill="${col.fill}"/>`;
        if (k > 0) face += `<rect x="${r1(x0 - 1.5)}" y="${r1(top)}" width="3" height="${r1(u.h)}" fill="#000" opacity="0.38"/>`;
        const hk = d.cabinets.handles;
        if (hk === 'bar' || hk === 'knob') face += this.handle(hk, doors === 2 ? (k === 0 ? x0 + dw - 50 : x0 + 50) : x0 + dw - 50, top + u.h * 0.45, false);
      }
      face += `<rect x="${r1(u.x)}" y="${r1(top)}" width="${r1(u.w)}" height="${r1(u.h)}" fill="url(#g-face)"/>`;
    }
    face += '</g>';
    return { face, night: night ? `<g pointer-events="none" opacity="0.9">${night}</g>` : '' };
  }

  backboard(d, b, Y, q, extra, evening) {
    const B = d.backboard;
    const top = Y(b.y + b.h);
    const rx = B.corners === 'rounded' ? Math.min(B.radius, b.w / 2, b.h / 2) : 2;
    const shape = (fill, more = '', grow = 0) => `<rect x="${r1(b.x - grow)}" y="${r1(top - grow)}" width="${r1(b.w + 2 * grow)}" height="${r1(b.h + 2 * grow)}" rx="${r1(rx + grow)}" fill="${fill}"${more}/>`;
    let fill;
    if (B.finish === 'paint') fill = paintById(B.paint).hex;
    else { extra.push(this.texPattern('tx-bb', B.finish, B.paint, b.x, top, q)); fill = 'url(#tx-bb)'; }
    const led = '#ffbe72';
    const t = B.t;
    extra.push(`<filter id="mw-bbshadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="${r1(2 + t * 0.12)}" dy="${r1(4 + t * 0.22)}" stdDeviation="${r1(6 + t * 0.35)}" flood-color="#21180f" flood-opacity="${evening ? 0.15 : 0.32}"/></filter>`);
    extra.push(`<mask id="mw-bbmask" maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000"><rect x="-100000" y="-100000" width="200000" height="200000" fill="#fff"/>${shape('#000')}</mask>`);
    let face = '<g data-part="backboard">';
    if (B.led && !evening) face += shape(led, ' filter="url(#mw-glow)" opacity="0.2"', 10);
    face += `<g filter="url(#mw-bbshadow)">${shape(fill)}</g>`;
    if (B.finish === 'paint') face += shape('url(#mw-plaster)', ' style="mix-blend-mode:multiply" opacity="0.5"');
    face += shape('url(#g-face)');
    face += shape('none', ` stroke="#fff" stroke-opacity="0.22" stroke-width="3"`);
    face += '</g>';
    let night = '';
    if (B.led) night = `<g mask="url(#mw-bbmask)" pointer-events="none">${shape(led, ' filter="url(#mw-glow)" opacity="0.95"', 30)}${shape('#ffd9a8', ' filter="url(#mw-glow-tight)" opacity="0.9"', 4)}</g>`;
    return { face, night };
  }

  floorPattern(floor, H) {
    if (floor.tex === 'wood') return `<pattern id="mw-floortex" patternUnits="userSpaceOnUse" width="2400" height="300" y="${H}"><image href="${this.urls.wood}" width="2400" height="300" preserveAspectRatio="none"/></pattern>`;
    if (!this.floorTex[floor.tex]) {
      const t = floorTexture(floor.tex);
      this.floorTex[floor.tex] = { url: t.canvas.toDataURL('image/jpeg', 0.85), w: t.w, h: t.h };
    }
    const t = this.floorTex[floor.tex];
    return `<pattern id="mw-floortex" patternUnits="userSpaceOnUse" width="${t.w}" height="${t.h}" y="${H}"><image href="${t.url}" width="${t.w}" height="${t.h}" preserveAspectRatio="none"/></pattern>`;
  }

  /** Decorative wall lights either side of the TV area. */
  wallLightSpots(d, p) {
    if (!d.lighting.wallLights) return [];
    const W = d.room.width;
    const ref = p.backboard || p.tv || { x: W / 2 - 800, w: 1600 };
    let xs = [ref.x - 260, ref.x + ref.w + 260];
    xs = xs.map((x) => {
      for (const u of p.shelving) if (x > u.x - 120 && x < u.x + u.w + 120) x = x < u.x + u.w / 2 ? u.x - 150 : u.x + u.w + 150;
      return x;
    }).filter((x) => x > 120 && x < W - 120);
    return xs.map((x) => ({ x, y: 1700 }));
  }

  skirting(d, Y, wallHex) {
    if (d.room.skirting === 'none') return '';
    const fill = d.room.skirting === 'wall' ? wallHex : '#f2eee8';
    const W = this.vb.x + this.vb.w + 10000;
    const h = 120;
    const doors = d.room.items.filter((it) => it.type === 'door').map((it) => [it.x - 70, it.x + it.w + 70]).sort((a, b) => a[0] - b[0]);
    let x0 = this.vb.x - 10000, out = '';
    for (const [a, b] of [...doors, [W, W]]) {
      if (a - x0 > 5) out += `<rect x="${r1(x0)}" y="${Y(h)}" width="${r1(a - x0)}" height="${h}" fill="${fill}"/><rect x="${r1(x0)}" y="${Y(h)}" width="${r1(a - x0)}" height="6" fill="#fff" opacity="0.7"/><rect x="${r1(x0)}" y="${Y(h) + 6}" width="${r1(a - x0)}" height="3" fill="#000" opacity="0.06"/>`;
      x0 = Math.max(x0, b);
    }
    return `<g class="mw-skirting">${out}</g>`;
  }

  item(it, Y) {
    const x = it.x, y = Y(it.y + it.h), w = it.w, h = it.h;
    const part = `item:${it.id}`;
    if (it.type === 'door') {
      const a = 70;
      return `<g data-part="${part}">
        <rect x="${x - a}" y="${y - a}" width="${w + 2 * a}" height="${h + a}" fill="#efebe5"/>
        <rect x="${x - a}" y="${y - a}" width="${w + 2 * a}" height="${h + a}" fill="none" stroke="#000" stroke-opacity="0.08" stroke-width="3"/>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e8e3db"/>
        <rect x="${x + w * 0.14}" y="${y + h * 0.08}" width="${w * 0.72}" height="${h * 0.36}" rx="4" fill="none" stroke="#000" stroke-opacity="0.09" stroke-width="5"/>
        <rect x="${x + w * 0.14}" y="${y + h * 0.52}" width="${w * 0.72}" height="${h * 0.4}" rx="4" fill="none" stroke="#000" stroke-opacity="0.09" stroke-width="5"/>
        <rect x="${x + w - 140}" y="${Y(1000) - 9}" width="110" height="18" rx="9" fill="#b9b9b9"/><circle cx="${x + w - 70}" cy="${Y(1000)}" r="26" fill="#cfcfcf"/>
      </g>`;
    }
    if (it.type === 'window') {
      const f = 60;
      return `<g data-part="${part}">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#mw-sky)"/>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#f5f3ef" stroke-width="${f * 2}"/>
        <rect x="${x + w / 2 - 20}" y="${y}" width="40" height="${h}" fill="#f5f3ef"/>
        <rect x="${x - 50}" y="${y + h}" width="${w + 100}" height="32" fill="#f5f3ef" filter="url(#mw-shadow-sm)"/>
      </g>`;
    }
    if (it.type === 'radiator') {
      const n = Math.max(4, Math.floor(w / 50));
      let cols = '';
      for (let i = 0; i < n; i++) cols += `<rect x="${r1(x + 8 + (i * (w - 16)) / n)}" y="${y + 10}" width="${r1((w - 16) / n - 8)}" height="${h - 20}" rx="6" fill="#ffffff" opacity="0.55"/>`;
      return `<g data-part="${part}" filter="url(#mw-shadow-sm)"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#eeece8"/>${cols}
        <rect x="${x - 40}" y="${y + h - 4}" width="26" height="70" rx="6" fill="#c9c9c9"/><rect x="${x + w + 14}" y="${y + h - 4}" width="26" height="70" rx="6" fill="#c9c9c9"/></g>`;
    }
    if (it.type === 'socket') {
      return `<g data-part="${part}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#f7f6f3" stroke="#000" stroke-opacity="0.08" stroke-width="2"/>
        <rect x="${x + w * 0.18}" y="${y + h * 0.22}" width="${w * 0.16}" height="${h * 0.16}" rx="2" fill="#9a9a9a"/><rect x="${x + w * 0.66}" y="${y + h * 0.22}" width="${w * 0.16}" height="${h * 0.16}" rx="2" fill="#9a9a9a"/></g>`;
    }
    return '';
  }

  fireplace(d, p, Y, q, extra) {
    const F = d.fireplace;
    const r = p.fireplace;
    const top = Y(r.y + r.h);
    const recessed = F.type !== 'linear';
    const trim = F.surround === 'none' ? 8 : 30;
    let face = '<g data-part="fireplace">';
    if (p.hearth) {
      const h = p.hearth;
      extra.push(this.texPattern('tx-hearth', 'textured-stone', null, h.x, Y(h.y + h.h), q));
      face += `<g filter="url(#mw-shadow-sm)"><rect x="${r1(h.x)}" y="${r1(Y(h.y + h.h))}" width="${r1(h.w)}" height="${r1(h.h)}" fill="url(#tx-hearth)"/></g><rect x="${r1(h.x)}" y="${r1(Y(h.y + h.h))}" width="${r1(h.w)}" height="4" fill="#fff" opacity="0.35"/>`;
    }
    if (recessed) face += `<rect x="${r1(r.x - 12)}" y="${r1(top - 12)}" width="${r1(r.w + 24)}" height="${r1(r.h + 24)}" fill="#0b0908"/>`;
    face += `<g${recessed ? '' : ' filter="url(#mw-shadow)"'}><rect x="${r1(r.x)}" y="${r1(top)}" width="${r1(r.w)}" height="${r1(r.h)}" rx="3" fill="#151312"/></g>`;
    const gx = r.x + trim, gy = top + trim, gw = r.w - 2 * trim, gh = r.h - 2 * trim;
    face += `<rect x="${r1(gx)}" y="${r1(gy)}" width="${r1(gw)}" height="${r1(gh)}" fill="url(#g-firebox)"/>`;
    // ember bed and flames
    const bed = gh * 0.2;
    face += `<rect x="${r1(gx)}" y="${r1(gy + gh - bed)}" width="${r1(gw)}" height="${r1(bed)}" fill="url(#g-embers)"/>`;
    const n = Math.max(4, Math.round(gw / 150));
    let flames = '';
    for (let i = 0; i < n; i++) {
      const fx = gx + (gw * (i + 0.5)) / n;
      const fh = gh * (0.38 + ((i * 37) % 23) / 70);
      const fw = (gw / n) * 1.5;
      const base = gy + gh - bed * 0.6;
      flames += `<path d="M${r1(fx - fw / 2)} ${r1(base)}C${r1(fx - fw / 2)} ${r1(base - fh * 0.5)} ${r1(fx - fw * 0.1)} ${r1(base - fh * 0.6)} ${r1(fx + ((i % 3) - 1) * fw * 0.15)} ${r1(base - fh)}C${r1(fx + fw * 0.1)} ${r1(base - fh * 0.6)} ${r1(fx + fw / 2)} ${r1(base - fh * 0.5)} ${r1(fx + fw / 2)} ${r1(base)}Z" fill="url(#g-flame)"/>`;
    }
    const flameLayer = `<g clip-path="url(#mw-fireclip)"><rect x="${r1(gx)}" y="${r1(gy + gh - bed)}" width="${r1(gw)}" height="${r1(bed)}" fill="url(#g-embers)"/><g class="mw-flames" filter="url(#mw-flameblur)" style="transform-origin:${r1(gx + gw / 2)}px ${r1(gy + gh)}px">${flames}</g></g>`;
    face += flameLayer;
    extra.push(`<clipPath id="mw-fireclip"><rect x="${r1(gx)}" y="${r1(gy)}" width="${r1(gw)}" height="${r1(gh)}"/></clipPath><filter id="mw-flameblur" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>`);
    face += `<rect x="${r1(gx)}" y="${r1(gy)}" width="${r1(gw)}" height="${r1(gh)}" fill="url(#mw-gloss)"/>`;
    face += '</g>';
    const night = `<ellipse cx="${r1(r.x + r.w / 2)}" cy="${r1(top + r.h * 0.7)}" rx="${r1(r.w * 0.75)}" ry="${r1(r.h * 1.1)}" fill="#ff9a45" opacity="0.16" filter="url(#mw-glow)"/>${flameLayer}`;
    return { face, night };
  }

  screen(r, Y, opacity = 1) {
    const b = Math.max(6, Math.min(10, r.w * 0.005));
    const x = r.x + b, y = Y(r.y + r.h) + b, w = r.w - 2 * b, h = r.h - 2 * b;
    return `<g pointer-events="none" opacity="${opacity}"><svg x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" viewBox="0 0 768 432" preserveAspectRatio="xMidYMid slice"><image href="${TV_PICTURE.url}" width="768" height="432"/></svg>
      <rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="url(#mw-gloss)"/></g>`;
  }

  tv(d, r, Y, evening) {
    const recessed = d.tv.mount === 'recessed';
    const y = Y(r.y + r.h);
    let out = `<g data-part="tv"${recessed ? '' : ' filter="url(#mw-shadow)"'}>`;
    if (recessed) out += `<rect x="${r1(r.x - 30)}" y="${r1(y - 30)}" width="${r1(r.w + 60)}" height="${r1(r.h + 60)}" rx="4" fill="#141414"/>`;
    out += `<rect x="${r1(r.x)}" y="${r1(y)}" width="${r1(r.w)}" height="${r1(r.h)}" rx="6" fill="#111214"/>`;
    if (d.tv.screen && !evening) out += this.screen(r, Y);
    else if (!d.tv.screen) out += `<rect x="${r1(r.x + 8)}" y="${r1(y + 8)}" width="${r1(r.w - 16)}" height="${r1(r.h - 16)}" fill="#08090a"/><rect x="${r1(r.x + 8)}" y="${r1(y + 8)}" width="${r1(r.w - 16)}" height="${r1(r.h - 16)}" fill="url(#mw-gloss)"/>`;
    out += `<rect x="${r1(r.x + r.w / 2 - 18)}" y="${r1(y + r.h - 5)}" width="36" height="3" rx="1.5" fill="#3a3b3e"/></g>`;
    return out;
  }

  // ------------------------------------------------------------------ view
  resize() {
    const rect = this.host.getBoundingClientRect();
    this.cw = Math.max(1, Math.round(rect.width));
    this.ch = Math.max(1, Math.round(rect.height));
    this.requestRender();
  }

  setZoom(z, anchor) {
    const old = this.zoom.z;
    const nz = Math.min(4, Math.max(1, z));
    if (anchor) {
      const ax = anchor.x / this.cw, ay = anchor.y / this.ch;
      const px = this.zoom.cx + (ax - 0.5) / old;
      const py = this.zoom.cy + (ay - 0.5) / old;
      this.zoom.cx = px - (ax - 0.5) / nz;
      this.zoom.cy = py - (ay - 0.5) / nz;
    }
    this.zoom.z = nz;
    this.clampZoom();
    this.requestRender();
  }

  clampZoom() {
    const z = this.zoom.z;
    if (z <= 1.001) { this.zoom = { z: 1, cx: 0.5, cy: 0.5 }; return; }
    this.zoom.cx = Math.min(1 - 0.5 / z, Math.max(0.5 / z, this.zoom.cx));
    this.zoom.cy = Math.min(1 - 0.5 / z, Math.max(0.5 / z, this.zoom.cy));
  }

  panBy(dx, dy) {
    if (this.zoom.z <= 1) return;
    this.zoom.cx -= dx / this.cw / this.zoom.z;
    this.zoom.cy -= dy / this.ch / this.zoom.z;
    this.clampZoom();
    this.requestRender();
  }

  /** Wall point in mm (from the left corner and the floor) to pixels in the preview. */
  project(xmm, ymm) {
    const vb = this.vb || this.viewBox();
    const s = Math.min(this.cw / vb.w, this.ch / vb.h);
    const ox = (this.cw - vb.w * s) / 2, oy = (this.ch - vb.h * s) / 2;
    const H = this.design.room.height;
    return { x: ox + (xmm - vb.x) * s, y: oy + (H - ymm - vb.y) * s };
  }

  pick(px, py) {
    const rect = this.host.getBoundingClientRect();
    const overlay = this.host.querySelector('.mw-overlay');
    if (overlay) overlay.style.display = 'none';
    const el = document.elementFromPoint(rect.left + px, rect.top + py);
    if (overlay) overlay.style.display = '';
    const g = el && el.closest && el.closest('[data-part]');
    return g ? g.getAttribute('data-part') : null;
  }

  /** The current drawing as a standalone SVG string (for the PDF later). */
  snapshot() {
    return new XMLSerializer().serializeToString(this.svg);
  }
}

/** A small picture of a design (JPEG data URL), for template cards and later the PDF. */
export async function renderThumbnail(design, width = 360, height = 225, { scale = 2, quality = 0.82, light = 'day' } = {}) {
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:${height}px;`;
  document.body.appendChild(host);
  try {
    const v = new WallView(host);
    v.cw = width; v.ch = height;
    v.design = design;
    if (light !== 'day' && v.setLight) v.light = light;
    v.draw();
    v.ro.disconnect();
    const svg = v.svg.cloneNode(true);
    svg.setAttribute('xmlns', NS);
    svg.setAttribute('width', width * scale);
    svg.setAttribute('height', height * scale);
    const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
    const c = document.createElement('canvas');
    c.width = width * scale; c.height = height * scale;
    const g = c.getContext('2d');
    g.fillStyle = '#f7f6f3';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0);
    return c.toDataURL('image/jpeg', quality);
  } finally {
    host.remove();
  }
}
