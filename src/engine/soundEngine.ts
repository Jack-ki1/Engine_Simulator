import type { CarSpec, ExhaustVoiceId, SoundProfileId } from '../data/cars';

export interface DSPProfile {
  id: string;
  fire: number[];
  bankMap: number[];
  /** Per-cylinder primary exhaust runner delay in milliseconds */
  runnerMs: number[];
  /** Per-cylinder pulse amplitude scaling */
  base: number[];
  baseD: number[];
  idle: number;
  redline: number;
  /** Left/right collector manifold delay in ms */
  mfMs: [number, number];
  /** Main exhaust pipe waveguide lengths in ms */
  pipeMs: number;
  pipe2Ms: number;
  /** X-pipe / H-pipe cross-bank coupling (0 = dual isolated pipes, 0.75 = tight merge) */
  crossMix: number;
  /** Feedback coefficient on main tailpipe waveguide */
  pipeFb: number;
  /** Soft analog pipe saturation drive (warm harmonic richness, zero buzz) */
  pipeDrive: number;
  /** Even-order tube warmth bias */
  warmBias: number;
  /** Phase-locked harmonic-order spectrum: [orderMultiplier, amplitude, bankPhaseShiftRad] */
  orders: Array<[number, number, number]>;
  /** Extra upper orders unlocked when VTEC crosses over (or high-load scream) */
  vtecOrders: Array<[number, number, number]>;
  /** How much harmonic-order chord blends with raw physical pressure pulses (0.2..0.85) */
  orderMix: number;
  /** Valve timing angles (deg in 0..720 cycle) */
  exOpen: number;
  exClose: number;
  inOpen: number;
  inClose: number;
  hasValves: boolean;
  isRotary: boolean;
  isEv?: boolean;
  hasTurbo: boolean;
  /** RPM for VTEC cam-profile changeover (0 = none) */
  vtecRpm: number;
  /** RPM for sequential secondary turbo online transition (0 = none) */
  seqTurboRpm: number;
  turboFreqBase: number;
  turboFreqSpan: number;
  turboGain: number;
  eMotorGain: number;
  eMotorScale: number;
  /** 4-band tuned exhaust body/Helmholtz formant resonators [freqHz, q, gain] */
  formants: Array<[number, number, number]>;
  /** Dynamic low-pass brightness curve */
  fcBase: number;
  fcThr: number;
  fcRpm: number;
  /** Intake Helmholtz airbox resonance */
  inFreqBase: number;
  inFreqSpan: number;
  inGain: number;
  /** Turbulent brown/pink exhaust gas rush */
  roarFreq: number;
  roarGain: number;
  /** Metallic pipe resonance on straight-pipe */
  dRingFreq: number;
  /** Sub-bass cylinder thump weighting */
  bassMix: number;
  /** Idle overlap / cam chop intensity */
  idleChop: number;
  /** High-frequency exhaust shear / fizz (rotary, V12, F1, flat-plane V8) */
  fizzGain: number;
  /** Overrun crackle / pop weighting */
  popScale: number;
  /** Muffler convolution chamber character */
  mufflerWarmth: number;
  /** Overall trim */
  trim: number;
  /** Stereo room/outdoor mic reflection mix */
  roomMix: number;
}

