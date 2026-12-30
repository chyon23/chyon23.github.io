// Offline studio: renders the river banner of the GitHub profile, frame by frame, from the parts of the 3D site.
// A README cannot run WebGL, so scripts/render_river.mjs films this page and scripts/river_loops.py turns it into small loops.
// Not part of the site build.
import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createSky, skyColors } from '../src/sky.js';
import { farCard, grassTuft, groundMaterial, growPalm, growTree, instanced, kashPlume, photographTrees, plant } from '../src/valley.js';
import { createWater } from '../src/water.js';
import { bake, createBoat, house, setLamps } from '../src/structures.js';
import { LightPass } from '../src/swarm.js';
import { createRain } from '../src/rain.js';
import { createPerson } from './person.js';
import { bark, bumpOf, meadow, rng, rockFace, shoreSoil, sprig } from '../src/textures.js';
import { skyState } from '../src/time.js';

const query = new URLSearchParams(location.search);
const TALL = query.has('tall'); // the top banner: the same view with more sky
const [W, H, SS] = [1600, TALL ? 560 : 440, 2]; // drawn at twice the size, then scaled down: the cleanest anti-aliasing there is
export const LOOP = 6; // seconds
const TAU = Math.PI * 2;
const { smoothstep, lerp, clamp } = THREE.MathUtils;
const r = rng(5);
const simplex = new SimplexNoise({ random: rng(77) });
const fbm = (x, z, o) => { let [v, a] = [0, 0.5]; for (let i = 0; i < o; i++) { v += a * simplex.noise(x, z); x *= 2.03; z *= 2.03; a *= 0.5; } return v; };

/** Water in front, a low village bank at z = 95, blue hills behind, and a spit of land in each lower corner. */
function height(x, z) {
  const bank = smoothstep(z + 3.5 * simplex.noise(x * 0.045, 3), 90, 99);
  const land = 0.95 + 0.5 * fbm(x * 0.05, z * 0.05, 4);
  const ridge = 1 - Math.abs(simplex.noise(x * 0.0042 + 4, z * 0.004));
  const near = smoothstep(z, 210, 330) * (3 + 15 * ridge ** 2 + 7 * fbm(x * 0.012, z * 0.012, 5));
  const far = smoothstep(z, 400, 620) * (16 + 46 * (1 - Math.abs(simplex.noise(x * 0.0026 + 11, 2))) ** 2 + 14 * fbm(x * 0.008, z * 0.008, 5));
  const corner = Math.max(smoothstep(-Math.hypot((x - 13.2) * 0.8, z - 21), -5.2, -2.2), smoothstep(-Math.hypot((x + 13.4) * 0.8, z - 21), -5, -2.2));
  return Math.max(lerp(-3.2, land + near + far, bank), lerp(-3.2, 0.75 + 0.2 * fbm(x * 0.3, z * 0.3, 3), corner));
}

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(SS);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xffffff, 0.002);
const camera = new THREE.PerspectiveCamera(16, W / 440, 0.5, 2000);
if (TALL) camera.setViewOffset(W, 440, 0, 440 - H, W, H);
camera.position.set(0, 3.1, 0);
camera.lookAt(0, 3.02, 40);
camera.layers.enable(1);
const shared = { uNight: { value: 0 }, uTime: { value: 0 }, uGust: { value: 1 } };
const sway = { uTime: { value: 0 }, uGust: { value: 1 } }; // plants run on their own clock, which returns to where it began
const sky = createSky();
scene.add(sky.mesh);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -72, right: 72, top: 60, bottom: -60, near: 10, far: 420 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
const hemi = new THREE.HemisphereLight(0xffffff, 0x4a4a2c, 1);
scene.add(sun, sun.target, hemi);

