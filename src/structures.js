// Procedural buildings and the boat: stilt houses with thatched roofs, jetties, lanterns and a nouka.
import * as THREE from 'three';
import { groundAt, riverHalf, riverX } from './valley.js';
import { rng } from './textures.js';
import { waveAt } from './water.js';

const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a32, roughness: 0.78 });
const darkWood = new THREE.MeshStandardMaterial({ color: 0x3d291c, roughness: 0.7 });
const thatch = new THREE.MeshStandardMaterial({ color: 0x9c7a48, roughness: 1, flatShading: true });
const mat = new THREE.MeshStandardMaterial({ color: 0xb8925c, roughness: 0.95 }); // woven bamboo walls
const lampGlass = new THREE.MeshBasicMaterial({ toneMapped: false });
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

function box(w, h, d, x, y, z, m = wood) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  b.castShadow = b.receiveShadow = true;
  return b;
}

function lantern(x, y, z, volume = true) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), lampGlass);
  body.scale.y = 1.25;
  g.add(body, box(0.2, 0.05, 0.2, 0, 0.23, 0, darkWood));
  if (volume) g.add(new THREE.Mesh(coneGeo, cone));
  g.position.set(x, y, z);
  return g;
}

/** Hipped thatch roof with a ragged eave, displaced so no two edges match. */
function roof(w, d, h, r) {
  const geo = new THREE.CylinderGeometry(0.16, 1, 1, 28, 7, true);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i); // 0 ridge, 1 eave
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.75; // round toward square
    const rad = (0.1 + 0.9 * t) * sq * (1 + (r() - 0.5) * 0.05);
    p.setXYZ(i, Math.cos(a) * rad * w * 0.5 + Math.cos(a) * 0.2 * w * (1 - t), h * (1 - t ** 0.85) - (t > 0.95 ? r() * 0.16 : 0), Math.sin(a) * rad * d * 0.5);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial().copy(thatch));
  m.material.side = THREE.DoubleSide;
  m.castShadow = true;
  return m;
}

function house(r) {
  const g = new THREE.Group();
  const floor = 1.5;
  g.add(box(6.4, 0.18, 5.2, 0, floor, 0));
  for (const x of [-2.9, 0, 2.9]) for (const z of [-2.3, 2.3]) g.add(box(0.2, 6, 0.2, x, floor + 2.6 - 3, z, darkWood));
  g.add(box(4.2, 2.1, 0.1, -0.7, floor + 1.14, 1.9, mat), box(4.2, 2.1, 0.1, -0.7, floor + 1.14, -1.2, mat), box(0.1, 2.1, 3.2, -2.8, floor + 1.14, 0.35, mat), box(0.1, 2.1, 3.2, 1.4, floor + 1.14, 0.35, mat));
  for (const x of [-1.8, 0.4]) { // lit shutters facing upstream
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.95), windowGlow);
    pane.rotation.y = Math.PI;
    pane.position.set(x, floor + 1.25, -1.27);
    g.add(pane);
    for (const o of [-0.22, 0, 0.22]) g.add(box(0.035, 0.95, 0.03, x + o, floor + 1.25, -1.29, darkWood));
    g.add(box(1.0, 0.06, 0.06, x, floor + 0.75, -1.29, darkWood), box(1.0, 0.06, 0.06, x, floor + 1.75, -1.29, darkWood));
  }
  for (const y of [0.45, 0.85]) g.add(box(6.2, 0.06, 0.06, 0, floor + y, -2.5, darkWood), box(0.06, 0.06, 4.8, 3.1, floor + y, 0, darkWood));
  const top = roof(9, 7.6, 2.7, r);
  top.position.y = floor + 2.2;
  g.add(top, lantern(2.3, floor + 1.95, -2.2), lantern(-2.7, floor + 1.95, -2.2));
  return g;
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
    group.add(box(0.56, 0.07, 1.5, x, 0.72 + (r() - 0.5) * 0.03, HOUSE_Z - 7));
    if (i % 4 === 0) {
      for (const s of [-0.75, 0.75]) group.add(box(0.13, i % 8 ? 2.4 : 4.6, 0.13, x, i % 8 ? 0 : 1.1, HOUSE_Z - 7 + s, darkWood));
      if (i % 8 === 0) group.add(lantern(x, 3.05, HOUSE_Z - 7 - 0.75, true));
    }
  }

  return {
    group,
    update(t, glow) {
      cone.uniforms.uNight.value = glow;
      cone.uniforms.uTime.value = t;
      const f = glow * (0.94 + 0.06 * Math.sin(t * 7) * Math.sin(t * 3.1));
      lampGlass.color.setRGB(0.55 + 2.6 * f, 0.36 + 1.4 * f, 0.18 + 0.42 * f);
      windowGlow.color.setRGB(0.16 + 1.7 * f, 0.1 + 0.88 * f, 0.06 + 0.3 * f);
      for (const l of lights) l.intensity = 15 * f;
    },
  };
}

/** The nouka: crescent hull, bamboo canopy, a sail, the boatman and a lantern. */
export function createBoat() {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-3.6, 1.15);
  s.quadraticCurveTo(-2.5, -0.2, 0, -0.28);
  s.quadraticCurveTo(2.5, -0.2, 3.6, 1.15);
  s.quadraticCurveTo(2.3, 0.35, 0, 0.32);
  s.quadraticCurveTo(-2.3, 0.35, -3.6, 1.15);
  const hull = new THREE.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: true, bevelSize: 0.18, bevelThickness: 0.25, bevelSegments: 4, curveSegments: 24 });
  hull.translate(0, 0, -0.55);
  g.add(new THREE.Mesh(hull, darkWood));
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.9, 20, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0x9a774a, roughness: 0.9, side: THREE.DoubleSide }));
  canopy.rotation.set(Math.PI / 2, 0, Math.PI / 2, 'ZXY');
  canopy.position.set(-0.7, 0.35, 0);
  g.add(canopy);
  // a patched square sail, bellied by the wind
  const sail = new THREE.PlaneGeometry(2.7, 3.1, 14, 14);
  const p = sail.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.55 * Math.cos((p.getX(i) / 2.7) * Math.PI) * Math.cos((p.getY(i) / 3.1) * Math.PI * 0.8));
  sail.computeVertexNormals();
  const cloth = new THREE.Mesh(sail, new THREE.MeshStandardMaterial({ color: 0xd9694a, roughness: 0.9, side: THREE.DoubleSide }));
  cloth.rotation.y = 0.9;
  cloth.position.set(0.9, 2.75, 0);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.6, 8), wood);
  mast.position.set(0.85, 2.3, 0);
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a1d22, roughness: 0.85 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.7, 4, 10), dark);
  body.position.set(2.5, 1.15, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), dark);
  head.position.set(2.5, 1.78, 0);
  const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.8), wood);
  oar.position.set(3.0, 0.7, 0.3);
  oar.rotation.z = -0.5;
  const lamp = lantern(-2.6, 1.7, 0, false);
  const light = new THREE.PointLight(0xffb066, 0, 14, 1.7);
  light.position.set(-2.6, 1.9, 0);
  g.add(cloth, mast, body, head, oar, lamp, light);
  g.traverse((o) => { if (o.isMesh && o.material !== lampGlass) o.castShadow = true; });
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
