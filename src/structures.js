// Procedural buildings and the boat: stilt houses with thatched roofs, jetties, lanterns and a nouka.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundAt, riverHalf, riverX } from './valley.js';
import { bumpOf, rng, straw, weave, woodGrain } from './textures.js';
import { waveAt } from './water.js';

const surfaceMaterial = (map, color, bumpScale, more) => new THREE.MeshStandardMaterial({ map, bumpMap: bumpOf(map), bumpScale, color, roughness: 0.85, envMapIntensity: 0.6, ...more });
const grain = woodGrain();
const wood = surfaceMaterial(grain, 0xb39a80, 1.6);
const darkWood = surfaceMaterial(grain, 0x7a5d49, 1.6, { roughness: 0.72 });
const thatch = surfaceMaterial(straw(), 0xe2c48e, 3, { roughness: 1, side: THREE.DoubleSide });
const mat = surfaceMaterial(weave(), 0xd8bd92, 2.2, { roughness: 0.9, side: THREE.DoubleSide }); // woven bamboo walls
const lampGlass = new THREE.MeshBasicMaterial({ toneMapped: false });
const lampShell = new THREE.MeshPhysicalMaterial({ color: 0xffe2b8, roughness: 0.06, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
const clay = new THREE.MeshStandardMaterial({ color: 0x9a4a2c, roughness: 0.8 });
const iron = new THREE.MeshStandardMaterial({ color: 0x3a342f, roughness: 0.45, metalness: 0.8 });
const windowGlow = new THREE.MeshBasicMaterial({ toneMapped: false });

// a soft cone of lit air under each lantern, denser near the flame
const cone = new THREE.ShaderMaterial({
  uniforms: { uNight: { value: 0 }, uTime: { value: 0 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `varying float vT; varying vec3 vN, vV; varying vec3 vW;
    void main() { vT = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
      vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uNight, uTime; varying float vT; varying vec3 vN, vV; varying vec3 vW;
    void main() { float rim = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
      float dust = 0.8 + 0.2 * sin(vW.x * 3.0 + uTime * 0.6) * sin(vW.y * 4.0 - uTime * 0.4 + vW.z * 2.0);
      gl_FragColor = vec4(vec3(1.0, 0.66, 0.32) * rim * vT * vT * dust * uNight * 0.38, 1.0); }`,
});
const coneGeo = new THREE.CylinderGeometry(0.1, 1.5, 2.6, 24, 1, true);
coneGeo.translate(0, -1.3, 0);

/** Texture runs along the longest side of every face, at the same scale on every piece of timber. */
function box(w, h, d, x, y, z, m = wood) {
  const g = new THREE.BoxGeometry(w, h, d);
  const [pos, nor, uv] = [g.attributes.position, g.attributes.normal, g.attributes.uv];
  const size = [w, h, d];
  const shift = Math.abs(Math.sin(x * 12.9 + y * 7.3 + z * 4.1)) * 5; // no two planks show the same grain
  const scale = m === mat ? 0.9 : 1.1;
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const n = [nor.getX(i), nor.getY(i), nor.getZ(i)].findIndex((v) => Math.abs(v) > 0.5);
    const [a, b] = [0, 1, 2].filter((k) => k !== n).sort((i1, i2) => size[i1] - size[i2]);
    uv.setXY(i, p[a] * scale * (m === mat ? 1 : 2) + shift, p[b] * scale * (m === mat ? 1 : 0.5) + shift);
  }
  const b = new THREE.Mesh(g, m);
  b.position.set(x, y, z);
  b.castShadow = b.receiveShadow = true;
  return b;
}

/** Round bamboo or timber pole between two points. */
function pole(a, b, rad, m = darkWood) {
  const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const len = from.distanceTo(to);
  const g = new THREE.CylinderGeometry(rad * 0.88, rad, len, 10, 1);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 0.5 + a[0]);
  const c = new THREE.Mesh(g, m);
  c.position.copy(from).add(to).multiplyScalar(0.5);
  c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
  c.castShadow = c.receiveShadow = true;
  return c;
}

/** A hurricane lamp: flame, glass, cage, cap and handle. */
function lantern(x, y, z, volume = true) {
  const g = new THREE.Group();
  const flame = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.12, 4, 10), lampGlass);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.34, 16, 1, true), lampShell);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.13, 16), iron);
  cap.position.y = 0.23;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.07, 16), iron);
  base.position.y = -0.2;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 6, 18, Math.PI), iron);
  handle.position.y = 0.27;
  g.add(flame, glass, cap, base, handle);
  for (let k = 0; k < 4; k++) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.4, 5), iron);
    bar.position.set(Math.cos(k * 1.571 + 0.4) * 0.155, 0, Math.sin(k * 1.571 + 0.4) * 0.155);
    g.add(bar);
  }
  if (volume) g.add(new THREE.Mesh(coneGeo, cone));
  g.position.set(x, y, z);
  return g;
}

