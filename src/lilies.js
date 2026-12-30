// A year of water lilies: one leaf per day going downstream, a glowing flower on every day with contributions.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bumpOf, lilyLeaf, rng } from './textures.js';
import { riverX } from './valley.js';
import { WAVE_GLSL } from './water.js';

const ROW = 2.5; // one week downstream
const COL = 2.7; // one weekday across

export const lilyPosition = (week, weekday) => {
  const z = 4 + week * ROW;
  return [riverX(z) + (weekday - 3) * COL, z];
};

function padGeometry() {
  const g = new THREE.RingGeometry(0.02, 1, 52, 4, 0.1, Math.PI * 2 - 0.2); // the notch of a lily leaf
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const rad = Math.hypot(x, z);
    const a = Math.atan2(z, x);
    const edge = THREE.MathUtils.smoothstep(rad, 0.72, 1);
    const wavy = 1 + 0.022 * edge * Math.sin(a * 13);
    p.setXYZ(i, x * wavy, 0.012 * Math.cos(rad * 5) + edge * (0.055 + 0.03 * Math.sin(a * 7 + 1) + 0.02 * Math.sin(a * 17)), z * wavy);
  }
  g.computeVertexNormals();
  return g;
}

/** Shapla: rings of curved petals around a golden heart. */
function flowerGeometry() {
  const parts = [];
  const rings = [[10, 1.0, 0.26], [10, 0.93, 0.56], [8, 0.8, 0.86], [6, 0.62, 1.16]]; // petals, length, how far they stand up
  const [base, mid, tip, c] = ['#fff1ea', '#ff9dbd', '#e23a6e', '#000'].map((h) => new THREE.Color(h));
  rings.forEach(([n, len, lift], ring) => {
    for (let k = 0; k < n; k++) {
      const g = new THREE.PlaneGeometry(1, 1, 8, 12);
      const p = g.attributes.position;
      const col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const t = p.getY(i) + 0.5; // 0 at the heart, 1 at the tip
        const u = p.getX(i) * 2;
        const w = 0.21 * len * Math.sin(Math.PI * Math.min(0.12 + t * 0.88, 1)) ** 0.7;
        const a = lift * (0.4 + 0.8 * t) + 0.05 * Math.sin(k * 2.4 + ring);
        p.setXYZ(i, u * w, len * t * Math.sin(a) + 0.34 * u * u * w + 0.05, len * t * Math.cos(a) + 0.06);
        c.copy(base).lerp(mid, THREE.MathUtils.smoothstep(t, 0.1, 0.6)).lerp(tip, THREE.MathUtils.smoothstep(t, 0.6, 1) * 0.8);
        c.multiplyScalar((0.93 + 0.07 * Math.cos(u * 19)) * (0.62 + 0.38 * THREE.MathUtils.smoothstep(t, 0, 0.45))); // fine veins, shade between petals
        c.toArray(col, i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.rotateY(((k + ring * 0.5) / n) * Math.PI * 2);
      parts.push(g);
    }
  });
  const paintAll = (geo, hex) => {
    const a = new THREE.Color(hex).toArray();
    geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: geo.attributes.position.count }, () => a).flat(), 3));
    parts.push(geo);
  };
  const heart = new THREE.SphereGeometry(0.1, 12, 8);
  heart.translate(0, 0.13, 0);
  paintAll(heart, '#d98a1a');
  for (let k = 0; k < 34; k++) { // stamens
    const s = new THREE.ConeGeometry(0.014, 0.2 + (k % 3) * 0.035, 4);
    s.translate(0, 0.1, 0);
    s.rotateX(0.35 + (k % 4) * 0.2);
    s.rotateY(k * 2.4);
    s.translate(Math.sin(k * 2.4) * 0.07, 0.1, Math.cos(k * 2.4) * 0.07);
    paintAll(s, k % 2 ? '#ffc53d' : '#f2a51f');
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
}

/** Instances ride the same waves as the water surface. */
const float = (uniforms, extra) => (shader) => {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nuniform float uTime;\n${WAVE_GLSL}\n${extra ? 'attribute float aGlow; varying float vGlow; varying float vRad;' : ''}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.y += wave(instanceMatrix[3].xz, uTime) / length(instanceMatrix[1].xyz);
      ${extra ? 'vGlow = aGlow; vRad = length(position.xz);' : ''}`);
  if (extra) {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight, uTime; varying float vGlow, vRad;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float breathe = 0.9 + 0.1 * sin(uTime * 0.8 + vGlow * 20.0);
        totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1.0, 0.62, 0.3) * 2.4, vec3(1.0, 0.45, 0.62) * 0.5, smoothstep(0.0, 0.75, vRad)) * vGlow * uNight * breathe;`);
  }
};

export function createLilies(days, uniforms) {
  const r = rng(23);
  const peak = Math.max(1, ...days.map((d) => d[1]));
  const pads = [];
  const flowers = [];
  let busiest = null;
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  days.forEach(([iso, n], i) => {
    const [x0, z0] = lilyPosition(Math.floor(i / 7), i % 7);
    const x = x0 + (r() - 0.5) * 0.7;
    const z = z0 + (r() - 0.5) * 0.6;
    const s = 0.62 + r() * 0.38;
    pads.push([new THREE.Matrix4().compose(new THREE.Vector3(x, 0.1, z), q.setFromAxisAngle(up, r() * 6.28), new THREE.Vector3(s, s, s)), c.setHSL(0.16 + r() * 0.12, 0.3, 0.55 + r() * 0.22).clone()]);
    if (!n) return;
    const f = 0.62 + 1.25 * Math.sqrt(n / peak);
    flowers.push([new THREE.Matrix4().compose(new THREE.Vector3(x, 0.15, z), q.setFromAxisAngle(up, r() * 6.28), new THREE.Vector3(f, f, f)), 0.55 + 0.45 * Math.sqrt(n / peak)]);
    if (n === peak) busiest = { x, z, size: f, iso, n };
  });
  const group = new THREE.Group();
  const leafMap = lilyLeaf();
  const padMat = new THREE.MeshPhysicalMaterial({ map: leafMap, bumpMap: bumpOf(leafMap), bumpScale: 2.5, roughness: 0.72, clearcoat: 0.08, clearcoatRoughness: 0.4, envMapIntensity: 0.5, side: THREE.DoubleSide });
  padMat.onBeforeCompile = float(uniforms, false);
  const padMesh = new THREE.InstancedMesh(padGeometry(), padMat, pads.length);
  pads.forEach(([m, col], i) => { padMesh.setMatrixAt(i, m); padMesh.setColorAt(i, col); });

  const flowerGeo = flowerGeometry();
  flowerGeo.setAttribute('aGlow', new THREE.InstancedBufferAttribute(new Float32Array(flowers.map((f) => f[1])), 1));
  const petalMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.6, sheen: 0.4, sheenColor: 0xffd5e0, envMapIntensity: 0.6, side: THREE.DoubleSide });
  petalMat.onBeforeCompile = float(uniforms, true);
  const flowerMesh = new THREE.InstancedMesh(flowerGeo, petalMat, flowers.length);
  flowers.forEach(([m], i) => flowerMesh.setMatrixAt(i, m));
  padMesh.receiveShadow = flowerMesh.castShadow = flowerMesh.receiveShadow = true;
  group.add(padMesh, flowerMesh);
  return { group, busiest };
}
