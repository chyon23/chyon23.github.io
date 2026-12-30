// One person on a bamboo platform over the river, a sensor band on the wrist: asleep at night (the thesis),
// at a laptop by day (the web work), with tea at dawn.
import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { bark, rng, straw } from '../src/textures.js';

const { smoothstep } = THREE.MathUtils;

/** Nakshi kantha: running stitches in rows and a few concentric diamonds. */
function kantha() {
  const c = document.createElement('canvas');
  [c.width, c.height] = [1024, 512];
  const g = c.getContext('2d');
  g.fillStyle = '#8f2f2c';
  g.fillRect(0, 0, 1024, 512);
  g.lineWidth = 3;
  g.setLineDash([11, 9]);
  g.strokeStyle = 'rgba(246,226,190,.5)';
  for (let y = 10; y < 512; y += 17) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  for (let x = 128; x < 1024; x += 256) for (const y of [128, 384]) [['#f3d9a0', 96], ['#e7a24a', 70], ['#f7efe0', 44], ['#4f8a86', 20]].forEach(([col, r]) => {
    g.strokeStyle = col; g.lineWidth = 7;
    g.beginPath(); g.moveTo(x - r, y); g.lineTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.closePath(); g.stroke();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Code on the laptop screen: coloured bars, no text to misread at this size. */
function codeScreen() {
  const c = document.createElement('canvas');
  [c.width, c.height] = [256, 160];
  const g = c.getContext('2d');
  g.fillStyle = '#10182b';
  g.fillRect(0, 0, 256, 160);
  const r = rng(6);
  for (let y = 12; y < 150; y += 13) for (let x = 14 + 16 * Math.floor(r() * 3), k = 0; k < 3; k++) {
    const w = 18 + r() * 46;
    g.fillStyle = ['#7dd3fc', '#f9a8d4', '#fcd34d', '#a5b4fc', '#86efac'][Math.floor(r() * 5)];
    g.fillRect(x, y, w, 6);
    x += w + 7;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** pose: 'asleep', 'awake' (laptop) or 'tea'; roof: a thatched shelter for the rain. */
export function createPerson(kind, roof) {
  const awake = kind !== 'asleep';
  const group = new THREE.Group();
  const s = 1.45; // a little larger than life, to be read at banner size
  group.scale.setScalar(s);
  const wood = new THREE.MeshStandardMaterial({ map: bark(), color: 0xa9825a, roughness: 0.9 });
  const cotton = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x8a5a3e, roughness: 0.6 });
  const put = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, to = group) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
    return m;
  };
  const deck = 0.62;
  const r = rng(12);
  for (let i = 0; i < 9; i++) put(new THREE.CylinderGeometry(0.062, 0.062, 2.7 + r() * 0.12, 8), wood, 0, deck - 0.05, -0.5 + i * 0.125, 0, 0, Math.PI / 2);
  for (const x of [-1.15, 0, 1.15]) for (const z of [-0.45, 0.45]) put(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 8), wood, x, deck - 1.25, z);
  // +x is the left of the picture
  const y0 = deck + 0.12;
  const body = new THREE.Group();
  group.add(body);
  let band;
  const led = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
  const limb = (a, b, r0, r1, mat) => {
    const [A, B] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const m = put(new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), 14), mat, 0, 0, 0, 0, 0, 0, body);
    m.position.copy(A).lerp(B, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    return m;
  };
  const wear = (elbow, hand) => {
    const [A, B] = [new THREE.Vector3(...elbow), new THREE.Vector3(...hand)];
    const at = A.clone().lerp(B, 0.86);
    band = put(new THREE.CylinderGeometry(0.052, 0.054, 0.06, 20), new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.5 }), at.x, at.y, at.z, 0, 0, 0, body);
    band.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
    put(new THREE.CylinderGeometry(0.0555, 0.0555, 0.02, 20), led, 0, 0, 0, 0, 0, 0, band);
  };
  const hands = [];
  const pose = awake ? work : sleep;
  pose();

  function sleep() {
  put(new THREE.BoxGeometry(2.25, 0.1, 0.96, 1, 1, 1), cotton(0x9a8d76), 0, deck + 0.06, 0);
  const pillow = put(new THREE.SphereGeometry(0.3, 24, 16), cotton(0xa9a08f), 0.88, deck + 0.17, 0, 0, 0, 0.12);
  pillow.scale.set(0.75, 0.36, 1.15);

  // on the back, face to the sky
  put(new THREE.SphereGeometry(0.118, 24, 18), skin, 0.83, y0 + 0.23, 0, 0, 0, 0, body).scale.set(1.12, 1, 0.92);
  put(new THREE.SphereGeometry(0.128, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), cotton(0x17120f), 0.87, y0 + 0.235, 0, 0, 0, -1.15, body);
  put(new THREE.SphereGeometry(0.02, 10, 8), skin, 0.79, y0 + 0.345, 0, 0, 0, 0, body); // nose
  put(new THREE.CapsuleGeometry(0.05, 0.1, 4, 10), skin, 0.68, y0 + 0.17, 0, 0, 0, Math.PI / 2, body);
  put(new THREE.CapsuleGeometry(0.13, 0.3, 6, 14), cotton(0x7f93a0), 0.5, y0 + 0.13, 0, Math.PI / 2, 0, 0, body);

  const noise = new SimplexNoise({ random: rng(3) });
  const quilt = new THREE.PlaneGeometry(1.75, 1.3, 110, 80);
  const p = quilt.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [u, w] = [p.getX(i), p.getY(i)]; // u: +chest .. -feet
    const along = 0.17 + 0.08 * Math.exp(-(((u - 0.45) / 0.3) ** 2)) + 0.12 * Math.exp(-(((u + 0.12) / 0.17) ** 2)) + 0.1 * Math.exp(-(((u + 0.68) / 0.1) ** 2)); // chest, raised knees, toes
    const across = 1 - smoothstep(Math.abs(w), 0.08, 0.36);
    const folds = 0.018 * noise.noise(u * 5, w * 9) + 0.012 * noise.noise(u * 13, w * 4);
    const drop = smoothstep(Math.abs(w), 0.47, 0.6) * 0.22; // hangs over the edge
    p.setXYZ(i, u - 0.42, y0 + 0.015 + along * across + folds * (0.4 + across) - drop, -Math.sign(w) * Math.min(Math.abs(w), 0.5 + (Math.abs(w) - 0.5) * 0.2));
  }
  quilt.computeVertexNormals();
  put(quilt, new THREE.MeshStandardMaterial({ map: kantha(), roughness: 0.95, side: THREE.DoubleSide }), 0, 0, 0, 0, 0, 0, body);

  // the near arm rests on the quilt, wrist up
  const elbow = [0.22, y0 + 0.17, -0.36];
  const hand = [-0.12, y0 + 0.28, -0.24];
  limb([0.52, y0 + 0.2, -0.26], elbow, 0.062, 0.052, cotton(0x7f93a0));
  limb(elbow, hand, 0.05, 0.036, skin);
  put(new THREE.SphereGeometry(0.052, 14, 12), skin, ...elbow, 0, 0, 0, body);
  put(new THREE.SphereGeometry(0.055, 14, 12), skin, -0.17, y0 + 0.285, -0.225, 0, 0, 0, body).scale.set(1.35, 0.6, 0.9);
  wear(elbow, hand);
  }

  function work() {
    put(new THREE.BoxGeometry(2.3, 0.025, 1), cotton(0xa88a52), 0, deck + 0.03, 0); // a reed mat; the bedding is rolled up
    put(new THREE.CylinderGeometry(0.15, 0.15, 0.8, 20), new THREE.MeshStandardMaterial({ map: kantha(), roughness: 0.95 }), 0.98, deck + 0.19, 0.02, Math.PI / 2);
    body.position.set(0.28, deck + 0.04, 0.02);
    body.rotation.y = 0.68; // turned a little away, so the screen can be seen
    const [shirt, cloth] = [cotton(0x2f6f7a), cotton(0x39415c)];
    limb([0.2, 0.1, 0], [0.1, 0.5, 0], 0.17, 0.15, shirt).scale.z = 1.25;
    put(new THREE.SphereGeometry(0.16, 20, 14), shirt, 0.09, 0.53, 0, 0, 0, 0, body).scale.set(0.95, 0.75, 1.35);
    put(new THREE.SphereGeometry(0.2, 20, 14), cloth, 0.2, 0.12, 0, 0, 0, 0, body).scale.set(1, 0.7, 1.25);
    limb([0.08, 0.6, 0], [0.04, 0.72, 0], 0.055, 0.05, skin);
    const head = new THREE.Group();
    head.position.set(0.02, 0.83, 0);
    head.rotation.z = kind === 'tea' ? -0.08 : 0.28; // out over the river, or down at the screen
    body.add(head);
    put(new THREE.SphereGeometry(0.125, 24, 18), skin, 0, 0, 0, 0, 0, 0, head).scale.set(0.95, 1.12, 0.9);
    put(new THREE.SphereGeometry(0.138, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), cotton(0x17120f), 0.02, 0.018, 0, 0, 0, -1.0, head).scale.set(1, 1.08, 0.95);
    put(new THREE.SphereGeometry(0.02, 10, 8), skin, -0.122, -0.01, 0, 0, 0, 0, head);
    for (const z of [-1, 1]) { // crossed legs
      limb([0.16, 0.12, 0.12 * z], [-0.2, 0.15, 0.4 * z], 0.105, 0.08, cloth);
      put(new THREE.SphereGeometry(0.082, 14, 12), cloth, -0.2, 0.15, 0.4 * z, 0, 0, 0, body);
      limb([-0.2, 0.14, 0.4 * z], [-0.16, 0.07, -0.06 * z], 0.078, 0.055, cloth);
      const sip = kind === 'tea' && z < 0;
      const elbow = sip ? [-0.12, 0.4, -0.27] : [-0.04, 0.33, 0.27 * z];
      const hand = sip ? [-0.27, 0.6, -0.1] : kind === 'tea' ? [-0.2, 0.24, 0.36] : [-0.33, 0.35, 0.1 * z];
      limb([0.09, 0.55, 0.19 * z], elbow, 0.066, 0.055, shirt);
      put(new THREE.SphereGeometry(0.055, 14, 12), shirt, ...elbow, 0, 0, 0, body);
      limb(elbow, hand, 0.047, 0.034, skin);
      const palm = put(new THREE.SphereGeometry(0.045, 14, 12), skin, ...(kind === 'tea' ? hand : [-0.36, 0.345, 0.095 * z]), 0, 0, 0, body);
      palm.scale.set(1.3, kind === 'tea' ? 1 : 0.55, 0.9);
      if (kind !== 'tea') hands.push(palm);
      if (z < 0) wear(elbow, hand);
    }
    const tea = new THREE.MeshStandardMaterial({ color: 0x9a4f1d, roughness: 0.2 });
    if (kind === 'tea') {
      put(new THREE.CylinderGeometry(0.05, 0.04, 0.12, 16), tea, -0.32, 0.63, -0.1, 0, 0, 0, body);
      return;
    }
    // low desk, laptop, a glass of tea
    put(new THREE.BoxGeometry(0.42, 0.035, 0.74), wood, -0.52, 0.29, 0, 0, 0, 0, body);
    for (const x of [-0.7, -0.35]) for (const z of [-0.33, 0.33]) put(new THREE.BoxGeometry(0.035, 0.28, 0.035), wood, x, 0.14, z, 0, 0, 0, body);
    const metal = new THREE.MeshStandardMaterial({ color: 0x70757d, roughness: 0.45, metalness: 0.5 });
    put(new THREE.BoxGeometry(0.27, 0.016, 0.4), metal, -0.47, 0.316, 0, 0, 0, 0, body);
    const lid = new THREE.Group();
    lid.position.set(-0.605, 0.32, 0);
    lid.rotation.z = 0.3;
    body.add(lid);
    put(new THREE.BoxGeometry(0.012, 0.27, 0.4), metal, 0, 0.135, 0, 0, 0, 0, lid);
    put(new THREE.PlaneGeometry(0.375, 0.245), new THREE.MeshBasicMaterial({ map: codeScreen(), color: 0xffffff }), 0.0075, 0.137, 0, 0, Math.PI / 2, 0, lid);
    put(new THREE.CylinderGeometry(0.04, 0.032, 0.09, 16), tea, -0.42, 0.352, -0.29, 0, 0, 0, body);
  }

  if (roof) {
    for (const x of [-1.2, 1.15]) for (const z of [-0.5, 0.5]) put(new THREE.CylinderGeometry(0.035, 0.04, 1.35, 8), wood, x, deck + 0.65, z);
    const map = straw();
    for (const side of [-1, 1]) for (let k = 0; k < 3; k++) put(new THREE.BoxGeometry(2.9 - k * 0.1, 0.045, 0.34), new THREE.MeshStandardMaterial({ map, color: 0xffffff, roughness: 1 }), 0, deck + 1.36 + k * 0.13, side * (0.6 - k * 0.24), side * 0.5);
  }

  // a lantern on a post behind the pillow
  put(new THREE.CylinderGeometry(0.03, 0.035, 1.9, 8), wood, 1.3, deck + 0.4, 0.5);
  const glass = new THREE.MeshBasicMaterial();
  put(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 12), glass, 1.2, deck + 1.17, 0.42);
  put(new THREE.ConeGeometry(0.09, 0.07, 12), cotton(0x1b1a1a), 1.2, deck + 1.28, 0.42);
  const lamp = new THREE.PointLight(0xffa85c, 0, 9, 1.6);
  lamp.position.set(1.0, deck + 1.05, -0.35);
  group.add(lamp);

  return {
    group, band,
    /** a: angle in the loop; f: lamp strength, 0 by day. */
    update(a, f) {
      if (awake) hands.forEach((h, i) => { h.position.y = 0.345 + 0.012 * Math.sin(a * 18 + i * 2) * (Math.sin(a * 2) > -0.4); }); // typing, with pauses
      else {
        body.scale.y = 1 + 0.012 * Math.sin(a * 2); // two breaths per loop
        body.position.y = -y0 * (body.scale.y - 1);
      }
      lamp.intensity = 5 * f;
      glass.color.setRGB(0.55 + 2.4 * f, 0.36 + 1.3 * f, 0.18 + 0.4 * f);
      led.color.set(0x67e8f9).multiplyScalar(1.4 + 0.8 * Math.sin(a * 6));
    },
  };
}