export function buildDSPProfile(car: CarSpec): DSPProfile {
  switch (car.id) {
    case 'r34':
      // RB26DETT: 2.6L short-stroke twin-turbo I6, metallic ITB rasp + crisp twin Garrett spool
      return {
        id: 'r34',
        fire: [0, 480, 240, 600, 120, 360],
        bankMap: [0, 0, 0, 1, 1, 1],
        runnerMs: [1.35, 1.38, 1.42, 1.42, 1.38, 1.35],
        base: [1.0, 0.94, 1.04, 0.96, 1.05, 0.95],
        baseD: [1.12, 0.88, 1.06, 0.84, 1.1, 0.92],
        idle: 880,
        redline: 8000,
        mfMs: [2.8, 2.55],
        pipeMs: 9.8,
        pipe2Ms: 4.1,
        crossMix: 0.52,
        pipeFb: 0.34,
        pipeDrive: 1.38,
        warmBias: 0.14,
        orders: [
          [1.5, 0.24, 0.0],
          [3.0, 0.92, 0.08],
          [4.5, 0.14, 0.35],
          [6.0, 0.58, 0.12],
          [9.0, 0.36, 0.18],
          [12.0, 0.2, 0.22],
        ],
        vtecOrders: [],
        orderMix: 0.62,
        exOpen: 128,
        exClose: 378,
        inOpen: 344,
        inClose: 590,
        hasValves: true,
        isRotary: false,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 2250,
        turboFreqSpan: 5200,
        turboGain: 1.18,
        eMotorGain: 0,
        eMotorScale: 1,
        formants: [
          [128, 1.6, 0.92],
          [295, 2.1, 0.82],
          [680, 2.4, 0.72],
          [1520, 2.2, 0.44],
        ],
        fcBase: 540,
        fcThr: 2950,
        fcRpm: 1650,
        inFreqBase: 265,
        inFreqSpan: 440,
        inGain: 0.78,
        roarFreq: 520,
        roarGain: 0.92,
        dRingFreq: 430,
        bassMix: 0.82,
        idleChop: 0.12,
        fizzGain: 0.16,
        popScale: 0.95,
        mufflerWarmth: 0.45,
        trim: 0.96,
        roomMix: 0.18,
      };
    case 'jza80':
      // 2JZ-GTE: 3.0L square I6 — silky deep organ-pipe baritone + sequential 2nd CT12B kick at 4,000 rpm
      return {
        id: 'jza80',
        fire: [0, 480, 240, 600, 120, 360],
        bankMap: [0, 0, 0, 1, 1, 1],
        runnerMs: [1.62, 1.66, 1.7, 1.7, 1.66, 1.62],
        base: [1.02, 0.96, 1.03, 0.97, 1.04, 0.96],
        baseD: [1.1, 0.9, 1.06, 0.88, 1.08, 0.92],
        idle: 720,
        redline: 6800,
        mfMs: [3.6, 3.35],
        pipeMs: 12.2,
        pipe2Ms: 5.1,
        crossMix: 0.62,
        pipeFb: 0.36,
        pipeDrive: 1.24,
        warmBias: 0.1,
        orders: [
          [1.5, 0.36, 0.0],
          [3.0, 1.02, 0.05],
          [4.5, 0.12, 0.2],
          [6.0, 0.48, 0.08],
          [9.0, 0.22, 0.1],
        ],
        vtecOrders: [],
        orderMix: 0.66,
        exOpen: 132,
        exClose: 382,
        inOpen: 342,
        inClose: 590,
        hasValves: true,
        isRotary: false,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 4000,
        turboFreqBase: 1950,
        turboFreqSpan: 4800,
        turboGain: 1.26,
        eMotorGain: 0,
        eMotorScale: 1,
        formants: [
          [98, 1.5, 1.18],
          [235, 1.9, 0.92],
          [530, 2.2, 0.62],
          [1180, 2.0, 0.32],
        ],
        fcBase: 410,
        fcThr: 2350,
        fcRpm: 1280,
        inFreqBase: 210,
        inFreqSpan: 310,
        inGain: 0.62,
        roarFreq: 420,
        roarGain: 0.88,
        dRingFreq: 355,
        bassMix: 1.16,
        idleChop: 0.07,
        fizzGain: 0.06,
        popScale: 1.05,
        mufflerWarmth: 0.62,
        trim: 0.98,
        roomMix: 0.19,
      };
    case 'r35':
      // VR38DETT: 3.8L 60° twin-turbo V6 — gritty metallic V6 trumpet bark + heavy boost air rush
      return {
        id: 'r35',
        fire: [0, 120, 240, 360, 480, 600],
        bankMap: [0, 1, 0, 1, 0, 1],
        runnerMs: [1.25, 1.82, 1.42, 1.96, 1.32, 1.88],
        base: [1.05, 0.91, 1.03, 0.93, 1.06, 0.92],
        baseD: [1.18, 0.84, 1.08, 0.82, 1.16, 0.86],
        idle: 800,
        redline: 7100,
        mfMs: [3.0, 4.1],
        pipeMs: 9.6,
        pipe2Ms: 3.9,
        crossMix: 0.48,
        pipeFb: 0.35,
        pipeDrive: 1.5,
        warmBias: 0.2,
        orders: [
          [1.5, 0.34, 0.4],
          [2.0, 0.2, 0.6],
          [3.0, 0.92, 0.28],
          [4.5, 0.36, 0.52],
          [6.0, 0.52, 0.32],
          [9.0, 0.26, 0.4],
        ],
        vtecOrders: [],
        orderMix: 0.58,
        exOpen: 128,
        exClose: 376,
        inOpen: 344,
        inClose: 590,
        hasValves: true,
        isRotary: false,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 2450,
        turboFreqSpan: 5800,
        turboGain: 1.42,
        eMotorGain: 0,
        eMotorScale: 1,
        formants: [
          [116, 1.6, 1.06],
          [275, 2.2, 0.96],
          [640, 2.5, 0.8],
          [1420, 2.3, 0.48],
        ],
        fcBase: 510,
        fcThr: 2900,
        fcRpm: 1580,
        inFreqBase: 255,
        inFreqSpan: 390,
        inGain: 0.7,
        roarFreq: 540,
        roarGain: 1.08,
        dRingFreq: 455,
        bassMix: 0.98,
        idleChop: 0.16,
        fizzGain: 0.14,
        popScale: 1.1,
        mufflerWarmth: 0.48,
        trim: 0.94,
        roomMix: 0.19,
      };
    case 'dc5':
      // K20A: 2.0L NA I4 — crisp punchy 4-cyl + MASSIVE unmistakable 5,800 rpm i-VTEC cam changeover!
      return {
        id: 'dc5',
        fire: [0, 540, 180, 360],
        bankMap: [0, 1, 0, 1],
        runnerMs: [1.14, 1.18, 1.18, 1.14],
        base: [1.01, 0.97, 1.03, 0.96],
        baseD: [1.1, 0.92, 1.08, 0.9],
        idle: 860,
        redline: 8400,
        mfMs: [2.4, 2.35],
        pipeMs: 8.1,
        pipe2Ms: 3.4,
        crossMix: 0.65,
        pipeFb: 0.34,
        pipeDrive: 1.56,
        warmBias: 0.18,
        orders: [
          [1.0, 0.28, 0.0],
          [2.0, 0.94, 0.05],
          [4.0, 0.52, 0.08],
          [6.0, 0.3, 0.12],
          [8.0, 0.16, 0.16],
        ],
        vtecOrders: [
          [4.0, 0.42, 0.06],
          [6.0, 0.48, 0.12],
          [8.0, 0.36, 0.15],
          [10.0, 0.22, 0.18],
        ],
        orderMix: 0.6,
        exOpen: 132,
        exClose: 382,
        inOpen: 338,
        inClose: 590,
        hasValves: true,
        isRotary: false,
        hasTurbo: false,
        vtecRpm: 5800,
        seqTurboRpm: 0,
        turboFreqBase: 0,
        turboFreqSpan: 0,
        turboGain: 0,
        eMotorGain: 0,
        eMotorScale: 1,
        formants: [
          [165, 1.8, 0.78],
          [380, 2.3, 0.96],
          [840, 2.6, 0.88],
          [1880, 2.4, 0.62],
        ],
        fcBase: 640,
        fcThr: 3250,
        fcRpm: 2150,
        inFreqBase: 340,
        inFreqSpan: 620,
        inGain: 1.08,
        roarFreq: 680,
        roarGain: 1.05,
        dRingFreq: 560,
        bassMix: 0.56,
        idleChop: 0.1,
        fizzGain: 0.18,
        popScale: 0.62,
        mufflerWarmth: 0.38,
        trim: 0.88,
        roomMix: 0.18,
      };
    case 'fd3s':
      // 13B-REW: Twin-rotor Wankel — peripheral port idle brap-brap chop + high-pitch rotary turbine rip
      return {
        id: 'fd3s',
        fire: [0, 180, 360, 540],
        bankMap: [0, 1, 0, 1],
        runnerMs: [0.92, 1.24, 0.95, 1.28],
        base: [1.26, 0.78, 1.22, 0.74],
        baseD: [1.34, 0.72, 1.3, 0.7],
        idle: 820,
        redline: 8000,
        mfMs: [1.85, 2.45],
        pipeMs: 6.2,
        pipe2Ms: 2.65,
        crossMix: 0.4,
        pipeFb: 0.38,
        pipeDrive: 1.72,
        warmBias: 0.24,
        orders: [
          [1.5, 0.84, 0.18],
          [3.0, 0.96, 0.24],
          [4.5, 0.62, 0.36],
          [6.0, 0.54, 0.28],
          [7.5, 0.32, 0.42],
          [9.0, 0.28, 0.35],
        ],
        vtecOrders: [],
        orderMix: 0.64,
        exOpen: 95,
        exClose: 325,
        inOpen: 280,
        inClose: 515,
        hasValves: false,
        isRotary: true,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 4500,
        turboFreqBase: 2200,
        turboFreqSpan: 5800,
        turboGain: 1.22,
        eMotorGain: 0,
        eMotorScale: 1,
        formants: [
          [215, 2.0, 0.76],
          [495, 2.5, 1.12],
          [1060, 2.8, 0.98],
          [2380, 2.5, 0.68],
        ],
        fcBase: 760,
        fcThr: 3800,
        fcRpm: 2450,
        inFreqBase: 380,
        inFreqSpan: 560,
        inGain: 0.66,
        roarFreq: 860,
        roarGain: 1.18,
        dRingFreq: 710,
        bassMix: 0.48,
        idleChop: 0.78,
        fizzGain: 0.48,
        popScale: 1.32,
        mufflerWarmth: 0.34,
        trim: 0.9,
        roomMix: 0.2,
      };
    case '296':
      // Ferrari F163: 120° Hot-V Twin-Turbo V6 ("Piccolo V12") — razor-clean soprano scream + axial hybrid zing
      return {
        id: '296',
        fire: [0, 480, 240, 360, 600, 120],
        bankMap: [0, 1, 0, 1, 0, 1],
        runnerMs: [1.0, 1.02, 1.0, 1.02, 1.0, 1.02],
        base: [1.0, 0.98, 1.01, 0.98, 1.01, 0.98],
        baseD: [1.06, 0.96, 1.04, 0.95, 1.05, 0.96],
        idle: 1050,
        redline: 8500,
        mfMs: [1.8, 1.8],
        pipeMs: 6.9,
        pipe2Ms: 2.85,
        crossMix: 0.72,
        pipeFb: 0.36,
        pipeDrive: 1.48,
        warmBias: 0.12,
        orders: [
          [3.0, 0.96, 0.04],
          [6.0, 0.74, 0.06],
          [9.0, 0.48, 0.1],
          [12.0, 0.3, 0.12],
          [15.0, 0.16, 0.14],
        ],
        vtecOrders: [],
        orderMix: 0.74,
        exOpen: 124,
        exClose: 374,
        inOpen: 344,
        inClose: 586,
        hasValves: true,
        isRotary: false,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 2950,
        turboFreqSpan: 6400,
        turboGain: 0.92,
        eMotorGain: 0.14,
        eMotorScale: 1.18,
        formants: [
          [175, 1.8, 0.78],
          [420, 2.3, 1.06],
          [950, 2.6, 1.04],
          [2150, 2.4, 0.72],
        ],
        fcBase: 760,
        fcThr: 4100,
        fcRpm: 2550,
        inFreqBase: 340,
        inFreqSpan: 600,
        inGain: 0.72,
        roarFreq: 790,
        roarGain: 1.04,
        dRingFreq: 630,
        bassMix: 0.62,
        idleChop: 0.05,
        fizzGain: 0.24,
        popScale: 0.98,
        mufflerWarmth: 0.36,
        trim: 1.0,
        roomMix: 0.22,
      };
    case '992':
      // Porsche 9A3 T-Hybrid: 3.6L 180° Flat-6 Boxer — unequal opposing-bank metallic howl + zero-lag eTurbo whine
      return {
        id: '992',
        fire: [0, 240, 480, 360, 600, 120],
        bankMap: [0, 0, 0, 1, 1, 1],
        runnerMs: [1.3, 1.48, 1.6, 2.18, 2.35, 2.48],
        base: [1.05, 0.93, 1.07, 0.92, 1.03, 0.9],
        baseD: [1.14, 0.86, 1.12, 0.84, 1.1, 0.86],
        idle: 760,
        redline: 7500,
        mfMs: [2.5, 4.6],
        pipeMs: 9.2,
        pipe2Ms: 3.85,
        crossMix: 0.36,
        pipeFb: 0.35,
        pipeDrive: 1.44,
        warmBias: 0.16,
        orders: [
          [1.5, 0.38, 0.55],
          [3.0, 0.94, 0.32],
          [4.5, 0.32, 0.72],
          [6.0, 0.56, 0.4],
          [9.0, 0.28, 0.48],
        ],
        vtecOrders: [],
        orderMix: 0.62,
        exOpen: 128,
        exClose: 376,
        inOpen: 344,
        inClose: 590,
        hasValves: true,
        isRotary: false,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 3150,
        turboFreqSpan: 6800,
        turboGain: 1.24,
        eMotorGain: 0.18,
        eMotorScale: 1.52,
        formants: [
          [110, 1.6, 1.02],
          [265, 2.1, 0.92],
          [590, 2.5, 0.86],
          [1380, 2.3, 0.56],
        ],
        fcBase: 510,
        fcThr: 3000,
        fcRpm: 1680,
        inFreqBase: 260,
        inFreqSpan: 390,
        inGain: 0.64,
        roarFreq: 560,
        roarGain: 0.96,
        dRingFreq: 455,
        bassMix: 0.96,
        idleChop: 0.18,
        fizzGain: 0.18,
        popScale: 1.12,
        mufflerWarmth: 0.44,
        trim: 0.92,
        roomMix: 0.2,
      };
    case 'temerario':
      // Lamborghini L411: 4.0L Flat-Plane Hot-V V8 — 10,000 RPM exotic scream + tri-motor axial zing
      return {
        id: 'temerario',
        fire: [0, 540, 180, 360, 450, 270, 630, 90],
        bankMap: [0, 0, 0, 0, 1, 1, 1, 1],
        runnerMs: [0.92, 0.95, 0.95, 0.92, 0.93, 0.96, 0.96, 0.93],
        base: [1.0, 0.97, 1.02, 0.96, 1.01, 0.97, 1.02, 0.97],
        baseD: [1.08, 0.93, 1.06, 0.92, 1.08, 0.93, 1.05, 0.93],
        idle: 1120,
        redline: 10000,
        mfMs: [1.7, 1.76],
        pipeMs: 6.0,
        pipe2Ms: 2.55,
        crossMix: 0.66,
        pipeFb: 0.36,
        pipeDrive: 1.56,
        warmBias: 0.16,
        orders: [
          [2.0, 0.38, 0.04],
          [4.0, 0.98, 0.06],
          [6.0, 0.56, 0.1],
          [8.0, 0.52, 0.08],
          [12.0, 0.28, 0.14],
        ],
        vtecOrders: [],
        orderMix: 0.72,
        exOpen: 120,
        exClose: 370,
        inOpen: 338,
        inClose: 585,
        hasValves: true,
        isRotary: false,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 3100,
        turboFreqSpan: 6800,
        turboGain: 0.95,
        eMotorGain: 0.16,
        eMotorScale: 1.34,
        formants: [
          [198, 1.9, 0.76],
          [480, 2.4, 1.08],
          [1080, 2.7, 1.1],
          [2420, 2.4, 0.78],
        ],
        fcBase: 860,
        fcThr: 4400,
        fcRpm: 2950,
        inFreqBase: 390,
        inFreqSpan: 700,
        inGain: 0.8,
        roarFreq: 890,
        roarGain: 1.16,
        dRingFreq: 710,
        bassMix: 0.56,
        idleChop: 0.1,
        fizzGain: 0.3,
        popScale: 1.16,
        mufflerWarmth: 0.32,
        trim: 1.0,
        roomMix: 0.22,
      };
    case 'v4':
      // Porsche M242: 2.0L 90° V4 Turbo Hybrid — uneven 180/270 Le Mans pulse + strong hybrid deploy
      return {
        id: 'v4',
        fire: [0, 270, 360, 630],
        bankMap: [0, 1, 0, 1],
        runnerMs: [1.14, 1.54, 1.2, 1.62],
        base: [1.1, 0.9, 1.06, 0.92],
        baseD: [1.22, 0.82, 1.16, 0.84],
        idle: 1200,
        redline: 9000,
        mfMs: [2.1, 3.05],
        pipeMs: 7.9,
        pipe2Ms: 3.3,
        crossMix: 0.42,
        pipeFb: 0.34,
        pipeDrive: 1.52,
        warmBias: 0.22,
        orders: [
          [1.0, 0.44, 0.5],
          [1.5, 0.36, 0.85],
          [2.0, 0.92, 0.25],
          [3.0, 0.48, 0.65],
          [4.0, 0.5, 0.35],
          [6.0, 0.24, 0.45],
        ],
        vtecOrders: [],
        orderMix: 0.6,
        exOpen: 126,
        exClose: 376,
        inOpen: 342,
        inClose: 586,
        hasValves: true,
        isRotary: false,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 2650,
        turboFreqSpan: 6200,
        turboGain: 1.32,
        eMotorGain: 0.22,
        eMotorScale: 1.48,
        formants: [
          [148, 1.7, 0.98],
          [345, 2.2, 0.96],
          [780, 2.5, 0.82],
          [1760, 2.3, 0.54],
        ],
        fcBase: 590,
        fcThr: 3350,
        fcRpm: 2050,
        inFreqBase: 295,
        inFreqSpan: 510,
        inGain: 0.82,
        roarFreq: 640,
        roarGain: 1.04,
        dRingFreq: 510,
        bassMix: 0.86,
        idleChop: 0.32,
        fizzGain: 0.2,
        popScale: 1.08,
        mufflerWarmth: 0.4,
        trim: 0.95,
        roomMix: 0.2,
      };
    case 'v6':
      // Ford D35 EcoBoost: 3.5L 60° Twin-Turbo V6 — deep rally-spec twin-turbo bark + heavy spool
      return {
        id: 'v6',
        fire: [0, 120, 240, 360, 480, 600],
        bankMap: [0, 1, 0, 1, 0, 1],
        runnerMs: [1.3, 1.68, 1.38, 1.8, 1.34, 1.74],
        base: [1.04, 0.93, 1.03, 0.94, 1.06, 0.92],
        baseD: [1.16, 0.86, 1.1, 0.84, 1.14, 0.88],
        idle: 820,
        redline: 7000,
        mfMs: [2.95, 3.65],
        pipeMs: 9.2,
        pipe2Ms: 3.8,
        crossMix: 0.54,
        pipeFb: 0.34,
        pipeDrive: 1.46,
        warmBias: 0.18,
        orders: [
          [1.5, 0.36, 0.36],
          [2.0, 0.18, 0.45],
          [3.0, 0.96, 0.2],
          [4.5, 0.34, 0.48],
          [6.0, 0.52, 0.25],
          [9.0, 0.24, 0.35],
        ],
        vtecOrders: [],
        orderMix: 0.6,
        exOpen: 130,
        exClose: 378,
        inOpen: 344,
        inClose: 590,
        hasValves: true,
        isRotary: false,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 2400,
        turboFreqSpan: 5600,
        turboGain: 1.44,
        eMotorGain: 0,
        eMotorScale: 1,
        formants: [
          [122, 1.6, 1.08],
          [285, 2.2, 0.98],
          [670, 2.5, 0.82],
          [1510, 2.3, 0.5],
        ],
        fcBase: 510,
        fcThr: 2950,
        fcRpm: 1620,
        inFreqBase: 268,
        inFreqSpan: 430,
        inGain: 0.76,
        roarFreq: 560,
        roarGain: 1.08,
        dRingFreq: 460,
        bassMix: 1.0,
        idleChop: 0.14,
        fizzGain: 0.12,
        popScale: 1.14,
        mufflerWarmth: 0.46,
        trim: 0.96,
        roomMix: 0.2,
      };
    case 'v8':
      // Ford Coyote 5.0: 5.0L NA Cross-Plane 90° V8 — deep American muscle burble/lope & roaring thunder!
      return {
        id: 'v8',
        fire: [0, 90, 270, 360, 450, 540, 630, 180],
        bankMap: [0, 1, 0, 1, 0, 1, 0, 1],
        runnerMs: [1.55, 2.9, 1.68, 3.05, 1.62, 2.84, 1.72, 2.98],
        base: [1.2, 0.8, 1.15, 0.84, 1.18, 0.78, 1.12, 0.85],
        baseD: [1.28, 0.76, 1.2, 0.74, 1.24, 0.78, 1.16, 0.8],
        idle: 680,
        redline: 7500,
        mfMs: [3.3, 6.4],
        pipeMs: 14.8,
        pipe2Ms: 6.2,
        crossMix: 0.3,
        pipeFb: 0.34,
        pipeDrive: 1.5,
        warmBias: 0.26,
        orders: [
          [0.5, 0.42, 0.7],
          [1.0, 0.56, 0.4],
          [1.5, 0.34, 1.05],
          [2.0, 0.52, 0.18],
          [2.5, 0.28, 1.2],
          [3.0, 0.26, 0.65],
          [4.0, 0.94, 0.12],
          [6.0, 0.34, 0.28],
          [8.0, 0.22, 0.22],
        ],
        vtecOrders: [],
        orderMix: 0.58,
        exOpen: 132,
        exClose: 382,
        inOpen: 344,
        inClose: 592,
        hasValves: true,
        isRotary: false,
        hasTurbo: false,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 0,
        turboFreqSpan: 0,
        turboGain: 0,
        eMotorGain: 0,
        eMotorScale: 1,
        formants: [
          [72, 1.4, 1.38],
          [168, 1.8, 1.14],
          [385, 2.1, 0.78],
          [920, 2.0, 0.44],
        ],
        fcBase: 390,
        fcThr: 2750,
        fcRpm: 1520,
        inFreqBase: 218,
        inFreqSpan: 360,
        inGain: 0.88,
        roarFreq: 380,
        roarGain: 1.14,
        dRingFreq: 315,
        bassMix: 1.42,
        idleChop: 0.46,
        fizzGain: 0.08,
        popScale: 1.18,
        mufflerWarmth: 0.56,
        trim: 0.98,
        roomMix: 0.23,
      };
    case 'v12':
      // F140 6.5L NA V12 — razor-smooth orchestral Italian V12 symphony rising effortlessly to 9,500 rpm!
      return {
        id: 'v12',
        fire: [0, 420, 240, 660, 120, 540, 360, 60, 600, 300, 480, 180],
        bankMap: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
        runnerMs: [0.9, 0.91, 0.92, 0.93, 0.9, 0.91, 0.92, 0.93, 0.9, 0.91, 0.92, 0.93],
        base: [1.0, 0.99, 1.01, 0.99, 1.0, 0.99, 1.01, 0.99, 1.0, 0.99, 1.01, 0.99],
        baseD: [1.05, 0.97, 1.04, 0.96, 1.05, 0.97, 1.04, 0.96, 1.05, 0.97, 1.04, 0.96],
        idle: 1050,
        redline: 9500,
        mfMs: [1.6, 1.63],
        pipeMs: 5.7,
        pipe2Ms: 2.4,
        crossMix: 0.76,
        pipeFb: 0.36,
        pipeDrive: 1.44,
        warmBias: 0.08,
        orders: [
          [3.0, 0.46, 0.02],
          [6.0, 1.0, 0.04],
          [9.0, 0.54, 0.06],
          [12.0, 0.52, 0.08],
          [15.0, 0.28, 0.1],
          [18.0, 0.18, 0.12],
        ],
        vtecOrders: [],
        orderMix: 0.82,
        exOpen: 118,
        exClose: 368,
        inOpen: 338,
        inClose: 584,
        hasValves: true,
        isRotary: false,
        hasTurbo: false,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 0,
        turboFreqSpan: 0,
        turboGain: 0,
        eMotorGain: 0,
        eMotorScale: 1,
        formants: [
          [215, 2.0, 0.72],
          [530, 2.5, 1.12],
          [1220, 2.8, 1.18],
          [2740, 2.5, 0.88],
        ],
        fcBase: 920,
        fcThr: 4700,
        fcRpm: 3250,
        inFreqBase: 420,
        inFreqSpan: 780,
        inGain: 0.92,
        roarFreq: 960,
        roarGain: 1.18,
        dRingFreq: 780,
        bassMix: 0.5,
        idleChop: 0.04,
        fizzGain: 0.34,
        popScale: 1.0,
        mufflerWarmth: 0.3,
        trim: 1.04,
        roomMix: 0.24,
      };
    case 'ev':
      // Tesla Model 3 Performance: clean dual-motor PMSM harmonic hum + subtle helical gear whine + tire bed
      return {
        id: 'ev',
        fire: [0, 360],
        bankMap: [0, 1],
        runnerMs: [1.0, 1.0],
        base: [0, 0],
        baseD: [0, 0],
        idle: 0,
        redline: 16000,
        mfMs: [2.0, 2.0],
        pipeMs: 6.0,
        pipe2Ms: 2.5,
        crossMix: 0.5,
        pipeFb: 0,
        pipeDrive: 1.0,
        warmBias: 0,
        orders: [],
        vtecOrders: [],
        orderMix: 0,
        exOpen: 180,
        exClose: 360,
        inOpen: 360,
        inClose: 540,
        hasValves: false,
        isRotary: false,
        isEv: true,
        hasTurbo: false,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 0,
        turboFreqSpan: 0,
        turboGain: 0,
        eMotorGain: 0.65,
        eMotorScale: 1.0,
        formants: [[220, 1.5, 0.5]],
        fcBase: 900,
        fcThr: 3000,
        fcRpm: 2000,
        inFreqBase: 300,
        inFreqSpan: 400,
        inGain: 0,
        roarFreq: 400,
        roarGain: 0,
        dRingFreq: 400,
        bassMix: 0,
        idleChop: 0,
        fizzGain: 0,
        popScale: 0,
        mufflerWarmth: 0.5,
        trim: 1.0,
        roomMix: 0.14,
      };
    case 'na458':
      // Ferrari 458 Italia F136 F: 4.5L NA Flat-Plane V8 — pure piercing Maranello wail to 9,000 rpm!
      return {
        id: 'na458',
        fire: [0, 540, 180, 360, 450, 270, 630, 90],
        bankMap: [0, 0, 0, 0, 1, 1, 1, 1],
        runnerMs: [0.94, 0.97, 0.97, 0.94, 0.95, 0.98, 0.98, 0.95],
        base: [1.0, 0.98, 1.02, 0.97, 1.01, 0.98, 1.02, 0.97],
        baseD: [1.08, 0.94, 1.05, 0.92, 1.06, 0.94, 1.05, 0.94],
        idle: 1020,
        redline: 9000,
        mfMs: [1.75, 1.79],
        pipeMs: 6.3,
        pipe2Ms: 2.65,
        crossMix: 0.68,
        pipeFb: 0.36,
        pipeDrive: 1.54,
        warmBias: 0.14,
        orders: [
          [2.0, 0.4, 0.04],
          [4.0, 0.98, 0.05],
          [6.0, 0.54, 0.08],
          [8.0, 0.5, 0.08],
          [12.0, 0.26, 0.12],
        ],
        vtecOrders: [],
        orderMix: 0.74,
        exOpen: 122,
        exClose: 372,
        inOpen: 340,
        inClose: 586,
        hasValves: true,
        isRotary: false,
        hasTurbo: false,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 0,
        turboFreqSpan: 0,
        turboGain: 0,
        eMotorGain: 0,
        eMotorScale: 1,
        formants: [
          [192, 1.9, 0.78],
          [465, 2.4, 1.1],
          [1040, 2.7, 1.12],
          [2380, 2.5, 0.82],
        ],
        fcBase: 820,
        fcThr: 4300,
        fcRpm: 2850,
        inFreqBase: 400,
        inFreqSpan: 720,
        inGain: 0.92,
        roarFreq: 860,
        roarGain: 1.18,
        dRingFreq: 690,
        bassMix: 0.58,
        idleChop: 0.08,
        fizzGain: 0.3,
        popScale: 1.05,
        mufflerWarmth: 0.32,
        trim: 1.0,
        roomMix: 0.22,
      };
    case 'f1_2026':
      // FIA 2026 F1 Power Unit: 1.6L V6 Turbo @ 15,000 rpm + massive 350 kW MGU-K electric whine!
      return {
        id: 'f1_2026',
        fire: [0, 480, 240, 360, 600, 120],
        bankMap: [0, 1, 0, 1, 0, 1],
        runnerMs: [0.84, 0.85, 0.84, 0.85, 0.84, 0.85],
        base: [1.0, 0.99, 1.01, 0.99, 1.0, 0.99],
        baseD: [1.05, 0.97, 1.05, 0.97, 1.05, 0.97],
        idle: 3800,
        redline: 15000,
        mfMs: [1.4, 1.4],
        pipeMs: 4.6,
        pipe2Ms: 1.95,
        crossMix: 0.78,
        pipeFb: 0.36,
        pipeDrive: 1.62,
        warmBias: 0.16,
        orders: [
          [1.5, 0.22, 0.06],
          [3.0, 0.94, 0.04],
          [6.0, 0.68, 0.06],
          [9.0, 0.44, 0.1],
          [12.0, 0.28, 0.12],
        ],
        vtecOrders: [],
        orderMix: 0.78,
        exOpen: 112,
        exClose: 364,
        inOpen: 332,
        inClose: 580,
        hasValves: true,
        isRotary: false,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 3600,
        turboFreqSpan: 7600,
        turboGain: 1.12,
        eMotorGain: 0.32,
        eMotorScale: 1.68,
        formants: [
          [265, 2.0, 0.74],
          [620, 2.5, 1.12],
          [1420, 2.8, 1.16],
          [2950, 2.5, 0.86],
        ],
        fcBase: 980,
        fcThr: 4800,
        fcRpm: 3500,
        inFreqBase: 480,
        inFreqSpan: 860,
        inGain: 0.82,
        roarFreq: 1080,
        roarGain: 1.24,
        dRingFreq: 860,
        bassMix: 0.44,
        idleChop: 0.1,
        fizzGain: 0.38,
        popScale: 1.15,
        mufflerWarmth: 0.26,
        trim: 1.0,
        roomMix: 0.25,
      };
    case 'corolla':
      // Toyota 2ZR-FE: 1.8L NA DOHC I4 family saloon — whisper-quiet, velvety damped commuter purr
      return {
        id: 'corolla',
        fire: [0, 540, 180, 360],
        bankMap: [0, 1, 0, 1],
        runnerMs: [1.45, 1.46, 1.46, 1.45],
        base: [1.0, 0.99, 1.0, 0.99],
        baseD: [1.05, 0.97, 1.04, 0.96],
        idle: 680,
        redline: 6400,
        mfMs: [3.2, 3.2],
        pipeMs: 12.6,
        pipe2Ms: 5.2,
        crossMix: 0.7,
        pipeFb: 0.26,
        pipeDrive: 1.08,
        warmBias: 0.04,
        orders: [
          [1.0, 0.24, 0.0],
          [2.0, 0.86, 0.02],
          [4.0, 0.26, 0.04],
        ],
        vtecOrders: [],
        orderMix: 0.68,
        exOpen: 140,
        exClose: 382,
        inOpen: 348,
        inClose: 590,
        hasValves: true,
        isRotary: false,
        hasTurbo: false,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 0,
        turboFreqSpan: 0,
        turboGain: 0,
        eMotorGain: 0,
        eMotorScale: 1,
        formants: [
          [125, 1.4, 0.86],
          [285, 1.7, 0.72],
          [610, 1.8, 0.36],
          [1280, 1.6, 0.16],
        ],
        fcBase: 310,
        fcThr: 1650,
        fcRpm: 920,
        inFreqBase: 225,
        inFreqSpan: 260,
        inGain: 0.42,
        roarFreq: 350,
        roarGain: 0.48,
        dRingFreq: 340,
        bassMix: 0.84,
        idleChop: 0.02,
        fizzGain: 0,
        popScale: 0.08,
        mufflerWarmth: 0.82,
        trim: 0.74,
        roomMix: 0.13,
      };
    case 'grgt':
    default:
      // Toyota G40E: 4.0L Cross-Plane Hot-V Twin-Turbo V8 Hybrid — deep chesty GT3 thunder & lope
      return {
        id: 'grgt',
        fire: [0, 630, 270, 180, 450, 360, 540, 90],
        bankMap: [0, 1, 0, 1, 0, 1, 0, 1],
        runnerMs: [1.5, 2.72, 1.58, 2.84, 1.68, 2.9, 1.54, 2.78],
        base: [1.16, 0.82, 1.12, 0.86, 1.14, 0.82, 1.1, 0.88],
        baseD: [1.24, 0.78, 1.18, 0.76, 1.22, 0.8, 1.14, 0.82],
        idle: 720,
        redline: 8000,
        mfMs: [3.05, 6.0],
        pipeMs: 14.0,
        pipe2Ms: 5.8,
        crossMix: 0.32,
        pipeFb: 0.34,
        pipeDrive: 1.46,
        warmBias: 0.24,
        orders: [
          [0.5, 0.38, 0.65],
          [1.0, 0.52, 0.38],
          [1.5, 0.32, 0.96],
          [2.0, 0.48, 0.18],
          [2.5, 0.26, 1.1],
          [3.0, 0.26, 0.58],
          [4.0, 0.94, 0.12],
          [6.0, 0.36, 0.24],
        ],
        vtecOrders: [],
        orderMix: 0.6,
        exOpen: 130,
        exClose: 378,
        inOpen: 344,
        inClose: 590,
        hasValves: true,
        isRotary: false,
        hasTurbo: true,
        vtecRpm: 0,
        seqTurboRpm: 0,
        turboFreqBase: 2050,
        turboFreqSpan: 4900,
        turboGain: 1.06,
        eMotorGain: 0.12,
        eMotorScale: 1.1,
        formants: [
          [78, 1.4, 1.32],
          [178, 1.8, 1.1],
          [410, 2.2, 0.78],
          [960, 2.1, 0.44],
        ],
        fcBase: 380,
        fcThr: 2550,
        fcRpm: 1420,
        inFreqBase: 215,
        inFreqSpan: 340,
        inGain: 0.66,
        roarFreq: 390,
        roarGain: 1.06,
        dRingFreq: 325,
        bassMix: 1.36,
        idleChop: 0.36,
        fizzGain: 0.08,
        popScale: 1.16,
        mufflerWarmth: 0.52,
        trim: 0.96,
        roomMix: 0.22,
      };
  }
}

