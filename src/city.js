// The city. Downtown is the contribution graph: 53 weeks x 7 days, one building per day.
// All buildings are one InstancedMesh; a shader adds procedural windows (glass PBR, lit on days with pushes).
import * as THREE from 'three';
import { asphalt, ground, rng, waterNormals } from './textures.js';

export const CELL = 2.2;        // spacing of the contribution grid
export const GRID_Z0 = 5;       // first day row (z), the avenue runs in front of it
export const AVENUE_Z = 2.2;    // centre line of the avenue

const windowShader = (uniforms) => (shader) => {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute vec3 aScale; attribute float aSeed; attribute float aLit; attribute vec2 aUv;
      varying vec2 vBUv; varying vec2 vFace; varying float vSide; varying float vSeed; varying float vLit; varying float vH;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vBUv = aUv; vSeed = aSeed; vLit = aLit;
      vH = instanceMatrix[3].y + position.y * aScale.y;
      vSide = 1.0 - abs(normal.y);
      vFace = vec2(abs(normal.x) > 0.5 ? aScale.z : aScale.x, aScale.y);`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform float uNight; uniform float uTime;
      varying vec2 vBUv; varying vec2 vFace; varying float vSide; varying float vSeed; varying float vLit; varying float vH;
      float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float winMask; float winLit;`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec2 cells = max(floor(vFace / vec2(0.42, 0.5)), 1.0);
      vec2 g = vBUv * cells; vec2 f = fract(g); vec2 id = floor(g);
      // three facades: punched windows, ribbon glazing, tall vertical strips
      float style = fract(vSeed * 7.31);
      vec4 pane = style < 0.4 ? vec4(0.2, 0.8, 0.25, 0.8) : style < 0.7 ? vec4(0.03, 0.97, 0.34, 0.82) : vec4(0.26, 0.74, 0.06, 0.94);
      winMask = vSide * step(pane.x, f.x) * step(f.x, pane.y) * step(pane.z, f.y) * step(f.y, pane.w) * step(0.6, vFace.y);
      float shop = step(id.y, 0.5) * step(vH, 0.6) * step(0.001, vLit) * step(2.0, vFace.y); // lit ground floors
      winLit = max(step(h21(id + vSeed * 17.0), vLit), shop * step(h21(id + vSeed), 0.75));
      roughnessFactor = mix(roughnessFactor, 0.06 + 0.4 * uNight, winMask); // after dark the moon must not flare in the glass`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      metalnessFactor = mix(metalnessFactor, 0.6, winMask * (1.0 - winLit * uNight));`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float flick = 0.85 + 0.15 * step(0.97, h21(id + floor(uTime * 0.2) + vSeed));
      vec3 warm = mix(vec3(1.0, 0.72, 0.35), vec3(0.75, 0.85, 1.0), step(0.8, h21(id + vSeed)));
      float level = 0.45 + 1.25 * pow(h21(id + vSeed * 5.0), 2.0); // no two rooms equally bright
      totalEmissiveRadiance += warm * winMask * winLit * uNight * level * flick;
      totalEmissiveRadiance += vec3(1.0, 0.5, 0.22) * 0.1 * exp(-vH * 0.55) * vSide * uNight; // street light spilling up the walls
      diffuseColor.rgb *= mix(0.6, 1.0 - 0.22 * step(f.y, 0.07), vSide) * mix(0.72, 1.0, smoothstep(0.0, 5.0, vH)); // roofs, floor slabs, grounding
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.07, 0.1), winMask);`);
};

function buildingGeometry() {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.translate(0, 0.5, 0);
  g.setAttribute('aUv', g.attributes.uv.clone());
  return g;
}

/** Contribution buildings + procedural filler city around them. */
export function createCity(days, quality, uniforms) {
  const r = rng(23);
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  const peak = Math.max(1, ...days.map((d) => d[1]));
  const x0 = -((weeks.length - 1) * CELL) / 2;

  const items = []; // [x, z, w, h, d, lit, colour]
  const special = {};
  weeks.forEach((wk, i) =>
    wk.forEach(([iso, c], j) => {
      const x = x0 + i * CELL;
      const z = GRID_Z0 + j * CELL;
      const h = c ? 2.2 + 16 * Math.sqrt(c / peak) : 0.7 + r() * 0.9;
      const tint = c ? 0.32 + r() * 0.08 : 0.2 + r() * 0.08;
      items.push([x, z, 1.55, h, 1.55, c ? Math.min(0.3 + c / 10, 0.9) : 0, tint, iso, c]);
      if (c === peak) special.peak = { x, z, h, iso, c };
    }),
  );
  const tops = [];  // [x, y, z, w, d] of flat roofs that get clutter
  const filler = quality.tier === 'low' ? 260 : 620;
  let placed = 0;
  while (placed < filler) {
    const x = (r() - 0.5) * 200;
    const z = -6 - r() * 90;
    if (Math.abs(x % 24) < 2.5) continue; // leave cross streets
    const dist = Math.hypot(x / 100, (z + 30) / 60);
    const h = (3 + r() * 9) * (1.6 - Math.min(dist, 1.2)) + (r() < 0.05 ? 14 : 0);
    const w = 2 + r() * 2.5;
    const d = 2 + r() * 2.5;
    const H = Math.max(h, 1.2);
    const lit = r() < 0.85 ? 0.12 + r() * 0.4 : 0.03;
    const tint = 0.2 + r() * 0.2;
    items.push([x, z, w, H, d, lit, tint]);
    let y = H;
    if (H > 9) { // towers step back towards the top
      const up = H * (0.18 + r() * 0.2);
      items.push([x, z, w * 0.68, up, d * 0.68, lit, tint, null, 0, y]);
      y += up;
    }
    tops.push([x, y, z, w * (y > H ? 0.68 : 1), d * (y > H ? 0.68 : 1)]);
    placed++;
  }

  const geo = buildingGeometry();
  const n = items.length;
  const aScale = new Float32Array(n * 3);
  const aSeed = new Float32Array(n);
  const aLit = new Float32Array(n);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.08, envMapIntensity: 0.55 });
  mat.onBeforeCompile = windowShader(uniforms);
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  items.forEach(([x, z, w, h, d, lit, tint, , , y = 0], k) => {
    m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(w, h, d));
    mesh.setMatrixAt(k, m);
    c.setHSL(r() < 0.45 ? 0.04 + r() * 0.07 : 0.55 + r() * 0.12, 0.1 + r() * 0.18, tint); // brick and plaster among the concrete
    mesh.setColorAt(k, c);
    aScale.set([w, h, d], k * 3);
    aSeed[k] = r();
    aLit[k] = lit;
  });
  geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(aScale, 3));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1));
  geo.setAttribute('aLit', new THREE.InstancedBufferAttribute(aLit, 1));
  mesh.castShadow = mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.add(mesh);

  // quiet days are little houses: hipped roofs in tin, clay and moss
  const homes = items.filter((it) => it[7] && !it[8]);
  const roofGeo = new THREE.ConeGeometry(0.7072, 1, 4);
  roofGeo.rotateY(Math.PI / 4);
  roofGeo.translate(0, 0.5, 0);
  const roofs = new THREE.InstancedMesh(roofGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, flatShading: true }), homes.length);
  const roofColours = ['#8a4632', '#6d3b30', '#4f6470', '#3f5a4a', '#8a6a42'];
  homes.forEach(([x, z, w, h, d], k) => {
    m.compose(new THREE.Vector3(x, h, z), new THREE.Quaternion(), new THREE.Vector3(w * 1.2, 0.45 + r() * 0.3, d * 1.2));
    roofs.setMatrixAt(k, m);
    roofs.setColorAt(k, c.set(roofColours[Math.floor(r() * roofColours.length)]));
  });
  roofs.castShadow = roofs.receiveShadow = true;

  // rooftop water tanks and stair heads, and masts with red lights on the tallest towers
  const box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x4a4d58, roughness: 0.9 }), tops.length);
  const tank = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.28, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.5 }), tops.length);
  const tall = tops.filter(([, y]) => y > 15);
  const masts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.07, 3, 5), new THREE.MeshStandardMaterial({ color: 0x555b66 }), tall.length);
  const mastTips = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.25, 0.2), toneMapped: false }), tall.length);
  tops.forEach(([x, y, z, w, d], k) => {
    m.compose(new THREE.Vector3(x + w * 0.18, y + 0.3, z - d * 0.15), new THREE.Quaternion(), new THREE.Vector3(w * 0.4, 0.6, d * 0.35));
    box.setMatrixAt(k, m);
    tank.setMatrixAt(k, m.makeTranslation(x - w * 0.28, y + 0.3, z + d * 0.25));
  });
  tall.forEach(([x, y, z], k) => {
    masts.setMatrixAt(k, m.makeTranslation(x, y + 1.5, z));
    mastTips.setMatrixAt(k, m.makeTranslation(x, y + 3, z));
  });
  box.castShadow = tank.castShadow = true;
  group.add(roofs, box, tank, masts, mastTips);

  // rooftop beacon on the busiest day
  if (special.peak) {
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.4, 0.4), toneMapped: false }));
    beacon.position.set(special.peak.x, special.peak.h + 0.9, special.peak.z);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.9), new THREE.MeshStandardMaterial({ color: 0x555b66 }));
    mast.position.set(special.peak.x, special.peak.h + 0.45, special.peak.z);
    group.add(beacon, mast);
    special.beacon = beacon;
  }

  // ground, avenue and a wet asphalt PBR road
  const groundMat = new THREE.MeshStandardMaterial({ map: ground(), roughness: 0.95 });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), groundMat); // reaches the horizon, no visible edge
  g.rotation.x = -Math.PI / 2;
  g.position.set(0, -0.03, 0);
  g.receiveShadow = true;
  const road = asphalt();
  const ripples = waterNormals(128);
  ripples.repeat.set(300, 5); // fine ripples: ~0.9 units per tile, no visible grid
  const roadMat = new THREE.MeshStandardMaterial({ map: road.map, roughnessMap: road.roughnessMap, roughness: 1, metalness: 0.05,
    normalMap: ripples, normalScale: new THREE.Vector2(0, 0) }); // ripples only show when the road is wet
  const avenue = new THREE.Mesh(new THREE.PlaneGeometry(260, 4.2), roadMat);
  avenue.rotation.x = -Math.PI / 2;
  avenue.position.set(0, 0.01, AVENUE_Z);
  avenue.receiveShadow = true;
  group.add(g, avenue);

  // street lamps along the avenue: instanced poles and glowing heads
  const lampCount = 34;
  const quayCount = 40; // a second row along the river, mirrored in the water
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.07, 3.2, 6), new THREE.MeshStandardMaterial({ color: 0x3a3f4a, metalness: 0.6, roughness: 0.4 }), lampCount + quayCount);
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.5), toneMapped: false });
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 8), headMat, lampCount + quayCount);
  for (let i = 0; i < lampCount; i++) {
    const x = -125 + i * 7.6;
    m.makeTranslation(x, 1.6, AVENUE_Z - 2.5);
    pole.setMatrixAt(i, m);
    m.makeTranslation(x, 3.25, AVENUE_Z - 2.5);
    head.setMatrixAt(i, m);
  }
  for (let i = 0; i < quayCount; i++) {
    const x = -117 + i * 6;
    pole.setMatrixAt(lampCount + i, m.makeTranslation(x, 1.6, 22.2));
    head.setMatrixAt(lampCount + i, m.makeTranslation(x, 3.25, 22.2));
  }
  pole.castShadow = true;
  group.add(pole, head);

  // wet-road reflections of the lamps: long soft streaks on the asphalt (screen-space reflections would cost far more)
  const [gc, gg] = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; return [c, c.getContext('2d')]; })();
  const grad = gg.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  gg.fillStyle = grad;
  gg.fillRect(0, 0, 64, 64);
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffc98a, alphaMap: new THREE.CanvasTexture(gc), transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false });
  const glintGeo = new THREE.PlaneGeometry(0.55, 4.5);
  glintGeo.rotateX(-Math.PI / 2);
  glintGeo.rotateY(Math.PI / 2); // long axis along the avenue, toward a viewer walking it
  const lampGlints = new THREE.InstancedMesh(glintGeo, glintMat, lampCount);
  for (let i = 0; i < lampCount; i++) {
    m.makeTranslation(-125 + i * 7.6 + 2.4, 0.03, AVENUE_Z - 1.2);
    lampGlints.setMatrixAt(i, m);
  }
  group.add(lampGlints);

  return { group, mesh, special, headMat, roadMat, lampGlints, x0, weeks: weeks.length };
}

// A few cars, unhurried, one lane, far apart (as on the profile).
export function createCars() {
  const body = new THREE.Group();
  const cars = [];
  const colours = [0x67e8f9, 0xfbbf24, 0xa78bfa];
  colours.forEach((hex, i) => {
    const car = new THREE.Group();
    const paint = new THREE.MeshPhysicalMaterial({ color: hex, metalness: 0.6, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 1.1), paint);
    lower.position.y = 0.45;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.45, 1.0),
      new THREE.MeshPhysicalMaterial({ color: 0x0b0d14, metalness: 0.2, roughness: 0.05, clearcoat: 1 }));
    cabin.position.set(-0.1, 0.92, 0);
    const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.2, 14);
    wheelGeo.rotateX(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    for (const [wx, wz] of [[0.75, 0.5], [-0.75, 0.5], [0.75, -0.5], [-0.75, -0.5]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.24, wz);
      car.add(w);
    }
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.1, 1.4), toneMapped: false });
    const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.2, 0.2), toneMapped: false });
    for (const z of [0.36, -0.36]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.22), lamp);
      h.position.set(1.21, 0.5, z);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.22), tail);
      t.position.set(-1.21, 0.5, z);
      car.add(h, t);
    }
    // headlight pool on the road (additive quad, visible at night)
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.2),
      new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(3.6, 0.03, 0);
    car.add(lower, cabin, pool);
    car.traverse((o) => { if (o.isMesh && o !== pool) o.castShadow = true; });
    car.userData = { offset: i / colours.length, pool };
    body.add(car);
    cars.push(car);
  });
  return {
    group: body,
    update(t, night) {
      for (const car of cars) {
        const u = (t / 95 + car.userData.offset) % 1; // ~95 s to cross the whole avenue
        car.position.set(-120 + u * 240, 0, AVENUE_Z - 0.9);
        car.userData.pool.material.opacity = 0.22 * night;
      }
    },
  };
}
