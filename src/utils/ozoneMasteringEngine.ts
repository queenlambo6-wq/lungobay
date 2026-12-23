export type ExciterMode = 'tape' | 'tube' | 'digital';

export type MasteringPresetId =
  | 'afrobeats_club'
  | 'hiphop_trap'
  | 'makossa_warmth'
  | 'bikutsi_festival'
  | 'streaming_spotify'
  | 'vocal_rnb';

export interface OzoneParams {
  // Module enables
  bypassAll: boolean;
  eqEnabled: boolean;
  lowFocusEnabled: boolean;
  exciterEnabled: boolean;
  dynamicsEnabled: boolean;
  imagerEnabled: boolean;
  maximizerEnabled: boolean;

  // 1. 5-Band Mastering EQ (dB, -6 to +6)
  eqLowShelf: number;   // 65 Hz
  eqLowMid: number;     // 240 Hz
  eqMid: number;        // 1.2 kHz
  eqPresence: number;   // 4.2 kHz
  eqAirShelf: number;   // 12 kHz

  // 2. Low-End Focus / Impact (0 to 100)
  lowFocusPunch: number;
  subTightenHz: number; // 20 to 45 Hz HPF

  // 3. Harmonic Exciter
  exciterMode: ExciterMode;
  exciterDrive: number; // 0 to 100
  exciterMix: number;   // 0 to 100

  // 4. Glue Dynamics Compressor
  compThreshold: number; // -36 to 0 dB
  compRatio: number;     // 1.2 to 8
  compAttackMs: number;  // 2 to 60 ms
  compReleaseMs: number; // 50 to 400 ms
  compMakeupDb: number;  // 0 to 8 dB

  // 5. Mid/Side Stereo Imager (50% to 180%)
  stereoWidthPct: number;

  // 6. IRC Maximizer / Brickwall Limiter
  maximizerDriveDb: number;  // 0 to 12 dB
  maximizerCeilingDb: number; // -2.0 to -0.1 dBTP
}

export interface MasteringPreset {
  id: MasteringPresetId;
  name: string;
  targetLufs: string;
  tagline: string;
  params: Omit<OzoneParams, 'bypassAll'>;
}

export interface AudioAnalysisReport {
  durationSec: number;
  sampleRate: number;
  inputPeakDb: number;
  inputRmsDb: number;
  estimatedLufs: number;
  crestFactorDb: number;
  lowEnergyPct: number;
  midEnergyPct: number;
  highEnergyPct: number;
  recommendation: string;
}

export interface LiveMeterSnapshot {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  leftRmsDb: number;
  rightRmsDb: number;
  peakDb: number;
  lufsShort: number;
  gainReductionDb: number;
  spectrum: Uint8Array;
}