interface DL {
  b: Float32Array;
  i: number;
  n: number;
}
interface SVF {
  l: number;
  b: number;
}

class EngineDSP {
  sr: number;
  th = 0;
  tt = 0;
  lock = 0;
  prof: DSPProfile;
  p = { rpm: 880, thr: 0, load: 0.06, turbo: 0, cut: 0, slow: 0, paused: 0, voice: 2, starter: 0, snd: 0 };
  s = { rpm: 880, thr: 0, load: 0.06, turbo: 0 };
  fire: number[] = [];
  bankMap: number[] = [];
  base: number[] = [];
  baseD: number[] = [];
  cg: number[] = [];
  fired: number[] = [];
  c: number[] = [];
  pop = 0;
  seed = 22222;
  // Paul Kellet pink noise state + brown noise integrator + random-walk jitter
  p0 = 0; p1 = 0; p2 = 0; p3 = 0; p4 = 0; p5 = 0; p6 = 0;
  br = 0;
  jWalk = 0;
  runners: DL[] = [];
  mf: DL[] = [];
  pipe: DL = { b: new Float32Array(256), i: 0, n: 256 };
  pipe2: DL = { b: new Float32Array(128), i: 0, n: 128 };
  rmL: DL = { b: new Float32Array(512), i: 0, n: 512 };
  rmR: DL = { b: new Float32Array(640), i: 0, n: 640 };
  lpT: [number, number] = [0, 0];
  lpP = 0;
  mA = 0;
  mB = 0;
  dc = 0; dcx = 0; dcR = 0; dcxR = 0;
  nz1 = 0; nz2 = 0;
  tk = 0;
  wph = 0; eph = 0; sph = 0; lph = 0;
  onLP = 0;
  bass = 0;
  st = 0; stPh = 0; stPrev = 0; clk = 0; stPh2 = 0;
  fBank: SVF[] = [];
  fIn: SVF = { l: 0, b: 0 };
  fIn2: SVF = { l: 0, b: 0 };
  fKn: SVF = { l: 0, b: 0 };
  fFizz: SVF = { l: 0, b: 0 };
  fW: SVF = { l: 0, b: 0 };
  fS: SVF = { l: 0, b: 0 };
  fS2: SVF = { l: 0, b: 0 };
  fL1: SVF = { l: 0, b: 0 };
  fL2: SVF = { l: 0, b: 0 };
  fRo: SVF = { l: 0, b: 0 };
  fRo2: SVF = { l: 0, b: 0 };
  fD1: SVF = { l: 0, b: 0 };
  fSt: SVF = { l: 0, b: 0 };
  fSt2: SVF = { l: 0, b: 0 };
  fCk: SVF = { l: 0, b: 0 };
  fH: SVF = { l: 0, b: 0 };
  fTk: SVF = { l: 0, b: 0 };
  chirps: Array<{ at: number; lo?: number; hiss?: number; amp: number; dur: number; f0?: number }> = [];
  n = 0;