// ---------------------------------------------------------------- land
const tex = { meadow: meadow(), soil: shoreSoil(), rock: rockFace() };
function ground(x0, x1, z0, z1, nx, nz) {
  const g = new THREE.PlaneGeometry(1, 1, nx, nz);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = lerp(x1, x0, p.getX(i) + 0.5);
    const z = lerp(z0, z1, p.getY(i) + 0.5);
    p.setXYZ(i, x, height(x, z), z);
    c.set('#dfe8c4').lerp(new THREE.Color('#7f9a62'), smoothstep(z, 180, 300)).multiplyScalar(0.85 + 0.3 * simplex.noise(x * 0.05, z * 0.05));
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, z1 < 40 ? new THREE.MeshLambertMaterial({ color: 0x3a3020, vertexColors: true }) : groundMaterial(tex, false)); // matt up close: wet soil glares under the moon
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}
ground(-75, 75, 80, 200, 500, 260);
ground(-480, 480, 200, 900, 520, 260);
ground(6, 22, 12, 30, 70, 70);
ground(-22, -6, 12, 30, 70, 70);

// ---------------------------------------------------------------- plants
const barkMap = bark();
const barkMat = plant(new THREE.MeshStandardMaterial({ map: barkMap, bumpMap: bumpOf(barkMap), bumpScale: 2.2, roughness: 0.95 }), sway, 0.0012, 0);
const leafMat = (glow, card) => plant(new THREE.MeshLambertMaterial({ ...card, alphaTest: 0.45, vertexColors: true, side: THREE.DoubleSide }), sway, 0.0012, glow);
const palmLeaf = plant(new THREE.MeshLambertMaterial({ color: 0x4f6e30, vertexColors: true, side: THREE.DoubleSide }), sway, 0.0012, 0.6);
const kinds = [growTree(5, { spread: 0.5, lift: 0.3, tilt: 3 }), growTree(19, { spread: 0.4, lift: 0.4, card: 1.35, tilt: 3 }), growTree(31, { spread: 0.66, lift: 0.14, card: 1.55, tilt: 2.6 }), ...[8, 21, 34].map((s) => growPalm(s, true))];
const mats = [[barkMat, leafMat(0.4, sprig(1, { hue: 88 }))], [barkMat, leafMat(0.4, sprig(2, { hue: 102, narrow: 0.26 }))], [barkMat, leafMat(0.45, sprig(3, { hue: 92, flower: true }))], ...[0, 1, 2].map(() => [barkMat, palmLeaf])];
const at = (x, z, yaw, s, sy = s, sink = 0.1) => new THREE.Matrix4().compose(new THREE.Vector3(x, height(x, z) - sink, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(s, sy, s));
const px = (p, z) => ((600 - p) / 600) * z * 0.511; // banner pixel of the old drawing -> world x at distance z

const stands = kinds.map(() => []);
for (const [p, z, s, yaw, k] of [[118, 98, 1.32, 2.6, 3], [166, 101, 1.02, 0.2, 4], [70, 101, 1.1, 0.5, 5], [30, 106, 0.9, 3, 3], [872, 100, 1.2, 0.1, 4], [902, 106, 0.85, 3.4, 5], [1068, 98, 1.36, 3.1, 5], [1114, 101, 1.0, 0, 3], [1160, 105, 1.15, 2.9, 4], [330, 118, 0.95, 1, 3], [742, 122, 0.95, 2, 5]]) stands[k].push(at(px(p, z), z, yaw, s));
for (const [p, z, s, k] of [[272, 103, 0.62, 0], [196, 106, 0.7, 1], [945, 105, 0.66, 1], [1024, 107, 0.72, 0], [410, 112, 0.6, 2], [1178, 110, 0.8, 1], [6, 108, 0.85, 0]]) stands[k].push(at(px(p, z), z, r() * TAU, s));
kinds.forEach(({ wood, leaves }, k) => {
  if (!stands[k].length) return;
  const [w, l] = [instanced(wood, mats[k][0], stands[k]), instanced(leaves, mats[k][1], stands[k])];
  w.castShadow = l.castShadow = w.receiveShadow = true;
  scene.add(w, l);
});
// the tree line: photographs of the same trees, thick along the bank and up the first hills
const pictures = new THREE.MeshLambertMaterial({ map: photographTrees(renderer, kinds, mats), alphaTest: 0.35, side: THREE.DoubleSide });
const line = kinds.map(() => [[], []]);
const c = new THREE.Color();
for (let i = 0; i < 3400; i++) {
  const z = i < 1100 ? 112 + 40 * r() ** 1.5 : 150 + 330 * r();
  const x = (r() - 0.5) * 1.25 * z;
  if (height(x, z) < 0.5 || (z > 150 && simplex.noise(x * 0.015, z * 0.015) < -0.2)) continue;
  const k = r() < 0.035 ? 2 : r() < 0.05 ? 3 + Math.floor(r() * 3) : r() < 0.5 ? 0 : 1;
  const clump = 0.75 + 0.55 * simplex.noise(x * 0.07, z * 0.02); // tall groves and gaps, not a hedge
  const s = k > 2 ? 0.6 + r() * 0.45 : (0.42 + r() * 0.5) * clump;
  line[k][0].push(at(x, z, r() * TAU, s, s, k > 2 ? 0.1 : s * (i % 3 ? 0.6 : 3.4))); // every third one stands deep: undergrowth
  c.setHSL(0.2 + r() * 0.08, 0.18, 0.66 + r() * 0.3);
  line[k][1].push(c.clone());
}
line.forEach(([ms, cs], k) => ms.length && scene.add(instanced(farCard(k, kinds.length), pictures, ms, cs)));

const blades = [];
const tints = [];
for (let i = 0; i < 17000; i++) {
  const near = i < 4600;
  const z = near ? 15 + r() * 11 : 91 + 22 * r() ** 1.4;
  const x = near ? (r() < 0.5 ? -1 : 1) * (8.5 + r() * 8) : (r() - 0.5) * 1.15 * z;
  if (height(x, z) < (near ? -0.5 : 0.3)) continue;
  blades.push(at(x, z, r() * TAU, near ? 0.8 : 1.3, 0.6 + r() * 0.7, 0.04));
  tints.push(c.setHSL(0.19 + r() * 0.07, 0.45, 0.1 + r() * 0.07).clone());
}
const grassMat = plant(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), sway, 0.09, 0.55);
const grass = instanced(grassTuft(r, 9), grassMat, blades, tints);
grass.receiveShadow = true;
const kash = [];
for (let i = 0; i < 900 && kash.length < 210; i++) {
  const near = kash.length < 74;
  const z = near ? 16.5 + r() * 7 : 92 + r() * 8;
  const x = near ? (r() < 0.5 ? -1 : 1) * (9.6 + r() * 6) : (r() - 0.5) * 1.05 * z;
  if (height(x, z) < 0.1 || (!near && simplex.noise(x * 0.06, 9) < 0.15)) continue;
  kash.push(at(x, z, r() * TAU, near ? 0.7 : 0.62, near ? 0.8 + r() * 0.35 : 0.95 + r() * 0.35));
}
const kashMats = [0, 1, 2].map(() => plant(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), sway, 0.03, 0.8));
const plumes = [1, 2, 4].map((s, k) => instanced(kashPlume(rng(s)), kashMats[k], kash.filter((_, i) => i % 3 === k)));
for (const p of plumes) p.receiveShadow = p.castShadow = true;
scene.add(grass, ...plumes);

