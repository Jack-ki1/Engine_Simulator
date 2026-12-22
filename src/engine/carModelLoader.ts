import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { CarSpec, PaintSwatch } from '../data/cars';
import type { CarRig } from './carBuilder';
import type { MaterialLibrary } from './materials';

export interface CarModelAttribution {
  modelName: string;
  author: string;
  license: string;
  source: string;
}

const MODEL_MAP: Partial<
  Record<
    CarSpec['id'],
    {
      url: string;
      /** Optional companion GLB URLs merged into the same scene root (e.g. separate wheel mesh) */
      extraUrls?: string[];
      paintMatNames: string[];
      glassMatNames: string[];
      /** Manual yaw override in radians when wheel node names are absent */
      rotYOverride?: number;
      attribution: CarModelAttribution;
    }
  >
> = {
  r34: {
    url: '/assets/models/r34.glb',
    paintMatNames: ['paint-0'],
    glassMatNames: ['glass-0', 'glass-1'],
    attribution: {
      modelName: 'Nissan Skyline GT-R R34',
      author: 'Lexyc16 (Sketchfab)',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com/3d-models/nissan-skyline-gtr-r34-ff8fb2251dfa4bb9979e7022c5a6666c',
    },
  },
  jza80: {
    url: '/assets/models/hayate_gt.glb',
    paintMatNames: ['paint'],
    glassMatNames: ['glass'],
    attribution: {
      modelName: 'Hayate GT Coupe (JDM GT Chassis)',
      author: 'Open-Grid / Sketchfab Community',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com',
    },
  },
  r35: {
    url: '/assets/models/r35.glb',
    paintMatNames: ['bodycolor'],
    glassMatNames: ['マテリアル.037', 'マテリアル.653'],
    rotYOverride: Math.PI / 2,
    attribution: {
      modelName: 'Nissan GT-R R35',
      author: 'Community GLB (nissan-gtr-threejs)',
      license: 'Open Source Showcase',
      source: 'https://github.com/SankalpJaiswal07/nissan-gtr-threejs',
    },
  },
  dc5: {
    url: '/assets/models/s15.glb',
    paintMatNames: ['paint-0'],
    glassMatNames: ['glass-0', 'glass-1'],
    attribution: {
      modelName: 'JDM Sports Coupe Chassis',
      author: 'Community GLB (Sketchfab)',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com',
    },
  },
  fd3s: {
    url: '/assets/models/rx7_main.glb',
    extraUrls: ['/assets/models/rx7_wheels.glb'],
    paintMatNames: ['CARSKIN_SKIN1.001'],
    glassMatNames: ['GLASS'],
    attribution: {
      modelName: 'Mazda RX-7 (FD3S) Spirit/Type R',
      author: 'Community GLB',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com',
    },
  },
  '992': {
    url: '/assets/models/carrera.glb',
    paintMatNames: ['paint-0'],
    glassMatNames: ['glass', 'glass-1', 'glass-2'],
    attribution: {
      modelName: 'Porsche 911 Carrera 4S (992)',
      author: 'Lionsharp Studios (Sketchfab)',
      license: 'CC BY-SA 4.0',
      source: 'https://sketchfab.com/3d-models/free-porsche-911-carrera-4s-d01b254483794de3819786d93e0e1ebf',
    },
  },
  '296': {
    url: '/assets/models/ferrari.glb',
    paintMatNames: ['Body_Color'],
    glassMatNames: ['Glass_Gray'],
    attribution: {
      modelName: 'Ferrari 458 Italia (Three.js Reference GLB)',
      author: 'mrdoob / three.js contributors',
      license: 'MIT',
      source: 'https://github.com/mrdoob/three.js',
    },
  },
  temerario: {
    url: '/assets/models/centenario.glb',
    paintMatNames: ['paint-0'],
    glassMatNames: ['glass-0', 'glass-1', 'glass-2'],
    attribution: {
      modelName: 'Lamborghini Centenario LP 770-4',
      author: 'SDC (Sketchfab)',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com/3d-models/lamborghini-centenario-lp-770-4-d679af35b5694301a185c7454a700c73',
    },
  },
  grgt: {
    url: '/assets/models/strix_gt.glb',
    paintMatNames: ['paint'],
    glassMatNames: ['glass'],
    attribution: {
      modelName: 'Strix GT Endurance Coupe',
      author: 'Open-Grid / Sketchfab Community',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com',
    },
  },
  v4: {
    url: '/assets/models/kaze_ryujin.glb',
    paintMatNames: ['paint'],
    glassMatNames: ['glass'],
    attribution: {
      modelName: 'Kaze Ryujin Sports Prototype Coupe',
      author: 'Open-Grid / Sketchfab Community',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com',
    },
  },
  v6: {
    url: '/assets/models/valenza_fiamma.glb',
    paintMatNames: ['paint'],
    glassMatNames: ['7A_Glass_mqm_lunas_de_coche', '7B_Glass_Darkened_mqm'],
    attribution: {
      modelName: 'Valenza Fiamma Mid-Engine Coupe',
      author: 'Open-Grid / Sketchfab Community',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com',
    },
  },
  v8: {
    url: '/assets/models/hellhound_v8.glb',
    paintMatNames: ['Carosserie'],
    glassMatNames: ['Glace'],
    attribution: {
      modelName: 'Hellhound V8 Muscle Coupe',
      author: 'Open-Grid / Sketchfab Community',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com',
    },
  },
  v12: {
    url: '/assets/models/basilisk_v12.glb',
    paintMatNames: ['paint'],
    glassMatNames: ['glass'],
    attribution: {
      modelName: 'Basilisk V12 Flagship Hypercar',
      author: 'Open-Grid / Sketchfab Community',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com',
    },
  },
  ev: {
    url: '/assets/models/tesla_m3.glb',
    paintMatNames: ['primary.003', 'primary.005', 'primary.006', 'primary.007'],
    glassMatNames: ['glass.002', 'glass.003'],
    attribution: {
      modelName: 'Tesla Model 3 Performance',
      author: 'Community GLB (Sketchfab)',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com',
    },
  },
  na458: {
    url: '/assets/models/ferrari.glb',
    paintMatNames: ['Body_Color'],
    glassMatNames: ['Glass_Gray'],
    attribution: {
      modelName: 'Ferrari 458 Italia (Three.js Reference GLB)',
      author: 'mrdoob / three.js contributors',
      license: 'MIT',
      source: 'https://github.com/mrdoob/three.js',
    },
  },
  f1_2026: {
    url: '/assets/models/f1_2026.glb',
    paintMatNames: ['Nose & chassis finish', 'Front wing finish'],
    glassMatNames: [],
    attribution: {
      modelName: 'FIA 2026 Formula 1 Concept Car',
      author: 'Open-Grid / Sketchfab Community',
      license: 'CC BY 4.0',
      source: 'https://sketchfab.com',
    },
  },
  corolla: {
    url: '/assets/models/saloon_2023.glb',
    paintMatNames: ['CarPaint'],
    glassMatNames: ['PaletteMaterial002', 'PaletteMaterial011'],
    attribution: {
      modelName: '2023 4-Door Family Saloon Chassis (Chery Arrizo 8 proxy for Corolla E210)',
      author: 'Sketchfab Community (via ahnuchen/auto-atlas)',
      license: 'CC BY 4.0',
      source: 'https://github.com/ahnuchen/auto-atlas',
    },
  },
};

