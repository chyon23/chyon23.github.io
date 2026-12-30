// The valley: a noise-displaced terrain with a river through it, and the instanced plants that grow on it.
// Travel runs along +z, downstream, toward the open lake where the sun and moon hang.
import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { bark, bumpOf, meadow, rng, rockFace, shoreSoil, sprig } from './textures.js';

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

// ---------------------------------------------------------------- ground material
/** Blends meadow, shore and rock by height and slope in world space, with relief taken from the texture heights. */
export function groundMaterial(tex, rockOnly) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.45 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { tMeadow: { value: tex.meadow }, tSoil: { value: tex.soil }, tRock: { value: tex.rock } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp, vWn;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.0); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4; wn = mat3(instanceMatrix) * wn;
        #endif
        vWp = (modelMatrix * wp4).xyz; vWn = normalize(mat3(modelMatrix) * wn);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tMeadow, tSoil, tRock; varying vec3 vWp, vWn; float gHeight, gWet;
        vec3 gx, gy; // position derivatives, taken once so that layers which do not show can be skipped
        vec4 layer(sampler2D t, vec2 p, vec2 dx, vec2 dy) { // two scales mixed, so the tile never shows
          return mix(textureGrad(t, p, dx, dy), textureGrad(t, p.yx * 0.23 + 0.37, dx.yx * 0.23, dy.yx * 0.23), 0.42);
        }
        vec3 relief(vec3 n, float h, float k) {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1);
          vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * k;
          return normalize(abs(det) * n - g);
        }`)
      .replace('#include <map_fragment>', `
        vec3 an = abs(normalize(vWn)); float steep = ${rockOnly ? '1.0' : 'smoothstep(0.17, 0.36, 1.0 - vWn.y)'};
        gx = dFdx(vWp); gy = dFdy(vWp);
        vec4 rock = vec4(0.5);
        if (steep > 0.0) rock = (layer(tRock, vWp.zy * 0.11, gx.zy * 0.11, gy.zy * 0.11) * an.x + layer(tRock, vWp.xy * 0.11, gx.xy * 0.11, gy.xy * 0.11) * an.z)
          / (an.x + an.z + 1e-4); // steep ground only, so the top projection is not needed
        vec4 grass = vec4(0.4), soil = vec4(0.5);
        if (steep < 1.0) grass = layer(tMeadow, vWp.xz * 0.34, gx.xz * 0.34, gy.xz * 0.34);
        if (steep < 1.0 && vWp.y < 1.9) soil = layer(tSoil, vWp.xz * 0.27, gx.xz * 0.27, gy.xz * 0.27);
        float shore = 1.0 - smoothstep(0.3, 1.15, vWp.y + (soil.a - 0.5) * 0.9 + (grass.a - 0.4) * 0.5); // the taller texture wins at the seam
        vec4 g = mix(mix(grass, soil, shore), rock, clamp(steep + (rock.a - 0.5) * steep * (1.0 - steep) * 3.0, 0.0, 1.0));
        gHeight = g.a;
        gWet = (1.0 - smoothstep(0.02, 0.42, vWp.y + (g.a - 0.5) * 0.25));
        diffuseColor.rgb *= g.rgb * 1.25 * mix(1.0, 0.48, gWet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.55, gWet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = relief(normal, gHeight, 0.16 / (1.0 + length(vViewPosition) * 0.035));');
  };
  mat.customProgramCacheKey = () => `ground${rockOnly}`;
  return mat;
}

