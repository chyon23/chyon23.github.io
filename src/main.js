import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createSky, skyColors } from './sky.js';
import { createCity, createCars, GRID_Z0, CELL } from './city.js';
import { createRiver } from './river.js';
import { createFireflies, createHypnogram, createRain } from './effects.js';
import { arcDirection, dhakaNow, fmtHours, moonPhase, skyState, LAT, LON } from './time.js';

// ---------------------------------------------------------------- quality tiers
function detectQuality() {
  const coarse = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
  const cores = navigator.hardwareConcurrency || 4;
  if (coarse) return { tier: 'low', dpr: Math.min(devicePixelRatio, 1.25), shadow: 1024, dof: false, rain: 1500 };
  if (cores < 6) return { tier: 'mid', dpr: Math.min(devicePixelRatio, 1.5), shadow: 2048, dof: true, rain: 4000 };
  return { tier: 'high', dpr: Math.min(devicePixelRatio, 2), shadow: 4096, dof: true, rain: 8000 };
}
const quality = detectQuality();
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- renderer, scene, camera
const canvas = document.querySelector('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.tier !== 'low', powerPreference: 'high-performance' });
renderer.setPixelRatio(quality.dpr);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // soft PCF is built into PCF since r18x
renderer.toneMapping = THREE.AgXToneMapping; // gentler than ACES on saturated sunsets

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.3, 2000);
scene.fog = new THREE.FogExp2(0x0b0d14, 0.006);

const shared = { uNight: { value: 0 }, uTime: { value: 0 } };
const sky = createSky();
scene.add(sky.mesh);

const celestial = new THREE.DirectionalLight(0xffffff, 2);
celestial.castShadow = true;
celestial.shadow.mapSize.set(quality.shadow, quality.shadow);
Object.assign(celestial.shadow.camera, { left: -130, right: 130, top: 110, bottom: -110, near: 10, far: 500 });
celestial.shadow.bias = -0.0004;
celestial.shadow.normalBias = 0.04;
scene.add(celestial, celestial.target);
const hemi = new THREE.HemisphereLight(0x8899cc, 0x10131a, 0.6);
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
const composer = new EffectComposer(renderer);
composer.setPixelRatio(quality.dpr);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.5, 0.88);
composer.addPass(bloom);
const bokeh = new BokehPass(scene, camera, { focus: 40, aperture: 0.000035, maxblur: 0.0028 });
bokeh.enabled = quality.dof && !reduceMotion;
composer.addPass(bokeh);
composer.addPass(new OutputPass());

// ---------------------------------------------------------------- content and scroll path
const data = await fetch(`${import.meta.env.BASE_URL}data.json`).then((r) => r.json());
const city = createCity(data.days, quality, shared);
scene.add(city.group);
const cars = createCars();
scene.add(cars.group);
const river = createRiver(shared, quality);
scene.add(river.group);
const hypno = createHypnogram({ z: GRID_Z0 + 7 });
scene.add(hypno.group);
const rain = createRain(quality.rain);
scene.add(rain.mesh);
const fireflies = createFireflies(quality.tier === 'low' ? 90 : 260);
scene.add(fireflies.mesh);

const peak = city.special.peak ?? { x: 50, z: 10, h: 10 };
// one key view per page section: camera position, look-at target
const KEYS = [
  [[0, 40, -104], [0, 20, 30]],                                 // hero: over the rooftops toward downtown and the sky
  [[-58, 28, -16], [-14, 1, 12]],                               // contribution city
  [[-40, 2.6, -1.4], [-18, 2.8, 7]],                            // street level, projects
  [[-4, 1.75, -2.1], [16, 1.9, 2.4]],                           // monsoon walk, eye level, behind the lamp line
  [[peak.x - 15, 5, -2.5], [peak.x, peak.h * 0.55, peak.z]],     // busiest day, from the avenue sidewalk
  [[30, 21, -5], [-4, 27, GRID_Z0 + 7]],                        // research: the hypnogram
  [[-14, 5, 57], [4, 12, 6]],                                   // river, looking back at the city
];
const posCurve = new THREE.CatmullRomCurve3(KEYS.map(([p]) => new THREE.Vector3(...p)), false, 'centripetal');
const tgtCurve = new THREE.CatmullRomCurve3(KEYS.map(([, t]) => new THREE.Vector3(...t)), false, 'centripetal');
const sections = [...document.querySelectorAll('.panel')];
const MONSOON = 3; // index of the monsoon walk in KEYS and in the page
// how deep we are in the monsoon section: 1 at its key view, fading over half a section either side
const stormAt = (u) => THREE.MathUtils.clamp(1 - Math.abs(u * (KEYS.length - 1) - MONSOON) * 1.4, 0, 1);

