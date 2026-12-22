import type { Track } from '../src/types';

/**
 * Studio-Grade 44.1kHz 16-bit Stereo HD Audio Renderer for Lungobay.
 * Produces rich, full-bodied, stereo musical productions tailored to each track's
 * genre (Afrobeats, Makossa, Hip-Hop/Trap, Bikutsi 6/8, Mbole), BPM, and musical key.
 * Output is a valid standard PCM RIFF/WAVE Stereo 44.1kHz buffer (1,411 kbps CD/HD quality)
 * that plays reliably in every browser via standard HTML5 <audio> with Range seeking.
 */

const SAMPLE_RATE = 44100;
const CHANNELS = 2;

// Deterministic PRNG for crisp hi-hat / snare noise textures (consistent per track)
function createRng(seed: number) {
  let s = (seed >>> 0) || 123456789;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function parseRootFreq(track: Pick<Track, 'keyFreq' | 'musicalKey'>): number {
  const key = (track.musicalKey || '').toLowerCase();
  const map: Record<string, number> = {
    'c#': 277.18,
    'd#': 311.13,
    'f#': 185.0,
    'g#': 207.65,
    'a#': 233.08,
    c: 261.63,
    d: 293.66,
    e: 164.81,
    f: 174.61,
    g: 196.0,
    a: 220.0,
    b: 246.94,
  };
  for (const [k, v] of Object.entries(map)) {
    if (key.startsWith(k)) return v;
  }
  return track.keyFreq || 220;
}

// Natural minor & major pentatonic/diatonic ratios
const MINOR_SCALE = [1, 1.1225, 1.1892, 1.3348, 1.4983, 1.5874, 1.7818, 2];
const MAJOR_SCALE = [1, 1.1225, 1.2599, 1.3348, 1.4983, 1.6818, 1.8877, 2];

export function renderHdStereoWav(
  track: Pick<Track, 'id' | 'title' | 'genre' | 'mood' | 'bpm' | 'keyFreq' | 'musicalKey' | 'kind'>,
  durationSeconds = 20
): Buffer {
  const numFrames = SAMPLE_RATE * durationSeconds;
  const left = new Float32Array(numFrames);
  const right = new Float32Array(numFrames);

  const seed = hashString(`${track.id}:${track.title}`);
  const rng = createRng(seed);

  const bpm = Math.max(82, Math.min(142, track.bpm || 110));
  const beatDur = 60 / bpm;
  const stepDur = beatDur / 4; // 16th-note resolution
  const totalSteps = Math.ceil(durationSeconds / stepDur);

  const root = parseRootFreq(track);
  const isMinor =
    track.mood === 'hiphop' ||
    track.mood === 'mbole' ||
    track.mood === 'soul' ||
    (track.musicalKey || '').toLowerCase().includes('minor');
  const scale = isMinor ? MINOR_SCALE : MAJOR_SCALE;

  // 4-bar chord progressions by genre
  const progressions: Record<string, number[][]> = {
    afropop: [
      [0, 2, 4, 6],
      [5, 0, 2, 4],
      [3, 5, 0, 2],
      [4, 6, 1, 3],
    ],
    makossa: [
      [0, 2, 4, 7],
      [3, 5, 0, 2],
      [4, 6, 1, 4],
      [0, 2, 4, 6],
    ],
    hiphop: [
      [0, 2, 4, 6],
      [0, 2, 4, 6],
      [5, 0, 2, 4],
      [4, 6, 1, 3],
    ],
    bikutsi: [
      [0, 2, 4, 7],
      [4, 6, 1, 4],
      [3, 5, 0, 3],
      [4, 6, 1, 4],
    ],
    mbole: [
      [0, 2, 4, 7],
      [0, 2, 4, 7],
      [3, 5, 0, 2],
      [4, 6, 1, 3],
    ],
    soul: [
      [0, 2, 4, 6],
      [3, 5, 0, 2],
      [5, 0, 2, 4],
      [4, 6, 1, 3],
    ],
  };

  const prog = progressions[track.mood] || progressions.afropop;

  const addKick = (startFrame: number, punch = 0.75, subTail = 0.24) => {
    const len = Math.floor(SAMPLE_RATE * subTail);
    for (let i = 0; i < len && startFrame + i < numFrames; i++) {
      const t = i / SAMPLE_RATE;
      const freq = 46 + 118 * Math.exp(-t * 36);
      const phase = 2 * Math.PI * (46 * t + (118 / 36) * (1 - Math.exp(-t * 36)));
      const env = Math.exp(-t * (track.mood === 'hiphop' ? 7.5 : 13));
      const click = Math.exp(-t * 220) * 0.25;
      const s = (Math.sin(phase) + click) * env * punch;
      left[startFrame + i] += s;
      right[startFrame + i] += s;
    }
  };

  const addSnareOrRim = (startFrame: number, isRim: boolean, vol = 0.42) => {
    const len = Math.floor(SAMPLE_RATE * (isRim ? 0.08 : 0.19));
    let lp = 0;
    for (let i = 0; i < len && startFrame + i < numFrames; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * (isRim ? 55 : 22));
      const noise = rng();
      lp = lp * 0.65 + noise * 0.35;
      const tone = isRim
        ? Math.sin(2 * Math.PI * 520 * t) * 0.7 + Math.sin(2 * Math.PI * 1120 * t) * 0.3
        : Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 30) * 0.55;
      const s = (tone + (isRim ? lp * 0.28 : (noise - lp * 0.4) * 0.75)) * env * vol;
      left[startFrame + i] += s * 0.96;
      right[startFrame + i] += s * 1.04;
    }
  };

  const addHiHat = (startFrame: number, open = false, vol = 0.16, pan = 0.12) => {
    const len = Math.floor(SAMPLE_RATE * (open ? 0.18 : 0.045));
    let prev = 0;
    for (let i = 0; i < len && startFrame + i < numFrames; i++) {
      const t = i / SAMPLE_RATE;
      const n = rng();
      const hp = n - prev * 0.88; // Crisp high-pass hat
      prev = n;
      const env = Math.exp(-t * (open ? 16 : 85));
      const s = hp * env * vol;
      left[startFrame + i] += s * (1 - pan);
      right[startFrame + i] += s * (1 + pan);
    }
  };

  const addBass = (startFrame: number, freq: number, durSec: number, vol = 0.44, glide808 = false) => {
    const len = Math.floor(SAMPLE_RATE * durSec);
    let lp = 0;
    for (let i = 0; i < len && startFrame + i < numFrames; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.008);
      const decay = Math.exp(-t * (glide808 ? 2.6 : 4.2));
      const f = glide808 ? freq * (1 + 0.12 * Math.exp(-t * 28)) : freq;
      const raw =
        Math.sin(2 * Math.PI * f * t) * 0.72 +
        Math.sin(4 * Math.PI * f * t) * 0.22 +
        Math.sin(6 * Math.PI * f * t) * 0.08;
      lp = lp * 0.7 + raw * 0.3;
      const s = lp * attack * decay * vol;
      left[startFrame + i] += s;
      right[startFrame + i] += s;
    }
  };

  const addRhodesChord = (startFrame: number, freqs: number[], durSec: number, vol = 0.16) => {
    const len = Math.floor(SAMPLE_RATE * durSec);
    for (let i = 0; i < len && startFrame + i < numFrames; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.015);
      const release = Math.exp(-t * 1.9);
      const env = attack * release * vol;
      let sumL = 0;
      let sumR = 0;
      for (let n = 0; n < freqs.length; n++) {
        const f = freqs[n];
        // Slight stereo chorus detune for warm studio width
        const lOsc =
          Math.sin(2 * Math.PI * (f * 0.9985) * t) +
          0.22 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 5);
        const rOsc =
          Math.sin(2 * Math.PI * (f * 1.0015) * t) +
          0.22 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 5);
        const pan = (n / Math.max(1, freqs.length - 1) - 0.5) * 0.45;
        sumL += lOsc * (1 - pan);
        sumR += rOsc * (1 + pan);
      }
      left[startFrame + i] += (sumL / freqs.length) * env;
      right[startFrame + i] += (sumR / freqs.length) * env;
    }
  };

  const addPluckLead = (startFrame: number, freq: number, durSec: number, vol = 0.2, pan = 0.25) => {
    const len = Math.floor(SAMPLE_RATE * durSec);
    for (let i = 0; i < len && startFrame + i < numFrames; i++) {
      const t = i / SAMPLE_RATE;
      const attack = Math.min(1, t / 0.004);
      const decay = Math.exp(-t * 6.5);
      const overtone = Math.exp(-t * 18);
      const wave =
        Math.sin(2 * Math.PI * freq * t) * 0.72 +
        Math.sin(4 * Math.PI * freq * t) * 0.28 * overtone +
        Math.sin(6 * Math.PI * freq * t) * 0.14 * overtone;
      const s = wave * attack * decay * vol;
      left[startFrame + i] += s * (1 - pan);
      right[startFrame + i] += s * (1 + pan);
    }
  };

  // Melody motif unique to each track
  const motifBase = [0, 2, 4, 2, 5, 4, 2, 1];
  const offset = seed % 4;

  for (let step = 0; step < totalSteps; step++) {
    const startFrame = Math.floor(step * stepDur * SAMPLE_RATE);
    if (startFrame >= numFrames) break;

    const bar = Math.floor(step / 16) % 4;
    const pos = step % 16;
    const chordDegs = prog[bar];
    const bassFreq = (root * scale[chordDegs[0] % scale.length]) / 2;

    // 1. Drums per genre
    if (track.mood === 'hiphop') {
      if (pos === 0 || pos === 6 || pos === 10 || (bar === 3 && pos === 14)) {
        addKick(startFrame, 0.85, 0.34);
        addBass(startFrame, bassFreq, stepDur * 4.5, 0.48, true);
      }
      if (pos === 4 || pos === 12) addSnareOrRim(startFrame, false, 0.46);
      if (pos % 2 === 0 || pos === 15) addHiHat(startFrame, pos === 14, pos % 4 === 0 ? 0.17 : 0.11, -0.18);
    } else if (track.mood === 'makossa') {
      if (pos % 4 === 0 || pos === 14) addKick(startFrame, 0.76, 0.22);
      if (pos === 4 || pos === 12) addSnareOrRim(startFrame, false, 0.38);
      if (pos === 2 || pos === 6 || pos === 10 || pos === 14) addHiHat(startFrame, false, 0.16, 0.2);
      // Iconic syncopated Makossa bassline
      if (pos === 0 || pos === 3 || pos === 6 || pos === 8 || pos === 11 || pos === 14) {
        const bNote = scale[chordDegs[(pos % 3)] % scale.length];
        addBass(startFrame, (root * bNote) / 2, stepDur * 2.2, 0.44, false);
      }
    } else if (track.mood === 'bikutsi') {
      // Energetic 6/8 feel
      if (pos % 3 === 0) addKick(startFrame, 0.78, 0.2);
      if (pos % 6 === 3) addSnareOrRim(startFrame, true, 0.44);
      if (pos % 2 === 1) addHiHat(startFrame, false, 0.15, 0.18);
      if (pos === 0 || pos === 6 || pos === 9 || pos === 12) {
        addBass(startFrame, bassFreq, stepDur * 2.5, 0.42, false);
      }
    } else if (track.mood === 'mbole') {
      if (pos === 0 || pos === 4 || pos === 10 || pos === 12) addKick(startFrame, 0.84, 0.24);
      if (pos === 3 || pos === 7 || pos === 11 || pos === 15) addSnareOrRim(startFrame, true, 0.46);
      if (pos % 2 === 0) addHiHat(startFrame, pos === 14, 0.15, -0.15);
      if (pos === 0 || pos === 6 || pos === 10) addBass(startFrame, bassFreq, stepDur * 3, 0.46, true);
    } else {
      // Afropop / Afrobeats / Soul (classic tresillo Afrobeats bounce!)
      if (pos === 0 || pos === 4 || pos === 8 || pos === 12) addKick(startFrame, 0.78, 0.24);
      if (pos === 3 || pos === 6 || pos === 11 || pos === 14) addSnareOrRim(startFrame, true, 0.4);
      if (pos % 2 === 0) addHiHat(startFrame, pos === 14, 0.13, 0.18);
      if (pos === 0 || pos === 6 || pos === 10) {
        addBass(startFrame, bassFreq, stepDur * 3.4, 0.45, true);
      }
    }

    // 2. Warm Stereo Rhodes Chords on bar downbeats + syncopated stab
    if (pos === 0 || pos === 10) {
      const chordFreqs = chordDegs.map((deg) => root * scale[deg % scale.length]);
      addRhodesChord(startFrame, chordFreqs, stepDur * (pos === 0 ? 9 : 5.5), 0.18);
    }

    // 3. Guitar / Balafon / Afrobeats Pluck Hook (enters after bar 0 or immediately for beats)
    if (step >= 8 || track.kind === 'beat') {
      const hit = pos === 0 || pos === 3 || pos === 6 || pos === 8 || pos === 11 || pos === 14;
      if (hit) {
        const idx = (Math.floor(pos / 2) + bar + offset) % motifBase.length;
        const deg = motifBase[idx];
        const melFreq = root * 2 * scale[deg % scale.length];
        addPluckLead(startFrame, melFreq, stepDur * 2.4, 0.17, (pos % 4 === 0 ? -0.22 : 0.24));
      }
    }
  }

  // Simple stereo slap-back studio delay for rich depth
  const delayFrames = Math.floor(SAMPLE_RATE * (beatDur * 0.75));
  for (let i = delayFrames; i < numFrames; i++) {
    left[i] += right[i - delayFrames] * 0.18;
    right[i] += left[i - delayFrames] * 0.16;
  }

  // Soft-clip master limiter + normalize to loud, clean -1 dB HD PCM
  let peak = 0.001;
  for (let i = 0; i < numFrames; i++) {
    const al = Math.abs(left[i]);
    const ar = Math.abs(right[i]);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
  }
  const gain = Math.min(1.6, 0.9 / peak);

  const dataBytes = numFrames * CHANNELS * 2;
  const wav = Buffer.alloc(44 + dataBytes);

  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8, 'ascii');
  wav.write('fmt ', 12, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(CHANNELS, 22); // Stereo
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * CHANNELS * 2, 28);
  wav.writeUInt16LE(CHANNELS * 2, 32);
  wav.writeUInt16LE(16, 34); // 16-bit
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(dataBytes, 40);

  let ptr = 44;
  for (let i = 0; i < numFrames; i++) {
    const sl = Math.tanh(left[i] * gain);
    const sr = Math.tanh(right[i] * gain);
    wav.writeInt16LE(Math.round(sl * 32767), ptr);
    wav.writeInt16LE(Math.round(sr * 32767), ptr + 2);
    ptr += 4;
  }

  return wav;
}
