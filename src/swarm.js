// The swarm: thousands of points that wander like birds or fireflies, then gather into a readable chart and let go again.
// All motion happens in the vertex shader; the CPU only sets where the flock is and how far each shape has formed.
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { rng } from './textures.js';

// Stylised night: (minutes, stage) 0=Wake 1=REM 2=Light 3=Deep. Illustrative, as on the profile.
const NIGHT = [[12, 0], [18, 2], [34, 3], [16, 2], [10, 1], [8, 2], [30, 3], [20, 2], [18, 1], [4, 0], [26, 2], [14, 3],
  [22, 2], [26, 1], [30, 2], [6, 0], [24, 2], [32, 1], [22, 2], [10, 0]];

/** Points along the hypnogram, [x, y, isREM], spread evenly by length. */
function hypnogram(n, width, height) {
  const total = NIGHT.reduce((a, [m]) => a + m, 0);
  const level = (s) => height * (1 - s / 3);
  const segs = [];
  let x = -width / 2;
  let prev = null;
  for (const [m, s] of NIGHT) {
    const y = level(s);
    const x2 = x + (m / total) * width;
    if (prev !== null) segs.push([x, prev, x, y, 0]);
    segs.push([x, y, x2, y, s === 1 ? 1 : 0]);
    prev = y;
    x = x2;
  }
  return sample(segs, n);
}

/** The last 30 days of contributions as columns: real numbers from data.json. */
function lastDays(days, n, width, height) {
  const vals = days.slice(-30).map((d) => d[1]);
  const peak = Math.max(1, ...vals);
  const step = width / vals.length;
  const segs = [[-width / 2, 0, width / 2, 0, 0]];
  vals.forEach((v, i) => {
    const h = (v / peak) * height;
    const x = -width / 2 + (i + 0.5) * step;
    const best = v === peak ? 1 : 0;
    for (const k of [-1, 0, 1]) if (h > 0) segs.push([x + k * step * 0.24, 0, x + k * step * 0.24, h, best]);
  });
  return sample(segs, n);
}

function sample(segs, n) {
  const len = segs.map(([a, b, c, d]) => Math.hypot(c - a, d - b));
  const total = len.reduce((a, b) => a + b, 0);
  const out = [];
  let s = 0;
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const at = ((i + 0.5) / n) * total;
    while (s < segs.length - 1 && acc + len[s] < at) acc += len[s++];
    const f = len[s] ? (at - acc) / len[s] : 0;
    const [a, b, c, d, hot] = segs[s];
    out.push([a + (c - a) * f, b + (d - b) * f, hot]);
  }
  return out;
}