/** Hipped thatch laid in overlapping courses, each ending in a ragged fringe of straw. */
function roof(w, d, h, r) {
  const parts = [];
  const seg = 96;
  const at = (t, a, puff) => { // t: 0 ridge, 1 eave
    const sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.75; // round toward square
    const rad = (0.1 + 0.9 * t) * sq + puff;
    return [Math.cos(a) * rad * w * 0.5 + Math.cos(a) * 0.2 * w * (1 - t), h * (1 - t ** 0.85) + puff * 0.8, Math.sin(a) * rad * d * 0.5];
  };
  const courses = 6;
  for (let c = 0; c < courses; c++) {
    const [t0, t1] = [Math.max(c / courses - 0.06, 0), (c + 1) / courses + 0.02];
    const [pos, uv, idx] = [[], [], []];
    const rows = 4;
    const jag = Array.from({ length: seg + 1 }, () => r());
    jag[seg] = jag[0];
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const f = j / rows;
        const t = t0 + (t1 - t0) * f + (j === rows ? jag[i] * 0.035 : 0);
        pos.push(...at(t, a, 0.012 + 0.03 * f + 0.008 * Math.sin(a * 23 + c * 2) * f));
        uv.push((i / seg) * 9 + c * 0.37, 1 - f * 0.55 + c * 0.21);
        if (j < rows && i < seg) { const k = j * (seg + 1) + i; idx.push(k, k + 1, k + seg + 1, k + 1, k + seg + 2, k + seg + 1); }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    parts.push(g.toNonIndexed());
  }
  const [pos, uv] = [[], []]; // loose straws hanging from the eave
  for (let i = 0; i < 1100; i++) {
    const a = r() * Math.PI * 2;
    const [x, y, z] = at(1, a, 0.02 + r() * 0.03);
    const l = 0.14 + r() * 0.24;
    const [ox, oz] = [-Math.sin(a) * 0.02, Math.cos(a) * 0.02];
    pos.push(x - ox, y + 0.06, z - oz, x + ox, y + 0.06, z + oz, x + (r() - 0.5) * 0.1, y - l, z + (r() - 0.5) * 0.1);
    const u = r();
    uv.push(u, 0.4, u + 0.02, 0.4, u, 0);
  }
  const fringe = new THREE.BufferGeometry();
  fringe.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  fringe.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  fringe.computeVertexNormals();
  parts.push(fringe);
  const m = new THREE.Mesh(mergeGeometries(parts), thatch);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function waterJar(x, y, z, s = 1) {
  const profile = [[0, 0], [0.12, 0.01], [0.22, 0.1], [0.24, 0.2], [0.17, 0.31], [0.09, 0.36], [0.12, 0.41], [0.1, 0.4]].map((p) => new THREE.Vector2(...p));
  const j = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), clay);
  j.position.set(x, y, z);
  j.scale.setScalar(s);
  j.castShadow = j.receiveShadow = true;
  return j;
}