export const MASTERING_PRESETS: MasteringPreset[] = [
  {
    id: 'afrobeats_club',
    name: 'Afrobeats / Afropop Club',
    targetLufs: '-9.5 LUFS',
    tagline: 'Punchy low-end, glossy vocal presence & wide stereo hook',
    params: {
      eqEnabled: true,
      lowFocusEnabled: true,
      exciterEnabled: true,
      dynamicsEnabled: true,
      imagerEnabled: true,
      maximizerEnabled: true,
      eqLowShelf: 2.0,
      eqLowMid: -1.4,
      eqMid: 0.5,
      eqPresence: 1.8,
      eqAirShelf: 2.4,
      lowFocusPunch: 52,
      subTightenHz: 30,
      exciterMode: 'tape',
      exciterDrive: 36,
      exciterMix: 34,
      compThreshold: -18,
      compRatio: 2.8,
      compAttackMs: 18,
      compReleaseMs: 140,
      compMakeupDb: 2.2,
      stereoWidthPct: 122,
      maximizerDriveDb: 5.5,
      maximizerCeilingDb: -0.3,
    },
  },
  {
    id: 'hiphop_trap',
    name: 'Hip-Hop / Bamenda Trap',
    targetLufs: '-8.5 LUFS',
    tagline: 'Deep 808 weight, scooped mud & aggressive IRC maximizer',
    params: {
      eqEnabled: true,
      lowFocusEnabled: true,
      exciterEnabled: true,
      dynamicsEnabled: true,
      imagerEnabled: true,
      maximizerEnabled: true,
      eqLowShelf: 3.2,
      eqLowMid: -2.2,
      eqMid: 0.4,
      eqPresence: 2.1,
      eqAirShelf: 2.6,
      lowFocusPunch: 68,
      subTightenHz: 26,
      exciterMode: 'tube',
      exciterDrive: 48,
      exciterMix: 38,
      compThreshold: -16,
      compRatio: 3.5,
      compAttackMs: 12,
      compReleaseMs: 110,
      compMakeupDb: 2.8,
      stereoWidthPct: 115,
      maximizerDriveDb: 7.2,
      maximizerCeilingDb: -0.2,
    },
  },
  {
    id: 'makossa_warmth',
    name: 'Makossa / Analog Warmth',
    targetLufs: '-11.0 LUFS',
    tagline: 'Silky tape saturation, rich guitars/horns & natural groove',
    params: {
      eqEnabled: true,
      lowFocusEnabled: true,
      exciterEnabled: true,
      dynamicsEnabled: true,
      imagerEnabled: true,
      maximizerEnabled: true,
      eqLowShelf: 1.4,
      eqLowMid: 0.4,
      eqMid: 1.1,
      eqPresence: 1.2,
      eqAirShelf: 1.6,
      lowFocusPunch: 34,
      subTightenHz: 32,
      exciterMode: 'tape',
      exciterDrive: 44,
      exciterMix: 42,
      compThreshold: -20,
      compRatio: 2.2,
      compAttackMs: 24,
      compReleaseMs: 190,
      compMakeupDb: 1.8,
      stereoWidthPct: 118,
      maximizerDriveDb: 3.8,
      maximizerCeilingDb: -0.8,
    },
  },
  {
    id: 'bikutsi_festival',
    name: 'Bikutsi / Mbole Festival',
    targetLufs: '-9.0 LUFS',
    tagline: 'Explosive percussion snap, tight bass & maximum energy',
    params: {
      eqEnabled: true,
      lowFocusEnabled: true,
      exciterEnabled: true,
      dynamicsEnabled: true,
      imagerEnabled: true,
      maximizerEnabled: true,
      eqLowShelf: 2.4,
      eqLowMid: -1.8,
      eqMid: 1.5,
      eqPresence: 2.6,
      eqAirShelf: 2.0,
      lowFocusPunch: 60,
      subTightenHz: 34,
      exciterMode: 'digital',
      exciterDrive: 42,
      exciterMix: 36,
      compThreshold: -17,
      compRatio: 3.2,
      compAttackMs: 10,
      compReleaseMs: 95,
      compMakeupDb: 2.5,
      stereoWidthPct: 126,
      maximizerDriveDb: 6.4,
      maximizerCeilingDb: -0.3,
    },
  },
  {
    id: 'streaming_spotify',
    name: 'Spotify / Apple Music (-14 LUFS)',
    targetLufs: '-14.0 LUFS',
    tagline: 'Transparent streaming-compliant dynamics with -1.0 dBTP headroom',
    params: {
      eqEnabled: true,
      lowFocusEnabled: true,
      exciterEnabled: true,
      dynamicsEnabled: true,
      imagerEnabled: true,
      maximizerEnabled: true,
      eqLowShelf: 0.9,
      eqLowMid: -0.8,
      eqMid: 0.3,
      eqPresence: 1.0,
      eqAirShelf: 1.4,
      lowFocusPunch: 28,
      subTightenHz: 28,
      exciterMode: 'tape',
      exciterDrive: 22,
      exciterMix: 25,
      compThreshold: -22,
      compRatio: 1.8,
      compAttackMs: 25,
      compReleaseMs: 180,
      compMakeupDb: 1.2,
      stereoWidthPct: 110,
      maximizerDriveDb: 2.4,
      maximizerCeilingDb: -1.0,
    },
  },
  {
    id: 'vocal_rnb',
    name: 'Vocal Afro-Soul / R&B',
    targetLufs: '-11.5 LUFS',
    tagline: 'Intimate vocal clarity, lush shimmer & velvety sub',
    params: {
      eqEnabled: true,
      lowFocusEnabled: true,
      exciterEnabled: true,
      dynamicsEnabled: true,
      imagerEnabled: true,
      maximizerEnabled: true,
      eqLowShelf: 1.2,
      eqLowMid: -1.0,
      eqMid: 0.8,
      eqPresence: 2.2,
      eqAirShelf: 2.8,
      lowFocusPunch: 30,
      subTightenHz: 30,
      exciterMode: 'tube',
      exciterDrive: 32,
      exciterMix: 30,
      compThreshold: -21,
      compRatio: 2.0,
      compAttackMs: 22,
      compReleaseMs: 170,
      compMakeupDb: 1.6,
      stereoWidthPct: 128,
      maximizerDriveDb: 3.6,
      maximizerCeilingDb: -0.8,
    },
  },
];

