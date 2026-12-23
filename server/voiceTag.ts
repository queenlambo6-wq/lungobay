import fs from 'node:fs';
import path from 'node:path';
import type { VoiceTagPosition } from '../src/types';

const DEFAULT_TAG_PATH = path.resolve(process.cwd(), 'server', 'assets', 'lungobay-voice-tag.wav');
let cachedDefaultTag: Buffer | null = null;

export function getBuiltInVoiceTagWav(): Buffer {
  if (cachedDefaultTag) return cachedDefaultTag;
  if (fs.existsSync(DEFAULT_TAG_PATH)) {
    cachedDefaultTag = fs.readFileSync(DEFAULT_TAG_PATH);
    return cachedDefaultTag;
  }
  // Minimal fallback studio chime WAV if asset ever missing
  const sampleRate = 44100;
  const frames = Math.floor(sampleRate * 0.9);
  const buf = Buffer.alloc(44 + frames * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + frames * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    const freq = t < 0.25 ? 587.33 : 880;
    const env = Math.exp(-t * 4.5);
    const val = Math.round(Math.sin(2 * Math.PI * freq * t) * env * 14000);
    buf.writeInt16LE(val, 44 + i * 4);
    buf.writeInt16LE(val, 44 + i * 4 + 2);
  }
  cachedDefaultTag = buf;
  return buf;
}

interface ParsedPcmWav {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  dataOffset: number;
  dataSize: number;
  frames: number;
}

export function isPcm16Wav(buf: Buffer): boolean {
  return (
    buf.length > 44 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE'
  );
}

function parsePcm16Wav(buf: Buffer): ParsedPcmWav | null {
  if (!isPcm16Wav(buf)) return null;
  let audioFormat = 1;
  let channels = 2;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ' && offset + 24 <= buf.length) {
      audioFormat = buf.readUInt16LE(offset + 8);
      channels = buf.readUInt16LE(offset + 10);
      sampleRate = buf.readUInt32LE(offset + 12);
      bitsPerSample = buf.readUInt16LE(offset + 22);
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, buf.length - dataOffset);
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (audioFormat !== 1 || bitsPerSample !== 16 || (channels !== 1 && channels !== 2) || dataOffset < 0) {
    return null;
  }
  const bytesPerFrame = channels * 2;
  return {
    sampleRate,
    channels,
    bitsPerSample,
    dataOffset,
    dataSize,
    frames: Math.floor(dataSize / bytesPerFrame),
  };
}

/**
 * Physically mixes the Lungobay Voice Tag WAV into a 16-bit PCM WAV track at the
 * start, end, or both — with smooth intro/outro ducking so the tag is crisp and clear.
 */
export function bakeVoiceTagIntoWav(
  sourceWav: Buffer,
  tagWav: Buffer,
  position: VoiceTagPosition
): Buffer {
  const src = parsePcm16Wav(sourceWav);
  const tag = parsePcm16Wav(tagWav);
  if (!src || !tag || src.frames < 1000 || tag.frames < 100) {
    return sourceWav;
  }

  const out = Buffer.from(sourceWav);
  const rateRatio = tag.sampleRate / src.sampleRate;
  const tagFramesInSrcRate = Math.min(
    src.frames,
    Math.max(1, Math.floor(tag.frames / rateRatio))
  );

  const readTagSample = (frameIdx: number, ch: number): number => {
    const mapped = Math.min(tag.frames - 1, Math.floor(frameIdx * rateRatio));
    const useCh = tag.channels === 1 ? 0 : Math.min(ch, 1);
    const pos = tag.dataOffset + (mapped * tag.channels + useCh) * 2;
    return tagWav.readInt16LE(pos) / 32768;
  };

  const overlayAt = (startFrame: number) => {
    const fadeFrames = Math.min(Math.floor(src.sampleRate * 0.08), Math.floor(tagFramesInSrcRate / 4));
    for (let i = 0; i < tagFramesInSrcRate; i++) {
      const targetFrame = startFrame + i;
      if (targetFrame < 0 || targetFrame >= src.frames) continue;

      // Smooth ducking envelope (ducks music to 42% while voice tag speaks)
      let duckDepth = 1;
      if (i < fadeFrames) duckDepth = i / Math.max(1, fadeFrames);
      else if (i > tagFramesInSrcRate - fadeFrames) {
        duckDepth = (tagFramesInSrcRate - i) / Math.max(1, fadeFrames);
      }
      const musicGain = 1 - 0.58 * duckDepth;

      for (let ch = 0; ch < src.channels; ch++) {
        const bytePos = src.dataOffset + (targetFrame * src.channels + ch) * 2;
        const musicVal = out.readInt16LE(bytePos) / 32768;
        const tagVal = readTagSample(i, ch);
        const mixed = Math.tanh((musicVal * musicGain + tagVal * 0.92) * 1.02);
        out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(mixed * 32767))), bytePos);
      }
    }
  };

  if (position === 'start' || position === 'both') {
    const startOffset = Math.min(Math.floor(src.sampleRate * 0.12), Math.max(0, src.frames - tagFramesInSrcRate));
    overlayAt(startOffset);
  }
  if (position === 'end' || position === 'both') {
    const endStart = Math.max(0, src.frames - tagFramesInSrcRate - Math.floor(src.sampleRate * 0.15));
    overlayAt(endStart);
  }

  return out;
}
