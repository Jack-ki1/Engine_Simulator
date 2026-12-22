import type { CarSpec, ExhaustVoiceId, SoundProfileId } from '../data/cars';

export interface SurgeTimeline {
  t0: number;
  b: number;
  times: number[];
  end: number;
  rate: number;
  done: number;
  env: number;
}

export interface SimulationState {
  running: boolean;
  cranking: boolean;
  autoCrank: boolean;
  crankTime: number;
  catchAt: number;
  crankProgress: number; // 0..1 for Start button progress ring
  flare: number;
  shake: number;
  paused: boolean;
  slowMo: boolean;
  rpm: number;
  crankDeg: number; // 0..720 continuous
  turboAng: number;
  throttle: number; // live combined throttle 0..1
  throttleHold: number; // slider hold 0..1
  pedalActive: boolean;
  peakThrottle: number;
  load: number;
  boostBar: number; // relative gauge bar (negative vacuum at idle)
  turboSpool: number; // 0..1 normalized
  powerPs: number;
  torqueNm: number;
  hybridAssistKw: number;
  heatGlow: number; // 0..1 header/turbine thermal glow
  flameIntensity: number; // 0..1 overrun/limiter flame intensity
  limiterCut: boolean;
  vtecActive: boolean;
  seqStage2: boolean;
  voice: ExhaustVoiceId;
  soundProfile: SoundProfileId; // 'A' = General balanced, 'B' = Punchy tuned
  explode: number; // 0..1
  elapsed: number;
  surge: SurgeTimeline | null;
  flamesQueue: Array<{ at: number; amp: number; quiet?: boolean }>;
  cylCombustion: number[];
  activeCylinder: number;
  pressureTrace: Float32Array;
  traceHead: number;
  events: {
    fired: number[];
    surgeEvent: { times: number[]; b: number } | null;
    popIntensity: number;
  };
}

function sampleTorqueCurve(curve: Array<[number, number]>, ratio: number): number {
  const r = Math.max(0, Math.min(1, ratio));
  if (r <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [r0, t0] = curve[i - 1];
    const [r1, t1] = curve[i];
    if (r <= r1) {
      const f = (r - r0) / Math.max(0.0001, r1 - r0);
      return t0 + (t1 - t0) * f;
    }
  }
  return curve[curve.length - 1][1];
}

export function createSimulationState(car: CarSpec): SimulationState {
  const isEv = car.layout === 'ev';
  return {
    running: true,
    cranking: false,
    autoCrank: false,
    crankTime: 0,
    catchAt: isEv ? 0.05 : 0.92,
    crankProgress: 0,
    flare: 0,
    shake: isEv ? 0 : 0.1,
    paused: false,
    slowMo: false,
    rpm: car.idleRpm,
    crankDeg: 0,
    turboAng: 0,
    throttle: 0,
    throttleHold: 0,
    pedalActive: false,
    peakThrottle: 0,
    load: isEv ? 0.02 : 0.06,
    boostBar: isEv ? 0 : car.turboStyle === 'none' ? -0.68 : -0.66,
    turboSpool: isEv ? 0 : 0.06,
    powerPs: isEv ? 0 : Math.round(car.powerSystemPs * 0.04),
    torqueNm: isEv ? 0 : Math.round(car.torqueNm * 0.22),
    hybridAssistKw: 0,
    heatGlow: 0.04,
    flameIntensity: 0,
    limiterCut: false,
    vtecActive: false,
    seqStage2: false,
    voice: 'sport',
    soundProfile: 'A',
    explode: 0,
    elapsed: 0,
    surge: null,
    flamesQueue: [],
    cylCombustion: new Array(car.cylinders).fill(0),
    activeCylinder: car.firingOrder[0] ?? 1,
    pressureTrace: new Float32Array(120),
    traceHead: 0,
    events: { fired: [], surgeEvent: null, popIntensity: 0 },
  };
}