export const DEFAULT_OZONE_PARAMS: OzoneParams = {
  bypassAll: false,
  ...MASTERING_PRESETS[0].params,
};

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

function gainToDb(g: number): number {
  return 20 * Math.log10(Math.max(0.00001, g));
}

function makeExciterCurve(mode: ExciterMode, drivePct: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = 1 + (Math.max(0, Math.min(100, drivePct)) / 100) * (mode === 'tube' ? 7 : mode === 'digital' ? 9 : 4.5);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    if (mode === 'tube') {
      // Asymmetric warm even+odd harmonic tube curve
      curve[i] = Math.tanh(x * k + 0.08 * x * x * (k - 1)) / Math.tanh(k + 0.08 * (k - 1));
    } else if (mode === 'digital') {
      // Crisp harmonic sheen
      curve[i] = ((1 + k * 0.45) * x) / (1 + k * 0.45 * Math.abs(x));
    } else {
      // Smooth symmetric magnetic tape saturation
      curve[i] = Math.tanh(x * k) / Math.tanh(k);
    }
  }
  return curve;
}

function makeCeilingClipperCurve(ceilingDb: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const ceil = dbToGain(Math.min(-0.05, Math.max(-3, ceilingDb)));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    if (Math.abs(x) <= ceil * 0.92) {
      curve[i] = x;
    } else {
      const sign = x >= 0 ? 1 : -1;
      const excess = (Math.abs(x) - ceil * 0.92) / (1 - ceil * 0.92 + 0.0001);
      curve[i] = sign * (ceil * 0.92 + Math.tanh(excess * 2.2) * (ceil * 0.08));
    }
  }
  return curve;
}

interface BuiltChain {
  input: GainNode;
  output: GainNode;
  dryGain: GainNode;
  wetGain: GainNode;
  hpf: BiquadFilterNode;
  eqLow: BiquadFilterNode;
  eqLowMid: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqPres: BiquadFilterNode;
  eqAir: BiquadFilterNode;
  lowFocus: BiquadFilterNode;
  exciterShaper: WaveShaperNode;
  exciterDry: GainNode;
  exciterWet: GainNode;
  comp: DynamicsCompressorNode;
  compMakeup: GainNode;
  compBypassDry: GainNode;
  compBypassWet: GainNode;
  sideGainPos: GainNode;
  sideGainNeg: GainNode;
  maxDrive: GainNode;
  maxLimiter: DynamicsCompressorNode;
  maxClipper: WaveShaperNode;
  maxBypassDry: GainNode;
  maxBypassWet: GainNode;
  applyParams: (p: OzoneParams, immediate?: boolean) => void;
}