// ---------------------------------------------------------------- terrain and rocks
export function createTerrain(quality) {
  const low = quality.tier === 'low';
  const tex = { meadow: meadow(), soil: shoreSoil(), rock: rockFace() };
  const group = new THREE.Group();
  // rows and columns bunch up around the river, where the camera is
  const N = { low: 180, mid: 240, high: 320 }[quality.tier];
  const geo = new THREE.PlaneGeometry(1, 1, N, N);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2;
    const z = 190 - p.getY(i) * 560;
    const x = u * (90 + 190 * u * u) + riverX(z) * (1 - Math.abs(u));
    const detail = 0.09 * simplex.noise(x * 0.9, z * 0.9) + 0.05 * simplex.noise(x * 2.3, z * 2.3);
    p.setXYZ(i, x, groundAt(x, z) + detail, z);
  }
  geo.computeVertexNormals();
  const colours = new Float32Array(p.count * 3);
  const [lush, dry, forest, white, c] = ['#dfe8c4', '#f0dca2', '#8fa870', '#ffffff', '#000'].map((h) => new THREE.Color(h));
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const patch = 0.5 + 0.5 * simplex.noise(x * 0.04, z * 0.04);
    c.copy(lush).lerp(dry, patch * 0.7).lerp(forest, smoothstep(y, 8, 26) * 0.8).lerp(white, 1 - smoothstep(y, 0.2, 1));
    c.multiplyScalar(0.82 + 0.36 * (0.5 + 0.5 * simplex.noise(x * 0.013 + 9, z * 0.013)));
    c.toArray(colours, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const mesh = new THREE.Mesh(geo, groundMaterial(tex, false));
  mesh.receiveShadow = mesh.castShadow = true;
  mesh.renderOrder = 1; // its shader is heavy: draw it only where nothing stands in front
  group.add(mesh);

  // boulders and stones along the waterline: spheres broken up by noise
  const r = rng(303);
  const mat = groundMaterial(tex, true);
  for (let v = 0; v < 3; v++) {
    const g = new THREE.IcosahedronGeometry(1, low ? 4 : 7);
    const q = g.attributes.position;
    const d = new THREE.Vector3();
    for (let i = 0; i < q.count; i++) {
      d.fromBufferAttribute(q, i);
      const k = 1 + 0.34 * simplex.noise3d(d.x * 1.1 + v * 9, d.y * 1.1, d.z * 1.1) + 0.12 * simplex.noise3d(d.x * 3.1, d.y * 3.1 + v * 5, d.z * 3.1) + 0.035 * simplex.noise3d(d.x * 9, d.y * 9, d.z * 9);
      q.setXYZ(i, d.x * k * 1.25, Math.max(d.y * k * 0.72, -0.4), d.z * k);
    }
    const smooth = mergeVertices(g.deleteAttribute('uv').deleteAttribute('normal'));
    smooth.computeVertexNormals();
    smooth.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(smooth.attributes.position.count * 3).fill(1), 3));
    const ms = [];
    for (let i = 0; i < (low ? 40 : 95); i++) {
      const z = -60 + r() * 270;
      const side = r() < 0.5 ? -1 : 1;
      const x = riverX(z) + side * (riverHalf(z) - 2.5 + r() * 5);
      const s = 0.12 + 0.95 * r() ** 4;
      ms.push(new THREE.Matrix4().compose(new THREE.Vector3(x, groundAt(x, z) - s * 0.12, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.4, r() * TAU, (r() - 0.5) * 0.4)), new THREE.Vector3(s, s * (0.7 + r() * 0.5), s)));
    }
    const rocks = instanced(smooth, mat, ms);
    rocks.castShadow = rocks.receiveShadow = true;
    group.add(rocks);
  }
  return group;
}

// ---------------------------------------------------------------- foliage helpers
/** Plants bend in a travelling gust, and thin leaves let the sun or moon shine through them. */
export function plant(mat, uniforms, strength, glow) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uGust = uniforms.uGust;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime, uGust;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec2 root = instanceMatrix[3].xz;
        float gust = sin(uTime * 1.1 + root.x * 0.11 + root.y * 0.07) + 0.5 * sin(uTime * 2.7 + root.x * 0.4 - root.y * 0.3);
        float bend = position.y * position.y * ${strength.toFixed(5)} * uGust;
        transformed.x += gust * bend;
        transformed.z += 0.6 * gust * bend;`);
    if (glow) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float through = pow(max(dot(-geometryViewDir, directionalLights[0].direction), 0.0), 5.0);
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * (0.03 + ${glow.toFixed(3)} * through);
        #endif`);
    }
  };
  mat.customProgramCacheKey = () => `plant${strength}|${glow}`; // three.js compares hook source text, which is the same for all plants
  return mat;
}

