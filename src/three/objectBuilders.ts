import * as THREE from 'three';
import type { Object3DBlueprint, Object3DPart } from '../shared/types';
import { createLabelTexture, createWoodTexture } from './studioCore';

export interface AnimatedPartHandle {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  explodeOffset: THREE.Vector3;
  motion: string;
}

export interface BuiltObjectResult {
  group: THREE.Group;
  handles: AnimatedPartHandle[];
}

function registerPart(
  group: THREE.Group,
  handles: AnimatedPartHandle[],
  obj: THREE.Object3D,
  explode: [number, number, number] = [0, 0, 0],
  motion = 'none'
): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  group.add(obj);
  handles.push({
    object: obj,
    basePos: obj.position.clone(),
    baseRot: obj.rotation.clone(),
    explodeOffset: new THREE.Vector3(...explode),
    motion,
  });
}

function stdMat(
  color: string | number,
  roughness = 0.65,
  metalness = 0.05,
  extra?: Partial<THREE.MeshStandardMaterialParameters>
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function buildRamen(renderer: THREE.WebGLRenderer): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  // Ceramic bowl via LatheGeometry
  const bowlPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.24, 0),
    new THREE.Vector2(0.25, 0.08),
    new THREE.Vector2(0.46, 0.25),
    new THREE.Vector2(0.54, 0.44),
    new THREE.Vector2(0.5, 0.44),
    new THREE.Vector2(0.42, 0.26),
    new THREE.Vector2(0.2, 0.1),
    new THREE.Vector2(0, 0.1),
  ];
  const bowl = new THREE.Mesh(
    new THREE.LatheGeometry(bowlPts, 32),
    stdMat('#223042', 0.28, 0.08, { side: THREE.DoubleSide })
  );
  registerPart(g, h, bowl, [0, -0.14, 0]);

  // Decorative vermilion rim band
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.52, 0.018, 12, 36),
    stdMat('#b83b2d', 0.3, 0.12)
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.435;
  registerPart(g, h, rim, [0, -0.05, 0]);

  // Broth disc
  const broth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.465, 0.43, 0.04, 28),
    stdMat('#c88a45', 0.12, 0.05, { transparent: true, opacity: 0.94 })
  );
  broth.position.y = 0.33;
  registerPart(g, h, broth, [0, 0.08, 0], 'bob');

  // Curled noodles
  const noodleGroup = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.28 + i * 0.05, 0.35, -0.18 + (i % 2) * 0.12),
      new THREE.Vector3(-0.06 + (i % 3) * 0.06, 0.39, 0.08),
      new THREE.Vector3(0.24 - i * 0.04, 0.35, 0.22 - (i % 2) * 0.1),
    ]);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.022, 7, false),
      stdMat('#ecd08a', 0.58, 0.02)
    );
    noodleGroup.add(tube);
  }
  registerPart(g, h, noodleGroup, [0, 0.22, 0]);

  // Ajitama egg halves
  const eggGroup = new THREE.Group();
  const white = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), stdMat('#f6efe2', 0.42, 0.02));
  white.scale.set(1.1, 0.45, 0.92);
  const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), stdMat('#e08b26', 0.25, 0.02));
  yolk.position.y = 0.028;
  yolk.scale.set(1, 0.48, 1);
  eggGroup.add(white, yolk);
  eggGroup.position.set(-0.2, 0.39, -0.06);
  eggGroup.rotation.z = 0.12;
  registerPart(g, h, eggGroup, [-0.22, 0.34, -0.1]);

  // Chashu pork slices & nori sheet
  const chashu = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.028, 18), stdMat('#9c6244', 0.72, 0.02));
  chashu.position.set(0.18, 0.38, -0.12);
  chashu.rotation.z = -0.15;
  registerPart(g, h, chashu, [0.22, 0.3, -0.16]);

  const nori = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.28, 0.015),
    stdMat('#1f2f24', 0.85, 0.02)
  );
  nori.position.set(0.02, 0.47, -0.36);
  nori.rotation.x = -0.32;
  registerPart(g, h, nori, [0, 0.36, -0.25], 'sway');

  // Narutomaki swirl fishcake
  const naruto = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, 0.022, 18),
    stdMat('#fbf6ef', 0.5, 0.02)
  );
  const swirl = new THREE.Mesh(
    new THREE.TorusGeometry(0.04, 0.012, 8, 18),
    stdMat('#e37c96', 0.4, 0.02)
  );
  swirl.rotation.x = Math.PI / 2;
  swirl.position.y = 0.012;
  naruto.add(swirl);
  naruto.position.set(-0.04, 0.39, 0.22);
  registerPart(g, h, naruto, [0, 0.28, 0.22]);

  // Chopsticks resting horizontally across rim
  const woodTex = createWoodTexture(renderer, '#d8b07a', '#a87d4b');
  const stickMat = stdMat('#ffffff', 0.6, 0.02, { map: woodTex });
  for (let i = 0; i < 2; i++) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.018, 0.96, 10), stickMat);
    stick.rotation.z = Math.PI / 2 - 0.06;
    stick.rotation.y = i === 0 ? 0.08 : -0.02;
    stick.position.set(0.24, 0.46 + i * 0.005, 0.16 + i * 0.06);
    registerPart(g, h, stick, [0.18, 0.44, 0.2]);
  }

  return { group: g, handles: h };
}

