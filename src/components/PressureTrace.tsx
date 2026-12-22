import React, { useEffect, useRef } from 'react';

interface PressureTraceProps {
  trace: Float32Array;
  head: number;
  running: boolean;
  dark: boolean;
  redline: boolean;
  isEv?: boolean;
}

export const PressureTrace: React.FC<PressureTraceProps> = ({
  trace,
  head,
  running,
  dark,
  redline,
  isEv = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle oscilloscope grid
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,19,32,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h - 7);
    ctx.lineTo(w, h - 7);
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.moveTo(0, 8);
    ctx.lineTo(w, 8);
    for (let x = w / 4; x < w; x += w / 4) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    ctx.stroke();

    const len = trace.length;
    let peak = 0;
    ctx.beginPath();
    for (let i = 0; i < len; i++) {
      const idx = (head + i) % len;
      const val = running ? trace[idx] : 0;
      if (Math.abs(val) > peak) peak = Math.abs(val);
      const x = (i / (len - 1)) * w;
      const y = isEv ? h * 0.5 - (val - 0.5) * (h - 14) : h - 7 - val * (h - 14);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    const lineColor = isEv
      ? '#06b6d4'
      : redline
        ? '#ef4432'
        : dark
          ? '#60a5fa'
          : '#2468b8';
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 1.75;
    ctx.stroke();

    if (!isEv) {
      ctx.lineTo(w, h - 7);
      ctx.lineTo(0, h - 7);
      ctx.closePath();
      ctx.fillStyle = redline
        ? 'rgba(239,68,50,0.18)'
        : dark
          ? 'rgba(96,165,250,0.15)'
          : 'rgba(36,104,184,0.13)';
      ctx.fill();
    }

    // Peak marker dot
    if (running && peak > 0.05) {
      ctx.fillStyle = lineColor;
      ctx.beginPath();
      ctx.arc(w - 3, isEv ? h * 0.5 - (trace[(head + len - 1) % len] - 0.5) * (h - 14) : h - 7 - trace[(head + len - 1) % len] * (h - 14), 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [trace, head, running, dark, redline, isEv]);

  const peakBar = running
    ? Math.round(
        Math.max(0, Math.min(1, trace[(head + trace.length - 1) % trace.length])) * 100,
      )
    : 0;

  return (
    <div className="flex flex-col gap-1 w-[142px] sm:w-[154px] shrink-0">
      <div className="flex items-center justify-between text-[9.5px] uppercase tracking-[0.11em] font-semibold text-[var(--ink-3)]">
        <span>{isEv ? 'AC Phase' : 'Cyl 1 P–θ'}</span>
        <span className="font-mono-num text-[var(--ink-2)]">
          {running ? `${peakBar}%` : 'OFF'}
        </span>
      </div>
      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden h-[52px]">
        <canvas ref={canvasRef} width={154} height={52} className="w-full h-full block" />
      </div>
    </div>
  );
};