export function instanced(geo, mat, matrices, colours) {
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

export function grassTuft(r, blades, width = 1) {
  const pos = [];
  const col = [];
  for (let b = 0; b < blades; b++) {
    const a = r() * TAU;
    const [ox, oz] = [Math.cos(a * 3) * r() * 0.42, Math.sin(a * 3) * r() * 0.42];
    const h = 0.32 + r() * 0.62;
    const lean = 0.08 + r() * r() * 0.75;
    const w = (0.014 + r() * 0.014) * width;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const at = (t, side) => [ox + dx * lean * t * t - dz * w * side * (1 - t * t), h * t * (1 - lean * 0.28 * t), oz + dz * lean * t * t + dx * w * side * (1 - t * t)];
    const tone = 0.75 + r() * 0.5;
    const dry = r() < 0.16 ? 1 : 0;
    const shade = (t) => { const k = tone * (0.2 + 1.0 * t); return [k * (1 + dry * 0.75), k * (1 + dry * 0.2), k * (1 - dry * 0.1)]; }; // dark at the root, where neighbours block the sky
    for (const [t0, t1] of width > 1 ? [[0, 0.5], [0.5, 1]] : [[0, 0.4], [0.4, 0.75], [0.75, 1]]) {
      const quad = t1 === 1 ? [[t0, -1], [t0, 1], [t1, 0]] : [[t0, -1], [t0, 1], [t1, 1], [t0, -1], [t1, 1], [t1, -1]];
      for (const [t, s] of quad) { pos.push(...at(t, s)); col.push(...shade(t)); }
    }
  }
  return plantGeometry(pos, col);
}

/** Kash, the white grass of Bengal's river banks: every plume is a spine with fine silky hairs. */
export function kashPlume(r) {
  const pos = [];
  const col = [];
  const tri = (a, b, c, k0, k1) => { pos.push(...a, ...b, ...c); col.push(...k0, ...k0, ...k1); };
  for (let s = 0; s < 6; s++) {
    const a = r() * TAU;
    const lean = 0.3 + r() * 0.6;
    const h = 1.35 + r() * 0.75;
    const [ox, oz] = [(r() - 0.5) * 0.3, (r() - 0.5) * 0.3];
    const at = (t, o = 0) => [ox + Math.cos(a) * lean * t * t * t - Math.sin(a) * o, h * t * (1 - 0.1 * t * lean), oz + Math.sin(a) * lean * t * t * t + Math.cos(a) * o];
    for (const [t0, t1] of [[0, 0.4], [0.4, 0.74]]) {
      tri(at(t0, -0.008), at(t0, 0.008), at(t1, 0.006), [0.3, 0.34, 0.14], [0.42, 0.42, 0.22]);
      tri(at(t0, -0.008), at(t1, 0.006), at(t1, -0.006), [0.3, 0.34, 0.14], [0.42, 0.42, 0.22]);
    }
    for (let k = 0; k < 34; k++) {
      const t = 0.7 + (k / 34) * 0.32;
      const root = at(t);
      const b = r() * TAU;
      const reach = 0.105 * Math.sin(Math.PI * (0.18 + 0.78 * (k / 34))) * (0.7 + r() * 0.6);
      const tip = [root[0] + Math.cos(b) * reach + Math.cos(a) * 0.05, root[1] + 0.13 + r() * 0.05, root[2] + Math.sin(b) * reach + Math.sin(a) * 0.05];
      tri([root[0] - 0.011, root[1], root[2]], [root[0] + 0.011, root[1] + 0.02, root[2] + 0.006], tip, [0.3, 0.23, 0.17], [0.52, 0.46, 0.38]);
    }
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

/** A broadleaf tree grown by recursion: tapered, crooked branches carrying cards of real-looking leaves. */
export function growTree(seed, { spread = 0.55, lift = 0.16, card = 1.5, levels = 4, tilt = 1.7 } = {}) {
  const r = rng(seed);
  const wood = [];
  const tips = [];
  const up = new THREE.Vector3(0, 1, 0);
  (function branch(from, dir, len, rad, depth) {
    // every limb is bent once in the middle, so nothing runs ruler-straight
    const bent = dir.clone().add(new THREE.Vector3(r() - 0.5, (r() - 0.4) * 0.5, r() - 0.5).multiplyScalar(0.34)).normalize();
    const midp = from.clone().addScaledVector(dir, len * 0.5);
    const to = midp.clone().addScaledVector(bent, len * 0.5);
    for (const [a, b, d, r0, r1] of [[from, midp, dir, rad * (depth === levels ? 1.35 : 1), rad * 0.84], [midp, to, bent, rad * 0.84, rad * 0.66]]) {
      const l = a.distanceTo(b);
      const g = new THREE.CylinderGeometry(r1, r0, l * 1.05, depth > 2 ? 10 : depth > 0 ? 6 : 4, 1, true);
      g.translate(0, l / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d));
      g.translate(a.x, a.y, a.z);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(r0 * 7)), uv.getY(i) * l * 0.6);
      wood.push(g);
    }
    if (depth <= 1) tips.push(to, midp);
    if (depth === 0) return;
    const kids = depth >= levels - 1 ? 3 : 2 + (r() < 0.5 ? 1 : 0);
    const spin = r() * TAU;
    for (let k = 0; k < kids; k++) {
      const a = spin + (k / kids) * TAU + (r() - 0.5) * 0.8;
      const open = spread * (0.7 + r() * 0.7);
      const d = bent.clone().multiplyScalar(Math.cos(open)).addScaledVector(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), Math.sin(open)).add(new THREE.Vector3(0, lift, 0)).normalize();
      branch(to, d, len * (0.66 + r() * 0.2), rad * 0.6, depth - 1);
    }
  })(new THREE.Vector3(), new THREE.Vector3((r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2).normalize(), 2.3, 0.27, levels);

  const centre = tips.reduce((a, t) => a.add(t), new THREE.Vector3()).divideScalar(tips.length);
  const reach = Math.max(...tips.map((t) => t.distanceTo(centre)));
  const cards = [];
  for (const t of tips) {
    for (let i = 0; i < 2; i++) {
      const s = card * (0.75 + r() * 0.5);
      const g = new THREE.PlaneGeometry(s, s);
      g.rotateX(-Math.PI / 2 + (r() - 0.5) * tilt); // leaves mostly face the sky
      g.rotateY(r() * TAU);
      g.rotateZ((r() - 0.5) * 1.1);
      const o = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.7, r() - 0.5).multiplyScalar(card * 0.6).add(t);
      g.translate(o.x, o.y, o.z);
      const [p, n] = [g.attributes.position, g.attributes.normal];
      const col = [];
      const v = new THREE.Vector3();
      for (let k = 0; k < 4; k++) {
        v.fromBufferAttribute(p, k).sub(centre);
        const depth = Math.min(v.length() / reach, 1.15);
        const lightAbove = 0.5 + 0.5 * Math.min(Math.max(v.y / reach + 0.35, 0), 1);
        const ao = (0.3 + 0.7 * depth * depth) * lightAbove; // the inside and underside of a crown are dark
        col.push(ao, ao, ao);
        v.add(new THREE.Vector3(0, reach * 0.25, 0)).normalize();
        n.setXYZ(k, v.x, v.y, v.z); // the crown shades as one rounded mass
      }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      cards.push(g);
    }
  }
  return { wood: mergeGeometries(wood), leaves: mergeGeometries(cards) };
}