function buildYunomi(renderer: THREE.WebGLRenderer): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const cupPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.18, 0),
    new THREE.Vector2(0.2, 0.07),
    new THREE.Vector2(0.26, 0.36),
    new THREE.Vector2(0.24, 0.64),
    new THREE.Vector2(0.21, 0.64),
    new THREE.Vector2(0.22, 0.36),
    new THREE.Vector2(0.15, 0.09),
    new THREE.Vector2(0, 0.09),
  ];
  const cup = new THREE.Mesh(
    new THREE.LatheGeometry(cupPts, 32),
    stdMat('#e9e2d4', 0.56, 0.04, { side: THREE.DoubleSide })
  );
  registerPart(g, h, cup, [0, -0.05, 0]);

  const glazeBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.258, 0.245, 0.22, 32, 1, true),
    stdMat('#3b5468', 0.22, 0.1, { side: THREE.DoubleSide })
  );
  glazeBand.position.y = 0.42;
  registerPart(g, h, glazeBand, [0, 0.08, 0]);

  const coaster = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.3, 0.04, 24),
    stdMat('#ffffff', 0.72, 0.04, { map: createWoodTexture(renderer, '#9a714a', '#735032') })
  );
  coaster.position.y = -0.02;
  registerPart(g, h, coaster, [0, -0.22, 0]);

  const tea = new THREE.Mesh(
    new THREE.CircleGeometry(0.205, 24),
    stdMat('#7a944a', 0.12, 0.08)
  );
  tea.rotation.x = -Math.PI / 2;
  tea.position.y = 0.52;
  registerPart(g, h, tea, [0, 0.18, 0]);

  for (let i = 0; i < 3; i++) {
    const steam = new THREE.Mesh(
      new THREE.TorusGeometry(0.05 + i * 0.02, 0.008, 6, 16, Math.PI * 1.15),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.48 })
    );
    steam.position.set((i - 1) * 0.05, 0.66 + i * 0.1, 0);
    steam.rotation.x = 0.4;
    registerPart(g, h, steam, [0, 0.28 + i * 0.08, 0], 'steam');
  }

  return { group: g, handles: h };
}

function buildHanko(renderer: THREE.WebGLRenderer): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const padBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.28, 0.08, 28),
    stdMat('#2a2623', 0.52, 0.2)
  );
  padBase.position.set(0.32, 0.04, 0);
  registerPart(g, h, padBase, [0.22, -0.06, 0]);

  const ink = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.03, 24),
    stdMat('#b83b2d', 0.78, 0.02)
  );
  ink.position.set(0.32, 0.082, 0);
  registerPart(g, h, ink, [0.22, 0.08, 0]);

  const stampWood = createWoodTexture(renderer, '#b23b2c', '#7f2419');
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.115, 0.62, 24),
    stdMat('#ffffff', 0.34, 0.08, { map: stampWood })
  );
  barrel.position.set(-0.18, 0.31, 0);
  registerPart(g, h, barrel, [-0.14, 0.22, 0], 'bob');

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.086, 20, 14),
    stdMat('#9e3023', 0.28, 0.1)
  );
  cap.position.set(-0.18, 0.62, 0);
  registerPart(g, h, cap, [-0.14, 0.38, 0], 'bob');

  const brassBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.118, 0.118, 0.055, 24),
    stdMat('#d1a954', 0.22, 0.92)
  );
  brassBand.position.set(-0.18, 0.12, 0);
  registerPart(g, h, brassBand, [-0.14, 0.08, 0], 'bob');

  return { group: g, handles: h };
}