export function createSwarm(days, quality) {
  const n = { low: 4000, mid: 9000, high: 15000 }[quality.tier];
  const r = rng(99);
  const order = Array.from({ length: n }, (_, i) => i).sort(() => r() - 0.5); // neighbours in the flock land far apart
  const hyp = hypnogram(n, 64, 12);
  const bar = lastDays(days, n, 18, 7.5);
  const seed = new Float32Array(n * 4);
  const aHyp = new Float32Array(n * 3);
  const aBar = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    seed.set([r(), r(), r(), r()], i * 4);
    aHyp.set(hyp[order[i]], i * 3);
    aBar.set(bar[order[i]], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  g.setAttribute('aHyp', new THREE.BufferAttribute(aHyp, 3));
  g.setAttribute('aBar', new THREE.BufferAttribute(aBar, 3));
  const v3 = () => ({ value: new THREE.Vector3() });
  const uniforms = { uTime: { value: 0 }, uNight: { value: 0 }, uScale: { value: 800 }, uFlock: v3(), uBarAt: v3(), uHypAt: v3(), uBar: { value: 0 }, uHyp: { value: 0 }, uFit: { value: 1 }, uDay: { value: new THREE.Color('#8a2f3f') } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, // glow at night, solid specks by day
    vertexShader: /* glsl */ `
      uniform float uTime, uNight, uScale, uBar, uHyp, uFit; uniform vec3 uFlock, uBarAt, uHypAt;
      attribute vec4 aSeed; attribute vec3 aHyp, aBar;
      varying float vHot, vForm, vTwinkle;
      vec3 flock(vec3 s, float t) {
        // three nested swirls: the flock folds through itself like a murmuration
        float a = s.x * 6.2831 + t * 0.16;
        vec3 p = vec3(cos(a) * (13.0 + 12.0 * s.y), 5.0 * (s.z - 0.5), sin(a) * (9.0 + 8.0 * s.y));
        p += 4.5 * vec3(sin(p.z * 0.16 + t * 0.5), sin(p.x * 0.13 + t * 0.42) * 0.9, cos(p.x * 0.11 - t * 0.33));
        p += 1.7 * vec3(sin(p.y * 0.5 + t * 0.9 + s.z * 5.0), cos(p.z * 0.35 + t * 0.8), sin(p.x * 0.4 - t));
        return p;
      }
      float arrive(float u) { return smoothstep(0.0, 1.0, clamp(u * 1.6 - aSeed.w * 0.6, 0.0, 1.0)); }
      void main() {
        vec3 p = uFlock + flock(aSeed.xyz, uTime);
        float b = arrive(uBar), h = arrive(uHyp);
        vec3 jitter = (aSeed.xyz - 0.5) * 0.22 + 0.05 * sin(uTime * 2.0 + aSeed.yzx * 40.0);
        p = mix(p, uBarAt + vec3(-aBar.x, aBar.y, 0.0) + jitter, b); // -x: the viewer looks down +z
        p = mix(p, uHypAt + vec3(-aHyp.x, aHyp.y, 0.0) * uFit + jitter * 1.8, h);
        p.y += 5.0 * (b * (1.0 - b) + h * (1.0 - h)) * sin(aSeed.x * 6.28); // they sweep in on arcs
        vHot = mix(aBar.z * b, aHyp.z, h);
        vForm = max(b, h);
        vTwinkle = mix(0.45 + 0.55 * sin(uTime * (1.0 + aSeed.y * 2.0) + aSeed.x * 60.0), 0.9, vForm);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(uScale * mix(0.12, 0.2, uNight) * (0.7 + 0.6 * aSeed.z) * (1.0 - 0.35 * vForm) / -mv.z, 1.0, 26.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uNight; uniform vec3 uDay; varying float vHot, vForm, vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float disc = smoothstep(1.0, 0.55, d);
        float glow = exp(-d * d * 4.5) - 0.011;
        vec3 night = mix(vec3(1.0, 0.66, 0.3), vec3(1.0, 0.3, 0.5), vHot) * (1.6 - 0.75 * vForm);
        vec3 day = mix(uDay, vec3(0.75, 0.06, 0.2), vHot);
        float a = mix(disc * 0.9, glow, uNight) * mix(1.0, max(vTwinkle, 0.0), uNight);
        if (d > 1.0) discard;
        gl_FragColor = vec4(mix(day, night, uNight) * a, a * (1.0 - uNight));
      }`,
  });
  const mesh = new THREE.Points(g, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** Billboards of drifting river mist, lit by whatever light is in the sky. */
export function createMist(count, spots) {
  const r = rng(64);
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos.set(spots(r), i * 3); seed[i] = r() * 100; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uniforms = { uTime: { value: 0 }, uScale: { value: 800 }, uColor: { value: new THREE.Color() }, uAmount: { value: 0 } };
  const mesh = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uScale; attribute float aSeed; varying float vSeed, vFade;
      void main() { vSeed = aSeed; vec3 p = position + vec3(sin(uTime * 0.05 + aSeed) * 5.0, 0.0, cos(uTime * 0.04 + aSeed) * 4.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vFade = smoothstep(8.0, 34.0, -mv.z);
        gl_PointSize = min(uScale * 20.0 / -mv.z, 900.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uAmount, uTime; varying float vSeed, vFade;
      float n2(vec2 p) { return sin(p.x + sin(p.y * 1.3 + vSeed)) * sin(p.y * 1.1 + sin(p.x * 0.7 - vSeed)); }
      void main() { vec2 q = gl_PointCoord - 0.5; q.y *= 2.6; float d = length(q) * 2.0;
        float w = 0.65 + 0.35 * n2(q * 9.0 + vSeed + uTime * 0.05);
        gl_FragColor = vec4(uColor, smoothstep(1.0, 0.0, d) * w * vFade * uAmount); }`,
  }));
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** Volumetric light: brightness is dragged from the sun or moon across the frame, so trees and hills cut shafts into it. */
const full = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Light shafts from the sun or moon, plus the colour grade. The shafts are soft, so they are gathered at a third of the size; the picture itself is never scaled. */
export class LightPass extends Pass {
  constructor(buffer) {
    super();
    this.uniforms = { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uColor: { value: new THREE.Color() }, uStrength: { value: 0 }, uFloor: { value: 0.6 }, tRays: { value: null } };
    this.small = new THREE.WebGLRenderTarget(1, 1, { ...buffer, samples: 0, depthBuffer: false });
    this.gather = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: full, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse; uniform vec2 uSun; uniform vec3 uColor; uniform float uStrength, uFloor; varying vec2 vUv;
        void main() {
          const int N = 28;
          vec2 step = (uSun - vUv) / float(N) * 0.92;
          vec2 p = vUv + step * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); // dithered start hides the bands
          float sum = 0.0, w = 1.0;
          for (int i = 0; i < N; i++) {
            vec3 s = texture2D(tDiffuse, clamp(p, 0.001, 0.999)).rgb;
            sum += min(max(dot(s, vec3(0.3, 0.55, 0.15)) - uFloor, 0.0), 1.2) * w;
            w *= 0.955; p += step;
          }
          gl_FragColor = vec4(uColor * (sum / float(N)) * uStrength, 1.0);
        }`,
    }));
    this.combine = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: full, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse, tRays; uniform float uStrength; varying vec2 vUv;
        void main() {
          vec4 base = texture2D(tDiffuse, vUv);
          if (uStrength > 0.001) base.rgb += texture2D(tRays, vUv).rgb;
          base.rgb = pow(max(base.rgb, 0.0) / 0.18, vec3(1.14)) * 0.18; // gentle contrast around middle grey
          base.rgb = max(mix(vec3(dot(base.rgb, vec3(0.2126, 0.7152, 0.0722))), base.rgb, 1.22), 0.0); // a little more colour than AgX keeps
          gl_FragColor = base;
        }`,
    }));
  }
  setSize(w, h) {
    this.small.setSize(Math.ceil(w / 3), Math.ceil(h / 3));
  }
  render(renderer, write, read) {
    this.uniforms.tDiffuse.value = read.texture;
    this.uniforms.tRays.value = null; // never read a texture while drawing into it
    if (this.uniforms.uStrength.value > 0.001) {
      renderer.setRenderTarget(this.small);
      this.gather.render(renderer);
      this.uniforms.tRays.value = this.small.texture;
    }
    renderer.setRenderTarget(write);
    this.combine.render(renderer);
  }
}
