// Neon hypnogram over downtown (the profile's signature line, now in 3D) and GPU rain.
import * as THREE from 'three';

// Stylised night: (minutes, stage) 0=Wake 1=REM 2=Light 3=Deep. Illustrative, as on the profile.
const NIGHT = [[12, 0], [18, 2], [34, 3], [16, 2], [10, 1], [8, 2], [30, 3], [20, 2], [18, 1], [4, 0], [26, 2], [14, 3],
  [22, 2], [26, 1], [30, 2], [6, 0], [24, 2], [32, 1], [22, 2], [10, 0]];

export function createHypnogram({ x0 = -62, x1 = 62, y = 30, z = 12, step = 2.6 } = {}) {
  const total = NIGHT.reduce((a, [m]) => a + m, 0);
  const level = (s) => y - s * step;
  const path = new THREE.CurvePath();
  const rem = [];
  let x = x0;
  let prev = null;
  for (const [m, s] of NIGHT) {
    const x2 = x + (m * (x1 - x0)) / total;
    const a = new THREE.Vector3(x, level(s), z);
    if (prev) path.add(new THREE.LineCurve3(prev, a));
    const b = new THREE.Vector3(x2, level(s), z);
    path.add(new THREE.LineCurve3(a, b));
    if (s === 1) rem.push([a, b]);
    prev = b;
    x = x2;
  }
  const group = new THREE.Group();
  const violet = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.0, 2.6), toneMapped: false });
  const pink = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.9, 1.9), toneMapped: false });
  group.add(new THREE.Mesh(new THREE.TubeGeometry(path, NIGHT.length * 24, 0.11, 6, false), violet));
  for (const [a, b] of rem) group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 8, 0.2, 8), pink));
  return { group, violet, pink };
}

/** Rain as GPU-animated line segments: positions move in the vertex shader, nothing is updated on the CPU. */
export function createRain(count) {
  const base = new Float32Array(count * 2 * 3);
  const end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 110; // a box around the viewer (the mesh follows the camera)
    const y = Math.random() * 40;
    const z = (Math.random() - 0.5) * 110;
    base.set([x, y, z, x, y, z], i * 6);
    end[i * 2 + 1] = 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(base, 3));
  g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const uniforms = { uTime: { value: 0 }, uAmount: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime; attribute float aEnd; varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - uTime * 38.0, 40.0);
        p.x -= p.y * 0.08; // a slight slant, as if wind-blown
        p += aEnd * vec3(0.12, -1.1, 0.0);
        vA = 1.0 - aEnd * 0.7;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAmount; varying float vA;
      void main() { gl_FragColor = vec4(0.78, 0.85, 1.0, 0.32 * vA * uAmount); }`,
  });
  const lines = new THREE.LineSegments(g, mat);
  lines.frustumCulled = false;
  return { mesh: lines, uniforms };
}

/** Fireflies over the river banks at night: GPU points that wander and blink in the vertex shader. */
export function createFireflies(count, riverZ = 34) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    pos.set([(Math.random() - 0.5) * 220, 0.4 + Math.random() * 2.6, riverZ + (side < 0 ? -(11 + Math.random() * 3) : 11 + Math.random() * 8)], i * 3); // near bank stays clear of downtown
    seed[i] = Math.random() * 100;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const uniforms = { uTime: { value: 0 }, uNight: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime, uNight; attribute float aSeed; varying float vGlow;
      void main() {
        vec3 p = position + vec3(sin(uTime * 0.4 + aSeed) * 1.4, sin(uTime * 0.7 + aSeed * 2.0) * 0.5, cos(uTime * 0.3 + aSeed) * 1.4);
        vGlow = uNight * pow(max(sin(uTime * (0.8 + fract(aSeed) * 1.4) + aSeed), 0.0), 3.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = 90.0 * vGlow / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vGlow;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(0.75, 1.0, 0.45) * 2.0, smoothstep(0.5, 0.0, d) * vGlow);
      }`,
  });
  const mesh = new THREE.Points(g, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