export function house(r) {
  const g = new THREE.Group();
  const floor = 1.5;
  for (let i = 0; i < 16; i++) g.add(box(0.385, 0.07, 5.2 + r() * 0.12, -3 + i * 0.4, floor + 0.05 + r() * 0.012, 0, wood)); // floorboards
  for (const z of [-2.3, 0, 2.3]) g.add(box(6.4, 0.16, 0.14, 0, floor - 0.08, z, darkWood));
  for (const x of [-2.9, 0, 2.9]) for (const z of [-2.3, 2.3]) g.add(pole([x + (r() - 0.5) * 0.1, floor - 5.4, z], [x, floor + 2.75, z], 0.11));
  for (const z of [-2.3, 2.3]) for (const x of [-2.9, 0]) g.add(pole([x, floor - 1.35, z], [x + 2.9, floor - 0.15, z], 0.045));
  g.add(box(4.2, 2.1, 0.06, -0.7, floor + 1.14, 1.9, mat), box(4.2, 2.1, 0.06, -0.7, floor + 1.14, -1.2, mat), box(0.06, 2.1, 3.2, -2.8, floor + 1.14, 0.35, mat), box(0.06, 2.1, 3.2, 1.4, floor + 1.14, 0.35, mat));
  for (const x of [-2.8, -0.7, 1.4]) for (const z of [-1.24, 1.94]) g.add(pole([x, floor, z], [x, floor + 2.3, z], 0.055));
  for (const y of [0.12, 2.16]) g.add(pole([-2.85, floor + y, -1.25], [1.45, floor + y, -1.25], 0.04), pole([1.45, floor + y, -1.25], [1.45, floor + y, 1.95], 0.04), pole([-2.85, floor + y, -1.25], [-2.85, floor + y, 1.95], 0.04));
  for (const x of [-1.8, 0.4]) { // lit shutters facing upstream
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.95), windowGlow);
    pane.rotation.y = Math.PI;
    pane.position.set(x, floor + 1.25, -1.27);
    g.add(pane);
    for (const o of [-0.22, 0, 0.22]) g.add(box(0.035, 0.95, 0.03, x + o, floor + 1.25, -1.29, darkWood));
    g.add(box(1.0, 0.06, 0.06, x, floor + 0.75, -1.29, darkWood), box(1.0, 0.06, 0.06, x, floor + 1.75, -1.29, darkWood));
  }
  for (const y of [0.45, 0.85]) g.add(pole([-3.1, floor + y, -2.45], [3.1, floor + y, -2.45], 0.035), pole([3.05, floor + y, -2.4], [3.05, floor + y, 2.4], 0.035));
  for (let i = 0; i < 11; i++) g.add(pole([-2.6 + i * 0.52, floor, -2.45], [-2.6 + i * 0.52, floor + 0.86, -2.45], 0.022));
  for (let i = 0; i < 6; i++) g.add(box(0.8, 0.05, 0.24, 2.2, floor - 0.1 - i * 0.28, -2.75 - i * 0.2, wood)); // steps to the water
  for (const x of [1.82, 2.58]) g.add(pole([x, floor + 0.02, -2.62], [x, floor - 1.7, -3.9], 0.045));
  g.add(waterJar(1.9, floor + 0.09, -1.7), waterJar(1.55, floor + 0.09, -1.85, 0.8));
  const top = roof(9, 7.6, 2.7, r);
  top.position.y = floor + 2.2;
  g.add(top, lantern(2.3, floor + 1.95, -2.2), lantern(-2.7, floor + 1.95, -2.2));
  return g;
}

/** Bake a group of still parts into one mesh per material: hundreds of draw calls become a handful. */
export function bake(root) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const byMaterial = new Map();
  const others = [];
  root.traverse((o) => {
    if (o.isLight) others.push(o);
    if (!o.isMesh) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld));
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(g);
  });
  root.clear();
  if (others.length) root.add(...others);
  for (const [m, parts] of byMaterial) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), m);
    mesh.castShadow = mesh.receiveShadow = m !== cone && m !== lampGlass && m !== lampShell && m !== windowGlow;
    root.add(mesh);
  }
  return root;
}

/** Light every lamp, window and cone; `glow` runs from 0 by day to 1 at night. Returns the flicker for point lights. */
export function setLamps(t, glow) {
  cone.uniforms.uNight.value = glow;
  cone.uniforms.uTime.value = t;
  const f = glow * (0.94 + 0.06 * Math.sin(t * 7) * Math.sin(t * 3.1));
  lampGlass.color.setRGB(0.55 + 2.6 * f, 0.36 + 1.4 * f, 0.18 + 0.42 * f);
  windowGlow.color.setRGB(0.16 + 1.7 * f, 0.1 + 0.88 * f, 0.06 + 0.3 * f);
  return f;
}

export const HOUSE_Z = 74;