export function hasRealCarModel(carId: CarSpec['id']): boolean {
  return Boolean(MODEL_MAP[carId]);
}

export function getCarModelAttribution(carId: CarSpec['id']): CarModelAttribution | null {
  return MODEL_MAP[carId]?.attribution ?? null;
}

let sharedDraco: DRACOLoader | null = null;
let sharedLoader: GLTFLoader | null = null;
const rawSceneCache = new Map<string, Promise<THREE.Group>>();

function getLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedDraco = new DRACOLoader();
    sharedDraco.setDecoderPath('/draco/');
    sharedLoader = new GLTFLoader();
    sharedLoader.setDRACOLoader(sharedDraco);
    sharedLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedLoader;
}

function loadRawGltf(url: string): Promise<THREE.Group> {
  const existing = rawSceneCache.get(url);
  if (existing) return existing;
  const p = new Promise<THREE.Group>((resolve, reject) => {
    getLoader().load(
      url,
      (gltf) => resolve(gltf.scene),
      undefined,
      (err) => {
        rawSceneCache.delete(url);
        reject(err);
      },
    );
  });
  rawSceneCache.set(url, p);
  return p;
}

function getNamedBoundsCenter(root: THREE.Object3D, pattern: RegExp): THREE.Vector3 | null {
  const box = new THREE.Box3();
  let found = false;
  root.traverse((obj) => {
    if (pattern.test(obj.name)) {
      const b = new THREE.Box3().setFromObject(obj);
      if (!b.isEmpty()) {
        box.union(b);
        found = true;
      }
    }
  });
  return found ? box.getCenter(new THREE.Vector3()) : null;
}