/** A coconut palm: curved trunk and arching fronds made of combed leaflets. */
export function growPalm(seed, round = false) { // round: a full coconut crown, for views from the side
  const r = rng(seed);
  const trunk = new THREE.CylinderGeometry(0.12, 0.2, 6.4, 10, 34, true);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i) + 3.2;
    const ring = 1 + 0.07 * Math.max(Math.sin(y * 16), 0) + 0.5 * Math.max(0.5 - y, 0); // leaf scars, swollen foot
    tp.setXYZ(i, tp.getX(i) * ring + 0.036 * y * y, y, tp.getZ(i) * ring);
  }
  trunk.computeVertexNormals();
  const top = new THREE.Vector3(0.036 * 6.4 ** 2, 6.4, 0);
  const fronds = [];
  for (let k = 0; k < 20; k++) {
    const pos = [];
    const col = [];
    const tone = 0.7 + r() * 0.5;
    const rib = (t) => [3.3 * t * (1 - 0.18 * t), 0.9 * t - 2.1 * t * t];
    for (let i = 0; i < 30; i++) {
      const t = (i + 0.6) / 30;
      const [z0, y0] = rib(t);
      const [z1, y1] = rib(Math.min(t + 0.034, 1.02));
      const [z2, y2] = rib(Math.max(t - 0.05, 0));
      const len = 0.95 * Math.sin(Math.PI * (0.12 + 0.82 * t)) + 0.12;
      for (const s of [-1, 1]) {
        const droop = 0.3 + r() * 0.35;
        const mx = s * len * 0.5;
        pos.push(0, y0, z0, 0, y1, z1, mx, y0 - len * droop * 0.3, z0 + len * 0.33 + 0.03, 0, y0, z0, mx, y0 - len * droop * 0.3, z0 + len * 0.33 + 0.03, s * len, y0 - len * droop, z0 + len * 0.55);
        const [a, b, e] = [0.5 * tone, 0.8 * tone, 1.15 * tone];
        col.push(a, a, a, a, a, a, b, b, b, a, a, a, b, b, b, e * 1.25, e, e * 0.6);
      }
      pos.push(-0.03, y2, z2, 0.03, y2, z2, 0, y1, z1);
      col.push(1.3, 1.1, 0.6, 1.3, 1.1, 0.6, 1.3, 1.1, 0.6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const young = k % 3 === 0;
    const s = young ? 0.75 : 0.9 + r() * 0.2;
    g.applyMatrix4(new THREE.Matrix4().compose(top, new THREE.Quaternion().setFromEuler(new THREE.Euler(round ? -1.35 + 1.75 * (k / 19) + (r() - 0.5) * 0.25 : young ? -0.75 : -0.1 + r() * 0.35, k * 2.4, 0, 'YXZ')), new THREE.Vector3(s, s, s)));
    fronds.push(g);
  }
  return { wood: trunk, leaves: mergeGeometries(fronds) };
}

/** Photograph each tree once into a strip of pictures; the far forest is thousands of these on crossed cards. */
export function photographTrees(renderer, kinds, mats) {
  const size = 512;
  const rt = new THREE.WebGLRenderTarget(size * kinds.length, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const cam = new THREE.OrthographicCamera(-5.2, 5.2, 10.2, -0.2, 0.1, 60);
  cam.position.set(0, 0, 25);
  const old = [renderer.toneMapping, renderer.getClearAlpha(), renderer.autoClear];
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt);
  renderer.setClearAlpha(0);
  renderer.clear();
  renderer.autoClear = false;
  kinds.forEach(({ wood, leaves }, k) => {
    const sc = new THREE.Scene();
    const flat = (m) => new THREE.MeshBasicMaterial({ map: m.map, alphaMap: m.alphaMap, alphaTest: m.alphaTest, color: m.color, vertexColors: m.vertexColors, side: THREE.DoubleSide });
    sc.add(new THREE.Mesh(wood, flat(mats[k][0])), new THREE.Mesh(leaves, flat(mats[k][1])));
    rt.viewport.set(k * size, 0, size, size);
    renderer.setRenderTarget(rt);
    renderer.render(sc, cam);
  });
  renderer.setRenderTarget(null);
  [renderer.toneMapping, , renderer.autoClear] = old;
  renderer.setClearAlpha(old[1]);
  return rt.texture;
}

export function farCard(k, n) {
  const quads = [0, Math.PI / 2].map((yaw) => {
    const g = new THREE.PlaneGeometry(10.4, 10.4);
    g.translate(0, 5, 0);
    g.rotateY(yaw);
    return g;
  });
  const g = mergeGeometries(quads);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (k + 0.004 + uv.getX(i) * 0.992) / n);
  const nor = g.attributes.normal;
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);
  return g;
}

