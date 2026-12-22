import * as THREE from 'three';
import type { CarSpec } from '../data/cars';
import {
  beltRibbon,
  DEG,
  G,
  lerp,
  merge,
  mod,
  ringItems,
  setInst,
  smooth,
  TAU,
  V3,
  volute,
  wrapPath,
  xf,
  type BeltPath,
  type InstItem,
} from './geometryKit';
import { createProtoMatSet, mk } from './materials';
import { buildRB26 } from './rb26Builder';
import type { AirflowCurves, EngineRig, LabelAnchor, PartRecord } from './engineTypes';

export type { EngineRig, LabelAnchor, PartRecord } from './engineTypes';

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

interface EPart {
  id: string;
  name: string;
  asm: string;
  layer: number;
  dir: THREE.Vector3;
  desc: string;
  group: THREE.Group;
  meshes: THREE.Mesh[];
}

function makeRegistry(eng: THREE.Group, car: CarSpec) {
  const parts: EPart[] = [];
  const byId: Record<string, EPart> = {};
  const cutawayGroups: THREE.Object3D[] = [];
  const part = (
    id: string,
    name: string,
    asm: string,
    layer: number,
    dir: [number, number, number],
    desc: string,
  ) => {
    const g = new THREE.Group();
    eng.add(g);
    const p: EPart = { id, name, asm, layer, dir: V3(dir[0], dir[1], dir[2]), desc, group: g, meshes: [] };
    parts.push(p);
    byId[id] = p;
    return p;
  };
  const reg = <T extends THREE.Mesh>(p: EPart, m: T): T => {
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.partId = p.id;
    p.meshes.push(m);
    return m;
  };
  const add = (p: EPart, geo: THREE.BufferGeometry, mat: THREE.Material, parent?: THREE.Object3D) => {
    const m = new THREE.Mesh(geo, mat);
    (parent || p.group).add(m);
    return reg(p, m);
  };
  const inst = (
    p: EPart,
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
  const finalizeParts = (): PartRecord[] =>
    parts.map((pp) => ({
      id: pp.id,
      name: pp.name,
      assembly: pp.asm,
      description: pp.desc,
      spec: `${car.engineCode} · ${car.boreMm}×${car.strokeMm} mm · ${car.displacementCc.toLocaleString()} cc`,
      object: pp.group,
    }));
  const setExplode = (amount: number) => {
    for (const pp of parts) {
      if (!pp.layer) continue;
      const L = LAYER_T[pp.layer];
      const e = smooth((amount - L[0]) / (L[1] - L[0]));
      pp.group.position.copy(pp.dir).multiplyScalar(e);
    }
  };
  const setCutaway = (enabled: boolean) => {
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
  };
  const setAssemblyVisibility = (vis: Record<string, boolean>) => {
    for (const pp of parts) pp.group.visible = vis[pp.asm] !== false;
  };
  return { parts, byId, cutawayGroups, part, reg, add, inst, finalizeParts, setExplode, setCutaway, setAssemblyVisibility };
}

/** Shared turbocharger assembly helper using real spiral volutes, 12-blade compressor, 11-blade turbine, CHRA & wastegate */
function addVoluteTurbo(
  reg: ReturnType<typeof makeRegistry>,
  MAT: ReturnType<typeof createProtoMatSet>,
  heatMats: THREE.MeshPhysicalMaterial[],
  turboWheels: THREE.Group[],
  opts: {
    idPrefix: string;
    label: string;
    pos: [number, number, number];
    rotY?: number;
    scale?: number;
    dir: [number, number, number];
    isETurbo?: boolean;
  },
) {
  const s = opts.scale ?? 1.0;
  const g = new THREE.Group();
  g.position.set(...opts.pos);
  if (opts.rotY) g.rotation.y = opts.rotY;
  g.scale.setScalar(s);

  const p = reg.part(
    opts.idPrefix,
    opts.label,
    'forced',
    2,
    opts.dir,
    opts.isETurbo
      ? 'Shaft-integrated electric turbocharger (eTurbo) spooling instantly with zero lag.'
      : 'Spiral volute turbocharger with 12-blade billet compressor, heat-blued turbine housing, and oil-cooled CHRA.',
  );
  p.group.add(g);

  const aluMat = MAT.alu();
  const aluMachMat = MAT.aluMach();
  const ironMat = MAT.iron();
  const steelMat = MAT.steel();
  const stainlessMat = MAT.stainless();
  const zincMat = MAT.zinc();
  const heatMat = MAT.heat();
  heatMats.push(heatMat);

  const xC = -0.45;
  const xT = 0.45;

  // Compressor volute scroll
  const cv = volute({ R0: 0.27, r0: 0.055, r1: 0.16, a0: Math.PI / 2 - 0.92 * TAU, a1: Math.PI / 2, stub: 0.34, ax: 1.2 });
  reg.add(
    p,
    xf(
      merge([
        cv.geo,
        G.lathe([[0.165, -0.36], [0.225, -0.36], [0.225, -0.32], [0.21, -0.3], [0.21, -0.12], [0.34, -0.07], [0.34, 0.1], [0.02, 0.1]], 28, 'x'),
        xf(G.torus(0.2, 0.025, 'x', 24, 8), [-0.36, 0, 0]),
        xf(G.cyl(0.175, 0.05, 20), [0, cv.end[0] + 0.02, cv.end[1]]),
      ]),
      [xC, 0, 0],
    ),
    aluMat,
    g,
  );

  // Spinning compressor wheel
  const cw = new THREE.Group();
  cw.position.set(xC, 0, 0);
  g.add(cw);
  turboWheels.push(cw);
  reg.add(p, G.lathe([[0.001, -0.31], [0.03, -0.31], [0.045, -0.27], [0.05, -0.2], [0.09, -0.08], [0.15, 0], [0.15, 0.03], [0.001, 0.03]], 20, 'x'), aluMachMat, cw);
  const cBlades: InstItem[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    cBlades.push({ p: [-0.1, 0.095 * Math.cos(a), 0.095 * Math.sin(a)], r: [a, 0.52, 0] });
  }
  reg.inst(p, G.box(0.19, 0.1, 0.012), aluMachMat, cBlades, cw);

  // CHRA centre bearing housing (+ eTurbo stator collar on Porsche 992.2!)
  reg.add(
    p,
    merge([
      G.lathe([[0.02, xC + 0.1], [0.31, xC + 0.1], [0.31, xC + 0.15], [0.18, xC + 0.22], [0.22, -0.08], [0.24, -0.05], [0.24, 0.05], [0.22, 0.08], [0.18, xT - 0.22], [0.29, xT - 0.15], [0.29, xT - 0.1], [0.02, xT - 0.1]], 24, 'x'),
      xf(G.cbox(0.16, 0.1, 0.16, 0.02), [0, 0.26, 0]),
      xf(G.cbox(0.18, 0.08, 0.18, 0.02), [0, -0.26, 0]),
    ]),
    opts.isETurbo ? MAT.aluDark() : ironMat,
    g,
  );
  if (opts.isETurbo) {
    reg.add(p, xf(G.cyl(0.32, 0.24, 24, 'x'), [0, 0, 0]), MAT.orangeHV(), g);
    reg.add(p, G.tube([[0, 0.3, 0], [0.08, 0.65, -0.15], [0.2, 0.85, -0.45]], 0.045, 16, 8), MAT.orangeHV(), g);
  }
  reg.inst(
    p,
    G.bolt(0.028, 0.035),
    steelMat,
    ringItems(8, 0.29, xC + 0.16).map((it) => ({ p: it.p, r: [it.r![0], 0, -Math.PI / 2] })),
    g,
  );

  // Spinning turbine wheel
  const tw = new THREE.Group();
  tw.position.set(xT, 0, 0);
  g.add(tw);
  turboWheels.push(tw);
  reg.add(p, G.lathe([[0.001, 0.29], [0.03, 0.29], [0.04, 0.24], [0.06, 0.15], [0.16, 0], [0.16, -0.03], [0.001, -0.03]], 20, 'x'), stainlessMat, tw);
  const tBlades: InstItem[] = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU;
    tBlades.push({ p: [0.09, 0.1 * Math.cos(a), 0.1 * Math.sin(a)], r: [a, -0.5, 0] });
  }
  reg.inst(p, G.box(0.19, 0.11, 0.014), stainlessMat, tBlades, tw);

  // Heat-blued turbine volute scroll + V-band
  const tv = volute({ R0: 0.2, r0: 0.055, r1: 0.175, a0: 0.92 * TAU, a1: 0, stub: 0.44, ax: 1.2 });
  reg.add(
    p,
    xf(
      merge([
        tv.geo,
        G.lathe([[0.02, -0.1], [0.3, -0.1], [0.32, -0.06], [0.32, 0.07], [0.215, 0.12], [0.215, 0.3], [0.24, 0.3], [0.24, 0.34], [0.17, 0.34]], 28, 'x'),
        xf(G.cbox(0.46, 0.42, 0.06, 0.02), [0, tv.end[0], tv.end[1] - 0.01]),
      ]),
      [xT, 0, 0],
    ),
    heatMat,
    g,
  );
  reg.add(p, merge([xf(G.torus(0.31, 0.026, 'x', 24, 8), [xT - 0.1, 0, 0]), xf(G.torus(0.235, 0.02, 'x', 22, 8), [xT + 0.32, 0, 0])]), steelMat, g);

  // Wastegate actuator + rod
  if (!opts.isETurbo) {
    reg.add(
      p,
      merge([
        xf(G.lathe([[0.02, -0.1], [0.13, -0.1], [0.16, -0.03], [0.16, 0.03], [0.13, 0.1], [0.03, 0.1]], 18, 'x'), [xC + 0.1, -0.45, -0.34]),
        xf(G.cyl(0.016, 0.65, 8, 'x'), [0, -0.45, -0.34]),
      ]),
      zincMat,
      g,
    );
  }
}

/** Add a realistic cone air filter with radial pleats */
function addConeFilter(
  reg: ReturnType<typeof makeRegistry>,
  p: EPart,
  MAT: ReturnType<typeof createProtoMatSet>,
  pos: [number, number, number],
  rotY = 0,
  scale = 1.0,
) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.y = rotY;
  g.scale.setScalar(scale);
  p.group.add(g);
  const filterMat = MAT.filter();
  reg.add(p, G.lathe([[0.001, -0.82], [0.25, -0.82], [0.29, -0.78], [0.29, -0.74], [0.26, -0.74], [0.32, -0.02], [0.35, -0.02], [0.35, 0.04], [0.2, 0.06], [0.2, 0.14], [0.001, 0.14]], 24, 'x'), MAT.aluMach(), g);
  reg.add(p, xf(G.cone(0.255, 0.315, 0.72, 24, 'x'), [-0.38, 0, 0]), filterMat, g);
  const pleats: InstItem[] = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU;
    pleats.push({ p: [-0.38, 0.3 * Math.cos(a), 0.3 * Math.sin(a)], r: [a, 0, 0.075] });
  }
  reg.inst(p, G.box(0.7, 0.046, 0.014), filterMat, pleats, g);
}

