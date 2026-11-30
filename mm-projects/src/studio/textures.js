// Media Wall Studio: textures painted in code (no image files needed).
// They are drawn once into canvases and used as SVG patterns.
// Later phases add photographed material textures from the admin library.

export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth value noise. `period` makes it repeat seamlessly (for tiling textures).
export function makeNoise(seed = 1) {
  const r = seeded(seed);
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; vals[i] = r(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[256 + i] = perm[i];
  const fade = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, period = 256) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const x0 = ((xi % period) + period) % period, y0 = ((yi % period) + period) % period;
    const x1 = (x0 + 1) % period, y1 = (y0 + 1) % period;
    const h = (a, b) => vals[perm[(perm[a & 255] + b) & 255]];
    const u = fade(xf), v = fade(yf);
    const a = h(x0, y0) + (h(x1, y0) - h(x0, y0)) * u;
    const b = h(x0, y1) + (h(x1, y1) - h(x0, y1)) * u;
    return a + (b - a) * v;
  };
  const fbm = (x, y, oct = 4, period = 256) => {
    let s = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { s += amp * noise(x * f, y * f, period * f); norm += amp; amp *= 0.5; f *= 2; }
    return s / norm;
  };
  return { noise, fbm };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(c) {
  return c;
}

/**
 * Natural oak floorboards (190 mm boards). One texture covers 2.4 m along x 1.14 m across.
 * Returns colour, bump and roughness maps.
 */
export function oakFloor(quality = 1) {
  const W = quality > 1 ? 2048 : 1024;
  const boards = 6;
  const H = Math.round((W * 1.14) / 2.4);
  const bh = H / boards;
  const { noise, fbm } = makeNoise(21);
  const rand = seeded(5);
  const rows = [];
  for (let row = 0; row < boards; row++) {
    const segs = [];
    let x = -Math.round(rand() * W * 0.6);
    while (x < W) {
      const len = Math.round(W * (0.5 + rand() * 0.42));
      segs.push({ start: x, len, seed: rand() * 100, tone: 0.9 + rand() * 0.16, warm: rand() * 0.06 });
      x += len;
    }
    rows.push(segs);
  }
  const c = canvas(W, H), b = canvas(W, H), r = canvas(W, H);
  const img = c.getContext('2d').createImageData(W, H);
  const bimg = b.getContext('2d').createImageData(W, H);
  const rimg = r.getContext('2d').createImageData(W, H);
  const px = 2400 / W; // mm per pixel
  for (let y = 0; y < H; y++) {
    const row = Math.min(boards - 1, Math.floor(y / bh));
    const ly = y - row * bh;
    for (let x = 0; x < W; x++) {
      const segs = rows[row];
      let s = segs[0];
      for (let k = 0; k < segs.length; k++) if (x >= segs[k].start && x < segs[k].start + segs[k].len) { s = segs[k]; break; }
      const lx = x - s.start;
      const mmx = lx * px, mmy = ly * px;
      const warp = fbm(mmx * 0.0016 + s.seed, mmy * 0.012 + s.seed, 3);
      const figure = Math.sin(mmy * 0.32 + warp * 18 + s.seed * 3);
      const line = Math.pow(0.5 + 0.5 * figure, 6);
      const fine = noise(mmx * 0.05 + s.seed, mmy * 0.9) - 0.5;
      const blotch = fbm(mmx * 0.0025 + s.seed * 2, mmy * 0.004, 2) - 0.5;
      let v = s.tone * (0.94 - line * 0.16 + fine * 0.07 + blotch * 0.12);
      // micro bevel on board edges
      const edge = Math.min(ly, bh - 1 - ly, lx, s.len - 1 - lx);
      const bevel = edge < 1.2 ? 0.55 : edge < 2.4 ? 0.82 : 1;
      v *= bevel;
      const i = (y * W + x) * 4;
      img.data[i] = Math.min(255, 196 * v * (1 + s.warm));
      img.data[i + 1] = Math.min(255, 158 * v);
      img.data[i + 2] = Math.min(255, 118 * v * (1 - s.warm));
      img.data[i + 3] = 255;
      const bv = Math.round(128 + fine * 30 - line * 24) * (edge < 1.5 ? 0.35 : 1);
      bimg.data[i] = bimg.data[i + 1] = bimg.data[i + 2] = bv;
      bimg.data[i + 3] = 255;
      const rv = Math.round(150 + line * 40 + fine * 20 + (edge < 1.5 ? 60 : 0));
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = rv;
      rimg.data[i + 3] = 255;
    }
  }
  c.getContext('2d').putImageData(img, 0, 0);
  b.getContext('2d').putImageData(bimg, 0, 0);
  r.getContext('2d').putImageData(rimg, 0, 0);
  return {
    map: toTexture(c),
    bump: toTexture(b, { srgb: false }),
    rough: toTexture(r, { srgb: false }),
    metresAlong: 2.4,
    metresAcross: 1.14,
  };
}

