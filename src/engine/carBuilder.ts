import * as THREE from 'three';
import type { CarSpec, PaintSwatch } from '../data/cars';
import { G } from './geometryKit';
import { mk, type MaterialLibrary } from './materials';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  paintMaterial: THREE.MeshPhysicalMaterial;
  wheels: THREE.Object3D[];
  hoodMesh: THREE.Object3D | null;
  engineBayGlow: THREE.PointLight;
  exhaustTipWorldOffsets: THREE.Vector3[];
  exhaustFlames: THREE.Mesh[];
  setPaint: (swatch: PaintSwatch) => void;
  setCutawayHood: (open: boolean) => void;
  updateEffects: (rpmNorm: number, flameIntensity: number, throttle: number, time: number) => void;
}

/** Smooth 1D Catmull-Rom / piecewise cubic interpolation on [t, v] stations */
function interpStations(stations: Array<[number, number]>, t: number): number {
  if (t <= stations[0][0]) return stations[0][1];
  const n = stations.length;
  if (t >= stations[n - 1][0]) return stations[n - 1][1];
  for (let i = 0; i < n - 1; i++) {
    const [t1, v1] = stations[i];
    const [t2, v2] = stations[i + 1];
    if (t <= t2) {
      const u = (t - t1) / Math.max(1e-6, t2 - t1);
      const v0 = i > 0 ? stations[i - 1][1] : v1 - (v2 - v1);
      const v3 = i < n - 2 ? stations[i + 2][1] : v2 + (v2 - v1);
      const u2 = u * u;
      const u3 = u2 * u;
      return (
        0.5 *
        (2 * v1 +
          (-v0 + v2) * u +
          (2 * v0 - 5 * v1 + 4 * v2 - v3) * u2 +
          (-v0 + 3 * v1 - 3 * v2 + v3) * u3)
      );
    }
  }
  return stations[n - 1][1];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothBump(z: number, center: number, radius: number): number {
  const d = Math.abs(z - center) / Math.max(1e-4, radius);
  if (d >= 1) return 0;
  const x = 1 - d * d;
  return x * x * (3 - 2 * x);
}

/**
 * Generates a closed, watertight, smooth multi-station lofted supercar/coupe body shell.
 * Front points along +Z, wheels sit on y = 0.
 */
function buildLoftedBodyGeometry(car: CarSpec): THREE.BufferGeometry {
  const b = car.body;
  const halfL = b.length / 2;
  const halfW = b.width / 2;
  const floorY = b.rideHeight;
  const frontAxleZ = b.wheelbase / 2;
  const rearAxleZ = -b.wheelbase / 2;
  const archR = b.wheelRadius * 1.12;

  const isMid = b.engineBay === 'mid';
  const isRear = b.engineBay === 'rear';
  const isBoxyJdm = car.id === 'r34' || car.id === 'dc5' || car.id === 'corolla';
  const isCurvyJdm = car.id === 'jza80' || car.id === 'fd3s';

  // Longitudinal silhouette stations along normalized z in [-1 (rear), +1 (front)]
  const topYStations: Array<[number, number]> = isMid
    ? [
        [-1.0, floorY + b.tailHeight * 0.86],
        [-0.86, floorY + b.tailHeight * 1.0],
        [-0.55, floorY + b.tailHeight * 0.96],
        [-0.28, floorY + b.tailHeight * 0.92],
        [0.05, floorY + b.noseHeight * 0.98],
        [0.45, floorY + b.noseHeight * 0.95],
        [0.78, floorY + b.noseHeight * 0.84],
        [0.94, floorY + b.noseHeight * 0.62],
        [1.0, floorY + b.noseHeight * 0.34],
      ]
    : isRear
      ? [
          [-1.0, floorY + b.tailHeight * 0.78],
          [-0.86, floorY + b.tailHeight * 0.98],
          [-0.55, floorY + b.tailHeight * 1.0],
          [-0.1, floorY + b.noseHeight * 1.0],
          [0.35, floorY + b.noseHeight * 0.98],
          [0.72, floorY + b.noseHeight * 0.88],
          [0.93, floorY + b.noseHeight * 0.62],
          [1.0, floorY + b.noseHeight * 0.32],
        ]
      : [
          [-1.0, floorY + b.tailHeight * 0.82],
          [-0.88, floorY + b.tailHeight * 0.98],
          [-0.6, floorY + b.tailHeight * 0.97],
          [0.2, floorY + b.noseHeight * 1.0],
          [0.62, floorY + b.noseHeight * 0.96],
          [0.86, floorY + b.noseHeight * 0.82],
          [0.96, floorY + b.noseHeight * 0.6],
          [1.0, floorY + b.noseHeight * 0.34],
        ];

  const widthStations: Array<[number, number]> = [
    [-1.0, halfW * (isBoxyJdm ? 0.86 : 0.78)],
    [-0.86, halfW * 0.96],
    [-0.58, halfW * (isMid ? 1.04 : 1.0)],
    [-0.18, halfW * (isMid ? 0.97 : 0.93)],
    [0.22, halfW * 0.95],
    [0.58, halfW * 0.99],
    [0.84, halfW * 0.93],
    [0.96, halfW * (isBoxyJdm ? 0.85 : 0.74)],
    [1.0, halfW * (isBoxyJdm ? 0.72 : 0.56)],
  ];

  const nZ = 44;
  const nC = 28; // Closed cross-section ring around perimeter (CCW looking from +Z)

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= nZ; iz++) {
    const fz = iz / nZ;
    // Cosine cluster stations slightly toward nose & tail for silky bumper curves
    const zNorm = -Math.cos(fz * Math.PI);
    const z = zNorm * halfL;

    const endRound = Math.pow(Math.max(0.08, 1 - Math.pow(Math.abs(zNorm), isBoxyJdm ? 10 : 6.5)), 0.16);
    const baseTopY = interpStations(topYStations, zNorm);
    const baseW = interpStations(widthStations, zNorm) * endRound;

    // Subtle sculpted fender flares over front and rear axles
    const fBump = smoothBump(z, frontAxleZ, b.wheelRadius * 1.48);
    const rBump = smoothBump(z, rearAxleZ, b.wheelRadius * 1.62);
    const flareW = (fBump * 0.055 + rBump * (isMid || isRear ? 0.095 : 0.072)) * halfW;
    const hw = baseW + flareW;

    // Slight hood power-dome / sculpted fender valley
    const fenderRise = (fBump * 0.048 + rBump * (isMid || isRear ? 0.078 : 0.052));
    const rearCut = zNorm < -0.82 ? Math.pow((-zNorm - 0.82) / 0.18, 1.8) * 0.09 : 0;
    const frontCut = zNorm > 0.85 ? Math.pow((zNorm - 0.85) / 0.15, 2.0) * 0.04 : 0;
    const yBot = floorY + rearCut + frontCut;

    // Raise lower body skirt cleanly over the wheel arches so wheels sit INSIDE arches cleanly
    const fArch = Math.max(0, 1 - Math.pow((z - frontAxleZ) / archR, 2));
    const rArch = Math.max(0, 1 - Math.pow((z - rearAxleZ) / archR, 2));
    const archLift = Math.max(
      fArch > 0 ? Math.sqrt(fArch) * (b.wheelRadius * 0.92) : 0,
      rArch > 0 ? Math.sqrt(rArch) * (b.wheelRadius * 0.95) : 0,
    );

    const shoulderY = baseTopY + fenderRise * 0.35;
    const crownY = baseTopY + (isCurvyJdm ? 0.032 : isMid ? 0.012 : 0.025);
    const midH = Math.max(0.12, shoulderY - yBot);

    for (let ic = 0; ic <= nC; ic++) {
      // Parametric angle around cross-section: 0 = bottom center, PI/2 = right flank, PI = top center, 3PI/2 = left flank
      const fc = ic / nC;
      const ang = fc * Math.PI * 2;
      const sa = Math.sin(ang); // +1 right, -1 left
      const ca = -Math.cos(ang); // -1 bottom, +1 top

      const sideAbs = Math.abs(sa);
      let x = 0;
      let y = 0;

      if (ca >= 0) {
        // Upper shoulder & crowned deck/hood
        const tTop = ca; // 0 at beltline, 1 at center spine
        const tumble = isBoxyJdm ? 0.94 : isMid ? 0.88 : 0.91;
        const xExp = isBoxyJdm ? 0.62 : 0.72;
        x = Math.sign(sa) * hw * Math.pow(sideAbs, xExp) * (1 - (1 - tumble) * Math.pow(tTop, 1.8));
        const edgeDip = Math.pow(sideAbs, 2.6) * fenderRise;
        y = yBot + midH * (0.58 + 0.42 * Math.pow(tTop, 0.72)) + edgeDip;
        // Smooth center crown curve
        if (tTop > 0.35) {
          y = THREE.MathUtils.lerp(y, crownY, clamp01((tTop - 0.35) / 0.65) * 0.85);
        }
      } else {
        // Lower flank curving cleanly under rocker & wheel arch cutouts
        const tBot = -ca; // 0 at mid beltline, 1 at undertray center
        const xFactor = Math.pow(sideAbs, 0.62) * (1 - 0.14 * Math.pow(tBot, 2.2));
        x = Math.sign(sa) * hw * xFactor;
        const baseLowerY = yBot + midH * 0.58 * (1 - Math.pow(tBot, 0.84));
        // Apply arch cutout primarily to outer half of lower flank
        const outerMask = Math.pow(sideAbs, 1.8);
        const targetArchY = Math.max(baseLowerY, b.wheelRadius * 0.08 + archLift);
        y = THREE.MathUtils.lerp(baseLowerY, targetArchY, outerMask);
      }

      // Close front/rear caps gracefully to center
      if (iz === 0 || iz === nZ) {
        x *= 0.25;
        y = THREE.MathUtils.lerp(yBot + midH * 0.48, y, 0.18);
      }

      positions.push(x, y, z);
      uvs.push(fz * 2, fc);
    }
  }

  const stride = nC + 1;
  for (let iz = 0; iz < nZ; iz++) {
    for (let ic = 0; ic < nC; ic++) {
      const a = iz * stride + ic;
      const bIdx = (iz + 1) * stride + ic;
      const c = (iz + 1) * stride + (ic + 1);
      const d = iz * stride + (ic + 1);
      indices.push(a, c, bIdx);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a smooth swept teardrop greenhouse / canopy matching each car's cabin proportions.
 */
function buildLoftedCanopyGeometry(car: CarSpec): THREE.BufferGeometry {
  const b = car.body;
  const halfL = b.length / 2;
  const halfW = b.width / 2;
  const floorY = b.rideHeight;
  const cabRearZ = b.cabinStart * halfL;
  const cabPeakZ = b.cabinPeak * halfL;
  const cabFrontZ = b.cabinEnd * halfL;
  const cabLen = Math.max(0.6, cabFrontZ - cabRearZ);
  const beltY = floorY + (b.engineBay === 'mid' ? b.noseHeight * 0.88 : b.noseHeight * 0.86);
  const roofY = beltY + b.cabinHeight;
  const isBoxy = car.id === 'r34' || car.id === 'dc5' || car.id === 'corolla';
  const isMid = b.engineBay === 'mid';

  const nZ = 24;
  const nC = 20;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= nZ; iz++) {
    const u = iz / nZ; // 0 = rear glass base, 1 = front windshield base
    const z = THREE.MathUtils.lerp(cabRearZ, cabFrontZ, u);
    const peakU = clamp01((cabPeakZ - cabRearZ) / cabLen);

    // Smooth teardrop roof arch peaking at cabPeakZ
    let hFactor = 0;
    if (u <= peakU) {
      const k = u / Math.max(0.05, peakU);
      hFactor = Math.sin(k * (Math.PI / 2));
      hFactor = Math.pow(hFactor, isBoxy ? 0.58 : 0.78);
    } else {
      const k = (1 - u) / Math.max(0.05, 1 - peakU);
      hFactor = Math.sin(k * (Math.PI / 2));
      hFactor = Math.pow(hFactor, isMid ? 0.72 : 0.62);
    }

    const wTaper = isMid
      ? 0.72 + 0.28 * Math.sin(u * Math.PI)
      : 0.78 + 0.22 * Math.sin(u * Math.PI);
    const hw = halfW * (isBoxy ? 0.79 : 0.75) * wTaper;
    const h = b.cabinHeight * hFactor;

    for (let ic = 0; ic <= nC; ic++) {
      // Semicircular tumblehome arch from left beltline (-1) over roof (0) to right beltline (+1)
      const fc = ic / nC;
      const ang = fc * Math.PI; // 0 = right, PI/2 = top, PI = left
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);

      const x = ca * hw * (1 - 0.14 * Math.pow(sa, 2));
      const y = beltY - 0.02 + Math.pow(sa, isBoxy ? 0.52 : 0.68) * (h + 0.02);
      positions.push(x, y, z);
    }
  }

  const stride = nC + 1;
  for (let iz = 0; iz < nZ; iz++) {
    for (let ic = 0; ic < nC; ic++) {
      const a = iz * stride + ic;
      const bIdx = (iz + 1) * stride + ic;
      const c = (iz + 1) * stride + (ic + 1);
      const d = iz * stride + (ic + 1);
      indices.push(a, c, bIdx);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek, lofted 3D supercar / sports coupe tailored to each car's exact
 * proportions, cabin sweep, wing style, headlights, taillights, forged wheels & exhaust.
 */
export function buildCar(car: CarSpec, lib: MaterialLibrary): CarRig {
  const b = car.body;
  const root = new THREE.Group();
  root.name = `car_${car.id}`;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const defaultSwatch = b.swatches[b.defaultPaintIndex] ?? b.swatches[0];
  const paintMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(defaultSwatch.hex),
    metalness: defaultSwatch.metalness,
    roughness: defaultSwatch.roughness,
    clearcoat: defaultSwatch.clearcoat,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
  });

  const halfL = b.length / 2;
  const halfW = b.width / 2;
  const floorY = b.rideHeight;
  const frontZ = halfL;
  const rearZ = -halfL;
  const frontAxleZ = b.wheelbase / 2;
  const rearAxleZ = -b.wheelbase / 2;
  const beltY = floorY + b.noseHeight * 0.86;
  const cabRearZ = b.cabinStart * halfL;
  const cabPeakZ = b.cabinPeak * halfL;
  const cabFrontZ = b.cabinEnd * halfL;

  // ---------------------------------------------------------------------------
  // 1. Smooth Multi-Station Lofted Main Body Shell
  // ---------------------------------------------------------------------------
  const bodyGeo = buildLoftedBodyGeometry(car);
  const mainShell = new THREE.Mesh(bodyGeo, paintMaterial);
  mainShell.castShadow = true;
  mainShell.receiveShadow = true;
  bodyGroup.add(mainShell);

  // Dark inner floor pan & wheel well backing drums (so arches look deep, never hollow)
  const underTray = new THREE.Mesh(
    G.cbox(b.width * 0.86, 0.055, b.length * 0.92, 0.02),
    lib.matteBlack,
  );
  underTray.position.set(0, floorY + 0.015, 0);
  bodyGroup.add(underTray);

  [
    { z: frontAxleZ, w: b.wheelWidthFront },
    { z: rearAxleZ, w: b.wheelWidthRear },
  ].forEach(({ z, w }) => {
    [-1, 1].forEach((side) => {
      const liner = new THREE.Mesh(
        new THREE.CylinderGeometry(b.wheelRadius * 1.07, b.wheelRadius * 1.07, w + 0.14, 24),
        lib.matteBlack,
      );
      liner.rotation.z = Math.PI / 2;
      liner.position.set(side * (halfW - w * 0.52), b.wheelRadius * 0.98, z);
      bodyGroup.add(liner);
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Sculpted Carbon Aero: Front Splitter, Side Skirts, Intakes & Rear Diffuser
  // ---------------------------------------------------------------------------
  const splitterShape = G.rrect(b.width * 0.96, 0.56, 0.18);
  const splitterGeo = G.ext(splitterShape, 0.028, 0.008, 18);
  splitterGeo.translate(0, 0, -0.014);
  const splitter = new THREE.Mesh(splitterGeo, lib.carbon);
  splitter.rotation.x = Math.PI / 2;
  splitter.position.set(0, floorY - 0.002, frontZ - 0.24);
  splitter.castShadow = true;
  bodyGroup.add(splitter);

  // Front aggressive cooling grille & intercooler core peeking behind
  const grille = new THREE.Mesh(
    G.cbox(b.width * 0.54, b.noseHeight * 0.28, 0.14, 0.025),
    lib.matteBlack,
  );
  grille.position.set(0, floorY + b.noseHeight * 0.22, frontZ - 0.05);
  bodyGroup.add(grille);

  if (car.turboStyle !== 'none' && b.engineBay === 'front') {
    const ic = new THREE.Mesh(
      G.cbox(b.width * 0.44, b.noseHeight * 0.22, 0.06, 0.01),
      lib.billetAluminum,
    );
    ic.position.set(0, floorY + b.noseHeight * 0.22, frontZ - 0.075);
    bodyGroup.add(ic);
  }

  // Side aero skirts & mid-engine side intakes
  [-1, 1].forEach((side) => {
    const skirt = new THREE.Mesh(
      G.cbox(0.11, 0.036, Math.max(0.8, b.wheelbase - b.wheelRadius * 2.28), 0.012),
      lib.carbon,
    );
    skirt.position.set(side * (halfW - 0.035), floorY + 0.01, 0);
    bodyGroup.add(skirt);

    if (b.engineBay === 'mid' || car.id === 'grgt' || car.id === 'r35') {
      const intake = new THREE.Mesh(
        G.cbox(0.1, 0.22, b.engineBay === 'mid' ? 0.62 : 0.42, 0.02),
        lib.matteBlack,
      );
      intake.position.set(side * (halfW - 0.02), beltY - 0.14, b.engineBay === 'mid' ? -0.35 : -0.15);
      intake.rotation.y = side * -0.12;
      bodyGroup.add(intake);
    }

    // Rear bumper side strakes / vents
    const sideVent = new THREE.Mesh(G.cbox(0.08, 0.14, 0.04, 0.01), lib.matteBlack);
    sideVent.position.set(side * (halfW * 0.72), floorY + b.tailHeight * 0.34, rearZ + 0.04);
    bodyGroup.add(sideVent);
  });

  // Carbon Rear Diffuser + vertical aero strakes
  const diffuser = new THREE.Mesh(
    G.cbox(b.width * 0.82, 0.17, 0.32, 0.02),
    lib.carbon,
  );
  diffuser.position.set(0, floorY + 0.11, rearZ + 0.12);
  diffuser.rotation.x = 0.22;
  bodyGroup.add(diffuser);
  for (let f = -3; f <= 3; f++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.3), lib.carbon);
    fin.position.set(f * (b.width * 0.105), floorY + 0.095, rearZ + 0.11);
    bodyGroup.add(fin);
  }

  // ---------------------------------------------------------------------------
  // 3. Smooth Teardrop Greenhouse Glass Canopy, Pillars, Real Interior & Aero Mirrors
  // ---------------------------------------------------------------------------
  const glassCanopy = new THREE.Mesh(buildLoftedCanopyGeometry(car), lib.glass);
  glassCanopy.castShadow = true;
  bodyGroup.add(glassCanopy);

  // Real interior silhouette visible through tinted glass: tub, twin bucket seats, dashboard, console, steering wheel
  const cockpitMidZ = (cabFrontZ + cabRearZ) * 0.5;
  const cockpitTub = new THREE.Mesh(
    G.cbox(b.width * 0.66, 0.14, Math.max(0.7, (cabFrontZ - cabRearZ) * 0.72), 0.04),
    lib.matteBlack,
  );
  cockpitTub.position.set(0, beltY - 0.04, cockpitMidZ);
  bodyGroup.add(cockpitTub);

  const dashMat = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.75, metalness: 0.08 });
  const dash = new THREE.Mesh(G.cbox(b.width * 0.6, 0.14, 0.24, 0.03), dashMat);
  dash.position.set(0, beltY + 0.06, cabFrontZ - 0.28);
  bodyGroup.add(dash);

  const seatColor =
    car.id === 'dc5' || car.id === 'r34' ? 0x8f1818 : car.id === 'grgt' ? 0x20242c : 0x1e222b;
  const seatMat = new THREE.MeshStandardMaterial({ color: seatColor, roughness: 0.8, metalness: 0.05 });
  [-1, 1].forEach((side) => {
    const sx = side * (b.width * 0.19);
    const sz = cockpitMidZ - 0.14;
    const seatBack = new THREE.Mesh(G.cbox(0.24, 0.34, 0.08, 0.025), seatMat);
    seatBack.position.set(sx, beltY + 0.12, sz);
    seatBack.rotation.x = -0.22;
    bodyGroup.add(seatBack);
    const bolsterL = new THREE.Mesh(G.cbox(0.05, 0.28, 0.12, 0.015), seatMat);
    bolsterL.position.set(sx - 0.12, beltY + 0.1, sz + 0.04);
    bolsterL.rotation.x = -0.22;
    bodyGroup.add(bolsterL);
    const bolsterR = bolsterL.clone();
    bolsterR.position.x = sx + 0.12;
    bodyGroup.add(bolsterR);
    const headrest = new THREE.Mesh(G.cbox(0.16, 0.1, 0.07, 0.02), seatMat);
    headrest.position.set(sx, beltY + 0.3, sz - 0.04);
    bodyGroup.add(headrest);
  });

  // Steering wheel (RHD for JDM icons, LHD for Euro/GR GT)
  const swX = (car.id === 'r34' || car.id === 'jza80' || car.id === 'fd3s' || car.id === 'dc5' ? 1 : -1) * b.width * 0.19;
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 20), lib.matteBlack);
  sw.position.set(swX, beltY + 0.11, cabFrontZ - 0.38);
  sw.rotation.x = -0.35;
  bodyGroup.add(sw);

  // Center tunnel console & shifter
  const consoleM = new THREE.Mesh(G.cbox(0.13, 0.12, 0.64, 0.02), dashMat);
  consoleM.position.set(0, beltY + 0.01, cockpitMidZ + 0.05);
  bodyGroup.add(consoleM);

  // Painted roof cap crown + double-bubble ridges on RX-7 / GR GT
  const roofW = b.width * 0.64;
  const roofL = Math.max(0.55, (cabFrontZ - cabRearZ) * 0.44);
  const roofMat = car.id === 'r35' || car.id === 'grgt' ? lib.carbon : paintMaterial;
  const roofCap = new THREE.Mesh(G.cbox(roofW, 0.032, roofL, 0.012), roofMat);
  roofCap.position.set(0, beltY + b.cabinHeight - 0.004, cabPeakZ - 0.04);
  bodyGroup.add(roofCap);
  if (car.id === 'fd3s') {
    [-0.18, 0.18].forEach((bx) => {
      const bubble = new THREE.Mesh(G.cbox(0.24, 0.028, roofL * 0.9, 0.014), paintMaterial);
      bubble.position.set(bx, beltY + b.cabinHeight + 0.012, cabPeakZ - 0.04);
      bodyGroup.add(bubble);
    });
  }

  // Painted A-pillars & C-pillars + B-pillar dividers framing crisp glass windows
  [-1, 1].forEach((side) => {
    const aPillar = new THREE.Mesh(G.cbox(0.038, b.cabinHeight * 0.92, 0.065, 0.01), paintMaterial);
    aPillar.position.set(side * (halfW * 0.62), beltY + b.cabinHeight * 0.46, cabFrontZ - 0.24);
    aPillar.rotation.x = 0.72;
    aPillar.rotation.z = side * 0.22;
    bodyGroup.add(aPillar);

    const bPillar = new THREE.Mesh(G.cbox(0.028, b.cabinHeight * 0.88, 0.055, 0.006), lib.matteBlack);
    bPillar.position.set(side * (halfW * 0.66), beltY + b.cabinHeight * 0.42, cockpitMidZ - 0.12);
    bPillar.rotation.z = side * 0.18;
    bodyGroup.add(bPillar);

    const cPillar = new THREE.Mesh(G.cbox(0.045, b.cabinHeight * 0.88, 0.16, 0.012), paintMaterial);
    cPillar.position.set(side * (halfW * 0.62), beltY + b.cabinHeight * 0.4, cabRearZ + 0.28);
    cPillar.rotation.x = -0.78;
    cPillar.rotation.z = side * 0.24;
    bodyGroup.add(cPillar);

    // Subtle crisp panel seam lines & flush door handles
    const doorSeamF = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.34, 0.008), lib.matteBlack);
    doorSeamF.position.set(side * (halfW * 0.95), beltY - 0.18, cabFrontZ - 0.06);
    bodyGroup.add(doorSeamF);
    const doorSeamR = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.36, 0.008), lib.matteBlack);
    doorSeamR.position.set(side * (halfW * 0.96), beltY - 0.17, cockpitMidZ - 0.45);
    bodyGroup.add(doorSeamR);
    const handle = new THREE.Mesh(G.cbox(0.018, 0.024, 0.11, 0.006), lib.matteBlack);
    handle.position.set(side * (halfW * 0.955), beltY - 0.07, cockpitMidZ - 0.28);
    bodyGroup.add(handle);
  });

  // Sculpted wing mirrors on carbon stalks
  [-1, 1].forEach((side) => {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.04), lib.carbon);
    stalk.position.set(side * (halfW * 0.84), beltY + 0.08, cabFrontZ - 0.26);
    stalk.rotation.z = side * 0.22;
    bodyGroup.add(stalk);
    const cap = new THREE.Mesh(G.cbox(0.16, 0.072, 0.115, 0.028), car.id === 'grgt' ? lib.carbon : paintMaterial);
    cap.position.set(side * (halfW * 0.94), beltY + 0.115, cabFrontZ - 0.28);
    cap.rotation.y = side * -0.18;
    bodyGroup.add(cap);
  });

  // ---------------------------------------------------------------------------
  // 4. Hood / Engine Bay Cutaway Panel + Internal Detailed Engine Preview
  // ---------------------------------------------------------------------------
  const bayZ = b.engineBay === 'front' ? frontAxleZ - 0.22 : b.engineBay === 'mid' ? rearAxleZ + 0.46 : rearAxleZ - 0.1;
  const bayY = floorY + (b.engineBay === 'front' ? b.noseHeight * 0.92 : b.tailHeight * 0.94);
  const hoodW = b.width * 0.56;
  const hoodL = b.engineBay === 'mid' ? 0.92 : 1.05;

  const hoodPanel = new THREE.Mesh(
    G.cbox(hoodW, 0.026, hoodL, 0.01),
    b.engineBay === 'mid' ? lib.glass : paintMaterial,
  );
  hoodPanel.position.set(0, bayY + 0.015, bayZ);
  hoodPanel.rotation.x = b.engineBay === 'front' ? 0.08 : -0.12;
  bodyGroup.add(hoodPanel);

  // Miniature bay engine preview visible when hood opens
  const miniBay = new THREE.Group();
  miniBay.position.set(0, bayY - 0.14, bayZ);
  const miniBlock = new THREE.Mesh(G.cbox(0.54, 0.22, 0.66, 0.02), lib.billetAluminum);
  miniBay.add(miniBlock);
  const coverMat = mk(
    {
      color: new THREE.Color(car.camCoverColor),
      roughness: car.camCoverRoughness,
      metalness: car.camCoverMetalness,
    },
    [180, 0.2, 0.1, 0.08],
  );
  if (car.layout === 'ev') {
    const pack = new THREE.Mesh(G.cbox(0.54, 0.08, 0.72, 0.02), lib.matteBlack);
    miniBay.add(pack);
  } else if (car.layout === 'i4' || car.layout === 'i6') {
    const cov = new THREE.Mesh(G.cbox(0.24, 0.09, 0.62, 0.02), coverMat);
    cov.position.y = 0.14;
    miniBay.add(cov);
  } else {
    [-0.18, 0.18].forEach((cx) => {
      const cov = new THREE.Mesh(G.cbox(0.18, 0.09, 0.56, 0.02), coverMat);
      cov.position.set(cx, 0.13, 0);
      cov.rotation.z = cx < 0 ? 0.35 : -0.35;
      miniBay.add(cov);
    });
  }
  const engineBayGlow = new THREE.PointLight(0xff6b2c, 0.0, 2.2, 2);
  engineBayGlow.position.set(0, 0.22, 0);
  miniBay.add(engineBayGlow);
  bodyGroup.add(miniBay);

  // ---------------------------------------------------------------------------
  // 4B. Car-Specific Signature Exterior Architecture (JZA80, FD3S, DC5, GR GT!)
  // ---------------------------------------------------------------------------
  if (car.id === 'jza80') {
    // Supra MK4 iconic twin lower bumper brake ducts + big center mouth + power hood scoop line
    [-1, 1].forEach((side) => {
      const duct = new THREE.Mesh(G.cbox(0.28, 0.11, 0.12, 0.025), lib.matteBlack);
      duct.position.set(side * halfW * 0.62, floorY + 0.14, frontZ - 0.1);
      bodyGroup.add(duct);
      const fog = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.04, 14), lib.headlightEmit);
      fog.rotation.x = Math.PI / 2;
      fog.position.set(side * halfW * 0.62, floorY + 0.14, frontZ - 0.04);
      bodyGroup.add(fog);
    });
    const rearVisor = new THREE.Mesh(G.cbox(b.width * 0.84, 0.115, 0.06, 0.015), lib.matteBlack);
    rearVisor.position.set(0, floorY + b.tailHeight * 0.67, rearZ + 0.055);
    bodyGroup.add(rearVisor);
  } else if (car.id === 'fd3s') {
    // RX-7 FD3S iconic pop-up headlight panel outlines, bumper turn signals, side fender gills
    [-1, 1].forEach((side) => {
      const popupOutline = new THREE.Mesh(G.cbox(0.32, 0.012, 0.28, 0.004), lib.matteBlack);
      popupOutline.position.set(side * halfW * 0.56, floorY + b.noseHeight * 0.83, frontZ - 0.36);
      popupOutline.rotation.x = 0.22;
      bodyGroup.add(popupOutline);
      const bumperLamp = new THREE.Mesh(G.cbox(0.26, 0.032, 0.06, 0.008), lib.headlightEmit);
      bumperLamp.position.set(side * halfW * 0.54, floorY + b.noseHeight * 0.42, frontZ - 0.08);
      bodyGroup.add(bumperLamp);
      const gill = new THREE.Mesh(G.cbox(0.04, 0.11, 0.24, 0.01), lib.matteBlack);
      gill.position.set(side * (halfW - 0.015), floorY + 0.34, frontAxleZ - 0.44);
      bodyGroup.add(gill);
    });
    const tailVisor = new THREE.Mesh(G.cbox(b.width * 0.88, 0.13, 0.06, 0.018), lib.matteBlack);
    tailVisor.position.set(0, floorY + b.tailHeight * 0.67, rearZ + 0.045);
    bodyGroup.add(tailVisor);
  } else if (car.id === 'dc5') {
    // Integra Type R DC5 sharp grille, aggressive lower splitter mouth, red badge accent & high hood crease
    const topGrille = new THREE.Mesh(G.cbox(b.width * 0.4, 0.065, 0.08, 0.01), lib.matteBlack);
    topGrille.position.set(0, floorY + b.noseHeight * 0.58, frontZ - 0.08);
    bodyGroup.add(topGrille);
    const badgeMat = new THREE.MeshStandardMaterial({ color: 0xcc1818, roughness: 0.28, metalness: 0.4 });
    const hBadge = new THREE.Mesh(G.cbox(0.055, 0.045, 0.02, 0.006), badgeMat);
    hBadge.position.set(0, floorY + b.noseHeight * 0.58, frontZ - 0.032);
    bodyGroup.add(hBadge);
    [-1, 1].forEach((side) => {
      const sideDuct = new THREE.Mesh(G.cbox(0.24, 0.13, 0.1, 0.018), lib.matteBlack);
      sideDuct.position.set(side * halfW * 0.66, floorY + 0.16, frontZ - 0.08);
      bodyGroup.add(sideDuct);
    });
  } else if (car.id === 'grgt') {
    // Toyota GR GT endurance GT3 hood extractors, front fender louvers, dive-plane canards & side aero blades
    [-1, 1].forEach((side) => {
      const hoodVent = new THREE.Mesh(G.cbox(0.26, 0.024, 0.52, 0.008), lib.carbon);
      hoodVent.position.set(side * halfW * 0.34, floorY + b.noseHeight * 0.94, frontAxleZ - 0.16);
      hoodVent.rotation.x = 0.09;
      bodyGroup.add(hoodVent);
      const canard = new THREE.Mesh(G.cbox(0.16, 0.018, 0.22, 0.004), lib.carbon);
      canard.position.set(side * (halfW - 0.02), floorY + 0.18, frontZ - 0.26);
      canard.rotation.z = side * 0.28;
      bodyGroup.add(canard);
      const fenderVent = new THREE.Mesh(G.cbox(0.06, 0.24, 0.26, 0.01), lib.carbon);
      fenderVent.position.set(side * (halfW - 0.015), floorY + 0.38, frontAxleZ - 0.48);
      bodyGroup.add(fenderVent);
      const blade = new THREE.Mesh(G.cbox(0.04, 0.16, 0.85, 0.01), lib.carbon);
      blade.position.set(side * (halfW - 0.012), floorY + 0.28, -0.05);
      bodyGroup.add(blade);
    });
    const redAccent = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.35 });
    const lipTrim = new THREE.Mesh(G.cbox(b.width * 0.92, 0.014, 0.04, 0.004), redAccent);
    lipTrim.position.set(0, floorY + 0.012, frontZ - 0.02);
    bodyGroup.add(lipTrim);
  } else if (car.id === 'corolla') {
    // Toyota Corolla (E210) practical 4-door saloon: wide lower honeycomb grille, chrome nose bar, B-pillar & door seams, sleek trunk chrome bar
    const lowerGrille = new THREE.Mesh(G.cbox(b.width * 0.72, 0.19, 0.08, 0.02), lib.matteBlack);
    lowerGrille.position.set(0, floorY + 0.19, frontZ - 0.05);
    bodyGroup.add(lowerGrille);
    const chromeTrim = new THREE.Mesh(G.cbox(b.width * 0.68, 0.022, 0.04, 0.008), lib.chrome);
    chromeTrim.position.set(0, floorY + b.noseHeight * 0.72, frontZ - 0.05);
    bodyGroup.add(chromeTrim);
    const rearChrome = new THREE.Mesh(G.cbox(b.width * 0.56, 0.024, 0.04, 0.008), lib.chrome);
    rearChrome.position.set(0, floorY + b.tailHeight * 0.72, rearZ + 0.03);
    bodyGroup.add(rearChrome);
    // 4-door B-pillar & subtle vertical door shut-lines + side mirrors
    [-1, 1].forEach((side) => {
      const bPillar = new THREE.Mesh(G.cbox(0.03, b.cabinHeight * 0.82, 0.09, 0.008), lib.matteBlack);
      bPillar.position.set(side * halfW * 0.72, floorY + b.noseHeight * 0.88 + b.cabinHeight * 0.42, 0.02);
      bodyGroup.add(bPillar);
      [-0.08, -0.78].forEach((dz) => {
        const seam = new THREE.Mesh(G.cbox(0.014, b.noseHeight * 0.56, 0.012, 0.002), lib.matteBlack);
        seam.position.set(side * (halfW - 0.008), floorY + b.noseHeight * 0.52, dz);
        bodyGroup.add(seam);
      });
      // Door handles (front & rear)
      [0.12, -0.62].forEach((hz) => {
        const handle = new THREE.Mesh(G.cbox(0.035, 0.028, 0.14, 0.008), paintMaterial);
        handle.position.set(side * (halfW + 0.004), floorY + b.noseHeight * 0.72, hz);
        bodyGroup.add(handle);
      });
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Rear Wing / Aero Spoiler per Car
  // ---------------------------------------------------------------------------
  const wingZ = rearZ + 0.18;
  const wingBaseY = floorY + b.tailHeight * 0.96;
  if (b.wingStyle === 'gt' || b.wingStyle === 'swan') {
    const wingH = b.wingStyle === 'swan' ? 0.3 : 0.22;
    const blade = new THREE.Mesh(G.cbox(b.width * 0.94, 0.028, 0.24, 0.01), lib.carbon);
    blade.position.set(0, wingBaseY + wingH, wingZ);
    blade.rotation.x = 0.09;
    blade.castShadow = true;
    bodyGroup.add(blade);
    [-1, 1].forEach((side) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.024, wingH, 0.1), lib.matteBlack);
      strut.position.set(side * (b.width * 0.27), wingBaseY + wingH * 0.5, wingZ + 0.04);
      strut.rotation.x = b.wingStyle === 'swan' ? -0.18 : 0.08;
      bodyGroup.add(strut);
      const endplate = new THREE.Mesh(G.cbox(0.016, 0.16, 0.3, 0.004), car.id === 'dc5' ? paintMaterial : lib.carbon);
      endplate.position.set(side * (b.width * 0.47), wingBaseY + wingH - 0.02, wingZ);
      bodyGroup.add(endplate);
    });
  } else if (b.wingStyle === 'hoop') {
    const hoopShape = G.rrect(b.width * 0.86, 0.26, 0.1);
    const innerHole = new THREE.Path();
    innerHole.moveTo(-b.width * 0.35, -0.13);
    innerHole.lineTo(b.width * 0.35, -0.13);
    innerHole.lineTo(b.width * 0.35, 0.076);
    innerHole.lineTo(-b.width * 0.35, 0.076);
    innerHole.closePath();
    hoopShape.holes.push(innerHole);
    const hoopGeo = G.ext(hoopShape, 0.22, 0.012, 16);
    hoopGeo.translate(0, 0, -0.11);
    const hoop = new THREE.Mesh(hoopGeo, paintMaterial);
    hoop.position.set(0, wingBaseY + 0.1, wingZ);
    hoop.castShadow = true;
    bodyGroup.add(hoop);
  } else if (b.wingStyle === 'ducktail' || b.wingStyle === 'blade' || b.wingStyle === 'active') {
    const lip = new THREE.Mesh(
      G.cbox(b.width * 0.82, 0.046, 0.15, 0.012),
      b.wingStyle === 'active' ? paintMaterial : lib.carbon,
    );
    lip.position.set(0, wingBaseY + 0.045, wingZ + 0.05);
    lip.rotation.x = -0.32;
    bodyGroup.add(lip);
  }

  // ---------------------------------------------------------------------------
  // 6. Signature Multi-Layer Projector Headlights & Taillights
  // ---------------------------------------------------------------------------
  [-1, 1].forEach((side) => {
    const hx = side * (halfW * 0.62);
    const hy = floorY + b.noseHeight * 0.72;
    const hz = frontZ - 0.18;
    if (b.headlightStyle === 'round') {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.09, 22), lib.matteBlack);
      housing.rotation.x = Math.PI / 2 - 0.42;
      housing.position.set(hx, hy + 0.04, hz - 0.04);
      bodyGroup.add(housing);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 22), lib.headlightEmit);
      lamp.rotation.x = Math.PI / 2 - 0.42;
      lamp.position.set(hx, hy + 0.05, hz - 0.02);
      bodyGroup.add(lamp);
    } else if (b.headlightStyle === 'teardrop') {
      // Supra MK4 iconic triple-projector recessed teardrop headlamps
      const bezel = new THREE.Mesh(G.cbox(0.32, 0.095, 0.16, 0.032), lib.matteBlack);
      bezel.position.set(hx, hy + 0.01, hz + 0.01);
      bezel.rotation.y = side * -0.26;
      bezel.rotation.x = 0.22;
      bodyGroup.add(bezel);
      [-0.08, 0, 0.08].forEach((ox) => {
        const proj = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), lib.headlightEmit);
        proj.position.set(hx + ox, hy + 0.01, hz + 0.055);
        bodyGroup.add(proj);
      });
      const lens = new THREE.Mesh(G.cbox(0.34, 0.105, 0.18, 0.036), lib.headlightLens);
      lens.position.copy(bezel.position);
      lens.rotation.copy(bezel.rotation);
      bodyGroup.add(lens);
    } else if (b.headlightStyle === 'hex') {
      const drl = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.013, 6, 6), lib.headlightEmit);
      drl.position.set(hx, hy - 0.04, hz + 0.04);
      drl.rotation.x = -0.32;
      drl.rotation.y = side * -0.22;
      bodyGroup.add(drl);
    } else {
      const lampW = b.headlightStyle === 'slit' ? 0.34 : 0.27;
      const lampH = b.headlightStyle === 'slit' ? 0.048 : 0.08;
      const bezel = new THREE.Mesh(G.cbox(lampW + 0.02, lampH + 0.025, 0.15, 0.016), lib.matteBlack);
      bezel.position.set(hx, hy, hz + 0.03);
      bezel.rotation.y = side * -0.26;
      bezel.rotation.x = 0.16;
      bodyGroup.add(bezel);
      const lamp = new THREE.Mesh(G.cbox(lampW, lampH, 0.14, 0.014), lib.headlightEmit);
      lamp.position.set(hx, hy, hz + 0.042);
      lamp.rotation.copy(bezel.rotation);
      bodyGroup.add(lamp);
      const lens = new THREE.Mesh(G.cbox(lampW + 0.03, lampH + 0.022, 0.16, 0.018), lib.headlightLens);
      lens.position.copy(lamp.position);
      lens.rotation.copy(lamp.rotation);
      bodyGroup.add(lens);
    }
  });

  const ty = floorY + b.tailHeight * 0.68;
  const tz = rearZ + 0.036;
  if (b.taillightStyle === 'quad-round' || car.id === 'jza80') {
    [-1, 1].forEach((side) => {
      [0.42, 0.64].forEach((fac, fi) => {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(fi === 0 ? 0.058 : 0.048, 0.015, 10, 24),
          lib.taillightEmit,
        );
        ring.position.set(side * halfW * fac, ty, tz);
        bodyGroup.add(ring);
      });
    });
  } else if (b.taillightStyle === 'tri-bar') {
    [-1, 1].forEach((side) => {
      [-0.08, 0, 0.08].forEach((ox) => {
        const bar = new THREE.Mesh(G.cbox(0.052, 0.082, 0.042, 0.008), lib.taillightEmit);
        bar.position.set(side * halfW * 0.56 + ox, ty, tz);
        bodyGroup.add(bar);
      });
    });
  } else if (b.taillightStyle === 'bar') {
    const bar = new THREE.Mesh(G.cbox(b.width * 0.8, 0.036, 0.045, 0.008), lib.taillightEmit);
    bar.position.set(0, ty, tz);
    bodyGroup.add(bar);
  } else if (b.taillightStyle === 'hex') {
    [-1, 1].forEach((side) => {
      const hex = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.015, 6, 6), lib.taillightEmit);
      hex.position.set(side * halfW * 0.62, ty, tz);
      bodyGroup.add(hex);
    });
  } else {
    [-1, 1].forEach((side) => {
      const cluster = new THREE.Mesh(G.cbox(0.36, 0.06, 0.05, 0.012), lib.taillightEmit);
      cluster.position.set(side * halfW * 0.56, ty, tz);
      bodyGroup.add(cluster);
    });
  }

  // ---------------------------------------------------------------------------
  // 7. Exhaust Tips & Dynamic Overrun Flame Cones
  // ---------------------------------------------------------------------------
  const exhaustOffsetsX: number[] =
    b.exhaustLayout === 'single'
      ? [halfW * 0.4]
      : b.exhaustLayout === 'dual'
        ? [-halfW * 0.48, halfW * 0.48]
        : b.exhaustLayout === 'quad'
          ? [-halfW * 0.52, -halfW * 0.39, halfW * 0.39, halfW * 0.52]
          : b.exhaustLayout === 'center-twin' || b.exhaustLayout === 'center-high'
            ? [-0.11, 0.11]
            : [0];
  const exY =
    b.exhaustLayout === 'center-high'
      ? floorY + 0.44
      : b.exhaustLayout === 'center-twin'
        ? floorY + 0.4
        : floorY + 0.14;
  const exhaustTipWorldOffsets: THREE.Vector3[] = [];
  const exhaustFlames: THREE.Mesh[] = [];

  exhaustOffsetsX.forEach((ex) => {
    const tipR = b.exhaustLayout === 'single' ? 0.054 : 0.042;
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(tipR, tipR * 0.92, 0.2, 20, 1, true),
      lib.exhaustHeat,
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.set(ex, exY, rearZ + 0.04);
    bodyGroup.add(tip);

    const flameGeo = new THREE.ConeGeometry(tipR * 1.15, 0.56, 12);
    flameGeo.rotateX(-Math.PI / 2);
    flameGeo.translate(0, 0, -0.32);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xff6b1a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, exY, rearZ - 0.05);
    bodyGroup.add(flame);
    exhaustFlames.push(flame);
    exhaustTipWorldOffsets.push(new THREE.Vector3(ex, exY, rearZ - 0.08));
  });

  // ---------------------------------------------------------------------------
  // 8. Rounded-Sidewall Michelin-Style Tires + Deep-Dish Forged Multi-Spoke Wheels
  // ---------------------------------------------------------------------------
  const wheels: THREE.Object3D[] = [];
  const caliperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(b.caliperColor),
    metalness: 0.48,
    roughness: 0.28,
  });

  const buildWheel = (radius: number, width: number, side: number): THREE.Group => {
    const wg = new THREE.Group();
    const spin = new THREE.Group();
    wg.add(spin);

    const rimR = radius * 0.72;
    const hw = width / 2;

    // Lathe rounded tire profile for realistic curved shoulders
    const tireGeo = G.lathe(
      [
        [rimR * 0.96, -hw * 0.86],
        [rimR * 1.06, -hw * 0.98],
        [radius * 0.94, -hw],
        [radius, -hw * 0.82],
        [radius, hw * 0.82],
        [radius * 0.94, hw],
        [rimR * 1.06, hw * 0.98],
        [rimR * 0.96, hw * 0.86],
        [rimR * 0.96, -hw * 0.86],
      ],
      36,
      'x',
    );
    const tire = new THREE.Mesh(tireGeo, lib.tire);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spin.add(tire);

    // Outer stepped forged rim barrel lip
    const rimLip = new THREE.Mesh(
      new THREE.TorusGeometry(rimR, 0.02, 12, 36),
      lib.rim,
    );
    rimLip.rotation.y = Math.PI / 2;
    rimLip.position.x = side * (hw * 0.88);
    spin.add(rimLip);

    // Dark recessed inner barrel
    const innerBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.95, rimR * 0.95, width * 0.82, 28, 1, true),
      lib.matteBlack,
    );
    innerBarrel.rotation.z = Math.PI / 2;
    spin.add(innerBarrel);

    // 5 twin Y-spokes (concave offset!)
    for (let s = 0; s < 5; s++) {
      const baseA = (s / 5) * Math.PI * 2;
      [-0.14, 0.14].forEach((da) => {
        const a = baseA + da;
        const spoke = new THREE.Mesh(
          G.cbox(0.022, rimR * 0.88, 0.028, 0.005),
          lib.rim,
        );
        spoke.position.set(
          side * (hw * 0.72),
          Math.cos(a) * rimR * 0.48,
          Math.sin(a) * rimR * 0.48,
        );
        spoke.rotation.x = a;
        spoke.rotation.z = side * -0.1;
        spin.add(spoke);
      });
    }

    // Center-lock forged hub cap
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.056, 0.06, 16),
      lib.forgedSteel,
    );
    hub.rotation.z = Math.PI / 2;
    hub.position.x = side * (hw * 0.78);
    spin.add(hub);

    // Cross-drilled brake disc rotor inside wheel
    const rotor = new THREE.Mesh(
      new THREE.CylinderGeometry(rimR * 0.78, rimR * 0.78, 0.032, 28),
      lib.brakeDisc,
    );
    rotor.rotation.z = Math.PI / 2;
    rotor.position.x = side * (hw * 0.36);
    spin.add(rotor);

    // Stationary Brembo brake caliper
    const caliper = new THREE.Mesh(
      G.cbox(0.072, rimR * 0.56, 0.135, 0.016),
      caliperMat,
    );
    caliper.position.set(side * (hw * 0.44), 0.02, -rimR * 0.56);
    wg.add(caliper);

    wheels.push(spin);
    return wg;
  };

  [
    { z: frontAxleZ, w: b.wheelWidthFront },
    { z: rearAxleZ, w: b.wheelWidthRear },
  ].forEach(({ z, w }) => {
    [-1, 1].forEach((side) => {
      const wheel = buildWheel(b.wheelRadius, w, side);
      wheel.position.set(side * (halfW - w * 0.44 + 0.015), b.wheelRadius, z);
      root.add(wheel);
    });
  });

  const setPaint = (swatch: PaintSwatch) => {
    paintMaterial.color.set(swatch.hex);
    paintMaterial.metalness = swatch.metalness;
    paintMaterial.roughness = swatch.roughness;
    paintMaterial.clearcoat = swatch.clearcoat;
    paintMaterial.needsUpdate = true;
  };

  const setCutawayHood = (open: boolean) => {
    if (b.engineBay === 'mid') {
      hoodPanel.visible = !open;
    } else {
      hoodPanel.rotation.x = open
        ? b.engineBay === 'front'
          ? -0.58
          : 0.58
        : b.engineBay === 'front'
          ? 0.08
          : -0.12;
      hoodPanel.position.y = bayY + (open ? 0.28 : 0.015);
    }
  };

  const updateEffects = (rpmNorm: number, flameIntensity: number, throttle: number, time: number) => {
    const isEv = car.layout === 'ev';
    const rock = isEv
      ? Math.sin(time * 20) * 0.0005 * (0.2 + throttle)
      : Math.sin(time * (18 + rpmNorm * 45)) * 0.0026 * (0.3 + throttle) +
        throttle * 0.0055 * (car.layout === 'flat6' ? 0.35 : 1.0);
    bodyGroup.rotation.z = rock;
    bodyGroup.position.y = isEv ? 0 : Math.sin(time * (32 + rpmNorm * 65)) * 0.0012 * (0.2 + rpmNorm);

    engineBayGlow.intensity = isEv ? 0 : throttle * 1.4 + rpmNorm * 0.9;

    exhaustFlames.forEach((f, idx) => {
      if (isEv) {
        (f.material as THREE.MeshBasicMaterial).opacity = 0;
        return;
      }
      const mat = f.material as THREE.MeshBasicMaterial;
      const flicker = 0.72 + Math.sin(time * 95 + idx * 1.7) * 0.28;
      const vis = flameIntensity * flicker;
      mat.opacity = Math.min(0.92, vis);
      f.scale.set(0.8 + vis * 0.5, 0.8 + vis * 0.5, 0.4 + vis * 1.25);
    });
  };

  return {
    root,
    bodyGroup,
    paintMaterial,
    wheels,
    hoodMesh: hoodPanel,
    engineBayGlow,
    exhaustTipWorldOffsets,
    exhaustFlames,
    setPaint,
    setCutawayHood,
    updateEffects,
  };
}