function buildSensu(renderer: THREE.WebGLRenderer): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const ribMat = stdMat('#ffffff', 0.66, 0.04, {
    map: createWoodTexture(renderer, '#d7b483', '#a67f4d'),
  });
  const paperMat = stdMat('#f6efe2', 0.85, 0.01, { side: THREE.DoubleSide });
  const accentMat = stdMat('#b83b2d', 0.82, 0.02, { side: THREE.DoubleSide });

  const numRibs = 9;
  for (let i = 0; i < numRibs; i++) {
    const t = (i / (numRibs - 1)) - 0.5;
    const angle = t * 2.0;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.72, 0.016), ribMat);
    rib.position.set(Math.sin(angle) * 0.32, Math.cos(angle) * 0.34, i * 0.004);
    rib.rotation.z = -angle;
    registerPart(g, h, rib, [Math.sin(angle) * 0.12, -0.08, i * 0.02], 'sway');
  }

  const leaf = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.68, 28, 1, Math.PI * 0.18, Math.PI * 0.64),
    paperMat
  );
  leaf.position.set(0, 0.02, 0.025);
  registerPart(g, h, leaf, [0, 0.22, 0.12], 'sway');

  const sun = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), accentMat);
  sun.position.set(0, 0.48, 0.03);
  registerPart(g, h, sun, [0, 0.28, 0.18], 'sway');

  const pivot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.08, 16),
    stdMat('#c89f4e', 0.24, 0.9)
  );
  pivot.rotation.x = Math.PI / 2;
  pivot.position.set(0, 0.02, 0.018);
  registerPart(g, h, pivot, [0, -0.15, -0.12]);

  return { group: g, handles: h };
}

function buildDaruma(renderer: THREE.WebGLRenderer): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 28, 22),
    stdMat('#b83b2d', 0.42, 0.08)
  );
  body.scale.set(1, 1.12, 0.94);
  body.position.y = 0.39;
  registerPart(g, h, body, [0, 0, 0], 'sway');

  const face = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 22, 16),
    stdMat('#f5ead8', 0.78, 0.01)
  );
  face.scale.set(1.05, 0.78, 0.5);
  face.position.set(0, 0.49, 0.26);
  registerPart(g, h, face, [0, 0.06, 0.16], 'sway');

  // Left eye filled (goal set), right eye unpainted
  const leftEye = new THREE.Mesh(new THREE.CircleGeometry(0.052, 16), stdMat('#1f242b', 0.4, 0.05));
  leftEye.position.set(-0.085, 0.5, 0.385);
  registerPart(g, h, leftEye, [-0.05, 0.08, 0.22], 'sway');

  const rightEye = new THREE.Mesh(new THREE.RingGeometry(0.036, 0.054, 16), stdMat('#1f242b', 0.5, 0.05));
  rightEye.position.set(0.085, 0.5, 0.385);
  registerPart(g, h, rightEye, [0.05, 0.08, 0.22], 'sway');

  const trim = new THREE.Mesh(
    new THREE.TorusGeometry(0.27, 0.022, 10, 28),
    stdMat('#d4aa4d', 0.28, 0.88)
  );
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.18;
  registerPart(g, h, trim, [0, -0.14, 0]);

  const emblem = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.16),
    stdMat('#ffffff', 0.65, 0.05, {
      map: createLabelTexture(renderer, '福', undefined, { bg: '#b83b2d', fg: '#f4c869', accent: '#f4c869' }),
    })
  );
  emblem.position.set(0, 0.23, 0.355);
  registerPart(g, h, emblem, [0, -0.02, 0.18], 'sway');

  return { group: g, handles: h };
}