/** Plaster wall: soft, low-contrast mottling for colour, and a fine tiling bump. */
export function plaster() {
  const { fbm, noise } = makeNoise(31);
  const N = 512;
  const c = canvas(N, N);
  const img = c.getContext('2d').createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = 0.97 + (fbm(x / 64, y / 64, 4, 8) - 0.5) * 0.06 + (fbm(x / 8, y / 8, 2, 64) - 0.5) * 0.025;
    const i = (y * N + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(255 * v);
    img.data[i + 3] = 255;
  }
  c.getContext('2d').putImageData(img, 0, 0);
  const B = 256;
  const b = canvas(B, B);
  const bimg = b.getContext('2d').createImageData(B, B);
  for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) {
    const v = 128 + (noise(x / 3, y / 3, B / 3) - 0.5) * 22 + (noise(x / 14, y / 14, Math.round(B / 14)) - 0.5) * 18;
    const i = (y * B + x) * 4;
    bimg.data[i] = bimg.data[i + 1] = bimg.data[i + 2] = v;
    bimg.data[i + 3] = 255;
  }
  b.getContext('2d').putImageData(bimg, 0, 0);
  return { map: toTexture(c, { srgb: false, aniso: 1 }), bump: toTexture(b, { srgb: false, aniso: 4 }) };
}

/** A soft wool rug, tiling. */
export function rug() {
  const { noise, fbm } = makeNoise(41);
  const N = 512;
  const c = canvas(N, N);
  const img = c.getContext('2d').createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const loop = noise(x / 1.6, y / 1.6, Math.round(N / 1.6)) - 0.5;
    const tuft = noise(x / 5, y / 5, Math.round(N / 5)) - 0.5;
    const cloud = fbm(x / 80, y / 80, 3, Math.round(N / 80)) - 0.5;
    const v = 0.93 + loop * 0.22 + tuft * 0.12 + cloud * 0.08;
    const i = (y * N + x) * 4;
    img.data[i] = 214 * v; img.data[i + 1] = 205 * v; img.data[i + 2] = 192 * v; img.data[i + 3] = 255;
  }
  c.getContext('2d').putImageData(img, 0, 0);
  return toTexture(c, { aniso: 4 });
}