export function createStructures() {
  const r = rng(12);
  const group = new THREE.Group();
  const lights = [];
  const place = (z, side, yaw, light) => {
    const x = riverX(z) + side * (riverHalf(z) + 2.2);
    const h = house(r);
    h.position.set(x, Math.max(groundAt(x, z), 0) + 0.2, z);
    h.rotation.y = yaw;
    group.add(h);
    if (light) {
      const l = new THREE.PointLight(0xffa85c, 0, 22, 1.7);
      l.position.set(x - side * 2, h.position.y + 3, z - 3.4);
      group.add(l);
      lights.push(l);
    }
    return h;
  };
  place(HOUSE_Z, 1, -0.35, true);
  place(HOUSE_Z + 11, 1, -0.15, false);
  place(HOUSE_Z + 34, -1, 0.4, true);

  // a jetty walks out from the first house, lanterns on every other post
  const jx = riverX(HOUSE_Z - 7) + riverHalf(HOUSE_Z - 7);
  for (let i = 0; i < 13; i++) {
    const x = jx + 2.6 - i * 0.62;
    const plank = box(0.56, 0.06, 1.5 + (r() - 0.5) * 0.14, x, 0.72 + (r() - 0.5) * 0.03, HOUSE_Z - 7 + (r() - 0.5) * 0.05);
    plank.rotation.y = (r() - 0.5) * 0.05;
    group.add(plank);
    if (i % 4 === 0) {
      for (const s of [-0.75, 0.75]) group.add(pole([x, -1.6, HOUSE_Z - 7 + s], [x, i % 8 ? 1.15 : 3.4, HOUSE_Z - 7 + s], 0.075));
      if (i % 8 === 0) group.add(lantern(x, 3.05, HOUSE_Z - 7 - 0.75, true));
    }
  }

  bake(group);
  return {
    group,
    update(t, glow) {
      const f = setLamps(t, glow);
      for (const l of lights) l.intensity = 15 * f;
    },
  };
}

