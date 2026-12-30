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

/** Tileable water normal map from summed sine ripples (computed per pixel, then turned into normals). */
export function waterNormals(size = 256) {
  const r = rng(11);
  const waves = Array.from({ length: 9 }, () => {
    const k = 1 + Math.floor(r() * 6);
    const a = r() * Math.PI * 2;
    return { kx: Math.round(Math.cos(a) * k), ky: Math.round(Math.sin(a) * k), ph: r() * 6.28, amp: 1 / k };
  });
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (const w of waves) v += w.amp * Math.sin((2 * Math.PI * (w.kx * x + w.ky * y)) / size + w.ph);
      h[y * size + x] = v;
    }
  return normalsFrom(h, size, 2, [8, 4]);
}

/** Tileable soil and grass grain for the terrain. */
export function grainNormals(size = 256) {
  const r = rng(5);
  const h = new Float32Array(size * size);
  for (let i = 0; i < 2600; i++) { // small bumps, wrapped at the edges
    const [cx, cy, rad, amp] = [r() * size, r() * size, 2 + r() * 6, 0.3 + r() * 0.7];
    for (let y = -Math.ceil(rad); y <= rad; y++)
      for (let x = -Math.ceil(rad); x <= rad; x++) {
        const d = (x * x + y * y) / (rad * rad);
        if (d < 1) h[((Math.floor(cy) + y + size) % size) * size + ((Math.floor(cx) + x + size) % size)] += amp * (1 - d);
      }
  }
  return normalsFrom(h, size, 0.8, [1, 1]);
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
