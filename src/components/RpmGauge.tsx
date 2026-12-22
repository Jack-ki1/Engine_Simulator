import React from 'react';

interface RpmGaugeProps {
  rpm: number;
  redlineRpm: number;
  maxGaugeRpm: number;
  boostBar: number;
  maxBoostBar: number;
  isTurbo: boolean;
  isEv?: boolean;
  powerKw?: number;
  maxPowerKw?: number;
  limiterCut: boolean;
}

export const RpmGauge: React.FC<RpmGaugeProps> = ({
  rpm,
  redlineRpm,
  maxGaugeRpm,
  boostBar,
  maxBoostBar,
  isTurbo,
  isEv = false,
  powerKw = 0,
  maxPowerKw = 350,
  limiterCut,
}) => {
  const cx = 74;
  const cy = 70;
  const outerR = 62;
  const tickR = 54;
  const numR = 40;
  const innerArcR = 30;
  const startAng = 135;
  const sweep = 270;

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const polar = (rad: number, radius: number) => ({
    x: cx + Math.cos(rad) * radius,
    y: cy + Math.sin(rad) * radius,
  });

  const arcPath = (fracStart: number, fracEnd: number, radius: number) => {
    const f0 = Math.max(0, Math.min(1, fracStart));
    const f1 = Math.max(0, Math.min(1, fracEnd));
    const a0 = toRad(startAng + sweep * f0);
    const a1 = toRad(startAng + sweep * f1);
    const p0 = polar(a0, radius);
    const p1 = polar(a1, radius);
    const large = Math.abs(f1 - f0) * sweep > 180 ? 1 : 0;
    return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  };

  const maxK = Math.max(4, Math.round(maxGaugeRpm / 1000));
  const majorStep = maxK >= 14 ? 2 : 1;
  const minorPerMajor = majorStep === 2 ? 4 : 2;
  const totalMinor = Math.floor(maxK / majorStep) * minorPerMajor;

  const rpmFrac = Math.max(0, Math.min(1, rpm / Math.max(1, maxGaugeRpm)));
  const redFrac = Math.max(0, Math.min(1, redlineRpm / Math.max(1, maxGaugeRpm)));
  const inRed = !isEv && (rpm >= redlineRpm * 0.94 || limiterCut);

  const innerFrac = isEv
    ? Math.max(0, Math.min(1, powerKw / Math.max(1, maxPowerKw)))
    : isTurbo
      ? Math.max(0, Math.min(1, (boostBar + 0.7) / (maxBoostBar + 0.7)))
      : Math.max(0, Math.min(1, (boostBar + 0.7) / 0.7));

  const needleRad = toRad(startAng + sweep * rpmFrac);
  const tip = polar(needleRad, tickR - 2);
  const tail = polar(needleRad + Math.PI, 12);
  const left = polar(needleRad - Math.PI / 2, 2.8);
  const right = polar(needleRad + Math.PI / 2, 2.8);

  // 5-LED motorsport shift light strip above center dial
  const shiftThresholds = isEv
    ? [0.35, 0.55, 0.72, 0.86, 0.95]
    : [0.68, 0.77, 0.85, 0.91, 0.95];
  const shiftColors = ['#22c55e', '#22c55e', '#f59e0b', '#f97316', '#ef4444'];

  const majorTicks: Array<{ val: number; frac: number }> = [];
  for (let v = 0; v <= maxK; v += majorStep) {
    majorTicks.push({ val: v, frac: (v * 1000) / Math.max(1, maxGaugeRpm) });
  }

  return (
    <div className="relative flex flex-col items-center justify-center w-[148px] shrink-0 select-none">
      <svg
        width="148"
        height="122"
        viewBox="0 0 148 122"
        aria-label={isEv ? `Motor ${Math.round(rpm)} RPM` : `Engine ${Math.round(rpm)} RPM`}
      >
        <defs>
          <radialGradient id="tachFace" cx="50%" cy="42%" r="60%">
            <stop offset="0%" stopColor="var(--surface-elev)" />
            <stop offset="100%" stopColor="var(--surface)" />
          </radialGradient>
        </defs>

        {/* Outer metallic dial bezel */}
        <circle
          cx={cx}
          cy={cy}
          r={outerR}
          fill="url(#tachFace)"
          stroke="var(--line-2)"
          strokeWidth="2.5"
        />
        <circle
          cx={cx}
          cy={cy}
          r={outerR - 3.5}
          fill="none"
          stroke="var(--line)"
          strokeWidth="0.75"
        />

        {/* Track & Redline band */}
        <path
          d={arcPath(0, 1, tickR)}
          fill="none"
          stroke="var(--line)"
          strokeWidth="4.5"
          strokeLinecap="butt"
        />
        {!isEv && (
          <path
            d={arcPath(redFrac, 1, tickR)}
            fill="none"
            stroke="#ef4432"
            strokeOpacity="0.82"
            strokeWidth="5"
            strokeLinecap="butt"
          />
        )}
        {/* Active swept highlight arc */}
        {rpmFrac > 0.005 && (
          <path
            d={arcPath(0, rpmFrac, tickR)}
            fill="none"
            stroke={inRed ? '#ef4432' : isEv ? '#0ea5e9' : 'var(--accent)'}
            strokeOpacity={inRed ? 0.95 : 0.45}
            strokeWidth="3.2"
          />
        )}

        {/* Inner boost / kW micro arc */}
        <path
          d={arcPath(0.08, 0.92, innerArcR)}
          fill="none"
          stroke="var(--line)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {innerFrac > 0.01 && (
          <path
            d={arcPath(0.08, 0.08 + innerFrac * 0.84, innerArcR)}
            fill="none"
            stroke={isEv ? '#06b6d4' : isTurbo && boostBar > 0.05 ? 'var(--cool)' : 'var(--ink-3)'}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        )}

        {/* Minor ticks */}
        {Array.from({ length: totalMinor + 1 }).map((_, idx) => {
          const frac = (idx / totalMinor) * ((Math.floor(maxK / majorStep) * majorStep * 1000) / Math.max(1, maxGaugeRpm));
          if (frac > 1.001) return null;
          const rad = toRad(startAng + sweep * frac);
          const p1 = polar(rad, tickR + 2.5);
          const p2 = polar(rad, tickR - 2.5);
          const isR = !isEv && frac >= redFrac;
          return (
            <line
              key={`mn-${idx}`}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke={isR ? '#ef4432' : 'var(--ink-3)'}
              strokeWidth="0.9"
              opacity={0.75}
            />
          );
        })}

        {/* Major ticks + numeric labels (x1000 RPM) */}
        {majorTicks.map(({ val, frac }) => {
          const rad = toRad(startAng + sweep * frac);
          const p1 = polar(rad, tickR + 3);
          const p2 = polar(rad, tickR - 6.5);
          const pn = polar(rad, numR);
          const isR = !isEv && frac >= redFrac - 0.001;
          return (
            <g key={`mj-${val}`}>
              <line
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={isR ? '#ef4432' : 'var(--ink)'}
                strokeWidth="1.9"
              />
              <text
                x={pn.x}
                y={pn.y + 3}
                textAnchor="middle"
                fill={isR ? '#ef4432' : 'var(--ink)'}
                fontSize="8.8"
                fontWeight="700"
                className="font-mono-num"
              >
                {val}
              </text>
            </g>
          );
        })}

        {/* 5-LED Motorsport Shift Light Array */}
        {shiftThresholds.map((th, i) => {
          const on = rpmFrac >= th;
          const x = cx - 18 + i * 9;
          return (
            <circle
              key={`led-${i}`}
              cx={x}
              cy={cy - 18}
              r="2.4"
              fill={on ? shiftColors[i] : 'var(--line-2)'}
              opacity={on ? 1 : 0.45}
            />
          );
        })}

        {/* Units label */}
        <text
          x={cx}
          y={cy - 8}
          textAnchor="middle"
          fill="var(--ink-3)"
          fontSize="6.5"
          fontWeight="600"
          letterSpacing="0.08em"
        >
          {isEv ? 'MOTOR ×1000' : 'RPM ×1000'}
        </text>

        {/* Tapered motorsport needle + counterweight */}
        <polygon
          points={`${tail.x.toFixed(1)},${tail.y.toFixed(1)} ${left.x.toFixed(1)},${left.y.toFixed(1)} ${tip.x.toFixed(1)},${tip.y.toFixed(1)} ${right.x.toFixed(1)},${right.y.toFixed(1)}`}
          fill={inRed ? '#ff3b2d' : isEv ? '#0ea5e9' : '#e0301e'}
        />
        <circle cx={cx} cy={cy} r="6.2" fill="var(--ink)" />
        <circle cx={cx} cy={cy} r="2.6" fill="var(--surface-elev)" />

        {/* Digital RPM & Boost/kW readout window */}
        <rect
          x={cx - 28}
          y={cy + 20}
          width="56"
          height="19"
          rx="4"
          fill="var(--shell)"
          stroke="var(--line)"
          strokeWidth="0.9"
        />
        <text
          x={cx}
          y={cy + 33}
          textAnchor="middle"
          fill={inRed ? '#ef4432' : 'var(--ink)'}
          fontSize="11.5"
          fontWeight="700"
          className="font-mono-num"
        >
          {Math.round(rpm).toLocaleString()}
        </text>
        <text
          x={cx}
          y={cy + 47}
          textAnchor="middle"
          fill="var(--ink-3)"
          fontSize="6.8"
          fontWeight="600"
          letterSpacing="0.08em"
          className="font-mono-num"
        >
          {isEv
            ? `${Math.round(powerKw)} kW`
            : `${boostBar >= 0 ? '+' : ''}${boostBar.toFixed(2)} BAR`}
        </text>
      </svg>
    </div>
  );
};