function buildMasteringGraph(ctx: BaseAudioContext, initial: OzoneParams): BuiltChain {
  const input = ctx.createGain();
  const output = ctx.createGain();

  // Dry A/B bypass path
  const dryGain = ctx.createGain();
  const wetGain = ctx.createGain();
  input.connect(dryGain);
  dryGain.connect(output);

  // 1. Sub-rumble HPF + 5-Band EQ + Low-End Focus
  const hpf = ctx.createBiquadFilter();
  hpf.type = 'highpass';
  hpf.frequency.value = initial.subTightenHz;
  hpf.Q.value = 0.707;

  const eqLow = ctx.createBiquadFilter();
  eqLow.type = 'lowshelf';
  eqLow.frequency.value = 65;

  const eqLowMid = ctx.createBiquadFilter();
  eqLowMid.type = 'peaking';
  eqLowMid.frequency.value = 240;
  eqLowMid.Q.value = 1.1;

  const eqMid = ctx.createBiquadFilter();
  eqMid.type = 'peaking';
  eqMid.frequency.value = 1200;
  eqMid.Q.value = 1.0;

  const eqPres = ctx.createBiquadFilter();
  eqPres.type = 'peaking';
  eqPres.frequency.value = 4200;
  eqPres.Q.value = 1.2;

  const eqAir = ctx.createBiquadFilter();
  eqAir.type = 'highshelf';
  eqAir.frequency.value = 12000;

  const lowFocus = ctx.createBiquadFilter();
  lowFocus.type = 'peaking';
  lowFocus.frequency.value = 92;
  lowFocus.Q.value = 1.35;

  input.connect(hpf);
  hpf.connect(eqLow);
  eqLow.connect(eqLowMid);
  eqLowMid.connect(eqMid);
  eqMid.connect(eqPres);
  eqPres.connect(eqAir);
  eqAir.connect(lowFocus);

  // 2. Parallel Harmonic Exciter
  const exciterDry = ctx.createGain();
  const exciterWet = ctx.createGain();
  const exciterShaper = ctx.createWaveShaper();
  exciterShaper.oversample = '4x';
  const exciterOut = ctx.createGain();

  lowFocus.connect(exciterDry);
  exciterDry.connect(exciterOut);
  lowFocus.connect(exciterShaper);
  exciterShaper.connect(exciterWet);
  exciterWet.connect(exciterOut);

  // 3. Glue Dynamics Compressor (with clean bypass crossfade)
  const comp = ctx.createDynamicsCompressor();
  comp.knee.value = 10;
  const compMakeup = ctx.createGain();
  const compBypassDry = ctx.createGain();
  const compBypassWet = ctx.createGain();
  const compOut = ctx.createGain();

  exciterOut.connect(compBypassDry);
  compBypassDry.connect(compOut);
  exciterOut.connect(comp);
  comp.connect(compMakeup);
  compMakeup.connect(compBypassWet);
  compBypassWet.connect(compOut);

  // 4. True Mid/Side Stereo Imager
  // Mid = 0.5*(L+R), Side = 0.5*(L-R)
  // OutL = Mid + w*Side, OutR = Mid - w*Side
  const splitter = ctx.createChannelSplitter(2);
  const merger = ctx.createChannelMerger(2);
  const midSum = ctx.createGain();
  midSum.gain.value = 0.5;

  const sideSum = ctx.createGain();
  sideSum.gain.value = 0.5;
  const invertR = ctx.createGain();
  invertR.gain.value = -1;

  const sideGainPos = ctx.createGain();
  const sideGainNeg = ctx.createGain();

  compOut.connect(splitter);
  // Mid: L + R
  splitter.connect(midSum, 0);
  splitter.connect(midSum, 1);
  // Side: L - R
  splitter.connect(sideSum, 0);
  splitter.connect(invertR, 1);
  invertR.connect(sideSum);

  sideSum.connect(sideGainPos);
  sideSum.connect(sideGainNeg);

  // L = Mid + Side*w
  midSum.connect(merger, 0, 0);
  sideGainPos.connect(merger, 0, 0);
  // R = Mid - Side*w
  midSum.connect(merger, 0, 1);
  sideGainNeg.connect(merger, 0, 1);

  // 5. IRC Brickwall Maximizer
  const maxDrive = ctx.createGain();
  const maxLimiter = ctx.createDynamicsCompressor();
  maxLimiter.ratio.value = 20;
  maxLimiter.knee.value = 0;
  maxLimiter.attack.value = 0.001;
  maxLimiter.release.value = 0.08;
  const maxClipper = ctx.createWaveShaper();
  maxClipper.oversample = '4x';

  const maxBypassDry = ctx.createGain();
  const maxBypassWet = ctx.createGain();
  const maxOut = ctx.createGain();

  merger.connect(maxBypassDry);
  maxBypassDry.connect(maxOut);

  merger.connect(maxDrive);
  maxDrive.connect(maxLimiter);
  maxLimiter.connect(maxClipper);
  maxClipper.connect(maxBypassWet);
  maxBypassWet.connect(maxOut);

  maxOut.connect(wetGain);
  wetGain.connect(output);

  const applyParams = (p: OzoneParams, immediate = false) => {
    const now = ctx.currentTime;
    const set = (param: AudioParam, val: number) => {
      if (immediate) {
        param.setValueAtTime(val, now);
      } else {
        param.setTargetAtTime(val, now, 0.018);
      }
    };

    // Global A/B Bypass
    set(dryGain.gain, p.bypassAll ? 1 : 0);
    set(wetGain.gain, p.bypassAll ? 0 : 1);

    // HPF & EQ
    set(hpf.frequency, p.lowFocusEnabled ? Math.max(20, Math.min(50, p.subTightenHz)) : 12);
    set(eqLow.gain, p.eqEnabled ? p.eqLowShelf : 0);
    set(eqLowMid.gain, p.eqEnabled ? p.eqLowMid : 0);
    set(eqMid.gain, p.eqEnabled ? p.eqMid : 0);
    set(eqPres.gain, p.eqEnabled ? p.eqPresence : 0);
    set(eqAir.gain, p.eqEnabled ? p.eqAirShelf : 0);
    set(lowFocus.gain, p.lowFocusEnabled ? (p.lowFocusPunch / 100) * 3.8 : 0);

    // Exciter
    exciterShaper.curve = makeExciterCurve(p.exciterMode, p.exciterDrive);
    const wetAmt = p.exciterEnabled ? Math.max(0, Math.min(1, p.exciterMix / 100)) : 0;
    set(exciterDry.gain, 1 - wetAmt * 0.72);
    set(exciterWet.gain, wetAmt * 0.82);

    // Dynamics Compressor
    set(comp.threshold, p.compThreshold);
    set(comp.ratio, Math.max(1.1, p.compRatio));
    set(comp.attack, Math.max(0.001, p.compAttackMs / 1000));
    set(comp.release, Math.max(0.02, p.compReleaseMs / 1000));
    set(compMakeup.gain, dbToGain(p.compMakeupDb));
    set(compBypassDry.gain, p.dynamicsEnabled ? 0 : 1);
    set(compBypassWet.gain, p.dynamicsEnabled ? 1 : 0);

    // Mid/Side Imager
    const width = p.imagerEnabled ? Math.max(0.4, Math.min(1.85, p.stereoWidthPct / 100)) : 1;
    set(sideGainPos.gain, width);
    set(sideGainNeg.gain, -width);

    // Maximizer
    set(maxDrive.gain, dbToGain(p.maximizerDriveDb));
    set(maxLimiter.threshold, Math.min(-0.2, p.maximizerCeilingDb - 0.8));
    maxClipper.curve = makeCeilingClipperCurve(p.maximizerCeilingDb);
    set(maxBypassDry.gain, p.maximizerEnabled ? 0 : 1);
    set(maxBypassWet.gain, p.maximizerEnabled ? 1 : 0);
  };

  applyParams(initial, true);

  return {
    input,
    output,
    dryGain,
    wetGain,
    hpf,
    eqLow,
    eqLowMid,
    eqMid,
    eqPres,
    eqAir,
    lowFocus,
    exciterShaper,
    exciterDry,
    exciterWet,
    comp,
    compMakeup,
    compBypassDry,
    compBypassWet,
    sideGainPos,
    sideGainNeg,
    maxDrive,
    maxLimiter,
    maxClipper,
    maxBypassDry,
    maxBypassWet,
    applyParams,
  };
}

