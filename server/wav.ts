/**
 * Generates a clean 16-bit PCM WAV Buffer on the server for seeded catalog tracks
 * that don't yet have an uploaded master audio file on disk.
 */
export function generateSeedTrackWavBuffer(keyFreq = 220, durationSeconds = 5): Buffer {
  const sampleRate = 22050;
  const numSamples = sampleRate * durationSeconds;
  const buffer = Buffer.alloc(44 + numSamples * 2);

  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(numSamples * 2, 40);

  const scale = [1, 1.125, 1.25, 1.5, 1.667, 2];
  const noteLen = Math.floor(sampleRate * 0.25);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const noteIdx = Math.floor(i / noteLen) % scale.length;
    const localT = (i % noteLen) / sampleRate;
    const env = Math.exp(-localT * 6) * (1 - (t / durationSeconds) * 0.3);
    const freq = keyFreq * scale[noteIdx];
    const sample =
      (Math.sin(2 * Math.PI * freq * t) * 0.5 + Math.sin(2 * Math.PI * (freq / 2) * t) * 0.3) * env;
    const pcm = Math.max(-1, Math.min(1, sample));
    buffer.writeInt16LE(Math.round(pcm * 32767), 44 + i * 2);
  }

  return buffer;
}
