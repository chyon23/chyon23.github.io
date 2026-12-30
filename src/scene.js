// The 3D valley behind the page: scroll moves the camera downstream, the sky follows Dhaka.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createSky, skyColors } from './sky.js';
import { createTerrain, createFoliage, groundAt, riverHalf, riverX } from './valley.js';
import { createWater } from './water.js';
import { createLilies } from './lilies.js';
import { createStructures, createBoat, HOUSE_Z } from './structures.js';
import { createMist, createSwarm, LightPass } from './swarm.js';
import { createRain } from './rain.js';
import { dhakaNow, fmtHours, moonPhase, skyState, LAT, LON } from './time.js';

// ---------------------------------------------------------------- quality tiers
function detectQuality() {
  const coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) throw new Error('WebGL 2 is not available');
  const gpu = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  const integrated = /intel|iris|uhd|swiftshader|basic render|radeon\(tm\) graphics/i.test(gpu) && !/arc/i.test(gpu);
  if (coarse) return { tier: 'low', dpr: Math.min(devicePixelRatio, 1.5), samples: 0, shadow: 1024, rain: 1500 };
  if (integrated) return { tier: 'mid', dpr: Math.min(devicePixelRatio, 1.25), samples: 0, shadow: 2048, rain: 4000 };
  return { tier: 'high', dpr: Math.min(devicePixelRatio, 2), samples: 4, shadow: 4096, rain: 8000 };
}
const quality = detectQuality();
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- renderer, scene, camera
const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(quality.dpr);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false; // redrawn every few frames, see frame()
renderer.shadowMap.type = THREE.PCFShadowMap; // soft PCF is built into PCF since r18x
renderer.toneMapping = THREE.AgXToneMapping; // gentler than ACES on saturated sunsets

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.3, 2000);
camera.layers.enable(1); // grass lives here: seen by the viewer, skipped by the river's mirror
scene.fog = new THREE.FogExp2(0x0b0d14, 0.006);

const shared = { uNight: { value: 0 }, uTime: { value: 0 }, uGust: { value: 1 } };
const sky = createSky();
scene.add(sky.mesh);

const celestial = new THREE.DirectionalLight(0xffffff, 2);
celestial.castShadow = true;
celestial.shadow.mapSize.set(quality.shadow, quality.shadow);
Object.assign(celestial.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 520 });
celestial.shadow.bias = -0.0004;
celestial.shadow.normalBias = 0.04;
scene.add(celestial, celestial.target);
const hemi = new THREE.HemisphereLight(0x8899cc, 0x4a4a2c, 0.6);
scene.add(hemi);

// environment map rendered from the sky itself, so PBR glass, paint and water reflect the current sky
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(sky.mesh.geometry, sky.mesh.material));
let envRT = null;
function refreshEnvironment() {
  // reflections leave the moon out: a sharp moon in every window and in the river reads as a glare, not a moon
  const n = sky.uniforms.uNight.value;
  sky.uniforms.uNight.value = 0;
  const next = pmrem.fromScene(envScene, 0, 1, 1000);
  sky.uniforms.uNight.value = n;
  scene.environment = next.texture;
  envRT?.dispose();
  envRT = next;
}

// ---------------------------------------------------------------- post-processing
// the scene is drawn into this buffer, so this is where anti-aliasing has to happen
// 11-11-10 bit floats hold the same light in half the memory traffic, which is what integrated GPUs run out of
const buffer = quality.samples ? { type: THREE.HalfFloatType, samples: quality.samples } : { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat };
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, buffer));
composer.setPixelRatio(quality.dpr);
composer.addPass(new RenderPass(scene, camera));
const rays = new LightPass(buffer);
composer.addPass(rays);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.35, 1);
const bloomSize = bloom.setSize.bind(bloom);
bloom.setSize = (w, h) => bloomSize(w / 2, h / 2); // a glow has no fine detail to lose
if (!quality.samples) for (const t of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) Object.assign(t.texture, buffer);
composer.addPass(bloom);
/** Tone mapping, then edge smoothing on an ordinary 8-bit picture: on integrated GPUs multisampling alone costs half the frame. */
class FinishPass extends Pass {
  output = new OutputPass();
  smaa = new SMAAPass();
  picture = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  constructor() {
    super();
    this.smaa.renderToScreen = true;
    for (const t of [this.smaa._edgesRT, this.smaa._weightsRT]) t.texture.type = THREE.UnsignedByteType;
  }
  setSize(w, h) {
    this.picture.setSize(w, h);
    this.smaa.setSize(w, h);
  }
  render(r, write, read) {
    this.output.render(r, this.picture, read);
    this.smaa.render(r, null, this.picture);
  }
}
composer.addPass(quality.samples ? new OutputPass() : new FinishPass());