/**
 * Analyzes an AudioBuffer (Master Assistant) to inspect loudness, dynamic range,
 * and spectral tilt, returning an intelligent tailored mastering suggestion.
 */
export function analyzeAudioBuffer(buffer: AudioBuffer): AudioAnalysisReport {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const len = ch0.length;
  const step = Math.max(1, Math.floor(len / 120_000));

  let peak = 0.00001;
  let sumSq = 0;
  let count = 0;
  // Simple 1-pole crossover spectral energy split (Low < 250Hz, Mid, High > 3.5kHz)
  let lp = 0;
  let hpPrev = 0;
  let hpOut = 0;
  let lowSq = 0;
  let midSq = 0;
  let highSq = 0;
  const alphaLow = 0.04;
  const alphaHigh = 0.68;

  for (let i = 0; i < len; i += step) {
    const s = (ch0[i] + ch1[i]) * 0.5;
    peak = Math.max(peak, Math.abs(ch0[i]), Math.abs(ch1[i]));
    sumSq += s * s;
    count++;

    lp += alphaLow * (s - lp);
    hpOut = alphaHigh * (hpOut + s - hpPrev);
    hpPrev = s;
    const mid = s - lp - hpOut;

    lowSq += lp * lp;
    midSq += mid * mid;
    highSq += hpOut * hpOut;
  }

  const rms = Math.sqrt(sumSq / Math.max(1, count));
  const inputPeakDb = Number(gainToDb(peak).toFixed(1));
  const inputRmsDb = Number(gainToDb(rms).toFixed(1));
  const estimatedLufs = Number((inputRmsDb - 0.8).toFixed(1));
  const crestFactorDb = Number(Math.max(0, inputPeakDb - inputRmsDb).toFixed(1));

  const totalEnergy = lowSq + midSq + highSq + 1e-9;
  const lowEnergyPct = Math.round((lowSq / totalEnergy) * 100);
  const highEnergyPct = Math.round((highSq / totalEnergy) * 100);
  const midEnergyPct = Math.max(0, 100 - lowEnergyPct - highEnergyPct);

  let recommendation = 'Balanced spectral profile — applied studio polish & streaming loudness.';
  if (estimatedLufs < -16) {
    recommendation =
      'Quiet mix detected with generous headroom — boosted Maximizer drive & Glue Compressor for club/streaming loudness.';
  } else if (lowEnergyPct < 24) {
    recommendation =
      'Light low-end detected — enhanced 65Hz Low Shelf & Low-End Focus punch for Afro/club speakers.';
  } else if (highEnergyPct < 14) {
    recommendation =
      'Dark top-end detected — opened 12kHz Air Shelf & Tape Exciter for crisp vocal sparkle.';
  } else if (crestFactorDb < 7) {
    recommendation =
      'Already hot mix — dialed back compressor & maximizer drive to preserve punch and prevent distortion.';
  }

  return {
    durationSec: buffer.duration,
    sampleRate: buffer.sampleRate,
    inputPeakDb,
    inputRmsDb,
    estimatedLufs,
    crestFactorDb,
    lowEnergyPct,
    midEnergyPct,
    highEnergyPct,
    recommendation,
  };
}

