// The valley: a noise-displaced terrain with a river through it, and the instanced plants that grow on it.
// Travel runs along +z, downstream, toward the open lake where the sun and moon hang.
import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { grainNormals, rng } from './textures.js';

const simplex = new SimplexNoise({ random: rng(41) });
const { smoothstep, lerp } = THREE.MathUtils;
const TAU = Math.PI * 2;

function fbm(x, z, octaves) {
  let v = 0;
  let a = 0.5;
  for (let i = 0; i < octaves; i++) { v += a * simplex.noise(x, z); x *= 2.03; z *= 2.03; a *= 0.5; }
  return v;
}

/** Centre line of the river. */
export const riverX = (z) => (12 * Math.sin(z * 0.022) + 4 * Math.sin(z * 0.05 + 1)) * (1 - smoothstep(z, 130, 210));
/** Half width of the river: it opens into a lake downstream. */
export const riverHalf = (z) => 13.5 + 1.8 * Math.sin(z * 0.09) + 95 * smoothstep(z, 165, 330) ** 1.4;

/** Ground height; water stands at y = 0. */
export function groundAt(x, z) {
  const d = Math.abs(x - riverX(z)) - riverHalf(z) - 2.2 * simplex.noise(x * 0.06, z * 0.06);
  const bank = smoothstep(d, -5, 7);
  const rolling = 1.5 + 2.4 * fbm(x * 0.025, z * 0.025, 4);
  const ridge = 1 - Math.abs(simplex.noise(x * 0.009 + 7, z * 0.008)); // sharp crests
  const hills = smoothstep(d, 22, 150) * (14 + 44 * ridge * ridge + 16 * fbm(x * 0.03, z * 0.03, 5));
  return lerp(-3.2, Math.max(rolling, 0.35) + hills, bank);
}

const slopeAt = (x, z) => Math.hypot(groundAt(x + 0.8, z) - groundAt(x - 0.8, z), groundAt(x, z + 0.8) - groundAt(x, z - 0.8)) / 1.6;

// ---------------------------------------------------------------- terrain
export function createTerrain(quality) {
  const low = quality.tier === 'low';
  const W = 560;
  const L = 560;
  const geo = new THREE.PlaneGeometry(W, L, low ? 150 : 300, low ? 150 : 300);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, 190);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, groundAt(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();

  // material by height and slope: wet sand, meadow, dry grass, rock
  const colours = new Float32Array(p.count * 3);
  const [sand, meadow, dry, rock, c] = ['#8d7352', '#4d6b34', '#8a8447', '#6d655f', '#000'].map((h) => new THREE.Color(h));
  const n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const patch = 0.5 + 0.5 * simplex.noise(x * 0.04, z * 0.04);
    c.copy(sand).lerp(meadow, smoothstep(y, 0.35, 1.3)).lerp(dry, patch * 0.55 * smoothstep(y, 1, 5));
    c.lerp(rock, smoothstep(1 - n.getY(i), 0.16, 0.4));
    c.multiplyScalar(0.8 + 0.35 * patch);
    c.toArray(colours, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const normalMap = grainNormals();
  normalMap.repeat.set(90, 90);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), envMapIntensity: 0.5 }));
  mesh.receiveShadow = mesh.castShadow = true;
  return mesh;
}