// ---------------------------------------------------------------- people: huts, boats
const lamps = [];
for (const [p, z, yaw, s] of [[236, 97.5, 0.25, 0.72], [986, 97, -0.2, 0.82], [206, 104, -0.3, 0.6]]) {
  const h = bake(house(rng(p)));
  const x = px(p, z);
  h.position.set(x, height(x, z) - 0.5, z);
  h.rotation.y = yaw;
  h.scale.setScalar(s);
  const l = new THREE.PointLight(0xffa85c, 0, 18, 1.7);
  l.position.set(x, h.position.y + 2.4, z - 3);
  lamps.push(l);
  scene.add(h, l);
}
const boats = [{ x: px(520, 47), z: 47, s: 1, yaw: Math.PI - 0.12 }, { x: px(760, 82), z: 82, s: 0.8, yaw: 0.3 }].map((b) => {
  const g = createBoat().group;
  g.scale.setScalar(b.s);
  scene.add(g);
  return { ...b, g, light: g.children.find((o) => o.isLight) };
});

let person;
if (query.has('person')) { // ?person=asleep, awake or tea; &roof for the rain
  person = createPerson(query.get('person'), query.has('roof'));
  person.group.position.set(6.7, 0, 20);
  scene.add(person.group);
}

const water = createWater({ tier: 'high' }, shared, height);
scene.add(water);
const rain = createRain(5000);
scene.add(rain.mesh);

