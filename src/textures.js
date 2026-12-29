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

/** Asphalt: grain plus dashed lane markings; returns colour and roughness maps (puddles are glossy). */
export function asphalt(size = 1024) {
  const r = rng(7);
  const [c, g] = canvas(size);
  g.fillStyle = '#26282e';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < size * 40; i++) {
    const v = 30 + r() * 40;
    g.fillStyle = `rgba(${v},${v},${v + 4},${0.35 + r() * 0.4})`;
    g.fillRect(r() * size, r() * size, 1 + r() * 2, 1 + r() * 2);
  }
  g.fillStyle = 'rgba(230,220,180,0.85)';
  for (let x = 0; x < size; x += 96) g.fillRect(x, size / 2 - 5, 52, 10); // centre dashes
  g.fillStyle = 'rgba(220,220,220,0.6)';
  g.fillRect(0, 26, size, 6);
  g.fillRect(0, size - 32, size, 6);

  const [cr, gr] = canvas(size);
  gr.fillStyle = 'rgb(225,225,225)'; // rough by default
  gr.fillRect(0, 0, size, size);
  gr.filter = 'blur(18px)';
  for (let i = 0; i < 26; i++) {
    gr.fillStyle = `rgb(${30 + r() * 50},${30 + r() * 50},${30 + r() * 50})`; // glossy puddles
    gr.beginPath();
    gr.ellipse(r() * size, r() * size, 30 + r() * 90, 14 + r() * 40, r() * Math.PI, 0, Math.PI * 2);
    gr.fill();
  }
  return { map: tex(c, [24, 1], true), roughnessMap: tex(cr, [24, 1], false) };
}

/** Dark ground with patches of soil and grass. */
export function ground(size = 512) {
  const r = rng(3);
  const [c, g] = canvas(size);
  g.fillStyle = '#1b1f22';
  g.fillRect(0, 0, size, size);
  g.filter = 'blur(10px)';
  for (let i = 0; i < 160; i++) {
    const green = r() < 0.5;
    g.fillStyle = green ? `rgba(40,${60 + r() * 40},44,0.5)` : `rgba(${50 + r() * 30},44,36,0.45)`;
    g.beginPath();
    g.arc(r() * size, r() * size, 8 + r() * 30, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c, [130, 130], true); // sized for the 1800-unit ground plane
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
  const [c, g] = canvas(size);
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = h[y * size + ((x + 1) % size)] - h[y * size + ((x - 1 + size) % size)];
      const dy = h[((y + 1) % size) * size + x] - h[((y - 1 + size) % size) * size + x];
      const n = new THREE.Vector3(-dx * 2, -dy * 2, 1).normalize();
      const i = 4 * (y * size + x);
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return tex(c, [8, 4], false);
}
