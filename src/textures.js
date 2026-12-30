// Procedural textures drawn at load time: no image files are shipped.
import * as THREE from 'three';

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

// Small seeded RNG so textures look the same on every visit.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tex(c, repeat, srgb) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Tileable value-noise fbm in 0..1: `base` cells across the tile, then octaves of it. `sx` stretches the cells sideways. */
function tileFbm(size, base, octaves, seed, sx = 1) {
  const out = new Float32Array(size * size);
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const ny = base << o;
    const nx = Math.max(1, Math.round(ny * sx));
    const r = rng(seed + o * 101);
    const lat = Float32Array.from({ length: nx * ny }, () => r());
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * ny;
      const y0 = Math.floor(fy);
      let ty = fy - y0;
      ty = ty * ty * (3 - 2 * ty);
      const a = y0 * nx;
      const b = ((y0 + 1) % ny) * nx;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * nx;
        const x0 = Math.floor(fx);
        let tx = fx - x0;
        tx = tx * tx * (3 - 2 * tx);
        const x1 = (x0 + 1) % nx;
        const top = lat[a + x0] + (lat[a + x1] - lat[a + x0]) * tx;
        const bot = lat[b + x0] + (lat[b + x1] - lat[b + x0]) * tx;
        out[y * size + x] += amp * (top + (bot - top) * ty);
      }
    }
    norm += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= norm;
  return out;
}

/** RGBA surface: colour in rgb (sRGB), height in alpha. `shade(i, x, y)` returns [r, g, b, height], all 0..1. */
function surface(size, shade, repeat = [1, 1]) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) shade(i, x, y).forEach((v, k) => { data[i * 4 + k] = 255 * Math.min(Math.max(v, 0), 1); });
  const t = new THREE.DataTexture(data, size, size);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ramp = (v, a, b) => Math.min(Math.max((v - a) / (b - a), 0), 1);

/** Meadow floor: short blades and clover drawn stroke by stroke over dark soil. */
export function meadow(size = 512) {
  const r = rng(3);
  const [c, g] = canvas(size);
  g.fillStyle = '#23290f';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    const [x, y, a, l] = [r() * size, r() * size, r() * 6.283, 5 + r() * 13];
    const k = i / 9000; // later strokes lie on top and catch more light
    g.strokeStyle = `hsl(${58 + r() * 38},${30 + r() * 26}%,${11 + k * 20 + r() * 9}%)`;
    g.lineWidth = 0.8 + r() * 1.3;
    for (const ox of [0, size, -size]) for (const oy of [0, size, -size]) {
      if (x + ox < -20 || x + ox > size + 20 || y + oy < -20 || y + oy > size + 20) continue;
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.6, y + oy + Math.sin(a) * l * 0.6, x + ox + Math.cos(a + 0.5) * l, y + oy + Math.sin(a + 0.5) * l);
      g.stroke();
    }
  }
  const px = g.getImageData(0, 0, size, size).data;
  return surface(size, (i) => { const [R, G, B] = [px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255]; return [R, G, B, (R + G) * 1.1]; });
}

/** River mud and sand with pebbles pressed into it. */
export function shoreSoil(size = 512) {
  const n = tileFbm(size, 6, 6, 21);
  const fine = tileFbm(size, 64, 3, 22);
  const h = new Float32Array(size * size);
  const tone = new Float32Array(size * size);
  const r = rng(23);
  for (let k = 0; k < 620; k++) {
    const [cx, cy, rad, el, a, t] = [r() * size, r() * size, 2 + 9 * r() ** 3, 0.6 + r() * 0.4, r() * 3.14, r()];
    for (let y = -rad | 0; y <= rad; y++)
      for (let x = -rad | 0; x <= rad; x++) {
        const u = (x * Math.cos(a) + y * Math.sin(a)) / rad;
        const v = (-x * Math.sin(a) + y * Math.cos(a)) / (rad * el);
        const d = u * u + v * v;
        if (d >= 1) continue;
        const i = (((cy + y) | 0) + size) % size * size + (((cx + x) | 0) + size) % size;
        h[i] = Math.sqrt(1 - d);
        tone[i] = 0.25 + t;
      }
  }
  return surface(size, (i) => {
    const base = mix([0.27, 0.2, 0.13], [0.5, 0.4, 0.28], n[i] * 0.8 + fine[i] * 0.3);
    const stone = mix([0.3, 0.28, 0.26], [0.62, 0.57, 0.5], tone[i] * 0.7 + fine[i] * 0.3);
    return [...(h[i] > 0 ? mix(base, stone, Math.min(h[i] * 3, 1)) : base), 0.25 + n[i] * 0.3 + fine[i] * 0.12 + h[i] * 0.35];
  });
}