function buildLantern(): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const shade = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 24, 20),
    stdMat('#e05d44', 0.72, 0.02, { emissive: '#d64e34', emissiveIntensity: 0.45 })
  );
  shade.scale.set(0.92, 1.35, 0.92);
  shade.position.y = 0.48;
  registerPart(g, h, shade, [0, 0.04, 0], 'sway');

  for (let i = -2; i <= 2; i++) {
    const r = Math.sqrt(Math.max(0.1, 1 - (i * 0.28) ** 2)) * 0.298;
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.008, 6, 28),
      stdMat('#221f1c', 0.7, 0.1)
    );
    rib.rotation.x = Math.PI / 2;
    rib.position.y = 0.48 + i * 0.13;
    registerPart(g, h, rib, [0, i * 0.05, 0], 'sway');
  }

  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.07, 22), stdMat('#1f242b', 0.5, 0.2));
  capTop.position.y = 0.9;
  registerPart(g, h, capTop, [0, 0.22, 0]);

  const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.07, 22), stdMat('#1f242b', 0.5, 0.2));
  capBot.position.y = 0.06;
  registerPart(g, h, capBot, [0, -0.14, 0]);

  return { group: g, handles: h };
}

function buildSushi(renderer: THREE.WebGLRenderer): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.08, 0.62),
    stdMat('#ffffff', 0.72, 0.03, { map: createWoodTexture(renderer, '#d7b483', '#b38956') })
  );
  board.position.y = 0.06;
  registerPart(g, h, board, [0, -0.16, 0]);

  const pieces = [
    { x: -0.32, color: '#e66348' }, // salmon
    { x: 0, color: '#b92e33' }, // tuna
    { x: 0.32, color: '#e8b64c' }, // tamago
  ];
  for (const p of pieces) {
    const rice = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.1, 0.14, 8, 14),
      stdMat('#f7f3ea', 0.82, 0.01)
    );
    rice.rotation.z = Math.PI / 2;
    rice.rotation.y = Math.PI / 2;
    rice.position.set(p.x, 0.17, 0);
    rice.scale.set(0.75, 1, 1.05);
    registerPart(g, h, rice, [p.x * 0.25, 0.02, 0]);

    const fish = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.06, 0.42),
      stdMat(p.color, 0.28, 0.04)
    );
    fish.position.set(p.x, 0.255, 0);
    registerPart(g, h, fish, [p.x * 0.25, 0.22, 0], 'bob');
  }

  return { group: g, handles: h };
}

function buildOnigiri(): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const tri = new THREE.Shape();
  tri.moveTo(0, 0.62);
  tri.quadraticCurveTo(0.42, 0.18, 0.36, 0.02);
  tri.lineTo(-0.36, 0.02);
  tri.quadraticCurveTo(-0.42, 0.18, 0, 0.62);

  const riceGeo = new THREE.ExtrudeGeometry(tri, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 5,
  });
  riceGeo.center();
  const rice = new THREE.Mesh(riceGeo, stdMat('#f8f5ee', 0.85, 0.01));
  rice.position.y = 0.36;
  registerPart(g, h, rice, [0, 0.08, 0], 'bob');

  const nori = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.28, 0.46),
    stdMat('#1f2d22', 0.9, 0.02)
  );
  nori.position.set(0, 0.16, 0);
  registerPart(g, h, nori, [0, -0.14, 0.18]);

  return { group: g, handles: h };
}

function buildBento(renderer: THREE.WebGLRenderer): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.26, 0.72),
    stdMat('#221f1c', 0.28, 0.15)
  );
  box.position.y = 0.13;
  registerPart(g, h, box, [0, -0.08, 0]);

  const rice = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.14, 0.6),
    stdMat('#faf7f0', 0.82, 0.01)
  );
  rice.position.set(-0.24, 0.22, 0);
  registerPart(g, h, rice, [-0.14, 0.16, 0]);

  const ume = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 16, 12),
    stdMat('#b83b2d', 0.35, 0.04)
  );
  ume.scale.set(1, 0.65, 1);
  ume.position.set(-0.24, 0.3, 0);
  registerPart(g, h, ume, [-0.14, 0.32, 0]);

  const okazuColors = ['#e0b048', '#4f7a4e', '#c96f43'];
  for (let i = 0; i < 3; i++) {
    const piece = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.12, 0.16),
      stdMat(okazuColors[i], 0.58, 0.02)
    );
    piece.position.set(0.24, 0.23, -0.2 + i * 0.2);
    registerPart(g, h, piece, [0.18, 0.22 + i * 0.04, (i - 1) * 0.12]);
  }

  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(1.08, 0.05, 0.74),
    stdMat('#b83b2d', 0.24, 0.12, {
      map: createLabelTexture(renderer, '弁当', undefined, { bg: '#b83b2d', fg: '#f8f2e4', accent: '#d8b263' }),
    })
  );
  lid.position.set(0, 0.52, -0.24);
  lid.rotation.x = -0.35;
  registerPart(g, h, lid, [0, 0.38, -0.2], 'float');

  return { group: g, handles: h };
}