export function resetSimForCar(state: SimulationState, car: CarSpec): void {
  const isEv = car.layout === 'ev';
  state.rpm = state.running ? car.idleRpm : 0;
  state.cranking = false;
  state.autoCrank = false;
  state.crankTime = 0;
  state.crankProgress = 0;
  state.catchAt = isEv ? 0.05 : 0.88 + Math.random() * 0.22;
  state.crankDeg = 0;
  state.turboAng = 0;
  state.boostBar = isEv ? 0 : car.turboStyle === 'none' ? -0.68 : -0.66;
  state.turboSpool = isEv ? 0 : 0.06;
  state.heatGlow = isEv ? 0 : 0.06;
  state.flameIntensity = 0;
  state.flare = 0;
  state.peakThrottle = 0;
  state.load = isEv ? 0.02 : 0.06;
  state.limiterCut = false;
  state.vtecActive = false;
  state.seqStage2 = false;
  state.hybridAssistKw = 0;
  state.surge = null;
  state.flamesQueue.length = 0;
  state.cylCombustion = new Array(car.cylinders).fill(0);
  state.activeCylinder = car.firingOrder[0] ?? 1;
  state.pressureTrace.fill(0);
  state.traceHead = 0;
  state.events = { fired: [], surgeEvent: null, popIntensity: 0 };
}

/** Triggers a reliable ignition start (instant Ready for EV, crisp auto-crank catch for ICE) */
export function triggerStartIgnition(state: SimulationState, car: CarSpec): void {
  if (state.running) return;
  if (car.layout === 'ev') {
    state.running = true;
    state.cranking = false;
    state.autoCrank = false;
    state.crankProgress = 0;
    state.rpm = 0;
    return;
  }
  if (!state.cranking) {
    state.cranking = true;
    state.autoCrank = true;
    state.crankTime = 0;
    state.crankProgress = 0;
    state.catchAt = car.layout === 'v12' || car.id === 'f1_2026' ? 0.72 : 0.86 + Math.random() * 0.2;
  }
}