  constructor(sr: number, prof: DSPProfile) {
    this.sr = sr;
    this.prof = prof;
    this.applyProfile(prof);
  }

  applyProfile(prof: DSPProfile) {
    const sr = this.sr;
    this.prof = prof;
    this.fire = prof.fire.slice();
    this.bankMap = prof.bankMap.slice();
    this.base = prof.base.slice();
    this.baseD = prof.baseD.slice();
    this.cg = prof.base.slice();
    this.fired = prof.fire.map(() => 1);
    this.c = this.fire.map((f) => (720 - f) % 720);
    this.s.rpm = prof.idle;
    this.p.rpm = prof.idle;
    const dl = (ms: number): DL => {
      const len = Math.max(8, Math.round(sr * (ms / 1000)));
      return { b: new Float32Array(len), i: 0, n: len };
    };
    this.runners = prof.runnerMs.map((ms) => dl(ms));
    this.mf = [dl(prof.mfMs[0]), dl(prof.mfMs[1])];
    this.pipe = dl(prof.pipeMs);
    this.pipe2 = dl(prof.pipe2Ms);
    this.rmL = dl(17.3);
    this.rmR = dl(23.7);
    this.fBank = prof.formants.map(() => ({ l: 0, b: 0 }));
    this.lpT = [0, 0];
    this.lpP = 0;
    this.mA = 0;
    this.mB = 0;
    this.bass = 0;
    this.chirps.length = 0;
    this.pop = 0;
    this.jWalk = 0;
  }

  rnd() {
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x;
    return (x >>> 0) / 2147483648 - 1;
  }

  set(p: Record<string, number>) {
    for (const k in p) {
      if (k !== 'theta' && k in this.p) {
        (this.p as Record<string, number>)[k] = p[k];
      }
    }
    if (p.theta != null) {
      this.tt = p.theta;
      this.lock = 1;
    }
  }

  surge(times: number[], b: number) {
    if (!this.prof.hasTurbo || !times.length) return;
    const sr = this.sr;
    const N = times.length;
    times.forEach((t, k) => {
      const u = k / Math.max(1, N - 1);
      this.chirps.push({
        at: this.n + Math.round(t * sr),
        amp: (0.58 + 0.44 * b) * (1 - 0.62 * u) * (0.9 + 0.2 * Math.abs(this.rnd())),
        dur: Math.round((0.015 + 0.009 * b + 0.01 * u) * sr),
        f0: (1250 + 540 * b) * (1 - 0.34 * u),
      });
    });
    this.chirps.push({
      at: this.n + Math.round((times[N - 1] + 0.06) * sr),
      amp: 0.34 + 0.32 * b,
      dur: Math.round(0.24 * sr),
      hiss: 1,
    });
  }

  pop2(amp: number) {
    if (this.prof.popScale <= 0.01) return;
    const a = amp * this.prof.popScale;
    this.chirps.push({
      at: this.n,
      lo: 1,
      amp: (this.prof.isRotary ? 1.85 : 1.55) * a,
      dur: Math.round((this.prof.isRotary ? 0.026 : 0.022) * this.sr),
      f0: (this.prof.isRotary ? 195 : 132) + 48 * this.rnd(),
    });
    this.clk = Math.max(this.clk, 0.55 * a);
  }

  bp(f: SVF, x: number, fc: number, q: number) {
    const g = 2 * Math.sin((Math.PI * Math.min(fc, this.sr * 0.22)) / this.sr);
    const invQ = 1 / Math.max(0.45, q);
    f.l += g * f.b;
    const h = x - f.l - invQ * f.b;
    f.b += g * h;
    return f.b;
  }