function buildChopsticks(renderer: THREE.WebGLRenderer): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const rest = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.07, 0.42),
    stdMat('#2e4057', 0.26, 0.08)
  );
  rest.position.set(-0.22, 0.035, 0);
  registerPart(g, h, rest, [0, -0.14, 0]);

  const mat = stdMat('#ffffff', 0.56, 0.04, {
    map: createWoodTexture(renderer, '#b88551', '#7d532c'),
  });
  for (let i = 0; i < 2; i++) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.026, 1.32, 12), mat);
    stick.rotation.z = Math.PI / 2;
    stick.position.set(0.1, 0.095, -0.07 + i * 0.14);
    registerPart(g, h, stick, [0, 0.18 + i * 0.08, (i === 0 ? -1 : 1) * 0.14], 'float');
  }

  return { group: g, handles: h };
}

function buildMeishi(renderer: THREE.WebGLRenderer): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const holder = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.06, 0.48),
    stdMat('#2a3545', 0.45, 0.15)
  );
  holder.position.set(-0.08, 0.03, -0.08);
  registerPart(g, h, holder, [-0.14, -0.12, -0.08]);

  const cardTex = createLabelTexture(renderer, '佐藤 健太', '株式会社 未来デザイン', {
    bg: '#fdfbf6',
    fg: '#1f242b',
    accent: '#2e4057',
  });
  const card = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.016, 0.4),
    stdMat('#ffffff', 0.65, 0.02, { map: cardTex })
  );
  card.position.set(0.08, 0.24, 0.04);
  card.rotation.x = 0.48;
  registerPart(g, h, card, [0.12, 0.24, 0.16], 'float');

  return { group: g, handles: h };
}

function buildIcCard(renderer: THREE.WebGLRenderer): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const tex = createLabelTexture(renderer, '交通系 IC', 'TOKYO TRANSIT', {
    bg: '#e8f1eb',
    fg: '#1f242b',
    accent: '#3b6e5c',
  });
  const card = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.03, 0.58),
    stdMat('#ffffff', 0.26, 0.18, { map: tex })
  );
  card.position.y = 0.34;
  card.rotation.x = 0.68;
  registerPart(g, h, card, [0, 0.2, 0.1], 'bob');

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.08, 0.8),
    stdMat('#2e4057', 0.38, 0.25)
  );
  pad.position.y = 0.04;
  registerPart(g, h, pad, [0, -0.14, 0]);

  const pulseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.29, 32),
    stdMat('#3b6e5c', 0.4, 0.2, { emissive: '#3b6e5c', emissiveIntensity: 0.45, side: THREE.DoubleSide })
  );
  pulseRing.rotation.x = -Math.PI / 2;
  pulseRing.position.y = 0.085;
  registerPart(g, h, pulseRing, [0, 0.04, 0], 'steam');

  return { group: g, handles: h };
}

function buildShinkansen(): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 0.28, 0.32),
    stdMat('#f7f8fa', 0.24, 0.2)
  );
  body.position.set(0.16, 0.22, 0);
  registerPart(g, h, body, [0.1, 0.06, 0]);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.19, 0.62, 20),
    stdMat('#f7f8fa', 0.22, 0.22)
  );
  nose.rotation.z = Math.PI / 2;
  nose.scale.set(0.75, 1, 0.85);
  nose.position.set(-0.62, 0.18, 0);
  registerPart(g, h, nose, [-0.24, 0.06, 0]);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 0.045, 0.33),
    stdMat('#2e4057', 0.3, 0.25)
  );
  stripe.position.set(0.06, 0.2, 0);
  registerPart(g, h, stripe, [0, 0.14, 0]);

  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.05, 0.42),
    stdMat('#888a8f', 0.55, 0.6)
  );
  rail.position.y = 0.025;
  registerPart(g, h, rail, [0, -0.18, 0]);

  return { group: g, handles: h };
}