/** An original calm landscape for the TV screen: mountains over a still lake at dusk. */
export function tvPicture() {
  const W = 1280, H = 720;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const { fbm } = makeNoise(9);
  const horizon = H * 0.58;
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#2c3f5e');
  sky.addColorStop(0.45, '#6f86a6');
  sky.addColorStop(0.85, '#d7b9a6');
  sky.addColorStop(1, '#ecc7a6');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, horizon);
  const ridge = (base, amp, scale, col, seed, haze) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, horizon);
    for (let x = 0; x <= W; x += 2) {
      const n = fbm(x / scale + seed, seed, 5);
      const peak = Math.pow(n, 1.6);
      g.lineTo(x, base - peak * amp);
    }
    g.lineTo(W, horizon);
    g.closePath();
    g.fill();
    if (haze) {
      const hz = g.createLinearGradient(0, base - amp * 0.2, 0, horizon);
      hz.addColorStop(0, 'rgba(220,200,190,0)');
      hz.addColorStop(1, `rgba(220,200,190,${haze})`);
      g.fillStyle = hz;
      g.fillRect(0, base - amp, W, horizon - base + amp);
    }
  };
  ridge(horizon - 40, 260, 420, '#7d8aa3', 3, 0.25);
  ridge(horizon - 10, 190, 300, '#4f5d77', 11, 0.18);
  ridge(horizon + 2, 110, 180, '#26324a', 23, 0.08);
  // trees along the shore
  g.fillStyle = '#141c2a';
  for (let x = 0; x < W; x += 3) {
    const h = 6 + fbm(x / 9, 4, 3) * 26;
    g.fillRect(x, horizon - h, 3, h + 2);
  }
  // mirrored lake
  g.save();
  g.translate(0, horizon * 2);
  g.scale(1, -1);
  g.globalAlpha = 0.6;
  g.drawImage(c, 0, 0, W, horizon, 0, 0, W, horizon);
  g.restore();
  const water = g.createLinearGradient(0, horizon, 0, H);
  water.addColorStop(0, 'rgba(30,40,60,0.25)');
  water.addColorStop(1, 'rgba(10,14,22,0.8)');
  g.fillStyle = water;
  g.fillRect(0, horizon, W, H - horizon);
  const r = seeded(4);
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(235,215,200,${0.03 + r() * 0.05})`;
    g.fillRect(r() * W, horizon + 6 + r() * (H - horizon) * 0.7, 40 + r() * 160, 1);
  }
  return toTexture(c, { aniso: 4 });
}

/** Soft daylight seen through a window. */
export function windowView() {
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#c7d9ea');
  grd.addColorStop(0.55, '#eef3f4');
  grd.addColorStop(0.62, '#b6c3a6');
  grd.addColorStop(1, '#8b9c7b');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return toTexture(c, { aniso: 1 });
}

/** Floor textures seen edge-on in the front view. Returns a canvas covering w x h mm. */
export function floorTexture(kind) {
  const { noise, fbm } = makeNoise(kind.length * 11);
  const c = document.createElement('canvas');
  if (kind === 'carpet') {
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const img = g.createImageData(256, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const v = 200 + (noise(x / 1.5, y / 1.5, 170) - 0.5) * 70 + (fbm(x / 40, y / 40, 3, 6) - 0.5) * 30;
      const i = (y * 256 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return { canvas: c, w: 300, h: 300 };
  }
  if (kind === 'tiles') {
    c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    const img = g.createImageData(512, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 512; x++) {
      const v = 228 + (fbm(x / 60, y / 30, 4, 8) - 0.5) * 28;
      const i = (y * 512 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.fillStyle = 'rgba(60,55,50,0.55)';
    g.fillRect(0, 0, 512, 2);
    g.fillRect(0, 0, 2, 128);
    g.fillRect(256, 0, 2, 128);
    return { canvas: c, w: 1200, h: 300 };
  }
  if (kind === 'herringbone') {
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#d6d6d6';
    g.fillRect(0, 0, 512, 256);
    const L = 128, T = 32;
    for (let row = -2; row < 6; row++) for (let col = -2; col < 10; col++) {
      const x = col * 64, y = row * 64 + (col % 2) * 32;
      const tone = 190 + ((row * 7 + col * 13) % 5) * 12;
      g.save();
      g.translate(x, y);
      g.rotate(col % 2 ? -Math.PI / 4 : Math.PI / 4);
      g.fillStyle = `rgb(${tone},${tone},${tone})`;
      g.fillRect(0, 0, L, T);
      g.strokeStyle = 'rgba(40,30,20,0.45)';
      g.lineWidth = 1.5;
      g.strokeRect(0, 0, L, T);
      g.restore();
    }
    return { canvas: c, w: 800, h: 400 };
  }
  return null;
}