  process(L: Float32Array, R: Float32Array | null, len: number) {
    const sr = this.sr;
    const p = this.p;
    const s = this.s;
    const pr = this.prof;
    const k1 = 1 - Math.exp(-1 / (0.014 * sr));
    const TAU = 6.283185307179586;
    const DEG = 0.017453292519943295;
    const nCyl = this.fire.length;
    const cylNorm = 6 / Math.max(4, nCyl);
    const maxOrderHz = sr * 0.19; // Clean anti-aliasing ceiling (~9 kHz @ 48 kHz)

    for (let n = 0; n < len; n++) {
      s.rpm += (p.rpm - s.rpm) * k1;
      s.thr += (p.thr - s.thr) * k1;
      s.load += (p.load - s.load) * k1;
      s.turbo += (p.turbo - s.turbo) * k1;
      const rn = Math.min(1, Math.max(0, (s.rpm - pr.idle) / Math.max(1000, pr.redline - pr.idle)));
      const punch = p.snd === 1 ? 1 : 0;

      // Dedicated EV dual-motor PMSM + helical gear + SiC PWM + tire bed (zero combustion artifacts)
      if (pr.isEv) {
        const run = p.paused ? 0 : 1;
        const speedN = Math.min(1, Math.max(0, s.rpm / Math.max(1000, pr.redline)));
        const loadN = Math.min(1, Math.max(0.04, s.thr * 0.85 + s.load * 0.45));
        const fBase = 95 + 1720 * Math.pow(speedN, 0.92);
        const fGear = 290 + 4200 * speedN;
        const fPwm = 2400 + 2600 * speedN;
        this.eph += (TAU * fBase) / sr;
        if (this.eph > TAU) this.eph -= TAU;
        this.wph += (TAU * fGear) / sr;
        if (this.wph > TAU) this.wph -= TAU;
        this.sph += (TAU * fPwm) / sr;
        if (this.sph > TAU) this.sph -= TAU;
        const w1e = this.rnd();
        this.br = (this.br + 0.03 * w1e) / 1.03;
        const torqueHum =
          Math.sin(this.eph) * (0.48 + (punch ? 0.24 : 0)) +
          Math.sin(this.eph * 2.0) * (0.16 + (punch ? 0.14 : 0)) +
          Math.sin(this.eph * 3.0) * (punch ? 0.14 : 0.04);
        const gearWhine = Math.sin(this.wph) * (0.14 + 0.07 * punch) + Math.sin(this.wph * 0.5) * 0.08;
        const invPwm = (Math.sin(this.sph) * 0.04 + this.bp(this.fW, w1e, fPwm, 4.5) * 0.05) * (punch ? 1.5 : 0.85);
        const tireBed = this.bp(this.fRo, this.br * 2.6, 180 + 620 * speedN, 1.4) * (0.08 + 0.22 * speedN);
        const amp = run * (p.cut ? 0.08 : 1) * (0.1 + 0.9 * loadN) * (0.12 + 0.88 * Math.sqrt(speedN)) * (punch ? 0.44 : 0.3);
        const oL = (torqueHum * 0.58 + gearWhine * 0.42 + invPwm * 0.5 + tireBed) * amp;
        const oR = (torqueHum * 0.55 + gearWhine * 0.45 + invPwm * 0.54 + tireBed * 0.92) * amp;
        L[n] = Math.tanh(oL * 0.92) * 0.9;
        if (R) R[n] = Math.tanh(oR * 0.92) * 0.9;
        this.n++;
        continue;
      }

      const vtecOn = pr.vtecRpm > 0 && s.rpm >= pr.vtecRpm && s.thr > 0.14 ? 1 : 0;
      const vStreet = p.voice === 0;
      const vB = p.voice === 2 ? 1 : 0;
      const vD = p.voice === 3;

      let dth = p.paused ? 0 : (p.slow ? 120 : s.rpm * 6) / sr;
      if (this.lock) {
        this.tt += dth;
        let e = this.tt - this.th;
        e -= 720 * Math.round(e / 720);
        dth += e * 0.0005;
        if (dth < 0) dth = 0;
      }

      // Subtle random-walk crank jitter so no two engine revolutions are mathematically identical
      const w1 = this.rnd();
      const w2 = this.rnd();
      this.jWalk += (w2 * 0.008 - this.jWalk) * 0.006;
      const jitterAmt = (0.04 + 0.16 * pr.idleChop * (1 - rn)) * (1 - 0.5 * s.load);
      this.th += dth * (1 + this.jWalk * jitterAmt * 18);

      // True Paul Kellet pink (1/f) + brown (1/f^2) noise for organic gas turbulence
      this.p0 = 0.99886 * this.p0 + w1 * 0.0555179;
      this.p1 = 0.99332 * this.p1 + w1 * 0.0750759;
      this.p2 = 0.96900 * this.p2 + w1 * 0.1538520;
      this.p3 = 0.86650 * this.p3 + w1 * 0.3104856;
      this.p4 = 0.55000 * this.p4 + w1 * 0.5329522;
      this.p5 = -0.7616 * this.p5 - w1 * 0.0168980;
      const pink = (this.p0 + this.p1 + this.p2 + this.p3 + this.p4 + this.p5 + this.p6 + w1 * 0.5362) * 0.11;
      this.p6 = w1 * 0.115926;
      this.br = (this.br + 0.024 * w2) / 1.024;
      const brown = this.br * 3.4;
      this.nz1 += (pink - this.nz1) * 0.22;
      this.nz2 += (brown - this.nz2) * 0.08;

      // 1) Physical smooth cylinder combustion pulses (rounded asymmetric waves, zero harsh spikes!)
      let exF = 0;
      let exR = 0;
      let inS = 0;
      let kn = 0;
      let fizz = 0;
      const exSpan = pr.exClose - pr.exOpen;
      const inSpan = pr.inClose - pr.inOpen;
      const aEx = (0.24 + 0.82 * s.load) * (p.slow ? 2.0 : 1) * cylNorm * (vtecOn ? 1.24 : 1) * (punch ? 1.18 : 1);
      const jit = 0.05 + 0.07 * (1 - s.load) + (rn < 0.22 ? pr.idleChop * 0.44 : 0);
      const rar = (vD ? 0.42 : vB ? 0.34 : 0.22) * (punch ? 1.16 : 1);
      const bs = vD ? this.baseD : this.base;
      const rotaryChop =
        pr.isRotary && rn < 0.28 ? 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(this.th * DEG * 0.5)) : 1.0;

      for (let i = 0; i < nCyl; i++) {
        let c = this.c[i] + dth;
        if (c >= 720) {
          c -= 720;
          const f = p.cut ? 0 : 1;
          if (f && !this.fired[i] && this.pop < 3) {
            this.pop++;
            this.cg[i] = bs[i] * (pr.isRotary ? 1.7 : 1.48);
          } else {
            this.cg[i] = bs[i] * (1 + jit * this.rnd());
          }
          if (f && this.fired[i]) this.pop = 0;
          this.fired[i] = f;
        }
        if (pr.hasValves && ((this.c[i] < pr.exClose && c >= pr.exClose) || (this.c[i] < pr.inClose && c >= pr.inClose))) {
          this.tk = Math.max(this.tk, 0.42 + 0.4 * Math.abs(w1));
        }
        this.c[i] = c;
        const g = this.cg[i] * rotaryChop;
        const fd = this.fired[i];
        let e = 0;
        if (c > pr.exOpen && c < pr.exClose + 24) {
          const uNorm = Math.min(1, (c - pr.exOpen) / (exSpan + 24));
          // Smooth asymmetric pressure pulse (rounded cosine rise, natural blow-down decay, gentle rarefaction)
          const lift = Math.sin(Math.PI * Math.min(1, (c - pr.exOpen) / exSpan));
          const pulse = Math.pow(Math.sin(Math.PI * Math.pow(uNorm, 0.62)), 1.45) - rar * Math.sin(Math.PI * uNorm * 2.0) * (uNorm > 0.35 ? 1 : 0);
          e =
            pulse * (fd ? aEx : 0.08 + 0.22 * this.st) * g * (1 + 0.34 * this.nz1) +
            (fd ? (vD ? 0.14 : 0.11) * aEx : 0.015) * lift * pink;
          if (pr.fizzGain > 0 && fd) {
            fizz += lift * lift * g * pr.fizzGain;
          }
        }
        const rd = this.runners[i];
        const eDelayed = rd.b[rd.i];
        rd.b[rd.i] = e;
        rd.i = (rd.i + 1) % rd.n;
        if (this.bankMap[i]) exR += eDelayed;
        else exF += eDelayed;

        if (c > pr.inOpen && c < pr.inClose) {
          const sn = Math.sin((Math.PI * (c - pr.inOpen)) / inSpan);
          inS += sn * sn * g * (0.45 + 0.65 * Math.abs(pink)) * (vtecOn ? 1.55 : 1);
        }
        if (fd && c < 65) {
          const u = c / 65;
          kn += Math.sin(Math.PI * u) * (1 - u) * g;
        }
      }

      // Split bank collectors with X/H-pipe merge + warm turbine damping
      const xC = pr.crossMix;
      const in0 = exF * (1 - xC * 0.5) + exR * (xC * 0.5);
      const in1 = exR * (1 - xC * 0.5) + exF * (xC * 0.5);
      const fcT = (pr.hasTurbo ? 1350 : 2400) + 3200 * Math.pow(s.thr, 1.05) + 1750 * rn + (vtecOn ? 1500 : 0);
      const aT = 1 - Math.exp((-TAU * fcT) / sr);
      let exRawL = 0;
      let exRawR = 0;
      for (let m = 0; m < 2; m++) {
        const d = this.mf[m];
        const x = (m ? in1 : in0) - 0.28 * d.b[d.i];
        d.b[d.i] = x;
        d.i = (d.i + 1) % d.n;
        this.lpT[m] += (x - this.lpT[m]) * aT;
        if (m) exRawR = this.lpT[m];
        else exRawL = this.lpT[m];
      }
      const exPulse = (exRawL + exRawR) * 0.58;

      // 2) Phase-locked Engine-Order Harmonic Bed (anti-aliased musical chord true to EACH engine!)
      const crankRad = this.th * DEG;
      const fOneRev = (p.slow ? 20 : s.rpm) / 60;
      const orderFade = p.cut ? 0.14 : 1.0;
      const chopMod =
        pr.idleChop > 0.08 && rn < 0.3
          ? 1.0 - pr.idleChop * (0.38 * (1 - rn / 0.3)) * (0.5 + 0.5 * Math.sin(crankRad * 0.5))
          : 1.0;
      let ordL = 0;
      let ordR = 0;
      const vBright = vD ? 1.28 : vB ? 1.08 : 0.72;
      const thrTilt = 0.48 + 0.62 * s.load + 0.36 * rn;
      for (let k = 0; k < pr.orders.length; k++) {
        const [ord, wt, bShift] = pr.orders[k];
        const fOrd = fOneRev * ord;
        if (fOrd > maxOrderHz) continue;
        const aa = fOrd > maxOrderHz * 0.72 ? (maxOrderHz - fOrd) / (maxOrderHz * 0.28) : 1.0;
        const tilt = ord <= 2.0 ? 1.0 : Math.min(1.35, 0.38 + thrTilt * 0.72 * vBright);
        const w = wt * tilt * aa;
        const ph = crankRad * ord;
        ordL += Math.sin(ph) * w;
        ordR += Math.sin(ph + bShift) * w;
      }
      if (vtecOn) {
        for (let k = 0; k < pr.vtecOrders.length; k++) {
          const [ord, wt, bShift] = pr.vtecOrders[k];
          const fOrd = fOneRev * ord;
          if (fOrd > maxOrderHz) continue;
          const aa = fOrd > maxOrderHz * 0.72 ? (maxOrderHz - fOrd) / (maxOrderHz * 0.28) : 1.0;
          const ph = crankRad * ord;
          ordL += Math.sin(ph) * wt * aa * (0.7 + 0.3 * s.thr);
          ordR += Math.sin(ph + bShift) * wt * aa * (0.7 + 0.3 * s.thr);
        }
      }
      const ordEnv = (0.28 + 0.72 * s.load) * orderFade * chopMod * (punch ? 1.2 : 1.0);
      ordL *= ordEnv * 0.56;
      ordR *= ordEnv * 0.56;

      // Blend physical blow-down pulses with phase-locked harmonic-order bed + gentle warm saturation
      const oMix = pr.orderMix;
      const combL = exPulse * (1 - oMix * 0.45) + exRawL * 0.28 + ordL * oMix;
      const combR = exPulse * (1 - oMix * 0.45) + exRawR * 0.28 + ordR * oMix;
      const drv = pr.pipeDrive * (vD ? 1.24 : vB ? 1.06 : 0.74) * (0.65 + 0.5 * s.load) * (punch ? 1.24 : 1.0);
      const satL = Math.tanh((combL * drv + Math.min(0.55, pr.warmBias * combL * combL * 0.18)) * 0.72);
      const satR = Math.tanh((combR * drv + Math.min(0.55, pr.warmBias * combR * combR * 0.18)) * 0.72);
      const satMono = (satL + satR) * 0.5;

      // Dual-tap tailpipe waveguide resonance
      const pd = this.pipe;
      const pd2 = this.pipe2;
      this.lpP += (pd.b[pd.i] - this.lpP) * (vD ? 0.56 : vB ? 0.44 : 0.28);
      const y = satMono - pr.pipeFb * (vD ? 0.96 : vB ? 0.88 : 0.62) * this.lpP - 0.14 * pd2.b[pd2.i];
      pd.b[pd.i] = y;
      pd.i = (pd.i + 1) % pd.n;
      pd2.b[pd2.i] = y;
      pd2.i = (pd2.i + 1) % pd2.n;

      // Dynamic muffler low-pass brightness curve (Factory warm, Sport singing, Straight wide open)
      const fcM =
        (vD ? 2.25 : vB ? 1.32 : 0.56) *
          (punch ? 1.22 : 1.0) *
          (pr.fcBase + pr.fcThr * Math.pow(s.thr, 1.08) + pr.fcRpm * rn) +
        (vtecOn ? 1500 : 0);
      const aM = 1 - Math.exp((-TAU * Math.min(sr * 0.4, fcM)) / sr);
      this.mA += (y - this.mA) * aM;
      this.mB += (this.mA - this.mB) * aM;

      // 4-band Helmholtz acoustic body formants (wider natural Q so zero metallic ringing!)
      let fSum = 0;
      const fSrc = vD ? satMono * 0.72 + this.mA * 0.48 : this.mB * 0.62 + satMono * 0.36;
      const rShift = 1 + 0.18 * rn + (vtecOn ? 0.12 : 0);
      for (let k = 0; k < pr.formants.length; k++) {
        const [f0, q0, g0] = pr.formants[k];
        fSum += this.bp(this.fBank[k], fSrc, f0 * rShift, q0) * g0;
      }

      this.bass += (this.mB - this.bass) * 0.022;
      const vGain = (vD ? 0.92 : vB ? 0.8 : 0.58) * (punch ? 1.15 : 1.0);
      let exOut =
        (this.mB * (0.48 + 0.32 * s.load) +
          fSum * (vD ? 0.48 : vB ? 0.38 : 0.24) * (punch ? 1.18 : 1.0) +
          this.bass * pr.bassMix * (vStreet ? 0.62 : vD ? 0.28 : 0.46) * (punch ? 1.28 : 1.0)) *
        vGain;

      // Organic brown/pink turbulent exhaust gas rush (massive realism booster!)
      const gasTurb =
        (this.bp(this.fRo, brown * (0.4 + Math.abs(this.mA) * 1.8), pr.roarFreq * (0.72 + 0.85 * rn), 1.35) * 0.7 +
          this.bp(this.fRo2, pink * (0.3 + s.load), pr.roarFreq * (1.8 + 1.1 * rn), 1.6) * 0.45) *
        (0.08 + 0.28 * s.load) *
        (0.32 + 0.75 * rn) *
        pr.roarGain *
        (vStreet ? 0.36 : vD ? 1.35 : 0.95);
      exOut += gasTurb;

      if (vD) {
        exOut += this.bp(this.fD1, satMono, pr.dRingFreq + 95 * rn, 2.8) * 0.36 * (0.5 + 0.5 * s.load);
      }

      // Rotary / V12 / F1 high-end exhaust shear fizz
      const fizzOut =
        pr.fizzGain > 0
          ? this.bp(this.fFizz, pink * fizz, 2100 + 2500 * rn, 1.8) *
            (0.08 + 0.24 * s.load) *
            (0.38 + 0.62 * rn) *
            (vStreet ? 0.26 : vD ? 1.25 : 0.92)
          : 0;

      // Deep Helmholtz carbon/plenum intake roar (throttle tip-in chest growl!)
      const inOut =
        (this.bp(this.fIn, inS + pink * 0.22 * s.thr, pr.inFreqBase + pr.inFreqSpan * rn, 2.2) * 0.62 +
          this.bp(this.fIn2, inS, (pr.inFreqBase + pr.inFreqSpan * rn) * 2.05, 2.5) * (vtecOn ? 0.68 : 0.28)) *
        (0.08 + 0.92 * Math.pow(s.thr, 1.15)) *
        (0.34 + 0.66 * rn) *
        pr.inGain *
        (punch ? 1.2 : 0.95);

      const knOut = this.bp(this.fKn, kn, pr.isRotary ? 1750 : 1120, 2.1) * (0.03 + 0.06 * s.load);

      this.tk *= 0.9988;
      const tkOut = pr.hasValves
        ? this.bp(this.fTk, w1 * this.tk, 3900, 2.2) * 0.026 * (1 - 0.55 * rn) * (p.slow ? 2 : 1)
        : 0;

      // Turbo compressor whine + rushing pressurized intake air
      let tuOut = 0;
      if (pr.hasTurbo) {
        const seqBoost = pr.seqTurboRpm > 0 && s.rpm > pr.seqTurboRpm ? 1.35 : 1.0;
        const tf = pr.turboFreqBase + pr.turboFreqSpan * s.turbo;
        const tw = p.slow || p.paused ? 0 : Math.pow(s.turbo, vStreet ? 2.1 : 1.35) * pr.turboGain * seqBoost * (punch ? 1.24 : 1.0);
        this.wph += (TAU * tf) / sr;
        if (this.wph > TAU) this.wph -= TAU;
        tuOut =
          tw * (0.015 * Math.sin(this.wph) * (1 + 0.14 * this.nz2) + 0.034 * this.bp(this.fW, pink, tf, 4.8)) +
          0.032 * Math.pow(s.turbo, 1.35) * pink * s.thr * seqBoost * (punch ? 1.22 : 1.0);
      }

      // Hybrid axial-flux / eTurbo / 2026 F1 MGU-K inverter whine
      let eOut = 0;
      if (pr.eMotorGain > 0 && !p.slow && !p.paused) {
        const ef = (340 + 2300 * rn) * pr.eMotorScale;
        this.eph += (TAU * ef) / sr;
        if (this.eph > TAU) this.eph -= TAU;
        eOut =
          (Math.sin(this.eph) * 0.65 + Math.sin(this.eph * 2.0) * 0.25 + Math.sin(this.eph * 3.0) * 0.08) *
          pr.eMotorGain *
          (0.16 + 0.84 * s.thr) *
          (0.24 + 0.76 * rn);
      }

      // Surge flutter (`stu-tu-tu`), BOV hiss & realistic overrun pops/crackles
      let sg = 0;
      let on = 0;
      let hs = 0;
      let fcS = 900;
      let fcS2 = 2100;
      let ft = 1150;
      let sl = 0;
      let fL = 220;
      for (let k = this.chirps.length - 1; k >= 0; k--) {
        const ch = this.chirps[k];
        const t = this.n - ch.at;
        if (t < 0) continue;
        if (t > ch.dur * 7) {
          this.chirps.splice(k, 1);
          continue;
        }
        if (ch.lo) {
          const e = ch.amp * (1 - Math.exp(-t / (0.003 * sr))) * Math.exp(-t / ch.dur);
          sl += e;
          fL = (ch.f0 || 160) * (1 - 0.28 * Math.min(1, t / (ch.dur * 3)));
        } else if (ch.hiss) {
          hs += ch.amp * (1 - Math.exp(-t / (0.015 * sr))) * Math.exp(-t / (0.32 * ch.dur));
        } else {
          const e = ch.amp * (1 - Math.exp(-t / (0.002 * sr))) * Math.exp(-t / ch.dur);
          const u = Math.min(1, t / (ch.dur * 3));
          sg += e;
          on += ch.amp * Math.exp(-t / (0.003 * sr));
          fcS = (ch.f0 || 1250) * Math.pow(0.52, u);
          fcS2 = 2.2 * (ch.f0 || 1250) * Math.pow(0.64, u);
          ft = 1.1 * (ch.f0 || 1250) * Math.pow(0.56, u);
        }
      }
      let sgOut = 0;
      if (sg > 1e-4 || Math.abs(this.fS.b) > 1e-5) {
        this.sph += (TAU * ft) / sr;
        if (this.sph > TAU) this.sph -= TAU;
        const hp = pink * on;
        this.onLP += (hp - this.onLP) * 0.28;
        sgOut =
          this.bp(this.fS, pink * sg, fcS, 2.8) * 0.72 +
          this.bp(this.fS2, w2 * sg, fcS2, 2.4) * 0.36 +
          (hp - this.onLP) * 0.22 +
          Math.sin(this.sph) * sg * 0.16;
      }
      if (hs > 1e-4) {
        const lp = this.bp(this.fH, pink * hs, 3100, 1.4);
        sgOut += (pink * hs - this.fH.l) * 0.12 + lp * 0.08;
      }
      if (sl > 1e-4 || Math.abs(this.fL1.b) > 1e-5) {
        this.lph += (TAU * (0.48 * fL)) / sr;
        if (this.lph > TAU) this.lph -= TAU;
        sgOut +=
          this.bp(this.fL1, brown * sl * 2.2, fL, 1.8) * 1.15 +
          this.bp(this.fL2, pink * sl, fL * 2.2, 1.6) * 0.72 +
          Math.sin(this.lph) * sl * 0.24;
      }
      const tuCh = tuOut * (1 + 1.5 * Math.min(1, sg + sl));

      // Geared starter motor with compression-stroke sag & solenoid clack
      if (p.starter !== this.stPrev) {
        this.clk = p.starter ? 1 : 0.65;
        this.stPrev = p.starter;
      }
      this.st += (p.starter - this.st) * (p.starter ? 0.0022 : 0.0007);
      let stOut = 0;
      if (this.st > 1e-3) {
        const lump = Math.pow(Math.max(0, Math.sin(this.th * DEG * 3.0)), 2);
        const k = Math.max(0.32, s.rpm / 120);
        const f0 = 168 * k * (1 - 0.05 * lump);
        this.stPh += (TAU * f0) / sr;
        if (this.stPh > TAU * 64) this.stPh -= TAU * 64;
        let whirr = 0;
        for (let h = 1; h <= 6; h++) whirr += Math.sin(h * this.stPh + h * 1.2) / (0.8 + 0.55 * h);
        this.stPh2 += (TAU * (52 * k)) / sr;
        if (this.stPh2 > TAU * 8) this.stPh2 -= TAU * 8;
        const rumble = Math.sin(this.stPh2) + 0.55 * Math.sin(1.2 * this.stPh2 + 0.3);
        const mech = this.bp(this.fSt, pink, 820, 1.5) * 0.38 + this.bp(this.fSt2, brown * 2, 310, 1.4) * 0.45;
        stOut = this.st * (1 - 0.32 * lump) * (rumble * 0.08 + whirr * 0.02 + mech * 0.14);
      }
      if (this.clk > 1e-3) {
        stOut += this.bp(this.fCk, pink * this.clk, 640, 2.0) * 0.6;
        this.clk *= 0.9985;
      }

      // Stereo mix with subtle bank-separated harmonic spread & early tailpipe reflections
      const run = p.paused ? 0 : 1;
      const bankSpreadL = (ordL - ordR) * 0.22;
      const bankSpreadR = (ordR - ordL) * 0.22;
      const dryExL = (exOut * 0.68 * pr.trim + fizzOut + bankSpreadL * pr.orderMix) * run + sgOut;
      const dryExR = (exOut * 0.68 * pr.trim + fizzOut * 0.94 + bankSpreadR * pr.orderMix) * run + sgOut * 0.96;
      const frontBay = (knOut + tkOut + tuCh + eOut + stOut) * run;

      const rl = this.rmL;
      const rr = this.rmR;
      const refL = rl.b[rl.i];
      const refR = rr.b[rr.i];
      rl.b[rl.i] = dryExL * 0.65 + refR * 0.18;
      rl.i = (rl.i + 1) % rl.n;
      rr.b[rr.i] = dryExR * 0.65 + refL * 0.18;
      rr.i = (rr.i + 1) % rr.n;

      const l = dryExL + frontBay + inOut * 0.48 * run + refL * pr.roomMix * run;
      const r = dryExR + frontBay * 0.97 + inOut * 0.36 * run + refR * pr.roomMix * run;

      const dl2 = l - this.dcx + 0.996 * this.dc;
      this.dcx = l;
      this.dc = dl2;
      const dr2 = r - this.dcxR + 0.996 * this.dcR;
      this.dcxR = r;
      this.dcR = dr2;

      // Bounded warm analog output limiter (strict < 0.92 peak, zero digital clipping)
      L[n] = Math.tanh(dl2 * 0.76) * 0.92;
      if (R) R[n] = Math.tanh(dr2 * 0.76) * 0.92;
      this.n++;
    }
  }
}