let target = 0;
let progress = 0;
function readScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  target = max > 0 ? scrollY / max : 0;
}
addEventListener('scroll', readScroll, { passive: true });
readScroll();
progress = target;

const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in', e.isIntersecting)), { threshold: 0.35 });
sections.forEach((s) => io.observe(s));

// ---------------------------------------------------------------- facts into the page
const fmtDate = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
document.querySelector('[data-total]').textContent = data.total;
document.querySelector('[data-busiest]').textContent = fmtDate(data.busiest[0]);
document.querySelector('[data-busiest-n]').textContent = data.busiest[1];
document.querySelector('[data-repos]').textContent = data.repos;
document.querySelector('[data-lang]').textContent = `${data.languages[0][0]} ${Math.round(data.languages[0][1])}%`;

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
  river.water.material.roughness = 0.2 + 0.3 * night; // a soft moon glade instead of a glare
  windowsOn = THREE.MathUtils.smoothstep(-s.elev, -0.35, 0.25);
  U.uNight.value = night;
  U.uCover.value = Math.max(weather.kind === 'clear' ? 0.12 : weather.cover, storm);
  U.uPhase.value = moonPhase(now);

  const sunS = s.p ?? (s.morning ? 0 : 1);
  const sunDir = new THREE.Vector3(...arcDirection(sunS, s.maxElev));
  if (s.p === null) sunDir.y = Math.min(s.elev * 0.3, -0.02);
  sunDir.normalize();
  U.uSunDir.value.copy(sunDir);
  const sunWarm = new THREE.Color('#FFB184').lerp(new THREE.Color('#FFF3D6'), Math.max(s.elev, 0) / 0.6);
  U.uSunCol.value.copy(sunWarm);
  U.uSunVis.value = THREE.MathUtils.clamp(s.elev * 4 + 0.6, 0, 1) * (1 - gloom * 0.9);
  // the moon drifts east to west low in the southern sky, where the opening view looks (artistic, not astronomical)
  const mq = s.q ?? 0.5;
  const moonDir = new THREE.Vector3(0.38 - 0.76 * mq, 0.16 + 0.1 * Math.sin(Math.PI * mq), 1).normalize();
  U.uMoonDir.value.copy(moonDir);

  // one shadow-casting light: the sun by day, the moon by night
  const useSun = s.elev > -0.15;
  tmpDir.copy(useSun ? sunDir : moonDir);
  if (!useSun) tmpDir.x -= 1.1; // moonlight rakes across the facades; head-on it flattens them
  celestial.position.copy(tmpDir.normalize()).multiplyScalar(260);
  const moonLight = 1.5 * Math.sin(Math.PI * U.uPhase.value) + 0.5;
  celestial.color.copy(useSun ? sunWarm : new THREE.Color('#9fb0ff'));
  celestial.intensity = useSun ? 4.2 * THREE.MathUtils.clamp(s.elev * 3 + 0.3, 0, 1) * (1 - gloom * 0.7) : moonLight * (1 - Math.max(weather.cover * 0.7, storm * 0.85));
  hemi.color.copy(mid).lerp(new THREE.Color(0x7f93dc), Math.max(night * 0.85, 0.7 * (1 - Math.min(Math.abs(s.elev) / 0.5, 1)))); // moonlit fill: buildings stay readable after dark
  fill = 0.18 + 0.32 * Math.max(s.elev, 0) + night * 0.7 * (1 - storm * 0.7) + (gloom ? 0.25 : 0); // low fill keeps sun shadows readable
  renderer.toneMappingExposure = 1.0 + night * 0.1;

  scene.fog.color.copy(low).lerp(new THREE.Color(0x7d8494), 0.35 * (1 - night)); // muted haze, not a red wall at sunset
  scene.fog.density = 0.003 + night * 0.0015 + storm * 0.007 + (weather.kind === 'fog' ? 0.012 : weather.kind === 'haze' ? 0.006 : liveWet ? 0.004 : 0);
  const amount = Math.max(weather.kind === 'drizzle' ? 0.5 : liveWet ? 1 : 0, storm);
  rain.uniforms.uAmount.value = amount;
  rain.mesh.visible = amount > 0.01;

  shared.uNight.value = windowsOn;
  city.headMat.color.setRGB(0.25 + 2.2 * windowsOn, 0.2 + 1.6 * windowsOn, 0.12 + 0.9 * windowsOn);
  hypno.violet.color.setRGB(0.5 + 0.8 * night, 0.4 + 0.6 * night, 1.0 + 1.6 * night);
  const wetness = Math.max(liveWet ? 0.6 : 0, storm);
  city.roadMat.roughness = 1 - 0.8 * wetness; // the asphalt turns into a mirror
  city.roadMat.normalScale.setScalar(0.18 * wetness);
  city.lampGlints.material.opacity = 0.16 * wetness * windowsOn; // lamp reflections streak across wet asphalt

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
    if (bokeh.enabled) bokeh.enabled = false;
    else if (renderer.getPixelRatio() > 1) {
      renderer.setPixelRatio(1);
      composer.setPixelRatio(1);
    }
  }
}

