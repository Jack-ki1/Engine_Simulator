import * as THREE from 'three';
import {
  beltRibbon,
  clipY,
  DEG,
  G,
  lerp,
  merge,
  mod,
  ringItems,
  setInst,
  smooth,
  TAU,
  thin,
  V3,
  volute,
  wrapPath,
  xf,
  type BeltPath,
  type InstItem,
} from './geometryKit';
import { createProtoMatSet } from './materials';
import type { AirflowCurves, EngineRig, LabelAnchor, PartRecord } from './engineTypes';

/* Engine constants. 1 unit = 100 mm. Crank axis = X, front (belt) = -X, exhaust = +Z, intake = -Z. */
const E = {
  PITCH: 0.97,
  R: 0.3685,
  L: 1.215,
  CH: 0.3,
  DECK: 1.92,
  BORE: 0.43,
  FIRE: [0, 480, 240, 600, 120, 360],
  IDLE: 950,
  REDLINE: 8000,
};
const CX = (i: number) => (i - 2.5) * E.PITCH;
const X_MAIN = [0, 1, 2, 3, 4, 5, 6].map((j) => (j - 3) * E.PITCH);
const Q = {
  CAM_Y: 3.16,
  CAM_Z: 0.71,
  VA: 23 * DEG,
  LV: 1.12,
  LIFT: 0.09,
  VX: 0.205,
  TY: 1.98,
  TZ: 2.02,
  xC: [-1.92, 0.98],
  xT: [-1.02, 1.88],
  PL_Y: 2.56,
  PL_Z: -2.42,
  TB_Z: -1.785,
  IC_X: -4.9,
  EX_OPEN: 130,
  EX_CLOSE: 375,
  IN_OPEN: 345,
  IN_CLOSE: 590,
};

const ASM_TO_UI: Record<string, string> = {
  BLK: 'block',
  ROT: 'rotating',
  HED: 'head',
  TRB: 'forced',
  EXH: 'exhaust',
  INT: 'intake',
  IGN: 'ignition',
};

const LAYER_T: Array<[number, number]> = [
  [0, 0],
  [0.0, 0.2],
  [0.13, 0.34],
  [0.28, 0.48],
  [0.42, 0.62],
  [0.56, 0.76],
  [0.7, 0.88],
];

const V3X = new THREE.Vector3(1, 0, 0);
const liftAt = (c: number, open: number, close: number) =>
  c > open && c < close ? Math.pow(Math.sin((Math.PI * (c - open)) / (close - open)), 2) : 0;
const pistonY = (a: number) =>
  E.R * Math.cos(a) + Math.sqrt(E.L * E.L - E.R * E.R * Math.sin(a) * Math.sin(a));

interface InternalPart {
  id: string;
  name: string;
  asm: string;
  uiAsm: string;
  layer: number;
  dir: THREE.Vector3;
  desc: string;
  group: THREE.Group;
  meshes: THREE.Mesh[];
}

interface ValveRef {
  cyl: number;
  ex: boolean;
  mesh: THREE.InstancedMesh;
  idx: number;
  all: number;
  a: THREE.Vector3;
  head: THREE.Vector3;
  q: THREE.Quaternion;
}

