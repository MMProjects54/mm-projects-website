// Media Wall Studio: the live front elevation.
// A flat, straight-on, to-scale drawing of the wall (SVG, in millimetres).
// Redrawn instantly on every change; crisp at any size and easy to export later.
import { layout } from './model.js';
import { oakFloor, plaster } from './textures.js';
import { textureFor, profileById, paintById } from './materials.js';

const NS = 'http://www.w3.org/2000/svg';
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

    const wood = oakFloor(window.innerWidth > 760 ? 2 : 1);
    const pl = plaster();
    this.urls = { wood: wood.map.toDataURL('image/jpeg', 0.85), plaster: pl.map.toDataURL('image/jpeg', 0.85) };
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
    let out = `<defs>
  <pattern id="mw-plaster" patternUnits="userSpaceOnUse" width="700" height="700"><image href="${this.urls.plaster}" width="700" height="700" preserveAspectRatio="none"/></pattern>
  <pattern id="mw-wood" patternUnits="userSpaceOnUse" width="2400" height="300" y="${H}"><image href="${this.urls.wood}" width="2400" height="300" preserveAspectRatio="none"/></pattern>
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
  <filter id="mw-edge" x="-10%" y="-5%" width="120%" height="110%"><feDropShadow dx="6" dy="4" stdDeviation="7" flood-color="#21180f" flood-opacity="0.3"/></filter>
  <filter id="mw-glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="70"/></filter>
  <filter id="mw-glow-tight" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16"/></filter>
  __EXTRA__
</defs>
<rect x="${big.x}" y="${-H * 3 - 5000}" width="${big.w}" height="${H * 6 + 10000}" fill="url(#mw-bg)"/>
<g class="mw-wall">
  <rect x="0" y="0" width="${W}" height="${H}" fill="#f7f6f3"/>
  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#mw-plaster)" style="mix-blend-mode:multiply" opacity="0.35"/>
  <rect x="0" y="0" width="${W}" height="${H}" fill="url(#mw-wallshade)"/>
  <rect x="0" y="0" width="${Math.min(260, W * 0.08)}" height="${H}" fill="url(#mw-corner-l)"/>
  <rect x="${W - Math.min(260, W * 0.08)}" y="0" width="${Math.min(260, W * 0.08)}" height="${H}" fill="url(#mw-corner-r)"/>
</g>
<g class="mw-floor">
  <rect x="${big.x}" y="${H}" width="${big.w}" height="${floorH}" fill="#cdb497"/>
  <rect x="${big.x}" y="${H}" width="${big.w}" height="${floorH}" fill="url(#mw-wood)" style="mix-blend-mode:multiply" opacity="0.6"/>
  <rect x="${big.x}" y="${H}" width="${big.w}" height="${Math.max(180, H * 0.1)}" fill="url(#mw-floorshade)"/>
</g>
${this.skirting(d, Y)}
${panels}
${items}
${board ? board.face : ''}`;
    // parts in front of the wall
    if (p.soundbar) {
      const r = p.soundbar;
      out += `<g data-part="soundbar" filter="url(#mw-shadow-sm)"><rect x="${r1(r.x)}" y="${r1(Y(r.y + r.h))}" width="${r1(r.w)}" height="${r1(r.h)}" rx="${r1(Math.min(22, r.h / 2))}" fill="#26272a"/>
        <rect x="${r1(r.x + 14)}" y="${r1(Y(r.y + r.h) + 8)}" width="${r1(r.w - 28)}" height="${r1(r.h - 22)}" rx="10" fill="#2f3033"/>
        <rect x="${r1(r.x + r.w / 2 - 30)}" y="${r1(Y(r.y) - 8)}" width="60" height="3" rx="1.5" fill="#55575b"/></g>`;
    }
    if (p.tv) out += this.tv(d, p.tv, Y, evening);
    if (evening) {
      out += `<rect class="mw-night" x="${big.x}" y="${-H * 3 - 5000}" width="${big.w}" height="${H * 6 + 10000}" fill="#0d0907" opacity="0.66" pointer-events="none"/>`;
      const n = Math.max(2, Math.min(5, Math.round(W / 1200)));
      out += '<g clip-path="url(#mw-wallclip)" pointer-events="none">';
      for (let i = 0; i < n; i++) {
        const x = (W * (i + 0.5)) / n;
        out += `<ellipse cx="${r1(x)}" cy="${r1(-H * 0.05)}" rx="${r1(Math.min(W / n, 1500) * 0.62)}" ry="${r1(H * 0.85)}" fill="url(#mw-wash)"/>`;
      }
      out += '</g>';
        if (board) out += board.night;
      if (p.tv && d.tv.screen) out += this.screen(p.tv, Y, 0.9);
    }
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

  skirting(d, Y) {
    const W = d.room.width;
    const h = 120;
    const doors = d.room.items.filter((it) => it.type === 'door').map((it) => [it.x - 70, it.x + it.w + 70]).sort((a, b) => a[0] - b[0]);
    let x0 = 0, out = '';
    for (const [a, b] of [...doors, [W, W]]) {
      if (a - x0 > 5) out += `<rect x="${r1(x0)}" y="${Y(h)}" width="${r1(a - x0)}" height="${h}" fill="#f2eee8"/><rect x="${r1(x0)}" y="${Y(h)}" width="${r1(a - x0)}" height="6" fill="#fff" opacity="0.7"/><rect x="${r1(x0)}" y="${Y(h) + 6}" width="${r1(a - x0)}" height="3" fill="#000" opacity="0.06"/>`;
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

  screen(r, Y, opacity = 1) {
    const b = Math.max(6, Math.min(10, r.w * 0.005));
    const x = r.x + b, y = Y(r.y + r.h) + b, w = r.w - 2 * b, h = r.h - 2 * b;
    return `<g pointer-events="none" opacity="${opacity}"><svg x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" viewBox="0 0 768 432" preserveAspectRatio="xMidYMid slice"><image href="images/studio/tv-screen.jpg" width="768" height="432"/></svg>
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
