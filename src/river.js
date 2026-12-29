// River south of downtown: PBR water with a moving procedural normal map, instanced palms that sway,
// and a nouka built from procedural geometry with a lantern that lights at night.
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { rng, waterNormals } from './textures.js';

export const RIVER_Z = 34;

function palmFrond() {
  // an arching rib with a comb of narrow leaflets on both sides
  const L = 3.2;
  const n = 18;
  const rib = (t) => [L * t * (1 - 0.18 * t), 0.9 * t - 2.1 * t * t]; // outward, height
  const v = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.6) / n;
    const [z0, y0] = rib(t);
    const [z1, y1] = rib(Math.min(t + 0.075, 1.04));
    const len = 0.95 * Math.sin(Math.PI * (0.12 + 0.82 * t)) + 0.12;
    for (const side of [-1, 1]) v.push(0, y0, z0, 0, y1, z1, side * len, y0 - len * 0.45, z0 + len * 0.55);
    const [z2, y2] = rib(Math.max(t - 0.06, 0));
    v.push(-0.04, y2, z2, 0.04, y2, z2, 0, y1, z1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

function sway(uniforms) {
  return (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
        float reach = length(position.xz) + position.y * 0.15;
        transformed.y += sin(uTime * 1.3 + ph) * 0.12 * reach;
        transformed.x += cos(uTime * 0.9 + ph) * 0.06 * reach;`);
  };
}

function boat() {
  const g = new THREE.Group();
  // hull: a crescent side profile, extruded and bevelled
  const s = new THREE.Shape();
  s.moveTo(-3.2, 0.9);
  s.quadraticCurveTo(-2.4, -0.2, 0, -0.25);
  s.quadraticCurveTo(2.4, -0.2, 3.2, 0.9);
  s.quadraticCurveTo(2.2, 0.3, 0, 0.3);
  s.quadraticCurveTo(-2.2, 0.3, -3.2, 0.9);
  const hull = new THREE.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: true, bevelSize: 0.18, bevelThickness: 0.25, bevelSegments: 4, curveSegments: 24 });
  hull.translate(0, 0, -0.55);
  const wood = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.7 });
  g.add(new THREE.Mesh(hull, wood));
  // bamboo canopy (chhoi)
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.8, 18, 1, true, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x6b5233, roughness: 0.9, side: THREE.DoubleSide }));
  roof.rotation.set(0, 0, Math.PI / 2);
  roof.rotation.order = 'ZYX';
  roof.rotation.y = Math.PI / 2;
  roof.position.set(-0.4, 0.3, 0);
  g.add(roof);
  // boatman and his pole
  const skin = new THREE.MeshStandardMaterial({ color: 0x1c1a24, roughness: 0.8 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.7, 4, 8), skin);
  body.position.set(2.1, 0.95, 0);
  const headM = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skin);
  headM.position.set(2.1, 1.55, 0);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.2), new THREE.MeshStandardMaterial({ color: 0x6b5a40 }));
  pole.position.set(2.6, 0.7, 0.2);
  pole.rotation.z = -0.45;
  g.add(body, headM, pole);
  // lantern
  const lanternMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2, 0.8), toneMapped: false });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), lanternMat);
  lantern.position.set(-2.2, 1.2, 0);
  const light = new THREE.PointLight(0xffc070, 0, 14, 1.6);
  light.position.copy(lantern.position);
  g.add(lantern, light);
  g.traverse((o) => { if (o.isMesh && o !== lantern) o.castShadow = true; });
  g.userData = { lanternMat, light };
  return g;
}

export function createRiver(uniforms, quality) {
  const group = new THREE.Group();
  const normals = waterNormals();
  const plane = new THREE.PlaneGeometry(420, 22);
  // a true mirror of the city (one extra scene render); phones keep the cheaper sky-only reflection
  const mirror = quality.tier !== 'low';
  const water = mirror
    ? new Water(plane, { textureWidth: 1024, textureHeight: 1024, waterNormals: normals, waterColor: 0x0a1626, sunColor: 0x000000, distortionScale: 1.1, fog: true })
    : new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ color: 0x0c1a2a, roughness: 0.2, metalness: 0.0, envMapIntensity: 0.6, normalMap: normals, normalScale: new THREE.Vector2(0.12, 0.12) }));
  if (mirror) {
    water.material.uniforms.size.value = 9;
    const draw = water.onBeforeRender;
    water.onBeforeRender = (rn, sc, cam) => { if (!sc.overrideMaterial) draw(rn, sc, cam); }; // skip the depth-of-field depth pass
  }
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.02, RIVER_Z); // just above the ground plane, which runs underneath
  water.receiveShadow = true;
  group.add(water);

  // banks and low far hills
  const bankMat = new THREE.MeshStandardMaterial({ color: 0x1d2a22, roughness: 0.95 });
  const bank = new THREE.Mesh(new THREE.PlaneGeometry(420, 60), bankMat);
  bank.rotation.x = -Math.PI / 2;
  bank.position.set(0, -0.02, RIVER_Z + 45);
  bank.receiveShadow = true;
  const hillGeo = new THREE.PlaneGeometry(1400, 160, 280, 24);
  const hp = hillGeo.attributes.position;
  const r = rng(5);
  const bumps = Array.from({ length: 22 }, () => [r() * 1400 - 700, 50 + r() * 110, 2 + r() * 6]);
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i);
    const y = hp.getY(i);
    let h = 0;
    for (const [bx, bw, bh] of bumps) h += bh * Math.exp(-((x - bx) ** 2) / (bw * bw));
    hp.setZ(i, h * Math.sin((Math.PI * (80 - y)) / 160) ** 0.8); // zero at both edges, so no cut ever shows
  }
  hillGeo.computeVertexNormals();
  const hills = new THREE.Mesh(hillGeo, new THREE.MeshStandardMaterial({ color: 0x24333a, roughness: 1 }));
  hills.rotation.x = -Math.PI / 2;
  hills.position.set(0, -0.5, RIVER_Z + 150);
  group.add(bank, hills);

  // palms: trunks and fronds as two instanced meshes, swaying in a vertex shader
  const palms = quality.tier === 'low' ? 26 : 60;
  const fronds = 15;
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.2, 6, 7, 6);
  const tp = trunkGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i) + 3;
    tp.setX(i, tp.getX(i) + 0.04 * y * y); // a gentle lean
    tp.setY(i, y);
  }
  trunkGeo.computeVertexNormals();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3d3328, roughness: 0.9 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x1f4d32, roughness: 0.7, side: THREE.DoubleSide });
  trunkMat.onBeforeCompile = sway(uniforms);
  frondMat.onBeforeCompile = sway(uniforms);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palms);
  const leaves = new THREE.InstancedMesh(palmFrond(), frondMat, palms * fronds);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i < palms; i++) {
    const far = i % 3 !== 0;
    let x = r() * 300 - 150;
    const z = far ? RIVER_Z + 13 + r() * 16 : RIVER_Z - 12 - r() * 2; // near bank sits between downtown and the water
    if (far && Math.abs(x + 14) < 12) x += 26; // keep the closing view across the river open
    const s = 0.8 + r() * 0.5;
    const yaw = r() * Math.PI * 2;
    q.setFromEuler(e.set(0, yaw, 0));
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s));
    trunks.setMatrixAt(i, m);
    const top = new THREE.Vector3(0.04 * 36 * s, 6 * s, 0).applyQuaternion(q).add(new THREE.Vector3(x, 0, z));
    for (let k = 0; k < fronds; k++) {
      const young = k % 3 === 0; // inner fronds stand up, outer ones arch over
      q.setFromEuler(e.set(young ? -0.75 : -0.1 + r() * 0.35, k * 2.4 + r() * 0.3, 0, 'YXZ'));
      const f = s * (young ? 0.75 : 0.9 + r() * 0.2);
      m.compose(top, q, new THREE.Vector3(f, f, f));
      leaves.setMatrixAt(i * fronds + k, m);
    }
  }
  trunks.castShadow = leaves.castShadow = true;
  group.add(trunks, leaves);

  // shrubs that soften the waterline between the houses and the river
  const shrubs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.8, 1), new THREE.MeshStandardMaterial({ color: 0x23462f, roughness: 1, flatShading: true }), 220);
  for (let i = 0; i < 220; i++) {
    const s = 0.5 + r() * 0.8;
    m.compose(new THREE.Vector3(r() * 260 - 130, 0.15, RIVER_Z - 11.2 + r() * 0.9), q.setFromEuler(e.set(r() * 3, r() * 3, 0)), new THREE.Vector3(s * (1 + r()), s * (0.5 + r() * 0.6), s));
    shrubs.setMatrixAt(i, m);
  }
  group.add(shrubs);

  const nouka = boat();
  group.add(nouka);
  return {
    group, nouka, water,
    update(t, night) {
      if (mirror) water.material.uniforms.time.value = t * 0.35;
      else normals.offset.set(t * 0.012, t * 0.006);
      const u = Math.sin(t / 60) * 0.5 + 0.5; // drifts slowly back and forth
      nouka.position.set(-30 + u * 60, -0.05 + Math.sin(t * 1.4) * 0.04, RIVER_Z - 2);
      nouka.rotation.set(Math.sin(t * 1.1) * 0.025, Math.cos(t / 60) > 0 ? 0 : Math.PI, Math.sin(t * 0.9) * 0.02);
      nouka.userData.light.intensity = 5 * night;
      nouka.userData.lanternMat.color.setRGB(0.4 + 1.4 * night, 0.3 + 0.9 * night, 0.1 + 0.35 * night);
    },
  };
}
