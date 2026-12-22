import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Info, X } from 'lucide-react';
import {
  CARS,
  type CarSpec,
  type ExhaustVoiceId,
  type PaintSwatch,
  type SoundProfileId,
  type ThemeMode,
} from './data/cars';
import type { PartRecord } from './engine/engineBuilder';
import { SceneController, type ProjectedLabel, type ViewMode } from './engine/SceneController';
import {
  createSimulationState,
  resetSimForCar,
  stepSimulation,
  triggerStartIgnition,
  type SimulationState,
} from './engine/simulation';
import { SoundEngine } from './engine/soundEngine';
import { ControlDeck } from './components/ControlDeck';
import { SidePanel } from './components/SidePanel';
import { SpecsModal } from './components/SpecsModal';
import { TopBar } from './components/TopBar';

interface HudSnapshot {
  rpm: number;
  boostBar: number;
  throttle: number;
  powerPs: number;
  torqueNm: number;
  running: boolean;
  cranking: boolean;
  crankProgress: number;
  limiterCut: boolean;
  vtecActive: boolean;
  seqStage2: boolean;
  activeCylinder: number;
  traceHead: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return [215, 222, 232];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function isDarkHex(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum < 0.56;
}

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const nr = factor >= 0 ? r + (255 - r) * factor : r * (1 + factor);
  const ng = factor >= 0 ? g + (255 - g) * factor : g * (1 + factor);
  const nb = factor >= 0 ? b + (255 - b) * factor : b * (1 + factor);
  return `rgb(${clamp(nr)}, ${clamp(ng)}, ${clamp(nb)})`;
}