// fireflies over the near grass
const fly = new THREE.BufferGeometry();
fly.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 46 }, (_, i) => [(i % 2 ? -1 : 1) * (5.5 + r() * 9), 0.7 + r() * 1.7, 17 + r() * 12]).flat(), 3));
const flies = new THREE.Points(fly, new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uNight: shared.uNight }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `uniform float uT; varying float vA; void main() { float s = fract(sin(position.x * 91.7) * 437.5); float a = 6.28318 * (uT + s);
    vec3 p = position + vec3(sin(a) * 0.5, sin(a * 2.0) * 0.22, cos(a) * 0.4); vA = pow(max(sin(a * 2.0 + s * 9.0), 0.0), 2.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = 260.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: 'uniform float uNight; varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.82, 0.36) * (exp(-d * d * 7.0) - 0.001) * vA * uNight * 2.2, 1.0); }',
}));
scene.add(flies);

// ---------------------------------------------------------------- picture
const buffer = { type: THREE.HalfFloatType, samples: 4 };
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, buffer));
composer.setPixelRatio(SS);
composer.setSize(W, H);
const light = new LightPass(buffer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(light);
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.2, 0.35, 1));
composer.addPass(new OutputPass());
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(sky.mesh.geometry, sky.mesh.material));

const v = new THREE.Vector3();
let glow = 0;
/** Light the scene for a clock time on a day near the equinox, optionally in the rain. */
function setHour(hours, wet = false) {
  const s = skyState(2026, 2, 21, hours);
  const gloom = wet ? 0.55 : 0;
  const [top, mid, low] = skyColors(s.elev, s.morning, gloom);
  const U = sky.uniforms;
  const gold = wet ? 0 : 1 - Math.min(Math.abs(s.elev) / 0.55, 1); // the frame shows only the lowest sky, so the dusk gradient is squeezed into it
  low.lerp(new THREE.Color('#FF7E22'), 0.75 * gold);
  if (s.elev < 0) mid.lerp(top, Math.min(-s.elev * 2.2, 0.75));
  else mid.lerp(new THREE.Color('#D98A8E'), 0.4 * gold);
  const night = clamp(-s.elev / 0.8, 0, 1);
  low.lerp(new THREE.Color(0x3a3566), night * 0.85);
  U.uTop.value.copy(top); U.uMid.value.copy(mid); U.uLow.value.copy(low);
  U.uNight.value = night;
  U.uCover.value = wet ? 0.95 : 0.42;
  const p = s.p ?? (s.morning ? 0 : 1);
  const sunDir = new THREE.Vector3(0.36 - 0.72 * p, s.p === null ? Math.min(s.elev * 0.3, -0.02) : 0.02 + 0.95 * Math.sin(Math.PI * p), 1 - 1.7 * Math.sin(Math.PI * p) ** 2).normalize(); // ahead of us at the horizon, over our shoulder at noon
  const moonDir = new THREE.Vector3(-0.045, 0.104, 1).normalize(); // low over the far bank, inside the frame
  U.uSunDir.value.copy(sunDir);
  U.uMoonDir.value.copy(night > 0.6 && !wet ? moonDir : new THREE.Vector3(0, -1, 0)); // no grey disc in a pink sky
  const warm = new THREE.Color('#FF9F5E').lerp(new THREE.Color('#FFF3D6'), Math.max(s.elev, 0) / 0.6);
  U.uSunCol.value.copy(warm);
  U.uSunVis.value = clamp(s.elev * 4 + 0.6, 0, 1) * (1 - gloom * 1.5);
  const day = s.elev > -0.15;
  const dir = (day ? sunDir : moonDir).clone();
  sun.position.copy(dir).setY(Math.max(dir.y, 0.2)).normalize().multiplyScalar(220).add(sun.target.position.set(0, 0, 72));
  sun.color.copy(day ? warm : new THREE.Color('#9fb0ff'));
  sun.intensity = day ? 4.2 * clamp(s.elev * 3 + 0.5, 0, 1) * (1 - gloom) : 1.25 * (1 - gloom);
  hemi.color.copy(mid).lerp(new THREE.Color('#fff3e2'), 0.85 * smoothstep(s.elev, 0, 0.5)).lerp(new THREE.Color(0x7f93dc), Math.max(night * 0.85, 0.7 * (1 - Math.min(Math.abs(s.elev) / 0.5, 1))));
  hemi.intensity = 0.25 + 0.8 * Math.max(s.elev, 0) + night * 0.75 + (wet ? 0.3 : 0);
  scene.fog.color.copy(low).lerp(mid, 0.25);
  scene.fog.density = 0.0013 + 0.0011 * night + (wet ? 0.004 : 0);
  glow = smoothstep(-s.elev, -0.35, 0.25);
  if (wet) glow = Math.max(glow, 0.5);
  shared.uNight.value = smoothstep(-s.elev, 0, 0.6) * (wet ? 0 : 1);
  palmLeaf.color.set(0x4f6e30).lerp(new THREE.Color(0x1d3a38), night * 0.8);
  pictures.color.setScalar(1 + night * 0.9);
  kashMats.forEach((m) => m.color.setScalar(1 - night * 0.55));
  sway.uGust.value = wet ? 2 : 1;
  rain.uniforms.uAmount.value = wet ? 1 : 0;
  rain.mesh.visible = wet;
  const lit = sun.color.clone().multiplyScalar(sun.intensity);
  const w = water.material.uniforms;
  w.sunDirection.value.copy(dir);
  w.sunColor.value.copy(lit).multiplyScalar(day ? 0.09 : 0.07);
  w.waterColor.value.set(0x1c4a50).multiplyScalar(0.1 + 0.9 * Math.max(s.elev, 0)).add(mid.clone().multiplyScalar(0.05));
  const ambient = hemi.color.clone().multiplyScalar(0.12 + 0.5 * hemi.intensity).add(lit.clone().multiplyScalar(0.06));
  w.uShallow.value.set('#a89468').multiply(ambient).multiplyScalar(1.4);
  w.uFoam.value.set('#fff6ea').multiply(ambient).multiplyScalar(1.4);
  light.uniforms.uColor.value.copy(day ? warm : new THREE.Color('#a9b4ff'));
  light.uniforms.uFloor.value = day ? 0.55 : 0.3;
  v.copy(day ? sunDir : moonDir).multiplyScalar(500).add(camera.position).project(camera);
  light.uniforms.uSun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
  light.uniforms.uStrength.value = v.z < 1 ? (day ? U.uSunVis.value * 0.6 : 0.3 * night) * (1 - gloom) * (1 - smoothstep(Math.max(Math.abs(v.x), Math.abs(v.y)), 1, 3)) : 0;
  const n = U.uNight.value;
  U.uNight.value = 0;
  scene.environment = pmrem.fromScene(envScene, 0, 1, 1000).texture;
  U.uNight.value = n;
}

/** Draw the moment `t` seconds into the loop. Boats, plants and fireflies repeat exactly; the water is cross-faded later. */
function draw(t) {
  const a = (t / LOOP) * TAU;
  shared.uTime.value = 40 + t * 0.8;
  sky.uniforms.uTime.value = 20; // still sky: it costs most of the file size and moves too slowly to notice
  rain.uniforms.uTime.value = t;
  water.material.uniforms.time.value = 12 + t * 0.22;
  sway.uTime.value = 0.9 * Math.sin(a);
  flies.material.uniforms.uT.value = t / LOOP;
  const f = setLamps(0, glow);
  for (const l of lamps) l.intensity = 14 * f;
  person?.update(a, f);
  boats.forEach((b, i) => {
    b.g.position.set(b.x + 0.22 * Math.sin(a), -0.02 + 0.045 * Math.sin(a * 2 + i), b.z);
    b.g.rotation.set(0.016 * Math.sin(a * 2 + 1 + i), b.yaw, 0.013 * Math.sin(a + i * 2));
    b.light.intensity = 9 * f;
  });
  composer.render();
}
window.studio = { setHour, draw, LOOP };
setHour(16.5);
draw(0);
document.title = 'ready';