// Self-contained AudioWorklet string mirroring EngineDSP 1:1
const WORKLET_CODE = `
class EngineDSP {
  constructor(sr, prof) {
    this.sr = sr; this.th = 0; this.tt = 0; this.lock = 0;
    this.p = { rpm: 880, thr: 0, load: 0.06, turbo: 0, cut: 0, slow: 0, paused: 0, voice: 2, starter: 0, snd: 0 };
    this.s = { rpm: 880, thr: 0, load: 0.06, turbo: 0 };
    this.pop = 0; this.seed = 22222;
    this.p0 = 0; this.p1 = 0; this.p2 = 0; this.p3 = 0; this.p4 = 0; this.p5 = 0; this.p6 = 0;
    this.br = 0; this.jWalk = 0;
    this.lpT = [0, 0]; this.lpP = 0; this.mA = 0; this.mB = 0;
    this.dc = 0; this.dcx = 0; this.dcR = 0; this.dcxR = 0;
    this.nz1 = 0; this.nz2 = 0; this.tk = 0;
    this.wph = 0; this.eph = 0; this.sph = 0; this.lph = 0;
    this.onLP = 0; this.bass = 0;
    this.st = 0; this.stPh = 0; this.stPrev = 0; this.clk = 0; this.stPh2 = 0;
    const svf = () => ({ l: 0, b: 0 });
    this.fIn = svf(); this.fIn2 = svf(); this.fKn = svf(); this.fFizz = svf();
    this.fW = svf(); this.fS = svf(); this.fS2 = svf(); this.fL1 = svf(); this.fL2 = svf();
    this.fRo = svf(); this.fRo2 = svf(); this.fD1 = svf();
    this.fSt = svf(); this.fSt2 = svf(); this.fCk = svf(); this.fH = svf(); this.fTk = svf();
    this.chirps = []; this.n = 0;
    this.applyProfile(prof);
  }
  applyProfile(prof) {
    const sr = this.sr;
    this.prof = prof;
    this.fire = prof.fire.slice(); this.bankMap = prof.bankMap.slice();
    this.base = prof.base.slice(); this.baseD = prof.baseD.slice();
    this.cg = prof.base.slice(); this.fired = prof.fire.map(() => 1);
    this.c = this.fire.map(f => (720 - f) % 720);
    this.s.rpm = prof.idle; this.p.rpm = prof.idle;
    const dl = ms => { const len = Math.max(8, Math.round(sr * ms / 1000)); return { b: new Float32Array(len), i: 0, n: len }; };
    this.runners = prof.runnerMs.map(ms => dl(ms));
    this.mf = [dl(prof.mfMs[0]), dl(prof.mfMs[1])];
    this.pipe = dl(prof.pipeMs); this.pipe2 = dl(prof.pipe2Ms);
    this.rmL = dl(17.3); this.rmR = dl(23.7);
    this.fBank = prof.formants.map(() => ({ l: 0, b: 0 }));
    this.lpT = [0, 0]; this.lpP = 0; this.mA = 0; this.mB = 0; this.bass = 0;
    this.chirps.length = 0; this.pop = 0; this.jWalk = 0;
  }
  rnd() { let x = this.seed; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.seed = x; return (x >>> 0) / 2147483648 - 1; }
  set(p) { for (const k in p) if (k !== 'theta' && k in this.p) this.p[k] = p[k]; if (p.theta != null) { this.tt = p.theta; this.lock = 1; } }
  surge(times, b) {
    if (!this.prof.hasTurbo || !times || !times.length) return;
    const sr = this.sr, N = times.length;
    times.forEach((t, k) => {
      const u = k / Math.max(1, N - 1);
      this.chirps.push({ at: this.n + Math.round(t * sr), amp: (0.58 + 0.44 * b) * (1 - 0.62 * u) * (0.9 + 0.2 * Math.abs(this.rnd())), dur: Math.round((0.015 + 0.009 * b + 0.01 * u) * sr), f0: (1250 + 540 * b) * (1 - 0.34 * u) });
    });
    this.chirps.push({ at: this.n + Math.round((times[N - 1] + 0.06) * sr), amp: 0.34 + 0.32 * b, dur: Math.round(0.24 * sr), hiss: 1 });
  }
  pop2(amp) {
    if (this.prof.popScale <= 0.01) return;
    const a = amp * this.prof.popScale;
    this.chirps.push({ at: this.n, lo: 1, amp: (this.prof.isRotary ? 1.85 : 1.55) * a, dur: Math.round((this.prof.isRotary ? 0.026 : 0.022) * this.sr), f0: (this.prof.isRotary ? 195 : 132) + 48 * this.rnd() });
    this.clk = Math.max(this.clk, 0.55 * a);
  }
  bp(f, x, fc, q) { const g = 2 * Math.sin(Math.PI * Math.min(fc, this.sr * 0.22) / this.sr); const invQ = 1 / Math.max(0.45, q); f.l += g * f.b; const h = x - f.l - invQ * f.b; f.b += g * h; return f.b; }
  process(L, R, len) {
    const sr = this.sr, p = this.p, s = this.s, pr = this.prof, k1 = 1 - Math.exp(-1 / (0.014 * sr)), TAU = 6.283185307179586, DEG = 0.017453292519943295;
    const nCyl = this.fire.length, cylNorm = 6 / Math.max(4, nCyl), maxOrderHz = sr * 0.19;
    for (let n = 0; n < len; n++) {
      s.rpm += (p.rpm - s.rpm) * k1; s.thr += (p.thr - s.thr) * k1; s.load += (p.load - s.load) * k1; s.turbo += (p.turbo - s.turbo) * k1;
      const rn = Math.min(1, Math.max(0, (s.rpm - pr.idle) / Math.max(1000, pr.redline - pr.idle)));
      const punch = p.snd === 1 ? 1 : 0;
      if (pr.isEv) {
        const run = p.paused ? 0 : 1, speedN = Math.min(1, Math.max(0, s.rpm / Math.max(1000, pr.redline))), loadN = Math.min(1, Math.max(0.04, s.thr * 0.85 + s.load * 0.45));
        const fBase = 95 + 1720 * Math.pow(speedN, 0.92), fGear = 290 + 4200 * speedN, fPwm = 2400 + 2600 * speedN;
        this.eph += TAU * fBase / sr; if (this.eph > TAU) this.eph -= TAU;
        this.wph += TAU * fGear / sr; if (this.wph > TAU) this.wph -= TAU;
        this.sph += TAU * fPwm / sr; if (this.sph > TAU) this.sph -= TAU;
        const w1e = this.rnd(); this.br = (this.br + 0.03 * w1e) / 1.03;
        const torqueHum = Math.sin(this.eph) * (0.48 + (punch ? 0.24 : 0)) + Math.sin(this.eph * 2.0) * (0.16 + (punch ? 0.14 : 0)) + Math.sin(this.eph * 3.0) * (punch ? 0.14 : 0.04);
        const gearWhine = Math.sin(this.wph) * (0.14 + 0.07 * punch) + Math.sin(this.wph * 0.5) * 0.08;
        const invPwm = (Math.sin(this.sph) * 0.04 + this.bp(this.fW, w1e, fPwm, 4.5) * 0.05) * (punch ? 1.5 : 0.85);
        const tireBed = this.bp(this.fRo, this.br * 2.6, 180 + 620 * speedN, 1.4) * (0.08 + 0.22 * speedN);
        const amp = run * (p.cut ? 0.08 : 1) * (0.1 + 0.9 * loadN) * (0.12 + 0.88 * Math.sqrt(speedN)) * (punch ? 0.44 : 0.3);
        const oL = (torqueHum * 0.58 + gearWhine * 0.42 + invPwm * 0.5 + tireBed) * amp;
        const oR = (torqueHum * 0.55 + gearWhine * 0.45 + invPwm * 0.54 + tireBed * 0.92) * amp;
        L[n] = Math.tanh(oL * 0.92) * 0.9; if (R) R[n] = Math.tanh(oR * 0.92) * 0.9;
        this.n++; continue;
      }
      const vtecOn = pr.vtecRpm > 0 && s.rpm >= pr.vtecRpm && s.thr > 0.14 ? 1 : 0;
      const vStreet = p.voice === 0, vB = p.voice === 2 ? 1 : 0, vD = p.voice === 3;
      let dth = p.paused ? 0 : (p.slow ? 120 : s.rpm * 6) / sr;
      if (this.lock) { this.tt += dth; let e = this.tt - this.th; e -= 720 * Math.round(e / 720); dth += e * 0.0005; if (dth < 0) dth = 0; }
      const w1 = this.rnd(), w2 = this.rnd();
      this.jWalk += (w2 * 0.008 - this.jWalk) * 0.006;
      const jitterAmt = (0.04 + 0.16 * pr.idleChop * (1 - rn)) * (1 - 0.5 * s.load);
      this.th += dth * (1 + this.jWalk * jitterAmt * 18);
      this.p0 = 0.99886 * this.p0 + w1 * 0.0555179; this.p1 = 0.99332 * this.p1 + w1 * 0.0750759; this.p2 = 0.96900 * this.p2 + w1 * 0.1538520;
      this.p3 = 0.86650 * this.p3 + w1 * 0.3104856; this.p4 = 0.55000 * this.p4 + w1 * 0.5329522; this.p5 = -0.7616 * this.p5 - w1 * 0.0168980;
      const pink = (this.p0 + this.p1 + this.p2 + this.p3 + this.p4 + this.p5 + this.p6 + w1 * 0.5362) * 0.11; this.p6 = w1 * 0.115926;
      this.br = (this.br + 0.024 * w2) / 1.024; const brown = this.br * 3.4;
      this.nz1 += (pink - this.nz1) * 0.22; this.nz2 += (brown - this.nz2) * 0.08;
      let exF = 0, exR = 0, inS = 0, kn = 0, fizz = 0;
      const exSpan = pr.exClose - pr.exOpen, inSpan = pr.inClose - pr.inOpen;
      const aEx = (0.24 + 0.82 * s.load) * (p.slow ? 2.0 : 1) * cylNorm * (vtecOn ? 1.24 : 1) * (punch ? 1.18 : 1);
      const jit = 0.05 + 0.07 * (1 - s.load) + (rn < 0.22 ? pr.idleChop * 0.44 : 0);
      const rar = (vD ? 0.42 : vB ? 0.34 : 0.22) * (punch ? 1.16 : 1), bs = vD ? this.baseD : this.base;
      const rotaryChop = pr.isRotary && rn < 0.28 ? 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(this.th * DEG * 0.5)) : 1.0;
      for (let i = 0; i < nCyl; i++) {
        let c = this.c[i] + dth;
        if (c >= 720) { c -= 720; const f = p.cut ? 0 : 1; if (f && !this.fired[i] && this.pop < 3) { this.pop++; this.cg[i] = bs[i] * (pr.isRotary ? 1.7 : 1.48); } else this.cg[i] = bs[i] * (1 + jit * this.rnd()); if (f && this.fired[i]) this.pop = 0; this.fired[i] = f; }
        if (pr.hasValves && ((this.c[i] < pr.exClose && c >= pr.exClose) || (this.c[i] < pr.inClose && c >= pr.inClose))) this.tk = Math.max(this.tk, 0.42 + 0.4 * Math.abs(w1));
        this.c[i] = c;
        const g = this.cg[i] * rotaryChop, fd = this.fired[i];
        let e = 0;
        if (c > pr.exOpen && c < pr.exClose + 24) {
          const uNorm = Math.min(1, (c - pr.exOpen) / (exSpan + 24));
          const lift = Math.sin(Math.PI * Math.min(1, (c - pr.exOpen) / exSpan));
          const pulse = Math.pow(Math.sin(Math.PI * Math.pow(uNorm, 0.62)), 1.45) - rar * Math.sin(Math.PI * uNorm * 2.0) * (uNorm > 0.35 ? 1 : 0);
          e = pulse * (fd ? aEx : 0.08 + 0.22 * this.st) * g * (1 + 0.34 * this.nz1) + (fd ? (vD ? 0.14 : 0.11) * aEx : 0.015) * lift * pink;
          if (pr.fizzGain > 0 && fd) fizz += lift * lift * g * pr.fizzGain;
        }
        const rd = this.runners[i]; const eDelayed = rd.b[rd.i]; rd.b[rd.i] = e; rd.i = (rd.i + 1) % rd.n;
        if (this.bankMap[i]) exR += eDelayed; else exF += eDelayed;
        if (c > pr.inOpen && c < pr.inClose) { const sn = Math.sin(Math.PI * (c - pr.inOpen) / inSpan); inS += sn * sn * g * (0.45 + 0.65 * Math.abs(pink)) * (vtecOn ? 1.55 : 1); }
        if (fd && c < 65) { const u = c / 65; kn += Math.sin(Math.PI * u) * (1 - u) * g; }
      }
      const xC = pr.crossMix, in0 = exF * (1 - xC * 0.5) + exR * (xC * 0.5), in1 = exR * (1 - xC * 0.5) + exF * (xC * 0.5);
      const fcT = (pr.hasTurbo ? 1350 : 2400) + 3200 * Math.pow(s.thr, 1.05) + 1750 * rn + (vtecOn ? 1500 : 0), aT = 1 - Math.exp(-TAU * fcT / sr);
      let exRawL = 0, exRawR = 0;
      for (let m = 0; m < 2; m++) { const d = this.mf[m], x = (m ? in1 : in0) - 0.28 * d.b[d.i]; d.b[d.i] = x; d.i = (d.i + 1) % d.n; this.lpT[m] += (x - this.lpT[m]) * aT; if (m) exRawR = this.lpT[m]; else exRawL = this.lpT[m]; }
      const exPulse = (exRawL + exRawR) * 0.58;
      const crankRad = this.th * DEG, fOneRev = (p.slow ? 20 : s.rpm) / 60, orderFade = p.cut ? 0.14 : 1.0;
      const chopMod = pr.idleChop > 0.08 && rn < 0.3 ? 1.0 - pr.idleChop * (0.38 * (1 - rn / 0.3)) * (0.5 + 0.5 * Math.sin(crankRad * 0.5)) : 1.0;
      let ordL = 0, ordR = 0; const vBright = vD ? 1.28 : vB ? 1.08 : 0.72, thrTilt = 0.48 + 0.62 * s.load + 0.36 * rn;
      for (let k = 0; k < pr.orders.length; k++) {
        const od = pr.orders[k], ord = od[0], wt = od[1], bShift = od[2], fOrd = fOneRev * ord;
        if (fOrd > maxOrderHz) continue;
        const aa = fOrd > maxOrderHz * 0.72 ? (maxOrderHz - fOrd) / (maxOrderHz * 0.28) : 1.0;
        const tilt = ord <= 2.0 ? 1.0 : Math.min(1.35, 0.38 + thrTilt * 0.72 * vBright);
        const w = wt * tilt * aa, ph = crankRad * ord;
        ordL += Math.sin(ph) * w; ordR += Math.sin(ph + bShift) * w;
      }
      if (vtecOn) {
        for (let k = 0; k < pr.vtecOrders.length; k++) {
          const od = pr.vtecOrders[k], ord = od[0], wt = od[1], bShift = od[2], fOrd = fOneRev * ord;
          if (fOrd > maxOrderHz) continue;
          const aa = fOrd > maxOrderHz * 0.72 ? (maxOrderHz - fOrd) / (maxOrderHz * 0.28) : 1.0;
          const ph = crankRad * ord;
          ordL += Math.sin(ph) * wt * aa * (0.7 + 0.3 * s.thr); ordR += Math.sin(ph + bShift) * wt * aa * (0.7 + 0.3 * s.thr);
        }
      }
      const ordEnv = (0.28 + 0.72 * s.load) * orderFade * chopMod * (punch ? 1.2 : 1.0);
      ordL *= ordEnv * 0.56; ordR *= ordEnv * 0.56;
      const oMix = pr.orderMix;
      const combL = exPulse * (1 - oMix * 0.45) + exRawL * 0.28 + ordL * oMix;
      const combR = exPulse * (1 - oMix * 0.45) + exRawR * 0.28 + ordR * oMix;
      const drv = pr.pipeDrive * (vD ? 1.24 : vB ? 1.06 : 0.74) * (0.65 + 0.5 * s.load) * (punch ? 1.24 : 1.0);
      const satL = Math.tanh((combL * drv + Math.min(0.55, pr.warmBias * combL * combL * 0.18)) * 0.72);
      const satR = Math.tanh((combR * drv + Math.min(0.55, pr.warmBias * combR * combR * 0.18)) * 0.72);
      const satMono = (satL + satR) * 0.5;
      const pd = this.pipe, pd2 = this.pipe2;
      this.lpP += (pd.b[pd.i] - this.lpP) * (vD ? 0.56 : vB ? 0.44 : 0.28);
      const y = satMono - pr.pipeFb * (vD ? 0.96 : vB ? 0.88 : 0.62) * this.lpP - 0.14 * pd2.b[pd2.i];
      pd.b[pd.i] = y; pd.i = (pd.i + 1) % pd.n; pd2.b[pd2.i] = y; pd2.i = (pd2.i + 1) % pd2.n;
      const fcM = (vD ? 2.25 : vB ? 1.32 : 0.56) * (punch ? 1.22 : 1.0) * (pr.fcBase + pr.fcThr * Math.pow(s.thr, 1.08) + pr.fcRpm * rn) + (vtecOn ? 1500 : 0);
      const aM = 1 - Math.exp(-TAU * Math.min(sr * 0.4, fcM) / sr);
      this.mA += (y - this.mA) * aM; this.mB += (this.mA - this.mB) * aM;
      let fSum = 0; const fSrc = vD ? satMono * 0.72 + this.mA * 0.48 : this.mB * 0.62 + satMono * 0.36, rShift = 1 + 0.18 * rn + (vtecOn ? 0.12 : 0);
      for (let k = 0; k < pr.formants.length; k++) { const fm = pr.formants[k]; fSum += this.bp(this.fBank[k], fSrc, fm[0] * rShift, fm[1]) * fm[2]; }
      this.bass += (this.mB - this.bass) * 0.022;
      const vGain = (vD ? 0.92 : vB ? 0.8 : 0.58) * (punch ? 1.15 : 1.0);
      let exOut = (this.mB * (0.48 + 0.32 * s.load) + fSum * (vD ? 0.48 : vB ? 0.38 : 0.24) * (punch ? 1.18 : 1.0) + this.bass * pr.bassMix * (vStreet ? 0.62 : vD ? 0.28 : 0.46) * (punch ? 1.28 : 1.0)) * vGain;
      exOut += (this.bp(this.fRo, brown * (0.4 + Math.abs(this.mA) * 1.8), pr.roarFreq * (0.72 + 0.85 * rn), 1.35) * 0.7 + this.bp(this.fRo2, pink * (0.3 + s.load), pr.roarFreq * (1.8 + 1.1 * rn), 1.6) * 0.45) * (0.08 + 0.28 * s.load) * (0.32 + 0.75 * rn) * pr.roarGain * (vStreet ? 0.36 : vD ? 1.35 : 0.95);
      if (vD) exOut += this.bp(this.fD1, satMono, pr.dRingFreq + 95 * rn, 2.8) * 0.36 * (0.5 + 0.5 * s.load);
      const fizzOut = pr.fizzGain > 0 ? this.bp(this.fFizz, pink * fizz, 2100 + 2500 * rn, 1.8) * (0.08 + 0.24 * s.load) * (0.38 + 0.62 * rn) * (vStreet ? 0.26 : vD ? 1.25 : 0.92) : 0;
      const inOut = (this.bp(this.fIn, inS + pink * 0.22 * s.thr, pr.inFreqBase + pr.inFreqSpan * rn, 2.2) * 0.62 + this.bp(this.fIn2, inS, (pr.inFreqBase + pr.inFreqSpan * rn) * 2.05, 2.5) * (vtecOn ? 0.68 : 0.28)) * (0.08 + 0.92 * Math.pow(s.thr, 1.15)) * (0.34 + 0.66 * rn) * pr.inGain * (punch ? 1.2 : 0.95);
      const knOut = this.bp(this.fKn, kn, pr.isRotary ? 1750 : 1120, 2.1) * (0.03 + 0.06 * s.load);
      this.tk *= 0.9988;
      const tkOut = pr.hasValves ? this.bp(this.fTk, w1 * this.tk, 3900, 2.2) * 0.026 * (1 - 0.55 * rn) * (p.slow ? 2 : 1) : 0;
      let tuOut = 0;
      if (pr.hasTurbo) {
        const seqBoost = pr.seqTurboRpm > 0 && s.rpm > pr.seqTurboRpm ? 1.35 : 1.0, tf = pr.turboFreqBase + pr.turboFreqSpan * s.turbo;
        const tw = p.slow || p.paused ? 0 : Math.pow(s.turbo, vStreet ? 2.1 : 1.35) * pr.turboGain * seqBoost * (punch ? 1.24 : 1.0);
        this.wph += TAU * tf / sr; if (this.wph > TAU) this.wph -= TAU;
        tuOut = tw * (0.015 * Math.sin(this.wph) * (1 + 0.14 * this.nz2) + 0.034 * this.bp(this.fW, pink, tf, 4.8)) + 0.032 * Math.pow(s.turbo, 1.35) * pink * s.thr * seqBoost * (punch ? 1.22 : 1.0);
      }
      let eOut = 0;
      if (pr.eMotorGain > 0 && !p.slow && !p.paused) {
        const ef = (340 + 2300 * rn) * pr.eMotorScale; this.eph += TAU * ef / sr; if (this.eph > TAU) this.eph -= TAU;
        eOut = (Math.sin(this.eph) * 0.65 + Math.sin(this.eph * 2.0) * 0.25 + Math.sin(this.eph * 3.0) * 0.08) * pr.eMotorGain * (0.16 + 0.84 * s.thr) * (0.24 + 0.76 * rn);
      }
      let sg = 0, on = 0, hs = 0, fcS = 900, fcS2 = 2100, ft = 1150, sl = 0, fL = 220;
      for (let k = this.chirps.length - 1; k >= 0; k--) {
        const ch = this.chirps[k], t = this.n - ch.at; if (t < 0) continue;
        if (t > ch.dur * 7) { this.chirps.splice(k, 1); continue; }
        if (ch.lo) { const e = ch.amp * (1 - Math.exp(-t / (0.003 * sr))) * Math.exp(-t / ch.dur); sl += e; fL = (ch.f0 || 160) * (1 - 0.28 * Math.min(1, t / (ch.dur * 3))); }
        else if (ch.hiss) hs += ch.amp * (1 - Math.exp(-t / (0.015 * sr))) * Math.exp(-t / (0.32 * ch.dur));
        else { const e = ch.amp * (1 - Math.exp(-t / (0.002 * sr))) * Math.exp(-t / ch.dur), u = Math.min(1, t / (ch.dur * 3)); sg += e; on += ch.amp * Math.exp(-t / (0.003 * sr)); fcS = (ch.f0 || 1250) * Math.pow(0.52, u); fcS2 = 2.2 * (ch.f0 || 1250) * Math.pow(0.64, u); ft = 1.1 * (ch.f0 || 1250) * Math.pow(0.56, u); }
      }
      let sgOut = 0;
      if (sg > 1e-4 || Math.abs(this.fS.b) > 1e-5) {
        this.sph += TAU * ft / sr; if (this.sph > TAU) this.sph -= TAU;
        const hp = pink * on; this.onLP += (hp - this.onLP) * 0.28;
        sgOut = this.bp(this.fS, pink * sg, fcS, 2.8) * 0.72 + this.bp(this.fS2, w2 * sg, fcS2, 2.4) * 0.36 + (hp - this.onLP) * 0.22 + Math.sin(this.sph) * sg * 0.16;
      }
      if (hs > 1e-4) { const lp = this.bp(this.fH, pink * hs, 3100, 1.4); sgOut += (pink * hs - this.fH.l) * 0.12 + lp * 0.08; }
      if (sl > 1e-4 || Math.abs(this.fL1.b) > 1e-5) {
        this.lph += TAU * (0.48 * fL) / sr; if (this.lph > TAU) this.lph -= TAU;
        sgOut += this.bp(this.fL1, brown * sl * 2.2, fL, 1.8) * 1.15 + this.bp(this.fL2, pink * sl, fL * 2.2, 1.6) * 0.72 + Math.sin(this.lph) * sl * 0.24;
      }
      const tuCh = tuOut * (1 + 1.5 * Math.min(1, sg + sl));
      if (p.starter !== this.stPrev) { this.clk = p.starter ? 1 : 0.65; this.stPrev = p.starter; }
      this.st += (p.starter - this.st) * (p.starter ? 0.0022 : 0.0007);
      let stOut = 0;
      if (this.st > 1e-3) {
        const lump = Math.pow(Math.max(0, Math.sin(this.th * DEG * 3.0)), 2), k = Math.max(0.32, s.rpm / 120), f0 = 168 * k * (1 - 0.05 * lump);
        this.stPh += TAU * f0 / sr; if (this.stPh > TAU * 64) this.stPh -= TAU * 64;
        let whirr = 0; for (let h = 1; h <= 6; h++) whirr += Math.sin(h * this.stPh + h * 1.2) / (0.8 + 0.55 * h);
        this.stPh2 += TAU * (52 * k) / sr; if (this.stPh2 > TAU * 8) this.stPh2 -= TAU * 8;
        const rumble = Math.sin(this.stPh2) + 0.55 * Math.sin(1.2 * this.stPh2 + 0.3);
        const mech = this.bp(this.fSt, pink, 820, 1.5) * 0.38 + this.bp(this.fSt2, brown * 2, 310, 1.4) * 0.45;
        stOut = this.st * (1 - 0.32 * lump) * (rumble * 0.08 + whirr * 0.02 + mech * 0.14);
      }
      if (this.clk > 1e-3) { stOut += this.bp(this.fCk, pink * this.clk, 640, 2.0) * 0.6; this.clk *= 0.9985; }
      const run = p.paused ? 0 : 1, bankSpreadL = (ordL - ordR) * 0.22, bankSpreadR = (ordR - ordL) * 0.22;
      const dryExL = (exOut * 0.68 * pr.trim + fizzOut + bankSpreadL * pr.orderMix) * run + sgOut;
      const dryExR = (exOut * 0.68 * pr.trim + fizzOut * 0.94 + bankSpreadR * pr.orderMix) * run + sgOut * 0.96;
      const frontBay = (knOut + tkOut + tuCh + eOut + stOut) * run;
      const rl = this.rmL, rr = this.rmR, refL = rl.b[rl.i], refR = rr.b[rr.i];
      rl.b[rl.i] = dryExL * 0.65 + refR * 0.18; rl.i = (rl.i + 1) % rl.n;
      rr.b[rr.i] = dryExR * 0.65 + refL * 0.18; rr.i = (rr.i + 1) % rr.n;
      const l = dryExL + frontBay + inOut * 0.48 * run + refL * pr.roomMix * run;
      const r = dryExR + frontBay * 0.97 + inOut * 0.36 * run + refR * pr.roomMix * run;
      const dl2 = l - this.dcx + 0.996 * this.dc; this.dcx = l; this.dc = dl2;
      const dr2 = r - this.dcxR + 0.996 * this.dcR; this.dcxR = r; this.dcR = dr2;
      L[n] = Math.tanh(dl2 * 0.76) * 0.92; if (R) R[n] = Math.tanh(dr2 * 0.76) * 0.92;
      this.n++;
    }
  }
}
class ApexAudioProcessor extends AudioWorkletProcessor {
  constructor(opts) {
    super();
    this.d = new EngineDSP(sampleRate, opts.processorOptions.profile);
    this.port.onmessage = e => {
      const m = e.data;
      if (m.profile) this.d.applyProfile(m.profile);
      else if (m.surge) this.d.surge(m.surge.times, m.surge.b);
      else if (m.pop) this.d.pop2(m.pop);
      else this.d.set(m);
    };
  }
  process(i, o) { const c = o[0]; this.d.process(c[0], c[1], c[0].length); return true; }
}
registerProcessor('apex-dsp', ApexAudioProcessor);
`;