/** Build the museum-grade 13B-REW twin-rotor Wankel engine */
function build13BREW(car: CarSpec): EngineRig {
  const MAT = createProtoMatSet();
  const root = new THREE.Group();
  const ENG = new THREE.Group();
  const SCALE = 0.285;
  ENG.scale.setScalar(SCALE);
  ENG.position.set(0.05, 0.52, 0);
  ENG.rotation.y = Math.PI * 0.14;
  root.add(ENG);

  const reg = makeRegistry(ENG, car);
  const spin: Array<{ o: THREE.Object3D; k: number }> = [];
  const turboWheels: THREE.Group[] = [];
  const heatMats: THREE.MeshPhysicalMaterial[] = [];

  const aluMat = MAT.alu();
  const aluMachMat = MAT.aluMach();
  const aluDarkMat = MAT.aluDark();
  const ironMat = MAT.iron();
  const steelMat = MAT.steel();
  const steelDarkMat = MAT.steelDark();
  const zincMat = MAT.zinc();
  const beltMat = MAT.belt();
  const rubberMat = MAT.rubber();
  const plasticMat = MAT.plastic();
  const ceramicMat = MAT.ceramic();
  const stainlessMat = MAT.stainless();
  const braidMat = MAT.braid();
  const copperMat = MAT.copper();

  // Epitrochoid contour generator: x = e cos(3t) + R cos(t), y = e sin(3t) + R sin(t)
  const E_R = 0.22; // eccentricity
  const R_R = 1.06; // generating radius
  const outerShape = new THREE.Shape();
  const innerHole = new THREE.Path();
  for (let i = 0; i <= 96; i++) {
    const t = (i / 96) * TAU;
    const ix = E_R * Math.cos(3 * t) + R_R * Math.cos(t);
    const iy = E_R * Math.sin(3 * t) + R_R * Math.sin(t);
    const ox = ix * 1.24;
    const oy = iy * 1.24;
    if (i === 0) {
      outerShape.moveTo(ox, oy);
      innerHole.moveTo(ix, iy);
    } else {
      outerShape.lineTo(ox, oy);
      innerHole.lineTo(ix, iy);
    }
  }
  outerShape.holes.push(innerHole);

  const ironPlateShape = new THREE.Shape();
  for (let i = 0; i <= 96; i++) {
    const t = (i / 96) * TAU;
    const ox = (E_R * Math.cos(3 * t) + R_R * Math.cos(t)) * 1.25;
    const oy = (E_R * Math.sin(3 * t) + R_R * Math.sin(t)) * 1.25;
    if (i === 0) ironPlateShape.moveTo(ox, oy);
    else ironPlateShape.lineTo(ox, oy);
  }
  G.hole(ironPlateShape, 0, 0, 0.28);

  // Rotor housings + cooling ribs
  const housingP = reg.part('ROTARY-HSG', 'Epitrochoid rotor housings', 'block', 6, [0, -1.8, 0], 'Twin CNC-finished aluminium trochoid housings with peripheral water-jacket cooling ribs.');
  reg.cutawayGroups.push(housingP.group);
  for (const x of [-0.72, 0.72]) {
    reg.add(housingP, G.slabX(outerShape, x, 0.88, 0.03, 24), aluMachMat);
    // Horizontal peripheral cooling fins along both flanks
    for (const fy of [-1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05]) {
      for (const s of [-1, 1]) {
        reg.add(housingP, xf(G.cbox(0.82, 0.06, 0.14, 0.015), [x, fy, s * 1.32]), aluMat);
      }
    }
  }

  // Front, center & rear cast-iron plates + 12 tension tie bolts
  const ironP = reg.part('ROTARY-IRN', 'Side & centre irons', 'block', 6, [0, -2.5, 0], 'Nitrided cast-iron end and intermediate housings clamped by 12 through-bolts.');
  reg.cutawayGroups.push(ironP.group);
  for (const x of [-1.34, 0, 1.34]) {
    reg.add(ironP, G.slabX(ironPlateShape, x, 0.36, 0.03, 24), ironMat);
  }
  const tieBolts: InstItem[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const rad = i % 2 === 0 ? 1.44 : 1.24;
    tieBolts.push({ p: [0, rad * Math.sin(a), rad * Math.cos(a)], r: [0, 0, Math.PI / 2] });
  }
  reg.inst(ironP, merge([G.cyl(0.048, 3.16, 10), xf(G.hex(0.08, 0.08), [0, 1.59, 0]), xf(G.hex(0.08, 0.08), [0, -1.59, 0])]), steelDarkMat, tieBolts);

  // Finned aluminum oil pan + oil filter
  const sumpP = reg.part('ROTARY-SUMP', 'Finned oil pan', 'block', 6, [0, -3.9, 0], 'Cast aluminium wet sump with deep cooling ribs beneath both rotor housings.');
  reg.add(sumpP, merge([xf(G.cbox(3.1, 0.56, 2.3, 0.06), [0, -1.42, 0]), xf(G.cbox(3.25, 0.08, 2.45, 0.02), [0, -1.16, 0])]), aluMat);
  const sumpFins: InstItem[] = [];
  for (let i = 0; i < 11; i++) sumpFins.push({ p: [-1.25 + i * 0.25, -1.72, 0] });
  reg.inst(sumpP, G.cbox(0.05, 0.09, 2.1, 0.015), aluMat, sumpFins);
  reg.add(sumpP, xf(G.lathe([[0.001, 0], [0.22, 0], [0.24, 0.45], [0.16, 0.5], [0.001, 0.5]], 20, 'y'), [1.05, 0.85, -1.1]), plasticMat);

  // Eccentric shaft + counterweights + flywheel
  const eshaftP = reg.part('ROTARY-ESHAFT', 'Eccentric shaft & counterweights', 'rotating', 0, [0, 0, 0], 'Hardened steel e-shaft carrying two 180°-opposed lobes, counterweights, and starter ring gear.');
  const eShaftGrp = new THREE.Group();
  eshaftP.group.add(eShaftGrp);
  spin.push({ o: eShaftGrp, k: 1 });
  reg.add(eshaftP, G.cyl(0.2, 4.3, 24, 'x'), MAT.forged(), eShaftGrp);
  reg.add(eshaftP, xf(G.cyl(0.32, 0.72, 24, 'x'), [-0.72, E_R, 0]), steelMat, eShaftGrp);
  reg.add(eshaftP, xf(G.cyl(0.32, 0.72, 24, 'x'), [0.72, -E_R, 0]), steelMat, eShaftGrp);
  // Rear flywheel with 108 teeth
  reg.add(eshaftP, G.lathe([[0.001, 1.78], [0.6, 1.78], [1.28, 1.82], [1.28, 1.96], [0.55, 1.96], [0.001, 1.96]], 48, 'x'), steelDarkMat, eShaftGrp);
  reg.inst(eshaftP, G.cbox(0.12, 0.08, 0.04, 0.01), steelMat, ringItems(108, 1.31, 1.88), eShaftGrp);
  // Front crank pulley
  reg.add(eshaftP, G.lathe([[0.001, -2.28], [0.46, -2.28], [0.52, -2.14], [0.52, -2.02], [0.001, -2.02]], 32, 'x'), steelDarkMat, eShaftGrp);
  reg.add(eshaftP, xf(G.box(0.02, 0.14, 0.03), [-2.29, 0.34, 0]), ceramicMat, eShaftGrp);

  // Twin Reuleaux triangular rotors orbiting at 1/3 e-shaft angle
  const rotorShape = new THREE.Shape();
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * TAU;
    const lobe = 0.89 + 0.17 * Math.cos(3 * a);
    const rx = lobe * Math.cos(a);
    const ry = lobe * Math.sin(a);
    if (i === 0) rotorShape.moveTo(rx, ry);
    else rotorShape.lineTo(rx, ry);
  }
  G.hole(rotorShape, 0, 0, 0.36);

  const rotorMeshes: THREE.Group[] = [];
  const glowMeshes: THREE.Mesh[] = [];
  const rP = reg.part('ROTARY-RTR', 'Triangular rotors & apex seals', 'rotating', 0, [0, 0, 0], 'Two 654 cc cast rotors orbiting inside the trochoid chambers at 1:3 e-shaft speed with bronze internal gears and 3 apex seals.');
  [
    { x: -0.72, name: 'Front' },
    { x: 0.72, name: 'Rear' },
  ].forEach((r, idx) => {
    const rg = new THREE.Group();
    rg.position.x = r.x;
    rP.group.add(rg);
    rotorMeshes.push(rg);
    reg.add(rP, G.slabX(rotorShape, 0, 0.76, 0.02, 24), MAT.forged(), rg);
    // Bronze internal gear + 3 hard apex seals
    reg.add(rP, xf(G.torus(0.39, 0.045, 'x', 24, 8), [0, 0, 0]), copperMat, rg);
    for (let k = 0; k < 3; k++) {
      const sa = (k / 3) * TAU;
      reg.add(rP, xf(G.cbox(0.8, 0.045, 0.055, 0.01), [0, 1.045 * Math.sin(sa), 1.045 * Math.cos(sa)], [-sa, 0, 0]), steelMat, rg);
    }
    const gm = new THREE.Mesh(
      G.cyl(0.45, 0.35, 16, 'x'),
      new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    gm.position.set(r.x, 0.25, 0.75);
    ENG.add(gm);
    glowMeshes.push(gm);
    void idx;
  });

  // Accessory drive belt + alternator + water pump
  const driveP = reg.part('ROTARY-BELT', 'Front belt, alternator & water pump', 'timing', 4, [-1.8, 0, 0], 'Serpentine belt driving the alternator and high-flow rotary water pump.');
  const pul = [{ z: 0, y: 0, R: 0.48 }, { z: 0.08, y: 1.15, R: 0.32 }, { z: -1.02, y: 0.78, R: 0.22 }];
  const bPath = wrapPath(pul);
  reg.add(driveP, beltRibbon(bPath, -2.2, -2.04, 0.03), beltMat);
  const nB = Math.round(bPath.len / 0.11);
  const bMesh = new THREE.InstancedMesh(G.box(0.165, 0.016, 0.045), rubberMat, nB);
  bMesh.frustumCulled = false;
  driveP.group.add(bMesh);
  reg.reg(driveP, bMesh);
  reg.add(driveP, xf(G.lathe([[0.001, -2.0], [0.28, -2.0], [0.34, -1.94], [0.34, -1.52], [0.28, -1.46], [0.001, -1.46]], 24, 'x'), [0, 0.78, -1.02]), aluMat);
  reg.add(driveP, xf(G.cyl(0.36, 0.42, 22, 'x'), [-1.78, 1.15, 0.08]), aluDarkMat);

  // Twin sequential Hitachi HT12 volute turbos + exhaust crossover + downpipe
  addVoluteTurbo(reg, MAT, heatMats, turboWheels, { idPrefix: 'TRB-1', label: 'Primary sequential turbo', pos: [-0.88, 0.38, 2.25], scale: 0.92, dir: [-0.4, 0.5, 2.8] });
  addVoluteTurbo(reg, MAT, heatMats, turboWheels, { idPrefix: 'TRB-2', label: 'Secondary sequential turbo', pos: [0.92, 0.42, 2.25], scale: 0.96, dir: [0.5, 0.5, 2.8] });

  const exhP = reg.part('ROTARY-EXH', 'Peripheral exhaust manifold & downpipe', 'exhaust', 2, [0, -0.4, 2.4], 'Cast dual-scroll manifold joining both rotor exhaust ports into the sequential Hitachi turbos.');
  const eC1 = G.curve([[-0.72, -0.1, 1.32], [-0.8, 0.12, 1.72], [-0.45, 0.38, 2.15]]);
  const eC2 = G.curve([[0.72, -0.1, 1.32], [0.85, 0.14, 1.72], [1.35, 0.42, 2.15]]);
  const dwn = G.curve([[1.42, 0.42, 2.25], [1.85, 0.05, 2.22], [2.45, -0.75, 2.12], [3.15, -0.82, 2.02]]);
  reg.add(exhP, merge([G.tube(eC1, 0.19, 20, 14), G.tube(eC2, 0.19, 20, 14), xf(G.cbox(0.6, 0.4, 0.08, 0.02), [-0.72, -0.1, 1.32]), xf(G.cbox(0.6, 0.4, 0.08, 0.02), [0.72, -0.1, 1.32])]), MAT.rust());
  reg.add(exhP, G.tube(dwn, 0.24, 28, 14), stainlessMat);
  reg.add(exhP, G.subTube(dwn, 0.35, 0.65, 0.27, 14), braidMat);

  // Cast upper intake manifold (UIM) plenum + cone filter + intercooler piping
  const intP = reg.part('ROTARY-INT', 'Cast UIM plenum & sequential piping', 'intake', 1, [0, 2.8, -0.5], 'Ribbed cast-aluminium upper intake plenum feeding the side intake ports, paired with charge pipe and cone filter.');
  const uim: THREE.BufferGeometry[] = [
    xf(G.capsuleX(0.42, -1.25, 1.25, 28), [0, 1.85, -0.12]),
    xf(G.cbox(1.9, 0.12, 0.64, 0.03), [0, 2.25, -0.12]),
  ];
  for (const x of [-0.9, -0.3, 0.3, 0.9]) uim.push(G.tube([[x, 1.72, -0.32], [x, 1.15, -0.65], [x * 0.85, 0.35, -0.95]], 0.17, 14, 12));
  reg.add(intP, merge(uim), aluMat);
  // Throttle body + linkage
  reg.add(intP, xf(G.cyl(0.24, 0.42, 22, 'x'), [-1.45, 1.85, -0.12]), aluMachMat);
  const chargeC = G.curve([[-1.35, 0.56, 2.25], [-1.9, 0.85, 2.2], [-2.25, 1.5, 1.3], [-2.05, 1.85, 0.2], [-1.62, 1.85, -0.12]]);
  reg.add(intP, G.tube(chargeC, 0.15, 28, 12), aluMachMat);
  reg.add(intP, G.subTube(chargeC, 0.45, 0.55, 0.17, 12), rubberMat);
  addConeFilter(reg, intP, MAT, [-2.15, 0.65, 2.65], 0.3, 0.88);

  // Fuel rails, injectors & dual leading/trailing spark plugs
  const ignP = reg.part('ROTARY-IGN', 'Leading / trailing plugs & fuel rails', 'ignition', 3, [0, 1.1, -2.1], 'Four ceramic spark plugs (two leading, two trailing per rotor) fired by direct ignition coils.');
  for (const x of [-0.72, 0.72]) {
    for (const y of [-0.28, 0.3]) {
      reg.add(ignP, xf(G.cyl(0.06, 0.36, 12, 'z'), [x, y, -1.48]), ceramicMat);
      reg.add(ignP, xf(G.hex(0.08, 0.12, 'z'), [x, y, -1.32]), steelMat);
    }
  }
  reg.add(ignP, xf(G.cyl(0.075, 2.2, 12, 'x'), [0, 1.38, -0.58]), aluMachMat);
  reg.add(ignP, xf(G.cbox(1.1, 0.32, 0.42, 0.04), [-0.6, 1.48, -0.82]), plasticMat);

  // Iconic 13B-REW landmarks: "rat's nest" vacuum rack, ribbed Y-pipe, FMIC + BOV, OMP, turbo heat blanket
  const ratsP = reg.part('ROTARY-RATS', 'Vacuum rack ("rat\'s nest") & OMP', 'intake', 1, [0, 3.2, -1.0], 'Mazda sequential twin-turbo vacuum solenoid rack, braided check-valve lines, and front oil metering pump.');
  const brassMat = MAT.zinc();
  for (let i = 0; i < 6; i++) {
    const sx = -0.8 + i * 0.32;
    reg.add(ratsP, xf(G.cyl(0.075, 0.22, 12), [sx, 1.56, 0.42]), plasticMat);
    reg.add(ratsP, G.tube([[sx, 1.66, 0.42], [sx, 1.92, 0.72], [sx * 0.85, 1.15, 1.52]], 0.022, 10, 6), i % 2 === 0 ? rubberMat : braidMat);
  }
  reg.add(ratsP, xf(G.cbox(1.9, 0.06, 0.18, 0.015), [0, 1.46, 0.42]), brassMat);
  // Oil metering pump (OMP) + twin oil lines feeding both rotor housings
  reg.add(ratsP, xf(G.cbox(0.32, 0.34, 0.28, 0.03), [-1.62, 0.38, 0.82]), aluMachMat);
  reg.add(ratsP, G.tube([[-1.48, 0.45, 0.82], [-1.1, 0.75, 0.96], [-0.72, 1.1, 0.78]], 0.024, 10, 6), braidMat);
  reg.add(ratsP, G.tube([[-1.48, 0.35, 0.82], [-0.4, 0.75, 1.05], [0.72, 1.1, 0.78]], 0.024, 10, 6), braidMat);

  // Ribbed Y-pipe merging sequential Hitachi turbos + compact intercooler + BOV
  const icX = -2.85;
  const yPipe = G.curve([[-1.25, 0.65, 2.25], [-0.35, 1.15, 2.15], [0.45, 0.82, 2.25]]);
  reg.add(intP, G.tube(yPipe, 0.145, 20, 12), aluMachMat);
  reg.add(intP, xf(G.cyl(0.18, 0.26, 16), [-0.35, 1.38, 2.15]), aluMachMat); // HKS-style BOV
  reg.add(intP, xf(G.box(0.26, 1.1, 2.65), [icX, 0.35, 0.4]), MAT.core());
  const icFins: InstItem[] = [];
  for (let f = 0; f < 42; f++) icFins.push({ p: [icX, 0.35, -0.88 + f * 0.062] });
  reg.inst(intP, G.box(0.3, 1.08, 0.008), aluMachMat, icFins);
  for (const s of [-1, 1]) reg.add(intP, xf(G.cbox(0.38, 1.18, 0.26, 0.06), [icX, 0.35, 0.4 + s * 1.44]), aluMat);
  reg.add(intP, G.tube([[icX + 0.15, 0.65, -1.04], [-2.5, 1.65, -0.85], [-1.62, 1.85, -0.12]], 0.14, 18, 12), aluMachMat);
  // Turbo thermal blanket shield
  reg.add(exhP, xf(G.cbox(2.5, 0.1, 0.92, 0.04), [0.05, 0.96, 2.12]), MAT.heat());

  const airflow: AirflowCurves = {
    intake: [G.curve([[-2.4, 0.65, 2.65], [-1.35, 0.56, 2.25], [-2.1, 1.2, 1.5], [-1.62, 1.85, -0.12], [-0.3, 1.85, -0.12], [-0.3, 0.4, -0.9]])],
    exhaust: [G.curve([[-0.72, -0.1, 1.32], [-0.45, 0.38, 2.15], [0.92, 0.42, 2.25], [1.85, 0.05, 2.22], [3.2, -0.82, 2.02]])],
  };

  const labels: LabelAnchor[] = [
    { id: 'ROTARY-HSG', label: 'Epitrochoid housings', sub: '654 cc × 2', assembly: 'block', object: ENG, offset: new THREE.Vector3(-0.72, 1.35, 0) },
    { id: 'ROTARY-RTR', label: 'Reuleaux rotors', sub: '1:3 e-shaft ratio', assembly: 'rotating', object: ENG, offset: new THREE.Vector3(0.72, 0.45, 0) },
    { id: 'ROTARY-INT', label: 'UIM plenum', sub: 'Twin-scroll runners', assembly: 'intake', object: ENG, offset: new THREE.Vector3(0, 2.35, -0.12) },
    { id: 'TRB-2', label: 'Sequential HT12 turbos', sub: '4,500 rpm transition', assembly: 'forced', object: ENG, offset: new THREE.Vector3(0.92, 0.95, 2.25) },
  ];

  const _m = new THREE.Matrix4();
  const _v = new THREE.Vector3();
  const _s = new THREE.Vector3(1, 1, 1);
  const _qx = new THREE.Quaternion();

  const updatePose = (
    crankDeg: number,
    cylCombustion: number[],
    turboSpool: number,
    heatGlow: number,
    _throttle: number,
    shake: number,
    paused: boolean,
    _dt: number,
    turboAng: number,
  ) => {
    const th = crankDeg * DEG;
    for (const s of spin) s.o.rotation.x = th * s.k;
    ENG.rotation.x = paused ? 0 : shake * (0.005 * Math.sin(th * 3) + 0.0015 * (Math.random() - 0.5));
    rotorMeshes.forEach((rg, idx) => {
      const eAng = th + (idx === 1 ? Math.PI : 0);
      rg.position.y = E_R * Math.cos(eAng);
      rg.position.z = E_R * Math.sin(eAng);
      rg.rotation.x = -eAng / 3;
      (glowMeshes[idx].material as THREE.MeshBasicMaterial).opacity = (cylCombustion[idx] || 0) * 0.6;
    });
    for (const w of turboWheels) w.rotation.x = turboAng;
    const s0 = -th * 0.48;
    for (let i = 0; i < nB; i++) {
      const q = bPath.at(s0 + i * (bPath.len / nB));
      _v.set(-2.12, q.y + q.tz * 0.006, q.z - q.ty * 0.006);
      _qx.setFromAxisAngle(V3X, Math.atan2(-q.ty, q.tz));
      _m.compose(_v, _qx, _s);
      bMesh.setMatrixAt(i, _m);
    }
    bMesh.instanceMatrix.needsUpdate = true;
    const glowAmt = Math.max(0, heatGlow - 0.35) * 0.5 * (0.5 + 0.5 * turboSpool);
    for (const hm of heatMats) hm.emissive.setRGB(glowAmt * 1.4, glowAmt * 0.32, glowAmt * 0.04);
  };

  updatePose(0, [0, 0], 0, 0, 0, 0, true, 0.016, 0);

  return {
    root,
    centerOffset: new THREE.Vector3(0.05, 0.52, 0),
    parts: reg.finalizeParts(),
    labels,
    airflow,
    setExplode: reg.setExplode,
    setCutaway: reg.setCutaway,
    setAssemblyVisibility: reg.setAssemblyVisibility,
    updatePose,
  };
}