// ---------------------------------------------------------------- foliage helpers
/** Wind for instanced plants: everything above the root leans with a travelling gust. */
function wind(uniforms, strength) {
  return (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uGust = uniforms.uGust;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uGust;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 root = instanceMatrix[3].xz;
        float gust = sin(uTime * 1.1 + root.x * 0.11 + root.y * 0.07) + 0.5 * sin(uTime * 2.7 + root.x * 0.4 - root.y * 0.3);
        float bend = position.y * position.y * ${strength.toFixed(4)} * uGust;
        transformed.x += gust * bend;
        transformed.z += 0.6 * gust * bend;`);
  };
}

function instanced(geo, mat, matrices, colours) {
  const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  colours?.forEach((c, i) => mesh.setColorAt(i, c));
  mesh.computeBoundingSphere();
  return mesh;
}

/** Split plants into stretches of the valley so the ones behind the camera are culled. */
function byStretch(items, size = 45) {
  const bins = new Map();
  for (const it of items) {
    const k = Math.floor(it.z / size);
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(it);
  }
  return [...bins.values()];
}

const compose = (x, y, z, yaw, sx, sy = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw), new THREE.Vector3(sx, sy, sx));

function grassTuft(r) {
  const pos = [];
  const col = [];
  for (let b = 0; b < 7; b++) {
    const a = r() * TAU;
    const [ox, oz] = [Math.cos(a) * r() * 0.3, Math.sin(a) * r() * 0.3];
    const h = 0.55 + r() * 0.6;
    const lean = 0.15 + r() * 0.4;
    const w = 0.035 + r() * 0.02;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const at = (t, side) => [ox + dx * lean * t * t - dz * w * side * (1 - t), h * t, oz + dz * lean * t * t + dx * w * side * (1 - t)];
    const shade = (t) => 0.45 + 0.75 * t;
    for (const [t0, t1] of [[0, 0.5], [0.5, 1]]) {
      for (const [t, s] of [[t0, -1], [t0, 1], [t1, 1], [t0, -1], [t1, 1], [t1, -1]]) { pos.push(...at(t, s)); col.push(shade(t), shade(t), shade(t)); }
    }
  }
  return plantGeometry(pos, col);
}

/** Kash: the white autumn grass of Bengal's river banks. */
function kashPlume(r) {
  const pos = [];
  const col = [];
  for (let s = 0; s < 6; s++) {
    const a = r() * TAU;
    const lean = 0.35 + r() * 0.55;
    const h = 1.35 + r() * 0.75;
    const at = (t, o) => [Math.cos(a) * lean * t * t - Math.sin(a) * o, h * t, Math.sin(a) * lean * t * t + Math.cos(a) * o];
    const quad = (t0, t1, w0, w1, rgb) => {
      for (const v of [at(t0, -w0), at(t0, w0), at(t1, w1), at(t0, -w0), at(t1, w1), at(t1, -w1)]) { pos.push(...v); col.push(...rgb); }
    };
    quad(0, 0.72, 0.014, 0.009, [0.36, 0.38, 0.18]);
    quad(0.68, 0.8, 0.008, 0.034, [0.85, 0.74, 0.62]);
    quad(0.8, 0.92, 0.034, 0.026, [1.0, 0.92, 0.82]);
    quad(0.92, 1.08, 0.026, 0.0, [1.05, 0.98, 0.9]);
  }
  return plantGeometry(pos, col);
}

function plantGeometry(pos, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // lit like the ground they stand on
  return g;
}

/** A broadleaf tree grown by recursion: tapered branches, then leaf cards in clusters at the tips. */
function growTree(seed, blossom) {
  const r = rng(seed);
  const wood = [];
  const tips = [];
  const up = new THREE.Vector3(0, 1, 0);
  (function branch(from, dir, len, rad, depth) {
    const to = from.clone().addScaledVector(dir, len);
    const g = new THREE.CylinderGeometry(rad * 0.68, rad, len * 1.04, depth > 1 ? 7 : 4, 1, true);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir));
    g.translate(from.x, from.y, from.z);
    wood.push(g);
    if (depth === 0) { tips.push(to); return; }
    const kids = depth > 2 ? 3 : 2 + (r() < 0.6 ? 1 : 0);
    const spin = r() * TAU;
    for (let k = 0; k < kids; k++) {
      const a = spin + (k / kids) * TAU + r() * 0.5;
      const spread = 0.5 + r() * 0.35;
      const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const d = dir.clone().multiplyScalar(Math.cos(spread)).addScaledVector(side, Math.sin(spread)).add(new THREE.Vector3(0, blossom ? -0.06 : 0.12, 0)).normalize();
      branch(to, d, len * (0.68 + r() * 0.14), rad * 0.62, depth - 1);
    }
  })(new THREE.Vector3(), new THREE.Vector3(0.08 - r() * 0.16, 1, 0.08 - r() * 0.16).normalize(), 2.6, 0.3, 4);

  const centre = tips.reduce((a, t) => a.add(t), new THREE.Vector3()).divideScalar(tips.length);
  const pos = [];
  const nor = [];
  const col = [];
  const c = new THREE.Color();
  const greens = ['#3f5f2a', '#567a34', '#6f8d3c'];
  const flames = ['#d8492b', '#ef6a34', '#f59145'];
  for (const t of tips) {
    for (let i = 0; i < 9; i++) {
      const o = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.75, r() - 0.5).multiplyScalar(1.9).add(t);
      const u = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.6, r() - 0.5).normalize();
      const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(u).normalize();
      const s = 0.26 + r() * 0.24;
      const out = o.clone().sub(centre).add(new THREE.Vector3(0, 1.2, 0)).normalize(); // canopy shades as one rounded mass
      const fl = blossom && r() < 0.62;
      c.set((fl ? flames : greens)[Math.floor(r() * 3)]).multiplyScalar(0.75 + 0.5 * r());
      const q = [o.clone().addScaledVector(u, s), o.clone().addScaledVector(v, s * 0.55), o.clone().addScaledVector(u, -s), o.clone().addScaledVector(v, -s * 0.55)];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k].x, q[k].y, q[k].z); nor.push(out.x, out.y, out.z); col.push(c.r, c.g, c.b); }
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leaves.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return { wood: mergeGeometries(wood), leaves };
}

/** A coconut palm: curved trunk and arching fronds made of combed leaflets. */
function growPalm(seed) {
  const r = rng(seed);
  const trunk = new THREE.CylinderGeometry(0.12, 0.22, 6.4, 7, 8, true);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i) + 3.2;
    tp.setXY(i, tp.getX(i) + 0.036 * y * y, y);
  }
  trunk.computeVertexNormals();
  const top = new THREE.Vector3(0.036 * 6.4 ** 2, 6.4, 0);
  const fronds = [];
  for (let k = 0; k < 16; k++) {
    const pos = [];
    const rib = (t) => [3.3 * t * (1 - 0.18 * t), 0.9 * t - 2.1 * t * t];
    for (let i = 0; i < 18; i++) {
      const t = (i + 0.6) / 18;
      const [z0, y0] = rib(t);
      const [z1, y1] = rib(Math.min(t + 0.075, 1.04));
      const [z2, y2] = rib(Math.max(t - 0.06, 0));
      const len = 0.95 * Math.sin(Math.PI * (0.12 + 0.82 * t)) + 0.12;
      for (const s of [-1, 1]) pos.push(0, y0, z0, 0, y1, z1, s * len, y0 - len * 0.45, z0 + len * 0.55);
      pos.push(-0.04, y2, z2, 0.04, y2, z2, 0, y1, z1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const young = k % 3 === 0;
    const s = young ? 0.75 : 0.9 + r() * 0.2;
    g.applyMatrix4(new THREE.Matrix4().compose(top, new THREE.Quaternion().setFromEuler(new THREE.Euler(young ? -0.75 : -0.1 + r() * 0.35, k * 2.4, 0, 'YXZ')), new THREE.Vector3(s, s, s)));
    fronds.push(g);
  }
  return { wood: trunk, leaves: mergeGeometries(fronds) };
}

/** Everything that grows. `clear(x, z, radius)` returns true where a camera or building needs open space. */
export function createFoliage(quality, uniforms, clear) {
  const r = rng(77);
  const group = new THREE.Group();
  const count = { low: [6000, 500, 60], mid: [17000, 1100, 110], high: [42000, 2600, 170] }[quality.tier];
  const spot = (z0, z1, near, far, bias) => {
    const z = z0 + r() * (z1 - z0);
    const side = r() < 0.5 ? -1 : 1;
    return [riverX(z) + side * (riverHalf(z) + near + (far - near) * r() ** bias), z];
  };
  const c = new THREE.Color();

  // grass: drawn on layer 1 so the river's mirror pass skips it
  const tufts = [];
  for (let i = 0; i < count[0] * 1.6 && tufts.length < count[0]; i++) {
    const [x, z] = spot(-75, 205, -3, 46, 1.9);
    const y = groundAt(x, z);
    if (y < 0.3 || slopeAt(x, z) > 0.9) continue;
    const patch = 0.5 + 0.5 * simplex.noise(x * 0.05, z * 0.05);
    c.setHSL(0.19 + 0.09 * patch + r() * 0.02, 0.5, 0.24 + r() * 0.1);
    tufts.push({ z, m: compose(x, y - 0.05, z, r() * TAU, 0.8 + r() * 0.7, 0.7 + patch * 0.6 + r() * 0.4), c: c.clone() });
  }
  const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  grassMat.onBeforeCompile = wind(uniforms, 0.1);
  const tuftGeo = grassTuft(r);
  for (const bin of byStretch(tufts)) {
    const g = instanced(tuftGeo, grassMat, bin.map((b) => b.m), bin.map((b) => b.c));
    g.receiveShadow = true;
    g.layers.set(1);
    group.add(g);
  }

  const kash = [];
  for (let i = 0; i < count[1] * 3 && kash.length < count[1]; i++) {
    const [x, z] = spot(-60, 200, -2, 9, 1.3);
    const y = groundAt(x, z);
    if (y < 0.12 || y > 3 || simplex.noise(x * 0.07 + 30, z * 0.07) < -0.05 || clear(x, z)) continue; // it grows in stands
    kash.push({ z, m: compose(x, y - 0.05, z, r() * TAU, 0.8 + r() * 0.5) });
  }
  const kashMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  kashMat.onBeforeCompile = wind(uniforms, 0.035);
  const kashGeo = kashPlume(r);
  for (const bin of byStretch(kash)) group.add(instanced(kashGeo, kashMat, bin.map((b) => b.m)));

  // trees: two broadleaf variants, the flame tree (krishnachura) and palms
  const kinds = [growTree(5, false), growTree(19, false), growTree(31, true), growPalm(8)];
  const bark = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  const palmMat = new THREE.MeshStandardMaterial({ color: 0x3f6b35, roughness: 0.65, side: THREE.DoubleSide });
  for (const m of [bark, leafMat, palmMat]) m.onBeforeCompile = wind(uniforms, 0.0016);
  const stands = kinds.map(() => []);
  for (let i = 0, n = 0; i < count[2] * 6 && n < count[2]; i++) {
    const [x, z] = spot(-50, 200, 5, 80, 1.5);
    const y = groundAt(x, z);
    if (y < 0.7 || slopeAt(x, z) > 0.75 || clear(x, z, 13)) continue;
    const nearWater = Math.abs(x - riverX(z)) - riverHalf(z) < 16;
    const k = nearWater && r() < 0.45 ? 3 : r() < 0.2 ? 2 : r() < 0.5 ? 0 : 1;
    stands[k].push({ z, m: compose(x, y - 0.2, z, r() * TAU, 0.8 + r() * 0.6) });
    n++;
  }
  kinds.forEach(({ wood, leaves }, k) => {
    for (const bin of byStretch(stands[k], 90)) {
      const ms = bin.map((b) => b.m);
      const w = instanced(wood, bark, ms);
      const l = instanced(leaves, k === 3 ? palmMat : leafMat, ms);
      w.castShadow = l.castShadow = l.receiveShadow = true;
      group.add(w, l);
    }
  });
  return group;
}

