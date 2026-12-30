// River water: a planar mirror with noise-displaced waves, depth colour from the river bed and foam at the shore.
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { groundAt } from './valley.js';
import { waterNormals } from './textures.js';

// shared with everything that floats, so leaves and boats ride the same surface
export const WAVE_GLSL = /* glsl */ `
float wave(vec2 p, float t) {
  return 0.045 * sin(p.x * 0.55 + t * 0.9) + 0.035 * sin(p.y * 0.8 - t * 1.1 + p.x * 0.3) + 0.02 * sin((p.x - p.y) * 1.7 + t * 1.6);
}`;
export const waveAt = (x, z, t) => 0.045 * Math.sin(x * 0.55 + t * 0.9) + 0.035 * Math.sin(z * 0.8 - t * 1.1 + x * 0.3) + 0.02 * Math.sin((x - z) * 1.7 + t * 1.6);

const BED = { x0: -150, z0: -90, w: 300, l: 560 };

function bedTexture(height) {
  const W = 256;
  const L = 512;
  const data = new Uint8Array(W * L);
  for (let j = 0; j < L; j++)
    for (let i = 0; i < W; i++) {
      const y = height(BED.x0 + ((i + 0.5) / W) * BED.w, BED.z0 + ((j + 0.5) / L) * BED.l);
      data[j * W + i] = 255 * THREE.MathUtils.clamp((y + 3.2) / 4, 0, 1);
    }
  const t = new THREE.DataTexture(data, W, L, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function patch(source, from, to) {
  if (!source.includes(from)) throw new Error(`Water shader changed upstream, cannot find: ${from}`);
  return source.replace(from, to);
}

export function createWater(quality, uniforms, height = groundAt) {
  const low = quality.tier === 'low';
  const geo = new THREE.PlaneGeometry(560, 560, 180, 180);
  const size = low ? 512 : quality.tier === 'mid' ? 768 : 2048;
  const water = new Water(geo, { textureWidth: size, textureHeight: size, waterNormals: waterNormals(), waterColor: 0x16323a, distortionScale: 1.5, fog: true });
  water.rotation.x = -Math.PI / 2;
  water.material.transparent = true; // shallow water shows the real river bed
  water.renderOrder = -1;
  water.position.set(0, 0, 190);
  const m = water.material;
  Object.assign(m.uniforms, uniforms, { uBed: { value: bedTexture(height) }, uShallow: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() } });
  m.uniforms.size.value = 6;
  m.vertexShader = patch(m.vertexShader, 'void main() {', `uniform float uTime;\n${WAVE_GLSL}\nvoid main() {`);
  m.vertexShader = patch(m.vertexShader, 'vec4 mvPosition =  modelViewMatrix * vec4( position, 1.0 );',
    'vec4 mvPosition = modelViewMatrix * vec4( position + vec3( 0.0, 0.0, wave( worldPosition.xz, uTime ) ), 1.0 );');
  m.fragmentShader = patch(m.fragmentShader, 'void main() {', `uniform float uTime; uniform sampler2D uBed; uniform vec3 uShallow, uFoam;\nvoid main() {`);
  m.fragmentShader = patch(m.fragmentShader, 'vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );', `
    float near = 1.0 / ( 1.0 + 0.0016 * dot( eye - worldPosition.xyz, eye - worldPosition.xyz ) );   // hand-sized ripples, only where they can be seen
    vec2 rp = worldPosition.xz;
    vec2 fine = texture2D( normalSampler, rp * 0.23 + vec2( uTime * 0.021, uTime * 0.013 ) ).xy + texture2D( normalSampler, rp.yx * 0.41 - vec2( uTime * 0.017, uTime * 0.026 ) ).xy - 1.0;
    noise.xy += fine * 0.55 * near;
    vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );`);
  m.fragmentShader = patch(m.fragmentShader, 'gl_FragColor = vec4( outgoingLight, alpha );', `
    vec2 bedUv = ( worldPosition.xz - vec2( ${BED.x0.toFixed(1)}, ${BED.z0.toFixed(1)} ) ) / vec2( ${BED.w.toFixed(1)}, ${BED.l.toFixed(1)} );
    float bed = texture2D( uBed, clamp( bedUv, 0.0, 1.0 ) ).r;               // 0.8 is the waterline
    float shallow = smoothstep( 0.42, 0.8, bed );
    outgoingLight = mix( outgoingLight, uShallow, shallow * 0.2 * ( 1.0 - reflectance ) );
    float crest = 0.8 - bed + 0.02 * sin( uTime * 0.7 + worldPosition.z * 0.35 ) + 0.03 * noise.x;
    float froth = smoothstep( 0.35, 0.75, fract( sin( dot( floor( worldPosition.xz * 14.0 ), vec2( 12.99, 78.23 ) ) ) * 43758.5 ) * 0.5 + noise.y * 0.6 + 0.2 );
    float foam = ( smoothstep( 0.03, 0.0, abs( crest - 0.012 ) ) + 0.5 * smoothstep( 0.014, 0.0, abs( crest - 0.075 ) ) ) * froth;
    outgoingLight = mix( outgoingLight, uFoam, foam * 0.5 );
    float cover = clamp( max( mix( 1.0, 0.18 + reflectance, shallow ), foam * 0.6 ), 0.0, 1.0 );
    gl_FragColor = vec4( outgoingLight, cover );`);
  const draw = water.onBeforeRender;
  let frame = 0;
  // the mirror skips the depth-of-field depth pass, and on modest GPUs redraws every other frame
  water.onBeforeRender = (renderer, scene, camera) => {
    if (!scene.overrideMaterial && frame++ % (quality.tier === 'high' ? 1 : 2) === 0) draw(renderer, scene, camera);
  };
  return water;
}