/** Weathered rock: tilted strata, cracks and lichen. */
export function rockFace(size = 512) {
  const n = tileFbm(size, 4, 7, 31);
  const w = tileFbm(size, 3, 4, 32);
  const lichen = tileFbm(size, 12, 4, 33);
  return surface(size, (i, x, y) => {
    const strata = 0.5 + 0.5 * Math.sin((y / size) * 6.2832 * 9 + w[i] * 16);
    const crack = 1 - ramp(Math.abs(n[i] - 0.5), 0, 0.028);
    const v = 0.45 * n[i] + 0.25 * strata + 0.3 * w[i];
    let c = mix([0.22, 0.2, 0.19], [0.6, 0.56, 0.5], v);
    c = mix(c, [0.38, 0.42, 0.26], ramp(lichen[i], 0.56, 0.72) * 0.6);
    return [...mix(c, [0.1, 0.09, 0.08], crack * 0.75), v * 0.9 - crack * 0.35 + 0.1];
  });
}

/** Bark: long broken ridges running up the trunk. */
export function bark(size = 256) {
  const ridge = tileFbm(size, 3, 6, 41, 5);
  const n = tileFbm(size, 16, 3, 42);
  return surface(size, (i) => {
    const v = Math.abs(ridge[i] - 0.5) * 3.2;
    return [...mix([0.13, 0.1, 0.075], [0.5, 0.42, 0.33], Math.min(v * 0.8 + n[i] * 0.25, 1)), v];
  }, [2, 2]);
}

/** Sawn wood, grain along v. */
export function woodGrain(size = 256) {
  const g1 = tileFbm(size, 2, 6, 51, 14);
  const n = tileFbm(size, 4, 4, 52, 2);
  return surface(size, (i, x) => {
    const line = 0.5 + 0.5 * Math.sin(g1[i] * 42 + n[i] * 5);
    const v = 0.55 * g1[i] + 0.22 * line + 0.23 * n[i];
    return [...mix([0.28, 0.2, 0.14], [0.86, 0.72, 0.56], v), v];
  });
}

/** Bundled straw, strands along v. */
export function straw(size = 512) {
  const r = rng(61);
  const [c, g] = canvas(size);
  g.fillStyle = '#4a3820';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 5200; i++) {
    const [x, y, l] = [r() * size, r() * size, 40 + r() * 120];
    g.strokeStyle = `hsl(${32 + r() * 13},${26 + r() * 26}%,${20 + r() * 40}%)`;
    g.lineWidth = 0.8 + r() * 1.5;
    const d = (r() - 0.5) * 16;
    for (const oy of [0, -size]) { g.beginPath(); g.moveTo(x, y + oy); g.lineTo(x + d, y + oy + l); g.stroke(); }
  }
  const px = g.getImageData(0, 0, size, size).data;
  return surface(size, (i) => [px[i * 4] / 255, px[i * 4 + 1] / 255, px[i * 4 + 2] / 255, px[i * 4] / 255]);
}

/** Split-bamboo matting: strips passing over and under in pairs. */
export function weave(size = 256) {
  const n = tileFbm(size, 16, 4, 71);
  const cells = 8;
  return surface(size, (i, x, y) => {
    const u = (x / size) * cells;
    const v = (y / size) * cells;
    const over = (Math.floor(u) + Math.floor(v)) % 4 < 2;
    const across = (over ? v : u) % 1; // position across the strip on top
    const along = (over ? u : v) % 1;
    const h = Math.sin(across * Math.PI) ** 0.4 * (0.7 + 0.3 * Math.sin(along * Math.PI));
    const c = mix([0.46, 0.33, 0.18], [0.82, 0.67, 0.42], h * 0.75 + n[i] * 0.4 + (over ? 0.06 : -0.06));
    return [...mix([0.12, 0.08, 0.05], c, Math.min(h * 1.6, 1)), h];
  });
}

/** Copy the height channel of a surface into a bump map. */
export function bumpOf(t) {
  const src = t.image.data;
  const data = new Uint8Array(src.length / 4);
  for (let i = 0; i < data.length; i++) data[i] = src[i * 4 + 3];
  const b = new THREE.DataTexture(data, t.image.width, t.image.height, THREE.RedFormat);
  b.wrapS = b.wrapT = THREE.RepeatWrapping;
  b.repeat.copy(t.repeat);
  b.magFilter = THREE.LinearFilter;
  b.minFilter = THREE.LinearMipmapLinearFilter;
  b.generateMipmaps = true;
  b.unpackAlignment = 1;
  b.needsUpdate = true;
  return b;
}