export function stepSimulation(
  state: SimulationState,
  car: CarSpec,
  dtRaw: number,
  targetRpmOverride: number | null = null,
): void {
  const dt = Math.min(0.05, Math.max(0.001, dtRaw));
  state.elapsed += dt;
  const isEv = car.layout === 'ev';
  const simDt = state.paused ? 0 : dt * (state.slowMo ? 0.14 : 1.0);
  state.events.fired.length = 0;
  state.events.surgeEvent = null;
  state.events.popIntensity = 0;

  // Throttle command
  let targetThrottle = state.pedalActive ? 1.0 : state.throttleHold;
  if (targetRpmOverride !== null) {
    const err = targetRpmOverride - state.rpm;
    targetThrottle = Math.max(0, Math.min(1, err / 2600 + (targetRpmOverride / Math.max(1000, car.redlineRpm)) * 0.42));
  }
  const kt = targetThrottle > state.throttle ? 16 : 22;
  state.throttle += (targetThrottle - state.throttle) * (1 - Math.exp(-dt * kt));
  state.peakThrottle = Math.max(state.throttle, state.peakThrottle - dt * 1.8);
  state.flare = Math.max(0, state.flare - dt * 0.9);

  // Starter cranking (guaranteed catch on single click OR hold)
  if (state.cranking && !state.running) {
    if (isEv) {
      state.running = true;
      state.cranking = false;
      state.autoCrank = false;
      state.crankProgress = 0;
    } else {
      state.crankTime += dt;
      state.crankProgress = Math.max(0, Math.min(1, state.crankTime / Math.max(0.2, state.catchAt)));
      const lump = 138 + 28 * Math.sin(state.crankDeg * (Math.PI / 180) * 3 + 1.2) + 8 * Math.sin(state.elapsed * 31);
      state.rpm += (lump - state.rpm) * (1 - Math.exp(-dt * 11));
      if (state.crankTime >= state.catchAt) {
        state.running = true;
        state.cranking = false;
        state.autoCrank = false;
        state.crankProgress = 1;
        state.flare = 1.0;
        state.rpm = Math.max(state.rpm, Math.min(car.idleRpm * 0.7, 520));
        state.catchAt = 0.88 + Math.random() * 0.2;
      }
    }
  } else if (!state.running) {
    state.crankProgress = 0;
    if (isEv) {
      state.rpm *= Math.exp(-dt * 6);
      if (state.rpm < 5) state.rpm = 0;
    } else {
      state.rpm -= (state.rpm > 300 ? 950 : 420) * dt * (1 + 0.5 * Math.sin(state.crankDeg * (Math.PI / 180) * 3));
      if (state.rpm < 2) state.rpm = 0;
    }
    state.boostBar += (0 - state.boostBar) * (1 - Math.exp(-dt * 4));
    state.turboSpool += (0 - state.turboSpool) * (1 - Math.exp(-dt * 2.4));
    state.heatGlow += (0 - state.heatGlow) * (1 - Math.exp(-dt * 0.28));
    state.flameIntensity *= Math.exp(-dt * 14);
    state.powerPs = 0;
    state.torqueNm = 0;
    state.hybridAssistKw = 0;
    state.load = 0;
    state.limiterCut = false;
  } else {
    state.crankProgress = 0;
  }

  // Engine / motor speed dynamics
  if (!state.paused && state.running) {
    if (targetRpmOverride !== null) {
      state.rpm += (targetRpmOverride - state.rpm) * (1 - Math.exp(-dt * 5.2));
    } else if (isEv) {
      const target = car.redlineRpm * Math.pow(Math.max(0, state.throttle), 0.72);
      const k = target > state.rpm ? 2.8 + 2.2 * state.throttle : 1.75;
      state.rpm += (target - state.rpm) * (1 - Math.exp(-dt * k));
      if (state.rpm < 2 && state.throttle < 0.01) state.rpm = 0;
      state.limiterCut = state.rpm >= car.redlineRpm * 0.992;
      state.rpm = Math.max(0, Math.min(car.limiterRpm, state.rpm));
    } else {
      const span = Math.max(1000, car.redlineRpm - car.idleRpm);
      const target = car.idleRpm + (span + 350) * Math.pow(Math.max(0, state.throttle), 0.8) + 620 * state.flare;
      const up = target > state.rpm;
      const k = (up ? 1.5 + 1.6 * state.turboSpool + 0.8 * state.throttle + 6 * state.flare : 1.25) / Math.max(0.55, car.inertia * 0.9);
      let d = (target - state.rpm) * (1 - Math.exp(-dt * k));
      const maxUp = (7600 / car.inertia) * dt;
      const maxDn = (5400 / car.inertia) * dt;
      d = Math.max(-maxDn, Math.min(maxUp, d));
      state.rpm += d;

      // Subtle idle hunt (extra character for rotary & cross-plane V8/V4)
      if (state.throttle < 0.025 && state.rpm < car.idleRpm * 1.25) {
        state.rpm += (Math.sin(state.elapsed * 7.3) * 0.9 + Math.sin(state.elapsed * 2.1) * 0.7) * (1 + car.acoustic.idleChop * 12);
      }

      // Rev limiter cut + flame
      if (state.rpm >= car.limiterRpm) {
        state.limiterCut = true;
        state.rpm = car.limiterRpm - 140 - Math.random() * 120;
        if (Math.random() < (state.soundProfile === 'B' ? 0.72 : 0.52) && car.acoustic.popFactor > 0.15) {
          state.flamesQueue.push({ at: state.elapsed + 0.025, amp: 0.55 + 0.45 * Math.random() });
        }
      } else {
        state.limiterCut = state.limiterCut && state.rpm > car.limiterRpm - 85;
      }
      state.rpm = Math.max(car.idleRpm * 0.82, Math.min(car.limiterRpm + 20, state.rpm));
    }

    // Engine block vibration shake
    const shT = isEv ? 0.015 * (state.rpm / Math.max(1000, car.redlineRpm)) : state.cranking ? 1.0 : state.running ? 0.1 + 1.3 * state.flare : state.rpm > 5 ? 0.7 : 0;
    state.shake += (shT - state.shake) * (1 - Math.exp(-dt * 12));

    const rn = Math.max(0, Math.min(1, (state.rpm - car.idleRpm) / Math.max(1000, car.redlineRpm - car.idleRpm)));
    if (isEv) {
      state.turboSpool = 0;
      state.boostBar = 0;
      state.heatGlow = 0;
      state.flameIntensity = 0;
      state.surge = null;
      state.vtecActive = false;
      state.seqStage2 = false;
      state.load = Math.max(0.02, Math.min(1, state.throttle * (0.45 + 0.55 * rn)));
      const baseTq = sampleTorqueCurve(car.torqueCurve, rn) * car.torqueNm;
      state.torqueNm = Math.round(state.throttle < 0.01 ? 0 : baseTq * state.throttle);
      state.hybridAssistKw = Math.round(car.hybridKw * Math.pow(state.throttle, 0.85) * Math.min(1, 0.35 + rn * 0.85));
      state.powerPs = Math.round(Math.min(car.powerSystemPs, state.hybridAssistKw * 1.3596));
    } else {
      if (car.turboStyle === 'none') {
        state.turboSpool = 0;
        state.boostBar = -0.68 + state.throttle * 0.67;
      } else {
        const isET = car.turboStyle === 'eturbo';
        const spoolRpm = isET ? 1400 : car.turboStyle === 'sequential' ? 2200 : 2600;
        const tt = Math.max(0, Math.min(1, (state.rpm - spoolRpm) / 3200)) * (0.2 + 0.8 * Math.pow(state.throttle, 0.5));
        const tk = tt > state.turboSpool ? (isET ? 6.5 : 1.5 + 1.2 * rn) : state.surge ? 3.2 : 0.9;
        state.turboSpool += (tt - state.turboSpool) * (1 - Math.exp(-dt * tk));
        const pc = car.maxBoostBar * Math.pow(state.turboSpool, 1.5);
        let mapT = (-0.68 + (pc + 0.68) * Math.pow(state.throttle, 0.3)) * Math.min(1, state.rpm / 500);
        if (state.surge) {
          const ph = Math.sin((state.elapsed - state.surge.t0) * state.surge.rate * Math.PI * 2);
          mapT += 0.12 * state.surge.b * Math.max(0, ph) * state.surge.env;
        }
        state.boostBar += (mapT - state.boostBar) * (1 - Math.exp(-dt * 14));
      }

      // Lift-off compressor surge chirp timeline
      if (
        car.turboStyle !== 'none' &&
        !state.surge &&
        targetThrottle < 0.12 &&
        state.peakThrottle > 0.42 &&
        state.turboSpool > 0.3
      ) {
        const b = Math.max(0.25, Math.min(1, state.turboSpool));
        const isB = state.soundProfile === 'B';
        const n = Math.round((isB ? 8 : 6) + 6 * Math.min(1, (b - 0.2) / 0.7));
        let t = 0.04;
        let rate = (isB ? 14 : 17) + 7 * b;
        const times: number[] = [];
        for (let i = 0; i < n; i++) {
          times.push(t);
          t += (1 / rate) * (isB ? 0.85 + 0.3 * Math.random() : 1);
          rate *= isB ? 0.96 : 0.9;
        }
        state.surge = { t0: state.elapsed, b, times, end: t + 0.35, rate: (isB ? 14 : 17) + 7 * b, done: 0, env: 1 };
        state.peakThrottle = 0;
        state.events.surgeEvent = { times, b };
        if (state.rpm > car.redlineRpm * 0.42 && car.acoustic.popFactor > 0.2) {
          const nf = (isB ? 3 : 2) + Math.round(2 * b + Math.random());
          for (let i = 0; i < nf; i++) {
            state.flamesQueue.push({
              at: state.elapsed + 0.12 + i * (0.1 + Math.random() * 0.11),
              amp: Math.min(1, (0.55 + 0.45 * b) * (1 - 0.16 * i) * (isB ? 1.18 : 1)),
              quiet: false,
            });
          }
        }
      }
      if (state.surge) {
        const el = state.elapsed - state.surge.t0;
        state.surge.env = Math.max(0, Math.min(1, 1 - el / state.surge.end));
        if (el > state.surge.end) state.surge = null;
      }

      while (state.flamesQueue.length && state.flamesQueue[0].at <= state.elapsed) {
        const f = state.flamesQueue.shift()!;
        state.flameIntensity = Math.max(state.flameIntensity, f.amp);
        if (!f.quiet) state.events.popIntensity = Math.max(state.events.popIntensity, f.amp);
      }
      state.flameIntensity = Math.max(0, state.flameIntensity - dt * 7);

      state.vtecActive = Boolean(car.acoustic.vtecRpm && state.rpm >= car.acoustic.vtecRpm && state.throttle > 0.2);
      state.seqStage2 = Boolean(car.acoustic.seqTurboRpm && state.rpm >= car.acoustic.seqTurboRpm);

      const boostGain = car.turboStyle === 'none' ? 1.0 : 0.52 + 0.48 * Math.max(0, Math.min(1, state.boostBar / Math.max(0.2, car.maxBoostBar)));
      state.load = Math.max(0.06, Math.min(1, Math.pow(state.throttle, 0.8) * (0.25 + 0.75 * boostGain) + 0.06 * (1 - state.throttle)));
      const baseTq = sampleTorqueCurve(car.torqueCurve, state.rpm / Math.max(1000, car.redlineRpm)) * car.torqueNm;
      state.torqueNm = Math.round(state.limiterCut ? 0 : baseTq * (state.throttle < 0.02 ? 0.06 : Math.pow(state.throttle, 0.75) * boostGain));
      state.powerPs = Math.round(Math.min(car.powerSystemPs, (state.torqueNm * state.rpm) / 7023));
      state.hybridAssistKw = car.isHybrid
        ? Math.round(car.hybridKw * Math.min(1, state.throttle * 1.1) * (0.45 + 0.55 * (1 - rn * 0.35)))
        : 0;

      const heatTarget = Math.min(1, Math.pow(rn, 1.7) * (0.38 + 0.62 * state.throttle) + Math.max(0, state.boostBar) * 0.18);
      state.heatGlow += (heatTarget - state.heatGlow) * (1 - Math.exp(-dt * (heatTarget > state.heatGlow ? 0.85 : 0.3)));
    }
  }

  // Advance master crank / rotor clock
  const prevDeg = state.crankDeg;
  const degPerSec = state.slowMo ? (state.rpm > 20 ? 120 : 0) : isEv ? state.rpm * 0.35 : state.rpm * 6;
  const deltaDeg = state.paused ? 0 : degPerSec * simDt;
  state.crankDeg = (prevDeg + deltaDeg) % 720;
  if (!state.paused) {
    state.turboAng += (state.slowMo ? 0.15 : 1) * (5 + 150 * state.turboSpool) * dt;
  }

  if (isEv) {
    const phase = (state.rpm / Math.max(1000, car.redlineRpm)) * (0.3 + 0.7 * state.throttle);
    for (let i = 0; i < car.cylinders; i++) {
      state.cylCombustion[i] = phase * (0.7 + 0.3 * Math.sin(state.elapsed * 20 + i * Math.PI));
    }
    state.activeCylinder = 1 + (Math.floor(state.elapsed * 6) % 2);
  } else {
    for (let i = 0; i < car.cylinders; i++) {
      const phase = car.firingPhasesDeg[i] ?? 0;
      const crossed =
        (phase >= prevDeg && phase < prevDeg + deltaDeg) ||
        (phase + 720 >= prevDeg && phase + 720 < prevDeg + deltaDeg);
      if (crossed && !state.limiterCut && state.running) {
        state.cylCombustion[i] = 1.0;
        state.activeCylinder = i + 1;
        state.events.fired.push(i);
      } else {
        state.cylCombustion[i] *= Math.exp(-dt * (state.slowMo ? 2.4 : 11));
      }
    }
  }

  // Record live pressure trace sample (EV shows sinusoidal AC phase torque wave!)
  if (!state.paused) {
    if (isEv) {
      const amp = state.running ? Math.min(1, 0.08 + state.throttle * 0.85) : 0;
      const freq = 0.08 + (state.rpm / Math.max(1000, car.redlineRpm)) * 0.42;
      state.pressureTrace[state.traceHead] = Math.max(0.02, Math.min(0.98, 0.5 + Math.sin(state.elapsed * 18 * (0.4 + freq * 5)) * amp * 0.42));
    } else {
      const afterTdc = (state.crankDeg - (car.firingPhasesDeg[0] ?? 0) + 720) % 720;
      const comp = afterTdc >= 540 ? 0.03 + 0.3 * Math.pow((afterTdc - 540) / 180, 3) * (0.6 + 0.4 * state.load) : 0.03;
      let spike = 0;
      if (afterTdc < 180) {
        const cP = 0.33 * (0.6 + 0.4 * state.load);
        const pk = !state.limiterCut ? 0.5 + 0.48 * state.load : cP;
        spike = afterTdc < 16 ? cP + (pk - cP) * (afterTdc / 16) : 0.03 + (pk - 0.03) * Math.pow(1 / (1 + (afterTdc - 16) / 26), 1.35);
      }
      state.pressureTrace[state.traceHead] = Math.min(1, Math.max(comp, spike));
    }
    state.traceHead = (state.traceHead + 1) % state.pressureTrace.length;
  }
}