/**
 * Generates a realistic reactive-muffler chamber Impulse Response (AudioBuffer)
 * modeling baffle expansion reflections, destructive interference & fiberglass absorption.
 */
function buildMufflerIR(ctx: AudioContext, voice: ExhaustVoiceId): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = voice === 'street' ? 0.08 : voice === 'sport' ? 0.058 : 0.042;
  const len = Math.max(128, Math.floor(sr * dur));
  const buf = ctx.createBuffer(2, len, sr);
  const c = 343.0; // speed of sound m/s

  // Physical reflection taps: [distanceMeters, gain] — negative polarity models open-end/baffle inversion
  const taps: Array<[number, number]> =
    voice === 'street'
      ? [
          [0.0, 0.72],
          [0.24, -0.46],
          [0.48, 0.34],
          [0.72, -0.26],
          [1.04, 0.18],
          [1.45, -0.11],
          [1.92, 0.07],
        ]
      : voice === 'sport'
        ? [
            [0.0, 0.85],
            [0.2, -0.38],
            [0.44, 0.3],
            [0.78, -0.19],
            [1.18, 0.12],
          ]
        : [
            [0.0, 0.94],
            [0.18, -0.24],
            [0.39, 0.22],
            [0.64, -0.12],
          ];

  const damp = voice === 'street' ? 0.88 : voice === 'sport' ? 0.76 : 0.56;
  const decaySec = voice === 'street' ? 0.022 : voice === 'sport' ? 0.015 : 0.011;

  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    const chOffset = ch === 0 ? 0 : 0.018;
    for (const [dist, gain] of taps) {
      const idx = Math.floor(((dist + chOffset) / c) * sr);
      if (idx >= 0 && idx < len) data[idx] += gain;
    }
    let prev = 0;
    for (let i = 0; i < len; i++) {
      data[i] += prev * damp;
      prev = data[i];
      data[i] *= Math.exp(-i / (sr * decaySec));
    }
  }
  return buf;
}

