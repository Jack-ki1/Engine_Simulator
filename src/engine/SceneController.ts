import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CarSpec, PaintSwatch, ThemeMode } from '../data/cars';
import { buildCar, type CarRig } from './carBuilder';
import { hasRealCarModel, loadRealCarRig } from './carModelLoader';
import { buildEngine, type EngineRig, type PartRecord } from './engineBuilder';
import { disposeObjectTree } from './geometryKit';
import { makeStudioEnv, MaterialLibrary } from './materials';
import type { SimulationState } from './simulation';

export type ViewMode = 'engine' | 'car';

export interface ProjectedLabel {
  id: string;
  label: string;
  sub: string;
  assembly: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface SceneCallbacks {
  onSelectPart: (part: PartRecord | null) => void;
  onLabelsUpdate: (labels: ProjectedLabel[]) => void;
  onContextLost?: () => void;
}

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software|warp|subzero/i.test(renderer);
  } catch {
    return false;
  }
}

export class SceneController {
  readonly container: HTMLElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly lib: MaterialLibrary;
  readonly isSoftwareGl: boolean;

  private envTex: THREE.Texture;
  private stageGroup = new THREE.Group();
  private engineHolder = new THREE.Group();
  private carHolder = new THREE.Group();
  private groundMesh: THREE.Mesh;
  private ringMesh: THREE.Mesh;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;

  private engineRig: EngineRig | null = null;
  private carRig: CarRig | null = null;
  private carRigIsGltf = false;
  private carLoadToken = 0;
  private currentPaint: PaintSwatch | null = null;
  private currentCar: CarSpec | null = null;
  private viewMode: ViewMode = 'engine';
  private showLabels = false;
  private showAirflow = true;
  private cutaway = false;
  private hoodOpen = false;
  private assemblyVis: Record<string, boolean> = {};
  private autoRotate = false;

