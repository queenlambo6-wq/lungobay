import { Track } from '../types';

/**
 * Hybrid Cameroon Audio Engine:
 * 1. Plays real creator-uploaded audio files (`track.audioUrl`) directly from the Lungobay server.
 * 2. Fetches official 30-second previews for seeded Cameroonian songs via iTunes Search API.
 * 3. Seamlessly falls back to a genre-authentic Web Audio Cameroonian groove synthesizer
 *    (Makossa bassline, 6/8 Bikutsi balafon, Mbole street percussion, Afropop chords).
 */
class LungobayAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private step = 0;
  private muted = false;
  private currentTrack: Track | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private previewCache = new Map<string, string | null>();
  private playToken = 0;

  private ensureAudioEl(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
      this.audioEl.loop = true;
      this.audioEl.volume = this.muted ? 0 : 0.8;
    }
    return this.audioEl;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.24;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.audioEl) {
      this.audioEl.volume = muted ? 0 : 0.8;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.24, this.ctx.currentTime, 0.04);
    }
  }

  public seek(sec: number) {
    if (this.audioEl && Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0) {
      this.audioEl.currentTime = Math.min(sec, Math.max(0, this.audioEl.duration - 0.5));
    }
  }

  private async resolvePreviewUrl(track: Track): Promise<string | null> {
    if (this.previewCache.has(track.id)) {
      return this.previewCache.get(track.id) ?? null;
    }
    const query = track.itunesQuery || `${track.artist} ${track.title}`;
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&entity=song&limit=5`,
        { signal: controller.signal }
      );
      window.clearTimeout(timeout);
      if (!res.ok) {
        this.previewCache.set(track.id, null);
        return null;
      }
      const data = (await res.json()) as {
        results?: Array<{ previewUrl?: string; artistName?: string; trackName?: string }>;
      };
      const results = data.results || [];
      const artistLower = track.artist.toLowerCase();
      const exact =
        results.find(
          (r) =>
            r.previewUrl &&
            r.artistName &&
            r.artistName.toLowerCase().includes(artistLower.split(' ')[0])
        ) || results.find((r) => Boolean(r.previewUrl));

      const url = exact?.previewUrl || null;
      this.previewCache.set(track.id, url);
      return url;
    } catch {
      this.previewCache.set(track.id, null);
      return null;
    }
  }

  public start(track: Track) {
    this.stop();
    this.currentTrack = track;
    const token = ++this.playToken;

    const startFallback = () => {
      if (token !== this.playToken) return;
      this.startSynth(track);
    };

    // 1. Real creator-uploaded audio file on Lungobay server
    if (track.audioUrl) {
      this.playHtmlAudio(track.audioUrl, token, startFallback);
      return;
    }

    // 2. Producer beats without uploaded audio play via instrumental groove synth
    if (track.kind === 'beat' || !track.itunesQuery) {
      startFallback();
      return;
    }

    const cached = this.previewCache.get(track.id);
    if (cached) {
      this.playHtmlAudio(cached, token, startFallback);
      return;
    }

    this.resolvePreviewUrl(track).then((previewUrl) => {
      if (token !== this.playToken) return;
      if (previewUrl) {
        this.playHtmlAudio(previewUrl, token, startFallback);
      } else {
        startFallback();
      }
    });
  }

  private playHtmlAudio(url: string, token: number, onErrorFallback: () => void) {
    const el = this.ensureAudioEl();
    if (!el) {
      onErrorFallback();
      return;
    }
    this.stopSynth();
    el.pause();
    el.src = url;
    el.currentTime = 0;
    el.volume = this.muted ? 0 : 0.8;

    const handleError = () => {
      if (token === this.playToken) {
        onErrorFallback();
      }
    };
    el.onerror = handleError;
    el.play().catch(() => {
      if (token === this.playToken) {
        onErrorFallback();
      }
    });
  }

  private startSynth(track: Track) {
    this.stopSynth();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.step = 0;
    const stepMs = (60 / track.bpm / 2) * 1000;

    this.playStep(track, 0);
    this.timerId = window.setInterval(() => {
      this.step = (this.step + 1) % 16;
      this.playStep(track, this.step);
    }, stepMs);
  }

  private stopSynth() {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public stop() {
    this.playToken++;
    this.stopSynth();
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  private playStep(track: Track, step: number) {
    const ctx = this.ctx;
    const out = this.masterGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const root = track.keyFreq;
    const scale = [1, 1.125, 1.25, 1.5, 1.667, 2, 2.25];

    const isBikutsi = track.mood === 'bikutsi';
    const isMbole = track.mood === 'mbole';
    const isMakossa = track.mood === 'makossa';
    const isHipHop = track.mood === 'hiphop';

    const kickHit = isBikutsi
      ? step % 3 === 0
      : isHipHop
        ? step === 0 || step === 6 || step === 10
        : isMbole
          ? step % 4 === 0 || step === 10
          : step % 4 === 0 || (isMakossa && step === 14);
    if (kickHit) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isMbole ? 128 : 110, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    if (
      (isMakossa && (step === 2 || step === 6 || step === 10 || step === 14)) ||
      (isBikutsi && step % 2 === 1) ||
      (isMbole && (step === 3 || step === 7 || step === 11 || step === 15)) ||
      step === 4 ||
      step === 12
    ) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isMbole ? 1420 : 980, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.045);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.06);
    }

    const bassPattern = isMakossa
      ? [0, -1, 0, 2, -1, 3, -1, 4, 0, -1, 2, -1, 3, -1, 1, -1]
      : isBikutsi
        ? [0, -1, -1, 2, -1, -1, 3, -1, 4, -1, -1, 2, 1, -1, -1, -1]
        : isMbole
          ? [0, 0, -1, 3, -1, 0, 2, -1, 0, -1, 4, -1, 3, -1, 1, -1]
          : [0, -1, -1, 0, 2, -1, 3, -1, 4, -1, -1, 3, 2, -1, 1, -1];
    const bassIdx = bassPattern[step];
    if (bassIdx >= 0) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime((root * scale[bassIdx]) / 2, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isMakossa ? 520 : 380, now);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.26);
    }

    const melodyPattern = [2, -1, 4, 3, -1, 5, -1, 4, 2, -1, 3, 1, -1, 4, -1, 2];
    const melIdx = melodyPattern[(step + (this.currentTrack ? track.title.length % 4 : 0)) % 16];
    if (melIdx >= 0 && step % 2 === 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = track.mood === 'afropop' || track.mood === 'soul' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(root * scale[melIdx], now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }
}

export const audioEngine = new LungobayAudioEngine();

/**
 * Triggers a real server-verified audio download from /api/tracks/:id/download.
 * The server verifies the buyer's Fapshi payment entitlement before serving the file.
 */
export function downloadTrackWav(track: Track) {
  const a = document.createElement('a');
  a.href = `/api/tracks/${encodeURIComponent(track.id)}/download`;
  a.download = `${track.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${track.artist
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')}.wav`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function downloadPurchaseReceipt(purchaseId: string) {
  const a = document.createElement('a');
  a.href = `/api/purchases/${encodeURIComponent(purchaseId)}/receipt`;
  a.download = `lungobay-receipt-${purchaseId}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
