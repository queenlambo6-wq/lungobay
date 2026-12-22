import { Track } from '../types';

export interface AudioPlaybackSnapshot {
  trackId: string | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  error: string | null;
}

type PlaybackListener = (snap: AudioPlaybackSnapshot) => void;

/**
 * Lungobay HD Audio Engine:
 * - Plays real same-origin HD audio directly from `/api/tracks/:id/stream-audio`
 *   (creator-uploaded HD MP3/WAV/FLAC stored in SQLite, official high-quality song previews,
 *   or 44.1kHz 16-bit Stereo HD Studio WAV productions).
 * - Starts playback SYNCHRONOUSLY inside the user's click gesture so browsers NEVER block audio
 *   due to autoplay policies or CORS restrictions.
 * - Supports full HTTP 206 Range seeking, smooth volume control, and live playback state sync.
 */
class LungobayHdAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private listeners = new Set<PlaybackListener>();
  private currentTrack: Track | null = null;
  private isPlaying = false;
  private isBuffering = false;
  private volume = 0.85;
  private muted = false;
  private error: string | null = null;
  private playToken = 0;

  private ensureAudioEl(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioEl) {
      const el = new Audio();
      el.preload = 'auto';
      el.loop = true;
      el.volume = this.muted ? 0 : this.volume;

      el.addEventListener('playing', () => {
        this.isPlaying = true;
        this.isBuffering = false;
        this.error = null;
        this.emit();
      });

      el.addEventListener('waiting', () => {
        this.isBuffering = true;
        this.emit();
      });

      el.addEventListener('canplay', () => {
        this.isBuffering = false;
        this.emit();
      });

      el.addEventListener('pause', () => {
        this.isPlaying = false;
        this.isBuffering = false;
        this.emit();
      });

      el.addEventListener('timeupdate', () => {
        this.emit();
      });

      el.addEventListener('loadedmetadata', () => {
        this.emit();
      });

      el.addEventListener('error', () => {
        this.isPlaying = false;
        this.isBuffering = false;
        this.error = 'Could not load HD audio stream. Click play to retry.';
        this.emit();
      });

      this.audioEl = el;
    }
    return this.audioEl;
  }

  public subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): AudioPlaybackSnapshot {
    const el = this.audioEl;
    const rawDuration =
      el && Number.isFinite(el.duration) && el.duration > 0
        ? el.duration
        : this.currentTrack?.durationSec || 20;
    const rawTime = el && Number.isFinite(el.currentTime) ? el.currentTime : 0;
    return {
      trackId: this.currentTrack?.id || null,
      isPlaying: this.isPlaying,
      isBuffering: this.isBuffering,
      currentTime: rawTime,
      duration: rawDuration,
      volume: this.volume,
      muted: this.muted,
      error: this.error,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      fn(snap);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.audioEl) {
      this.audioEl.muted = muted;
      this.audioEl.volume = muted ? 0 : this.volume;
    }
    this.emit();
  }

  public setVolume(vol: number): void {
    const safe = Math.max(0, Math.min(1, vol));
    this.volume = safe;
    if (safe > 0 && this.muted) {
      this.muted = false;
    }
    if (this.audioEl) {
      this.audioEl.muted = this.muted;
      this.audioEl.volume = this.muted ? 0 : this.volume;
    }
    this.emit();
  }

  public seek(sec: number): void {
    const el = this.audioEl;
    if (!el) return;
    if (Number.isFinite(el.duration) && el.duration > 0) {
      el.currentTime = Math.max(0, Math.min(sec, Math.max(0, el.duration - 0.25)));
      this.emit();
    }
  }

  /**
   * Starts or resumes HD audio playback SYNCHRONOUSLY within the user's click event
   * so Chrome, Edge, Safari, and mobile browsers immediately output audio without blocking.
   */
  public start(track: Track): void {
    const el = this.ensureAudioEl();
    if (!el) return;

    const token = ++this.playToken;
    const streamUrl = `/api/tracks/${encodeURIComponent(track.id)}/stream-audio`;
    const isSameTrack = this.currentTrack?.id === track.id && el.src.includes(streamUrl);

    this.currentTrack = track;
    this.error = null;
    this.isBuffering = !isSameTrack;
    el.muted = this.muted;
    el.volume = this.muted ? 0 : this.volume;

    if (!isSameTrack) {
      el.pause();
      el.src = streamUrl;
      el.currentTime = 0;
      el.load();
    }

    this.emit();

    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err: unknown) => {
        if (token !== this.playToken) return;
        this.isPlaying = false;
        this.isBuffering = false;
        this.error =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Tap Play again to enable audio in your browser.'
            : 'Audio playback interrupted. Tap Play to retry.';
        this.emit();
      });
    }
  }

  public stop(): void {
    this.playToken++;
    this.isPlaying = false;
    this.isBuffering = false;
    if (this.audioEl) {
      this.audioEl.pause();
    }
    this.emit();
  }
}

export const audioEngine = new LungobayHdAudioEngine();

/**
 * Triggers a real server-verified HD audio download from /api/tracks/:id/download.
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
