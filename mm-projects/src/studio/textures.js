// Media Wall Studio: textures painted in code (no image files needed).
// Later phases swap in photographed material textures from the admin library.
import * as THREE from 'three';

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(c, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

/**
 * Oak floorboards. One texture covers 2.4 m (along) x 1.2 m (across) of floor.
 * Returns { map, bump } where bump is greyscale (board joints and grain).
 */
export function oakFloor(quality = 1) {
  const size = quality > 1 ? 2048 : 1024;
  const W = size;
  const H = size / 2;
  const c = canvas(W, H);
  const b = canvas(W, H);
  const g = c.getContext('2d');
  const gb = b.getContext('2d');
  const rand = seeded(7);
  const boards = 6; // 6 boards x 200 mm = 1.2 m across
  const bh = H / boards;
  gb.fillStyle = '#808080';
  gb.fillRect(0, 0, W, H);
  for (let row = 0; row < boards; row++) {
    let x = -rand() * W * 0.5;
    while (x < W) {
      const len = W * (0.45 + rand() * 0.35);
      const tone = 0.86 + rand() * 0.2;
      const r = Math.round(176 * tone), gg = Math.round(136 * tone), bl = Math.round(96 * tone);
      const y0 = row * bh;
      g.fillStyle = `rgb(${r},${gg},${bl})`;
      g.fillRect(x, y0, len, bh);
      // grain: long gently wavy streaks
      const streaks = 26;
      for (let i = 0; i < streaks; i++) {
        const yy = y0 + rand() * bh;
        const amp = 1 + rand() * 3;
        const ph = rand() * 6.28;
        const dark = rand() < 0.55;
        g.strokeStyle = dark ? `rgba(70,45,25,${0.08 + rand() * 0.14})` : `rgba(235,205,160,${0.06 + rand() * 0.1})`;
        g.lineWidth = 0.6 + rand() * 1.6;
        const path = new Path2D();
        for (let s = 0; s <= 40; s++) {
          const px = x + (len * s) / 40;
          const py = yy + Math.sin(ph + s * 0.35) * amp + Math.sin(s * 0.11 + ph * 2) * amp * 0.6;
          if (s === 0) path.moveTo(px, py); else path.lineTo(px, py);
        }
        g.stroke(path);
        gb.strokeStyle = dark ? 'rgba(60,60,60,0.25)' : 'rgba(170,170,170,0.2)';
        gb.lineWidth = g.lineWidth;
        gb.stroke(path);
      }
      // occasional small knot
      if (rand() < 0.25) {
        const kx = x + rand() * len, ky = y0 + bh * (0.25 + rand() * 0.5);
        const grad = g.createRadialGradient(kx, ky, 0, kx, ky, bh * 0.12);
        grad.addColorStop(0, 'rgba(80,50,28,0.55)');
        grad.addColorStop(1, 'rgba(80,50,28,0)');
        g.fillStyle = grad;
        g.fillRect(kx - bh * 0.15, ky - bh * 0.15, bh * 0.3, bh * 0.3);
      }
      // board joints (end and long edges)
      g.fillStyle = 'rgba(45,30,18,0.55)';
      g.fillRect(x, y0, 2, bh);
      g.fillRect(x, y0, len, 1.5);
      gb.fillStyle = '#202020';
      gb.fillRect(x, y0, 3, bh);
      gb.fillRect(x, y0, len, 2.5);
      x += len;
    }
  }
  const map = toTexture(c, { repeat: [1, 1] });
  const bump = toTexture(b, { srgb: false, repeat: [1, 1] });
  return { map, bump, metresAlong: 2.4, metresAcross: 1.2 };
}

/** Very fine plaster/paint unevenness for walls and ceiling (bump only). */
export function paintBump() {
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  const rand = seeded(11);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 120 + rand() * 16;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return toTexture(c, { srgb: false, repeat: [1, 1], aniso: 1 });
}

/** An original calm landscape for the TV screen (mountains and a lake at dusk). */
export function tvPicture() {
  const W = 1280, H = 720;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const rand = seeded(3);
  const sky = g.createLinearGradient(0, 0, 0, H * 0.55);
  sky.addColorStop(0, '#3b5578');
  sky.addColorStop(0.55, '#8ea3bd');
  sky.addColorStop(1, '#f0cfb3');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H * 0.56);
  const ridge = (base, amp, col, seed) => {
    const r = seeded(seed);
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, H * 0.56);
    let y = base;
    for (let x = 0; x <= W; x += 8) {
      y += (r() - 0.5) * amp;
      y = Math.min(H * 0.55, Math.max(base - amp * 4, y));
      g.lineTo(x, y);
    }
    g.lineTo(W, H * 0.56);
    g.closePath();
    g.fill();
  };
  ridge(H * 0.3, 14, '#6f7f9c', 5);
  ridge(H * 0.38, 12, '#46566f', 9);
  ridge(H * 0.47, 8, '#253246', 13);
  // lake: mirrored, darker
  g.save();
  g.translate(0, H * 1.12);
  g.scale(1, -1);
  g.globalAlpha = 0.55;
  g.drawImage(c, 0, 0, W, H * 0.56, 0, 0, W, H * 0.56);
  g.restore();
  const water = g.createLinearGradient(0, H * 0.56, 0, H);
  water.addColorStop(0, 'rgba(20,28,45,0.35)');
  water.addColorStop(1, 'rgba(8,12,20,0.85)');
  g.fillStyle = water;
  g.fillRect(0, H * 0.56, W, H * 0.44);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(230,210,190,${0.04 + rand() * 0.06})`;
    g.fillRect(rand() * W, H * 0.58 + rand() * H * 0.3, 30 + rand() * 120, 1);
  }
  return toTexture(c, { aniso: 4 });
}

/** Soft daylight seen through a window. */
export function windowView() {
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#b9d0e6');
  grd.addColorStop(0.55, '#e4edf2');
  grd.addColorStop(0.62, '#a9b89a');
  grd.addColorStop(1, '#7f9270');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return toTexture(c, { aniso: 1 });
}