/** A leafy sprig on a card: colour and cut-out drawn with the same strokes. `flower` adds krishnachura blossom. */
export function sprig(seed, { hue = 95, flower = false, narrow = 0.36 } = {}) {
  const size = 512;
  const paint = (mask) => {
    const r = rng(seed);
    const [c, g] = canvas(size);
    g.fillStyle = mask ? '#000' : flower ? '#8a2d14' : `hsl(${hue},38%,20%)`; // same hue behind the leaves, so edges never fringe
    g.fillRect(0, 0, size, size);
    const leaf = (x, y, a, l, w, fill, rib) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(l * 0.25, -w, l * 0.75, -w * 0.8, l, 0);
      g.bezierCurveTo(l * 0.75, w * 0.8, l * 0.25, w, 0, 0);
      if (mask) { g.fillStyle = '#fff'; g.fill(); g.restore(); return; }
      const gr = g.createLinearGradient(0, -w, 0, w);
      gr.addColorStop(0, fill(6));
      gr.addColorStop(0.49, fill(0));
      gr.addColorStop(0.51, fill(-7));
      gr.addColorStop(1, fill(-2));
      g.fillStyle = gr;
      g.fill();
      g.strokeStyle = rib;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(l * 0.95, 0);
      g.stroke();
      g.lineWidth = 0.7;
      for (let k = 1; k < 6; k++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(l * k * 0.14, 0); g.lineTo(l * (k * 0.14 + 0.13), s * w * 0.6); g.stroke(); }
      g.restore();
    };
    const twigs = 8;
    for (let t = 0; t < twigs; t++) {
      const a = (t / twigs) * 6.283 + r() * 0.6;
      const len = size * (0.32 + r() * 0.12);
      g.strokeStyle = mask ? '#fff' : '#4b3a26';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(size / 2, size / 2);
      g.lineTo(size / 2 + Math.cos(a) * len, size / 2 + Math.sin(a) * len);
      g.stroke();
      for (let k = 0; k < 13; k++) {
        const f = 0.1 + (k / 13) * 0.94;
        const x = size / 2 + Math.cos(a) * len * f;
        const y = size / 2 + Math.sin(a) * len * f;
        for (const s of [-1, 1]) {
          const l = 27 + r() * 19;
          const lum = 21 + r() * 16;
          const h = hue + (r() - 0.6) * 22;
          const bloom = flower && r() < 0.68;
          const petal = [6 + r() * 14, 80, 40 + r() * 14];
          leaf(x, y, a + s * (0.7 + r() * 0.5), bloom ? l * 0.72 : l, bloom ? l * 0.3 : l * narrow, (d) => (bloom ? `hsl(${petal[0]},${petal[1]}%,${petal[2] + d}%)` : `hsl(${h},44%,${lum + d}%)`), bloom ? 'rgba(255,190,120,.45)' : 'rgba(205,225,150,.4)');
        }
      }
    }
    const t = tex(c, [1, 1], !mask);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  };
  return { map: paint(false), alphaMap: paint(true) };
}

/** Lily leaf seen from above: veins fork from the centre, edges bronze with age. */
export function lilyLeaf(size = 512) {
  const n = tileFbm(size, 5, 5, 81);
  return surface(size, (i, x, y) => {
    const dx = (x / size - 0.5) * 2;
    const dy = (y / size - 0.5) * 2;
    const rad = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx) + (n[i] - 0.5) * 0.16;
    const rib = (n, turn) => 1 - ramp(Math.abs(((((a / 6.28318) * n + turn) % 1) + 1) % 1 - 0.5) * (6.28318 / n) * rad, 0, 0.011);
    const vein = Math.max(rib(18, 0), rib(18, 0.5) * ramp(rad, 0.45, 0.7) * 0.7) * ramp(rad, 0.02, 0.1); // finer ribs start halfway out
    let c = mix([0.13, 0.24, 0.09], [0.32, 0.46, 0.17], n[i]);
    c = mix(c, [0.46, 0.58, 0.28], vein * 0.7);
    c = mix(c, [0.42, 0.26, 0.13], ramp(rad + (n[i] - 0.5) * 0.35, 0.84, 1.02) * 0.75);
    return [...c, 0.5 + 0.35 * n[i] - vein * 0.4];
  });
}

/** Water ripples: many small crossing waves, so reflections break into fine detail instead of smooth blobs. */
export function waterNormals(size = 512) {
  const r = rng(11);
  const waves = Array.from({ length: 34 }, (_, i) => {
    const k = 5 + (i / 34) ** 1.5 * 42;
    const a = 0.5 + (r() - 0.5) * 3.6; // mostly one wind direction
    return { kx: Math.round(Math.cos(a) * k), ky: Math.round(Math.sin(a) * k), ph: r() * 6.28, amp: k ** -1.25 };
  });
  const sin = Float32Array.from({ length: size }, (_, i) => Math.sin((2 * Math.PI * i) / size));
  const h = new Float32Array(size * size);
  for (const w of waves) {
    const ph = Math.floor((w.ph / 6.28318) * size);
    for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) h[i] += w.amp * sin[(((w.kx * x + w.ky * y + ph) % size) + size) % size];
  }
  return normalsFrom(h, size, 3.2, [1, 1]);
}

function normalsFrom(h, size, strength, repeat) {
  const [c, g] = canvas(size);
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = h[y * size + ((x + 1) % size)] - h[y * size + ((x - 1 + size) % size)];
      const dy = h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x];
      const n = new THREE.Vector3(-dx * strength, -dy * strength, 1).normalize();
      const i = 4 * (y * size + x);
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return tex(c, repeat, false);
}
