import React from 'react';
import { X, Gauge, Flame, Zap, Disc } from 'lucide-react';
import type { CarSpec } from '../data/cars';
import { getCarModelAttribution } from '../engine/carModelLoader';

interface SpecsModalProps {
  car: CarSpec;
  onClose: () => void;
}

export const SpecsModal: React.FC<SpecsModalProps> = ({ car, onClose }) => {
  const modelCredit = getCarModelAttribution(car.id);
  const rows: Array<[string, string]> = [
    ['Engine Code', car.engineCode],
    ['Architecture', car.layoutLabel],
    ['Displacement', `${car.displacementCc.toLocaleString()} cc`],
    ['Bore × Stroke', `${car.boreMm.toFixed(1)} × ${car.strokeMm.toFixed(1)} mm`],
    ['Compression', car.compression],
    ['Valvetrain', car.valvetrain],
    ['Induction', car.aspirationLabel],
    ['Peak Boost', car.maxBoostBar > 0 ? `${car.maxBoostBar.toFixed(2)} bar gauge` : 'Atmospheric (NA)'],
    ['Output (System)', `${car.powerSystemPs} PS @ ${car.powerRpm}`],
    ...(car.isHybrid ? ([['Output (ICE)', `${car.powerIcePs} PS (${car.hybridLabel})`]] as Array<[string, string]>) : []),
    ['Peak Torque', `${car.torqueNm} N·m @ ${car.torqueRpm}`],
    ['Firing Order', car.firingOrderText],
    ['Firing Interval', `${car.firingIntervalDeg}° crank`],
    ['Redline / Cut', `${car.redlineRpm.toLocaleString()} / ${car.limiterRpm.toLocaleString()} rpm`],
    ['Idle Speed', `${car.idleRpm.toLocaleString()} rpm`],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${car.make} ${car.model} technical specifications`}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-[var(--line-2)] bg-[var(--shell)] shadow-[var(--shadow-shell)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[var(--line)]">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--accent-text)]">
              {car.year} · {car.chassis} · {car.badge}
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-[var(--ink)] mt-0.5">
              {car.make} {car.model}
            </h2>
            <p className="text-sm text-[var(--ink-2)]">{car.engineTitle}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--surface)] transition-colors"
            aria-label="Close specifications"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto studio-scroll space-y-5">
          {/* Quick KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-[var(--ink-3)]">
                <Flame className="w-3.5 h-3.5 text-[var(--accent-text)]" /> Power
              </div>
              <div className="text-lg font-semibold font-mono-num mt-1">{car.powerSystemPs} PS</div>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-[var(--ink-3)]">
                <Gauge className="w-3.5 h-3.5 text-[var(--cool)]" /> Torque
              </div>
              <div className="text-lg font-semibold font-mono-num mt-1">{car.torqueNm} N·m</div>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-[var(--ink-3)]">
                <Disc className="w-3.5 h-3.5 text-[var(--warn)]" /> Redline
              </div>
              <div className="text-lg font-semibold font-mono-num mt-1">{car.redlineRpm.toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-[var(--ink-3)]">
                <Zap className="w-3.5 h-3.5 text-[var(--hybrid)]" /> Drive
              </div>
              <div className="text-lg font-semibold mt-1">{car.isHybrid ? 'Hybrid' : car.turboStyle === 'none' ? 'NA' : 'Turbo'}</div>
            </div>
          </div>

          {/* Spec table */}
          <div className="rounded-xl border border-[var(--line)] overflow-hidden divide-y divide-[var(--line)]">
            {rows.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                <span className="text-[var(--ink-3)]">{k}</span>
                <span className="text-[var(--ink)] font-medium font-mono-num text-right">{v}</span>
              </div>
            ))}
          </div>

          {/* Engineering highlights */}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-3)] mb-2">
              Engineering &amp; Acoustic Signature
            </div>
            <ul className="space-y-1.5 text-sm text-[var(--ink-2)]">
              {car.highlights.map((h) => (
                <li key={h} className="flex items-start gap-2">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>

          {modelCredit && (
            <div className="pt-3 border-t border-[var(--line)] text-[11px] text-[var(--ink-3)] flex flex-wrap items-center justify-between gap-2">
              <span>
                3D Exterior: <span className="text-[var(--ink-2)]">{modelCredit.modelName}</span> by {modelCredit.author} ({modelCredit.license})
              </span>
              <a
                href={modelCredit.source}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent-text)] hover:underline"
              >
                Source
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
