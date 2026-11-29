// Media Wall Studio: the live front view.
// The wall is built as real 3D objects and seen through a fixed camera facing it,
// so parts cast shadows and show their depth. Drawn only when something changes.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';
import { layout } from './model.js';
import { oakFloor, paintBump, tvPicture, windowView } from './textures.js';

const MM = 0.001;
const FOV = 34;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch {
    return false;
  }
}

export class WallView {
  constructor(host, { onRender } = {}) {
    this.host = host;
    this.onRender = onRender || (() => {});
    this.quality = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760 ? 1 : 2;
    this.light = 'day';
    this.zoom = { z: 1, cx: 0.5, cy: 0.5 };
    this.pending = false;

    const r = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality > 1 ? 2 : 1.75));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.className = 'wall-view__canvas';
    r.domElement.setAttribute('aria-hidden', 'true');
    host.prepend(r.domElement);
    this.renderer = r;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0e110f');
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);

    this.tex = {
      floor: oakFloor(this.quality),
      paint: paintBump(),
      picture: tvPicture(),
      window: windowView(),
    };
    this.mat = this.makeMaterials();

    // Lights
    this.hemi = new THREE.HemisphereLight('#fff6ea', '#8a7460', 1);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff3e3', 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.quality > 1 ? 2048 : 1024, this.quality > 1 ? 2048 : 1024);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.015;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.PointLight('#ffd9b0', 0, 0, 2);
    this.scene.add(this.fill);
    this.spots = [];

    this.room = new THREE.Group();
    this.parts = new THREE.Group();
    this.scene.add(this.room, this.parts);

    this.raycaster = new THREE.Raycaster();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }

  makeMaterials() {
    const { floor, paint } = this.tex;
    return {
      wall: new THREE.MeshStandardMaterial({ color: '#d2cabf', roughness: 0.94, bumpMap: paint, bumpScale: 0.6, envMapIntensity: 0.35 }),
      ceiling: new THREE.MeshStandardMaterial({ color: '#efece7', roughness: 0.96, envMapIntensity: 0.3 }),
      floor: new THREE.MeshStandardMaterial({ map: floor.map, bumpMap: floor.bump, bumpScale: 1.2, roughness: 0.62, envMapIntensity: 0.45 }),
      skirting: new THREE.MeshStandardMaterial({ color: '#f1eee8', roughness: 0.5, envMapIntensity: 0.4 }),
      tvBody: new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.35, metalness: 0.4 }),
      screen: new THREE.MeshPhysicalMaterial({ color: '#040506', roughness: 0.14, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, emissive: '#ffffff', emissiveMap: this.tex.picture, emissiveIntensity: 0.9 }),
      soundbar: new THREE.MeshStandardMaterial({ color: '#26272a', roughness: 0.86 }),
      recess: new THREE.MeshStandardMaterial({ color: '#0d0e0f', roughness: 0.9 }),
      white: new THREE.MeshStandardMaterial({ color: '#f2f0eb', roughness: 0.45, envMapIntensity: 0.5 }),
      doorLeaf: new THREE.MeshStandardMaterial({ color: '#eeebe5', roughness: 0.55, envMapIntensity: 0.4 }),
      chrome: new THREE.MeshStandardMaterial({ color: '#d8d8d8', roughness: 0.18, metalness: 1 }),
      glass: new THREE.MeshBasicMaterial({ map: this.tex.window, toneMapped: false }),
      dark: new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.6 }),
      downlight: new THREE.MeshBasicMaterial({ color: '#f4f1ea' }),
    };
  }

  // ------------------------------------------------------------------ build
  setDesign(d) {
    this.design = d;
    this.clear(this.room);
    this.clear(this.parts);
    this.buildRoom(d);
    this.buildParts(d);
    this.frame();
    this.applyLight();
    this.requestRender();
  }

  clear(group) {
    group.traverse((o) => { if (o.geometry && !o.userData.sharedGeo) o.geometry.dispose(); });
    group.clear();
  }

  add(group, geo, mat, x, y, z, { part = null, cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    if (part) m.userData.part = part;
    group.add(m);
    return m;
  }

  buildRoom(d) {
    const W = d.room.width * MM;
    const H = d.room.height * MM;
    this.W = W;
    this.H = H;
    const { mat } = this;
    // camera distance needed to see the whole wall (worked out again in frame())
    const D = Math.max(d.room.depth * MM, 8);
    this.depth = D;

    this.add(this.room, new THREE.PlaneGeometry(W, H), mat.wall, 0, H / 2, 0, { cast: false });
    const floorGeo = new THREE.PlaneGeometry(W, D);
    const f = this.add(this.room, floorGeo, mat.floor, 0, 0, D / 2, { cast: false });
    f.rotation.x = -Math.PI / 2;
    mat.floor.map.repeat.set(W / this.tex.floor.metresAlong, D / this.tex.floor.metresAcross);
    mat.floor.bumpMap.repeat.copy(mat.floor.map.repeat);
    const c = this.add(this.room, new THREE.PlaneGeometry(W, D), mat.ceiling, 0, H, D / 2, { cast: false });
    c.rotation.x = Math.PI / 2;
    const l = this.add(this.room, new THREE.PlaneGeometry(D, H), mat.wall, -W / 2, H / 2, D / 2, { cast: false });
    l.rotation.y = Math.PI / 2;
    const r = this.add(this.room, new THREE.PlaneGeometry(D, H), mat.wall, W / 2, H / 2, D / 2, { cast: false });
    r.rotation.y = -Math.PI / 2;
    mat.wall.bumpMap.repeat.set(4, 4);

    // skirting (skips doors)
    const sk = { h: 0.12, t: 0.018 };
    const doors = d.room.items.filter((it) => it.type === 'door').map((it) => [it.x * MM - W / 2 - 0.07, (it.x + it.w) * MM - W / 2 + 0.07]).sort((a, b) => a[0] - b[0]);
    let x0 = -W / 2;
    for (const [a, b] of [...doors, [W / 2, W / 2]]) {
      if (a - x0 > 0.01) this.add(this.room, new THREE.BoxGeometry(a - x0, sk.h, sk.t), mat.skirting, (x0 + a) / 2, sk.h / 2, sk.t / 2, { cast: false });
      x0 = Math.max(x0, b);
    }
    for (const sx of [-1, 1]) {
      const s = this.add(this.room, new THREE.BoxGeometry(sk.t, sk.h, D), mat.skirting, sx * (W / 2 - sk.t / 2), sk.h / 2, D / 2, { cast: false });
      s.userData.side = true;
    }

    // ceiling downlights (wall washers), lit in the evening
    this.spots.forEach((s) => { this.scene.remove(s, s.target); s.dispose?.(); });
    this.spots = [];
    const n = Math.max(2, Math.min(5, Math.round(W / 1.2)));
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + (W * (i + 0.5)) / n;
      const disc = this.add(this.room, new THREE.CylinderGeometry(0.045, 0.045, 0.006, 24), mat.downlight, x, H - 0.003, 0.55, { cast: false, receive: false });
      disc.userData.downlight = true;
      const s = new THREE.SpotLight('#ffcf9a', 0, 0, 0.62, 0.95, 2);
      s.position.set(x, H - 0.02, 0.55);
      s.target.position.set(x, H * 0.3, 0);
      s.castShadow = this.quality > 1 && i % 2 === 0;
      s.shadow.mapSize.set(512, 512);
      s.shadow.bias = -0.0006;
      this.scene.add(s, s.target);
      this.spots.push(s);
    }

    for (const it of d.room.items) this.buildItem(it, W);
  }

  buildItem(it, W) {
    const { mat } = this;
    const g = this.room;
    const x = it.x * MM - W / 2;
    const y = it.y * MM;
    const w = it.w * MM;
    const h = it.h * MM;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const part = `item:${it.id}`;
    if (it.type === 'door') {
      const a = 0.07, t = 0.02;
      this.add(g, new THREE.BoxGeometry(a, h + a, t), mat.skirting, x - a / 2, (h + a) / 2, t / 2, { part });
      this.add(g, new THREE.BoxGeometry(a, h + a, t), mat.skirting, x + w + a / 2, (h + a) / 2, t / 2, { part });
      this.add(g, new THREE.BoxGeometry(w + 2 * a, a, t), mat.skirting, cx, h + a / 2, t / 2, { part });
      this.add(g, new THREE.BoxGeometry(w - 0.006, h - 0.004, 0.04), mat.doorLeaf, cx, h / 2, -0.012, { part });
      // panel grooves
      for (const py of [h * 0.3, h * 0.72]) this.add(g, new THREE.BoxGeometry(w * 0.7, 0.004, 0.002), mat.dark, cx, py, 0.009, { part, cast: false });
      const hx = x + w - 0.08;
      this.add(g, new THREE.BoxGeometry(0.13, 0.016, 0.016), mat.chrome, hx - 0.04, 1.0, 0.04, { part });
      this.add(g, new THREE.CylinderGeometry(0.025, 0.025, 0.01, 20).rotateX(Math.PI / 2), mat.chrome, hx, 1.0, 0.012, { part });
    } else if (it.type === 'window') {
      const a = 0.06, t = 0.06;
      this.add(g, new THREE.PlaneGeometry(w, h), mat.glass, cx, cy, -0.03, { part, cast: false, receive: false });
      this.add(g, new THREE.BoxGeometry(a, h, t), mat.white, x + a / 2, cy, 0, { part });
      this.add(g, new THREE.BoxGeometry(a, h, t), mat.white, x + w - a / 2, cy, 0, { part });
      this.add(g, new THREE.BoxGeometry(w, a, t), mat.white, cx, y + h - a / 2, 0, { part });
      this.add(g, new THREE.BoxGeometry(w, a, t), mat.white, cx, y + a / 2, 0, { part });
      this.add(g, new THREE.BoxGeometry(0.04, h - 2 * a, 0.04), mat.white, cx, cy, -0.005, { part });
      this.add(g, new THREE.BoxGeometry(w + 0.1, 0.03, 0.12), mat.white, cx, y - 0.015, 0.06, { part });
    } else if (it.type === 'radiator') {
      const depth = 0.07;
      this.add(g, new THREE.BoxGeometry(w, h, depth - 0.01), mat.white, cx, cy, 0.045, { part });
      const n = Math.floor(w / 0.05);
      const geo = new THREE.BoxGeometry(0.02, h - 0.03, 0.006);
      geo.userData = {};
      for (let i = 0; i < n; i++) {
        const m = this.add(g, geo, mat.white, x + 0.025 + i * (w - 0.05) / Math.max(1, n - 1), cy, 0.045 + depth / 2 - 0.005 + 0.003, { part, cast: false });
        if (i) m.userData.sharedGeo = true;
      }
      this.add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.09, 16), mat.chrome, x - 0.03, y - 0.02, 0.05, { part });
      this.add(g, new THREE.CylinderGeometry(0.015, 0.015, 0.06, 16), mat.chrome, x + w + 0.03, y - 0.02, 0.05, { part });
    } else if (it.type === 'socket') {
      this.add(g, new RoundedBoxGeometry(w, h, 0.01, 2, 0.004), mat.white, cx, cy, 0.005, { part });
      for (const sx of [-1, 1]) this.add(g, new THREE.BoxGeometry(w * 0.16, h * 0.12, 0.004), mat.dark, cx + sx * w * 0.26, cy + h * 0.25, 0.011, { part, cast: false });
    }
  }

  buildParts(d) {
    const W = d.room.width * MM;
    const p = layout(d);
    const { mat } = this;
    const g = this.parts;
    if (p.tv) {
      const r = p.tv;
      const w = r.w * MM, h = r.h * MM;
      const cx = r.x * MM - W / 2 + w / 2;
      const cy = r.y * MM + h / 2;
      const depth = 0.028;
      const recessed = d.tv.mount === 'recessed';
      const zBack = recessed ? -0.022 : 0.045;
      if (recessed) {
        const m = 0.03;
        this.add(g, new THREE.PlaneGeometry(w + 2 * m, h + 2 * m), mat.recess, cx, cy, 0.0015, { part: 'tv', cast: false });
      } else {
        // wall bracket, mostly hidden
        this.add(g, new THREE.BoxGeometry(w * 0.4, h * 0.35, zBack), mat.dark, cx, cy, zBack / 2, { part: 'tv' });
      }
      this.add(g, new RoundedBoxGeometry(w, h, depth, 2, 0.004), mat.tvBody, cx, cy, zBack + depth / 2, { part: 'tv' });
      const bezel = Math.min(0.008, w * 0.006);
      const scr = this.add(g, new THREE.PlaneGeometry(w - 2 * bezel, h - 2 * bezel), mat.screen, cx, cy, zBack + depth + 0.0006, { part: 'tv', cast: false });
      scr.userData.screen = true;
      mat.screen.emissiveIntensity = d.tv.screen ? (this.light === 'evening' ? 1.1 : 1.6) : 0;
    }
    if (p.soundbar) {
      const r = p.soundbar;
      const w = r.w * MM, h = r.h * MM;
      const cx = r.x * MM - W / 2 + w / 2;
      const cy = r.y * MM + h / 2;
      this.add(g, new RoundedBoxGeometry(w, h, 0.095, 3, 0.022), mat.soundbar, cx, cy, 0.03 + 0.0475, { part: 'soundbar' });
    }
  }

  // ------------------------------------------------------------------ camera
  frame() {
    if (!this.design) return;
    const W = this.W, H = this.H;
    const aspect = this.cw / this.ch || 1.6;
    const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const viewH = H * 1.2;
    const viewW = W * 1.12;
    const dist = Math.max(viewH / 2 / t, viewW / 2 / (t * aspect));
    const ty = Math.min(H * 0.46, 1.15);
    this.dist = dist;
    this.camera.aspect = aspect;
    this.camera.position.set(0, ty, dist);
    this.camera.lookAt(0, ty - 0.04 * H, 0);
    this.camera.near = 0.05;
    this.camera.far = dist + this.depth + 5;
    this.applyZoom();
    // sun: a soft window light from the front left
    this.sun.position.set(-W * 0.45 - 1.2, H * 1.7, 3.2);
    this.sun.target.position.set(0, H * 0.4, 0);
    const sc = this.sun.shadow.camera;
    const ext = Math.max(W, H) * 0.75 + 1;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext;
    sc.near = 0.1; sc.far = 20;
    sc.updateProjectionMatrix();
    this.fill.position.set(0, H * 0.45, Math.min(dist, 3));
  }

  applyZoom() {
    const { z } = this.zoom;
    const fw = this.cw, fh = this.ch;
    if (!fw || !fh) return;
    if (z <= 1.001) {
      this.zoom = { z: 1, cx: 0.5, cy: 0.5 };
      this.camera.clearViewOffset();
    } else {
      const vw = fw / z, vh = fh / z;
      const cx = Math.min(1 - 0.5 / z, Math.max(0.5 / z, this.zoom.cx));
      const cy = Math.min(1 - 0.5 / z, Math.max(0.5 / z, this.zoom.cy));
      this.zoom.cx = cx;
      this.zoom.cy = cy;
      this.camera.setViewOffset(fw, fh, cx * fw - vw / 2, cy * fh - vh / 2, vw, vh);
    }
    this.camera.updateProjectionMatrix();
  }

  setZoom(z, anchor) {
    const old = this.zoom.z;
    const nz = Math.min(4, Math.max(1, z));
    if (anchor) {
      // keep the point under the finger/cursor still
      const ax = anchor.x / this.cw, ay = anchor.y / this.ch;
      const px = this.zoom.cx + (ax - 0.5) / old;
      const py = this.zoom.cy + (ay - 0.5) / old;
      this.zoom.cx = px - (ax - 0.5) / nz;
      this.zoom.cy = py - (ay - 0.5) / nz;
    }
    this.zoom.z = nz;
    this.applyZoom();
    this.requestRender();
  }

  panBy(dx, dy) {
    if (this.zoom.z <= 1) return;
    this.zoom.cx -= dx / this.cw / this.zoom.z;
    this.zoom.cy -= dy / this.ch / this.zoom.z;
    this.applyZoom();
    this.requestRender();
  }

  // ------------------------------------------------------------------ light
  setLight(mode) {
    this.light = mode === 'evening' ? 'evening' : 'day';
    this.applyLight();
    this.requestRender();
  }

  applyLight() {
    const evening = this.light === 'evening';
    this.hemi.intensity = evening ? 0.14 : 0.75;
    this.sun.intensity = evening ? 0 : 2.1;
    this.sun.castShadow = !evening;
    this.scene.environmentIntensity = evening ? 0.06 : 0.45;
    this.fill.intensity = 0;
    for (const s of this.spots) s.intensity = evening ? 9 : 0;
    this.mat.downlight.color.set(evening ? '#fff4e2' : '#f1eee8');
    this.mat.glass.color.set(evening ? '#2a3550' : '#ffffff');
    this.renderer.toneMappingExposure = evening ? 1.15 : 0.95;
    if (this.design) this.mat.screen.emissiveIntensity = this.design.tv.screen ? (evening ? 1.1 : 1.6) : 0;
  }

  // ------------------------------------------------------------------ draw
  resize() {
    const rect = this.host.getBoundingClientRect();
    this.cw = Math.max(1, Math.round(rect.width));
    this.ch = Math.max(1, Math.round(rect.height));
    this.renderer.setSize(this.cw, this.ch, false);
    this.frame();
    this.requestRender();
  }

  requestRender() {
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.renderNow();
    });
  }

  renderNow() {
    if (!this.design) return;
    this.renderer.render(this.scene, this.camera);
    this.onRender(this);
  }

  /** Wall point in mm (from the left corner and the floor, z out from the wall) to pixels in the preview. */
  project(xmm, ymm, zmm = 0) {
    const v = new THREE.Vector3(xmm * MM - this.W / 2, ymm * MM, zmm * MM).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.cw, y: ((1 - v.y) / 2) * this.ch };
  }

  pick(px, py) {
    const ndc = new THREE.Vector2((px / this.cw) * 2 - 1, -(py / this.ch) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects([...this.parts.children, ...this.room.children], false);
    const hit = hits.find((h) => h.object.userData.part);
    return hit ? hit.object.userData.part : null;
  }

  snapshot(type = 'image/jpeg', q = 0.9) {
    this.renderNow();
    return this.renderer.domElement.toDataURL(type, q);
  }
}
