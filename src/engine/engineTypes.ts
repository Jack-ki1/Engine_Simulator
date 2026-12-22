import type * as THREE from 'three';

export interface PartRecord {
  id: string;
  name: string;
  assembly: string;
  description: string;
  spec: string;
  object: THREE.Object3D;
}

export interface LabelAnchor {
  id: string;
  label: string;
  sub: string;
  assembly: string;
  object: THREE.Object3D;
  offset: THREE.Vector3;
}

export interface AirflowCurves {
  intake: THREE.CatmullRomCurve3[];
  exhaust: THREE.CatmullRomCurve3[];
}

export interface EngineRig {
  root: THREE.Group;
  centerOffset: THREE.Vector3;
  parts: PartRecord[];
  labels: LabelAnchor[];
  airflow: AirflowCurves;
  /** Optional thermal meshes brightened by exhaust glow */
  setExplode(amount: number): void;
  setCutaway(enabled: boolean): void;
  setAssemblyVisibility(vis: Record<string, boolean>): void;
  updatePose(
    crankDeg: number,
    cylCombustion: number[],
    turboSpool: number,
    heatGlow: number,
    throttle: number,
    shake: number,
    paused: boolean,
    dt: number,
    turboAng: number,
  ): void;
}