/** High-fidelity CAD-grade builder for Dual-Motor PMSM EV Drive Unit + 400V Skateboard Pack */
function buildElectricDrive(car: CarSpec): EngineRig {
  const MAT = createProtoMatSet();
  const root = new THREE.Group();
  const ENG = new THREE.Group();
  const SCALE = 0.27;
  ENG.scale.setScalar(SCALE);
  ENG.position.set(0, 0.44, 0);
  ENG.rotation.y = Math.PI * 0.14;
  root.add(ENG);

  const reg = makeRegistry(ENG, car);
  const aluMat = MAT.alu();
  const aluMachMat = MAT.aluMach();
  const aluDarkMat = MAT.aluDark();
  const steelMat = MAT.steel();
  const steelDarkMat = MAT.steelDark();
  const copperMat = MAT.copper();
  const orangeHV = MAT.orangeHV();
  const carbonMat = MAT.carbon();
  const plasticMat = MAT.plastic();

  const spin: Array<{ o: THREE.Object3D; k: number }> = [];

  /* Structural Aluminum Skateboard Battery Pack (base) */
  const packP = reg.part(
    'BAT-01',
    'Structural battery pack',
    'block',
    6,
    [0, -2.5, 0],
    '400V structural NMC skateboard battery enclosure with glycol cold-plates and cell module bays.',
  );
  reg.cutawayGroups.push(packP.group);
  reg.add(packP, xf(G.cbox(6.4, 0.56, 3.85, 0.12), [0, -0.35, 0]), aluDarkMat);
  reg.add(packP, xf(G.cbox(6.6, 0.12, 4.05, 0.04), [0, -0.62, 0]), aluMat);
  // Cooling ribs along tray underside & perimeter bolts
  const ribItems: InstItem[] = [];
  for (let i = -6; i <= 6; i++) ribItems.push({ p: [i * 0.46, -0.04, 0] });
  reg.inst(packP, G.cbox(0.18, 0.08, 3.62, 0.02), aluMachMat, ribItems);
  const cellItems: InstItem[] = [];
  for (let r = -1; r <= 1; r++) {
    for (let c = -2; c <= 2; c++) {
      cellItems.push({ p: [c * 1.12, 0.04, r * 1.04] });
    }
  }
  reg.inst(packP, G.cbox(0.98, 0.18, 0.88, 0.03), plasticMat, cellItems);

  /* Dual PMSM Drive Units (Front + Rear) */
  const makeMotorUnit = (
    prefix: string,
    label: string,
    xPos: number,
    radius: number,
    width: number,
    explodeDir: [number, number, number],
  ) => {
    const housingP = reg.part(
      prefix,
      label,
      'rotating',
      3,
      explodeDir,
      'Liquid-cooled cast-aluminum PMSM traction motor with exposed copper hairpin stator windings and helical reduction gearset.',
    );
    reg.cutawayGroups.push(housingP.group);

    // Finned outer stator housing
    const body = new THREE.Group();
    body.position.set(xPos, 1.05, 0);
    housingP.group.add(body);
    reg.add(housingP, G.cyl(radius, width, 32, 'z'), aluMat, body);
    // Cooling fins
    const finItems: InstItem[] = [];
    for (let f = -4; f <= 4; f++) {
      finItems.push({ p: [0, 0, f * (width * 0.095)] });
    }
    reg.inst(housingP, G.torus(radius + 0.04, 0.025, 'z', 32, 6), aluMachMat, finItems, body);

    // Exposed copper hairpin stator end-turns
    reg.add(housingP, xf(G.torus(radius * 0.84, 0.13, 'z', 36, 12), [0, 0, width * 0.48]), copperMat, body);
    reg.add(housingP, xf(G.torus(radius * 0.84, 0.13, 'z', 36, 12), [0, 0, -width * 0.48]), copperMat, body);

    // Spinning laminated steel rotor + shaft + half-shaft output flanges
    const rotorGrp = new THREE.Group();
    body.add(rotorGrp);
    spin.push({ o: rotorGrp, k: 1 });
    reg.add(housingP, G.cyl(radius * 0.66, width * 1.12, 24, 'z'), steelDarkMat, rotorGrp);
    reg.add(housingP, G.cyl(0.14, 3.6, 18, 'z'), steelMat, rotorGrp);
    // Rotor indicator bars so rotation reads crisply at any RPM
    const barItems: InstItem[] = [];
    for (let b = 0; b < 8; b++) {
      const a = (b / 8) * TAU;
      barItems.push({ p: [Math.cos(a) * radius * 0.56, Math.sin(a) * radius * 0.56, 0] });
    }
    reg.inst(housingP, G.box(0.08, 0.08, width * 1.18), aluMachMat, barItems, rotorGrp);
    [-1.78, 1.78].forEach((z) => {
      reg.add(housingP, xf(G.cyl(0.32, 0.16, 18, 'z'), [0, 0, z]), aluDarkMat, rotorGrp);
    });

    // Side single-speed helical reduction gearbox
    reg.add(housingP, xf(G.cbox(0.86, 1.12, 0.52, 0.08), [xPos < 0 ? 0.62 : -0.62, -0.05, 0.72]), aluDarkMat, body);

    // SiC Inverter on top of motor housing
    const invP = reg.part(
      `${prefix}-INV`,
      `${prefix === 'EV-R' ? 'Rear' : 'Front'} SiC inverter`,
      'ignition',
      2,
      [explodeDir[0] * 0.5, 2.2, 0],
      'Silicon-carbide 3-phase power inverter converting pack DC to variable-frequency AC.',
    );
    reg.add(invP, xf(G.cbox(1.18, 0.34, 1.32, 0.06), [xPos, 1.05 + radius + 0.24, 0]), aluDarkMat);
    reg.add(invP, xf(G.cbox(1.06, 0.08, 1.18, 0.02), [xPos, 1.05 + radius + 0.44, 0]), carbonMat);
  };

  makeMotorUnit('EV-F', 'Front induction motor', -2.05, 0.72, 1.24, [-1.8, 0.8, 0]);
  makeMotorUnit('EV-R', 'Rear PMSM drive unit', 2.05, 0.88, 1.48, [1.8, 0.8, 0]);

  /* Orange High-Voltage 400V Busbars & Glycol Cooling Lines */
  const hvP = reg.part(
    'HV-01',
    '400V HV busbars & coolant loop',
    'hybrid',
    1,
    [0, 1.4, 0],
    'Shielded high-voltage orange 3-phase DC/AC busbars and glycol thermal management manifold.',
  );
  [-0.55, 0.55].forEach((z) => {
    reg.add(
      hvP,
      G.tube(
        [
          [-2.05, 2.05, z * 0.6],
          [-1.35, 1.35, z * 1.45],
          [0, 0.45, z * 1.6],
          [1.35, 1.35, z * 1.45],
          [2.05, 2.2, z * 0.6],
        ],
        0.055,
        28,
        10,
      ),
      orangeHV,
    );
  });
  // Blue coolant distribution manifold
  const coolMat = mk({ color: new THREE.Color('#2563eb'), metalness: 0.25, roughness: 0.42 }, [80, 0.06, 0.05, 0.04]);
  reg.add(hvP, G.tube([[-2.35, 0.55, -1.35], [0, 0.35, -1.55], [2.35, 0.55, -1.35]], 0.06, 22, 10), coolMat);

  const airflow: AirflowCurves = {
    intake: [
      G.curve([[-2.4, 0.55, -1.35], [-1.0, 0.4, -1.55], [1.0, 0.4, -1.55], [2.4, 0.55, -1.35]]),
      G.curve([[-2.05, 1.05, 0], [0, 0.2, -0.8], [2.05, 1.05, 0]]),
    ],
    exhaust: [
      G.curve([[-2.05, 2.05, 0.35], [-1.2, 1.35, 0.85], [0, 0.45, 0.9], [1.2, 1.35, 0.85], [2.05, 2.2, 0.35]]),
      G.curve([[-2.05, 2.05, -0.35], [-1.2, 1.35, -0.85], [0, 0.45, -0.9], [1.2, 1.35, -0.85], [2.05, 2.2, -0.35]]),
    ],
  };

  const labels: LabelAnchor[] = [
    { id: 'EV-R', label: 'Rear PMSM motor', sub: `${car.powerSystemPs} PS dual-motor`, assembly: 'rotating', object: ENG, offset: new THREE.Vector3(2.05, 2.35, 0) },
    { id: 'EV-F', label: 'Front drive unit', sub: 'Copper hairpin stator', assembly: 'rotating', object: ENG, offset: new THREE.Vector3(-2.05, 2.15, 0) },
    { id: 'HV-01', label: '400V HV busbars', sub: 'SiC inverter link', assembly: 'hybrid', object: ENG, offset: new THREE.Vector3(0, 0.95, 1.05) },
    { id: 'BAT-01', label: 'Structural pack', sub: 'Liquid-cooled floor', assembly: 'block', object: ENG, offset: new THREE.Vector3(0, -0.75, 0) },
  ];

  const updatePose = (
    crankDeg: number,
    _cylCombustion: number[],
    _turboSpool: number,
    _heatGlow: number,
    _throttle: number,
    _shake: number,
    paused: boolean,
  ) => {
    const th = crankDeg * DEG * 0.4;
    if (!paused) {
      for (const s of spin) s.o.rotation.z = th * s.k;
    }
  };

  updatePose(0, [], 0, 0, 0, 0, true);

  return {
    root,
    centerOffset: new THREE.Vector3(0, 0.44, 0),
    parts: reg.finalizeParts(),
    labels,
    airflow,
    setExplode: reg.setExplode,
    setCutaway: reg.setCutaway,
    setAssemblyVisibility: reg.setAssemblyVisibility,
    updatePose,
  };
}

