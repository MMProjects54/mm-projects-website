// Media Wall Studio: the live front view.
// The wall is built as real 3D objects and seen through a fixed camera facing it.
// Every change draws straight away; once the customer pauses, a "refine" pass
// blends several frames with soft shadows and ambient occlusion for a photo-like finish.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { layout } from './model.js';
import { oakFloor, plaster, rug, tvPicture, windowView } from './textures.js';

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

/** Blends each new frame into a running average (soft shadows, smooth AO). */
class AccumulatePass extends Pass {
  constructor() {
    super();
    this.weight = 1;
    const opts = { type: THREE.HalfFloatType };
    this.acc = new THREE.WebGLRenderTarget(1, 1, opts);
    this.tmp = new THREE.WebGLRenderTarget(1, 1, opts);
    const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
    this.mix = new THREE.ShaderMaterial({
      uniforms: { tNew: { value: null }, tAcc: { value: null }, w: { value: 1 } },
      vertexShader,
      fragmentShader: 'uniform sampler2D tNew; uniform sampler2D tAcc; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = mix(texture2D(tAcc, vUv), texture2D(tNew, vUv), w); }',
      depthTest: false, depthWrite: false,
    });
    this.copy = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } },
      vertexShader,
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }',
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mix);
  }
  setSize(w, h) { this.acc.setSize(w, h); this.tmp.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    this.mix.uniforms.tNew.value = readBuffer.texture;
    this.mix.uniforms.tAcc.value = this.acc.texture;
    this.mix.uniforms.w.value = this.weight;
    this.quad.material = this.mix;
    renderer.setRenderTarget(this.tmp);
    this.quad.render(renderer);
    [this.acc, this.tmp] = [this.tmp, this.acc];
    this.copy.uniforms.tDiffuse.value = this.acc.texture;
    this.quad.material = this.copy;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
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
    this.refined = false;
    this.refineFrames = this.quality > 1 ? 14 : 8;

    const r = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality > 1 ? 2 : 1.75));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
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

    // post-processing: scene -> ambient occlusion -> frame blending -> colour output
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ao = new GTAOPass(this.scene, this.camera, 1, 1);
    this.ao.blendIntensity = 1;
    this.ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1, thickness: 2, scale: 2.2, samples: this.quality > 1 ? 16 : 12 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    this.composer.addPass(this.ao);
    this.accum = new AccumulatePass();
    this.composer.addPass(this.accum);
    this.composer.addPass(new OutputPass());

    this.tex = { floor: oakFloor(this.quality), plaster: plaster(), rug: rug(), picture: tvPicture(), window: windowView() };
    this.mat = this.makeMaterials();
    new THREE.TextureLoader().load('images/studio/tv-screen.jpg', (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      this.mat.screen.emissiveMap = t;
      this.mat.screen.needsUpdate = true;
      this.requestRender();
    });

    this.hemi = new THREE.HemisphereLight('#fff7ee', '#8c7864', 1);
    // daylight: a broad, soft light from a window front-left, falling off across the room
    this.sun = new THREE.SpotLight('#ffeedd', 60, 0, 0.95, 1, 1.6);
    this.sun.castShadow = true;
    const sm = this.quality > 1 ? 2048 : 1024;
    this.sun.shadow.mapSize.set(sm, sm);
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.radius = 4;
    this.bounce = new THREE.DirectionalLight('#ffe9d6', 0.3);
    this.scene.add(this.hemi, this.sun, this.sun.target, this.bounce, this.bounce.target);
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
    const { floor, plaster: pl, rug: rg } = this.tex;
    return {
      wall: new THREE.MeshStandardMaterial({ color: '#b3a696', map: pl.map, bumpMap: pl.bump, bumpScale: 0.35, roughness: 0.95, envMapIntensity: 0.3 }),
      ceiling: new THREE.MeshStandardMaterial({ color: '#d9d3cb', roughness: 0.97, envMapIntensity: 0.25 }),
      floor: new THREE.MeshStandardMaterial({ color: '#e4d0b8', map: floor.map, bumpMap: floor.bump, bumpScale: 0.6, roughnessMap: floor.rough, roughness: 0.9, envMapIntensity: 0.8 }),
      rug: new THREE.MeshStandardMaterial({ color: '#9c948a', map: rg, bumpMap: rg, bumpScale: 2, roughness: 1, envMapIntensity: 0.2 }),
      skirting: new THREE.MeshStandardMaterial({ color: '#f0ece5', roughness: 0.42, envMapIntensity: 0.5 }),
      tvBody: new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.45, metalness: 0.5 }),
      screen: new THREE.MeshPhysicalMaterial({ color: '#030405', roughness: 0.2, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, emissive: '#ffffff', emissiveMap: this.tex.picture, emissiveIntensity: 1 }),
      soundbar: new THREE.MeshStandardMaterial({ color: '#232427', roughness: 0.9 }),
      recess: new THREE.MeshStandardMaterial({ color: '#0b0c0d', roughness: 0.95 }),
      white: new THREE.MeshStandardMaterial({ color: '#f1efea', roughness: 0.4, envMapIntensity: 0.5 }),
      doorLeaf: new THREE.MeshStandardMaterial({ color: '#ece9e2', roughness: 0.5, envMapIntensity: 0.4 }),
      chrome: new THREE.MeshStandardMaterial({ color: '#d8d8d8', roughness: 0.2, metalness: 1 }),
      glass: new THREE.MeshBasicMaterial({ map: this.tex.window, toneMapped: false }),
      dark: new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.6 }),
      downlight: new THREE.MeshStandardMaterial({ color: '#f4f1ea', emissive: '#ffd8a8', emissiveIntensity: 0, roughness: 0.4 }),
      ring: new THREE.MeshStandardMaterial({ color: '#e6e3dd', roughness: 0.3, metalness: 0.2 }),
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
    const D = Math.max(d.room.depth * MM, 9);
    this.depth = D;

    this.add(this.room, new THREE.PlaneGeometry(W, H), mat.wall, 0, H / 2, 0, { cast: false });
    const f = this.add(this.room, new THREE.PlaneGeometry(W, D), mat.floor, 0, 0, D / 2, { cast: false });
    f.rotation.x = -Math.PI / 2;
    const fr = new THREE.Vector2(W / this.tex.floor.metresAlong, D / this.tex.floor.metresAcross);
    for (const t of [mat.floor.map, mat.floor.bumpMap, mat.floor.roughnessMap]) t.repeat.copy(fr);
    const c = this.add(this.room, new THREE.PlaneGeometry(W, D), mat.ceiling, 0, H, D / 2, { cast: false });
    c.rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) {
      const s = this.add(this.room, new THREE.PlaneGeometry(D, H), mat.wall, sx * W / 2, H / 2, D / 2, { cast: false });
      s.rotation.y = -sx * Math.PI / 2;
    }
    mat.wall.map.repeat.set(W / 2.2, H / 2.2);
    mat.wall.bumpMap.repeat.set(W / 0.6, H / 0.6);

    // rug in front of the wall
    const rw = Math.min(2.6, W * 0.7), rd = 1.7;
    this.add(this.room, new THREE.BoxGeometry(rw, 0.012, rd), mat.rug, 0, 0.006, 0.75 + rd / 2, { cast: false });
    mat.rug.map.repeat.set(rw / 0.7, rd / 0.7);

    // skirting with a small rounded top (skips doors)
    const sk = { h: 0.12, t: 0.018 };
    const doors = d.room.items.filter((it) => it.type === 'door').map((it) => [it.x * MM - W / 2 - 0.07, (it.x + it.w) * MM - W / 2 + 0.07]).sort((a, b) => a[0] - b[0]);
    let x0 = -W / 2;
    for (const [a, b] of [...doors, [W / 2, W / 2]]) {
      if (a - x0 > 0.01) {
        this.add(this.room, new THREE.BoxGeometry(a - x0, sk.h - 0.008, sk.t), mat.skirting, (x0 + a) / 2, (sk.h - 0.008) / 2, sk.t / 2, { cast: false });
        this.add(this.room, new RoundedBoxGeometry(a - x0, 0.016, sk.t - 0.004, 2, 0.006), mat.skirting, (x0 + a) / 2, sk.h - 0.008, (sk.t - 0.004) / 2, { cast: false });
      }
      x0 = Math.max(x0, b);
    }
    for (const sx of [-1, 1]) this.add(this.room, new THREE.BoxGeometry(sk.t, sk.h, D), mat.skirting, sx * (W / 2 - sk.t / 2), sk.h / 2, D / 2, { cast: false });

    // ceiling downlights: wall washers, lit in the evening
    this.spots.forEach((s) => this.scene.remove(s, s.target));
    this.spots = [];
    const n = Math.max(2, Math.min(5, Math.round(W / 1.2)));
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + (W * (i + 0.5)) / n;
      this.add(this.room, new THREE.CylinderGeometry(0.048, 0.048, 0.004, 32), mat.ring, x, H - 0.002, 0.5, { cast: false, receive: false });
      this.add(this.room, new THREE.CylinderGeometry(0.036, 0.036, 0.006, 32), mat.downlight, x, H - 0.003, 0.5, { cast: false, receive: false });
      const s = new THREE.SpotLight('#ffc58c', 0, 0, 0.7, 1, 2);
      s.position.set(x, H - 0.03, 0.5);
      s.target.position.set(x, H * 0.25, 0);
      s.castShadow = true;
      const ss = this.quality > 1 ? 1024 : 512;
      s.shadow.mapSize.set(ss, ss);
      s.shadow.bias = -0.0005;
      s.shadow.normalBias = 0.02;
      s.userData.base = s.position.clone();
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
      for (let i = 0; i < n; i++) {
        const m = this.add(g, geo, mat.white, x + 0.025 + (i * (w - 0.05)) / Math.max(1, n - 1), cy, 0.045 + depth / 2 - 0.002, { part, cast: false });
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
      const depth = 0.026;
      const recessed = d.tv.mount === 'recessed';
      const zBack = recessed ? -0.02 : 0.04;
      if (recessed) {
        const m = 0.025;
        this.add(g, new THREE.PlaneGeometry(w + 2 * m, h + 2 * m), mat.recess, cx, cy, 0.0015, { part: 'tv', cast: false });
      } else {
        this.add(g, new THREE.BoxGeometry(w * 0.4, h * 0.35, zBack), mat.dark, cx, cy, zBack / 2, { part: 'tv' });
      }
      this.add(g, new RoundedBoxGeometry(w, h, depth, 2, 0.003), mat.tvBody, cx, cy, zBack + depth / 2, { part: 'tv' });
      const bezel = Math.min(0.006, w * 0.004);
      this.add(g, new THREE.PlaneGeometry(w - 2 * bezel, h - 2 * bezel), mat.screen, cx, cy, zBack + depth + 0.0006, { part: 'tv', cast: false });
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
    const viewH = H * 1.17;
    const viewW = W * 1.08;
    const dist = Math.max(viewH / 2 / t, viewW / 2 / (t * aspect));
    const ty = Math.min(H * 0.46, 1.15);
    this.dist = dist;
    this.camera.aspect = aspect;
    this.camera.position.set(0, ty, dist);
    this.camera.lookAt(0, ty - 0.035 * H, 0);
    this.camera.far = dist + this.depth + 5;
    this.applyZoom();
    this.sunBase = new THREE.Vector3(-W * 0.5 - 0.9, H * 1.15, 1.7);
    this.sun.position.copy(this.sunBase);
    this.sun.target.position.set(W * 0.08, H * 0.42, 0);
    this.sun.shadow.camera.near = 0.3;
    this.sun.shadow.camera.far = 25;
    this.bounce.position.set(W, H * 0.3, 4);
    this.bounce.target.position.set(0, H * 0.5, 0);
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
      this.zoom.cx = Math.min(1 - 0.5 / z, Math.max(0.5 / z, this.zoom.cx));
      this.zoom.cy = Math.min(1 - 0.5 / z, Math.max(0.5 / z, this.zoom.cy));
      this.camera.setViewOffset(fw, fh, this.zoom.cx * fw - vw / 2, this.zoom.cy * fh - vh / 2, vw, vh);
    }
    this.camera.updateProjectionMatrix();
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
    this.hemi.intensity = evening ? 0.16 : 0.28;
    this.hemi.color.set(evening ? '#ffcf9e' : '#fff7ee');
    this.hemi.groundColor.set(evening ? '#2a1d14' : '#8c7864');
    this.sun.intensity = evening ? 0 : 52;
    this.sun.castShadow = !evening;
    this.bounce.intensity = evening ? 0 : 0.25;
    this.scene.environmentIntensity = evening ? 0.04 : 0.35;
    for (const s of this.spots) { s.intensity = evening ? 8 : 0; s.castShadow = evening; }
    this.mat.downlight.emissiveIntensity = evening ? 3 : 0;
    this.mat.glass.color.set(evening ? '#1c2436' : '#ffffff');
    this.renderer.toneMappingExposure = evening ? 1.2 : 0.9;
    if (this.design) this.mat.screen.emissiveIntensity = this.design.tv.screen ? (evening ? 0.85 : 1.25) : 0;
  }

  // ------------------------------------------------------------------ draw
  resize() {
    const rect = this.host.getBoundingClientRect();
    this.cw = Math.max(1, Math.round(rect.width));
    this.ch = Math.max(1, Math.round(rect.height));
    this.renderer.setSize(this.cw, this.ch, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(this.cw, this.ch);
    this.frame();
    this.requestRender();
  }

  requestRender() {
    this.refined = false;
    clearTimeout(this.refineTimer);
    cancelAnimationFrame(this.refineRaf);
    if (this.pending) return;
    this.pending = true;
    requestAnimationFrame(() => {
      this.pending = false;
      this.renderFast();
      this.refineTimer = setTimeout(() => this.refine(), 260);
    });
  }

  /** Quick draw while things are changing. */
  renderFast() {
    if (!this.design) return;
    this.jitter(0);
    this.ao.enabled = false;
    this.accum.weight = 1;
    this.composer.render();
    this.onRender(this);
  }

  /** Several soft-shadow frames with ambient occlusion, blended together. */
  refine() {
    let k = 0;
    const step = () => {
      this.jitter(k + 1);
      this.ao.enabled = true;
      this.accum.weight = 1 / (k + 1);
      this.composer.render();
      k++;
      if (k < this.refineFrames) this.refineRaf = requestAnimationFrame(step);
      else { this.jitter(0); this.refined = true; this.host.dispatchEvent(new CustomEvent('refined')); }
    };
    this.refineRaf = requestAnimationFrame(step);
  }

  /** Move the lights a little each frame so shadows blend into soft edges. */
  jitter(k) {
    if (!this.sunBase) return;
    const a = k * 2.399963, rr = k ? Math.sqrt(k / this.refineFrames) : 0;
    const ox = Math.cos(a) * rr, oy = Math.sin(a) * rr;
    this.sun.position.set(this.sunBase.x + ox * 0.9, this.sunBase.y + oy * 0.6, this.sunBase.z + oy * 0.5);
    for (const s of this.spots) s.position.set(s.userData.base.x + ox * 0.05, s.userData.base.y, s.userData.base.z + oy * 0.05);
  }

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
    return this.renderer.domElement.toDataURL(type, q);
  }
}