export function buildRB26(): EngineRig {
  const MAT = createProtoMatSet();
  const root = new THREE.Group();
  const ENG = new THREE.Group();
  // Match scene units (~2.2m span) & ground bottom of oil pan nicely on studio floor
  const SCALE = 0.255;
  ENG.scale.setScalar(SCALE);
  ENG.position.set(0.08, 0.48, 0);
  // Present front/exhaust hero 3/4 view nicely toward camera
  ENG.rotation.y = Math.PI * 0.12;
  root.add(ENG);

  const PARTS: InternalPart[] = [];
  const PID: Record<string, InternalPart> = {};
  const SPIN: Array<{ o: THREE.Object3D; k: number }> = [];
  const heatMats: THREE.MeshPhysicalMaterial[] = [];
  const cutawayGroups: THREE.Object3D[] = [];
  const CRV: Record<string, any> = {};

  const K: {
    crank?: THREE.Group;
    rods: THREE.Mesh[];
    pistons: THREE.Group[];
    valves: ValveRef[];
    mSp?: THREE.InstancedMesh;
    mBk?: THREE.InstancedMesh;
    belt?: { path: BeltPath; n: number; pitch: number; x: number; mesh: THREE.InstancedMesh };
    abelt?: { path: BeltPath; n: number; pitch: number; x: number; mesh: THREE.InstancedMesh; marks: THREE.InstancedMesh };
    turboWheels: THREE.Group[];
    plates?: THREE.InstancedMesh;
  } = { rods: [], pistons: [], valves: [], turboWheels: [] };

  const part = (id: string, name: string, asm: string, layer: number, dir: [number, number, number], desc: string) => {
    const g = new THREE.Group();
    ENG.add(g);
    const p: InternalPart = {
      id,
      name,
      asm,
      uiAsm: ASM_TO_UI[asm] || 'block',
      layer,
      dir: V3(dir[0], dir[1], dir[2]),
      desc,
      group: g,
      meshes: [],
    };
    PARTS.push(p);
    PID[id] = p;
    return p;
  };

  const reg = <T extends THREE.Mesh>(p: InternalPart, m: T): T => {
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.partId = p.id;
    p.meshes.push(m);
    return m;
  };

  const add = (p: InternalPart, geo: THREE.BufferGeometry, mat: THREE.Material, parent?: THREE.Object3D) => {
    const m = new THREE.Mesh(geo, mat);
    (parent || p.group).add(m);
    return reg(p, m);
  };

  const inst = (
    p: InternalPart,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: InstItem[],
    parent?: THREE.Object3D,
  ) => {
    const m = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach((it, i) => setInst(m, i, it));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    (parent || p.group).add(m);
    return reg(p, m);
  };

  /* ---------------- block, sump, bottom end castings ---------------- */
  let p = part(
    'BLK-01',
    'Cylinder block',
    'BLK',
    6,
    [0, -2.5, 0],
    'Cast-iron deep-skirt block: six bores in a row on top, seven main bearing webs carrying the crankshaft below.',
  );
  cutawayGroups.push(p.group);
  const sh = G.rrect(6.1, 1.4, 0.1);
  for (let i = 0; i < 6; i++) G.hole(sh, CX(i), 0, E.BORE);
  X_MAIN.forEach((x) => {
    G.hole(sh, x, 0.57, 0.045);
    G.hole(sh, x, -0.57, 0.045);
  });
  for (let i = 0; i < 6; i++) {
    G.hole(sh, CX(i) - 0.26, 0.6, 0.03);
    G.hole(sh, CX(i) + 0.26, -0.6, 0.03);
  }
  const gs: THREE.BufferGeometry[] = [G.extrudeY(sh, 0.4, E.DECK, 0, 22)];
  const sk = G.rrect(6.1, 1.96, 0.08);
  sk.holes.push(G.rrect(5.9, 1.36, 0.04));
  gs.push(G.extrudeY(sk, -0.72, 0.46, 0, 6));
  gs.push(G.extrudeX([[0.7, 0.84], [0.98, 0.46], [0.7, 0.46]], -3.05, 3.05));
  gs.push(G.extrudeX([[-0.7, 0.84], [-0.7, 0.46], [-0.98, 0.46]], -3.05, 3.05));
  X_MAIN.forEach((x) => {
    gs.push(xf(G.box(0.22, 0.5, 1.36), [x, 0.21, 0]));
    for (const s of [-1, 1]) {
      gs.push(xf(G.cbox(0.085, 1.16, 0.075, 0.02), [x, 1.3, s * 0.725]));
      gs.push(xf(G.cbox(0.075, 1.0, 0.065, 0.02), [x, -0.2, s * 0.995]));
      gs.push(xf(G.cyl(0.06, 0.05, 10, 'z'), [x, 0.62, s * 0.86]));
    }
  });
  for (const s of [-1, 1]) {
    gs.push(xf(G.cbox(6.0, 0.07, 0.06, 0.02), [0, 1.12, s * 0.72]));
    gs.push(xf(G.cbox(6.0, 0.06, 0.05, 0.02), [0, 1.78, s * 0.715]));
    gs.push(xf(G.cbox(6.16, 0.1, 0.1, 0.02), [0, -0.67, s * 0.99]));
    for (let i = 0; i < 6; i++) gs.push(xf(G.cyl(0.085, 0.07, 12, 'z'), [CX(i) + 0.3, 0.1, s * 1.0]));
    for (let i = 0; i < 5; i++)
      gs.push(xf(G.cbox(0.5, 0.045, 0.05, 0.015), [CX(i) + 0.485, 0.2 + (i % 2) * 0.12, s * 0.99], [0, 0, 0.5]));
  }
  gs.push(xf(G.cbox(0.06, 2.3, 1.5, 0.02), [-3.07, 0.75, 0]));
  const ironBlockMat = MAT.iron();
  add(p, merge(gs), ironBlockMat);

  p = part('BLK-02', 'Oil pan', 'BLK', 6, [0, -4.4, 0], 'Finned aluminium sump that stores engine oil and sheds heat through its ribs.');
  const pan = G.poly([[-3.0, -0.76], [3.0, -0.76], [3.0, -1.16], [1.05, -1.22], [0.6, -1.76], [-2.86, -1.76], [-3.0, -1.5]]);
  const aluMat = MAT.alu();
  add(
    p,
    merge([
      G.extrudeZ(pan, -0.88, 0.88, 0.04),
      xf(G.cbox(6.16, 0.06, 2.06, 0.02), [0, -0.75, 0]),
      xf(G.hex(0.07, 0.08, 'x'), [0.66, -1.6, 0], [0, 0, -0.9]),
      xf(G.cbox(0.5, 0.3, 1.2, 0.04), [2.2, -1.25, 0]),
    ]),
    aluMat,
  );
  const panFins: InstItem[] = [];
  for (let i = 0; i < 17; i++) for (const s of [-1, 1]) panFins.push({ p: [-2.7 + i * 0.2, -1.28, s * 0.905], s: [1, 1, 1] });
  inst(p, G.cbox(0.04, 0.86, 0.09, 0.012), aluMat, panFins);
  const fb: InstItem[] = [];
  for (let j = 0; j < 11; j++) fb.push({ p: [-1.15, -1.775, -0.7 + j * 0.14] });
  inst(p, G.cbox(3.3, 0.07, 0.035, 0.012), aluMat, fb);

  p = part('BLK-03', 'Oil pan bolts', 'BLK', 6, [0, -5.0, 0], 'Thirty small bolts clamp the sump to the block and squeeze its gasket evenly.');
  const pb: InstItem[] = [];
  for (let i = 0; i < 13; i++) for (const s of [-1, 1]) pb.push({ p: [-2.88 + i * 0.48, -0.78, s * 0.985], r: [Math.PI, 0, 0] });
  for (let j = 0; j < 2; j++) for (const s of [-1, 1]) pb.push({ p: [s * 3.03, -0.78, -0.4 + j * 0.8], r: [Math.PI, 0, 0] });
  const steelMat = MAT.steel();
  inst(p, G.bolt(0.038, 0.05), steelMat, pb);

  p = part('BLK-04', 'Main bearing caps', 'BLK', 6, [0, -3.3, 0], 'Seven caps bolt up under the block and hold the crankshaft in its main bearings.');
  inst(p, G.cbox(0.24, 0.42, 1.12, 0.04), ironBlockMat, X_MAIN.map((x) => ({ p: [x, -0.26, 0] })));
  const cb: InstItem[] = [];
  X_MAIN.forEach((x) => {
    for (const s of [-1, 1]) cb.push({ p: [x, -0.47, s * 0.42], r: [Math.PI, 0, 0] });
  });
  const steelDarkMat = MAT.steelDark();
  inst(p, G.bolt(0.06, 0.07), steelDarkMat, cb);

  p = part('BLK-05', 'Oil filter', 'BLK', 6, [0, -2.5, -1.0], 'Spin-on canister that strains the oil before it reaches bearings and turbos.');
  const plasticMat = MAT.plastic();
  add(p, xf(G.lathe([[0.001, 0], [0.24, 0], [0.27, 0.03], [0.27, 0.5], [0.22, 0.56], [0.12, 0.58], [0.001, 0.58]], 28, 'z'), [-0.6, 0.3, -1.6]), plasticMat);
  add(p, xf(G.cyl(0.29, 0.08, 28, 'z'), [-0.6, 0.3, -1.02]), aluMat);

  p = part('BLK-06', 'Core plugs', 'BLK', 6, [0, -2.5, 0], 'Pressed steel discs that seal the holes left in the water jacket by casting.');
  const cp: InstItem[] = [];
  for (const i of [0, 2, 4]) {
    cp.push({ p: [CX(i), 1.42, 0.705] });
    cp.push({ p: [CX(i + 1), 1.42, -0.705] });
    cp.push({ p: [CX(i), 0.75, 0.74], s: 0.7 });
  }
  inst(p, xf(G.lathe([[0.001, 0.012], [0.09, 0.012], [0.11, 0.03], [0.13, 0.03], [0.13, 0], [0.001, 0]], 20), null, [Math.PI / 2, 0, 0]), steelMat, cp);

  p = part('BLK-07', 'Engine mounts', 'BLK', 6, [0, -2.5, 0], 'Cast brackets on rubber blocks carry the engine and isolate vibration.');
  const ironDarkMat = MAT.ironDark();
  const rubberMat = MAT.rubber();
  const mg: THREE.BufferGeometry[] = [];
  const mr: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    mg.push(xf(G.cbox(0.9, 0.42, 0.34, 0.04), [-0.5, 0.05, s * 1.14]));
    mg.push(xf(G.cbox(0.5, 0.1, 0.5, 0.03), [-0.5, -0.12, s * 1.42]));
    mg.push(xf(G.cbox(0.06, 0.36, 0.5, 0.02), [-0.5, 0.02, s * 1.3], [s * 0.5, 0, 0]));
    mr.push(xf(G.cyl(0.24, 0.2, 20), [-0.5, -0.27, s * 1.42]));
    mg.push(xf(G.cyl(0.035, 0.36, 8), [-0.5, -0.3, s * 1.42]));
    mg.push(xf(G.cyl(0.26, 0.03, 20), [-0.5, -0.385, s * 1.42]));
  }
  add(p, merge(mg), ironDarkMat);
  add(p, merge(mr), rubberMat);

  p = part('BLK-08', 'Rear plate', 'BLK', 6, [0.8, -2.5, 0], 'Steel plate between block and gearbox that locates the bellhousing.');
  const rp = G.rrect(2.9, 2.5, 0.3);
  G.hole(rp, 0, -0.5, 0.5);
  const rpg = G.slabX(rp, 3.09, 0.05, 0, 20);
  rpg.translate(0, 0.5, 0);
  add(p, rpg, steelDarkMat);

  p = part('BLK-09', 'Head gasket', 'BLK', 5, [0, 0.62, 0], 'Multi-layer steel gasket sealing combustion, coolant, and oil between block and head.');
  const hg = G.rrect(6.08, 1.38, 0.1);
  for (let i = 0; i < 6; i++) G.hole(hg, CX(i), 0, E.BORE + 0.015);
  X_MAIN.forEach((x) => {
    G.hole(hg, x, 0.57, 0.05);
    G.hole(hg, x, -0.57, 0.05);
  });
  add(p, G.extrudeY(hg, E.DECK, E.DECK + 0.02, 0, 22), MAT.gasket());

  p = part('BLK-10', 'Starter motor', 'BLK', 6, [0.4, -2.5, -1.2], 'Electric motor that spins the flywheel ring gear to crank the engine.');
  const aluDarkMat = MAT.aluDark();
  add(
    p,
    merge([
      xf(G.cyl(0.25, 0.8, 22, 'x'), [2.45, 0.12, -1.3]),
      xf(G.cyl(0.13, 0.5, 16, 'x'), [2.5, 0.47, -1.36]),
      xf(G.cbox(0.3, 0.5, 0.5, 0.05), [2.98, 0.2, -1.28]),
      xf(G.cyl(0.26, 0.04, 22, 'x'), [2.2, 0.12, -1.3]),
    ]),
    aluDarkMat,
  );
  add(p, xf(G.cyl(0.255, 0.3, 22, 'x'), [2.3, 0.12, -1.3]), plasticMat);

  p = part('BLK-11', 'Dipstick', 'BLK', 6, [0, -1.6, -0.8], 'Thin tube and blade for checking sump oil level.');
  add(
    p,
    merge([
      G.tube([[1.2, -0.6, -0.99], [1.2, 0.6, -1.08], [1.22, 1.7, -1.2], [1.25, 2.5, -1.22]], 0.022, 20, 8),
      xf(G.torus(0.06, 0.014, 'x', 16, 6), [1.25, 2.57, -1.22]),
    ]),
    steelMat,
  );

  /* ---------------- crank, rods, pistons, flywheel ---------------- */
  const forgedMat = MAT.forged();
  const aluMachMat = MAT.aluMach();
  const ceramicMat = MAT.ceramic();
  const OFF = E.FIRE.map((a) => a % 360);

  p = part('ROT-01', 'Crankshaft', 'ROT', 0, [0, 0, 0], 'Forged steel crankshaft with six throws in three balanced pairs.');
  const web: Array<[number, number]> = [];
  for (let a = 160; a >= 20; a -= 10) web.push([0.31 * Math.cos(a * DEG), E.R + 0.31 * Math.sin(a * DEG)]);
  for (let a = -22; a >= -158; a -= 8) web.push([0.62 * Math.cos(a * DEG), 0.62 * Math.sin(a * DEG)]);
  const webShape = G.poly(web);
  const cg: THREE.BufferGeometry[] = [];
  const spans: Array<[number, number]> = [[-3.2, CX(0) - 0.28]];
  for (let i = 0; i < 5; i++) spans.push([CX(i) + 0.28, CX(i + 1) - 0.28]);
  spans.push([CX(5) + 0.28, 3.15]);
  spans.forEach((s) => cg.push(xf(G.cyl(0.275, s[1] - s[0], 28, 'x'), [(s[0] + s[1]) / 2, 0, 0])));
  cg.push(xf(G.cyl(0.19, 0.8, 20, 'x'), [-3.58, 0, 0]));
  cg.push(xf(G.cyl(0.44, 0.2, 28, 'x'), [3.25, 0, 0]));
  for (let i = 0; i < 6; i++) {
    const o = -OFF[i] * DEG;
    cg.push(xf(G.cyl(0.24, 0.31, 24, 'x'), [CX(i), E.R * Math.cos(o), E.R * Math.sin(o)]));
    for (const s of [-1, 1]) {
      const g = G.slabX(webShape, CX(i) + s * 0.215, 0.13, 0.02);
      g.rotateX(o);
      cg.push(g);
    }
  }
  K.crank = new THREE.Group();
  p.group.add(K.crank);
  SPIN.push({ o: K.crank, k: 1 });
  add(p, merge(cg), forgedMat, K.crank);

  p = part('ROT-02', 'Connecting rods', 'ROT', 0, [0, 0, 0], 'Six forged I-beam rods linking each piston to its crank pin.');
  const rs: Array<[number, number]> = [];
  const L = E.L;
  for (let a = 62; a >= -242; a -= 8) rs.push([0.335 * Math.cos(a * DEG), 0.335 * Math.sin(a * DEG)]);
  rs.push([-0.085, 0.42]);
  rs.push([-0.068, L - 0.17]);
  for (let a = 200; a >= -20; a -= 10) rs.push([0.15 * Math.cos(a * DEG), L + 0.15 * Math.sin(a * DEG)]);
  rs.push([0.068, L - 0.17]);
  rs.push([0.085, 0.42]);
  const rsh = G.poly(rs);
  G.hole(rsh, 0, 0, 0.245);
  G.hole(rsh, 0, L, 0.105);
  const rodGeo = merge([
    G.slabX(rsh, 0, 0.21, 0.015, 20),
    xf(G.cyl(0.03, 0.44, 8), [0, 0, 0.29]),
    xf(G.cyl(0.03, 0.44, 8), [0, 0, -0.29]),
    xf(G.hex(0.05, 0.05), [0, -0.2, 0.29]),
    xf(G.hex(0.05, 0.05), [0, -0.2, -0.29]),
    xf(G.cbox(0.215, 0.5, 0.05, 0.01), [0, 0.72, 0.062]),
    xf(G.cbox(0.215, 0.5, 0.05, 0.01), [0, 0.72, -0.062]),
  ]);
  for (let i = 0; i < 6; i++) K.rods.push(add(p, rodGeo, forgedMat));

  const pistGeo = G.lathe(
    [
      [0.001, -0.34], [0.36, -0.34], [0.428, -0.3], [0.428, 0.085], [0.405, 0.085], [0.405, 0.105],
      [0.428, 0.105], [0.428, 0.15], [0.405, 0.15], [0.405, 0.17], [0.428, 0.17], [0.428, 0.215],
      [0.405, 0.215], [0.405, 0.235], [0.428, 0.235], [0.428, 0.282], [0.405, 0.3], [0.3, 0.3],
      [0.27, 0.285], [0.001, 0.285],
    ],
    40,
  );
  const ringGeo = merge([0.095, 0.16, 0.225].map((y) => xf(G.torus(0.424, 0.011, 'y', 40, 6), [0, y, 0])));
  const pinGeo = merge([
    G.cyl(0.1, 0.8, 18, 'x'),
    xf(G.torus(0.1, 0.012, 'x', 18, 6), [0.4, 0, 0]),
    xf(G.torus(0.1, 0.012, 'x', 18, 6), [-0.4, 0, 0]),
  ]);
  for (let i = 0; i < 6; i++) {
    p = part(
      'ROT-P' + (i + 1),
      'Piston ' + (i + 1),
      'ROT',
      0,
      [0, 0, 0],
      `Forged aluminium piston for cylinder ${i + 1}: three rings seal the bore across the four-stroke cycle.`,
    );
    const g = new THREE.Group();
    g.position.x = CX(i);
    p.group.add(g);
    K.pistons.push(g);
    add(p, pistGeo, aluMachMat, g);
    add(p, ringGeo, steelDarkMat, g);
    add(p, pinGeo, steelMat, g);
  }

  p = part('ROT-06', 'Flywheel', 'ROT', 0, [0, 0, 0], 'Heavy steel disc smoothing firing pulses and carrying the 118-tooth starter ring gear.');
  const fw = new THREE.Group();
  p.group.add(fw);
  SPIN.push({ o: fw, k: 1 });
  add(p, G.lathe([[0.001, 3.34], [0.5, 3.34], [0.52, 3.38], [1.0, 3.38], [1.02, 3.35], [1.4, 3.35], [1.4, 3.5], [1.3, 3.5], [1.28, 3.52], [0.62, 3.52], [0.6, 3.48], [0.001, 3.48]], 72, 'x'), steelDarkMat, fw);
  inst(p, G.cbox(0.13, 0.085, 0.042, 0.012), steelMat, ringItems(118, 1.435, 3.425), fw);
  inst(p, G.bolt(0.05, 0.05), steelMat, ringItems(8, 0.3, 3.48).map((it) => ({ p: it.p, r: [it.r![0], 0, -Math.PI / 2] })), fw);
  inst(p, G.cyl(0.035, 0.02, 10, 'x'), steelMat, ringItems(9, 1.16, 3.525), fw);

  p = part('ROT-07', 'Clutch cover', 'ROT', 0, [0, 0, 0], 'Diaphragm-spring pressure plate clamping the clutch disc against the flywheel.');
  const ccGrp = new THREE.Group();
  p.group.add(ccGrp);
  SPIN.push({ o: ccGrp, k: 1 });
  add(p, G.lathe([[1.28, 3.52], [1.28, 3.6], [1.18, 3.72], [0.75, 3.8], [0.42, 3.8], [0.42, 3.76], [0.7, 3.74], [1.1, 3.66], [1.18, 3.56]], 60, 'x'), ironDarkMat, ccGrp);
  inst(p, G.cbox(0.02, 0.5, 0.07, 0.008), steelMat, ringItems(18, 0.55, 3.775).map((it) => ({ p: it.p, r: [it.r![0], 0, 0.12] })), ccGrp);
  inst(p, G.bolt(0.04, 0.045), steelMat, ringItems(9, 1.23, 3.6).map((it) => ({ p: it.p, r: [it.r![0], 0, -Math.PI / 2] })), ccGrp);

  p = part('ROT-08', 'Crank pulley', 'ROT', 0, [0, 0, 0], 'Harmonic damper pulley on the crank nose driving the accessory belt.');
  const cpu = new THREE.Group();
  p.group.add(cpu);
  SPIN.push({ o: cpu, k: 1 });
  const pr: Array<[number, number]> = [[0.001, -3.9], [0.13, -3.9], [0.13, -3.86], [0.5, -3.86]];
  for (let j = 0; j < 5; j++) {
    const x = -3.85 + j * 0.036;
    pr.push([0.58, x], [0.555, x + 0.018]);
  }
  pr.push([0.58, -3.67], [0.58, -3.62], [0.3, -3.62], [0.3, -3.58], [0.001, -3.58]);
  add(p, G.lathe(pr, 48, 'x'), steelDarkMat, cpu);
  add(p, merge([xf(G.hex(0.11, 0.07, 'x'), [-3.93, 0, 0]), xf(G.cyl(0.16, 0.02, 20, 'x'), [-3.9, 0, 0])]), steelMat, cpu);
  inst(p, G.cyl(0.05, 0.02, 12, 'x'), steelMat, ringItems(6, 0.32, -3.865), cpu);
  inst(p, G.cyl(0.07, 0.012, 14, 'x'), plasticMat, ringItems(3, 0.44, -3.862), cpu);
  add(p, merge([xf(G.box(0.012, 0.12, 0.03), [-3.862, 0.5, 0]), xf(G.box(0.2, 0.012, 0.03), [-3.76, 0.582, 0])]), ceramicMat, cpu);

  /* ---------------- head, valvetrain, covers ---------------- */
  const CY = Q.CAM_Y;
  const CZ = Q.CAM_Z;
  const stainlessMat = MAT.stainless();
  const redMat = MAT.red();
  const zincMat = MAT.zinc();

  p = part('HED-01', 'Cylinder head', 'HED', 5, [0, 1.25, 0], 'Aluminium cross-flow head with 4 valves per cylinder, pent-roof chambers, and twin cam towers.');
  cutawayGroups.push(p.group);
  const hs: THREE.BufferGeometry[] = [G.extrudeX([[-0.74, 1.94], [0.74, 1.94], [1.02, 2.12], [1.06, 2.62], [-1.06, 2.62], [-1.02, 2.12]], -3.05, 3.05, 0.02)];
  for (const s of [-1, 1]) {
    hs.push(xf(G.cbox(6.1, 0.4, 0.1, 0.02), [0, 2.8, s * 1.02]));
    hs.push(xf(G.cbox(6.1, 0.4, 0.07, 0.02), [0, 2.8, s * 0.36]));
    X_MAIN.forEach((x) => hs.push(xf(G.cbox(0.2, 0.56, 0.62, 0.02), [x, 2.88, s * CZ])));
    for (let i = 0; i < 6; i++) {
      hs.push(xf(G.cbox(0.62, 0.44, 0.05, 0.02), [CX(i), 2.38, s * 1.06]));
      hs.push(xf(G.cyl(0.05, 0.08, 10), [CX(i), 2.64, s * 0.2]));
    }
  }
  hs.push(xf(G.cbox(0.08, 0.4, 2.1, 0.02), [-3.01, 2.8, 0]));
  hs.push(xf(G.cbox(0.08, 0.4, 2.1, 0.02), [3.01, 2.8, 0]));
  hs.push(xf(G.cbox(0.3, 0.3, 0.5, 0.04), [3.12, 2.35, -0.4]));
  add(p, merge(hs), aluMat);

  p = part('HED-02', 'Head bolts', 'HED', 5, [0, 2.1, 0], 'Fourteen long bolts clamping the cylinder head to the cast-iron block.');
  const hb: InstItem[] = [];
  X_MAIN.forEach((x) => {
    for (const s of [-1, 1]) hb.push({ p: [x, 2.62, s * 0.2] });
  });
  inst(p, merge([G.bolt(0.065, 0.08), xf(G.cyl(0.04, 0.9, 8), [0, -0.45, 0])]), steelDarkMat, hb);

  const vIn = part('HED-06', 'Intake valves', 'HED', 0, [0, 0, 0], 'Twelve intake valves opening on each intake stroke to admit fresh boosted charge.');
  const vEx = part('HED-07', 'Exhaust valves', 'HED', 0, [0, 0, 0], 'Twelve sodium-cooled exhaust valves releasing spent gas into the twin manifolds.');
  const vg = (R: number) =>
    G.lathe(
      [[0.001, 0], [R, 0], [R, 0.022], [0.06, 0.1], [0.034, 0.2], [0.034, Q.LV - 0.05], [0.026, Q.LV - 0.045], [0.026, Q.LV - 0.03], [0.034, Q.LV - 0.025], [0.034, Q.LV], [0.001, Q.LV]],
      22,
    );
  const mIn = new THREE.InstancedMesh(vg(0.172), steelMat, 12);
  vIn.group.add(mIn);
  reg(vIn, mIn);
  const mEx = new THREE.InstancedMesh(vg(0.15), stainlessMat, 12);
  vEx.group.add(mEx);
  reg(vEx, mEx);

  const sp = part('HED-08', 'Valve springs', 'HED', 5, [0, 1.25, 0], 'Twenty-four helical coil springs returning valves to their seats cleanly to 8,000 rpm.');
  const bk = part('HED-09', 'Bucket tappets', 'HED', 5, [0, 1.6, 0], 'Hardened shim-over-bucket tappets transferring cam lobe lift directly to valve stems.');
  const mSp = new THREE.InstancedMesh(G.helix(0.1, 0.017, 0.38, 5), steelMat, 24);
  sp.group.add(mSp);
  reg(sp, mSp);
  const mBk = new THREE.InstancedMesh(merge([G.cyl(0.145, 0.2, 20), xf(G.cyl(0.12, 0.03, 16), [0, -0.11, 0])]), steelDarkMat, 24);
  bk.group.add(mBk);
  reg(bk, mBk);
  let nValves = 0;
  for (let i = 0; i < 6; i++) {
    for (const side of [-1, 1]) {
      for (const vx of [-Q.VX, Q.VX]) {
        const a = V3(0, Math.cos(Q.VA), side * Math.sin(Q.VA));
        const head = V3(CX(i) + vx, CY, side * CZ).addScaledVector(a, -(0.18 + Q.LV));
        const q = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), side * Q.VA);
        const idx = K.valves.filter((v) => v.ex === (side > 0)).length;
        K.valves.push({ cyl: i, ex: side > 0, mesh: side > 0 ? mEx : mIn, idx, all: nValves++, a, head, q });
      }
    }
  }
  K.mSp = mSp;
  K.mBk = mBk;

  // Combustion glow meshes inside the 6 bores
  const glowMeshes: THREE.Mesh[] = [];
  const glowMatBase = new THREE.MeshBasicMaterial({
    color: 0xff7b1f,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < 6; i++) {
    const gm = new THREE.Mesh(G.cyl(0.36, 0.24, 18), glowMatBase.clone());
    gm.position.set(CX(i), 1.82, 0);
    ENG.add(gm);
    glowMeshes.push(gm);
  }

  const lobePts: Array<[number, number]> = [];
  for (let a = 0; a < 360; a += 10) {
    const c = Math.cos((a - 90) * DEG);
    const r = 0.15 + 0.09 * Math.pow(Math.max(0, c), 2.2);
    lobePts.push([r * Math.cos(a * DEG), r * Math.sin(a * DEG)]);
  }
  const lobeGeo = G.slabX(G.poly(lobePts), 0, 0.13, 0.012);
  for (const side of [-1, 1]) {
    p = part(
      side > 0 ? 'HED-04' : 'HED-03',
      side > 0 ? 'Exhaust camshaft' : 'Intake camshaft',
      'HED',
      4,
      [0, 2.35, side * 0.3],
      side > 0 ? 'Turns at half crank speed; twelve lobes open exhaust valves in firing order.' : 'Turns at half crank speed; twelve lobes open intake valves in firing order.',
    );
    const o = new THREE.Group();
    o.position.set(0, CY, side * CZ);
    p.group.add(o);
    SPIN.push({ o, k: 0.5 });
    const cgs: THREE.BufferGeometry[] = [xf(G.cyl(0.105, 6.45, 18, 'x'), [-0.2, 0, 0])];
    X_MAIN.forEach((x) => cgs.push(xf(G.cyl(0.15, 0.2, 22, 'x'), [x, 0, 0])));
    cgs.push(xf(G.hex(0.16, 0.12, 'x'), [-2.72, 0, 0]));
    add(p, merge(cgs), forgedMat, o);
    const lobes: InstItem[] = [];
    for (let i = 0; i < 6; i++) {
      const peak = E.FIRE[i] + (side > 0 ? (Q.EX_OPEN + Q.EX_CLOSE) / 2 : (Q.IN_OPEN + Q.IN_CLOSE) / 2);
      const phiD = side > 0 ? Math.PI + Q.VA : Math.PI - Q.VA;
      for (const vx of [-Q.VX, Q.VX]) lobes.push({ p: [CX(i) + vx, 0, 0], r: [phiD - (peak / 2) * DEG, 0, 0] });
    }
    inst(p, lobeGeo, steelMat, lobes, o);
  }

  p = part('HED-05', 'Cam bearing caps', 'HED', 4, [0, 3.0, 0], 'Fourteen machined caps clamp both camshafts inside their oil-fed journals.');
  const caps: InstItem[] = [];
  const capb: InstItem[] = [];
  X_MAIN.forEach((x) => {
    for (const s of [-1, 1]) {
      caps.push({ p: [x, CY + 0.11, s * CZ] });
      for (const d of [-0.22, 0.22]) capb.push({ p: [x, CY + 0.2, s * CZ + d] });
    }
  });
  inst(p, merge([G.cbox(0.2, 0.2, 0.6, 0.025), xf(G.cyl(0.16, 0.2, 16, 'x'), [0, 0.02, 0])]), aluMat, caps);
  inst(p, G.bolt(0.045, 0.05), steelMat, capb);

  const prof = (zc: number): Array<[number, number]> => [
    [zc - 0.37, 3.0], [zc + 0.37, 3.0], [zc + 0.37, 3.34], [zc + 0.26, 3.52], [zc - 0.26, 3.52], [zc - 0.37, 3.34],
  ];
  const coverBolts: InstItem[] = [];
  for (const side of [-1, 1]) {
    p = part(
      side > 0 ? 'HED-11' : 'HED-10',
      side > 0 ? 'Exhaust cam cover' : 'Intake cam cover',
      'HED',
      3,
      [0, 4.5, side * 0.35],
      'Signature crinkle-red magnesium/aluminium cover sealing the twin-cam galley.',
    );
    const cs: THREE.BufferGeometry[] = [G.extrudeX(prof(side * CZ), -3.02, 3.03, 0.03)];
    for (let j = 0; j < 7; j++) cs.push(xf(G.cbox(0.07, 0.035, 0.5, 0.012), [X_MAIN[j] * 0.93, 3.53, side * CZ]));
    cs.push(xf(G.cbox(5.6, 0.03, 0.05, 0.012), [0, 3.53, side * CZ]));
    cs.push(xf(G.cbox(6.1, 0.05, 0.8, 0.02), [0, 3.0, side * CZ]));
    cs.push(xf(G.cyl(0.11, 0.08, 16), [2.2, 3.55, side * CZ]));
    add(p, merge(cs), redMat);
    for (let j = 0; j < 6; j++)
      for (const d of [-0.3, 0.3])
        coverBolts.push({ p: [-2.75 + j * 1.1, 3.435, side * CZ + d * 1.02], r: [d > 0 ? 0.55 : -0.55, 0, 0] });
    if (side > 0) add(p, merge([xf(G.cyl(0.19, 0.07, 12), [-1.9, 3.57, CZ]), xf(G.cbox(0.3, 0.05, 0.07, 0.015), [-1.9, 3.62, CZ])]), plasticMat);
  }
  p = part('HED-12', 'Coil cover', 'HED', 3, [0, 5.3, 0], 'Centre valley plate shielding the six coil-on-plug packs.');
  const cc: THREE.BufferGeometry[] = [xf(G.cbox(5.95, 0.05, 0.62, 0.02), [0, 3.43, 0])];
  for (const d of [-0.2, -0.1, 0, 0.1, 0.2]) cc.push(xf(G.cbox(5.5, 0.03, 0.035, 0.01), [0, 3.465, d]));
  add(p, merge(cc), aluDarkMat);
  inst(p, merge([G.cyl(0.045, 0.05, 12), xf(G.hex(0.022, 0.052), [0, 0.003, 0])]), steelMat, [-2.8, -0.95, 0.95, 2.8].flatMap((x) => [{ p: [x, 3.47, 0.26] }, { p: [x, 3.47, -0.26] }]));

  p = part('HED-13', 'Cam cover bolts', 'HED', 3, [0, 5.9, 0], 'Shouldered bolts with rubber isolators securing both crinkle-red cam covers.');
  inst(p, merge([G.bolt(0.045, 0.055), xf(G.cyl(0.075, 0.025, 12), [0, -0.012, 0])]), zincMat, coverBolts);

  p = part('HED-14', 'Breather hose', 'HED', 3, [0.3, 4.9, 0], 'Cross-cover crankcase breather returning oil vapour to the intake.');
  add(p, G.tube([[2.2, 3.58, CZ], [2.22, 3.74, CZ - 0.1], [2.24, 3.78, 0], [2.22, 3.74, -CZ + 0.1], [2.2, 3.58, -CZ]], 0.06, 28, 10), rubberMat);

  /* ---------------- timing drive & accessories ---------------- */
  const spinPulley = (pp: InternalPart, R: number, y: number, z: number) => {
    const o = new THREE.Group();
    o.position.set(-3.75, y, z);
    pp.group.add(o);
    SPIN.push({ o, k: 0.56 / R });
    const s = new THREE.Shape();
    s.absarc(0, 0, R * 0.86, 0, TAU, false);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      G.hole(s, R * 0.52 * Math.cos(a), R * 0.52 * Math.sin(a), R * 0.17);
    }
    add(
      pp,
      merge([
        G.lathe([[R * 0.84, -0.09], [R + 0.02, -0.09], [R + 0.02, -0.075], [R, -0.07], [R, 0.07], [R + 0.02, 0.075], [R + 0.02, 0.09], [R * 0.84, 0.09]], 30, 'x'),
        G.slabX(s, -0.03, 0.03, 0, 14),
        xf(G.cyl(R * 0.3, 0.2, 16, 'x'), [0.02, 0, 0]),
        xf(G.hex(R * 0.2, 0.05, 'x'), [-0.1, 0, 0]),
      ]),
      steelDarkMat,
      o,
    );
    add(pp, xf(G.cyl(R * 0.07, 0.012, 10, 'x'), [-0.05, R * 0.72, 0]), ceramicMat, o);
  };

  const X = -3.32;
  const pul = [{ z: 0, y: 0, R: 0.27 }, { z: CZ, y: CY, R: 0.54 }, { z: -CZ, y: CY, R: 0.54 }];
  const path = wrapPath(pul);
  const beltMat = MAT.belt();
  p = part('HED-15', 'Timing belt', 'HED', 4, [-1.1, 0, 0], 'Toothed rubber belt synchronizing both camshafts at half crankshaft speed.');
  add(p, beltRibbon(path, X - 0.13, X + 0.13, 0.03), beltMat);
  const nT = Math.round(path.len / 0.0707);
  const beltMesh = new THREE.InstancedMesh(G.box(0.26, 0.03, 0.036), beltMat, nT);
  beltMesh.frustumCulled = false;
  p.group.add(beltMesh);
  reg(p, beltMesh);
  K.belt = { path, n: nT, pitch: path.len / nT, x: X, mesh: beltMesh };

  const sprocket = (R: number, holes: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, R - 0.02, 0, TAU, false);
    for (let i = 0; i < holes; i++) {
      const a = (i / holes) * TAU;
      G.hole(s, R * 0.6 * Math.cos(a), R * 0.6 * Math.sin(a), R * 0.2);
    }
    return merge([G.slabX(s, 0, 0.24, 0.012, 20), xf(G.cyl(R * 0.3, 0.3, 20, 'x'), [0, 0, 0]), xf(G.cyl(R + 0.045, 0.02, 40, 'x'), [0.13, 0, 0])]);
  };
  p = part('HED-16', 'Cam sprockets', 'HED', 4, [-0.55, 2.35, 0], 'Twin 48-tooth cam sprockets maintaining the 2:1 timing ratio.');
  for (const side of [-1, 1]) {
    const o = new THREE.Group();
    o.position.set(X, CY, side * CZ);
    p.group.add(o);
    SPIN.push({ o, k: 0.5 });
    add(p, sprocket(0.52, 5), aluDarkMat, o);
    inst(p, G.box(0.24, 0.035, 0.036), aluDarkMat, ringItems(48, 0.522, 0), o);
    add(p, merge([xf(G.hex(0.1, 0.06, 'x'), [-0.17, 0, 0]), xf(G.cyl(0.14, 0.02, 16, 'x'), [-0.14, 0, 0])]), steelMat, o);
  }
  p = part('HED-17', 'Crank sprocket', 'HED', 0, [0, 0, 0], '24-tooth lower sprocket mounted directly on the forged crank nose.');
  {
    const o = new THREE.Group();
    o.position.set(X, 0, 0);
    p.group.add(o);
    SPIN.push({ o, k: 1 });
    add(p, merge([G.cyl(0.25, 0.26, 28, 'x'), xf(G.cyl(0.31, 0.02, 28, 'x'), [0.14, 0, 0]), xf(G.cyl(0.31, 0.02, 28, 'x'), [-0.14, 0, 0])]), steelDarkMat, o);
    inst(p, G.box(0.24, 0.035, 0.036), steelDarkMat, ringItems(24, 0.262, 0), o);
  }

  p = part('HED-18', 'Tensioner + idler', 'HED', 4, [-0.8, 0, 0], 'Spring-loaded idler and tensioner pulleys keeping the timing belt taut.');
  const idl: InstItem[] = [];
  for (const k of [2, 0]) {
    const t = path.tan[k];
    const f = k === 2 ? 0.52 : 0.45;
    const z = lerp(t.a[0], t.b[0], f);
    const y = lerp(t.a[1], t.b[1], f);
    const dz = t.b[0] - t.a[0];
    const dy = t.b[1] - t.a[1];
    const l = Math.hypot(dz, dy);
    idl.push({ p: [X, y + (-dz / l) * 0.235, z + (dy / l) * 0.235] });
  }
  inst(p, G.lathe([[0.06, -0.14], [0.2, -0.14], [0.2, 0.14], [0.06, 0.14], [0.06, 0.1], [0.15, 0.1], [0.15, -0.1], [0.06, -0.1]], 28, 'x'), steelMat, idl);
  inst(p, merge([G.cyl(0.07, 0.3, 14, 'x'), xf(G.hex(0.05, 0.05, 'x'), [-0.17, 0, 0])]), steelDarkMat, idl);

  const hull = thin(wrapPath(pul, 0.17).pts, 5);
  const coverGeo = (poly: Array<[number, number]>, x0: number, x1: number) => {
    const s = G.poly(poly.map((q) => [-q[0], q[1]]));
    const g = G.ext(s, x1 - x0, 0.03, 8);
    g.rotateY(Math.PI / 2);
    g.translate(x0 + 0.03, 0, 0);
    return g;
  };
  p = part('HED-19', 'Upper timing cover', 'HED', 4, [-2.2, 0.7, 0], 'Moulded guard shielding cam sprockets and timing belt.');
  const up: THREE.BufferGeometry[] = [coverGeo(clipY(hull, 1.72, true), -3.56, -3.12)];
  for (const s of [-1, 1]) {
    up.push(xf(G.cyl(0.36, 0.05, 28, 'x'), [-3.58, CY, s * CZ]));
    up.push(xf(G.cbox(0.04, 1.3, 0.05, 0.012), [-3.575, 2.4, s * 0.25], [s * 0.42, 0, 0]));
  }
  up.push(xf(G.cbox(0.04, 0.06, 1.5, 0.012), [-3.575, 1.9, 0]));
  add(p, merge(up), plasticMat);

  p = part('HED-20', 'Lower timing cover', 'HED', 4, [-1.9, 0, 0], 'Lower belt guard wrapping around the crank sprocket.');
  const lo: THREE.BufferGeometry[] = [coverGeo(clipY(hull, 1.7, false), -3.56, -3.12)];
  lo.push(xf(G.cbox(0.04, 1.2, 0.05, 0.012), [-3.575, 1.0, 0.26], [0.22, 0, 0]));
  lo.push(xf(G.cbox(0.04, 1.2, 0.05, 0.012), [-3.575, 1.0, -0.26], [-0.22, 0, 0]));
  add(p, merge(lo), plasticMat);
  const tb: InstItem[] = [];
  hull.forEach((q, i) => {
    if (i % 6 === 0) tb.push({ p: [-3.57, q[1] * 0.985 + 0.02, q[0] * 0.93], r: [0, 0, Math.PI / 2] });
  });
  inst(p, G.bolt(0.035, 0.04), zincMat, tb);

  const XA = -3.75;
  const acc = [{ z: 0, y: 0, R: 0.56 }, { z: 1.32, y: 0.5, R: 0.2 }, { z: 0.05, y: 1.28, R: 0.3 }, { z: -1.25, y: 0.95, R: 0.27 }, { z: -1.32, y: -0.2, R: 0.24 }];
  p = part('BLK-12', 'Accessory belt', 'BLK', 4, [-2.7, 0, 0], 'Ribbed serpentine belt driving alternator, water pump, power steering, and A/C.');
  const apath = wrapPath(acc);
  add(p, beltRibbon(apath, XA - 0.085, XA + 0.085, 0.03), beltMat);
  const nA = Math.round(apath.len / 0.11);
  const aMesh = new THREE.InstancedMesh(G.box(0.172, 0.014, 0.05), rubberMat, nA);
  const aMarks = new THREE.InstancedMesh(G.box(0.05, 0.004, 0.2), ceramicMat, 4);
  aMesh.frustumCulled = false;
  aMarks.frustumCulled = false;
  p.group.add(aMesh, aMarks);
  reg(p, aMesh);
  reg(p, aMarks);
  K.abelt = { path: apath, n: nA, pitch: apath.len / nA, x: XA, mesh: aMesh, marks: aMarks };

  p = part('BLK-13', 'Alternator', 'BLK', 4, [-1.3, -0.5, 1.5], 'Belt-driven charging generator with cast cooling ribs.');
  const alt: THREE.BufferGeometry[] = [G.lathe([[0.001, -3.0], [0.3, -3.0], [0.36, -3.06], [0.36, -3.2], [0.33, -3.22], [0.33, -3.3], [0.36, -3.32], [0.36, -3.5], [0.3, -3.58], [0.1, -3.6], [0.001, -3.6]], 28, 'x')];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    alt.push(xf(G.box(0.07, 0.03, 0.05), [-3.26, 0.34 * Math.cos(a), 0.34 * Math.sin(a)], [a, 0, 0]));
  }
  alt.forEach((g) => xf(g, [0, 0.5, 1.32]));
  alt.push(xf(G.cbox(0.4, 0.14, 0.5, 0.03), [-3.25, 0.4, 0.95]));
  add(p, merge(alt), aluMat);
  spinPulley(p, 0.2, 0.5, 1.32);

  p = part('BLK-14', 'Water pump', 'BLK', 4, [-2.1, 0.3, 0], 'Belt-driven centrifugal pump circulating coolant through block, head, and turbos.');
  add(p, merge([xf(G.lathe([[0.001, -3.62], [0.16, -3.62], [0.2, -3.58], [0.34, -3.57], [0.34, -3.5], [0.001, -3.5]], 28, 'x'), [0, 1.28, 0.05]), xf(G.cbox(0.1, 0.3, 0.5, 0.03), [-3.56, 1.3, -0.3])]), aluMat);
  spinPulley(p, 0.3, 1.28, 0.05);

  p = part('BLK-15', 'Steering pump', 'BLK', 4, [-1.3, 0, -1.6], 'Hydraulic power-steering pump mounted on the intake flank.');
  add(p, merge([xf(G.cyl(0.26, 0.45, 22, 'x'), [-3.32, 0.95, -1.25]), xf(G.cbox(0.3, 0.3, 0.3, 0.04), [-3.3, 1.28, -1.25]), xf(G.cyl(0.1, 0.12, 14), [-3.3, 1.48, -1.25]), xf(G.cbox(0.3, 0.14, 0.5, 0.03), [-3.2, 0.9, -0.95])]), aluMat);
  spinPulley(p, 0.27, 0.95, -1.25);

  /* ---------------- twin turbochargers ---------------- */
  const TY = Q.TY;
  const TZ = Q.TZ;
  const braidMat = MAT.braid();
  const bladeItems = (n: number, R: number, x: number, twist: number): InstItem[] => {
    const o: InstItem[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      o.push({ p: [x, R * Math.cos(a), R * Math.sin(a)], r: [a, twist, 0] });
    }
    return o;
  };
  (['Front', 'Rear'] as const).forEach((nm, k) => {
    const xC = Q.xC[k];
    const xT = Q.xT[k];
    const xm = (xC + xT) / 2;
    const n = k ? 'R' : 'F';
    const ex: [number, number, number] = [0, 0.3, 3.7];

    p = part('TRB-' + (k ? 2 : 1) + '1', nm + ' compressor housing', 'TRB', 2, [ex[0] - 0.55, ex[1], ex[2]], 'Cast aluminium volute scroll converting wheel velocity into boost pressure.');
    const cv = volute({ R0: 0.27, r0: 0.05, r1: 0.15, a0: Math.PI / 2 - 0.93 * TAU, a1: Math.PI / 2, stub: 0.3, ax: 1.2 });
    add(
      p,
      xf(
        merge([
          cv.geo,
          G.lathe([[0.165, -0.36], [0.225, -0.36], [0.225, -0.32], [0.21, -0.3], [0.21, -0.12], [0.34, -0.07], [0.34, 0.1], [0.02, 0.1]], 32, 'x'),
          xf(G.torus(0.2, 0.025, 'x', 28, 8), [-0.36, 0, 0]),
          xf(G.cyl(0.175, 0.05, 20), [0, cv.end[0] + 0.02, cv.end[1]]),
        ]),
        [xC, TY, TZ],
      ),
      aluMat,
    );
    CRV['compOut' + n] = [xC, TY + cv.end[0], TZ + cv.end[1]];

    p = part('TRB-' + (k ? 2 : 1) + '2', nm + ' compressor wheel', 'TRB', 2, [ex[0] - 0.28, ex[1], ex[2]], 'Machined billet 12-blade wheel spinning past 120,000 rpm.');
    const cw = new THREE.Group();
    cw.position.set(xC, TY, TZ);
    p.group.add(cw);
    K.turboWheels.push(cw);
    add(p, G.lathe([[0.001, -0.31], [0.03, -0.31], [0.045, -0.27], [0.05, -0.2], [0.09, -0.08], [0.15, 0.0], [0.15, 0.03], [0.001, 0.03]], 24, 'x'), aluMachMat, cw);
    inst(p, G.box(0.2, 0.1, 0.012), aluMachMat, bladeItems(12, 0.095, -0.1, 0.55), cw);
    inst(p, G.box(0.1, 0.08, 0.01), aluMachMat, bladeItems(12, 0.1, -0.05, 0.3).map((it) => ({ p: it.p, r: [it.r![0] + TAU / 24, 0.3, 0] })), cw);

    p = part('TRB-' + (k ? 2 : 1) + '3', nm + ' centre housing', 'TRB', 2, ex, 'Water- and oil-cooled bearing CHRA housing joining compressor and turbine.');
    const xa = xC + 0.1 - xm;
    const xb = xT - 0.1 - xm;
    add(
      p,
      xf(
        merge([
          G.lathe([[0.02, xa], [0.31, xa], [0.31, xa + 0.05], [0.17, xa + 0.12], [0.2, -0.1], [0.24, -0.06], [0.24, 0.06], [0.2, 0.1], [0.16, xb - 0.12], [0.28, xb - 0.05], [0.28, xb], [0.02, xb]], 28, 'x'),
          xf(G.cbox(0.16, 0.1, 0.16, 0.02), [0, 0.25, 0]),
          xf(G.cbox(0.2, 0.08, 0.2, 0.02), [0, -0.25, 0]),
        ]),
        [xm, TY, TZ],
      ),
      ironBlockMat,
    );
    const cl = ringItems(8, 0.29, xa + 0.06)
      .concat(ringItems(6, 0.26, xb - 0.06))
      .map((it) => ({ p: [it.p[0] + xm, it.p[1] + TY, it.p[2] + TZ] as [number, number, number], r: [it.r![0], 0, it.p[0] < 0 ? -Math.PI / 2 : Math.PI / 2] as [number, number, number] }));
    inst(p, G.bolt(0.028, 0.035), steelMat, cl);

    p = part('TRB-' + (k ? 2 : 1) + '4', nm + ' turbine wheel', 'TRB', 2, [ex[0] + 0.28, ex[1], ex[2]], 'Inconel 11-blade exhaust turbine driving the compressor shaft.');
    const tw = new THREE.Group();
    tw.position.set(xT, TY, TZ);
    p.group.add(tw);
    K.turboWheels.push(tw);
    add(p, G.lathe([[0.001, 0.29], [0.03, 0.29], [0.04, 0.24], [0.06, 0.15], [0.16, 0.0], [0.16, -0.03], [0.001, -0.03]], 24, 'x'), stainlessMat, tw);
    inst(p, G.box(0.2, 0.11, 0.014), stainlessMat, bladeItems(11, 0.1, 0.09, -0.5), tw);

    p = part('TRB-' + (k ? 2 : 1) + '5', nm + ' turbine housing', 'TRB', 2, [ex[0] + 0.55, ex[1], ex[2]], 'Heat-blued cast scroll directing exhaust gas onto the turbine blades.');
    const tv = volute({ R0: 0.2, r0: 0.05, r1: 0.17, a0: 0.93 * TAU, a1: 0, stub: 0.42, ax: 1.2 });
    const hMat = MAT.heat();
    heatMats.push(hMat);
    add(
      p,
      xf(
        merge([
          tv.geo,
          G.lathe([[0.02, -0.1], [0.3, -0.1], [0.32, -0.06], [0.32, 0.07], [0.215, 0.12], [0.215, 0.3], [0.24, 0.3], [0.24, 0.34], [0.17, 0.34]], 32, 'x'),
          xf(G.cbox(0.46, 0.42, 0.06, 0.02), [0, tv.end[0], tv.end[1] - 0.01]),
          xf(G.cbox(0.12, 0.1, 0.18, 0.02), [-0.12, -0.42, -0.35]),
        ]),
        [xT, TY, TZ],
      ),
      hMat,
    );
    CRV['turbIn' + n] = [xT, TY + tv.end[0], TZ + tv.end[1]];

    p = part('TRB-' + (k ? 2 : 1) + '6', nm + ' wastegate actuator', 'TRB', 2, [ex[0], ex[1] - 0.9, ex[2] - 0.3], 'Boost-referenced diaphragm regulating peak boost pressure.');
    const ay = 1.4;
    const az = 1.62;
    add(
      p,
      merge([
        xf(G.lathe([[0.02, -0.1], [0.14, -0.1], [0.17, -0.04], [0.175, 0], [0.17, 0.04], [0.14, 0.1], [0.03, 0.1]], 24, 'x'), [xC + 0.12, ay, az]),
        xf(G.cyl(0.03, 0.08, 10, 'x'), [xC, ay, az]),
        xf(G.cbox(0.05, 0.36, 0.22, 0.015), [xC + 0.03, ay + 0.2, az + 0.12], [-0.5, 0, 0]),
      ]),
      zincMat,
    );
    add(
      p,
      merge([
        xf(G.cyl(0.014, xT - xC - 0.27, 8, 'x'), [(xC + 0.22 + xT - 0.05) / 2, ay, az]),
        xf(G.cbox(0.05, 0.22, 0.045, 0.012), [xT - 0.05, ay + 0.09, az + 0.03], [-0.3, 0, 0]),
        xf(G.hex(0.03, 0.05, 'x'), [xT - 0.09, ay, az]),
      ]),
      steelMat,
    );
    add(p, G.tube([[xC - 0.04, ay, az], [xC - 0.14, ay + 0.1, az + 0.3], [xC - 0.1, ay + 0.24, az + 0.66], [xC, ay + 0.3, az + 0.8]], 0.022, 16, 8), rubberMat);

    p = part('TRB-' + (k ? 2 : 1) + '7', nm + ' oil + coolant lines', 'TRB', 2, [ex[0], ex[1] - 0.4, ex[2] - 1.6], 'Braided oil feed, hard return drain, and dual coolant pipes.');
    add(p, G.tube([[xm - 0.25, 1.25, 0.71], [xm - 0.25, 1.3, 1.1], [xm - 0.12, 1.72, 1.5], [xm, 2.18, 1.86], [xm, 2.27, 2.0]], 0.03, 28, 8), braidMat);
    add(
      p,
      merge([
        G.tube([[xm, 1.72, 2.02], [xm, 1.36, 1.8], [xm, 0.62, 1.2], [xm, 0.2, 0.99]], 0.05, 20, 10),
        G.tube([[xm + 0.1, TY, 1.74], [xm + 0.16, 1.9, 1.4], [xm + 0.16, 1.74, 0.72]], 0.022, 16, 8),
        G.tube([[xm - 0.1, TY, 1.74], [xm - 0.16, 1.86, 1.4], [xm - 0.16, 1.6, 0.72]], 0.022, 16, 8),
      ]),
      steelMat,
    );
    inst(p, merge([G.hex(0.05, 0.05), xf(G.cyl(0.07, 0.03, 12), [0, -0.03, 0])]), zincMat, [
      { p: [xm, 2.33, TZ] },
      { p: [xm - 0.25, 1.25, 0.76], r: [Math.PI / 2, 0, 0] },
      { p: [xm, 0.2, 1.02], r: [Math.PI / 2, 0, 0] },
      { p: [xm + 0.16, 1.74, 0.75], r: [Math.PI / 2, 0, 0] },
      { p: [xm - 0.16, 1.6, 0.75], r: [Math.PI / 2, 0, 0] },
    ]);
  });

  /* ---------------- exhaust ---------------- */
  const rustMat = MAT.rust();
  CRV.runner = [];
  const studs: InstItem[] = [];
  (['Front', 'Rear'] as const).forEach((nm, k) => {
    const J = CRV['turbIn' + (k ? 'R' : 'F')];
    const xT = Q.xT[k];
    p = part('EXH-0' + (k + 1), nm + ' exhaust manifold', 'EXH', 2, [0, 0.9, 1.9], 'Cast-iron equal-pulse manifold pairing three cylinders to one turbine scroll.');
    const gsM: THREE.BufferGeometry[] = [];
    for (let j = 0; j < 3; j++) {
      const i = k * 3 + j;
      const x = CX(i);
      const pts: Array<[number, number, number]> = [[x, 2.38, 1.05], [x, 2.4, 1.25], [lerp(x, xT, 0.62), 2.44, 1.45], [J[0], J[1] + 0.02, J[2] + 0.02]];
      CRV.runner[i] = pts;
      gsM.push(G.tube(pts, 0.14, 26, 12));
      gsM.push(xf(G.cbox(0.56, 0.44, 0.07, 0.02), [x, 2.38, 1.115]));
      for (const s of [-1, 1]) studs.push({ p: [x + s * 0.21, 2.38 + s * 0.15, 1.15], r: [Math.PI / 2, 0, 0] });
    }
    gsM.push(xf(G.cbox(0.5, 0.4, 0.3, 0.06), [J[0], J[1] + 0.02, J[2] - 0.1]));
    gsM.push(xf(G.cbox(0.46, 0.42, 0.05, 0.02), [J[0], J[1], J[2] - 0.065 + 0.11]));
    gsM.push(xf(G.cbox(1.6, 0.05, 0.06, 0.02), [CX(k * 3 + 1), 2.62, 1.13]));
    add(p, merge(gsM), rustMat);
    for (const a of [-1, 1]) for (const b of [-1, 1]) studs.push({ p: [J[0] + a * 0.18, J[1] + b * 0.16, J[2] + 0.1], r: [Math.PI / 2, 0, 0] });
  });
  p = part('EXH-03', 'Manifold studs + nuts', 'EXH', 2, [0, 0.9, 2.7], 'Twenty high-temp studs and copper-plated lock nuts.');
  inst(p, merge([G.hex(0.045, 0.05), xf(G.cyl(0.02, 0.1, 8), [0, 0.03, 0]), xf(G.cyl(0.06, 0.012, 12), [0, -0.025, 0])]), zincMat, studs);

  const dF: Array<[number, number, number]> = [[Q.xT[0] + 0.34, TY, TZ], [-0.42, 1.95, 2.03], [-0.2, 1.62, 2.06], [-0.1, 1.1, 2.08], [0.5, 0.62, 2.05], [1.8, 0.42, 1.98], [3.0, 0.36, 1.92], [3.3, 0.35, 1.92]];
  const dR: Array<[number, number, number]> = [[Q.xT[1] + 0.34, TY, TZ], [2.5, 1.95, 2.02], [2.74, 1.62, 2.0], [2.82, 1.0, 1.96], [3.0, 0.52, 1.93], [3.3, 0.36, 1.92]];
  CRV.dumpF = dF;
  CRV.dumpR = dR;
  CRV.front = [[3.3, 0.35, 1.92], [3.9, 0.32, 1.9], [4.9, 0.3, 1.88]];
  p = part('EXH-04', 'Turbine outlet pipes', 'EXH', 2, [0.5, -1.0, 3.2], 'Stainless downpipe elbows carrying spent gas to the collector.');
  const cF = G.curve(dF);
  const cR = G.curve(dR);
  add(p, merge([G.tube(cF, 0.2, 60, 14), G.tube(cR, 0.2, 40, 14), xf(G.cyl(0.27, 0.05, 20, 'x'), [dF[0][0] + 0.02, TY, TZ]), xf(G.cyl(0.27, 0.05, 20, 'x'), [dR[0][0] + 0.02, TY, TZ])]), stainlessMat);
  inst(
    p,
    G.bolt(0.03, 0.04),
    zincMat,
    ringItems(5, 0.24, dF[0][0] + 0.05)
      .concat(ringItems(5, 0.24, dR[0][0] + 0.05))
      .map((it) => ({ p: [it.p[0], it.p[1] + TY, it.p[2] + TZ] as [number, number, number], r: [it.r![0], 0, -Math.PI / 2] as [number, number, number] })),
  );

  p = part('EXH-05', 'Front pipe', 'EXH', 2, [1.4, -1.3, 3.2], 'Merged stainless collector with braided flex section and O2 sensor.');
  const cP = G.curve(CRV.front);
  add(p, merge([G.tube(cP, 0.26, 20, 16), xf(G.cyl(0.36, 0.05, 6, 'x'), [4.9, 0.3, 1.88]), xf(G.sphere(0.3, 18, 12), [3.3, 0.36, 1.92], null, [1.2, 1, 1])]), stainlessMat);
  add(p, G.subTube(cP, 0.35, 0.7, 0.285, 16), braidMat);
  add(p, merge([xf(G.hex(0.05, 0.1), [3.75, 0.62, 1.9]), xf(G.cyl(0.03, 0.16, 8), [3.75, 0.74, 1.9])]), steelMat);
  inst(p, G.bolt(0.035, 0.04), zincMat, ringItems(6, 0.31, 4.93).map((it) => ({ p: [it.p[0], it.p[1] + 0.3, it.p[2] + 1.88], r: [it.r![0], 0, -Math.PI / 2] })));

  /* ---------------- intake: filters, charge pipes, intercooler, plenum, ITBs ---------------- */
  const PY = Q.PL_Y;
  const PZ = Q.PL_Z;
  const clamps: InstItem[] = [];
  const clampOn = (c: THREE.CatmullRomCurve3, t: number, r: number) => {
    const pos = c.getPointAt(t);
    const tg = c.getTangentAt(t);
    clamps.push({ p: [pos.x, pos.y, pos.z], q: new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), tg), s: [r + 0.014, 1, r + 0.014] });
  };

  const inF: Array<[number, number, number]> = [[-3.0, 2.05, 2.08], [-2.62, 2.02, 2.05], [Q.xC[0] - 0.36, TY, TZ]];
  const inR: Array<[number, number, number]> = [[-2.9, 2.58, 2.98], [-2.0, 2.6, 2.98], [-0.9, 2.62, 2.92], [-0.1, 2.42, 2.62], [0.25, 2.1, 2.2], [Q.xC[1] - 0.36, TY, TZ]];
  CRV.inF = inF;
  CRV.inR = inR;
  const filterMat = MAT.filter();
  p = part('INT-01', 'Air filters', 'INT', 1, [-1.6, 0.9, 3.4], 'Twin pleated cone filters feeding each parallel turbocharger compressor.');
  const pleats: InstItem[] = [];
  [inF[0], inR[0]].forEach((c) => {
    add(p, xf(G.lathe([[0.001, -0.86], [0.26, -0.86], [0.3, -0.82], [0.3, -0.78], [0.27, -0.78], [0.33, -0.02], [0.36, -0.02], [0.36, 0.04], [0.2, 0.06], [0.2, 0.14], [0.001, 0.14]], 32, 'x'), c), aluMachMat);
    add(p, xf(G.cone(0.262, 0.322, 0.76, 28, 'x'), [c[0] - 0.4, c[1], c[2]]), filterMat);
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * TAU;
      pleats.push({ p: [c[0] - 0.4, c[1] + 0.315 * Math.cos(a), c[2] + 0.315 * Math.sin(a)], r: [a, 0, 0.078] });
    }
  });
  inst(p, G.box(0.74, 0.05, 0.014), filterMat, pleats);

  p = part('INT-02', 'Compressor inlet pipes', 'INT', 1, [-0.9, 0.8, 3.4], 'Moulded rubber hoses feeding cool air from each filter to its compressor.');
  const cIF = G.curve(inF);
  const cIR = G.curve(inR);
  add(p, merge([G.tube(cIF, 0.2, 20, 14), G.tube(cIR, 0.2, 50, 14)]), rubberMat);
  [0.08, 0.92].forEach((t) => clampOn(cIF, t, 0.2));
  [0.04, 0.97].forEach((t) => clampOn(cIR, t, 0.2));

  const oF = CRV.compOutF;
  const oR = CRV.compOutR;
  const hF: Array<[number, number, number]> = [oF, [-1.93, 1.3, 2.47], [-2.15, 1.02, 2.6], [-2.8, 0.9, 2.66], [-3.7, 0.75, 2.6], [-4.25, 0.6, 2.32], [-4.6, 0.55, 2.13]];
  const hR: Array<[number, number, number]> = [oR, [0.97, 1.2, 2.52], [0.7, 0.95, 2.74], [-0.5, 0.72, 2.84], [-2.2, 0.42, 2.84], [-3.6, 0.2, 2.75], [-4.25, 0.02, 2.36], [-4.6, -0.05, 2.13]];
  CRV.hotF = hF;
  CRV.hotR = hR;
  p = part('INT-03', 'Hot charge pipes', 'INT', 1, [-1.5, -0.5, 3.0], 'Polished aluminium boost pipes carrying compressed air forward to the intercooler.');
  const cHF = G.curve(hF);
  const cHR = G.curve(hR);
  add(p, merge([G.tube(cHF, 0.15, 60, 14), G.tube(cHR, 0.15, 80, 14)]), aluMachMat);
  add(p, merge([G.subTube(cHF, 0.0, 0.07, 0.172), G.subTube(cHF, 0.5, 0.58, 0.172), G.subTube(cHF, 0.93, 1.0, 0.172), G.subTube(cHR, 0.0, 0.05, 0.172), G.subTube(cHR, 0.5, 0.56, 0.172), G.subTube(cHR, 0.95, 1.0, 0.172)]), rubberMat);
  [0.012, 0.058, 0.51, 0.57, 0.94, 0.99].forEach((t) => clampOn(cHF, t, 0.172));
  [0.01, 0.04, 0.508, 0.552, 0.955, 0.993].forEach((t) => clampOn(cHR, t, 0.172));

  const IX = Q.IC_X;
  p = part('INT-04', 'Intercooler', 'INT', 1, [-3.4, -0.7, 0], '98-fin front-mount air-to-air bar-and-plate intercooler.');
  add(p, xf(G.box(0.26, 1.48, 3.9), [IX, 0.15, 0]), MAT.core());
  const icTubes: InstItem[] = [];
  const icFins: InstItem[] = [];
  for (let j = 0; j < 13; j++) icTubes.push({ p: [IX, -0.55 + j * 0.1167, 0] });
  inst(p, G.cbox(0.34, 0.045, 3.9, 0.01), aluMachMat, icTubes);
  for (let j = 0; j < 98; j++) icFins.push({ p: [IX, 0.15, -1.94 + j * 0.04] });
  inst(p, G.box(0.31, 1.46, 0.007), aluMachMat, icFins);
  const tanks: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    tanks.push(xf(G.cbox(0.5, 1.56, 0.36, 0.09), [IX + 0.02, 0.15, s * 2.13]));
    tanks.push(xf(G.cbox(0.06, 0.2, 0.3, 0.02), [IX, 1.02, s * 1.6]));
    tanks.push(xf(G.cbox(0.06, 0.2, 0.3, 0.02), [IX, -0.72, s * 1.6]));
  }
  tanks.push(xf(G.cyl(0.165, 0.2, 18, 'x'), [-4.62, 0.55, 2.13]));
  tanks.push(xf(G.cyl(0.165, 0.2, 18, 'x'), [-4.62, -0.05, 2.13]));
  tanks.push(xf(G.cyl(0.185, 0.2, 18, 'x'), [-4.62, 0.5, -2.13]));
  tanks.push(xf(G.cbox(0.4, 0.05, 3.94, 0.015), [IX, 0.92, 0]));
  tanks.push(xf(G.cbox(0.4, 0.05, 3.94, 0.015), [IX, -0.62, 0]));
  add(p, merge(tanks), aluMat);
  add(p, merge([xf(G.cbox(0.05, 0.4, 0.2, 0.01), [Q.IC_X + 0.12, 1.1, 0.9]), xf(G.cbox(0.05, 0.4, 0.2, 0.01), [Q.IC_X + 0.12, 1.1, -0.9]), xf(G.hex(0.05, 0.05), [Q.IC_X, -0.68, 2.13])]), steelDarkMat);

  const cold: Array<[number, number, number]> = [[-4.6, 0.5, -2.13], [-4.2, 0.55, -2.2], [-3.82, 1.0, -2.38], [-3.62, 1.9, -2.44], [-3.42, 2.42, -2.43], [-3.1, PY, PZ], [-2.86, PY, PZ]];
  CRV.cold = cold;
  p = part('INT-05', 'Cold charge pipe', 'INT', 1, [-1.6, 0, -2.9], 'Returns cooled pressurised charge from the intercooler to the surge plenum.');
  const cC = G.curve(cold);
  add(p, G.tube(cC, 0.17, 60, 14), aluMachMat);
  add(p, merge([G.subTube(cC, 0.0, 0.07, 0.192), G.subTube(cC, 0.45, 0.53, 0.192), G.subTube(cC, 0.9, 1.0, 0.192)]), rubberMat);
  [0.012, 0.058, 0.46, 0.52, 0.91, 0.985].forEach((t) => clampOn(cC, t, 0.192));

  p = part('INT-06', 'Plenum', 'INT', 1, [0, 0.3, -4.9], 'Cast surge plenum equalizing charge pressure across all six individual throttle bodies.');
  const pg: THREE.BufferGeometry[] = [xf(G.capsuleX(0.33, -2.92, 2.95, 32), [0, PY, PZ])];
  for (let i = 0; i < 6; i++) {
    pg.push(xf(G.cyl(0.215, 0.36, 22, 'z'), [CX(i), PY, PZ + 0.38]));
    pg.push(xf(G.torus(0.335, 0.022, 'x', 28, 6), [CX(i) + 0.485, PY, PZ]));
  }
  pg.push(xf(G.cbox(5.2, 0.05, 0.08, 0.02), [0, PY + 0.335, PZ]));
  pg.push(xf(G.cbox(5.2, 0.08, 0.05, 0.02), [0, PY, PZ - 0.335]));
  pg.push(xf(G.cyl(0.06, 0.12, 12), [1.6, PY + 0.36, PZ]));
  pg.push(xf(G.cyl(0.09, 0.1, 12), [-1.2, PY - 0.36, PZ]));
  pg.push(xf(G.cbox(0.3, 0.2, 0.3, 0.03), [0.2, PY - 0.42, PZ + 0.1]));
  add(p, merge(pg), aluMat);
  const cpl: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) cpl.push(xf(G.cyl(0.235, 0.2, 22, 'z'), [CX(i), PY, -2.06]));
  add(p, merge(cpl), rubberMat);
  for (let i = 0; i < 6; i++) for (const z of [-2.12, -2.0]) clamps.push({ p: [CX(i), PY, z], r: [Math.PI / 2, 0, 0], s: [0.249, 1, 0.249] });

  p = part('INT-07', 'Throttle bodies', 'INT', 1, [0, 0.3, -3.6], 'Six individual throttle bodies (ITBs) for razor-sharp transient throttle response.');
  const tbGeo = merge([
    G.lathe([[0.19, -0.18], [0.25, -0.18], [0.25, -0.14], [0.215, -0.12], [0.215, 0.12], [0.25, 0.14], [0.25, 0.18], [0.19, 0.18]], 28, 'z'),
    xf(G.cyl(0.035, 0.1, 10), [0, 0.24, 0]),
    xf(G.cbox(0.1, 0.05, 0.14, 0.012), [0, 0.3, 0]),
    xf(G.cbox(0.52, 0.52, 0.03, 0.012), [0, 0, 0.175]),
  ]);
  inst(p, tbGeo, aluMat, [0, 1, 2, 3, 4, 5].map((i) => ({ p: [CX(i), PY, Q.TB_Z] })));
  const tbb: InstItem[] = [];
  for (let i = 0; i < 6; i++) for (const a of [-1, 1]) for (const b of [-1, 1]) tbb.push({ p: [CX(i) + a * 0.21, PY + b * 0.21, Q.TB_Z + 0.19], r: [-Math.PI / 2, 0, 0] });
  inst(p, G.bolt(0.03, 0.035), steelMat, tbb);

  const platesMesh = new THREE.InstancedMesh(merge([G.cyl(0.186, 0.012, 24), G.cyl(0.02, 0.44, 8, 'x')]), zincMat, 6);
  platesMesh.frustumCulled = false;
  p = part('INT-08', 'Throttle plates', 'INT', 1, [0, 0.3, -2.9], 'Six synchronized brass butterfly plates metering airflow into each cylinder.');
  p.group.add(platesMesh);
  reg(p, platesMesh);
  K.plates = platesMesh;

  p = part('INT-09', 'Throttle linkage', 'INT', 1, [0, 1.4, -3.3], 'Single mechanical shaft and return springs opening all six throttles in lockstep.');
  const lg: THREE.BufferGeometry[] = [xf(G.cyl(0.022, 5.5, 8, 'x'), [0, PY + 0.33, Q.TB_Z])];
  for (let i = 0; i < 6; i++) {
    lg.push(xf(G.cbox(0.05, 0.14, 0.03, 0.01), [CX(i) + 0.1, PY + 0.33, Q.TB_Z], [0.5, 0, 0]));
    lg.push(xf(G.helix(0.035, 0.008, 0.12, 6), [CX(i) - 0.16, PY + 0.33, Q.TB_Z], [0, 0, Math.PI / 2]));
  }
  lg.push(xf(G.cyl(0.14, 0.03, 20, 'x'), [-2.8, PY + 0.33, Q.TB_Z]));
  add(p, merge(lg), steelMat);

  p = part('INT-10', 'Intake manifold', 'INT', 1, [0, 0.2, -2.3], 'Six short cast runners delivering high-velocity air straight into the intake ports.');
  const rg: THREE.BufferGeometry[] = [];
  CRV.intRun = [];
  for (let i = 0; i < 6; i++) {
    const pts: Array<[number, number, number]> = [[CX(i), PY, -1.6], [CX(i), PY - 0.05, -1.42], [CX(i), 2.42, -1.2], [CX(i), 2.4, -1.07]];
    CRV.intRun[i] = pts;
    rg.push(G.tube(pts, 0.19, 12, 16));
    rg.push(xf(G.cbox(0.52, 0.52, 0.035, 0.012), [CX(i), PY, -1.585]));
    rg.push(xf(G.cyl(0.06, 0.12, 10), [CX(i), 2.68, -1.32], [0.3, 0, 0]));
  }
  rg.push(xf(G.cbox(6.0, 0.5, 0.05, 0.02), [0, 2.4, -1.105]));
  rg.push(G.tube([[-2.6, 2.24, -1.34], [0, 2.24, -1.34], [2.6, 2.24, -1.34]], 0.055, 8, 10));
  for (let i = 0; i < 6; i++) rg.push(xf(G.cyl(0.04, 0.1, 8), [CX(i), 2.28, -1.34]));
  add(p, merge(rg), aluMat);
  const mb: InstItem[] = [];
  for (let i = 0; i < 7; i++) for (const b of [-1, 1]) mb.push({ p: [X_MAIN[i], 2.4 + b * 0.2, -1.13], r: [-Math.PI / 2, 0, 0] });
  inst(p, G.bolt(0.035, 0.04), steelMat, mb);

  p = part('INT-11', 'Hose clamps', 'INT', 1, [-1.2, 1.3, -1.2], 'Stainless worm-drive bands clamping every silicone/rubber boost coupler.');
  inst(p, merge([new THREE.CylinderGeometry(1, 1, 0.05, 24, 1, true), xf(G.box(0.16, 0.07, 0.3), [1.03, 0, 0]), xf(G.hex(0.07, 0.06, 'z'), [1.04, 0, 0.2])]), steelMat, clamps);

  /* ---------------- ignition, fuel & secondary details ---------------- */
  p = part('IGN-01', 'Coil packs', 'IGN', 3, [0, 3.9, 0], 'Six individual coil-on-plug ignition transformers inside the cam valley.');
  inst(
    p,
    merge([xf(G.cbox(0.36, 0.36, 0.34, 0.03), [0, 0.12, 0]), xf(G.cbox(0.16, 0.12, 0.2, 0.02), [0, 0.16, 0.24]), xf(G.cyl(0.075, 0.5, 14), [0, -0.3, 0]), xf(G.cbox(0.3, 0.03, 0.26, 0.01), [0, 0.31, 0]), xf(G.cyl(0.03, 0.05, 8), [0.13, 0.31, -0.11]), xf(G.cyl(0.03, 0.05, 8), [-0.13, 0.31, 0.11])]),
    plasticMat,
    [0, 1, 2, 3, 4, 5].map((i) => ({ p: [CX(i), 3.02, 0] })),
  );

  p = part('IGN-02', 'Spark plugs', 'IGN', 3, [0, 3.0, 0], 'Center-mounted ceramic spark plugs firing in 1-5-3-6-2-4 order.');
  inst(p, merge([xf(G.cyl(0.045, 0.2, 12), [0, 0.1, 0]), xf(G.hex(0.075, 0.1), [0, 0.27, 0]), xf(G.cyl(0.012, 0.05, 6), [0, -0.02, 0]), xf(G.cyl(0.025, 0.08, 8), [0, 0.72, 0])]), steelMat, [0, 1, 2, 3, 4, 5].map((i) => ({ p: [CX(i), 1.99, 0] })));
  inst(p, xf(G.lathe([[0.001, 0], [0.04, 0], [0.045, 0.3], [0.03, 0.34], [0.001, 0.34]], 14), [0, 0.32, 0]), ceramicMat, [0, 1, 2, 3, 4, 5].map((i) => ({ p: [CX(i), 1.99, 0] })));

  p = part('IGN-03', 'Fuel rail', 'IGN', 1, [0, 1.6, -2.6], 'Machined billet fuel rail balancing high-pressure supply across all six injectors.');
  add(p, merge([xf(G.cyl(0.065, 5.7, 14, 'x'), [0, 2.94, -1.36]), xf(G.hex(0.08, 0.1, 'x'), [-2.88, 2.94, -1.36]), xf(G.hex(0.08, 0.1, 'x'), [2.88, 2.94, -1.36]), xf(G.cbox(0.1, 0.3, 0.06, 0.015), [-1.455, 2.8, -1.28]), xf(G.cbox(0.1, 0.3, 0.06, 0.015), [1.455, 2.8, -1.28])]), aluMachMat);

  p = part('IGN-04', 'Injectors', 'IGN', 1, [0, 1.1, -2.6], 'Six top-feed sequential fuel injectors spraying atomized fuel into each runner.');
  inst(p, merge([G.lathe([[0.001, 0], [0.028, 0], [0.034, 0.05], [0.058, 0.07], [0.058, 0.19], [0.04, 0.21], [0.04, 0.3], [0.001, 0.3]], 14), xf(G.cbox(0.07, 0.07, 0.12, 0.012), [0, 0.15, -0.09])]), plasticMat, [0, 1, 2, 3, 4, 5].map((i) => ({ p: [CX(i), 2.64, -1.33], r: [0.1, 0, 0] })));
  inst(p, G.cyl(0.045, 0.025, 12), zincMat, [0, 1, 2, 3, 4, 5].map((i) => ({ p: [CX(i), 2.875, -1.355] })));

  p = part('IGN-05', 'Fuel pressure regulator', 'IGN', 1, [0.6, 1.6, -2.6], 'Rising-rate diaphragm regulator raising fuel pressure 1:1 with manifold boost.');
  add(p, xf(G.lathe([[0.001, -0.02], [0.05, -0.02], [0.06, 0.02], [0.13, 0.06], [0.14, 0.1], [0.14, 0.14], [0.11, 0.2], [0.03, 0.22], [0.03, 0.27], [0.001, 0.27]], 20, 'x'), [2.93, 2.94, -1.36]), zincMat);
  add(p, G.tube([[3.18, 2.94, -1.36], [3.3, 2.9, -1.45], [3.34, 2.5, -1.56], [3.3, 1.9, -1.55]], 0.03, 16, 8), rubberMat);

  p = part('IGN-06', 'Fuel feed hose', 'IGN', 1, [-0.6, 1.6, -2.6], 'Braided stainless fuel supply line entering the front of the rail.');
  add(p, G.tube([[-2.93, 2.94, -1.36], [-3.12, 2.9, -1.48], [-3.2, 2.3, -1.62], [-3.16, 1.5, -1.62]], 0.04, 20, 8), braidMat);

  p = part('IGN-07', 'Injector harness', 'IGN', 1, [0, 2.1, -2.3], 'Sealed wiring loom feeding ECU injector pulse signals.');
  const hrg: THREE.BufferGeometry[] = [G.tube([[-2.8, 3.08, -1.16], [0, 3.08, -1.16], [2.8, 3.08, -1.16]], 0.04, 8, 8)];
  for (let i = 0; i < 6; i++) hrg.push(G.tube([[CX(i) + 0.1, 3.08, -1.16], [CX(i) + 0.05, 3.02, -1.3], [CX(i), 2.86, -1.42], [CX(i), 2.8, -1.43]], 0.018, 8, 6));
  add(p, merge(hrg), rubberMat);

  p = part('IGN-08', 'Crank angle sensor', 'IGN', 4, [-2.9, 1.0, 0.4], 'Optical CAS on the exhaust camshaft nose tracking exact crank position.');
  add(p, merge([xf(G.lathe([[0.001, -3.84], [0.2, -3.84], [0.24, -3.8], [0.24, -3.66], [0.3, -3.64], [0.3, -3.58], [0.001, -3.58]], 24, 'x'), [0, Q.CAM_Y, Q.CAM_Z]), xf(G.cbox(0.14, 0.12, 0.2, 0.02), [-3.72, Q.CAM_Y + 0.28, Q.CAM_Z])]), aluDarkMat);

  p = part('BLK-16', 'Water outlet', 'BLK', 5, [-0.4, 1.25, -0.6], 'Thermostat neck exiting the front of the cylinder head to the radiator.');
  add(p, merge([G.tube([[-2.7, 2.5, -1.0], [-2.95, 2.6, -1.3], [-3.3, 2.64, -1.42], [-3.75, 2.56, -1.42]], 0.13, 20, 12), xf(G.cbox(0.4, 0.34, 0.1, 0.03), [-2.72, 2.45, -1.08])]), aluMat);

  /* Second-pass micro details */
  for (const side of [-1, 1]) {
    const det: THREE.BufferGeometry[] = [];
    for (let j = 0; j < 6; j++)
      for (const d of [-0.3, 0.3]) det.push(xf(G.cyl(0.085, 0.06, 12), [-2.75 + j * 1.1, 3.415, side * CZ + d], [d > 0 ? 0.55 : -0.55, 0, 0]));
    for (const d of [-0.15, 0.15]) det.push(xf(G.cbox(5.5, 0.03, 0.035, 0.01), [0, 3.53, side * CZ + d]));
    det.push(xf(G.cbox(1.5, 0.022, 0.2, 0.008), [0.35, 3.536, side * CZ]));
    det.push(xf(G.cbox(0.2, 0.22, 0.66, 0.04), [-2.96, 3.22, side * CZ]));
    det.push(xf(G.cbox(0.2, 0.22, 0.66, 0.04), [2.97, 3.22, side * CZ]));
    for (let j = 0; j < 5; j++) det.push(xf(G.cbox(0.05, 0.2, 0.03, 0.01), [-2.2 + j * 1.1, 3.2, side * (CZ + 0.385)]));
    add(PID[side > 0 ? 'HED-11' : 'HED-10'], merge(det), redMat);
  }
  const bg: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    [1, 3, 5].forEach((j) => bg.push(xf(G.hex(0.05, 0.05, 'z'), [X_MAIN[j] + 0.25, 0.95, s * 0.725])));
    for (let i = 0; i < 6; i++) {
      bg.push(xf(G.cbox(0.6, 0.04, 0.045, 0.012), [CX(i), 0.62, s * 0.84], [0, 0, i % 2 ? 0.35 : -0.35]));
      bg.push(xf(G.cyl(0.035, 0.05, 8, 'z'), [CX(i) - 0.3, 1.62, s * 0.72]));
    }
    bg.push(xf(G.cbox(0.7, 0.26, 0.03, 0.01), [s * 2.2, 1.45, s * 0.715]));
  }
  add(PID['BLK-01'], merge(bg), ironBlockMat);
  add(PID['BLK-01'], merge([xf(G.cyl(0.075, 0.12, 14, 'z'), [-1.0, 0.92, -0.78]), xf(G.cyl(0.075, 0.12, 14, 'z'), [1.0, 0.92, -0.78]), xf(G.cbox(0.16, 0.12, 0.1, 0.02), [-2.0, 0.3, -1.03])]), plasticMat);

  p = part('BLK-17', 'Coolant pipe', 'BLK', 6, [0, -2.5, -0.7], 'Steel hard pipe feeding coolant to turbo housings and heater core.');
  const cpg: THREE.BufferGeometry[] = [G.tube([[-2.95, 1.56, -0.84], [0, 1.56, -0.84], [2.7, 1.56, -0.84], [3.0, 1.75, -0.8]], 0.06, 24, 10)];
  [-2.0, 0, 2.0].forEach((x) => cpg.push(xf(G.cbox(0.1, 0.16, 0.06, 0.015), [x, 1.56, -0.775])));
  add(p, merge(cpg), steelMat);
  inst(p, G.bolt(0.03, 0.035), zincMat, [-2.0, 0, 2.0].map((x) => ({ p: [x, 1.6, -0.81], r: [-Math.PI / 2, 0, 0] })));

  p = part('HED-21', 'Lifting eyes', 'HED', 5, [0, 1.9, 0], 'Forged steel engine hoist hooks.');
  const eye = G.rrect(0.3, 0.5, 0.08);
  G.hole(eye, 0, 0.1, 0.07);
  add(p, merge([xf(G.ext(eye, 0.035, 0, 12), [-2.92, 3.1, 1.09]), xf(G.ext(eye, 0.035, 0, 12), [2.92, 3.1, -1.12])]), steelDarkMat);

  p = part('INT-12', 'Vacuum lines', 'INT', 1, [0, 0.9, -4.4], 'Manifold reference lines for FPR, boost control, and brake booster.');
  add(
    p,
    merge([
      G.tube([[1.6, PY + 0.42, PZ], [1.75, PY + 0.62, PZ + 0.3], [2.4, 3.15, -1.7], [2.9, 3.08, -1.4], [3.02, 2.98, -1.36]], 0.022, 30, 6),
      G.tube([[-1.2, PY - 0.42, PZ], [-1.0, PY - 0.62, PZ - 0.05], [0.8, PY - 0.7, PZ - 0.1], [2.6, PY - 0.55, PZ - 0.05], [3.3, PY - 0.3, PZ + 0.2]], 0.05, 34, 8),
      G.tube([[0.2, PY - 0.52, PZ + 0.1], [0.2, PY - 0.75, PZ + 0.35], [0.1, 1.9, -1.6], [0.0, 1.7, -1.1]], 0.03, 24, 6),
      G.tube([[-2.2, PY + 0.3, PZ + 0.15], [-2.3, PY + 0.55, PZ + 0.4], [-2.6, 3.1, -1.5], [-2.9, 3.2, -0.9], [-2.95, 3.3, -0.3]], 0.02, 30, 6),
    ]),
    rubberMat,
  );
  add(p, merge([xf(G.cbox(0.24, 0.3, 0.2, 0.03), [0.0, 1.62, -1.08]), xf(G.cyl(0.05, 0.14, 10, 'x'), [0.16, 1.62, -1.08])]), aluDarkMat);

  p = part('BLK-18', 'A/C compressor', 'BLK', 4, [-1.3, -0.9, -1.7], 'Belt-driven refrigerant compressor mounted low on the intake side.');
  add(p, merge([xf(G.cyl(0.28, 0.7, 24, 'x'), [-3.22, -0.2, -1.32]), xf(G.cbox(0.5, 0.16, 0.3, 0.03), [-3.2, 0.12, -1.3]), xf(G.cyl(0.07, 0.14, 10), [-3.05, 0.26, -1.25]), xf(G.cyl(0.07, 0.14, 10), [-3.3, 0.26, -1.25]), xf(G.cbox(0.5, 0.12, 0.4, 0.03), [-3.15, -0.2, -1.02])]), aluMat);
  spinPulley(p, 0.24, -0.2, -1.32);

  p = part('BLK-19', 'Coolant hoses', 'BLK', 4, [-1.9, 0.6, -1.2], 'Radiator and heater core moulded hoses with stainless clamps.');
  const h1 = G.curve([[-3.7, 2.56, -1.42], [-4.25, 2.45, -1.3], [-4.6, 2.05, -1.05], [-4.75, 1.5, -0.9]]);
  const h2 = G.curve([[-3.58, 1.3, -0.5], [-4.0, 0.95, -0.85], [-4.4, 0.45, -1.15], [-4.6, 0.1, -1.3]]);
  add(p, merge([G.tube(h1, 0.15, 24, 12), G.tube(h2, 0.14, 24, 12), G.tube([[3.1, 2.4, -0.3], [3.45, 2.45, -0.35], [3.8, 2.7, -0.5], [4.0, 3.0, -0.55]], 0.07, 18, 8), G.tube([[3.1, 2.3, -0.52], [3.5, 2.3, -0.6], [3.9, 2.5, -0.8], [4.1, 2.8, -0.9]], 0.07, 18, 8)]), rubberMat);

  [0, 1].forEach((k) => {
    const xC = Q.xC[k];
    const xT = Q.xT[k];
    const nn = k ? 2 : 1;
    inst(PID['TRB-' + nn + '1'], merge([G.bolt(0.028, 0.035), xf(G.cbox(0.09, 0.012, 0.05, 0.004), [0, 0, 0.02])]), steelMat, ringItems(8, 0.325, xC + 0.105).map((it) => ({ p: [it.p[0], it.p[1] + Q.TY, it.p[2] + Q.TZ], r: [it.r![0], 0, -Math.PI / 2] })));
    add(PID['TRB-' + nn + '5'], merge([xf(G.torus(0.31, 0.028, 'x', 32, 8), [xT - 0.1, Q.TY, Q.TZ]), xf(G.torus(0.235, 0.02, 'x', 28, 8), [xT + 0.32, Q.TY, Q.TZ]), xf(G.cbox(0.06, 0.08, 0.14, 0.01), [xT - 0.1, Q.TY - 0.33, Q.TZ])]), steelMat);
  });

  [0, 1].forEach((k) => {
    const gsW: THREE.BufferGeometry[] = [];
    const J = CRV['turbIn' + (k ? 'R' : 'F')];
    for (let j = 0; j < 2; j++) gsW.push(xf(G.cbox(0.6, 0.03, 0.2, 0.01), [(CX(k * 3 + j) + CX(k * 3 + j + 1)) / 2, 2.4, 1.2]));
    gsW.push(xf(G.cbox(0.05, 0.26, 0.3, 0.01), [J[0], J[1] + 0.2, J[2] - 0.12]));
    add(PID['EXH-0' + (k + 1)], merge(gsW), rustMat);
  });

  /* Build real pipe-centerline airflow curves transformed into root local space */
  const airflow: AirflowCurves = { intake: [], exhaust: [] };
  const toCurve = (pts: Array<[number, number, number]>) =>
    new THREE.CatmullRomCurve3(pts.map((q) => V3(q[0], q[1], q[2])), false, 'centripetal');
  for (let k = 0; k < 2; k++) {
    const inl: Array<[number, number, number]> = k ? CRV.inR : CRV.inF;
    const hot: Array<[number, number, number]> = k ? CRV.hotR : CRV.hotF;
    airflow.intake.push(
      toCurve([
        [inl[0][0] - 0.9, inl[0][1], inl[0][2]],
        ...inl,
        ...hot,
        [Q.IC_X, hot[hot.length - 1][1], 1.7],
        [Q.IC_X, 0.2, 0],
        [Q.IC_X, 0.5, -1.7],
        ...CRV.cold,
        [CX(k * 3 + 1), Q.PL_Y, Q.PL_Z],
        [CX(k * 3 + 1), Q.PL_Y, Q.TB_Z],
        ...CRV.intRun[k * 3 + 1],
      ]),
    );
    airflow.exhaust.push(
      toCurve([
        [CX(k * 3 + 1), 2.38, 1.05],
        ...CRV.runner[k * 3 + 1].slice(1),
        ...(k ? CRV.dumpR : CRV.dumpF),
        ...CRV.front.slice(1),
        [5.6, 0.3, 1.88],
      ]),
    );
  }
  // Attach airflow particles in ENG local space so scale & rotation stay locked
  const labelSpecs: Array<{ id: string; sub: string; offset: [number, number, number] }> = [
    { id: 'HED-10', sub: 'Crinkle-red covers', offset: [0, 3.65, -0.71] },
    { id: 'INT-06', sub: '6-ITB surge tank', offset: [0, 2.9, -2.42] },
    { id: 'INT-04', sub: '98-fin air-to-air', offset: [-4.9, 1.25, 0] },
    { id: 'TRB-15', sub: 'Parallel twin volute', offset: [-1.02, 2.45, 2.1] },
    { id: 'EXH-01', sub: 'Equal-pulse cast', offset: [-1.5, 2.55, 1.45] },
    { id: 'HED-15', sub: '48T/24T cogged drive', offset: [-3.35, 3.4, 0] },
    { id: 'BLK-02', sub: 'Finned aluminium', offset: [0, -1.75, 0] },
  ];
  const labels: LabelAnchor[] = labelSpecs.map((ls) => ({
    id: ls.id,
    label: PID[ls.id].name,
    sub: ls.sub,
    assembly: PID[ls.id].uiAsm,
    object: ENG,
    offset: new THREE.Vector3(...ls.offset),
  }));

  const parts: PartRecord[] = PARTS.map((pp) => ({
    id: pp.id,
    name: pp.name,
    assembly: pp.uiAsm,
    description: pp.desc,
    spec: 'RB26DETT · 86×73.7 mm · 2,568 cc',
    object: pp.group,
  }));

  const _m = new THREE.Matrix4();
  const _v = new THREE.Vector3();
  const _s = new THREE.Vector3(1, 1, 1);
  const _qx = new THREE.Quaternion();

  const updatePose = (
    crankDeg: number,
    cylCombustion: number[],
    turboSpool: number,
    heatGlow: number,
    throttle: number,
    shake: number,
    paused: boolean,
    _dt: number,
    turboAng: number,
  ) => {
    const th = crankDeg * DEG;
    for (const s of SPIN) s.o.rotation.x = th * s.k;
    ENG.rotation.x = paused ? 0 : shake * (0.006 * Math.sin(th * 3) + 0.002 * (Math.random() - 0.5));
    ENG.position.y = 0.48 + (paused ? 0 : shake * 0.005 * (Math.random() - 0.5));

    for (let i = 0; i < 6; i++) {
      const a = (crankDeg - (E.FIRE[i] % 360)) * DEG;
      const y = pistonY(a);
      K.pistons[i].position.y = y;
      const rod = K.rods[i];
      rod.position.set(CX(i), E.R * Math.cos(a), E.R * Math.sin(a));
      rod.rotation.x = Math.atan2(-E.R * Math.sin(a), y - E.R * Math.cos(a));
      const gm = glowMeshes[i].material as THREE.MeshBasicMaterial;
      gm.opacity = (cylCombustion[i] || 0) * 0.55;
    }

    // Animated 24 valves + 24 bucket tappets + 24 helical springs
    for (const v of K.valves) {
      const c = mod(crankDeg - E.FIRE[v.cyl], 720);
      const l = (v.ex ? liftAt(c, Q.EX_OPEN, Q.EX_CLOSE) : liftAt(c, Q.IN_OPEN, Q.IN_CLOSE)) * Q.LIFT;
      _v.copy(v.head).addScaledVector(v.a, -l);
      _s.set(1, 1, 1);
      _m.compose(_v, v.q, _s);
      v.mesh.setMatrixAt(v.idx, _m);
      _v.copy(v.head).addScaledVector(v.a, Q.LV + 0.03 - 0.1 - l);
      _m.compose(_v, v.q, _s);
      K.mBk!.setMatrixAt(v.all, _m);
      _v.copy(v.head).addScaledVector(v.a, 0.6);
      _s.set(1, (0.34 - l) / 0.38, 1);
      _m.compose(_v, v.q, _s);
      K.mSp!.setMatrixAt(v.all, _m);
    }
    K.valves[0].mesh.instanceMatrix.needsUpdate = true;
    K.valves[2].mesh.instanceMatrix.needsUpdate = true;
    K.mBk!.instanceMatrix.needsUpdate = true;
    K.mSp!.instanceMatrix.needsUpdate = true;

    // Timing belt moving teeth
    const B = K.belt!;
    const s0 = -th * 0.27;
    _s.set(1, 1, 1);
    for (let i = 0; i < B.n; i++) {
      const q = B.path.at(s0 + i * B.pitch);
      _v.set(B.x, q.y - -q.tz * 0.015, q.z - q.ty * 0.015);
      _qx.setFromAxisAngle(V3X, Math.atan2(-q.ty, q.tz));
      _m.compose(_v, _qx, _s);
      B.mesh.setMatrixAt(i, _m);
    }
    B.mesh.instanceMatrix.needsUpdate = true;

    // Accessory belt moving notches & white paint marks
    const A = K.abelt!;
    const sa = -th * 0.56;
    for (let i = 0; i < A.n; i++) {
      const q = A.path.at(sa + i * A.pitch);
      _v.set(A.x, q.y + q.tz * 0.006, q.z - q.ty * 0.006);
      _qx.setFromAxisAngle(V3X, Math.atan2(-q.ty, q.tz));
      _m.compose(_v, _qx, _s);
      A.mesh.setMatrixAt(i, _m);
    }
    for (let i = 0; i < 4; i++) {
      const q = A.path.at(sa + (i * A.path.len) / 4);
      _v.set(A.x, q.y - q.tz * 0.031, q.z + q.ty * 0.031);
      _qx.setFromAxisAngle(V3X, Math.atan2(-q.ty, q.tz));
      _m.compose(_v, _qx, _s);
      A.marks.setMatrixAt(i, _m);
    }
    A.mesh.instanceMatrix.needsUpdate = true;
    A.marks.instanceMatrix.needsUpdate = true;

    // Turbo wheels & 6 individual throttle butterfly plates
    for (const w of K.turboWheels) w.rotation.x = turboAng;
    for (let i = 0; i < 6; i++) {
      _qx.setFromAxisAngle(V3X, Math.PI / 2 - (0.06 + 0.94 * throttle) * 84 * DEG);
      _v.set(CX(i), Q.PL_Y, Q.TB_Z);
      _m.compose(_v, _qx, _s);
      K.plates!.setMatrixAt(i, _m);
    }
    K.plates!.instanceMatrix.needsUpdate = true;

    // Subtle turbine housing heat glow at high boost/rpm
    const glowAmt = Math.max(0, heatGlow - 0.35) * 0.48 * (0.5 + 0.5 * turboSpool);
    for (const hm of heatMats) {
      hm.emissive.setRGB(glowAmt * 1.4, glowAmt * 0.34, glowAmt * 0.04);
    }
  };

  // Initial posed frame so valves, belt teeth, and pistons sit correctly on frame 0
  updatePose(0, [0, 0, 0, 0, 0, 0], 0, 0, 0, 0, true, 0.016, 0);

  return {
    root,
    centerOffset: new THREE.Vector3(0.08, 0.48, 0),
    parts,
    labels,
    airflow,
    setExplode(amount: number) {
      for (const pp of PARTS) {
        if (!pp.layer) continue;
        const L = LAYER_T[pp.layer];
        const e = smooth((amount - L[0]) / (L[1] - L[0]));
        pp.group.position.copy(pp.dir).multiplyScalar(e);
      }
    },
    setCutaway(enabled: boolean) {
      for (const g of cutawayGroups) {
        g.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            const mat = mesh.material as THREE.MeshPhysicalMaterial;
            mat.transparent = enabled;
            mat.opacity = enabled ? 0.24 : 1.0;
            mat.depthWrite = !enabled;
          }
        });
      }
    },
    setAssemblyVisibility(vis: Record<string, boolean>) {
      for (const pp of PARTS) {
        pp.group.visible = vis[pp.uiAsm] !== false;
      }
    },
    updatePose,
  };
}
