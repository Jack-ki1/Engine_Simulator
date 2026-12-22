import * as THREE from 'three';

const NOISE_GLSL = `
varying vec3 vNP; uniform vec4 uN;
float h3(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

/**
 * Procedural 3D object-space grain, bump, roughness variation, and optional exhaust heat-bluing shader.
 * n = [scale, bump, roughnessVariation, colorVariation]
 */
export function mk(
  o: THREE.MeshPhysicalMaterialParameters,
  n: [number, number, number, number] = [40, 0.05, 0.1, 0.06],
  heat = false,
): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ ...o, side: THREE.DoubleSide });
  m.userData.n = n;
  if (heat) {
    m.defines = { ...(m.defines || {}), HEAT: '' };
  }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uN = { value: new THREE.Vector4(n[0], n[1], n[2], n[3]) };
    sh.vertexShader =
      'varying vec3 vNP;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n#ifdef USE_INSTANCING\n vNP=(instanceMatrix*vec4(transformed,1.0)).xyz;\n#else\n vNP=transformed;\n#endif',
      );
    sh.fragmentShader =
      NOISE_GLSL +
      sh.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        float nA=vn(vNP*uN.x), nB=vn(vNP*uN.x*2.7+7.3);
        #ifdef HEAT
          float hT=vn(vNP*1.6+2.0)*0.65+0.35*vn(vNP*5.0+4.0);
          vec3 hc=mix(vec3(0.60,0.42,0.20),vec3(0.36,0.17,0.52),smoothstep(0.28,0.48,hT));
          hc=mix(hc,vec3(0.10,0.24,0.62),smoothstep(0.50,0.72,hT));
          diffuseColor.rgb=mix(diffuseColor.rgb,hc,0.72);
        #endif
        diffuseColor.rgb*=(1.0+(nA*0.6+nB*0.4-0.5)*uN.w)*(0.90+0.2*vn(vNP*1.3+3.1));`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+(nB-0.5)*uN.z,0.05,1.0);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
        vec3 nd=vec3(vn(vNP*uN.x+11.1),vn(vNP*uN.x+23.7),vn(vNP*uN.x+37.9))-0.5;
        normal=normalize(normal+nd*uN.y);`,
        );
  };
  m.customProgramCacheKey = () => 'apex_mat_' + (heat ? 'h' : 'n');
  return m;
}

export function createProtoMatSet() {
  return {
    iron: () => mk({ color: 0x2f3032, metalness: 0.62, roughness: 0.8, envMapIntensity: 0.9 }, [70, 0.22, 0.25, 0.22]),
    ironDark: () => mk({ color: 0x2a2a2b, metalness: 0.7, roughness: 0.8, envMapIntensity: 0.8 }, [80, 0.24, 0.2, 0.25]),
    rust: () => mk({ color: 0x57423a, metalness: 0.5, roughness: 0.86, envMapIntensity: 0.8 }, [60, 0.2, 0.2, 0.4]),
    alu: () => mk({ color: 0xa9acaf, metalness: 0.9, roughness: 0.5, envMapIntensity: 1.0 }, [55, 0.09, 0.14, 0.07]),
    aluDark: () => mk({ color: 0x6f7377, metalness: 0.9, roughness: 0.5, envMapIntensity: 0.95 }, [55, 0.12, 0.2, 0.12]),
    aluMach: () => mk({ color: 0xcdd0d3, metalness: 1.0, roughness: 0.24, envMapIntensity: 1.1 }, [120, 0.012, 0.05, 0.03]),
    steel: () => mk({ color: 0xc9ccd0, metalness: 1.0, roughness: 0.2, envMapIntensity: 1.15 }, [140, 0.012, 0.08, 0.04]),
    forged: () => mk({ color: 0x8e9195, metalness: 1.0, roughness: 0.36, envMapIntensity: 1.05 }, [60, 0.048, 0.16, 0.1]),
    steelDark: () => mk({ color: 0x4b4e52, metalness: 1.0, roughness: 0.38, envMapIntensity: 1.0 }, [90, 0.032, 0.14, 0.1]),
    zinc: () => mk({ color: 0xb39a5c, metalness: 1.0, roughness: 0.34, envMapIntensity: 1.05 }, [90, 0.024, 0.12, 0.1]),
    heat: () => mk({ color: 0x77706a, metalness: 0.95, roughness: 0.36, envMapIntensity: 1.1 }, [45, 0.088, 0.2, 0.12], true),
    stainless: () => mk({ color: 0xa9a59c, metalness: 1.0, roughness: 0.3, envMapIntensity: 1.1 }, [30, 0.02, 0.2, 0.16]),
    rubber: () => mk({ color: 0x161616, metalness: 0.0, roughness: 0.86, envMapIntensity: 0.6 }, [90, 0.072, 0.1, 0.1]),
    belt: () => mk({ color: 0x1b1b1c, metalness: 0.0, roughness: 0.92, envMapIntensity: 0.5 }, [160, 0.12, 0.05, 0.12]),
    plastic: () => mk({ color: 0x1c1d1f, metalness: 0.0, roughness: 0.55, envMapIntensity: 0.8 }, [160, 0.088, 0.12, 0.06]),
    braid: () => mk({ color: 0x9a9da1, metalness: 0.95, roughness: 0.42, envMapIntensity: 1.0 }, [260, 0.36, 0.2, 0.35]),
    red: () => mk({ color: 0x640a06, metalness: 0.0, roughness: 0.7, envMapIntensity: 0.5 }, [210, 0.3, 0.12, 0.08]),
    ceramic: () => mk({ color: 0xe9e6de, metalness: 0.0, roughness: 0.3, envMapIntensity: 0.7 }, [60, 0.008, 0.05, 0.03]),
    gasket: () => mk({ color: 0x5b5f62, metalness: 0.8, roughness: 0.5, envMapIntensity: 0.8 }, [120, 0.08, 0.1, 0.1]),
    filter: () => mk({ color: 0xbfb9ab, metalness: 0.0, roughness: 0.95, envMapIntensity: 0.5 }, [200, 0.2, 0.05, 0.2]),
    core: () => mk({ color: 0x8f9396, metalness: 0.95, roughness: 0.5, envMapIntensity: 0.9 }, [80, 0.08, 0.2, 0.15]),
    copper: () => mk({ color: 0xb87342, metalness: 1.0, roughness: 0.28, envMapIntensity: 1.1 }, [90, 0.025, 0.12, 0.1]),
    orangeHV: () => mk({ color: 0xe05a00, metalness: 0.1, roughness: 0.42, envMapIntensity: 0.75 }, [140, 0.04, 0.08, 0.05]),
    gold: () => mk({ color: 0xc9a240, metalness: 1.0, roughness: 0.28, envMapIntensity: 1.15 }, [100, 0.02, 0.1, 0.08]),
    carbon: () => mk({ color: 0x1d2025, metalness: 0.35, roughness: 0.32, clearcoat: 0.65, envMapIntensity: 0.95 }, [220, 0.18, 0.1, 0.18]),
  };
}

/** Procedural photography studio PMREM softbox cube — gives bare metal and heat-blued turbos rich reflections */
export function makeStudioEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const sc = new THREE.Scene();
  sc.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(30, 18, 30),
      new THREE.MeshBasicMaterial({ color: 0x2c2b2a, side: THREE.BackSide }),
    ),
  );
  const panel = (
    w: number,
    h: number,
    pos: [number, number, number],
    intensity: number,
    tint = 1,
  ) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(intensity, intensity * tint, intensity * tint * tint),
        side: THREE.DoubleSide,
      }),
    );
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(0, 0, 0);
    sc.add(m);
  };
  panel(13, 7, [0, 8.6, 3], 2.6);          // overhead softbox
  panel(5, 10, [-13, 2, 5], 2.6, 0.985);   // key side
  panel(4, 9, [13, 3, -5], 1.2);           // fill side
  panel(16, 1.6, [0, 1, 14], 1.5);         // front strip
  panel(16, 1.2, [0, 4, -14], 1.0);        // rear strip
  panel(2.2, 2.2, [7, 8, 8], 6.0);         // specular hot spot
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshBasicMaterial({ color: 0x7d7972 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -8.9;
  sc.add(floor);

  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(sc, 0.03).texture;
  pm.dispose();
  return tex;
}

/** Shared material library used by carBuilder and UI helpers */
export class MaterialLibrary {
  readonly castIron: THREE.MeshPhysicalMaterial;
  readonly castAluminum: THREE.MeshPhysicalMaterial;
  readonly billetAluminum: THREE.MeshPhysicalMaterial;
  readonly machinedSteel: THREE.MeshPhysicalMaterial;
  readonly forgedSteel: THREE.MeshPhysicalMaterial;
  readonly darkSteel: THREE.MeshPhysicalMaterial;
  readonly chrome: THREE.MeshPhysicalMaterial;
  readonly brass: THREE.MeshPhysicalMaterial;
  readonly copper: THREE.MeshPhysicalMaterial;
  readonly rubber: THREE.MeshPhysicalMaterial;
  readonly siliconeBlue: THREE.MeshPhysicalMaterial;
  readonly matteBlack: THREE.MeshPhysicalMaterial;
  readonly carbon: THREE.MeshPhysicalMaterial;
  readonly ceramic: THREE.MeshPhysicalMaterial;
  readonly orangeHV: THREE.MeshPhysicalMaterial;
  readonly filterPleat: THREE.MeshPhysicalMaterial;
  readonly glass: THREE.MeshPhysicalMaterial;
  readonly headlightLens: THREE.MeshPhysicalMaterial;
  readonly headlightEmit: THREE.MeshStandardMaterial;
  readonly taillightEmit: THREE.MeshStandardMaterial;
  readonly brakeDisc: THREE.MeshPhysicalMaterial;
  readonly exhaustHeat: THREE.MeshPhysicalMaterial;
  readonly tire: THREE.MeshPhysicalMaterial;
  readonly rim: THREE.MeshPhysicalMaterial;
  private all: THREE.Material[] = [];

  constructor() {
    this.castIron = mk({ color: 0x2f3032, metalness: 0.62, roughness: 0.8, envMapIntensity: 0.9 }, [70, 0.22, 0.25, 0.22]);
    this.castAluminum = mk({ color: 0xa9acaf, metalness: 0.9, roughness: 0.5, envMapIntensity: 1.0 }, [55, 0.09, 0.14, 0.07]);
    this.billetAluminum = mk({ color: 0xcdd0d3, metalness: 1.0, roughness: 0.24, envMapIntensity: 1.1 }, [120, 0.012, 0.05, 0.03]);
    this.machinedSteel = mk({ color: 0xc9ccd0, metalness: 1.0, roughness: 0.2, envMapIntensity: 1.15 }, [140, 0.012, 0.08, 0.04]);
    this.forgedSteel = mk({ color: 0x8e9195, metalness: 1.0, roughness: 0.36, envMapIntensity: 1.05 }, [60, 0.048, 0.16, 0.1]);
    this.darkSteel = mk({ color: 0x4b4e52, metalness: 1.0, roughness: 0.38, envMapIntensity: 1.0 }, [90, 0.032, 0.14, 0.1]);
    this.chrome = new THREE.MeshPhysicalMaterial({ color: 0xf4f6f9, metalness: 1.0, roughness: 0.06, envMapIntensity: 1.3 });
    this.brass = mk({ color: 0xb39a5c, metalness: 1.0, roughness: 0.34, envMapIntensity: 1.05 }, [90, 0.024, 0.12, 0.1]);
    this.copper = mk({ color: 0xb87342, metalness: 1.0, roughness: 0.28, envMapIntensity: 1.1 }, [90, 0.025, 0.12, 0.1]);
    this.rubber = mk({ color: 0x161616, metalness: 0.0, roughness: 0.86, envMapIntensity: 0.6 }, [90, 0.072, 0.1, 0.1]);
    this.siliconeBlue = mk({ color: 0x1d4ed8, metalness: 0.05, roughness: 0.42 }, [120, 0.03, 0.08, 0.05]);
    this.matteBlack = mk({ color: 0x1b1d21, metalness: 0.08, roughness: 0.68, envMapIntensity: 0.65 }, [160, 0.07, 0.12, 0.06]);
    this.carbon = mk({ color: 0x1c1f24, metalness: 0.32, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.14, envMapIntensity: 1.0 }, [220, 0.16, 0.08, 0.15]);
    this.ceramic = mk({ color: 0xe9e6de, metalness: 0.0, roughness: 0.3 }, [60, 0.008, 0.05, 0.03]);
    this.orangeHV = mk({ color: 0xe05a00, metalness: 0.1, roughness: 0.42 }, [140, 0.04, 0.08, 0.05]);
    this.filterPleat = mk({ color: 0xbfb9ab, metalness: 0.0, roughness: 0.95 }, [200, 0.2, 0.05, 0.2]);
    this.exhaustHeat = mk({ color: 0x77706a, metalness: 0.95, roughness: 0.36, envMapIntensity: 1.1 }, [45, 0.088, 0.2, 0.12], true);

    this.glass = new THREE.MeshPhysicalMaterial({
      color: 0x0e141f,
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 1.35,
    });
    this.headlightLens = new THREE.MeshPhysicalMaterial({
      color: 0xdce6f5,
      metalness: 0.1,
      roughness: 0.05,
      transparent: true,
      opacity: 0.48,
      clearcoat: 1.0,
      depthWrite: false,
    });
    this.headlightEmit = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe8f2ff,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    this.taillightEmit = new THREE.MeshStandardMaterial({
      color: 0xff2218,
      emissive: 0xd91810,
      emissiveIntensity: 2.4,
      roughness: 0.2,
    });
    this.brakeDisc = mk({ color: 0x8d929b, metalness: 0.96, roughness: 0.34, envMapIntensity: 1.05 }, [160, 0.08, 0.14, 0.12]);
    this.tire = mk({ color: 0x16171a, metalness: 0.0, roughness: 0.88, envMapIntensity: 0.5 }, [140, 0.09, 0.08, 0.08]);
    this.rim = new THREE.MeshPhysicalMaterial({
      color: 0xb8bec7,
      metalness: 0.94,
      roughness: 0.22,
      clearcoat: 0.5,
      envMapIntensity: 1.2,
    });

    this.all = [
      this.castIron,
      this.castAluminum,
      this.billetAluminum,
      this.machinedSteel,
      this.forgedSteel,
      this.darkSteel,
      this.chrome,
      this.brass,
      this.copper,
      this.rubber,
      this.siliconeBlue,
      this.matteBlack,
      this.carbon,
      this.ceramic,
      this.orangeHV,
      this.filterPleat,
      this.glass,
      this.headlightLens,
      this.headlightEmit,
      this.taillightEmit,
      this.brakeDisc,
      this.exhaustHeat,
      this.tire,
      this.rim,
    ];
  }

  getSharedSet(): Set<THREE.Material> {
    return new Set(this.all);
  }

  dispose(): void {
    for (const m of this.all) m.dispose();
  }
}
