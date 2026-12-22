import React from 'react';
import { Play, Pause, Clock, Power, Layers } from 'lucide-react';
import {
  EXHAUST_VOICES,
  SOUND_PROFILES,
  type CarSpec,
  type ExhaustVoiceId,
  type SoundProfileId,
} from '../data/cars';
import type { ViewMode } from '../engine/SceneController';
import { RpmGauge } from './RpmGauge';
import { PressureTrace } from './PressureTrace';

interface ControlDeckProps {
  car: CarSpec;
  viewMode: ViewMode;
  rpm: number;
  boostBar: number;
  powerPs: number;
  throttle: number;
  throttleHold: number;
  onThrottleHoldChange: (v: number) => void;
  onPresetRpm: (rpm: number) => void;
  onPedalDown: () => void;
  onPedalUp: () => void;
  pedalActive: boolean;
  running: boolean;
  cranking: boolean;
  crankProgress: number;
  onStartClick: () => void;
  onStopEngine: () => void;
  voice: ExhaustVoiceId;
  onVoiceChange: (v: ExhaustVoiceId) => void;
  soundProfile: SoundProfileId;
  onSoundProfileChange: (p: SoundProfileId) => void;
  explode: number;
  onExplodeChange: (v: number) => void;
  paused: boolean;
  onTogglePause: () => void;
  slowMo: boolean;
  onToggleSlowMo: () => void;
  limiterCut: boolean;
  activeCylinder: number;
  pressureTrace: Float32Array;
  traceHead: number;
  dark: boolean;
}

