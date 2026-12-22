import React from 'react';
import { Eye, EyeOff, Tag, Wind, Layers, RotateCw, X } from 'lucide-react';
import { CORE_ASSEMBLIES, type CarSpec } from '../data/cars';
import type { PartRecord } from '../engine/engineBuilder';

interface SidePanelProps {
  car: CarSpec;
  parts: PartRecord[];
  selectedPartId: string | null;
  onSelectPart: (part: PartRecord | null) => void;
  assemblyVis: Record<string, boolean>;
  onToggleAssembly: (id: string) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  showAirflow: boolean;
  onToggleAirflow: () => void;
  cutaway: boolean;
  onToggleCutaway: () => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  onCloseMobile: () => void;
}

export const SidePanel: React.FC<SidePanelProps> = ({
  car,
  parts,
  selectedPartId,
  onSelectPart,
  assemblyVis,
  onToggleAssembly,
  showLabels,
  onToggleLabels,
  showAirflow,
  onToggleAirflow,
  cutaway,
  onToggleCutaway,
  autoRotate,
  onToggleAutoRotate,
  onCloseMobile,
}) => {
  const presentAssemblies = CORE_ASSEMBLIES.filter((a) =>
    parts.some((p) => p.assembly === a.id),
  );

  return (
    <aside className="w-[248px] shrink-0 h-full border-r border-[var(--line)] bg-[var(--shell)] flex flex-col overflow-hidden z-20">
      <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-3)]">
          Inspector · {car.engineCode}
        </span>
        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1 rounded text-[var(--ink-3)] hover:text-[var(--ink)]"
          aria-label="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto studio-scroll p-3 space-y-5">
        {/* Display Toggles */}
        <div>
          <div className="px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-3)] mb-2">
            Display
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={onToggleCutaway}
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                cutaway
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                  : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Cutaway</span>
            </button>
            <button
              onClick={onToggleAirflow}
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                showAirflow
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                  : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <Wind className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Airflow</span>
            </button>
            <button
              onClick={onToggleLabels}
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                showLabels
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                  : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <Tag className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Labels</span>
            </button>
            <button
              onClick={onToggleAutoRotate}
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                autoRotate
                  ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                  : 'bg-[var(--surface)] border-[var(--line)] text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Orbit</span>
            </button>
          </div>
        </div>

        {/* Assemblies Visibility */}
        <div>
          <div className="px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-3)] mb-1.5">
            Assemblies
          </div>
          <div className="space-y-0.5">
            {presentAssemblies.map((asm) => {
              const visible = assemblyVis[asm.id] !== false;
              return (
                <button
                  key={asm.id}
                  onClick={() => onToggleAssembly(asm.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                    visible
                      ? 'text-[var(--ink)] hover:bg-[var(--surface)]'
                      : 'text-[var(--ink-3)] opacity-60 hover:bg-[var(--surface)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: asm.color }}
                    />
                    <span className="truncate">{asm.label}</span>
                  </span>
                  {visible ? (
                    <Eye className="w-3.5 h-3.5 text-[var(--ink-3)] shrink-0" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-[var(--ink-3)] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Parts List */}
        <div>
          <div className="px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-3)] mb-1.5">
            Components ({parts.length})
          </div>
          <div className="space-y-0.5">
            {parts.map((part) => {
              const active = selectedPartId === part.id;
              return (
                <button
                  key={part.id}
                  onClick={() => onSelectPart(active ? null : part)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors truncate ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-medium'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
                  }`}
                >
                  {part.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
};
