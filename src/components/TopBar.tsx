import React from 'react';
import {
  PanelLeft,
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Palette,
  Car,
  Cog,
  RotateCcw,
} from 'lucide-react';
import type { CarSpec, ThemeMode } from '../data/cars';
import type { ViewMode } from '../engine/SceneController';

interface TopBarProps {
  car: CarSpec;
  viewMode: ViewMode;
  onViewModeChange: (m: ViewMode) => void;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
  themeMode: ThemeMode;
  onCycleTheme: () => void;
  onResetView: () => void;
  rpm: number;
  boostBar: number;
  powerPs: number;
  torqueNm: number;
  running: boolean;
  vtecActive: boolean;
  seqStage2: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  car,
  viewMode,
  onViewModeChange,
  sidebarOpen,
  onToggleSidebar,
  soundOn,
  onToggleSound,
  themeMode,
  onCycleTheme,
  onResetView,
  rpm,
  boostBar,
  powerPs,
  torqueNm,
  running,
  vtecActive,
  seqStage2,
}) => {
  const isEv = car.layout === 'ev';
  const powerKw = Math.round(powerPs * 0.7355);

  const themeTitle =
    themeMode === 'car'
      ? `Studio Color: ${car.studioBgName} (click for White)`
      : themeMode === 'light'
        ? 'White Theme (click for Dark)'
        : `Dark Theme (click for ${car.studioBgName})`;

  return (
    <header className="h-[58px] shrink-0 px-3 sm:px-4 flex items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--shell)] z-20">
      {/* Left: Brand & View toggle */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {viewMode === 'engine' && (
          <button
            onClick={onToggleSidebar}
            className="p-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-2)] hover:text-[var(--ink)] hover:border-[var(--line-2)] transition-colors shrink-0"
            aria-label={sidebarOpen ? 'Hide inspector panel' : 'Show inspector panel'}
            title="Assemblies & Parts"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--accent)] flex items-center justify-center shrink-0">
            <Cog className="w-4 h-4 text-white" />
          </div>
          <div className="hidden md:flex flex-col leading-none">
            <span className="text-[13px] font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap">
              Apex Studio
            </span>
            <span className="text-[10px] text-[var(--ink-3)] font-mono-num uppercase tracking-[0.12em]">
              {car.engineCode}
            </span>
          </div>
        </div>

        {/* Engine 3D / Car 3D primary mode switch */}
        <div className="flex items-center p-0.5 rounded-lg bg-[var(--surface)] border border-[var(--line)] shrink-0 ml-1">
          <button
            onClick={() => onViewModeChange('engine')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'engine'
                ? 'bg-[var(--shell)] text-[var(--ink)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
            }`}
          >
            <Cog className="w-3.5 h-3.5" />
            <span>Engine 3D</span>
          </button>
          <button
            onClick={() => onViewModeChange('car')}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              viewMode === 'car'
                ? 'bg-[var(--shell)] text-[var(--ink)] shadow-[var(--shadow-sm)]'
                : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            <span>Car 3D</span>
          </button>
        </div>
      </div>

      {/* Center: Compact live tabular telemetry */}
      <div className="hidden lg:flex items-center gap-5 px-4 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--line)]">
        <div className="flex flex-col leading-tight">
          <span className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-3)]">
            {isEv ? 'Motor' : 'Speed'}
          </span>
          <span className="text-[13px] font-semibold font-mono-num text-[var(--ink)]">
            {running ? Math.round(rpm).toLocaleString() : '0'}{' '}
            <span className="text-[10px] font-normal text-[var(--ink-3)]">rpm</span>
          </span>
        </div>
        <div className="h-5 w-px bg-[var(--line)]" />
        <div className="flex flex-col leading-tight">
          <span className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-3)]">
            {isEv ? 'Pack' : car.turboStyle === 'none' ? 'Manifold' : 'Boost'}
          </span>
          <span
            className={`text-[13px] font-semibold font-mono-num ${
              !isEv && boostBar > 0.05 ? 'text-[var(--cool)]' : 'text-[var(--ink)]'
            }`}
          >
            {isEv ? (
              <>
                400 <span className="text-[10px] font-normal text-[var(--ink-3)]">V</span>
              </>
            ) : (
              <>
                {boostBar >= 0 ? `+${boostBar.toFixed(2)}` : boostBar.toFixed(2)}{' '}
                <span className="text-[10px] font-normal text-[var(--ink-3)]">bar</span>
              </>
            )}
          </span>
        </div>
        <div className="h-5 w-px bg-[var(--line)]" />
        <div className="flex flex-col leading-tight">
          <span className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-3)]">Power</span>
          <span className="text-[13px] font-semibold font-mono-num text-[var(--ink)]">
            {isEv ? powerKw : powerPs}{' '}
            <span className="text-[10px] font-normal text-[var(--ink-3)]">{isEv ? 'kW' : 'PS'}</span>
          </span>
        </div>
        <div className="h-5 w-px bg-[var(--line)]" />
        <div className="flex flex-col leading-tight">
          <span className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-3)]">Torque</span>
          <span className="text-[13px] font-semibold font-mono-num text-[var(--ink)]">
            {torqueNm} <span className="text-[10px] font-normal text-[var(--ink-3)]">N·m</span>
          </span>
        </div>
        {(vtecActive || seqStage2) && (
          <>
            <div className="h-5 w-px bg-[var(--line)]" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-text)] whitespace-nowrap">
              {vtecActive ? 'i-VTEC' : 'Stage 2'}
            </span>
          </>
        )}
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onResetView}
          className="p-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-2)] hover:text-[var(--ink)] hover:border-[var(--line-2)] transition-colors"
          aria-label="Reset camera view"
          title="Reset Camera"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          onClick={onToggleSound}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
            soundOn
              ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
              : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)] hover:border-[var(--line-2)]'
          }`}
          aria-pressed={soundOn}
          title={soundOn ? 'Mute Engine Sound' : 'Enable Real-Time Engine Sound'}
        >
          {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{soundOn ? 'Sound On' : 'Sound'}</span>
        </button>

        {/* 3-mode Theme Toggle: Car Studio Color -> White -> Dark */}
        <button
          onClick={onCycleTheme}
          className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-2)] hover:text-[var(--ink)] hover:border-[var(--line-2)] transition-colors whitespace-nowrap"
          aria-label={themeTitle}
          title={themeTitle}
        >
          {themeMode === 'car' ? (
            <>
              <span
                className="w-3 h-3 rounded-full border border-black/25 shrink-0"
                style={{ backgroundColor: car.studioBg }}
              />
              <Palette className="w-3.5 h-3.5" />
            </>
          ) : themeMode === 'light' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
};