// ---------------------------------------------------------------- content and scroll path
const data = await fetch(`${import.meta.env.BASE_URL}data.json`).then((r) => r.json());
scene.add(createTerrain(quality));
const water = createWater(quality, shared);
scene.add(water);
const lilies = createLilies(data.days, shared);
scene.add(lilies.group);
const structures = createStructures();
scene.add(structures.group);
const boat = createBoat();
scene.add(boat.group);
const rain = createRain(quality.rain);
scene.add(rain.mesh);
const swarm = createSwarm(data.days, quality);
scene.add(swarm.mesh);
const mist = createMist(quality.tier === 'low' ? 14 : 34, (r) => {
  const z = 20 + r() * 230;
  return [riverX(z) + (r() - 0.5) * 2.6 * riverHalf(z), 1.4 + r() * 2.2, z];
});
scene.add(mist.mesh);

const peak = lilies.busiest ?? { x: 0, z: 130, size: 1.8 };
const RX = riverX;
// one key view per page section: camera position, look-at target
const KEYS = [
  [[RX(-44) + 3, 13, -46], [RX(40), 7.5, 60]],                      // hero: above the valley mouth
  [[RX(0) + 5, 6.2, -9], [RX(26) - 1, 0, 26]],                      // the year, laid out downstream
  [[RX(54) - 1, 3.2, 53], [RX(HOUSE_Z) + 5, 4.4, HOUSE_Z]],         // stilt houses, the swarm counts the months
  [[RX(92) - 3, 1.7, 90], [RX(116) + 1, 2.0, 116]],                 // monsoon, just above the water
  [[peak.x + 2.6, 2.0, peak.z - 4.6], [peak.x - 1.4, 0.5, peak.z]], // busiest day, close to the flower
  [[RX(150), 6.5, 150], [0, 12, 222]],                            // research: the swarm draws a night of sleep
  [[-7, 3.2, 192], [0, 6.5, 240]],                                  // last light, the nouka
];
const WORK = 2;
const RESEARCH = 5;
for (const [p] of KEYS) p[1] = Math.max(p[1], groundAt(p[0], p[2]) + 1.6); // never inside a hill
swarm.uniforms.uHypAt.value.set(0, 11, 222);
const posCurve = new THREE.CatmullRomCurve3(KEYS.map(([p]) => new THREE.Vector3(...p)), false, 'centripetal');
const tgtCurve = new THREE.CatmullRomCurve3(KEYS.map(([, t]) => new THREE.Vector3(...t)), false, 'centripetal');
// plants keep clear of every point the camera passes
const track = posCurve.getPoints(90);
const foliage = createFoliage(renderer, quality, shared, (x, z, radius = 5) => track.some((c) => Math.hypot(c.x - x, c.z - z) < radius) || (Math.abs(z - HOUSE_Z - 3) < 14 && x > RX(z)) || Math.abs(z - HOUSE_Z - 34) < 7);
scene.add(foliage.group);
const sections = [...document.querySelectorAll('.panel')];
const MONSOON = 3; // index of the monsoon walk in KEYS and in the page
// how deep we are in the monsoon section: 1 at its key view, fading over half a section either side
const nearKey = (u, k, falloff) => THREE.MathUtils.clamp(1 - Math.abs(u * (KEYS.length - 1) - k) * falloff, 0, 1);
const stormAt = (u) => nearKey(u, MONSOON, 1.4);

let target = 0;
let progress = 0;
function readScroll() {
  // sections differ in height on phones, so progress runs between section centres, not page pixels
  const mid = scrollY + innerHeight / 2;
  const at = sections.map((el) => el.offsetTop + el.offsetHeight / 2);
  let i = at.findIndex((y) => y > mid);
  if (i === -1) i = at.length;
  target = i === 0 ? 0 : i === at.length ? 1 : (i - 1 + (mid - at[i - 1]) / (at[i] - at[i - 1])) / (at.length - 1);
}
addEventListener('scroll', readScroll, { passive: true });
readScroll();
progress = target;

const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in', e.isIntersecting)), { threshold: 0.35 });
sections.forEach((s) => io.observe(s));