/** Everything that grows. `clear(x, z, radius)` returns true where a camera or building needs open space. */
export function createFoliage(renderer, quality, uniforms, clear) {
  const r = rng(77);
  const group = new THREE.Group();
  const count = { low: [7000, 420, 46, 900], mid: [14000, 600, 80, 5000], high: [46000, 2200, 150, 11000] }[quality.tier];
  const spot = (z0, z1, near, far, bias) => {
    const z = z0 + r() * (z1 - z0);
    const side = r() < 0.5 ? -1 : 1;
    return [riverX(z) + side * (riverHalf(z) + near + (far - near) * r() ** bias), z];
  };
  const c = new THREE.Color();

  // grass: drawn on layer 1 so the river's mirror pass skips it
  const tufts = [];
  for (let i = 0; i < count[0] * 1.7 && tufts.length < count[0]; i++) {
    const [x, z] = spot(-75, 205, -3, 44, 2.1);
    const y = groundAt(x, z);
    const patch = 0.5 + 0.5 * simplex.noise(x * 0.05, z * 0.05);
    if (y < 0.34 || slopeAt(x, z) > 0.9 || r() > 0.35 + patch) continue; // thick in some places, thin in others
    c.setHSL(0.18 + 0.075 * patch + r() * 0.025, 0.5 + r() * 0.12, 0.11 + r() * 0.06);
    tufts.push({ x, z, near: Math.abs(x - riverX(z)) - riverHalf(z) < 9, m: compose(x, y - 0.04, z, r() * TAU, 0.8 + r() * 0.6, 0.6 + patch * 0.7 + r() * 0.5), c: c.clone() });
  }
  const grassMat = plant(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), uniforms, 0.11, 0.55);
  // full tufts beside the water, where the camera passes; fewer, wider blades behind them
  const [full, sparse] = [grassTuft(r, quality.tier === 'low' ? 8 : 13), grassTuft(r, 5, 2)];
  const lawns = [];
  for (const near of [true, false]) for (const side of [-1, 1]) for (const bin of byStretch(tufts.filter((t) => t.near === near && (t.x > riverX(t.z)) === (side > 0)), 20)) {
    const g = instanced(near ? full : sparse, grassMat, bin.map((b) => b.m), bin.map((b) => b.c));
    g.receiveShadow = true;
    g.layers.set(1);
    group.add(g);
    if (near) lawns.push(g);
  }

  const kash = [];
  for (let i = 0; i < count[1] * 4 && kash.length < count[1]; i++) {
    const [x, z] = spot(-60, 200, -2, 9, 1.3);
    const y = groundAt(x, z);
    if (y < 0.12 || y > 3 || simplex.noise(x * 0.07 + 30, z * 0.07) < 0 || clear(x, z)) continue; // it grows in stands
    kash.push({ z, m: compose(x, y - 0.05, z, r() * TAU, 0.8 + r() * 0.5) });
  }
  const kashMat = plant(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), uniforms, 0.035, 0.8);
  const kashGeo = kashPlume(r);
  for (const bin of byStretch(kash)) {
    const k = instanced(kashGeo, kashMat, bin.map((b) => b.m));
    k.receiveShadow = true;
    if (quality.tier !== 'high') k.layers.set(1); // the mirror redraw is the most expensive part of a frame
    group.add(k);
  }

  // rain tree, mango, krishnachura in flower, coconut palm
  const kinds = [growTree(5), growTree(19, { spread: 0.46, lift: 0.26, card: 1.35 }), growTree(31, { spread: 0.72, lift: 0.04, card: 1.55 }), growPalm(8)];
  const barkMap = bark();
  const barkMat = plant(new THREE.MeshStandardMaterial({ map: barkMap, bumpMap: bumpOf(barkMap), bumpScale: 2.2, roughness: 0.95 }), uniforms, 0.0014, 0);
  const leaf = (o, card) => plant(new THREE.MeshLambertMaterial({ ...card, alphaTest: 0.45, vertexColors: true, side: THREE.DoubleSide }), uniforms, 0.0014, o);
  const mats = [
    [barkMat, leaf(0.4, sprig(1, { hue: 88 }))],
    [barkMat, leaf(0.4, sprig(2, { hue: 102, narrow: 0.26 }))],
    [barkMat, leaf(0.45, sprig(3, { hue: 92, flower: true }))],
    [barkMat, plant(new THREE.MeshLambertMaterial({ color: 0x5b7a35, vertexColors: true, side: THREE.DoubleSide }), uniforms, 0.0014, 0.6)],
  ];
  const stands = kinds.map(() => []);
  for (let i = 0, n = 0; i < count[2] * 8 && n < count[2]; i++) {
    const [x, z] = spot(-50, 200, 4, 62, 1.4);
    const y = groundAt(x, z);
    if (y < 0.7 || slopeAt(x, z) > 0.75 || clear(x, z, 12)) continue;
    const nearWater = Math.abs(x - riverX(z)) - riverHalf(z) < 16;
    const k = nearWater && r() < 0.42 ? 3 : r() < 0.18 ? 2 : r() < 0.5 ? 0 : 1;
    stands[k].push({ x, z, m: compose(x, y - 0.15, z, r() * TAU, 0.75 + r() * 0.65) });
    n++;
  }

  // the forest that climbs the hills
  const picture = photographTrees(renderer, kinds, mats);
  const farMat = new THREE.MeshLambertMaterial({ map: picture, alphaTest: 0.35, side: THREE.DoubleSide });
  const far = kinds.map(() => [[], []]);
  for (let i = 0, n = 0; i < count[3] * 4 && n < count[3]; i++) {
    const z = -70 + r() * 420;
    const side = r() < 0.5 ? -1 : 1;
    const x = riverX(z) + side * (riverHalf(z) + 34 + 150 * r() ** 1.2);
    const y = groundAt(x, z);
    if (y < 0.8 || slopeAt(x, z) > 1.25 || simplex.noise(x * 0.02, z * 0.02) < -0.35) continue;
    const k = r() < 0.05 ? 2 : r() < 0.1 ? 3 : r() < 0.5 ? 0 : 1;
    far[k][0].push(compose(x, y - 0.2, z, r() * TAU, 0.3 + r() * r() * 0.55));
    c.setHSL(0.2 + r() * 0.08, 0.18, 0.72 + r() * 0.26);
    far[k][1].push(c.clone());
    n++;
  }
  far.forEach(([ms, cs], k) => { if (ms.length) group.add(instanced(farCard(k, kinds.length), farMat, ms, cs)); });

  // riverside trees: real branches and leaves nearby, their photograph in the distance, nothing outside the view
  const groves = kinds.map(({ wood, leaves }, k) => {
    const ms = stands[k].map((t) => t.m);
    const meshes = [instanced(wood, mats[k][0], ms), instanced(leaves, mats[k][1], ms), instanced(farCard(k, kinds.length), farMat, ms)];
    for (const m of meshes) m.frustumCulled = false; // culled tree by tree below
    meshes[0].castShadow = meshes[1].castShadow = meshes[0].receiveShadow = true; // crowns carry their own shading, flat leaf cards would shadow themselves blue
    group.add(...meshes);
    return meshes;
  });
  const reach = { low: 60, mid: 85, high: 160 }[quality.tier];
  const seen = { at: new THREE.Vector3(Infinity), dir: new THREE.Vector3(), fov: 0 };
  const dir = new THREE.Vector3();
  const update = (camera) => {
    camera.getWorldDirection(dir);
    const spread = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    if (seen.at.distanceToSquared(camera.position) < 0.25 && seen.dir.dot(dir) > 0.9998 && seen.fov === spread) return;
    seen.at.copy(camera.position);
    seen.dir.copy(dir);
    seen.fov = spread;
    const flat = Math.hypot(dir.x, dir.z) || 1;
    const [fx, fz] = [dir.x / flat, dir.z / flat];
    groves.forEach(([wood, leaves, card], k) => {
      let [n, f] = [0, 0];
      for (const t of stands[k]) {
        const [dx, dz] = [t.x - camera.position.x, t.z - camera.position.z];
        const d = Math.hypot(dx, dz);
        const ahead = dx * fx + dz * fz;
        // sideways only: a crown above the picture still shows in the river; the margin keeps long shadows
        if (d > 25 && (ahead < 0 || Math.abs(dz * fx - dx * fz) > ahead * spread + 16)) continue;
        if (d < reach) { wood.setMatrixAt(n, t.m); leaves.setMatrixAt(n++, t.m); } else card.setMatrixAt(f++, t.m);
      }
      wood.count = leaves.count = n;
      card.count = f;
      for (const m of [wood, leaves, card]) m.instanceMatrix.needsUpdate = true;
    });
    for (const g of lawns) g.geometry = g.boundingSphere.center.distanceTo(camera.position) > 45 ? sparse : full;
  };
  return { group, update };
}