/** High-fidelity CAD-grade builder for I4, I6, V4, V6 (60° & 120° Hot-V), Flat-6 Boxer, V8, and V12 */
function buildPistonEngine(car: CarSpec): EngineRig {
  const MAT = createProtoMatSet();
  const root = new THREE.Group();
  const ENG = new THREE.Group();
  const isV =
    car.layout === 'v4' ||
    car.layout === 'v6' ||
    car.layout === 'v8' ||
    car.layout === 'v12' ||
    car.layout === 'flat6';
  const isFlat = car.layout === 'flat6';
  const isI6 = car.layout === 'i6';
  const isV12 = car.layout === 'v12';
  const SCALE = isV12 ? 0.215 : isFlat ? 0.255 : isI6 ? 0.25 : car.cylinders === 8 ? 0.265 : 0.285;
  ENG.scale.setScalar(SCALE);
  ENG.position.set(0.05, isFlat ? 0.52 : 0.48, 0);
  ENG.rotation.y = Math.PI * (isV ? 0.16 : 0.12);
  root.add(ENG);

  const reg = makeRegistry(ENG, car);
  const spin: Array<{ o: THREE.Object3D; k: number }> = [];
  const turboWheels: THREE.Group[] = [];
  const heatMats: THREE.MeshPhysicalMaterial[] = [];

  const aluMat = MAT.alu();
  const aluMachMat = MAT.aluMach();
  const aluDarkMat = MAT.aluDark();
  const ironMat = mk({ color: new THREE.Color(car.blockColor), metalness: 0.72, roughness: 0.62, envMapIntensity: 0.95 }, [65, 0.16, 0.18, 0.14]);
  const steelMat = MAT.steel();
  const steelDarkMat = MAT.steelDark();
  const forgedMat = MAT.forged();
  const zincMat = MAT.zinc();
  const beltMat = MAT.belt();
  const rubberMat = MAT.rubber();
  const plasticMat = MAT.plastic();
  const ceramicMat = MAT.ceramic();
  const stainlessMat = MAT.stainless();
  const rustMat = MAT.rust();
  const braidMat = MAT.braid();
  const coverMat = mk(
    {
      color: new THREE.Color(car.camCoverColor),
      metalness: car.camCoverMetalness,
      roughness: car.camCoverRoughness,
      envMapIntensity: 0.78,
    },
    [180, 0.22, 0.12, 0.08],
  );
  const carbonMat = MAT.carbon();
  const orangeHV = MAT.orangeHV();

  const perBank = isV ? car.cylinders / 2 : car.cylinders;
  const PITCH = 0.96;
  const BORE = 0.42;
  const R = 0.36;
  const L = 1.22;
  const DECK = 1.88;
  const bankAng = isV ? (car.bankAngleDeg * DEG) / 2 : 0;
  const bankZOffset = isV ? 0.24 : 0; // slight stagger per connecting rod pair
  const blockLen = perBank * PITCH + 0.55;
  const cylX = (bIdx: number) => (bIdx - (perBank - 1) / 2) * PITCH;

  // Bank descriptors
  const banks = isV
    ? [
        { side: -1, ang: -bankAng, xShift: -bankZOffset / 2 },
        { side: 1, ang: bankAng, xShift: bankZOffset / 2 },
      ]
    : [{ side: 0, ang: 0, xShift: 0 }];

  /* ---------------- BLOCK + SUMP + REAR PLATE ---------------- */
  const blockP = reg.part('BLK-01', 'Cylinder block', 'block', 6, [0, -2.5, 0], `${car.layoutLabel} cast block with machined cylinder bores, webbing ribs, core plugs, and deep main-bearing skirts.`);
  reg.cutawayGroups.push(blockP.group);

  // Lower crankcase skirt
  reg.add(blockP, xf(G.cbox(blockLen + 0.1, 1.05, isFlat ? 1.55 : isV ? 1.72 : 1.52, 0.06), [0, 0.02, 0]), ironMat);
  // Per-bank upper cylinder deck extrusions with REAL bore holes
  for (const b of banks) {
    const sh = G.rrect(blockLen, 1.32, 0.1);
    for (let j = 0; j < perBank; j++) G.hole(sh, cylX(j) + b.xShift, 0, BORE);
    const bg = new THREE.Group();
    bg.rotation.x = b.ang;
    reg.add(blockP, G.extrudeY(sh, 0.42, DECK, 0, 20), ironMat, bg);
    // Exterior vertical webbing & gallery ribs
    for (let j = 0; j <= perBank; j++) {
      const rx = -((perBank * PITCH) / 2) + j * PITCH + b.xShift;
      for (const s of [-1, 1]) {
        reg.add(blockP, xf(G.cbox(0.08, 1.15, 0.08, 0.02), [rx, 1.15, s * 0.69]), ironMat, bg);
      }
    }
    blockP.group.add(bg);
  }
  // Core plugs + oil filter + starter motor
  const cpItems: InstItem[] = [];
  for (let j = 0; j < perBank; j++) {
    cpItems.push({ p: [cylX(j), 0.15, isV ? 0.88 : 0.78] });
    cpItems.push({ p: [cylX(j), 0.15, isV ? -0.88 : -0.78] });
  }
  reg.inst(blockP, xf(G.cyl(0.11, 0.04, 16, 'z'), [0, 0, 0]), steelMat, cpItems);
  reg.add(blockP, xf(G.lathe([[0.001, 0], [0.23, 0], [0.25, 0.45], [0.16, 0.5], [0.001, 0.5]], 22, 'z'), [-blockLen * 0.18, 0.1, isFlat ? 1.1 : -1.15]), plasticMat);
  reg.add(blockP, xf(G.cyl(0.24, 0.76, 20, 'x'), [blockLen * 0.38, -0.05, -1.08]), aluDarkMat);

  // Rear bellhousing plate
  const rp = G.rrect(2.7, 2.35, 0.28);
  G.hole(rp, 0, -0.35, 0.48);
  const rpg = G.slabX(rp, blockLen / 2 + 0.08, 0.05, 0, 18);
  rpg.translate(0, 0.38, 0);
  reg.add(blockP, rpg, steelDarkMat);

  // Finned oil pan (dry-sump shallow pan on race/exotic supercars)
  const isDrySump =
    car.id === 'grgt' ||
    car.id === 'temerario' ||
    car.id === '296' ||
    car.id === '992' ||
    car.id === 'v4' ||
    car.id === 'v6' ||
    car.id === 'v12' ||
    car.id === 'na458' ||
    car.id === 'f1_2026';
  const panP = reg.part('BLK-02', isDrySump ? 'Dry-sump pan' : 'Finned oil pan', 'block', 6, [0, -4.1, 0], isDrySump ? 'Shallow finned dry-sump scavenge pan lowering the engine center of gravity.' : 'Finned cast-aluminium wet sump storing engine oil and dissipating heat.');
  const panH = isDrySump ? 0.36 : 0.78;
  reg.add(panP, merge([xf(G.cbox(blockLen + 0.08, panH, isV ? 1.78 : 1.62, 0.05), [0, -0.52 - panH / 2, 0]), xf(G.cbox(blockLen + 0.22, 0.08, isV ? 1.92 : 1.76, 0.02), [0, -0.52, 0])]), aluMat);
  const panFins: InstItem[] = [];
  for (let i = 0; i < Math.floor(blockLen * 4); i++) {
    panFins.push({ p: [-blockLen * 0.44 + i * 0.24, -0.52 - panH - 0.03, 0] });
  }
  reg.inst(panP, G.cbox(0.045, 0.07, isV ? 1.62 : 1.48, 0.012), aluMat, panFins);
  if (isDrySump) {
    reg.add(panP, G.tube([[-blockLen * 0.3, -0.68, 0.9], [0, -0.68, 1.05], [blockLen * 0.3, -0.68, 0.9]], 0.045, 16, 8), braidMat);
  }

  /* ---------------- ROTATING ASSEMBLY ---------------- */
  const crankP = reg.part('ROT-01', 'Forged crankshaft', 'rotating', 0, [0, 0, 0], `Forged ${car.crankPlane} crankshaft with sculpted counterweights, journals, 118-tooth flywheel, and harmonic damper.`);
  const crankGrp = new THREE.Group();
  crankP.group.add(crankGrp);
  spin.push({ o: crankGrp, k: 1 });

  reg.add(crankP, G.cyl(0.24, blockLen + 0.95, 24, 'x'), forgedMat, crankGrp);
  const webPts: Array<[number, number]> = [];
  for (let a = 158; a >= 22; a -= 12) webPts.push([0.29 * Math.cos(a * DEG), R + 0.29 * Math.sin(a * DEG)]);
  for (let a = -24; a >= -156; a -= 10) webPts.push([0.56 * Math.cos(a * DEG), 0.56 * Math.sin(a * DEG)]);
  const webShape = G.poly(webPts);

  const rods: Array<{ mesh: THREE.Mesh; x: number; pinRad: number; bankAng: number }> = [];
  const pistons: Array<{ grp: THREE.Group; x: number; pinRad: number; bankAng: number; cylIdx: number }> = [];
  const glowMeshes: THREE.Mesh[] = [];

  const rs: Array<[number, number]> = [];
  for (let a = 60; a >= -240; a -= 12) rs.push([0.31 * Math.cos(a * DEG), 0.31 * Math.sin(a * DEG)]);
  rs.push([-0.08, 0.4], [-0.065, L - 0.16]);
  for (let a = 200; a >= -20; a -= 12) rs.push([0.14 * Math.cos(a * DEG), L + 0.14 * Math.sin(a * DEG)]);
  rs.push([0.065, L - 0.16], [0.08, 0.4]);
  const rsh = G.poly(rs);
  G.hole(rsh, 0, 0, 0.22);
  G.hole(rsh, 0, L, 0.095);
  const rodGeo = merge([
    G.slabX(rsh, 0, 0.18, 0.012, 16),
    xf(G.cbox(0.185, 0.48, 0.045, 0.01), [0, 0.72, 0.055]),
    xf(G.cbox(0.185, 0.48, 0.045, 0.01), [0, 0.72, -0.055]),
  ]);

  const pistGeo = G.lathe(
    [[0.001, -0.32], [0.35, -0.32], [0.415, -0.28], [0.415, 0.08], [0.392, 0.08], [0.392, 0.1], [0.415, 0.1], [0.415, 0.15], [0.392, 0.15], [0.392, 0.17], [0.415, 0.17], [0.415, 0.27], [0.38, 0.29], [0.001, 0.29]],
    30,
  );
  const ringGeo = merge([0.09, 0.16, 0.22].map((y) => xf(G.torus(0.41, 0.011, 'y', 28, 6), [0, y, 0])));
  const pinGeo = G.cyl(0.095, 0.76, 14, 'x');

  const rotP = reg.part('ROT-02', 'Pistons & I-beam rods', 'rotating', 0, [0, 0, 0], 'Forged aluminium 3-ring pistons connected via I-beam rods to their respective crankpins.');
  let cIdx = 0;
  for (let j = 0; j < perBank; j++) {
    for (let bi = 0; bi < banks.length; bi++) {
      const b = banks[bi];
      const cx = cylX(j) + b.xShift;
      const pinDeg = car.crankPinsDeg[cIdx] ?? (j * 120);
      const pinRad = -pinDeg * DEG;

      // Crank throw & counterweight webs
      const wgL = G.slabX(webShape, cx - 0.16, 0.11, 0.018);
      const wgR = G.slabX(webShape, cx + 0.16, 0.11, 0.018);
      wgL.rotateX(pinRad);
      wgR.rotateX(pinRad);
      reg.add(crankP, xf(G.cyl(0.21, 0.24, 18, 'x'), [cx, R * Math.cos(pinRad), R * Math.sin(pinRad)]), forgedMat, crankGrp);
      reg.add(crankP, wgL, forgedMat, crankGrp);
      reg.add(crankP, wgR, forgedMat, crankGrp);

      // Bank container rotated by b.ang
      const bGrp = new THREE.Group();
      bGrp.rotation.x = b.ang;
      rotP.group.add(bGrp);
      const rodMesh = reg.add(rotP, rodGeo, forgedMat, bGrp);
      const pGrp = new THREE.Group();
      pGrp.position.x = cx;
      bGrp.add(pGrp);
      reg.add(rotP, pistGeo, aluMachMat, pGrp);
      reg.add(rotP, ringGeo, steelDarkMat, pGrp);
      reg.add(rotP, pinGeo, steelMat, pGrp);
      rods.push({ mesh: rodMesh, x: cx, pinRad, bankAng: b.ang });
      pistons.push({ grp: pGrp, x: cx, pinRad, bankAng: b.ang, cylIdx: cIdx });

      // Combustion glow
      const gGrp = new THREE.Group();
      gGrp.rotation.x = b.ang;
      const gm = new THREE.Mesh(
        G.cyl(0.35, 0.22, 14),
        new THREE.MeshBasicMaterial({ color: 0xff7b1f, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      gm.position.set(cx, 1.78, 0);
      gGrp.add(gm);
      ENG.add(gGrp);
      glowMeshes.push(gm);
      cIdx++;
    }
  }

  // Flywheel + 118 teeth + harmonic crank pulley
  const fwX = blockLen / 2 + 0.36;
  reg.add(crankP, G.lathe([[0.001, fwX - 0.08], [1.34, fwX - 0.08], [1.34, fwX + 0.08], [0.55, fwX + 0.12], [0.001, fwX + 0.12]], 48, 'x'), steelDarkMat, crankGrp);
  reg.inst(crankP, G.cbox(0.12, 0.08, 0.04, 0.01), steelMat, ringItems(118, 1.37, fwX), crankGrp);
  const plX = -blockLen / 2 - 0.42;
  reg.add(crankP, G.lathe([[0.001, plX - 0.18], [0.46, plX - 0.18], [0.52, plX - 0.12], [0.52, plX + 0.08], [0.001, plX + 0.08]], 32, 'x'), steelDarkMat, crankGrp);
  reg.add(crankP, xf(G.box(0.02, 0.12, 0.03), [plX - 0.19, 0.34, 0]), ceramicMat, crankGrp);

  /* ---------------- CYLINDER HEADS, ANIMATED VALVES, CAMS & COVERS ---------------- */
  const headP = reg.part('HED-01', 'Cylinder heads & cam covers', 'head', 5, [0, 1.35, 0], `${car.valvetrain} aluminium heads with twin overhead camshafts, animated valves, helical springs, and signature ribbed covers.`);
  reg.cutawayGroups.push(headP.group);
  const camP = reg.part('HED-02', 'DOHC camshafts & valves', 'head', 4, [0, 2.3, 0], 'Egg-lobed camshafts driven at half crank speed actuating all intake and exhaust valves in firing order.');
  const coverP = reg.part('HED-03', 'Valve covers & coils', 'head', 3, [0, 3.8, 0], `Sculpted ${car.engineCode} valve covers housing coil-on-plug ignition packs and breather fittings.`);
  const ignP = reg.part('IGN-01', 'Coil packs & spark plugs', 'ignition', 3, [0, 4.4, 0], 'Individual coil-on-plug transformers and ceramic spark plugs.');

  const lobePts: Array<[number, number]> = [];
  for (let a = 0; a < 360; a += 12) {
    const c = Math.cos((a - 90) * DEG);
    const r = 0.14 + 0.08 * Math.pow(Math.max(0, c), 2.2);
    lobePts.push([r * Math.cos(a * DEG), r * Math.sin(a * DEG)]);
  }
  const lobeGeo = G.slabX(G.poly(lobePts), 0, 0.12, 0.01);
  const valveGeo = G.lathe([[0.001, 0], [0.15, 0], [0.15, 0.02], [0.05, 0.09], [0.03, 0.92], [0.001, 0.92]], 14);
  const springGeo = G.helix(0.09, 0.015, 0.34, 4);

  const valveRefs: Array<{ cylIdx: number; ex: boolean; basePos: THREE.Vector3; parent: THREE.Object3D; vMesh: THREE.Mesh; sMesh: THREE.Mesh; dir: THREE.Vector3 }> = [];
  const beltPulleys: Array<{ z: number; y: number; R: number }> = [{ z: 0, y: 0, R: 0.28 }];

  const isHotV = car.turboStyle === 'hotv';
  banks.forEach((b, bi) => {
    const hGrp = new THREE.Group();
    hGrp.rotation.x = b.ang;
    headP.group.add(hGrp);
    const cGrp = new THREE.Group();
    cGrp.rotation.x = b.ang;
    camP.group.add(cGrp);
    const covGrp = new THREE.Group();
    covGrp.rotation.x = b.ang;
    coverP.group.add(covGrp);
    const iGrp = new THREE.Group();
    iGrp.rotation.x = b.ang;
    ignP.group.add(iGrp);

    // Cross-flow aluminium head casting
    reg.add(headP, xf(G.cbox(blockLen + 0.04, 0.72, 1.98, 0.05), [b.xShift, 2.24, 0]), aluMat, hGrp);
    for (let j = 0; j < perBank; j++) {
      const cx = cylX(j) + b.xShift;
      reg.add(headP, xf(G.cbox(0.58, 0.44, 0.08, 0.02), [cx, 2.22, 1.0]), aluMat, hGrp);
      reg.add(headP, xf(G.cbox(0.58, 0.44, 0.08, 0.02), [cx, 2.22, -1.0]), aluMat, hGrp);
    }

    // Twin overhead camshafts with egg lobes
    for (const side of [-1, 1]) {
      const camObj = new THREE.Group();
      camObj.position.set(b.xShift, 3.04, side * 0.65);
      cGrp.add(camObj);
      spin.push({ o: camObj, k: 0.5 });
      reg.add(camP, G.cyl(0.095, blockLen + 0.45, 16, 'x'), forgedMat, camObj);
      const lobes: InstItem[] = [];
      for (let j = 0; j < perBank; j++) {
        lobes.push({ p: [cylX(j) - 0.19, 0, 0], r: [(j * 60 + side * 40) * DEG, 0, 0] });
        lobes.push({ p: [cylX(j) + 0.19, 0, 0], r: [(j * 60 + side * 40) * DEG, 0, 0] });
      }
      reg.inst(camP, lobeGeo, steelMat, lobes, camObj);
      // Lightened cam sprocket on front
      const spR = 0.46;
      reg.add(camP, xf(G.cyl(spR, 0.18, 28, 'x'), [-blockLen / 2 - 0.24, 0, 0]), aluDarkMat, camObj);
      reg.inst(camP, G.box(0.18, 0.032, 0.032), steelDarkMat, ringItems(36, spR + 0.01, -blockLen / 2 - 0.24), camObj);

      // Register world-space pulley position for wrapped timing belt/chain
      const pz = 3.04 * Math.sin(b.ang) + side * 0.65 * Math.cos(b.ang);
      const py = 3.04 * Math.cos(b.ang) - side * 0.65 * Math.sin(b.ang);
      beltPulleys.push({ z: pz, y: py, R: spR });

      // Animated valves + helical springs
      for (let j = 0; j < perBank; j++) {
        const cylIdx = j * banks.length + bi;
        for (const vx of [-0.18, 0.18]) {
          const vMesh = reg.add(camP, valveGeo, side > 0 ? stainlessMat : steelMat, cGrp);
          const sMesh = reg.add(camP, springGeo, steelMat, cGrp);
          const vPos = new THREE.Vector3(cylX(j) + b.xShift + vx, 1.98, side * 0.45);
          const vDir = new THREE.Vector3(0, 1, side * 0.3).normalize();
          valveRefs.push({ cylIdx, ex: isHotV ? side === -b.side : side > 0, basePos: vPos, parent: cGrp, vMesh, sMesh, dir: vDir });
        }
      }
    }

    // Sculpted valve cover with ribs, bolts & oil cap
    reg.add(coverP, merge([xf(G.cbox(blockLen + 0.06, 0.48, 1.88, 0.08), [b.xShift, 3.16, 0]), xf(G.cbox(blockLen - 0.25, 0.08, 0.48, 0.02), [b.xShift, 3.41, 0])]), coverMat, covGrp);
    for (let r = -2; r <= 2; r++) {
      if (r === 0) continue;
      reg.add(coverP, xf(G.cbox(blockLen - 0.3, 0.035, 0.045, 0.01), [b.xShift, 3.415, r * 0.32]), aluMachMat, covGrp);
    }
    const covBolts: InstItem[] = [];
    for (let j = 0; j <= perBank; j++) {
      for (const s of [-1, 1]) covBolts.push({ p: [-((perBank * PITCH) / 2) + j * PITCH + b.xShift, 3.38, s * 0.82] });
    }
    reg.inst(coverP, G.bolt(0.04, 0.05), zincMat, covBolts, covGrp);
    if (bi === 0) reg.add(coverP, xf(G.cyl(0.18, 0.09, 14), [-blockLen * 0.32, 3.45, 0.4]), plasticMat, covGrp);

    // Coils & ceramic spark plugs
    const coils: InstItem[] = [];
    for (let j = 0; j < perBank; j++) {
      coils.push({ p: [cylX(j) + b.xShift, 3.46, 0] });
    }
    reg.inst(ignP, merge([xf(G.cbox(0.32, 0.22, 0.28, 0.03), [0, 0.1, 0]), xf(G.cyl(0.07, 0.4, 12), [0, -0.22, 0])]), plasticMat, coils, iGrp);
    reg.inst(ignP, G.cyl(0.045, 0.38, 12), ceramicMat, coils, iGrp);
  });

  /* ---------------- TIMING BELT / CHAIN & ACCESSORIES ---------------- */
  const timP = reg.part('HED-15', car.id === 'jza80' ? 'Toothed timing belt' : 'Timing chain & drive', 'timing', 4, [-1.5, 0, 0], 'Precision 2:1 front timing drive wrapped around the crank and overhead cam sprockets.');
  // Sort pulleys CCW around origin in (z,y) plane for clean wrapPath
  beltPulleys.sort((a, b) => Math.atan2(a.y, a.z) - Math.atan2(b.y, b.z));
  const bX = -blockLen / 2 - 0.24;
  const bPath: BeltPath = wrapPath(beltPulleys);
  reg.add(timP, beltRibbon(bPath, bX - 0.09, bX + 0.09, 0.03), car.id === 'jza80' ? beltMat : steelDarkMat);
  const nBt = Math.round(bPath.len / 0.095);
  const bMesh = new THREE.InstancedMesh(G.box(0.18, 0.024, 0.034), car.id === 'jza80' ? rubberMat : steelMat, nBt);
  bMesh.frustumCulled = false;
  timP.group.add(bMesh);
  reg.reg(timP, bMesh);

  // Alternator & water pump
  reg.add(timP, xf(G.lathe([[0.001, -blockLen / 2 - 0.46], [0.28, -blockLen / 2 - 0.46], [0.34, -blockLen / 2 - 0.36], [0.34, -blockLen / 2 - 0.08], [0.001, -blockLen / 2 - 0.08]], 22, 'x'), [0, 0.55, 1.38]), aluMat);
  reg.add(timP, xf(G.cyl(0.28, 0.3, 20, 'x'), [-blockLen / 2 - 0.3, 1.15, -0.35]), aluDarkMat);

  /* ---------------- TURBOS / HEADERS / EXHAUST ---------------- */
  const exhP = reg.part('EXH-01', car.turboStyle === 'none' ? '4-2-1 Equal-length header' : 'Tubular exhaust manifolds', 'exhaust', 2, [0, 0.8, isHotV ? 0.2 : 1.9], 'Swept tubular stainless/Inconel exhaust runners tuned to equalize firing pulses.');
  const airflow: AirflowCurves = { intake: [], exhaust: [] };

  if (car.turboStyle === 'hotv') {
    // Twin turbos nestled INSIDE the V valley (296 F163, Temerario L411, GR GT G40E)
    addVoluteTurbo(reg, MAT, heatMats, turboWheels, { idPrefix: 'TRB-1', label: 'Left hot-V turbo', pos: [-0.62, 3.05, 0], scale: 0.9, dir: [-0.6, 2.2, -0.5] });
    addVoluteTurbo(reg, MAT, heatMats, turboWheels, { idPrefix: 'TRB-2', label: 'Right hot-V turbo', pos: [0.68, 3.05, 0], scale: 0.9, dir: [0.6, 2.2, 0.5] });
    banks.forEach((b, bi) => {
      for (let j = 0; j < perBank; j++) {
        const cx = cylX(j) + b.xShift;
        const p0: [number, number, number] = [cx, 2.22 * Math.cos(b.ang) + b.side * 0.85 * Math.sin(b.ang), 2.22 * Math.sin(b.ang) - b.side * 0.85 * Math.cos(b.ang)];
        const pts: Array<[number, number, number]> = [p0, [cx * 0.8, 2.85, b.side * 0.48], [bi === 0 ? -0.4 : 0.9, 3.05, 0]];
        reg.add(exhP, G.tube(pts, 0.125, 18, 12), stainlessMat);
        if (j === 1) airflow.exhaust.push(G.curve([...pts, [blockLen / 2 + 1.2, 2.45, b.side * 0.35]]));
      }
      const dwn = G.curve([[bi === 0 ? -0.1 : 1.15, 3.05, 0], [blockLen / 2 + 0.5, 2.65, b.side * 0.4], [blockLen / 2 + 1.35, 1.55, b.side * 0.55]]);
      reg.add(exhP, G.tube(dwn, 0.2, 22, 12), stainlessMat);
    });
  } else if (car.turboStyle === 'parallel' || car.turboStyle === 'sequential' || car.turboStyle === 'eturbo') {
    const isET = car.turboStyle === 'eturbo';
    if (isV) {
      banks.forEach((b, bi) => {
        const tZ = b.side * (isFlat ? 2.6 : 2.15);
        const tY = isFlat ? -0.3 : 1.2;
        addVoluteTurbo(reg, MAT, heatMats, turboWheels, {
          idPrefix: `TRB-${bi + 1}`,
          label: isET ? `${bi ? 'Right' : 'Left'} eTurbo` : `${bi ? 'Right' : 'Left'} turbocharger`,
          pos: [0.1, tY, tZ],
          scale: isET ? 0.92 : 0.98,
          dir: [0, 0.4, b.side * 2.5],
          isETurbo: isET,
        });
        for (let j = 0; j < perBank; j++) {
          const cx = cylX(j) + b.xShift;
          const p0: [number, number, number] = [cx, 2.15 * Math.cos(b.ang) - b.side * 0.95 * Math.sin(b.ang), 2.15 * Math.sin(b.ang) + b.side * 0.95 * Math.cos(b.ang)];
          const pts: Array<[number, number, number]> = [p0, [cx * 0.72, isFlat ? -0.25 : 1.55, b.side * 1.75], [0.52, tY, tZ]];
          reg.add(exhP, G.tube(pts, 0.135, 20, 12), isFlat ? stainlessMat : rustMat);
          if (j === 1) airflow.exhaust.push(G.curve([...pts, [blockLen / 2 + 1.2, tY - 0.5, tZ]]));
        }
        reg.add(exhP, G.tube([[0.72, tY, tZ], [blockLen / 2 + 0.65, tY - 0.4, tZ * 0.92], [blockLen / 2 + 1.45, tY - 0.5, tZ * 0.85]], 0.21, 22, 12), stainlessMat);
      });
    } else {
      // Inline-6 (2JZ-GTE) sequential twin turbos on +Z side
      addVoluteTurbo(reg, MAT, heatMats, turboWheels, { idPrefix: 'TRB-1', label: 'Primary CT12B turbo', pos: [-1.15, 1.98, 2.02], scale: 0.96, dir: [-0.6, 0.4, 3.0] });
      addVoluteTurbo(reg, MAT, heatMats, turboWheels, { idPrefix: 'TRB-2', label: 'Secondary CT12B turbo', pos: [1.15, 1.98, 2.02], scale: 0.98, dir: [0.6, 0.4, 3.0] });
      for (let j = 0; j < perBank; j++) {
        const cx = cylX(j);
        const tx = j < 3 ? -0.68 : 1.62;
        const pts: Array<[number, number, number]> = [[cx, 2.28, 1.0], [lerp(cx, tx, 0.6), 2.32, 1.48], [tx, 1.98, 2.0]];
        reg.add(exhP, G.tube(pts, 0.14, 20, 12), rustMat);
        reg.add(exhP, xf(G.cbox(0.54, 0.4, 0.08, 0.02), [cx, 2.28, 1.04]), rustMat);
        if (j === 1 || j === 4) airflow.exhaust.push(G.curve([...pts, [blockLen / 2 + 1.35, 0.35, 1.9]]));
      }
      reg.add(exhP, G.tube([[-0.6, 1.98, 2.05], [0.25, 1.25, 2.1], [2.4, 0.38, 1.96], [3.6, 0.34, 1.9]], 0.21, 32, 12), stainlessMat);
      reg.add(exhP, G.tube([[1.68, 1.98, 2.05], [2.2, 1.3, 2.04], [2.8, 0.42, 1.95]], 0.21, 20, 12), stainlessMat);
    }
  } else {
    // Naturally aspirated header (4-2-1 for I4, swept dual headers for NA V8 / V12!)
    if (isV) {
      banks.forEach((b, bi) => {
        const collectX = blockLen / 2 + 0.9;
        const collectZ = b.side * (isV12 ? 2.15 : 2.05);
        for (let j = 0; j < perBank; j++) {
          const cx = cylX(j) + b.xShift;
          const p0: [number, number, number] = [cx, 2.2 * Math.cos(b.ang) - b.side * 0.95 * Math.sin(b.ang), 2.2 * Math.sin(b.ang) + b.side * 0.95 * Math.cos(b.ang)];
          const pts: Array<[number, number, number]> = [p0, [cx + 0.18, 1.55, b.side * 1.9], [collectX, 0.72, collectZ]];
          reg.add(exhP, G.tube(pts, isV12 ? 0.115 : 0.135, 20, 10), bi === 0 ? stainlessMat : MAT.heat());
          if (j === Math.min(1, perBank - 1)) airflow.exhaust.push(G.curve([...pts, [collectX + 1.0, 0.52, collectZ * 0.85]]));
        }
        reg.add(exhP, G.tube([[collectX, 0.72, collectZ], [collectX + 1.15, 0.52, collectZ * 0.78]], 0.22, 18, 12), stainlessMat);
      });
    } else {
      for (let j = 0; j < perBank; j++) {
        const cx = cylX(j);
        const pts: Array<[number, number, number]> = [[cx, 2.24, 1.0], [cx, 2.22, 1.42], [cx * 0.48, 1.42, 1.62], [j === 0 || j === 3 ? -0.18 : 0.18, 0.35, 1.56]];
        reg.add(exhP, G.tube(pts, 0.13, 22, 12), car.id === 'corolla' ? rustMat : stainlessMat);
        reg.add(exhP, xf(G.cbox(0.52, 0.38, 0.08, 0.02), [cx, 2.24, 1.04]), car.id === 'corolla' ? rustMat : stainlessMat);
        if (j === 1) airflow.exhaust.push(G.curve([...pts, [0, -0.45, 1.52], [blockLen / 2 + 1.2, -0.55, 1.4]]));
      }
      reg.add(exhP, G.tube([[0, 0.35, 1.56], [0, -0.45, 1.52], [blockLen / 2 + 1.4, -0.55, 1.4]], 0.22, 22, 12), car.id === 'corolla' ? aluDarkMat : MAT.heat());
    }
  }

  /* ---------------- INTAKE PLENUM, CHARGE PIPES, FUEL & INTERCOOLER ---------------- */
  const intP = reg.part('INT-01', car.turboStyle === 'none' ? 'Resonance intake plenum' : 'Intake plenum & charge piping', 'intake', 1, [0, 0.8, isHotV ? 0 : -2.6], 'Tuned aluminum/carbon surge plenum, individual intake runners, billet fuel rail, and pleated air filter.');
  const fuelP = reg.part('IGN-02', 'Billet fuel rail & injectors', 'intake', 1, [0, 1.4, -2.1], 'Sequential high-pressure fuel rails feeding each cylinder port.');

  if (isHotV) {
    // Outboard intake plenums flanking both heads
    banks.forEach((b, bi) => {
      const pz = b.side * 2.25;
      reg.add(intP, xf(G.capsuleX(0.32, -blockLen * 0.45, blockLen * 0.45, 24), [b.xShift, 2.65, pz]), carbonMat);
      for (let j = 0; j < perBank; j++) {
        const cx = cylX(j) + b.xShift;
        const pts: Array<[number, number, number]> = [[cx, 2.65, pz], [cx, 2.45, b.side * 1.55], [cx, 2.24, b.side * 1.0]];
        reg.add(intP, G.tube(pts, 0.14, 14, 12), aluMat);
        if (j === 1) airflow.intake.push(G.curve([[cx - 1.2, 2.65, pz], ...pts]));
      }
      addConeFilter(reg, intP, MAT, [-blockLen * 0.52, 2.65, pz], bi === 0 ? -0.15 : 0.15, 0.78);
    });
  } else if (isV) {
    // Center V-valley dual-plenum intake (VR38DETT / 992 Flat-6)
    if (isFlat) {
      reg.add(intP, xf(G.capsuleX(0.3, -blockLen * 0.42, blockLen * 0.42, 24), [0, 1.48, 0]), aluMat);
      for (const b of banks) {
        for (let j = 0; j < perBank; j++) {
          const cx = cylX(j) + b.xShift;
          const pts: Array<[number, number, number]> = [[cx, 1.48, b.side * 0.28], [cx, 1.18, b.side * 1.15], [cx, 0.42, b.side * 1.85]];
          reg.add(intP, G.tube(pts, 0.15, 16, 12), aluMachMat);
          if (j === 1) airflow.intake.push(G.curve([[-blockLen * 0.7, 1.48, 0], ...pts]));
        }
      }
    } else {
      reg.add(intP, xf(G.capsuleX(0.34, -blockLen * 0.45, blockLen * 0.45, 24), [0, 3.65, -0.58]), aluDarkMat);
      reg.add(intP, xf(G.capsuleX(0.34, -blockLen * 0.45, blockLen * 0.45, 24), [0, 3.65, 0.58]), aluDarkMat);
      reg.add(intP, xf(G.cbox(blockLen * 0.72, 0.16, 0.85, 0.04), [0, 3.92, 0]), carbonMat);
      for (const b of banks) {
        for (let j = 0; j < perBank; j++) {
          const cx = cylX(j) + b.xShift;
          reg.add(intP, G.tube([[cx, 3.6, b.side * 0.56], [cx, 2.95, b.side * 0.35], [cx, 2.45, b.side * 0.15]], 0.135, 12, 10), aluMat);
        }
      }
      airflow.intake.push(G.curve([[-blockLen * 0.7, 3.65, -0.58], [0, 3.65, -0.58], [0, 2.5, -0.15]]));
      addConeFilter(reg, intP, MAT, [-blockLen * 0.65, 3.65, -0.58], 0, 0.75);
      addConeFilter(reg, intP, MAT, [-blockLen * 0.65, 3.65, 0.58], 0, 0.75);
    }
  } else {
    // Inline-6 / Inline-4 sculpted intake manifold arching cleanly on -Z
    const pY = 2.68;
    const pZ = -2.18;
    reg.add(intP, xf(G.capsuleX(0.34, -blockLen * 0.45, blockLen * 0.45, 26), [0, pY, pZ]), aluMat);
    for (let j = 0; j < perBank; j++) {
      const cx = cylX(j);
      const pts: Array<[number, number, number]> = [[cx, pY, pZ + 0.25], [cx, car.id === 'jza80' ? 3.55 : 2.55, -1.55], [cx, 2.32, -1.04]];
      reg.add(intP, G.tube(pts, 0.18, 16, 14), aluMat);
      if (j === 1) airflow.intake.push(G.curve([[-blockLen * 0.7, pY, pZ], ...pts]));
    }
    reg.add(intP, xf(G.cyl(0.24, 0.38, 22, 'x'), [-blockLen * 0.48 - 0.16, pY, pZ]), aluMachMat);
    reg.add(fuelP, xf(G.cyl(0.065, blockLen - 0.35, 14, 'x'), [0, 2.86, -1.28]), aluMachMat);
    for (let j = 0; j < perBank; j++) {
      reg.add(fuelP, xf(G.cyl(0.05, 0.26, 10), [cylX(j), 2.7, -1.28]), plasticMat);
    }
    addConeFilter(reg, intP, MAT, [-blockLen * 0.58, pY - 0.25, car.turboStyle === 'none' ? -2.2 : 2.35], 0, 0.85);

    // Front-mount intercooler for 2JZ-GTE
    if (car.turboStyle === 'sequential') {
      const icX = -blockLen / 2 - 1.55;
      reg.add(intP, xf(G.box(0.28, 1.38, 3.6), [icX, 0.2, 0]), MAT.core());
      const fins: InstItem[] = [];
      for (let f = 0; f < 56; f++) fins.push({ p: [icX, 0.2, -1.72 + f * 0.062] });
      reg.inst(intP, G.box(0.32, 1.36, 0.008), aluMachMat, fins);
      for (const s of [-1, 1]) reg.add(intP, xf(G.cbox(0.46, 1.46, 0.32, 0.07), [icX, 0.2, s * 1.96]), aluMat);
      reg.add(intP, G.tube([[-1.6, 1.65, 2.1], [-2.5, 0.72, 2.55], [icX + 0.15, 0.3, 1.96]], 0.15, 22, 12), aluMachMat);
      reg.add(intP, G.tube([[icX + 0.15, 0.45, -1.96], [-3.8, 1.55, -2.25], [-blockLen * 0.55, pY, pZ]], 0.16, 24, 12), aluMachMat);
    }
  }

  /* ---------------- HYBRID E-DRIVE (296, 992.2, Temerario, GR GT) ---------------- */
  if (car.isHybrid) {
    const hybP = reg.part('HYB-01', car.hybridLabel || 'Hybrid axial-flux MGU-K', 'hybrid', 2, [1.5, 0.2, 0], `${car.hybridKw} kW electric traction motor, inverter pack, and high-voltage orange busbars.`);
    const hybX = blockLen / 2 + 0.56;
    reg.add(hybP, xf(G.lathe([[0.36, hybX - 0.14], [1.18, hybX - 0.14], [1.24, hybX], [1.18, hybX + 0.14], [0.36, hybX + 0.14]], 36, 'x'), [0, 0, 0]), aluDarkMat);
    reg.add(hybP, xf(G.torus(1.16, 0.075, 'x', 36, 10), [hybX, 0, 0]), orangeHV);
    reg.add(hybP, xf(G.cbox(0.85, 0.42, 0.65, 0.05), [hybX, 1.48, 0]), aluDarkMat);
    reg.add(hybP, G.tube([[hybX, 1.15, 0.35], [hybX + 0.18, 1.38, 0.38], [hybX + 0.1, 1.48, 0.25]], 0.045, 14, 8), orangeHV);
    reg.add(hybP, G.tube([[hybX, 1.15, -0.35], [hybX + 0.18, 1.38, -0.38], [hybX + 0.1, 1.48, -0.25]], 0.045, 14, 8), orangeHV);
  }

  /* ---------------- BESPOKE SIGNATURE LANDMARKS PER ENGINE ---------------- */
  const landP = reg.part('LND-01', `${car.engineCode} signature hardware`, 'head', 2, [0, 1.8, 0], `Model-specific factory engineering landmarks of the ${car.make} ${car.engineCode}.`);
  const goldMat = MAT.gold();
  const redAccentMat = mk({ color: new THREE.Color('#c81d1d'), metalness: 0.35, roughness: 0.48 }, [140, 0.18, 0.1, 0.08]);
  const siliconeBlue = mk({ color: new THREE.Color('#1d4ed8'), metalness: 0.08, roughness: 0.45 }, [60, 0.05, 0.04, 0.04]);

  if (car.id === 'jza80') {
    // 2JZ-GTE: Central spark-plug valley plate, arched over-cover intake runners, "TWIN TURBO" heat shield, blue couplers & dipstick
    reg.add(landP, xf(G.cbox(blockLen - 0.12, 0.14, 0.56, 0.03), [0, 3.44, 0]), aluMachMat);
    for (let j = 0; j < perBank; j++) {
      const cx = cylX(j);
      reg.add(landP, G.tube([[cx, 2.38, -1.04], [cx, 3.92, -0.78], [cx, 3.45, -1.95], [cx, 2.75, -2.18]], 0.16, 18, 12), aluMachMat);
    }
    reg.add(landP, xf(G.cbox(3.45, 0.12, 1.25, 0.05), [0, 2.68, 1.98]), stainlessMat);
    reg.add(landP, xf(G.cbox(2.4, 0.04, 0.24, 0.01), [0, 2.75, 1.98]), aluDarkMat);
    // Silicone couplers & T-bolt clamps on intercooler piping
    [[-1.6, 1.65, 2.1], [-2.5, 0.72, 2.55], [-3.8, 1.55, -2.25]].forEach(([x, y, z]) => {
      reg.add(landP, xf(G.cyl(0.185, 0.28, 16, 'x'), [x, y, z]), siliconeBlue);
      reg.add(landP, xf(G.torus(0.19, 0.016, 'x', 16, 6), [x - 0.11, y, z]), steelMat);
      reg.add(landP, xf(G.torus(0.19, 0.016, 'x', 16, 6), [x + 0.11, y, z]), steelMat);
    });
    // Dipstick handle
    reg.add(landP, G.tube([[-blockLen * 0.42, 0.1, -0.95], [-blockLen * 0.46, 2.4, -1.25], [-blockLen * 0.46, 3.1, -1.25]], 0.025, 12, 8), goldMat);
  } else if (car.id === 'r35') {
    // VR38DETT: Front cast timing-chain chest, dual forward throttle bodies, gold turbo blankets & twin side intercoolers
    reg.add(landP, xf(G.cbox(0.44, 3.25, 3.15, 0.1), [-blockLen / 2 - 0.12, 1.38, 0]), aluMat);
    [-0.58, 0.58].forEach((z) => {
      reg.add(landP, xf(G.cyl(0.24, 0.34, 20, 'x'), [-blockLen * 0.52, 3.65, z]), aluMachMat);
      reg.add(landP, xf(G.cbox(0.85, 0.52, 0.68, 0.05), [-blockLen * 0.66, 3.65, z]), plasticMat);
    });
    // Gold heat-shield blankets over outer low turbos + braided AN lines + twin side ICs
    [-1, 1].forEach((s) => {
      reg.add(landP, xf(G.cbox(1.15, 0.72, 0.24, 0.04), [0.1, 1.25, s * 2.55]), goldMat);
      reg.add(landP, G.tube([[-blockLen * 0.35, 0.2, s * 1.15], [0, 0.5, s * 1.85], [0.1, 1.15, s * 2.05]], 0.032, 12, 8), braidMat);
      reg.add(landP, xf(G.box(0.24, 1.1, 1.4), [-blockLen / 2 - 1.1, 0.55, s * 1.6]), MAT.core());
    });
  } else if (car.id === 'dc5') {
    // K20A: Iconic red wrinkle valve cover + machined silver plug valley + side timing chest + cold air intake
    reg.add(landP, xf(G.cbox(blockLen - 0.35, 0.11, 0.54, 0.025), [0, 3.46, 0]), aluMachMat);
    for (let j = 0; j < perBank; j++) {
      reg.add(landP, xf(G.cbox(0.3, 0.14, 0.26, 0.02), [cylX(j), 3.55, 0]), redAccentMat);
    }
    // Cast alloy timing chest on front + serpentine A/C compressor
    reg.add(landP, xf(G.cbox(0.36, 2.85, 1.92, 0.08), [-blockLen / 2 - 0.08, 1.45, 0]), aluMat);
    reg.add(landP, xf(G.cyl(0.3, 0.44, 18, 'x'), [-blockLen / 2 - 0.12, 0.28, -1.25]), aluDarkMat);
    // 4-2-1 Tri-Y collector flange + tension springs
    reg.add(landP, xf(G.cbox(0.7, 0.08, 0.45, 0.02), [0, 0.35, 1.56]), steelMat);
    for (const sx of [-0.24, 0.24]) {
      reg.add(landP, xf(G.helix(0.038, 0.01, 0.24, 6), [sx, 0.52, 1.56]), steelMat);
    }
    // Front cold-air charge pipe wrapping across front
    reg.add(landP, G.tube([[-blockLen * 0.48 - 0.2, 2.68, -2.18], [-blockLen * 0.85, 2.45, -2.35], [-blockLen * 0.72, 2.1, -2.3]], 0.145, 18, 12), aluMachMat);
  } else if (car.id === '296') {
    // Ferrari F163: Glowing Inconel collector heat shields, high center twin exhaust trumpets & dry-sump tank
    [-1, 1].forEach((s) => {
      reg.add(landP, G.tube([[blockLen / 2 + 0.5, 2.65, s * 0.4], [blockLen / 2 + 1.15, 3.05, s * 0.22], [blockLen / 2 + 1.55, 3.05, s * 0.19]], 0.19, 18, 12), MAT.heat());
      reg.add(landP, xf(G.cyl(0.215, 0.16, 20, 'x'), [blockLen / 2 + 1.6, 3.05, s * 0.19]), stainlessMat);
      // Carbon airbox scoop ridges
      reg.add(landP, xf(G.cbox(blockLen * 0.78, 0.14, 0.28, 0.04), [0, 2.95, s * 2.25]), carbonMat);
    });
    // Vertical dry-sump oil tank + braided lines
    reg.add(landP, xf(G.cyl(0.32, 1.65, 22), [-blockLen * 0.52, 0.95, 2.25]), aluMachMat);
    reg.add(landP, G.tube([[-blockLen * 0.52, 0.35, 2.25], [-blockLen * 0.2, -0.3, 1.4], [0, -0.5, 0.9]], 0.04, 12, 8), braidMat);
    // Rosso accent strips down valve covers
    banks.forEach((b) => {
      const grp = new THREE.Group();
      grp.rotation.x = b.ang;
      reg.add(landP, xf(G.cbox(blockLen - 0.18, 0.05, 0.16, 0.01), [b.xShift, 3.44, -b.side * 0.52]), redAccentMat, grp);
      landP.group.add(grp);
    });
  } else if (car.id === '992') {
    // Porsche 9A3 T-Hybrid: Twin overhead crossover aluminum plenums + carbon resonance chamber + copper/orange eTurbo inverter pack
    reg.add(landP, xf(G.cbox(blockLen * 0.74, 0.34, 1.55, 0.08), [0, 1.98, 0]), carbonMat);
    [-1, 1].forEach((s) => {
      reg.add(landP, G.tube([[-0.6, 1.98, s * 0.45], [0, 2.24, s * 1.15], [0.6, 1.98, s * 0.45]], 0.14, 16, 12), aluMachMat);
      // Exposed copper stator collar on each eTurbo
      reg.add(landP, xf(G.torus(0.33, 0.032, 'x', 24, 8), [0.1, -0.3, s * 2.6]), MAT.copper());
      reg.add(landP, G.tube([[0.1, 0.02, s * 2.6], [blockLen * 0.35, 0.85, s * 1.9], [blockLen / 2 + 0.56, 1.48, s * 0.32]], 0.042, 16, 8), orangeHV);
    });
  } else if (car.id === 'temerario') {
    // Lamborghini L411: Dark titanium covers + bronze bolts + upward-swept center-high hexagonal titanium exhaust tips!
    banks.forEach((b) => {
      const grp = new THREE.Group();
      grp.rotation.x = b.ang;
      const bItems: InstItem[] = [];
      for (let j = 0; j < perBank; j++) {
        bItems.push({ p: [cylX(j) + b.xShift, 3.43, -0.78] });
        bItems.push({ p: [cylX(j) + b.xShift, 3.43, 0.78] });
      }
      reg.inst(landP, G.bolt(0.055, 0.065), goldMat, bItems, grp);
      landP.group.add(grp);
    });
    // Hexagonal twin high center exhaust trumpets
    [-0.24, 0.24].forEach((z) => {
      reg.add(landP, G.tube([[blockLen / 2 + 0.3, 2.75, z * 1.6], [blockLen / 2 + 1.15, 3.25, z], [blockLen / 2 + 1.55, 3.35, z]], 0.16, 16, 6), stainlessMat);
      reg.add(landP, xf(G.torus(0.18, 0.025, 'x', 6, 6), [blockLen / 2 + 1.56, 3.35, z]), goldMat);
    });
  } else if (car.id === 'grgt') {
    // Toyota G40E: Gunmetal covers w/ red strips, dual valley water-to-air intercoolers, dry-sump belt pump & CARBON TORQUE TUBE -> rear hybrid transaxle!
    banks.forEach((b) => {
      const grp = new THREE.Group();
      grp.rotation.x = b.ang;
      reg.add(landP, xf(G.cbox(blockLen - 0.14, 0.045, 0.14, 0.01), [b.xShift, 3.44, 0.56]), redAccentMat, grp);
      reg.add(landP, xf(G.cbox(blockLen - 0.14, 0.045, 0.14, 0.01), [b.xShift, 3.44, -0.56]), redAccentMat, grp);
      landP.group.add(grp);
    });
    // Dual water-to-air intercooler bricks flanking the hot-V valley
    [-1, 1].forEach((s) => {
      reg.add(landP, xf(G.cbox(blockLen * 0.56, 0.42, 0.48, 0.04), [0, 3.15, s * 1.12]), MAT.core());
      reg.add(landP, G.tube([[-blockLen * 0.28, 3.15, s * 1.36], [-blockLen * 0.45, 2.55, s * 1.75], [-blockLen * 0.5, 1.4, s * 1.4]], 0.036, 12, 8), braidMat);
    });
    // Low right-side dry-sump scavenge pump + drive belt
    reg.add(landP, xf(G.cyl(0.24, 0.58, 18, 'x'), [-blockLen * 0.3, -0.25, 1.38]), aluMachMat);
    reg.add(landP, xf(G.torus(0.26, 0.025, 'x', 20, 6), [-blockLen * 0.3 - 0.32, -0.25, 1.38]), beltMat);
    // Carbon-fiber torque tube & rear hybrid transaxle stub
    reg.add(landP, xf(G.cyl(0.26, 1.9, 24, 'x'), [blockLen / 2 + 1.48, 0, 0]), carbonMat);
    reg.add(landP, xf(G.cbox(0.85, 0.92, 1.05, 0.09), [blockLen / 2 + 2.6, 0.05, 0]), aluDarkMat);
    reg.add(landP, G.tube([[blockLen / 2 + 0.56, 1.25, 0], [blockLen / 2 + 1.5, 0.48, 0.28], [blockLen / 2 + 2.4, 0.42, 0.34]], 0.044, 16, 8), orangeHV);
  } else if (car.id === 'v4') {
    // 919 Hybrid Street 90° V4: Compact LMP carbon shroud & orange hybrid cable run
    reg.add(landP, xf(G.cbox(blockLen * 0.92, 0.16, 1.42, 0.05), [0, 3.85, 0]), carbonMat);
    [-1, 1].forEach((s) => reg.add(landP, G.tube([[0, 2.2, s * 1.45], [blockLen * 0.55, 1.48, s * 0.55], [blockLen / 2 + 0.56, 1.48, s * 0.28]], 0.045, 14, 8), orangeHV));
  } else if (car.id === 'v6') {
    // Ford GT EcoBoost 3.5L: Ford-blue valve cover strips + twin billet intercooler charge pipes
    banks.forEach((b) => {
      const grp = new THREE.Group();
      grp.rotation.x = b.ang;
      reg.add(landP, xf(G.cbox(blockLen - 0.18, 0.05, 0.22, 0.01), [b.xShift, 3.44, 0]), siliconeBlue, grp);
      landP.group.add(grp);
    });
    [-1, 1].forEach((s) => reg.add(landP, G.tube([[-0.6, 1.5, s * 2.1], [-blockLen * 0.55, 3.1, s * 1.55], [-blockLen * 0.55, 3.65, s * 0.58]], 0.145, 18, 12), aluMachMat));
  } else if (car.id === 'v8') {
    // Mustang Coyote 5.0: Dark ribbed intake cover with machined runners & red badge bars
    reg.add(landP, xf(G.cbox(blockLen * 0.78, 0.22, 1.12, 0.05), [0, 4.02, 0]), aluDarkMat);
    banks.forEach((b) => {
      const grp = new THREE.Group();
      grp.rotation.x = b.ang;
      reg.add(landP, xf(G.cbox(blockLen - 0.2, 0.05, 0.14, 0.01), [b.xShift, 3.44, b.side * 0.55]), redAccentMat, grp);
      landP.group.add(grp);
    });
  } else if (car.id === 'v12') {
    // 6.5L NA V12: Iconic Rosso intake plenum rails + 12 swept gold velocity stacks + central carbon brace
    reg.add(landP, xf(G.cbox(blockLen * 0.86, 0.18, 1.24, 0.05), [0, 4.08, 0]), carbonMat);
    [-1, 1].forEach((s) => {
      reg.add(landP, xf(G.cbox(blockLen * 0.88, 0.09, 0.26, 0.02), [0, 3.92, s * 0.68]), redAccentMat);
    });
  } else if (car.id === 'na458') {
    // Ferrari 458 F136 F: Red crinkle intake plenums + triple-tip central rear exhaust collector!
    reg.add(landP, xf(G.cbox(blockLen * 0.82, 0.18, 1.16, 0.04), [0, 4.0, 0]), redAccentMat);
    [-0.24, 0, 0.24].forEach((z) => {
      reg.add(landP, xf(G.cyl(0.11, 0.42, 18, 'x'), [blockLen / 2 + 1.98, 0.52, z]), stainlessMat);
    });
  } else if (car.id === 'f1_2026') {
    // 2026 F1 PU: Prominent central carbon airbox snorkel + large 350 kW MGU-K housing + vivid orange HV looms
    reg.add(landP, xf(G.cbox(blockLen * 0.88, 0.68, 0.92, 0.16), [0, 4.25, 0]), carbonMat);
    reg.add(landP, xf(G.cbox(1.15, 0.72, 1.05, 0.12), [blockLen / 2 + 0.75, 1.15, 0]), aluDarkMat);
    [-1, 1].forEach((s) => {
      reg.add(landP, G.tube([[0.1, 3.4, s * 1.15], [blockLen / 2 + 0.45, 2.35, s * 0.72], [blockLen / 2 + 0.75, 1.48, s * 0.4]], 0.06, 18, 10), orangeHV);
    });
  } else if (car.id === 'corolla') {
    // Toyota 2ZR-FE: Neat acoustic matte-black engine beauty cover with brushed silver trim
    reg.add(landP, xf(G.cbox(blockLen * 0.86, 0.16, 1.56, 0.08), [0, 3.55, 0]), plasticMat);
    reg.add(landP, xf(G.cbox(blockLen * 0.46, 0.04, 0.22, 0.01), [0, 3.65, 0.42]), aluMachMat);
  }

  // Guarantee airflow curves are never empty
  if (airflow.intake.length === 0) {
    airflow.intake.push(G.curve([[-blockLen * 0.6, 2.6, -1.6], [0, 2.6, -1.2], [0, 2.2, 0]]));
  }
  if (airflow.exhaust.length === 0) {
    airflow.exhaust.push(G.curve([[0, 2.1, 1.2], [blockLen * 0.4, 1.4, 1.6], [blockLen * 0.7, 0.6, 1.5]]));
  }

  const labels: LabelAnchor[] = [
    { id: 'HED-03', label: `${car.engineCode} valve covers`, sub: car.valvetrain, assembly: 'head', object: ENG, offset: new THREE.Vector3(0, isFlat ? 1.5 : 3.65, isV ? 1.2 : 0) },
    { id: 'INT-01', label: 'Intake plenum', sub: car.aspirationLabel, assembly: 'intake', object: ENG, offset: new THREE.Vector3(0, isHotV ? 3.1 : 3.9, isV ? 0.6 : -2.18) },
    { id: 'EXH-01', label: car.turboStyle === 'none' ? 'Exhaust header' : 'Exhaust manifolds', sub: car.firingOrderText, assembly: 'exhaust', object: ENG, offset: new THREE.Vector3(0, isHotV ? 3.2 : 1.9, isHotV ? 0 : 1.8) },
    { id: 'BLK-02', label: isDrySump ? 'Dry-sump pan' : 'Finned oil pan', sub: `${car.displacementCc.toLocaleString()} cc`, assembly: 'block', object: ENG, offset: new THREE.Vector3(0, -1.1, 0) },
  ];

  const _m = new THREE.Matrix4();
  const _v = new THREE.Vector3();
  const _s = new THREE.Vector3(1, 1, 1);
  const _qx = new THREE.Quaternion();

  const updatePose = (
    crankDeg: number,
    cylCombustion: number[],
    turboSpool: number,
    heatGlow: number,
    _throttle: number,
    shake: number,
    paused: boolean,
    _dt: number,
    turboAng: number,
  ) => {
    const th = crankDeg * DEG;
    for (const s of spin) s.o.rotation.x = th * s.k;
    ENG.rotation.x = paused ? 0 : shake * (0.0055 * Math.sin(th * 3) + 0.002 * (Math.random() - 0.5));
    ENG.position.y = (isFlat ? 0.52 : 0.48) + (paused ? 0 : shake * 0.004 * (Math.random() - 0.5));

    for (let i = 0; i < pistons.length; i++) {
      const ps = pistons[i];
      const rd = rods[i];
      const a = th + ps.pinRad - ps.bankAng;
      const py = R * Math.cos(a) + Math.sqrt(Math.max(0.01, L * L - R * R * Math.sin(a) * Math.sin(a)));
      ps.grp.position.y = py;
      rd.mesh.position.set(rd.x, R * Math.cos(a), R * Math.sin(a));
      rd.mesh.rotation.x = Math.atan2(-R * Math.sin(a), py - R * Math.cos(a));
      (glowMeshes[i].material as THREE.MeshBasicMaterial).opacity = (cylCombustion[ps.cylIdx] || 0) * 0.55;
    }

    for (const vr of valveRefs) {
      const phase = car.firingPhasesDeg[vr.cylIdx] ?? 0;
      const c = mod(crankDeg - phase, 720);
      const lift = (vr.ex ? liftAt(c, 130, 375) : liftAt(c, 345, 590)) * 0.09;
      vr.vMesh.position.copy(vr.basePos).addScaledVector(vr.dir, -lift);
      vr.sMesh.position.copy(vr.basePos).addScaledVector(vr.dir, 0.52);
      vr.sMesh.scale.set(1, (0.34 - lift) / 0.34, 1);
    }

    const s0 = -th * 0.28;
    for (let i = 0; i < nBt; i++) {
      const q = bPath.at(s0 + i * (bPath.len / nBt));
      _v.set(bX, q.y + q.tz * 0.008, q.z - q.ty * 0.008);
      _qx.setFromAxisAngle(V3X, Math.atan2(-q.ty, q.tz));
      _m.compose(_v, _qx, _s);
      bMesh.setMatrixAt(i, _m);
    }
    bMesh.instanceMatrix.needsUpdate = true;
    for (const w of turboWheels) w.rotation.x = turboAng;

    const glowAmt = Math.max(0, heatGlow - 0.35) * 0.48 * (0.5 + 0.5 * turboSpool);
    for (const hm of heatMats) hm.emissive.setRGB(glowAmt * 1.4, glowAmt * 0.34, glowAmt * 0.04);
  };

  updatePose(0, new Array(car.cylinders).fill(0), 0, 0, 0, 0, true, 0.016, 0);

  return {
    root,
    centerOffset: new THREE.Vector3(0.05, isFlat ? 0.52 : 0.48, 0),
    parts: reg.finalizeParts(),
    labels,
    airflow,
    setExplode: reg.setExplode,
    setCutaway: reg.setCutaway,
    setAssemblyVisibility: reg.setAssemblyVisibility,
    updatePose,
  };
}

export function buildEngine(car: CarSpec): EngineRig {
  if (car.id === 'r34') return buildRB26();
  if (car.layout === 'rotary') return build13BREW(car);
  if (car.layout === 'ev') return buildElectricDrive(car);
  return buildPistonEngine(car);
}