function buildUmbrella(): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(0.58, 0.32, 16, 1, true),
    stdMat('#b83b2d', 0.48, 0.05, { side: THREE.DoubleSide })
  );
  canopy.position.y = 0.62;
  registerPart(g, h, canopy, [0, 0.26, 0], 'sway');

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.82, 10),
    stdMat('#403832', 0.4, 0.65)
  );
  shaft.position.y = 0.38;
  registerPart(g, h, shaft, [0, 0, 0]);

  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.075, 0.018, 8, 16, Math.PI),
    stdMat('#8f5f37', 0.52, 0.05)
  );
  handle.rotation.z = Math.PI;
  handle.position.set(-0.075, 0.02, 0);
  registerPart(g, h, handle, [0, -0.18, 0]);

  return { group: g, handles: h };
}

function buildTorii(): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const red = stdMat('#b83b2d', 0.42, 0.08);
  const dark = stdMat('#24201c', 0.55, 0.12);

  for (const x of [-0.36, 0.36]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.88, 16), red);
    pillar.position.set(x, 0.44, 0);
    registerPart(g, h, pillar, [x * 0.3, 0, 0]);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.09, 0.14, 16), dark);
    base.position.set(x, 0.07, 0);
    registerPart(g, h, base, [x * 0.3, -0.12, 0]);
  }
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.075, 0.075), red);
  nuki.position.y = 0.66;
  registerPart(g, h, nuki, [0, 0.14, 0]);

  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 0.13), red);
  kasagi.position.y = 0.88;
  registerPart(g, h, kasagi, [0, 0.28, 0]);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.04, 0.15), dark);
  cap.position.y = 0.94;
  registerPart(g, h, cap, [0, 0.36, 0]);

  return { group: g, handles: h };
}

function buildEma(renderer: THREE.WebGLRenderer, label = '合格', sub = ''): BuiltObjectResult {
  const g = new THREE.Group();
  const h: AnimatedPartHandle[] = [];

  const shape = new THREE.Shape();
  shape.moveTo(-0.56, -0.32);
  shape.lineTo(0.56, -0.32);
  shape.lineTo(0.56, 0.22);
  shape.lineTo(0, 0.46);
  shape.lineTo(-0.56, 0.22);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  geo.center();
  const board = new THREE.Mesh(
    geo,
    stdMat('#ffffff', 0.76, 0.02, { map: createWoodTexture(renderer, '#dfc092', '#b99361') })
  );
  board.position.y = 0.44;
  registerPart(g, h, board, [0, 0.06, 0], 'sway');

  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.46),
    stdMat('#ffffff', 0.78, 0.01, {
      map: createLabelTexture(renderer, label, sub, {
        bg: '#f8f0df',
        fg: '#1f242b',
        accent: '#b83b2d',
      }),
    })
  );
  face.position.set(0, 0.39, 0.058);
  registerPart(g, h, face, [0, 0.06, 0.14], 'sway');

  const cord = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.016, 8, 22, Math.PI),
    stdMat('#b83b2d', 0.85, 0.02)
  );
  cord.position.set(0, 0.84, 0);
  registerPart(g, h, cord, [0, 0.24, 0], 'sway');

  return { group: g, handles: h };
}