export const ControlDeck: React.FC<ControlDeckProps> = ({
  car,
  viewMode,
  rpm,
  boostBar,
  powerPs,
  throttle,
  throttleHold,
  onThrottleHoldChange,
  onPresetRpm,
  onPedalDown,
  onPedalUp,
  pedalActive,
  running,
  cranking,
  crankProgress,
  onStartClick,
  onStopEngine,
  voice,
  onVoiceChange,
  soundProfile,
  onSoundProfileChange,
  explode,
  onExplodeChange,
  paused,
  onTogglePause,
  slowMo,
  onToggleSlowMo,
  limiterCut,
  activeCylinder,
  pressureTrace,
  traceHead,
  dark,
}) => {
  const isEv = car.layout === 'ev';
  const redline = !isEv && (rpm >= car.redlineRpm * 0.94 || limiterCut);
  const firingUnique =
    car.layout === 'rotary' ? [1, 2] : isEv ? [1, 2, 3] : car.firingOrder;
  const powerKw = Math.round(powerPs * 0.7355);
  const maxPowerKw = Math.round(car.powerSystemPs * 0.7355);

  const ringR = 26;
  const ringCirc = 2 * Math.PI * ringR;
  const dashOffset = ringCirc * (1 - Math.max(0, Math.min(1, crankProgress)));

  return (
    <footer className="shrink-0 border-t border-[var(--line)] bg-[var(--shell)] px-2.5 sm:px-4 py-2 z-20">
      <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 sm:gap-3">
        {/* 1. Realistic RPM Tachometer + Firing Order */}
        <div className="flex items-center gap-2.5 shrink-0">
          <RpmGauge
            rpm={running || cranking ? rpm : 0}
            redlineRpm={car.redlineRpm}
            maxGaugeRpm={car.maxGaugeRpm}
            boostBar={boostBar}
            maxBoostBar={car.maxBoostBar}
            isTurbo={car.turboStyle !== 'none'}
            isEv={isEv}
            powerKw={powerKw}
            maxPowerKw={maxPowerKw}
            limiterCut={limiterCut}
          />
          <div className="hidden xl:flex flex-col gap-1.5 max-w-[140px]">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-3)]">
              {isEv ? 'AC Phases' : 'Firing Order'}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {firingUnique.map((cyl, idx) => {
                const active = running && activeCylinder === cyl;
                return (
                  <span
                    key={`${cyl}-${idx}`}
                    className={`w-[18px] h-[18px] rounded text-[9.5px] font-semibold font-mono-num flex items-center justify-center transition-colors ${
                      active
                        ? isEv
                          ? 'bg-[#06b6d4] text-white'
                          : 'bg-[var(--accent)] text-white'
                        : 'bg-[var(--surface)] text-[var(--ink-2)] border border-[var(--line)]'
                    }`}
                  >
                    {car.layout === 'rotary' ? `R${cyl}` : isEv ? `Φ${cyl}` : cyl}
                  </span>
                );
              })}
            </div>
            <div className="text-[9.5px] font-mono-num text-[var(--ink-3)] leading-tight">
              {isEv ? 'Dual-Motor · 1-spd' : `${car.firingIntervalDeg}° · ${car.layoutLabel}`}
            </div>
          </div>
        </div>

        {/* 2. Throttle Hold & RPM Presets */}
        <div className="flex flex-col gap-1.5 flex-1 min-w-[155px] max-w-[260px]">
          <div className="flex items-center justify-between text-[9.5px] uppercase tracking-[0.12em] font-semibold text-[var(--ink-3)]">
            <span>Throttle Hold</span>
            <span className="font-mono-num text-[var(--ink)]">
              {Math.round(throttle * 100)}%
            </span>
          </div>
          <input
            type="range"
            className="studio-slider"
            min={0}
            max={1}
            step={0.01}
            value={throttleHold}
            onChange={(e) => onThrottleHoldChange(parseFloat(e.target.value))}
            aria-label="Throttle hold percentage"
          />
          <div className="grid grid-cols-4 gap-1 mt-0.5">
            {car.presets.map((p) => (
              <button
                key={p.label}
                onClick={() => onPresetRpm(p.rpm)}
                className="px-1 py-1 rounded-md border border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-2)] hover:text-[var(--ink)] text-[10px] font-medium text-[var(--ink-2)] transition-colors whitespace-nowrap"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* 3. Metallic REV Pedal + Sound A/B Toggle right underneath + Reliable Start Button */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onPointerDown={onPedalDown}
              onPointerUp={onPedalUp}
              onPointerLeave={onPedalUp}
              onPointerCancel={onPedalUp}
              className={`pedal-face relative w-[56px] h-[54px] rounded-xl border border-[var(--line-2)] shadow-[var(--shadow-sm)] flex flex-col items-center justify-end pb-1 select-none touch-none transition-transform cursor-pointer ${
                pedalActive ? 'scale-[0.94] translate-y-[2px] border-[var(--accent)]' : 'hover:border-[var(--ink-3)]'
              }`}
              aria-label="Hold to rev throttle"
              title="Hold Gas Pedal (or W / ArrowUp)"
            >
              <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-2)]">
                Rev
              </span>
            </button>

            {/* Sound A (General) / Sound B (Punchy) directly under REV for ALL cars */}
            <div
              className="flex items-center p-0.5 rounded-md bg-[var(--surface)] border border-[var(--line)]"
              role="group"
              aria-label="Sound profile"
            >
              {SOUND_PROFILES.map((sp) => (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => onSoundProfileChange(sp.id)}
                  title={`${sp.label} (${sp.short}): ${sp.desc}`}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-semibold transition-colors whitespace-nowrap ${
                    soundProfile === sp.id
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  {sp.id === 'A' ? 'Snd A' : 'Snd B'}
                </button>
              ))}
            </div>
          </div>

          {running ? (
            <button
              type="button"
              onClick={onStopEngine}
              className="w-[58px] h-[58px] rounded-full border-2 border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)] hover:bg-[var(--accent)] hover:text-white flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 cursor-pointer"
              title={isEv ? 'Power down EV drive' : 'Shut off engine'}
            >
              <Power className="w-4 h-4" />
              <span className="text-[8px] font-bold uppercase tracking-[0.1em]">
                {isEv ? 'Ready' : 'Stop'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartClick}
              className={`relative w-[58px] h-[58px] rounded-full border-2 flex flex-col items-center justify-center gap-0.5 transition-colors shrink-0 select-none cursor-pointer ${
                cranking
                  ? 'border-[var(--warn)] bg-[var(--warn)]/15 text-[var(--warn)]'
                  : 'border-[var(--line-2)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent-text)]'
              }`}
              title={isEv ? 'Click to power on EV' : 'Click to start engine (auto-crank ignition)'}
            >
              {cranking && (
                <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 58 58">
                  <circle
                    cx="29"
                    cy="29"
                    r={ringR}
                    fill="none"
                    stroke="var(--warn)"
                    strokeWidth="3.5"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="round"
                  />
                </svg>
              )}
              <Power className="w-4 h-4" />
              <span className="text-[8px] font-bold uppercase tracking-[0.1em]">
                {cranking ? 'Crank' : 'Start'}
              </span>
            </button>
          )}
        </div>

        {/* 4. Exhaust Voice & Explode / Playback */}
        <div className="flex flex-col gap-1.5 shrink-0">
          {!isEv ? (
            <div className="flex items-center p-0.5 rounded-lg bg-[var(--surface)] border border-[var(--line)]">
              {EXHAUST_VOICES.map((v) => (
                <button
                  key={v.id}
                  onClick={() => onVoiceChange(v.id)}
                  title={v.desc}
                  className={`px-2 py-1 rounded-md text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                    voice === v.id
                      ? 'bg-[var(--shell)] text-[var(--ink)] shadow-[var(--shadow-sm)]'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center px-2 py-1 rounded-lg bg-[var(--surface)] border border-[var(--line)] text-[10px] font-semibold uppercase tracking-[0.08em] text-[#06b6d4]">
              Zero-Emission EV
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {viewMode === 'engine' && (
              <div className="flex items-center gap-1 w-[106px]">
                <button
                  onClick={() => onExplodeChange(explode > 0.1 ? 0 : 1)}
                  className={`p-1 rounded transition-colors ${
                    explode > 0.1
                      ? 'text-[var(--accent-text)]'
                      : 'text-[var(--ink-3)] hover:text-[var(--ink)]'
                  }`}
                  title="Toggle Exploded View (E)"
                >
                  <Layers className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  className="studio-slider"
                  min={0}
                  max={1}
                  step={0.01}
                  value={explode}
                  onChange={(e) => onExplodeChange(parseFloat(e.target.value))}
                  aria-label="Teardown explode amount"
                />
              </div>
            )}
            <button
              onClick={onTogglePause}
              className="p-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-2)] hover:text-[var(--ink)] transition-colors"
              title={paused ? 'Resume Simulation (Space)' : 'Pause Simulation (Space)'}
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={onToggleSlowMo}
              className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[10px] font-medium transition-colors whitespace-nowrap ${
                slowMo
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                  : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
              title="Slow motion"
            >
              <Clock className="w-3 h-3" />
              <span>Slow</span>
            </button>
          </div>
        </div>

        {/* 5. Always-visible Live Cylinder Pressure Trace (or EV AC Phase) */}
        <div className="shrink-0">
          <PressureTrace
            trace={pressureTrace}
            head={traceHead}
            running={running}
            dark={dark}
            redline={redline}
            isEv={isEv}
          />
        </div>
      </div>
    </footer>
  );
};