/**
 * Generates a subtle outdoor tarmac / dyno-bay early-reflection Impulse Response
 * so the audio immediately feels recorded in real physical space instead of sterile headphones.
 */
function buildSpaceIR(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.14;
  const len = Math.floor(sr * dur);
  const buf = ctx.createBuffer(2, len, sr);
  let seed = 918273;
  const rnd = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 2147483648 - 1;
  };
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    // Asphalt ground bounce + gentle early bay reflections
    const earlyMs = ch === 0 ? [4.2, 11.4, 21.8, 34.5] : [5.1, 13.7, 25.2, 39.1];
    const earlyG = [0.42, 0.28, 0.19, 0.12];
    for (let k = 0; k < earlyMs.length; k++) {
      const idx = Math.floor((earlyMs[k] / 1000) * sr);
      if (idx < len) d[idx] += earlyG[k] * (k % 2 ? -1 : 1);
    }
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t / 0.042) * (1 - Math.exp(-t / 0.004));
      lp += (rnd() * 0.16 * env - lp) * 0.18;
      d[i] += lp;
    }
  }
  return buf;
}

export interface SoundUpdatePayload {
  rpm: number;
  throttle: number;
  load: number;
  turboSpool: number;
  crankDeg: number;
  running: boolean;
  cranking: boolean;
  limiterCut: boolean;
  paused: boolean;
  slowMo: boolean;
  voice: ExhaustVoiceId;
  soundProfile: SoundProfileId;
  surgeEvent?: { times: number[]; b: number } | null;
  popAmp?: number;
}

const voiceToProto = (v: ExhaustVoiceId): number => (v === 'street' ? 0 : v === 'track' ? 3 : 2);

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private irGains: Record<ExhaustVoiceId, GainNode> | null = null;
  private spaceGain: GainNode | null = null;
  private punchShelf: BiquadFilterNode | null = null;
  private post: ((msg: Record<string, any>) => void) | null = null;
  private enabled = false;
  private ready = false;
  private extraLat = 0;
  private blobUrl: string | null = null;
  private currentProfile: DSPProfile | null = null;
  private lastVoice: ExhaustVoiceId | null = null;
  private lastSoundProfile: SoundProfileId | null = null;

  get isEnabled(): boolean {
    return this.enabled;
  }

  async enable(car: CarSpec): Promise<boolean> {
    const prof = buildDSPProfile(car);
    this.currentProfile = prof;

    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;
      const c = new AC({ latencyHint: 'interactive' });
      this.ctx = c;

      // Real physical Web Audio post-processing graph:
      // DSP Source -> [Dry | Muffler Chamber IR (x3 crossfaded) | Outdoor Tarmac IR] -> Low Shelf -> Glue Comp -> Output
      const sourceBus = c.createGain();
      sourceBus.gain.value = 1.0;

      const dryGain = c.createGain();
      dryGain.gain.value = 0.56;
      sourceBus.connect(dryGain);
      this.dryGain = dryGain;

      const makeIrBranch = (voice: ExhaustVoiceId): GainNode => {
        const conv = c.createConvolver();
        conv.normalize = true;
        conv.buffer = buildMufflerIR(c, voice);
        const g = c.createGain();
        g.gain.value = voice === 'sport' ? 0.58 : 0.0;
        sourceBus.connect(conv);
        conv.connect(g);
        return g;
      };
      this.irGains = {
        street: makeIrBranch('street'),
        sport: makeIrBranch('sport'),
        track: makeIrBranch('track'),
      };

      const spaceConv = c.createConvolver();
      spaceConv.normalize = true;
      spaceConv.buffer = buildSpaceIR(c);
      const spaceGain = c.createGain();
      spaceGain.gain.value = 0.16;
      sourceBus.connect(spaceConv);
      spaceConv.connect(spaceGain);
      this.spaceGain = spaceGain;

      const punchShelf = c.createBiquadFilter();
      punchShelf.type = 'lowshelf';
      punchShelf.frequency.value = 125;
      punchShelf.gain.value = 2.5;
      this.punchShelf = punchShelf;

      const master = c.createGain();
      master.gain.value = 0;

      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 14;
      comp.ratio.value = 2.8;
      comp.attack.value = 0.008;
      comp.release.value = 0.14;

      dryGain.connect(punchShelf);
      this.irGains.street.connect(punchShelf);
      this.irGains.sport.connect(punchShelf);
      this.irGains.track.connect(punchShelf);
      spaceGain.connect(punchShelf);
      punchShelf.connect(master);
      master.connect(comp);
      comp.connect(c.destination);
      this.master = master;

      const attachFallback = () => {
        const dsp = new EngineDSP(c.sampleRate, this.currentProfile || prof);
        const node = c.createScriptProcessor(2048, 0, 2);
        node.onaudioprocess = (ev) => {
          const b = ev.outputBuffer;
          dsp.process(b.getChannelData(0), b.getChannelData(1), b.length);
        };
        node.connect(sourceBus);
        this.post = (m) => {
          if (m.profile) dsp.applyProfile(m.profile);
          else if (m.surge) dsp.surge(m.surge.times, m.surge.b);
          else if (m.pop) dsp.pop2(m.pop);
          else dsp.set(m);
        };
        this.ready = true;
        this.extraLat = 2048 / c.sampleRate;
      };

      try {
        const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
        this.blobUrl = URL.createObjectURL(blob);
        await c.audioWorklet.addModule(this.blobUrl);
        const node = new AudioWorkletNode(c, 'apex-dsp', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          processorOptions: { profile: this.currentProfile || prof },
        });
        node.connect(sourceBus);
        this.post = (m) => node.port.postMessage(m);
        this.ready = true;
        this.extraLat = 0;
      } catch {
        attachFallback();
      }
    } else {
      this.applyCarProfile(car);
    }

    if (this.ctx.state !== 'running') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    this.enabled = true;
    const now = this.ctx.currentTime;
    this.master!.gain.cancelScheduledValues(now);
    this.master!.gain.setTargetAtTime(0.95, now, 0.05);
    return true;
  }

  disable(): void {
    this.enabled = false;
    if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  applyCarProfile(car: CarSpec): void {
    const prof = buildDSPProfile(car);
    this.currentProfile = prof;
    if (this.ready && this.post) {
      this.post({ profile: prof });
    }
  }

  update(u: SoundUpdatePayload): void {
    if (!this.enabled || !this.ready || !this.ctx || !this.post) return;
    const now = this.ctx.currentTime;

    // Crossfade real muffler chamber Convolver IRs smoothly when exhaust voice changes
    if (this.irGains && (this.lastVoice !== u.voice || this.lastSoundProfile !== u.soundProfile)) {
      this.lastVoice = u.voice;
      this.lastSoundProfile = u.soundProfile;
      const isB = u.soundProfile === 'B';
      this.irGains.street.gain.setTargetAtTime(u.voice === 'street' ? 0.68 : 0, now, 0.04);
      this.irGains.sport.gain.setTargetAtTime(u.voice === 'sport' ? 0.62 : 0, now, 0.04);
      this.irGains.track.gain.setTargetAtTime(u.voice === 'track' ? 0.54 : 0, now, 0.04);
      if (this.dryGain) {
        const dryTarget = u.voice === 'track' ? 0.68 : u.voice === 'sport' ? 0.56 : 0.44;
        this.dryGain.gain.setTargetAtTime(dryTarget * (isB ? 1.12 : 1.0), now, 0.04);
      }
      if (this.spaceGain) {
        this.spaceGain.gain.setTargetAtTime(isB ? 0.22 : 0.16, now, 0.06);
      }
      if (this.punchShelf) {
        const db = (isB ? 4.8 : 2.0) + (u.voice === 'street' ? 0.8 : u.voice === 'sport' ? 0.4 : -0.4);
        this.punchShelf.gain.setTargetAtTime(db, now, 0.05);
      }
    }

    const lat =
      (this.ctx.baseLatency || 0.01) +
      ((this.ctx as unknown as { outputLatency?: number }).outputLatency || 0.02) +
      this.extraLat;
    this.post({
      rpm: u.rpm,
      thr: u.throttle,
      load: u.load,
      turbo: u.turboSpool,
      cut: u.running && !u.limiterCut ? 0 : 1,
      starter: u.cranking ? 1 : 0,
      slow: u.slowMo ? 1 : 0,
      paused: u.paused ? 1 : 0,
      voice: voiceToProto(u.voice),
      snd: u.soundProfile === 'B' ? 1 : 0,
      theta: u.crankDeg + (u.paused ? 0 : (u.slowMo ? 120 : u.rpm * 6) * lat),
    });
    if (u.surgeEvent) {
      this.post({ surge: u.surgeEvent });
    }
    if (u.popAmp && u.popAmp > 0.02) {
      this.post({ pop: u.popAmp * (u.soundProfile === 'B' ? 1.28 : 1.0) });
    }
  }

  dispose(): void {
    this.disable();
    if (this.blobUrl) {
      URL.revokeObjectURL(this.blobUrl);
      this.blobUrl = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.ready = false;
    this.post = null;
  }
}

export { EngineDSP };