function buildGenericPartGeometry(part: Object3DPart): THREE.BufferGeometry {
  const d = part.dimensions;
  switch (part.geometry) {
    case 'box':
    case 'roundedBox':
      return new THREE.BoxGeometry(Math.abs(d[0] ?? 0.3), Math.abs(d[1] ?? 0.3), Math.abs(d[2] ?? 0.3));
    case 'cylinder':
      return new THREE.CylinderGeometry(
        Math.abs(d[0] ?? 0.2),
        Math.abs(d[1] ?? d[0] ?? 0.2),
        Math.abs(d[2] ?? 0.4),
        22
      );
    case 'sphere':
      return new THREE.SphereGeometry(Math.abs(d[0] ?? 0.25), 22, 16);
    case 'cone':
      return new THREE.ConeGeometry(Math.abs(d[0] ?? 0.25), Math.abs(d[1] ?? 0.5), 20);
    case 'torus':
      return new THREE.TorusGeometry(Math.abs(d[0] ?? 0.25), Math.abs(d[1] ?? 0.05), 12, 26);
    case 'capsule':
      return new THREE.CapsuleGeometry(Math.abs(d[0] ?? 0.14), Math.abs(d[1] ?? 0.32), 8, 16);
    case 'ring':
      return new THREE.RingGeometry(Math.abs(d[0] ?? 0.15), Math.abs(d[1] ?? 0.28), 28);
    case 'lathe': {
      const pts = (part.profilePoints ?? [
        [0, 0],
        [0.2, 0.1],
        [0.26, 0.35],
        [0.22, 0.5],
      ]).map(([x, y]) => new THREE.Vector2(Math.max(0.01, Math.abs(x)), y));
      return new THREE.LatheGeometry(pts, 24);
    }
    case 'tube': {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.25, 0, 0),
        new THREE.Vector3(0, Math.abs(d[0] ?? 0.2), 0),
        new THREE.Vector3(0.25, 0, 0),
      ]);
      return new THREE.TubeGeometry(curve, 16, Math.max(0.015, Math.abs(d[1] ?? 0.03)), 8, false);
    }
    case 'extrudePoly':
      return new THREE.BoxGeometry(Math.abs(d[0] ?? 0.3), Math.abs(d[1] ?? 0.2), Math.abs(d[2] ?? 0.08));
    default:
      return new THREE.BoxGeometry(0.3, 0.3, 0.3);
  }
}

export function buildObjectFromBlueprint(
  renderer: THREE.WebGLRenderer,
  blueprint: Object3DBlueprint
): BuiltObjectResult {
  switch (blueprint.slug) {
    case 'ramen':
      return buildRamen(renderer);
    case 'yunomi':
    case 'kyusu':
      return buildYunomi(renderer);
    case 'hanko':
      return buildHanko(renderer);
    case 'sensu':
      return buildSensu(renderer);
    case 'daruma':
      return buildDaruma(renderer);
    case 'lantern':
      return buildLantern();
    case 'sushi':
      return buildSushi(renderer);
    case 'onigiri':
      return buildOnigiri();
    case 'bento':
      return buildBento(renderer);
    case 'chopsticks':
      return buildChopsticks(renderer);
    case 'meishi':
      return buildMeishi(renderer);
    case 'ic_card':
      return buildIcCard(renderer);
    case 'shinkansen':
      return buildShinkansen();
    case 'umbrella':
      return buildUmbrella();
    case 'torii':
      return buildTorii();
    case 'ema':
      return buildEma(renderer, blueprint.japaneseLabel, blueprint.reading);
    default:
      break;
  }

  // Tier 3: Safe validated data-driven blueprint builder (ZERO eval / dynamic JS)
  if (blueprint.parts && blueprint.parts.length > 0) {
    const g = new THREE.Group();
    const h: AnimatedPartHandle[] = [];
    for (const part of blueprint.parts.slice(0, 14)) {
      const geo = buildGenericPartGeometry(part);
      const mat = stdMat(part.color, part.roughness, part.metalness, {
        opacity: part.opacity ?? 1,
        transparent: (part.opacity ?? 1) < 1,
        emissive: part.emissive || '#000000',
        emissiveIntensity: part.emissiveIntensity ?? 0,
        side: part.geometry === 'ring' ? THREE.DoubleSide : THREE.FrontSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(part.position[0], part.position[1], part.position[2]);
      mesh.rotation.set(part.rotation[0], part.rotation[1], part.rotation[2]);
      registerPart(g, h, mesh, part.explodeOffset ?? [0, 0.12, 0], part.motion ?? 'none');
    }
    return { group: g, handles: h };
  }

  // Tier 4 fallback: Animated wooden Ema kanji plaque
  return buildEma(renderer, blueprint.japaneseLabel, blueprint.reading || blueprint.romaji);
}