// ---------------------------------------------------------------- weather (Open-Meteo, Dhaka, no key)
const weather = { kind: 'clear', cover: 0.2 };
fetch(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=weather_code,cloud_cover,visibility&timezone=Asia%2FDhaka`)
  .then((r) => r.json())
  .then(({ current: c }) => {
    const code = c.weather_code;
    weather.cover = c.cloud_cover / 100;
    weather.kind = code >= 95 ? 'thunderstorm' : (code >= 61 && code <= 67) || (code >= 80 && code <= 82) ? 'rain'
      : code >= 51 && code <= 57 ? 'drizzle' : code === 45 || code === 48 ? 'fog' : c.visibility < 3000 ? 'haze'
      : c.cloud_cover >= 80 ? 'overcast' : c.cloud_cover >= 25 ? 'partly cloudy' : 'clear';
    lastSkyKey = '';
  })
  .catch(() => {}); // the scene is complete without weather

// ---------------------------------------------------------------- time of day (live Dhaka time, or scrubbed)
const clockEl = document.querySelector('#clock');
const slider = document.querySelector('#hour');
const liveBtn = document.querySelector('#live');
let manualHours = null;
slider.addEventListener('input', () => { manualHours = +slider.value; liveBtn.hidden = false; });
liveBtn.addEventListener('click', () => { manualHours = null; liveBtn.hidden = true; });
// ?hour=21.5 opens the city at a chosen time of day (shareable links, previews); ?clean hides the page UI
const query = new URLSearchParams(location.search);
if (query.has('clean')) document.body.classList.add('clean');
const qHour = Number.parseFloat(query.get('hour'));
if (Number.isFinite(qHour) && qHour >= 0 && qHour < 24) {
  manualHours = qHour;
  liveBtn.hidden = false;
}

let lastSkyKey = '';
let lastEnv = 0;
const tmpDir = new THREE.Vector3();
const lightDir = new THREE.Vector3(0, 1, 0);
let rayBase = 0;
let windowsOn = 0;
let fill = 0.2; // ambient light before lightning
let night = 0;
function updateSky(now) {
  const d = dhakaNow();
  const hours = manualHours ?? d.hours;
  if (manualHours === null) slider.value = hours.toFixed(2);
  const s = skyState(d.year, d.month, d.day, hours);
  const storm = stormAt(progress);
  const liveWet = ['rain', 'drizzle', 'thunderstorm'].includes(weather.kind);
  const wet = liveWet || storm > 0.05;
  const gloom = Math.max(weather.kind === 'overcast' ? 0.45 : liveWet ? 0.6 : 0, storm * 0.65);
  const key = `${hours.toFixed(2)}|${weather.kind}|${storm.toFixed(2)}`;
  clockEl.textContent = `Dhaka ${fmtHours(hours)} · ${s.phase}${weather.kind === 'clear' ? '' : ` · ${weather.kind}`}`;
  if (key === lastSkyKey) return;
  lastSkyKey = key;

  const [top, mid, low] = skyColors(s.elev, s.morning, gloom);
  const U = sky.uniforms;
  U.uTop.value.copy(top);
  U.uMid.value.copy(mid);
  night = Math.min(Math.max(-s.elev / 0.8, 0), 1);
  low.lerp(new THREE.Color(0x3a3566), night * 0.85); // sky and fog share one horizon colour, so no hard edge
  U.uLow.value.copy(low);
  windowsOn = THREE.MathUtils.smoothstep(-s.elev, -0.35, 0.25);
  U.uNight.value = night;
  U.uCover.value = Math.max(weather.kind === 'clear' ? 0.12 : weather.cover, storm);
  U.uPhase.value = moonPhase(now);

  const sunS = s.p ?? (s.morning ? 0 : 1);
  // sun and moon rise on the left and set on the right of the open lake, always where the river leads (artistic, not astronomical)
  const sunDir = new THREE.Vector3(0.42 - 0.84 * sunS, 0.035 + 0.95 * Math.sin(Math.PI * sunS), 1 - 0.8 * Math.sin(Math.PI * sunS) ** 2); // near midday it stands overhead and lights the hills
  if (s.p === null) sunDir.y = Math.min(s.elev * 0.3, -0.02);
  sunDir.normalize();
  U.uSunDir.value.copy(sunDir);
  const sunWarm = new THREE.Color('#FF9F5E').lerp(new THREE.Color('#FFF3D6'), Math.max(s.elev, 0) / 0.6);
  U.uSunCol.value.copy(sunWarm);
  U.uSunVis.value = THREE.MathUtils.clamp(s.elev * 4 + 0.6, 0, 1) * (1 - gloom * 0.9);
  const mq = s.q ?? 0.5;
  const moonDir = new THREE.Vector3(0.3 - 0.6 * mq, 0.15 + 0.12 * Math.sin(Math.PI * mq), 1).normalize();
  U.uMoonDir.value.copy(moonDir);

  // one shadow-casting light: the sun by day, the moon by night
  const useSun = s.elev > -0.15;
  tmpDir.copy(useSun ? sunDir : moonDir);
  lightDir.copy(tmpDir);
  lightDir.y = Math.max(lightDir.y, 0.16); // keep shadows finite at the horizon
  lightDir.normalize();
  const moonLight = 1.5 * Math.sin(Math.PI * U.uPhase.value) + 0.5;
  celestial.color.copy(useSun ? sunWarm : new THREE.Color('#9fb0ff'));
  celestial.intensity = useSun ? 4.2 * THREE.MathUtils.clamp(s.elev * 3 + 0.5, 0, 1) * (1 - gloom * 0.7) : moonLight * (1 - Math.max(weather.cover * 0.7, storm * 0.85));
  hemi.color.copy(mid).lerp(new THREE.Color('#fff3e2'), 0.85 * THREE.MathUtils.smoothstep(s.elev, 0, 0.5)).lerp(new THREE.Color(0x7f93dc), Math.max(night * 0.85, 0.7 * (1 - Math.min(Math.abs(s.elev) / 0.5, 1)))); // moonlit fill: buildings stay readable after dark
  fill = 0.18 + 0.75 * Math.max(s.elev, 0) + night * 0.7 * (1 - storm * 0.7) + (gloom ? 0.25 : 0); // low fill keeps sun shadows readable
  renderer.toneMappingExposure = 1.0 + night * 0.1;

  scene.fog.color.copy(low).lerp(new THREE.Color(0x7d8494), 0.35 * (1 - night)); // muted haze, not a red wall at sunset
  scene.fog.density = 0.0016 + night * 0.0008 + storm * 0.007 + (weather.kind === 'fog' ? 0.012 : weather.kind === 'haze' ? 0.0025 : liveWet ? 0.004 : 0);
  const amount = Math.max(weather.kind === 'drizzle' ? 0.5 : liveWet ? 1 : 0, storm);
  rain.uniforms.uAmount.value = amount;
  rain.mesh.visible = amount > 0.01;

  shared.uNight.value = windowsOn;
  const lit = celestial.color.clone().multiplyScalar(celestial.intensity);
  water.material.uniforms.sunDirection.value.copy(useSun ? sunDir : moonDir);
  water.material.uniforms.sunColor.value.copy(lit).multiplyScalar(useSun ? 0.09 : 0.06);
  water.material.uniforms.waterColor.value.set(0x1c4a50).multiplyScalar(0.1 + 0.9 * Math.max(s.elev, 0)).add(mid.clone().multiplyScalar(0.05));
  const ambient = hemi.color.clone().multiplyScalar(0.12 + 0.5 * fill).add(lit.clone().multiplyScalar(0.06));
  water.material.uniforms.uShallow.value.set('#a89468').multiply(ambient).multiplyScalar(1.4);
  water.material.uniforms.uFoam.value.set('#fff6ea').multiply(ambient).multiplyScalar(1.6);
  mist.uniforms.uColor.value.copy(low).lerp(mid, 0.35).multiplyScalar(1.05);
  mist.uniforms.uAmount.value = 0.008 + 0.05 * (1 - Math.min(Math.abs(s.elev) / 0.5, 1)) + 0.02 * night + (weather.kind === 'fog' ? 0.25 : 0) + storm * 0.05;
  rays.uniforms.uColor.value.copy(useSun ? sunWarm : new THREE.Color('#a9b4ff'));
  rays.uniforms.uFloor.value = useSun ? 0.55 : 0.3;
  rayBase = (useSun ? U.uSunVis.value * (0.4 + 0.55 * (1 - Math.min(Math.abs(s.elev) / 0.5, 1))) : 0.38 * night) * (1 - Math.max(gloom, weather.cover * 0.5));
  shared.uGust.value = 1 + storm * 2.2 + (liveWet ? 0.8 : 0);

  const t = performance.now();
  if (t - lastEnv > 400) { refreshEnvironment(); lastEnv = t; }
  else setTimeout(() => { lastSkyKey = ''; }, 450); // refresh the reflections once scrubbing pauses
}

// ---------------------------------------------------------------- adaptive quality: step down if frames are slow
let slowFrames = 0;
function adapt(dt) {
  slowFrames = dt > 1 / 32 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
  if (slowFrames > 90) {
    slowFrames = 0;
    const ratio = renderer.getPixelRatio();
    if (ratio > 1) { // never below one pixel per pixel: a soft picture is worse than a slower one
      renderer.setPixelRatio(Math.max(ratio - 0.25, 1));
      composer.setPixelRatio(renderer.getPixelRatio());
      onResize();
    }
  }
}

// ---------------------------------------------------------------- loop
const timer = new THREE.Timer();
timer.connect(document);
const look = new THREE.Vector3();
const shadowAt = new THREE.Vector3();
let flash = 0;
let frames = 0;
function frame() {
  renderer.shadowMap.needsUpdate = quality.tier === 'high' || frames % 6 === 1; // odd frames, because the mirror redraws on even ones
  frames++;
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);
  const t = timer.getElapsed();
  adapt(dt);
  progress += (target - progress) * (reduceMotion ? 1 : 1 - Math.exp(-dt * 3.2));

  posCurve.getPoint(progress, camera.position);
  tgtCurve.getPoint(progress, look);
  // a slow breathing drift so the view is never perfectly still
  if (!reduceMotion) camera.position.y += Math.sin(t * 0.35) * 0.08;
  camera.lookAt(look);
  foliage.update(camera);

  shared.uTime.value = t;
  sky.uniforms.uTime.value = t;
  rain.uniforms.uTime.value = t;
  rain.mesh.position.set(camera.position.x, 0, camera.position.z); // the rain volume travels with the viewer
  updateSky(new Date());
  water.material.uniforms.time.value = t * 0.4;
  structures.update(t, windowsOn);
  boat.update(t, windowsOn);
  mist.uniforms.uTime.value = t;

  // the flock flies ahead of the reader and settles into a chart at two stops
  const S = swarm.uniforms;
  S.uTime.value = reduceMotion ? 0 : t;
  S.uNight.value = windowsOn;
  const ahead = Math.min(camera.position.z + 46, 236);
  S.uFlock.value.set(RX(ahead) + 2, 13 + 2 * Math.sin(t * 0.2), ahead);
  S.uBar.value = THREE.MathUtils.smoothstep(nearKey(progress, WORK, 1), 0.35, 0.85);
  S.uHyp.value = THREE.MathUtils.smoothstep(nearKey(progress, RESEARCH, 1), 0.3, 0.85);

  // shadows are drawn only around what is on screen, so they stay sharp along the whole valley
  shadowAt.copy(look).sub(camera.position).setY(0).normalize().multiplyScalar(38).add(camera.position).setY(0);
  celestial.target.position.copy(shadowAt);
  celestial.position.copy(shadowAt).addScaledVector(lightDir, 260);

  // where the sun or moon sits on screen, for the light shafts
  tmpDir.copy(night > 0.5 ? sky.uniforms.uMoonDir.value : sky.uniforms.uSunDir.value).multiplyScalar(500).add(camera.position).project(camera);
  rays.uniforms.uSun.value.set(tmpDir.x * 0.5 + 0.5, tmpDir.y * 0.5 + 0.5);
  const off = Math.max(Math.abs(tmpDir.x), Math.abs(tmpDir.y));
  rays.uniforms.uStrength.value = tmpDir.z < 1 ? rayBase * (1 - THREE.MathUtils.smoothstep(off, 1.0, 1.9)) : 0;

  const stormNow = stormAt(progress);
  if ((weather.kind === 'thunderstorm' || stormNow > 0.5) && Math.random() < 0.003 + 0.004 * stormNow) flash = 1;
  flash *= 0.86;
  sky.uniforms.uFlash.value = flash * 0.6;
  hemi.intensity = fill + flash * 2; // set, never added to: updateSky does not reset it every frame
  composer.render();
}

function onResize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  swarm.uniforms.uScale.value = mist.uniforms.uScale.value = innerHeight * renderer.getPixelRatio();
  // a narrow screen sees less of the wide charts: open the lens and shrink the chart
  const narrow = camera.aspect < 1;
  camera.fov = narrow ? 68 : 50;
  swarm.uniforms.uFit.value = narrow ? 0.68 : 1;
  swarm.uniforms.uBarAt.value.set(RX(HOUSE_Z) + (narrow ? 4 : 13), narrow ? 21 : 9.5, HOUSE_Z + 16);
  swarm.uniforms.uHypAt.value.y = narrow ? 30 : 11; // above the words, which fill the lower half of a phone
  camera.updateProjectionMatrix();
  readScroll();
}
addEventListener('resize', onResize);
onResize(); // the window may have changed size while data.json was loading

refreshEnvironment();
renderer.setAnimationLoop(frame);
document.addEventListener('visibilitychange', () => renderer.setAnimationLoop(document.hidden ? null : frame));
document.body.classList.add('ready');
if (import.meta.env.DEV) window.__valley = { scene, bloom, rays, composer, camera, renderer }; // dev-only handle for debugging