  // Airflow particle system
  private flowPoints: THREE.Points;
  private flowPositions: Float32Array;
  private flowColors: Float32Array;
  private flowSeeds: Float32Array;
  private readonly flowCount = 140;

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };

  // Smooth camera goal transitions
  private camGoalPos = new THREE.Vector3(2.3, 1.32, 2.5);
  private camGoalTarget = new THREE.Vector3(0, 0.52, 0);
  private camTransitioning = false;

  // Scratch vectors
  private _proj = new THREE.Vector3();
  private _flowPt = new THREE.Vector3();
  private _labelTick = 0;

  private callbacks: SceneCallbacks;
  private resizeObserver: ResizeObserver;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    // Detect software GL before configuring heavy renderer flags
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    this.isSoftwareGl = probeGl ? detectSoftwareGl(probeGl) : false;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    this.scene = new THREE.Scene();

    // Environment reflections via procedural photography studio softbox PMREM
    this.envTex = makeStudioEnv(this.renderer);
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.95;

    // Camera & damped OrbitControls
    const aspect = (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600);
    this.camera = new THREE.PerspectiveCamera(36, aspect, 0.08, 60);
    this.camera.position.copy(this.camGoalPos);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.minDistance = 0.9;
    this.controls.maxDistance = 11.5;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.target.copy(this.camGoalTarget);
    this.controls.addEventListener('start', () => {
      this.camTransitioning = false;
    });

    // Studio 3-point + hemisphere lighting
    this.hemiLight = new THREE.HemisphereLight(0xf6f8fc, 0x8a92a6, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff9f0, 2.2);
    this.keyLight.position.set(4.5, 6.2, 4.8);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(2048, 2048);
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 22;
      const d = 4.2;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0004;
      this.keyLight.shadow.normalBias = 0.025;
      this.keyLight.shadow.radius = 3;
    }
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xd6e4ff, 0.95);
    this.fillLight.position.set(-5.2, 2.8, 3.0);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xeef3ff, 1.35);
    this.rimLight.position.set(-1.5, 4.2, -5.8);
    this.scene.add(this.rimLight);

    // Seamless shadow-catcher floor so the studio backdrop color shines cleanly across the entire stage
    this.scene.add(this.stageGroup);
    const groundGeo = new THREE.CircleGeometry(9.0, 64);
    groundGeo.rotateX(-Math.PI / 2);
    this.groundMesh = new THREE.Mesh(
      groundGeo,
      new THREE.ShadowMaterial({
        color: 0x000000,
        opacity: 0.28,
      }),
    );
    this.groundMesh.receiveShadow = true;
    this.stageGroup.add(this.groundMesh);

    const ringGeo = new THREE.RingGeometry(1.55, 1.585, 96);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x6b7280,
        transparent: true,
        opacity: 0.22,
      }),
    );
    this.ringMesh.position.y = 0.004;
    this.stageGroup.add(this.ringMesh);

    // Soft radial contact shadow decal right below subject
    const shadowTexCanvas = document.createElement('canvas');
    shadowTexCanvas.width = 256;
    shadowTexCanvas.height = 256;
    const sctx = shadowTexCanvas.getContext('2d')!;
    const grad = sctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    grad.addColorStop(0, 'rgba(10,14,24,0.42)');
    grad.addColorStop(0.55, 'rgba(10,14,24,0.16)');
    grad.addColorStop(1, 'rgba(10,14,24,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(shadowTexCanvas);
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      }),
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.002;
    shadowPlane.name = 'contact_shadow';
    this.stageGroup.add(shadowPlane);

    // Shared materials library
    this.lib = new MaterialLibrary();

    // Subject holders
    this.scene.add(this.engineHolder);
    this.scene.add(this.carHolder);
    this.carHolder.visible = false;

    // Airflow & exhaust particle system inside engine view
    this.flowPositions = new Float32Array(this.flowCount * 3);
    this.flowColors = new Float32Array(this.flowCount * 3);
    this.flowSeeds = new Float32Array(this.flowCount);
    for (let i = 0; i < this.flowCount; i++) {
      this.flowSeeds[i] = Math.random();
      this.flowPositions[i * 3 + 1] = -10;
    }
    const flowGeo = new THREE.BufferGeometry();
    flowGeo.setAttribute('position', new THREE.BufferAttribute(this.flowPositions, 3));
    flowGeo.setAttribute('color', new THREE.BufferAttribute(this.flowColors, 3));
    const flowMat = new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.flowPoints = new THREE.Points(flowGeo, flowMat);
    this.flowPoints.frustumCulled = false;
    this.engineHolder.add(this.flowPoints);

    // Pointer listeners for part picking
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);

    // Resize observer
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.viewMode !== 'engine' || !this.engineRig) return;
    if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 6) {
      return; // User was dragging camera
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.engineRig.root.children, true);
    for (const hit of hits) {
      const partId = hit.object.userData?.partId as string | undefined;
      if (partId) {
        const part = this.engineRig.parts.find((p) => p.id === partId) ?? null;
        if (part && part.object.visible) {
          this.callbacks.onSelectPart(part);
          return;
        }
      }
    }
    this.callbacks.onSelectPart(null);
  };

  handleResize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setTheme(mode: ThemeMode, bgHex = '#7f8a98'): void {
    const gm = this.groundMesh.material as THREE.ShadowMaterial;
    const rm = this.ringMesh.material as THREE.MeshBasicMaterial;
    if (mode === 'dark') {
      gm.color.setHex(0x000000);
      gm.opacity = 0.45;
      rm.color.setHex(0x94a3b8);
      rm.opacity = 0.16;
      this.hemiLight.color.setHex(0xdbe4ff);
      this.hemiLight.groundColor.setHex(0x1b2030);
      this.scene.environmentIntensity = 0.92;
      this.keyLight.intensity = 2.25;
    } else if (mode === 'light') {
      gm.color.setHex(0x1f2937);
      gm.opacity = 0.18;
      rm.color.setHex(0x475569);
      rm.opacity = 0.18;
      this.hemiLight.color.setHex(0xf9fafc);
      this.hemiLight.groundColor.setHex(0x9ca3af);
      this.scene.environmentIntensity = 0.88;
      this.keyLight.intensity = 2.15;
    } else {
      // Single-color per-car studio cyclorama — transparent shadow catcher preserves exact rich hue!
      const tint = new THREE.Color(bgHex);
      const lum = 0.2126 * tint.r + 0.7152 * tint.g + 0.0722 * tint.b;
      gm.color.setHex(0x090d16);
      gm.opacity = lum > 0.45 ? 0.24 : 0.36;
      rm.color.set(lum > 0.45 ? '#1e293b' : '#f1f5f9');
      rm.opacity = lum > 0.45 ? 0.18 : 0.22;
      this.hemiLight.color.copy(tint).lerp(new THREE.Color('#ffffff'), 0.78);
      this.hemiLight.groundColor.copy(tint).multiplyScalar(0.5);
      this.scene.environmentIntensity = lum > 0.45 ? 0.92 : 1.05;
      this.keyLight.intensity = lum > 0.45 ? 2.15 : 2.4;
    }
  }

  setDarkTheme(dark: boolean): void {
    this.setTheme(dark ? 'dark' : 'light');
  }

  private releaseCarRig(): void {
    if (!this.carRig) return;
    this.carHolder.remove(this.carRig.root);
    if (!this.carRigIsGltf) {
      disposeObjectTree(this.carRig.root, this.lib.getSharedSet());
    } else {
      // Only dispose our own cloned paintMaterial & flame materials/geometries; keep cached GLB buffers intact
      this.carRig.paintMaterial.dispose();
      this.carRig.exhaustFlames.forEach((f) => {
        f.geometry.dispose();
        (f.material as THREE.Material).dispose();
      });
    }
    this.carRig = null;
    this.carRigIsGltf = false;
  }

  loadCar(car: CarSpec, resetCamera = false): PartRecord[] {
    const token = ++this.carLoadToken;

    // Dispose old engine & car subtrees cleanly
    if (this.engineRig) {
      this.engineHolder.remove(this.engineRig.root);
      disposeObjectTree(this.engineRig.root);
      this.engineRig = null;
    }
    this.releaseCarRig();

    this.currentCar = car;
    this.currentPaint = car.body.swatches[car.body.defaultPaintIndex] ?? car.body.swatches[0];
    this.engineRig = buildEngine(car);
    this.engineRig.setCutaway(this.cutaway);
    this.engineRig.setAssemblyVisibility(this.assemblyVis);
    this.engineHolder.add(this.engineRig.root);

    // Mount immediate high-detail procedural car immediately, then seamlessly swap in real GLB if available
    this.carRig = buildCar(car, this.lib);
    this.carRigIsGltf = false;
    this.carRig.setCutawayHood(this.hoodOpen);
    this.carHolder.add(this.carRig.root);

    if (hasRealCarModel(car.id)) {
      loadRealCarRig(car, this.lib)
        .then((realRig) => {
          if (!realRig || this.disposed || token !== this.carLoadToken) return;
          this.releaseCarRig();
          this.carRig = realRig;
          this.carRigIsGltf = true;
          if (this.currentPaint) this.carRig.setPaint(this.currentPaint);
          this.carRig.setCutawayHood(this.hoodOpen);
          this.carHolder.add(this.carRig.root);
        })
        .catch(() => {
          // Keep procedural car rig gracefully on any decode/network error
        });
    }

    // Resize contact shadow & turntable ring for mode
    this.updateStageScale();
    if (resetCamera) this.resetCamera();
    return this.engineRig.parts;
  }

  setViewMode(mode: ViewMode): void {
    this.viewMode = mode;
    this.engineHolder.visible = mode === 'engine';
    this.carHolder.visible = mode === 'car';
    this.updateStageScale();
    this.resetCamera();
    if (mode === 'car') {
      this.callbacks.onLabelsUpdate([]);
    }
  }

  private updateStageScale(): void {
    const isCar = this.viewMode === 'car';
    const scale = isCar ? 1.95 : 1.0;
    this.ringMesh.scale.setScalar(scale);
    const shadow = this.stageGroup.getObjectByName('contact_shadow');
    if (shadow) {
      if (isCar) shadow.scale.set(1.1, 2.05, 1);
      else shadow.scale.set(0.85, 0.85, 1);
    }
  }

  resetCamera(): void {
    if (this.viewMode === 'car') {
      this.camGoalPos.set(4.15, 1.72, 4.95);
      this.camGoalTarget.set(0, 0.56, 0);
    } else {
      this.camGoalPos.set(2.3, 1.32, 2.5);
      this.camGoalTarget.set(0, 0.52, 0);
    }
    this.camTransitioning = true;
  }

  setCameraPreset(preset: 'hero' | 'front' | 'rear' | 'top' | 'side'): void {
    const d = this.viewMode === 'car' ? 5.6 : 2.9;
    const h = this.viewMode === 'car' ? 1.55 : 0.72;
    this.camGoalTarget.set(0, this.viewMode === 'car' ? 0.54 : 0.58, 0);
    switch (preset) {
      case 'hero':
        this.camGoalPos.set(d * 0.72, h * 1.15, d * 0.85);
        break;
      case 'front':
        this.camGoalPos.set(0, h * 0.85, d);
        break;
      case 'rear':
        this.camGoalPos.set(0, h * 0.9, -d);
        break;
      case 'top':
        this.camGoalPos.set(0.2, d * 1.05, 0.6);
        break;
      case 'side':
        this.camGoalPos.set(d * 1.02, h * 0.75, 0);
        break;
    }
    this.camTransitioning = true;
  }

  setExplode(amount: number): void {
    this.engineRig?.setExplode(amount);
  }

  setCutaway(enabled: boolean): void {
    this.cutaway = enabled;
    this.engineRig?.setCutaway(enabled);
  }

  setHoodOpen(open: boolean): void {
    this.hoodOpen = open;
    this.carRig?.setCutawayHood(open);
  }

  setPaint(swatch: PaintSwatch): void {
    this.currentPaint = swatch;
    this.carRig?.setPaint(swatch);
  }

  setShowLabels(show: boolean): void {
    this.showLabels = show;
    if (!show) this.callbacks.onLabelsUpdate([]);
  }

  setShowAirflow(show: boolean): void {
    this.showAirflow = show;
    this.flowPoints.visible = show;
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled;
    this.controls.autoRotateSpeed = 1.1;
  }

  setAssemblyVisibility(vis: Record<string, boolean>): void {
    this.assemblyVis = { ...vis };
    this.engineRig?.setAssemblyVisibility(this.assemblyVis);
  }

  tick(sim: SimulationState, dt: number, elapsed: number): void {
    if (this.disposed) return;

    // Smooth camera preset transition
    if (this.camTransitioning) {
      const k = 1 - Math.exp(-dt * 5.2);
      this.camera.position.lerp(this.camGoalPos, k);
      this.controls.target.lerp(this.camGoalTarget, k);
      if (this.camera.position.distanceTo(this.camGoalPos) < 0.02) {
        this.camTransitioning = false;
      }
    }
    this.controls.update();

    // Update active 3D rig
    if (this.engineRig && this.currentCar) {
      this.engineRig.updatePose(
        sim.crankDeg,
        sim.cylCombustion,
        sim.turboSpool,
        sim.heatGlow,
        sim.throttle,
        sim.shake,
        sim.paused,
        dt,
        sim.turboAng,
      );
      if (this.viewMode === 'engine' && this.showAirflow) {
        this.updateAirflowParticles(sim, elapsed);
      }
    }
    if (this.carRig && this.currentCar) {
      const rpmNorm = sim.rpm / this.currentCar.redlineRpm;
      this.carRig.updateEffects(rpmNorm, sim.flameIntensity, sim.throttle, elapsed);
    }

    this.renderer.render(this.scene, this.camera);

    // Update projected 3D callout labels (~20Hz to keep DOM super light)
    if (this.viewMode === 'engine' && this.showLabels && this.engineRig) {
      this._labelTick++;
      if (this._labelTick % 3 === 0) {
        const w = this.container.clientWidth || 1;
        const h = this.container.clientHeight || 1;
        const out: ProjectedLabel[] = [];
        for (const lbl of this.engineRig.labels) {
          if (this.assemblyVis[lbl.assembly] === false) continue;
          this._proj.copy(lbl.offset);
          lbl.object.localToWorld(this._proj);
          this._proj.project(this.camera);
          const visible = this._proj.z > -1 && this._proj.z < 1;
          out.push({
            id: lbl.id,
            label: lbl.label,
            sub: lbl.sub,
            assembly: lbl.assembly,
            x: (this._proj.x * 0.5 + 0.5) * w,
            y: (-this._proj.y * 0.5 + 0.5) * h,
            visible,
          });
        }
        this.callbacks.onLabelsUpdate(out);
      }
    }
  }

  private updateAirflowParticles(sim: SimulationState, elapsed: number): void {
    const rig = this.engineRig;
    if (!rig || !this.currentCar) return;
    const engObj = rig.root.children[0] || rig.root;
    engObj.updateMatrixWorld(true);
    const inCurves = rig.airflow.intake;
    const exCurves = rig.airflow.exhaust;
    const rpmNorm = Number.isFinite(sim.rpm) && this.currentCar.redlineRpm > 0
      ? Math.max(0, sim.rpm / this.currentCar.redlineRpm)
      : 0;
    const safeElapsed = Number.isFinite(elapsed) ? elapsed : 0;
    const speed = 0.28 + rpmNorm * 1.15;
    const half = this.flowCount / 2;

    for (let i = 0; i < this.flowCount; i++) {
      const seed = this.flowSeeds[i];
      const rawU = safeElapsed * speed * (0.72 + seed * 0.45) + seed * 10;
      const u = Number.isFinite(rawU) ? (((rawU % 1) + 1) % 1) : 0;
      if (i < half) {
        const curve = inCurves.length > 0 ? inCurves[i % inCurves.length] : null;
        if (curve && curve.points.length >= 2) {
          curve.getPoint(u, this._flowPt);
          this._flowPt.x += Math.sin(seed * 37.3) * 0.05;
          this._flowPt.y += Math.cos(seed * 19.7) * 0.05;
          this._flowPt.z += Math.sin(seed * 23.1) * 0.05;
          engObj.localToWorld(this._flowPt);
          this.flowPositions[i * 3] = this._flowPt.x;
          this.flowPositions[i * 3 + 1] = this._flowPt.y;
          this.flowPositions[i * 3 + 2] = this._flowPt.z;
        } else {
          this.flowPositions[i * 3 + 1] = -10;
        }
        const boostTint = Math.min(1, Math.max(0, sim.turboSpool) * 1.1);
        this.flowColors[i * 3] = 0.18 + boostTint * 0.14;
        this.flowColors[i * 3 + 1] = 0.62 + boostTint * 0.25;
        this.flowColors[i * 3 + 2] = 1.0;
      } else {
        const curve = exCurves.length > 0 ? exCurves[(i - half) % exCurves.length] : null;
        if (curve && curve.points.length >= 2) {
          curve.getPoint(u, this._flowPt);
          this._flowPt.x += Math.cos(seed * 41.9) * 0.05;
          this._flowPt.y += Math.sin(seed * 29.3) * 0.05;
          this._flowPt.z += Math.cos(seed * 17.5) * 0.05;
          engObj.localToWorld(this._flowPt);
          this.flowPositions[i * 3] = this._flowPt.x;
          this.flowPositions[i * 3 + 1] = this._flowPt.y;
          this.flowPositions[i * 3 + 2] = this._flowPt.z;
        } else {
          this.flowPositions[i * 3 + 1] = -10;
        }
        const heat = 0.68 + Math.max(0, sim.heatGlow) * 0.45;
        this.flowColors[i * 3] = Math.min(1, 1.0 * heat);
        this.flowColors[i * 3 + 1] = Math.min(1, (0.48 - u * 0.24) * heat);
        this.flowColors[i * 3 + 2] = 0.12;
      }
    }
    (this.flowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.flowPoints.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);

    this.carLoadToken++;
    if (this.engineRig) disposeObjectTree(this.engineRig.root);
    this.releaseCarRig();
    this.lib.dispose();
    this.envTex.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    canvas.remove();
  }
}
