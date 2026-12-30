// GPU rain: line segments that fall in the vertex shader.
import * as THREE from 'three';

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