/**
 * Generates Master Assistant auto-calibrated Ozone parameters from real buffer analysis + chosen target style.
 */
export function buildMasterAssistantParams(
  report: AudioAnalysisReport,
  presetId: MasteringPresetId
): OzoneParams {
  const base =
    MASTERING_PRESETS.find((p) => p.id === presetId)?.params || MASTERING_PRESETS[0].params;
  const p: OzoneParams = { bypassAll: false, ...base };

  // Auto-adapt Maximizer drive to incoming LUFS
  const targetLufs =
    presetId === 'streaming_spotify'
      ? -14
      : presetId === 'hiphop_trap'
        ? -8.5
        : presetId === 'makossa_warmth' || presetId === 'vocal_rnb'
          ? -11.2
          : -9.5;
  const neededGain = targetLufs - report.estimatedLufs;
  p.maximizerDriveDb = Number(Math.max(0.5, Math.min(11, neededGain * 0.72)).toFixed(1));

  // Auto-adapt EQ tilt based on spectral balance
  if (report.lowEnergyPct < 24) p.eqLowShelf = Number(Math.min(4.5, p.eqLowShelf + 1.4).toFixed(1));
  if (report.lowEnergyPct > 52) p.eqLowShelf = Number(Math.max(-2.5, p.eqLowShelf - 1.5).toFixed(1));
  if (report.highEnergyPct < 14) p.eqAirShelf = Number(Math.min(4.5, p.eqAirShelf + 1.3).toFixed(1));
  if (report.crestFactorDb < 7) {
    p.compRatio = Math.max(1.5, Number((p.compRatio * 0.7).toFixed(1)));
    p.maximizerDriveDb = Number(Math.min(3.5, p.maximizerDriveDb).toFixed(1));
  }

  return p;
}

