// Sky dome: gradient, sun, a moon with its real phase, twinkling stars and weather-driven clouds, all in one shader.
import * as THREE from 'three';

// Same palettes as the profile banner: sky top, middle, horizon.
const SKIES = {
  night: ['#070A1E', '#1C1A4A', '#0B0D14'],
  dawn: ['#4A64A8', '#DDA99A', '#F8CB98'],
  dusk: ['#37498F', '#CC8A86', '#F5B06E'],
  day: ['#1C5FB4', '#579BDA', '#A8CDE6'],
};

const col = (h) => new THREE.Color(h);
function mixSet(a, b, f) {
  f = Math.min(Math.max(f, 0), 1);
  return a.map((c, i) => col(c).lerp(col(b[i]), f));
}

/** Sky colours for a sun elevation; heavy cloud greys them. */
export function skyColors(elev, morning, gloom) {
  const gold = SKIES[morning ? 'dawn' : 'dusk'];
  let set = elev <= 0 ? mixSet(SKIES.night, gold, 1 + elev) : mixSet(gold, SKIES.day, elev / 0.45);
  if (gloom > 0) {
    const grey = elev > 0 ? col('#333A48') : col('#0E1019');
    set = set.map((c) => c.clone().lerp(grey, gloom));
  }
  return set; // THREE.Color already converts hex to linear
}

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // always at the far plane
}`;

const frag = /* glsl */ `
uniform vec3 uTop, uMid, uLow, uSunDir, uMoonDir, uSunCol;
uniform float uNight, uTime, uCover, uPhase, uFlash, uSunVis;
varying vec3 vDir;

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = h > 0.25 ? mix(uMid, uTop, smoothstep(0.25, 0.9, h)) : mix(uLow, uMid, smoothstep(-0.05, 0.25, h));

  // stars: one candidate per cell of a direction grid, twinkling, faded near the horizon
  if (uNight > 0.0) {
    vec3 g = d * 220.0; vec3 cell = floor(g);
    float s = hash(cell);
    float star = step(0.985, s) * smoothstep(0.08, 0.3, h);
    float tw = 0.6 + 0.4 * sin(uTime * (1.0 + s * 3.0) + s * 40.0);
    float dist = length(fract(g) - 0.5);
    c += vec3(1.0) * star * tw * smoothstep(0.45, 0.0, dist) * uNight * (1.0 - uCover * 0.85) * 1.6;
  }

  // sun disc and glow
  float sd = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (smoothstep(0.99955, 0.99975, sd) * 7.0 + pow(sd, 1400.0) * 0.9 + pow(sd, 60.0) * 0.16 + pow(sd, 9.0) * 0.12) * uSunVis;

  // moon with its phase: a sphere lit from an angle set by the synodic phase
  float md = dot(d, uMoonDir);
  float R = 0.022;
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir));
  vec3 up = cross(uMoonDir, right);
  vec2 uv = vec2(dot(d, right), dot(d, up)) / R;
  float r2 = dot(uv, uv);
  if (md > 0.0 && r2 < 1.0 && uNight > 0.0) {
    vec3 n = vec3(-uv.x, uv.y, sqrt(1.0 - r2));
    float ph = uPhase * 6.2831853;
    vec3 L = vec3(sin(ph), 0.0, -cos(ph));
    float lit = smoothstep(-0.05, 0.08, dot(n, L));
    float crater = 0.85 + 0.15 * noise(uv * 4.0 + 3.0);
    c = mix(c, vec3(0.93, 0.91, 1.0) * crater * 1.15, (0.06 + lit) * uNight); // bright, but not a bloom bomb in reflections
  }
  float glow = smoothstep(0.9, 1.0, md) * uNight * sin(uPhase * 3.14159);
  c += vec3(0.55, 0.45, 0.95) * pow(max(md, 0.0), 300.0) * 0.6 * glow;

  // clouds on a plane above the city, lit by the sun or moon
  if (h > 0.02) {
    vec2 p = d.xz / h * 1.6 + vec2(uTime * 0.012, uTime * 0.004);
    float n = fbm(p);
    float cl = smoothstep(1.0 - uCover * 0.9 - 0.15, 1.0 - uCover * 0.9 + 0.25, n) * smoothstep(0.02, 0.2, h);
    vec3 cloudCol = mix(uLow * 0.6 + vec3(0.03), mix(uSunCol, vec3(1.0), 0.5), clamp(1.0 - uNight, 0.0, 1.0) * 0.8);
    cloudCol += uSunCol * pow(sd, 6.0) * 0.5 * uSunVis;
    cloudCol *= mix(1.0, 0.34 + 0.4 * n, smoothstep(0.55, 1.0, uCover)); // thick cloud is dark underneath
    c = mix(c, cloudCol, cl * 0.92);
  }
  // shooting star: one every ~9 s in the southern sky, a short streak with a fading tail
  if (uNight > 0.3) {
    float cycle = floor(uTime / 9.0);
    float f = fract(uTime / 9.0) / 0.09;
    if (f < 1.0) {
      vec3 C = normalize(vec3(0.0, 0.32, 1.0));
      vec3 Rv = normalize(cross(vec3(0.0, 1.0, 0.0), C)); vec3 Uv = cross(C, Rv);
      vec2 p = vec2(dot(d, Rv), dot(d, Uv));
      vec2 a = vec2(hash2(vec2(cycle, 1.0)) - 0.5, 0.12 + 0.18 * hash2(vec2(cycle, 2.0))) * vec2(1.1, 1.0);
      vec2 b = a + normalize(vec2(hash2(vec2(cycle, 3.0)) - 0.5, -0.45)) * 0.22;
      vec2 head = mix(a, b, f);
      vec2 ab = head - a; float k = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-5), 0.0, 1.0);
      float line = smoothstep(0.0022, 0.0, length(p - a - ab * k)) * k * k * (1.0 - f) * step(0.0, dot(d, C));
      c += vec3(0.85, 0.9, 1.0) * line * 2.5 * uNight * (1.0 - uCover);
    }
  }
  c += vec3(0.8, 0.85, 1.0) * uFlash;
  c *= 1.0 + 0.03 * (hash2(gl_FragCoord.xy) - 0.5); // finer than the eye sees, hides colour steps in the smooth sky
  gl_FragColor = vec4(c, 1.0);
}`;

export function createSky() {
  const uniforms = {
    uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uLow: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(1, 0.9, 0.7) }, uNight: { value: 0 }, uTime: { value: 0 },
    uCover: { value: 0.3 }, uPhase: { value: 0.5 }, uFlash: { value: 0 }, uSunVis: { value: 1 },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(900, 48, 24),
    new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 2; // after everything solid, so hills and trees hide most of its clouds and stars
  return { mesh, uniforms };
}