function makePhysicalPaint(swatch: PaintSwatch): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(swatch.hex),
    metalness: swatch.metalness,
    roughness: Math.min(swatch.roughness, 0.24),
    clearcoat: Math.max(swatch.clearcoat, 0.92),
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.38,
  });
}

function makeGlassMaterial(isOuter = true): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(isOuter ? '#0e141c' : '#18202c'),
    metalness: 0.15,
    roughness: 0.05,
    transparent: true,
    opacity: isOuter ? 0.56 : 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
    envMapIntensity: 1.5,
  });
}

/**
 * Loads a real GLB car model, normalizes orientation (+Z forward), grounds tires
 * flush at y = 0, matches real-world length, upgrades PBR paint/glass/metals,
 * and returns a full CarRig compatible with SceneController.
 */
export async function loadRealCarRig(car: CarSpec, lib: MaterialLibrary): Promise<CarRig | null> {
  const meta = MODEL_MAP[car.id];
  if (!meta) return null;

  const template = await loadRawGltf(meta.url);
  const cloned = template.clone(true);
  if (meta.extraUrls?.length) {
    for (const extraUrl of meta.extraUrls) {
      try {
        const extra = await loadRawGltf(extraUrl);
        cloned.add(extra.clone(true));
      } catch {
        // Continue with primary chassis if companion asset fails
      }
    }
  }

  const root = new THREE.Group();
  root.name = `real_car_${car.id}`;
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const modelWrap = new THREE.Group();
  bodyGroup.add(modelWrap);
  modelWrap.add(cloned);

  // Clone & upgrade materials safely (so cached template is never mutated)
  const b = car.body;
  const defaultSwatch = b.swatches[b.defaultPaintIndex] ?? b.swatches[0];
  const paintMaterial = makePhysicalPaint(defaultSwatch);
  const paintSet = new Set(meta.paintMatNames.map((n) => n.toLowerCase()));
  const glassSet = new Set(meta.glassMatNames.map((n) => n.toLowerCase()));
  const glassMatOuter = makeGlassMaterial(true);
  const glassMatLight = makeGlassMaterial(false);
  const wheels: THREE.Object3D[] = [];
  const clonedMats = new Set<THREE.Material>();

  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const nextMats = origMats.map((m) => {
      if (!m) return m;
      const nm = (m.name || '').trim().toLowerCase();

      if (paintSet.has(nm)) {
        return paintMaterial;
      }
      if (glassSet.has(nm)) {
        return nm.includes('2') ? glassMatLight : glassMatOuter;
      }

      const clonedMat = m.clone() as THREE.MeshStandardMaterial;
      clonedMats.add(clonedMat);

      // Enhance Ferrari legacy materials (exported with flat m=0.2 r=0.8)
      if (car.id === '296' || car.id === 'na458') {
        if (nm === 'metal_chrome') {
          clonedMat.metalness = 1.0;
          clonedMat.roughness = 0.08;
          clonedMat.envMapIntensity = 1.6;
        } else if (nm === 'metal_gray') {
          clonedMat.metalness = 0.9;
          clonedMat.roughness = 0.22;
          clonedMat.envMapIntensity = 1.35;
        } else if (nm === 'tires') {
          clonedMat.metalness = 0.04;
          clonedMat.roughness = 0.86;
          clonedMat.color.setHex(0x16181c);
        } else if (nm === 'taillight_glass') {
          clonedMat.color.setHex(0xdd1111);
          clonedMat.emissive.setHex(0x990808);
          clonedMat.emissiveIntensity = 1.25;
          clonedMat.roughness = 0.12;
          clonedMat.metalness = 0.1;
          clonedMat.transparent = false;
          clonedMat.opacity = 1;
        } else if (nm === 'projector_glass') {
          clonedMat.color.setHex(0xf4f8ff);
          clonedMat.emissive.setHex(0xfff6e0);
          clonedMat.emissiveIntensity = 0.9;
          clonedMat.roughness = 0.08;
          clonedMat.transparent = false;
        } else if (nm === 'carbon_fiber') {
          clonedMat.roughness = 0.26;
          clonedMat.metalness = 0.45;
          clonedMat.envMapIntensity = 1.2;
        } else if (nm === 'interior_dark' || nm === 'leather' || nm === 'carpet') {
          clonedMat.roughness = 0.78;
          clonedMat.metalness = 0.05;
        } else if (nm === 'leather_red') {
          clonedMat.roughness = 0.62;
          clonedMat.metalness = 0.05;
        }
      }

      // Enhance shared caliper, brake disc, light, and tire materials across GLBs
      if (nm.includes('caliper')) {
        clonedMat.color.set(b.caliperColor);
        clonedMat.metalness = 0.48;
        clonedMat.roughness = 0.26;
      } else if (nm.includes('brake') || nm.includes('rotor')) {
        clonedMat.metalness = 0.86;
        clonedMat.roughness = 0.34;
      } else if (nm === 'ligt_red') {
        clonedMat.emissive.setHex(0xcc1111);
        clonedMat.emissiveIntensity = 1.4;
      } else if (nm === 'ligt_blc') {
        clonedMat.emissive.setHex(0xffffff);
        clonedMat.emissiveIntensity = 1.1;
      } else if (nm.includes('pneu') || nm.includes('rubber') || nm === 'tire') {
        clonedMat.metalness = 0.04;
        clonedMat.roughness = 0.86;
      } else if (nm.includes('carbon') || nm === 'crbn_jante') {
        clonedMat.roughness = Math.min(clonedMat.roughness, 0.32);
        clonedMat.envMapIntensity = 1.25;
      } else if (nm === 'chrome' || nm === 'silver' || nm === 'miror') {
        clonedMat.metalness = 0.96;
        clonedMat.roughness = 0.14;
        clonedMat.envMapIntensity = 1.5;
      }

      if ('envMapIntensity' in clonedMat) {
        clonedMat.envMapIntensity = Math.max(clonedMat.envMapIntensity || 1, 1.05);
      }
      return clonedMat;
    });

    mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];

    // Collect wheel sub-objects if distinctly named (optional spinning later)
    if (/wheel[-_](fl|fr|rl|rr)/i.test(mesh.name)) {
      wheels.push(mesh);
    }
  });

  // Orient length along Z axis, then front along +Z
  modelWrap.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(modelWrap);
  const rawSize = rawBox.getSize(new THREE.Vector3());

  if (typeof meta.rotYOverride === 'number') {
    modelWrap.rotation.y = meta.rotYOverride;
  } else if (rawSize.x > rawSize.z * 1.15) {
    modelWrap.rotation.y = Math.PI / 2;
  }

  modelWrap.updateMatrixWorld(true);
  // Check front vs rear wheel or headlight/taillight alignment so front always faces +Z
  const fl = getNamedBoundsCenter(modelWrap, /wheel[-_]fl|rim[-_]fl/i);
  const rl = getNamedBoundsCenter(modelWrap, /wheel[-_]rl|rim[-_]rl/i);
  const head = getNamedBoundsCenter(modelWrap, /qiandadeng|headlight/i);
  const tail = getNamedBoundsCenter(modelWrap, /weideng|taillight/i);
  if (fl && rl) {
    if (fl.z < rl.z) {
      modelWrap.rotation.y += Math.PI;
    }
  } else if (head && tail) {
    if (head.z < tail.z) {
      modelWrap.rotation.y += Math.PI;
    }
  } else if (car.id === 'r35') {
    // R35 model faces -X in source space -> verify against headlight/rear glow center if needed
    modelWrap.updateMatrixWorld(true);
    const boxCheck = new THREE.Box3().setFromObject(modelWrap);
    // Keep R35 orientation facing +Z (front nose slightly lower than rear wing/tail)
    const sizeCheck = boxCheck.getSize(new THREE.Vector3());
    if (sizeCheck.x > sizeCheck.z) {
      modelWrap.rotation.y += Math.PI / 2;
    }
  }

  // Scale cleanly to exact real-world length (car.body.length) and ground bottom center at (0, 0, 0)
  modelWrap.updateMatrixWorld(true);
  const orientedBox = new THREE.Box3().setFromObject(modelWrap);
  const orientedSize = orientedBox.getSize(new THREE.Vector3());
  const targetLen = b.length;
  const scale = targetLen / Math.max(0.01, orientedSize.z);
  modelWrap.scale.setScalar(scale);

  modelWrap.updateMatrixWorld(true);
  const finalBox = new THREE.Box3().setFromObject(modelWrap);
  const finalCenter = finalBox.getCenter(new THREE.Vector3());
  modelWrap.position.x -= finalCenter.x;
  modelWrap.position.z -= finalCenter.z;
  modelWrap.position.y -= finalBox.min.y;

  // Measure normalized rear/bay coordinates for exhaust flames & glow light
  const halfL = b.length / 2;
  const halfW = b.width / 2;
  const rearZ = -halfL;
  const floorY = b.rideHeight;
  const exY =
    b.exhaustLayout === 'center-high'
      ? floorY + 0.44
      : b.exhaustLayout === 'center-twin'
        ? floorY + 0.36
        : floorY + 0.16;

  const exhaustOffsetsX: number[] =
    b.exhaustLayout === 'single'
      ? [halfW * 0.38]
      : b.exhaustLayout === 'dual'
        ? [-halfW * 0.46, halfW * 0.46]
        : b.exhaustLayout === 'quad'
          ? [-halfW * 0.5, -halfW * 0.36, halfW * 0.36, halfW * 0.5]
          : [-0.11, 0.11];

  const exhaustTipWorldOffsets: THREE.Vector3[] = [];
  const exhaustFlames: THREE.Mesh[] = [];
  exhaustOffsetsX.forEach((ex) => {
    const tipR = b.exhaustLayout === 'single' ? 0.052 : 0.04;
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
    flame.position.set(ex, exY, rearZ - 0.02);
    bodyGroup.add(flame);
    exhaustFlames.push(flame);
    exhaustTipWorldOffsets.push(new THREE.Vector3(ex, exY, rearZ - 0.05));
  });

  // Underglow / engine bay glow light
  const engineBayGlow = new THREE.PointLight(0xff6b2c, 0.0, 2.4, 2);
  const bayZ = b.engineBay === 'front' ? halfL * 0.48 : b.engineBay === 'mid' ? -halfL * 0.28 : -halfL * 0.58;
  engineBayGlow.position.set(0, 0.68, bayZ);
  bodyGroup.add(engineBayGlow);

  // Subtle studio ground contact highlight kept strictly in SceneController; no duplicate wheels/floor needed.
  void lib;

  const setPaint = (swatch: PaintSwatch) => {
    paintMaterial.color.set(swatch.hex);
    paintMaterial.metalness = swatch.metalness;
    paintMaterial.roughness = Math.min(swatch.roughness, 0.24);
    paintMaterial.clearcoat = Math.max(swatch.clearcoat, 0.92);
    paintMaterial.needsUpdate = true;
  };

  const setCutawayHood = (_open: boolean) => {
    // Real exterior GLB meshes are watertight; hood cutaway subtly increases engine-bay glow
    engineBayGlow.intensity = _open ? 1.8 : 0.0;
  };

  const updateEffects = (rpmNorm: number, flameIntensity: number, throttle: number, time: number) => {
    const isEv = car.layout === 'ev';
    // Authentic subtle engine-torque body rock & chassis vibration (minimal for EV)
    const rock = isEv
      ? Math.sin(time * 22) * 0.0005 * (0.2 + throttle)
      : Math.sin(time * (18 + rpmNorm * 44)) * 0.0022 * (0.25 + throttle) +
        throttle * 0.0042 * (car.layout === 'flat6' ? 0.35 : 1.0);
    bodyGroup.rotation.z = rock;
    bodyGroup.position.y = isEv ? 0 : Math.sin(time * (32 + rpmNorm * 62)) * 0.001 * (0.2 + rpmNorm);

    engineBayGlow.intensity = isEv ? 0 : throttle * 0.9 + rpmNorm * 0.5;

    exhaustFlames.forEach((f, idx) => {
      if (isEv) {
        (f.material as THREE.MeshBasicMaterial).opacity = 0;
        return;
      }
      const mat = f.material as THREE.MeshBasicMaterial;
      const flicker = 0.72 + Math.sin(time * 95 + idx * 1.7) * 0.28;
      const vis = flameIntensity * flicker;
      mat.opacity = Math.min(0.92, vis);
      f.scale.set(0.8 + vis * 0.55, 0.8 + vis * 0.55, 0.45 + vis * 1.3);
    });
  };

  // Prevent unused lint warning while keeping reference if needed
  void clonedMats;

  return {
    root,
    bodyGroup,
    paintMaterial,
    wheels,
    hoodMesh: null,
    engineBayGlow,
    exhaustTipWorldOffsets,
    exhaustFlames,
    setPaint,
    setCutawayHood,
    updateEffects,
  };
}