/**
 * Real-time interactive Ozone Mastering Engine with instant A/B bypass & 60fps metering.
 */
export class LungobayOzoneEngine {
  private ctx: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  private chain: BuiltChain | null = null;
  private analyser: AnalyserNode | null = null;
  private leftAnalyser: AnalyserNode | null = null;
  private rightAnalyser: AnalyserNode | null = null;
  private params: OzoneParams = { ...DEFAULT_OZONE_PARAMS };

  private isPlaying = false;
  private startOffset = 0;
  private startedAtCtxTime = 0;

  private freqData = new Uint8Array(128);
  private leftTimeData = new Float32Array(512);
  private rightTimeData = new Float32Array(512);

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.chain = buildMasteringGraph(this.ctx, this.params);

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      const meterSplit = this.ctx.createChannelSplitter(2);
      this.leftAnalyser = this.ctx.createAnalyser();
      this.leftAnalyser.fftSize = 512;
      this.rightAnalyser = this.ctx.createAnalyser();
      this.rightAnalyser.fftSize = 512;

      this.chain.output.connect(this.analyser);
      this.chain.output.connect(meterSplit);
      meterSplit.connect(this.leftAnalyser, 0);
      meterSplit.connect(this.rightAnalyser, 1);
      this.chain.output.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public async loadFile(file: File): Promise<AudioAnalysisReport> {
    this.stop();
    const ctx = this.ensureContext();
    const arr = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    this.buffer = decoded;
    this.startOffset = 0;
    return analyzeAudioBuffer(decoded);
  }