export default function App() {
  const [carIndex, setCarIndex] = useState(0);
  const car: CarSpec = CARS[carIndex];

  const [viewMode, setViewMode] = useState<ViewMode>('engine');
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('apex_theme_v2');
      if (saved === 'car' || saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'car';
  });
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => window.innerWidth >= 1024);
  const [soundOn, setSoundOn] = useState(false);
  const [specsOpen, setSpecsOpen] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const [parts, setParts] = useState<PartRecord[]>([]);
  const [selectedPart, setSelectedPart] = useState<PartRecord | null>(null);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [assemblyVis, setAssemblyVis] = useState<Record<string, boolean>>({});
  const [showLabels, setShowLabels] = useState(false);
  const [showAirflow, setShowAirflow] = useState(true);
  const [cutaway, setCutaway] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [paintIdx, setPaintIdx] = useState(car.body.defaultPaintIndex);

  const [throttleHold, setThrottleHold] = useState(0);
  const [pedalActive, setPedalActive] = useState(false);
  const [voice, setVoice] = useState<ExhaustVoiceId>('sport');
  const [soundProfile, setSoundProfile] = useState<SoundProfileId>('A');
  const [explode, setExplode] = useState(0);
  const [paused, setPaused] = useState(false);
  const [slowMo, setSlowMo] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const simRef = useRef<SimulationState>(createSimulationState(car));
  const carRef = useRef<CarSpec>(car);
  const targetRpmOverrideRef = useRef<number | null>(null);
  const overrideTimeoutRef = useRef<number | null>(null);

  const effectiveDark = useMemo(() => {
    if (themeMode === 'dark') return true;
    if (themeMode === 'light') return false;
    return isDarkHex(car.studioBg);
  }, [themeMode, car.studioBg]);

  const stageBackground = useMemo(() => {
    if (themeMode === 'dark') {
      return 'radial-gradient(ellipse 80% 72% at 50% 42%, #242a38, #171b26 66%, #0f121a)';
    }
    if (themeMode === 'light') {
      return 'radial-gradient(ellipse 80% 72% at 50% 42%, #ffffff, #f3f5f9 66%, #e4e8f0)';
    }
    // Signature single-color studio cyclorama backdrop for the active car (saturated, unbleached)
    const darkBg = isDarkHex(car.studioBg);
    const center = shadeHex(car.studioBg, darkBg ? 0.1 : 0.08);
    const mid = car.studioBg;
    const edge = shadeHex(car.studioBg, darkBg ? -0.26 : -0.16);
    return `radial-gradient(ellipse 84% 76% at 50% 42%, ${center}, ${mid} 62%, ${edge})`;
  }, [themeMode, car.studioBg]);

  const [hud, setHud] = useState<HudSnapshot>({
    rpm: car.idleRpm,
    boostBar: -0.62,
    throttle: 0,
    powerPs: 12,
    torqueNm: 80,
    running: true,
    cranking: false,
    crankProgress: 0,
    limiterCut: false,
    vtecActive: false,
    seqStage2: false,
    activeCylinder: car.firingOrder[0] ?? 1,
    traceHead: 0,
  });

  // Sync theme mode & Three.js studio lighting/floor whenever theme or car changes
  useEffect(() => {
    document.documentElement.classList.toggle('dark', effectiveDark);
    try {
      localStorage.setItem('apex_theme_v2', themeMode);
    } catch {
      // ignore storage errors
    }
    controllerRef.current?.setTheme(themeMode, car.studioBg);
  }, [themeMode, effectiveDark, car.studioBg]);

  // Mount Three.js SceneController & main animation loop once
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const sound = new SoundEngine();
    soundRef.current = sound;

    const ctrl = new SceneController(el, {
      onSelectPart: (part) => setSelectedPart(part),
      onLabelsUpdate: (lbls) => setLabels(lbls),
      onContextLost: () => setContextLost(true),
    });
    controllerRef.current = ctrl;
    ctrl.setTheme(themeMode, carRef.current.studioBg);

    const initialParts = ctrl.loadCar(carRef.current, true);
    setParts(initialParts);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let hudTick = 0;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.05, (now - lastTime) * 0.001));
      lastTime = now;
      elapsed += dt;

      const sim = simRef.current;
      const activeCar = carRef.current;

      stepSimulation(sim, activeCar, dt, targetRpmOverrideRef.current);
      ctrl.tick(sim, dt, elapsed);

      // Update Web Audio engine synthesis (exact crank-phase physical DSP + Sound A/B)
      sound.update({
        rpm: sim.rpm,
        throttle: Math.max(sim.throttle, 0.6 * sim.flare),
        load: Math.max(sim.load, 0.9 * sim.flare),
        turboSpool: sim.turboSpool,
        crankDeg: sim.crankDeg,
        running: sim.running,
        cranking: sim.cranking,
        limiterCut: sim.limiterCut,
        paused: sim.paused,
        slowMo: sim.slowMo,
        voice: sim.voice,
        soundProfile: sim.soundProfile,
        surgeEvent: sim.events.surgeEvent,
        popAmp: sim.events.popIntensity,
      });

      // Throttle React HUD state updates (~20Hz) so React never fights rAF
      hudTick += dt;
      if (hudTick >= 0.048) {
        hudTick = 0;
        setHud({
          rpm: sim.rpm,
          boostBar: sim.boostBar,
          throttle: sim.throttle,
          powerPs: sim.powerPs,
          torqueNm: sim.torqueNm,
          running: sim.running,
          cranking: sim.cranking,
          crankProgress: sim.crankProgress,
          limiterCut: sim.limiterCut,
          vtecActive: sim.vtecActive,
          seqStage2: sim.seqStage2,
          activeCylinder: sim.activeCylinder,
          traceHead: sim.traceHead,
        });
      }
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      if (overrideTimeoutRef.current) window.clearTimeout(overrideTimeoutRef.current);
      sound.dispose();
      ctrl.dispose();
      controllerRef.current = null;
      soundRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap car & engine when carIndex changes
  useEffect(() => {
    carRef.current = car;
    resetSimForCar(simRef.current, car);
    setSelectedPart(null);
    setAssemblyVis({});
    setExplode(0);
    setPaintIdx(car.body.defaultPaintIndex);
    targetRpmOverrideRef.current = null;

    if (controllerRef.current) {
      const nextParts = controllerRef.current.loadCar(car, false);
      setParts(nextParts);
      controllerRef.current.setExplode(0);
      controllerRef.current.setTheme(themeMode, car.studioBg);
    }
    soundRef.current?.applyCarProfile(car);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [car]);

  const handleViewModeChange = useCallback((m: ViewMode) => {
    setViewMode(m);
    controllerRef.current?.setViewMode(m);
    setSelectedPart(null);
  }, []);

  const handleToggleSound = useCallback(async () => {
    const sound = soundRef.current;
    if (!sound) return;
    if (sound.isEnabled) {
      sound.disable();
      setSoundOn(false);
    } else {
      const ok = await sound.enable(carRef.current);
      setSoundOn(ok);
    }
  }, []);

  const handleCycleTheme = useCallback(() => {
    setThemeMode((prev) => (prev === 'car' ? 'light' : prev === 'light' ? 'dark' : 'car'));
  }, []);

  const handleThrottleHoldChange = useCallback((v: number) => {
    setThrottleHold(v);
    simRef.current.throttleHold = v;
    targetRpmOverrideRef.current = null;
  }, []);

  const handlePresetRpm = useCallback((rpm: number) => {
    targetRpmOverrideRef.current = rpm;
    if (overrideTimeoutRef.current) window.clearTimeout(overrideTimeoutRef.current);
    overrideTimeoutRef.current = window.setTimeout(() => {
      targetRpmOverrideRef.current = null;
    }, 2800);
    if (!simRef.current.running) {
      simRef.current.running = true;
    }
  }, []);

  const handlePedalDown = useCallback(() => {
    setPedalActive(true);
    simRef.current.pedalActive = true;
    targetRpmOverrideRef.current = null;
  }, []);

  const handlePedalUp = useCallback(() => {
    setPedalActive(false);
    simRef.current.pedalActive = false;
  }, []);

  const handleStartClick = useCallback(() => {
    triggerStartIgnition(simRef.current, carRef.current);
  }, []);

  const handleStopEngine = useCallback(() => {
    simRef.current.running = false;
    simRef.current.cranking = false;
    simRef.current.autoCrank = false;
    simRef.current.crankProgress = 0;
    targetRpmOverrideRef.current = null;
  }, []);

  const handleVoiceChange = useCallback((v: ExhaustVoiceId) => {
    setVoice(v);
    simRef.current.voice = v;
  }, []);

  const handleSoundProfileChange = useCallback((p: SoundProfileId) => {
    setSoundProfile(p);
    simRef.current.soundProfile = p;
  }, []);

  const handleExplodeChange = useCallback((v: number) => {
    setExplode(v);
    simRef.current.explode = v;
    controllerRef.current?.setExplode(v);
  }, []);

  const handleTogglePause = useCallback(() => {
    setPaused((p) => {
      const next = !p;
      simRef.current.paused = next;
      return next;
    });
  }, []);

  const handleToggleSlowMo = useCallback(() => {
    setSlowMo((s) => {
      const next = !s;
      simRef.current.slowMo = next;
      return next;
    });
  }, []);

  const handleToggleAssembly = useCallback((id: string) => {
    setAssemblyVis((prev) => {
      const next = { ...prev, [id]: prev[id] === false ? true : false };
      controllerRef.current?.setAssemblyVisibility(next);
      return next;
    });
  }, []);

  const handleToggleLabels = useCallback(() => {
    setShowLabels((s) => {
      const next = !s;
      controllerRef.current?.setShowLabels(next);
      return next;
    });
  }, []);

  const handleToggleAirflow = useCallback(() => {
    setShowAirflow((s) => {
      const next = !s;
      controllerRef.current?.setShowAirflow(next);
      return next;
    });
  }, []);

  const handleToggleCutaway = useCallback(() => {
    setCutaway((c) => {
      const next = !c;
      controllerRef.current?.setCutaway(next);
      return next;
    });
  }, []);

  const handleToggleAutoRotate = useCallback(() => {
    setAutoRotate((r) => {
      const next = !r;
      controllerRef.current?.setAutoRotate(next);
      return next;
    });
  }, []);

  const handleSelectPaint = useCallback((idx: number, swatch: PaintSwatch) => {
    setPaintIdx(idx);
    controllerRef.current?.setPaint(swatch);
  }, []);

  const prevCar = useCallback(() => setCarIndex((i) => (i - 1 + CARS.length) % CARS.length), []);
  const nextCar = useCallback(() => setCarIndex((i) => (i + 1) % CARS.length), []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        handlePedalDown();
      } else if (e.key === ' ') {
        e.preventDefault();
        handleTogglePause();
      } else if (e.key === 'e' || e.key === 'E') {
        handleExplodeChange(explode > 0.1 ? 0 : 1);
      } else if (e.key === 'ArrowLeft') {
        prevCar();
      } else if (e.key === 'ArrowRight') {
        nextCar();
      } else if (e.key === 'Escape') {
        setSpecsOpen(false);
        setSelectedPart(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        handlePedalUp();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [explode, handleExplodeChange, handlePedalDown, handlePedalUp, handleTogglePause, nextCar, prevCar]);

  return (
    <div className="h-screen w-screen p-0 sm:p-3 flex items-center justify-center overflow-hidden">
      {/* Configurator Studio Card Shell */}
      <div className="w-full h-full sm:max-w-[1680px] sm:max-h-[980px] flex flex-col sm:rounded-[22px] border-0 sm:border border-[var(--line-2)] bg-[var(--shell)] shadow-[var(--shadow-shell)] overflow-hidden">
        {/* Top Bar */}
        <TopBar
          car={car}
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((o) => !o)}
          soundOn={soundOn}
          onToggleSound={() => void handleToggleSound()}
          themeMode={themeMode}
          onCycleTheme={handleCycleTheme}
          onResetView={() => controllerRef.current?.resetCamera()}
          rpm={hud.rpm}
          boostBar={hud.boostBar}
          powerPs={hud.powerPs}
          torqueNm={hud.torqueNm}
          running={hud.running}
          vtecActive={hud.vtecActive}
          seqStage2={hud.seqStage2}
        />

        {/* Middle Row: Optional Left Sidebar + Full 3D Stage */}
        <div className="flex-1 flex min-h-0 relative overflow-hidden">
          {viewMode === 'engine' && sidebarOpen && (
            <div className="hidden lg:block h-full shrink-0">
              <SidePanel
                car={car}
                parts={parts}
                selectedPartId={selectedPart?.id ?? null}
                onSelectPart={setSelectedPart}
                assemblyVis={assemblyVis}
                onToggleAssembly={handleToggleAssembly}
                showLabels={showLabels}
                onToggleLabels={handleToggleLabels}
                showAirflow={showAirflow}
                onToggleAirflow={handleToggleAirflow}
                cutaway={cutaway}
                onToggleCutaway={handleToggleCutaway}
                autoRotate={autoRotate}
                onToggleAutoRotate={handleToggleAutoRotate}
                onCloseMobile={() => setSidebarOpen(false)}
              />
            </div>
          )}

          {/* Mobile Drawer Overlay */}
          {viewMode === 'engine' && sidebarOpen && (
            <div className="lg:hidden absolute inset-y-0 left-0 z-30 shadow-[var(--shadow-card)]">
              <SidePanel
                car={car}
                parts={parts}
                selectedPartId={selectedPart?.id ?? null}
                onSelectPart={setSelectedPart}
                assemblyVis={assemblyVis}
                onToggleAssembly={handleToggleAssembly}
                showLabels={showLabels}
                onToggleLabels={handleToggleLabels}
                showAirflow={showAirflow}
                onToggleAirflow={handleToggleAirflow}
                cutaway={cutaway}
                onToggleCutaway={handleToggleCutaway}
                autoRotate={autoRotate}
                onToggleAutoRotate={handleToggleAutoRotate}
                onCloseMobile={() => setSidebarOpen(false)}
              />
            </div>
          )}

          {/* 3D Studio Viewport */}
          <main
            className="flex-1 relative min-w-0 overflow-hidden transition-colors duration-300"
            style={{ background: stageBackground }}
          >
            {/* Three.js Canvas Mount */}
            <div ref={stageRef} className="absolute inset-0 cursor-grab active:cursor-grabbing" />

            {/* WebGL Context Lost Fallback */}
            {contextLost && (
              <div className="absolute inset-0 flex items-center justify-center bg-[var(--shell)] z-30">
                <div className="text-center max-w-sm px-6">
                  <h2 className="text-base font-semibold text-[var(--ink)]">3D Graphics Context Paused</h2>
                  <p className="text-sm text-[var(--ink-2)] mt-1">
                    Your browser reclaimed the WebGL context. Reload the page to restore the 3D viewport.
                  </p>
                </div>
              </div>
            )}

            {/* Projected 3D Callout Labels (Engine View) */}
            {viewMode === 'engine' &&
              showLabels &&
              labels.map((l) =>
                l.visible ? (
                  <div
                    key={l.id}
                    className="absolute pointer-events-none z-10 -translate-x-1/2 -translate-y-full"
                    style={{ left: `${l.x}px`, top: `${l.y}px` }}
                  >
                    <div className="px-2 py-1 rounded-md border border-[var(--line-2)] bg-[var(--surface-elev)] shadow-[var(--shadow-sm)] whitespace-nowrap">
                      <div className="text-[10.5px] font-semibold text-[var(--ink)] leading-tight">{l.label}</div>
                      <div className="text-[9px] text-[var(--ink-3)] font-mono-num leading-tight">{l.sub}</div>
                    </div>
                  </div>
                ) : null,
              )}

            {/* Top-Left Stage Title Overlay (unobstructed center) */}
            <div className="absolute top-4 left-4 sm:top-5 sm:left-6 pointer-events-none z-10 max-w-md">
              <div
                className={`text-[10.5px] font-semibold uppercase tracking-[0.15em] ${
                  themeMode === 'car'
                    ? effectiveDark
                      ? 'text-white/80'
                      : 'text-slate-900/70'
                    : 'text-[var(--accent-text)]'
                }`}
              >
                {car.year} · {car.chassis} · {car.badge}
              </div>
              <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--ink)] leading-tight mt-0.5">
                {car.make} {car.model}
              </h1>
              <div className={`text-xs sm:text-[13px] mt-0.5 ${themeMode === 'car' ? (effectiveDark ? 'text-white/85' : 'text-slate-900/75') : 'text-[var(--ink-2)]'}`}>
                {viewMode === 'engine'
                  ? `${car.engineCode} — ${car.engineTitle}`
                  : `${car.powerSystemPs} PS · ${car.torqueNm} N·m · ${car.engineCode}`}
              </div>
            </div>

            {/* Top-Right Compact Car Switcher & Specs Trigger */}
            <div className="absolute top-4 right-4 sm:top-5 sm:right-6 z-10 flex items-center gap-2">
              <div className="flex items-center rounded-xl border border-[var(--line-2)] bg-[var(--surface-elev)] shadow-[var(--shadow-sm)] overflow-hidden">
                <button
                  onClick={prevCar}
                  className="p-2 text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--surface)] transition-colors"
                  aria-label="Previous vehicle"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="px-2.5 text-xs font-medium text-[var(--ink)] whitespace-nowrap font-mono-num">
                  {carIndex + 1} / {CARS.length}
                </div>
                <button
                  onClick={nextCar}
                  className="p-2 text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--surface)] transition-colors"
                  aria-label="Next vehicle"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <button
                onClick={() => setSpecsOpen(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--line-2)] bg-[var(--surface-elev)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface)] shadow-[var(--shadow-sm)] transition-colors"
              >
                <Info className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                <span className="hidden sm:inline">Specs</span>
              </button>
            </div>

            {/* Bottom-Left: Car View Paint Swatches OR Selected Part Card */}
            {viewMode === 'car' && (
              <div className="absolute bottom-4 left-4 sm:bottom-5 sm:left-6 z-10 flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-[var(--line-2)] bg-[var(--surface-elev)] shadow-[var(--shadow-sm)]">
                  {car.body.swatches.map((sw, idx) => (
                    <button
                      key={sw.name}
                      onClick={() => handleSelectPaint(idx, sw)}
                      title={sw.name}
                      aria-label={`Paint color ${sw.name}`}
                      className={`w-5 h-5 rounded-full transition-transform border ${
                        paintIdx === idx
                          ? 'scale-115 border-[var(--ink)] ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--shell)]'
                          : 'border-black/20 hover:scale-110'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                  <span className="text-[11px] text-[var(--ink-2)] ml-1 hidden sm:inline">
                    {car.body.swatches[paintIdx]?.name}
                  </span>
                </div>
              </div>
            )}

            {viewMode === 'engine' && selectedPart && (
              <div className="absolute bottom-4 left-4 sm:bottom-5 sm:left-6 z-10 w-[290px] max-w-[calc(100%-2rem)] rounded-2xl border border-[var(--line-2)] bg-[var(--surface-elev)] shadow-[var(--shadow-card)] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-text)]">
                      {selectedPart.assembly}
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--ink)] mt-0.5">
                      {selectedPart.name}
                    </h3>
                  </div>
                  <button
                    onClick={() => setSelectedPart(null)}
                    className="p-1 rounded text-[var(--ink-3)] hover:text-[var(--ink)]"
                    aria-label="Close component detail"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-[var(--ink-2)] leading-relaxed mt-1.5">
                  {selectedPart.description}
                </p>
                <div className="mt-2.5 pt-2 border-t border-[var(--line)] text-[11px] font-mono-num text-[var(--ink)]">
                  {selectedPart.spec}
                </div>
              </div>
            )}

            {/* Bottom-Right: Quick Camera Angles */}
            <div className="absolute bottom-4 right-4 sm:bottom-5 sm:right-6 z-10 hidden md:flex items-center gap-1 p-1 rounded-xl border border-[var(--line-2)] bg-[var(--surface-elev)] shadow-[var(--shadow-sm)]">
              {(['hero', 'front', 'side', 'rear', 'top'] as const).map((preset) => (
                <button
                  key={preset}
                  onClick={() => controllerRef.current?.setCameraPreset(preset)}
                  className="px-2 py-1 rounded-lg text-[10.5px] font-medium capitalize text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--surface)] transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>

            {/* Subtle Centered Car Selector Dots */}
            <div className="hidden sm:flex items-center gap-1.5 absolute bottom-5 left-1/2 -translate-x-1/2 z-10 px-2.5 py-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-elev)] max-w-[440px] overflow-x-auto">
              {CARS.map((c, idx) => (
                <button
                  key={c.id}
                  onClick={() => setCarIndex(idx)}
                  title={`${c.make} ${c.model} (${c.engineCode})`}
                  aria-label={`Select ${c.make} ${c.model}`}
                  className={`transition-all rounded-full shrink-0 ${
                    idx === carIndex
                      ? 'w-5 h-2 bg-[var(--accent)]'
                      : 'w-2 h-2 bg-[var(--ink-3)] opacity-45 hover:opacity-80'
                  }`}
                />
              ))}
            </div>
          </main>
        </div>

        {/* Bottom Control Deck */}
        <ControlDeck
          car={car}
          viewMode={viewMode}
          rpm={hud.rpm}
          boostBar={hud.boostBar}
          powerPs={hud.powerPs}
          throttle={hud.throttle}
          throttleHold={throttleHold}
          onThrottleHoldChange={handleThrottleHoldChange}
          onPresetRpm={handlePresetRpm}
          onPedalDown={handlePedalDown}
          onPedalUp={handlePedalUp}
          pedalActive={pedalActive}
          running={hud.running}
          cranking={hud.cranking}
          crankProgress={hud.crankProgress}
          onStartClick={handleStartClick}
          onStopEngine={handleStopEngine}
          voice={voice}
          onVoiceChange={handleVoiceChange}
          soundProfile={soundProfile}
          onSoundProfileChange={handleSoundProfileChange}
          explode={explode}
          onExplodeChange={handleExplodeChange}
          paused={paused}
          onTogglePause={handleTogglePause}
          slowMo={slowMo}
          onToggleSlowMo={handleToggleSlowMo}
          limiterCut={hud.limiterCut}
          activeCylinder={hud.activeCylinder}
          pressureTrace={simRef.current.pressureTrace}
          traceHead={hud.traceHead}
          dark={effectiveDark}
        />
      </div>

      {specsOpen && <SpecsModal car={car} onClose={() => setSpecsOpen(false)} />}
    </div>
  );
}