// ---------------------------------------------------------------- loop
const timer = new THREE.Timer();
timer.connect(document);
const look = new THREE.Vector3();
const focusPoint = new THREE.Vector3();
let flash = 0;
function frame() {
  timer.update();
  const dt = Math.min(timer.getDelta(), 0.1);
  const t = timer.getElapsed();
  adapt(dt);
  progress += (target - progress) * (reduceMotion ? 1 : 1 - Math.exp(-dt * 3.2));

  posCurve.getPoint(progress, camera.position);
  tgtCurve.getPoint(progress, look);
  // a slow breathing drift so the view is never perfectly still
  if (!reduceMotion) camera.position.y += Math.sin(t * 0.35) * 0.25;
  camera.lookAt(look);
  focusPoint.copy(look);
  bokeh.uniforms.focus.value = camera.position.distanceTo(focusPoint);

  shared.uTime.value = t;
  sky.uniforms.uTime.value = t;
  rain.uniforms.uTime.value = t;
  rain.mesh.position.set(camera.position.x, 0, camera.position.z); // the rain volume travels with the viewer
  city.roadMat.normalMap.offset.set(t * 0.05, t * 0.4);
  fireflies.uniforms.uTime.value = t;
  fireflies.uniforms.uNight.value = night;
  updateSky(new Date());
  cars.update(t, windowsOn);
  river.update(t, night);
  if (city.special.beacon) city.special.beacon.visible = Math.floor(t * 1.2) % 2 === 0;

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
  readScroll();
}
addEventListener('resize', onResize);
onResize(); // the window may have changed size while data.json was loading

refreshEnvironment();
renderer.setAnimationLoop(frame);
document.addEventListener('visibilitychange', () => renderer.setAnimationLoop(document.hidden ? null : frame));
document.body.classList.add('ready');
console.info(`quality: ${quality.tier}, week grid starts at x=${city.x0.toFixed(1)}, cell ${CELL}`);
if (import.meta.env.DEV) window.__city = { scene, bokeh, bloom, camera, renderer }; // dev-only handle for debugging