  public async loadUrl(url: string): Promise<AudioAnalysisReport> {
    this.stop();
    const ctx = this.ensureContext();
    const res = await fetch(url);
    if (!res.ok) throw new Error('Could not load audio track into Mastering Console.');
    const arr = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);
    this.buffer = decoded;
    this.startOffset = 0;
    return analyzeAudioBuffer(decoded);
  }

  public getBuffer(): AudioBuffer | null {
    return this.buffer;
  }

  public updateParams(next: OzoneParams): void {
    this.params = { ...next };
    if (this.chain) {
      this.chain.applyParams(this.params, false);
    }
  }

  public play(fromSec?: number): void {
    if (!this.buffer) return;
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    this.stopNodeOnly();

    const offset =
      typeof fromSec === 'number'
        ? Math.max(0, Math.min(fromSec, Math.max(0, this.buffer.duration - 0.1)))
        : this.startOffset;

    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    src.connect(this.chain!.input);
    src.start(0, offset);

    this.source = src;
    this.startOffset = offset;
    this.startedAtCtxTime = ctx.currentTime;
    this.isPlaying = true;
  }

  public pause(): void {
    if (!this.isPlaying || !this.ctx || !this.buffer) return;
    const elapsed = this.ctx.currentTime - this.startedAtCtxTime;
    this.startOffset = (this.startOffset + elapsed) % Math.max(0.1, this.buffer.duration);
    this.stopNodeOnly();
    this.isPlaying = false;
  }

  public stop(): void {
    this.stopNodeOnly();
    this.isPlaying = false;
    this.startOffset = 0;
  }

  public seek(sec: number): void {
    if (!this.buffer) return;
    const clamped = Math.max(0, Math.min(sec, Math.max(0, this.buffer.duration - 0.1)));
    this.startOffset = clamped;
    if (this.isPlaying) {
      this.play(clamped);
    }
  }

  private stopNodeOnly(): void {
    if (this.source) {
      try {
        this.source.stop();
        this.source.disconnect();
      } catch {
        // already stopped
      }
      this.source = null;
    }
  }

  public getMeterSnapshot(): LiveMeterSnapshot {
    const duration = this.buffer?.duration || 0;
    let currentTime = this.startOffset;
    if (this.isPlaying && this.ctx && duration > 0) {
      currentTime = (this.startOffset + (this.ctx.currentTime - this.startedAtCtxTime)) % duration;
    }

    if (!this.isPlaying || !this.analyser || !this.leftAnalyser || !this.rightAnalyser) {
      this.freqData.fill(0);
      return {
        isPlaying: false,
        currentTime,
        duration,
        leftRmsDb: -60,
        rightRmsDb: -60,
        peakDb: -60,
        lufsShort: -60,
        gainReductionDb: 0,
        spectrum: this.freqData,
      };
    }

    this.analyser.getByteFrequencyData(this.freqData);
    this.leftAnalyser.getFloatTimeDomainData(this.leftTimeData);
    this.rightAnalyser.getFloatTimeDomainData(this.rightTimeData);

    let lSq = 0;
    let rSq = 0;
    let peak = 0.00001;
    for (let i = 0; i < this.leftTimeData.length; i++) {
      const lv = this.leftTimeData[i];
      const rv = this.rightTimeData[i];
      lSq += lv * lv;
      rSq += rv * rv;
      peak = Math.max(peak, Math.abs(lv), Math.abs(rv));
    }
    const lRms = Math.sqrt(lSq / this.leftTimeData.length);
    const rRms = Math.sqrt(rSq / this.rightTimeData.length);
    const leftRmsDb = Math.max(-60, gainToDb(lRms));
    const rightRmsDb = Math.max(-60, gainToDb(rRms));
    const peakDb = Math.max(-60, gainToDb(peak));
    const lufsShort = Math.max(-60, (leftRmsDb + rightRmsDb) * 0.5 - 0.6);

    const grComp = this.params.dynamicsEnabled && !this.params.bypassAll ? this.chain?.comp.reduction || 0 : 0;
    const grLim = this.params.maximizerEnabled && !this.params.bypassAll ? this.chain?.maxLimiter.reduction || 0 : 0;

    return {
      isPlaying: true,
      currentTime,
      duration,
      leftRmsDb,
      rightRmsDb,
      peakDb,
      lufsShort,
      gainReductionDb: Math.min(0, grComp + grLim),
      spectrum: this.freqData,
    };
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.chain = null;
    }
  }
}

/**
 * Renders the FULL audio track offline through the active 7-module Ozone Mastering Chain
 * and encodes a real, broadcast-ready 44.1kHz 16-bit Stereo PCM WAV Blob for download.
 */
export async function renderMasteredWavBlob(
  sourceBuffer: AudioBuffer,
  params: OzoneParams
): Promise<Blob> {
  const sampleRate = sourceBuffer.sampleRate || 44100;
  const offline = new OfflineAudioContext(2, sourceBuffer.length, sampleRate);
  const chain = buildMasteringGraph(offline, { ...params, bypassAll: false });
  const src = offline.createBufferSource();
  src.buffer = sourceBuffer;
  src.connect(chain.input);
  chain.output.connect(offline.destination);
  src.start(0);

  const rendered = await offline.startRendering();
  return encodeAudioBufferToWavBlob(rendered, params.maximizerCeilingDb);
}

function encodeAudioBufferToWavBlob(buffer: AudioBuffer, ceilingDb: number): Blob {
  const numChannels = 2;
  const sampleRate = buffer.sampleRate;
  const frames = buffer.length;
  const left = buffer.getChannelData(0);
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;

  const ceilingLinear = dbToGain(Math.min(-0.05, Math.max(-3, ceilingDb)));
  const pcmBytes = frames * numChannels * 2;
  const arrayBuffer = new ArrayBuffer(44 + pcmBytes);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmBytes, true);

  let offset = 44;
  for (let i = 0; i < frames; i++) {
    const l = Math.max(-ceilingLinear, Math.min(ceilingLinear, left[i]));
    const r = Math.max(-ceilingLinear, Math.min(ceilingLinear, right[i]));
    view.setInt16(offset, Math.round(l * 32767), true);
    view.setInt16(offset + 2, Math.round(r * 32767), true);
    offset += 4;
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}