/** Old sailcloth: sewn panels, a few patches, sun-bleached toward the top. */
function sailCloth() {
  const r = rng(91);
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  const fade = x.createLinearGradient(0, 0, 0, 512);
  fade.addColorStop(0, '#c98263');
  fade.addColorStop(1, '#a14a32');
  x.fillStyle = fade;
  x.fillRect(0, 0, 512, 512);
  for (const [px, py, w, h, col] of [[60, 300, 90, 70, '#b9835a'], [330, 120, 70, 95, '#8f4030'], [250, 380, 110, 60, '#c39a72']]) { x.fillStyle = col; x.fillRect(px, py, w, h); x.strokeStyle = 'rgba(50,20,15,.6)'; x.setLineDash([5, 4]); x.strokeRect(px + 3, py + 3, w - 6, h - 6); }
  x.setLineDash([]);
  for (let i = 1; i < 6; i++) { x.fillStyle = 'rgba(60,22,16,.4)'; x.fillRect(i * 85, 0, 2, 512); x.fillStyle = 'rgba(255,220,190,.16)'; x.fillRect(i * 85 + 3, 0, 3, 512); }
  for (let i = 0; i < 512; i += 2) { x.fillStyle = `rgba(${r() < 0.5 ? '40,15,10' : '255,225,200'},${r() * 0.09})`; x.fillRect(0, i, 512, 1); x.fillRect(i, 0, 1, 512); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The nouka: crescent hull, bamboo canopy, a sail, the boatman and a lantern. */
export function createBoat() {
  const g = new THREE.Group();
  // planked hull lofted from cross-sections: high stem and stern, round belly, open inside
  const [NU, NV] = [60, 20];
  const [pos, uv, idx] = [[], [], []];
  const rim = (u) => [3.8 * u, 0.36 + 1.05 * Math.abs(u) ** 2.7, 0.88 * (1 - Math.abs(u) ** 2.5) + 0.03];
  for (let i = 0; i <= NU; i++) {
    const u = (i / NU) * 2 - 1;
    const [x, topY, half] = rim(u);
    const keel = -0.34 + 1.6 * Math.abs(u) ** 3;
    for (let j = 0; j <= NV; j++) {
      const a = (j / NV - 0.5) * Math.PI;
      const strake = 0.012 * (((j / NV) * 10) % 1); // overlapping planks
      pos.push(x, topY - (topY - Math.min(keel, topY - 0.04)) * Math.cos(a) ** 0.75, (half + strake) * Math.sin(a));
      uv.push((j / NV) * 5, u * 2);
      if (i < NU && j < NV) { const k = i * (NV + 1) + j; idx.push(k, k + 1, k + NV + 1, k + 1, k + NV + 2, k + NV + 1); }
    }
  }
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hull.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  hull.setIndex(idx);
  hull.computeVertexNormals();
  const tarred = darkWood.clone();
  tarred.side = THREE.DoubleSide;
  tarred.color.set(0x5c4334);
  g.add(new THREE.Mesh(hull, tarred));
  for (const side of [-1, 1]) {
    const line = new THREE.CatmullRomCurve3(Array.from({ length: 21 }, (_, i) => { const [x, y, z] = rim(i / 10 - 1); return new THREE.Vector3(x, y, z * side); }));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(line, 60, 0.045, 8), wood));
  }
  for (let i = 0; i < 22; i++) { const x = -2.3 + i * 0.22; g.add(box(0.2, 0.035, 2 * rim(x / 3.8)[2] * 0.93, x, 0.2 + 0.4 * Math.abs(x / 3.8) ** 2.7, 0, wood)); }
  // canopy of bent bamboo matting over ribs
  const tunnel = new THREE.CylinderGeometry(0.8, 0.8, 2.1, 28, 1, true, -Math.PI / 2, Math.PI);
  const tuv = tunnel.attributes.uv;
  for (let i = 0; i < tuv.count; i++) tuv.setXY(i, tuv.getX(i) * 2.2, tuv.getY(i) * 1.9);
  const canopy = new THREE.Mesh(tunnel, mat);
  tunnel.rotateZ(Math.PI / 2);
  tunnel.rotateX(-Math.PI / 2);
  canopy.position.set(-0.7, 0.35, 0);
  g.add(canopy);
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.024, 6, 26, Math.PI), wood);
    rib.rotation.y = Math.PI / 2;
    rib.position.set(-1.74 + i * 0.416, 0.35, 0);
    g.add(rib);
  }
  // a patched square sail, bellied by the wind
  const sail = new THREE.PlaneGeometry(2.7, 3.1, 14, 14);
  const p = sail.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.55 * Math.cos((p.getX(i) / 2.7) * Math.PI) * Math.cos((p.getY(i) / 3.1) * Math.PI * 0.8));
  sail.computeVertexNormals();
  const cloth = new THREE.Mesh(sail, new THREE.MeshStandardMaterial({ map: sailCloth(), roughness: 0.95, side: THREE.DoubleSide }));
  cloth.rotation.y = 0.9;
  cloth.position.set(0.9, 2.75, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.6, 8), wood);
  mast.position.set(0.85, 2.3, 0);
  for (const y of [-1.55, 1.55]) { // yards that hold the sail
    const yard = pole([-1.42, y, 0], [1.42, y, 0], 0.035, wood);
    cloth.add(yard);
  }
  g.add(pole([0.85, 4.5, 0], [3.5, 1.15, 0], 0.022), pole([0.85, 4.5, 0], [-3.4, 1.1, 0], 0.022));
  // the boatman: checked lungi, white vest, gamcha round the head
  const cotton = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x5f3b28, roughness: 0.6 });
  const part = (geo, m, x, y, z, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.z = rz; g.add(q); };
  part(new THREE.CylinderGeometry(0.15, 0.2, 0.74, 14), cotton(0x3f5a78), 2.5, 0.83, 0);
  part(new THREE.CapsuleGeometry(0.155, 0.34, 6, 14), cotton(0xd9d2c4), 2.5, 1.38, 0, 0.12);
  part(new THREE.SphereGeometry(0.115, 18, 14), skin, 2.45, 1.8, 0);
  part(new THREE.TorusGeometry(0.105, 0.04, 8, 18), cotton(0xb04038), 2.45, 1.86, 0, 0.2);
  g.children.at(-1).rotation.x = Math.PI / 2;
  g.add(pole([2.42, 1.56, 0.17], [2.78, 1.2, 0.3], 0.045, skin), pole([2.42, 1.56, -0.17], [2.72, 1.28, 0.24], 0.045, skin));
  const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.8), wood);
  oar.position.set(3.0, 0.7, 0.3);
  oar.rotation.z = -0.5;
  const lamp = lantern(-2.6, 1.7, 0, false);
  const light = new THREE.PointLight(0xffb066, 0, 14, 1.7);
  light.position.set(-2.6, 1.9, 0);
  const blade = box(0.16, 0.7, 0.03, 0, -2.1, 0, wood);
  oar.add(blade);
  g.add(cloth, mast, oar, lamp, light);
  bake(g);
  return {
    group: g,
    update(t, glow) {
      const x = -5 + Math.sin(t / 50) * 4; // stays clear of the closing words
      const z = 214;
      g.position.set(x, -0.02 + waveAt(x, z, t), z);
      g.rotation.set(Math.sin(t * 1.1) * 0.025, Math.PI + 0.35, Math.sin(t * 0.9) * 0.02);
      light.intensity = 9 * glow;
    },
  };
}
