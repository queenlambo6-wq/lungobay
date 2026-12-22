import { Track } from '../types';

export type RepeatMode = 'off' | 'all' | 'one';

export interface AudioPlaybackSnapshot {
  trackId: string | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  repeatMode: RepeatMode;
  error: string | null;
}

type PlaybackListener = (snap: AudioPlaybackSnapshot) => void;
type EndedListener = () => void;

interface MediaSessionHandlers {
  onPlay?: () => void;
  onPause?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onSeekTo?: (sec: number) => void;
}

/**
 * Lungobay HD Audio Engine (Spotify / Apple Music-grade Web Audio Player):
 * - Plays real same-origin HD audio directly from `/api/tracks/:id/stream-audio`
 *   with HTTP 206 Partial Content Range seeking.
 * - Starts playback SYNCHRONOUSLY inside the user's click gesture so browsers NEVER block audio.
 * - Supports Repeat modes (off / all / one), automatic track-ended advancement for queues & playlists,
 *   and Browser Media Session API lockscreen / headset / OS media controls.
 */
class LungobayHdAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private listeners = new Set<PlaybackListener>();
  private endedListeners = new Set<EndedListener>();
  private currentTrack: Track | null = null;
  private isPlaying = false;
  private isBuffering = false;
  private volume = 0.85;
  private muted = false;
  private repeatMode: RepeatMode = 'all';
  private error: string | null = null;
  private playToken = 0;

  private ensureAudioEl(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioEl) {
      const el = new Audio();
      el.preload = 'auto';
      el.loop = this.repeatMode === 'one';
      el.volume = this.muted ? 0 : this.volume;

      el.addEventListener('playing', () => {
        this.isPlaying = true;
        this.isBuffering = false;
        this.error = null;
        this.syncMediaSessionPlaybackState();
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
        this.syncMediaSessionPlaybackState();
        this.emit();
      });

      el.addEventListener('ended', () => {
        if (this.repeatMode === 'one') return;
        this.isPlaying = false;
        this.isBuffering = false;
        this.emit();
        for (const cb of this.endedListeners) {
          cb();
        }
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

  private syncMediaSessionMetadata(track: Track): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const rawCover = track.cover || '/icons/icon-512.png';
      const coverUrl = rawCover.startsWith('http')
        ? rawCover
        : `${window.location.origin}${rawCover.startsWith('/') ? '' : '/'}${rawCover}`;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: `Lungobay · ${track.city} (${track.genreLabel})`,
        artwork: [
          { src: coverUrl, sizes: '512x512', type: 'image/jpeg' },
          { src: coverUrl, sizes: '256x256', type: 'image/jpeg' },
        ],
      });
    } catch {
      // MediaMetadata unsupported in some embedded webviews
    }
  }

  private syncMediaSessionPlaybackState(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = this.isPlaying ? 'playing' : 'paused';
    } catch {
      // ignore
    }
  }

  public setMediaSessionHandlers(handlers: MediaSessionHandlers): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeSet = (action: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        // ignore unsupported action
      }
    };
    safeSet('play', handlers.onPlay ? () => handlers.onPlay?.() : null);
    safeSet('pause', handlers.onPause ? () => handlers.onPause?.() : null);
    safeSet('previoustrack', handlers.onPrev ? () => handlers.onPrev?.() : null);
    safeSet('nexttrack', handlers.onNext ? () => handlers.onNext?.() : null);
    safeSet(
      'seekto',
      handlers.onSeekTo
        ? (details) => {
            if (typeof details.seekTime === 'number') {
              handlers.onSeekTo?.(details.seekTime);
            }
          }
        : null
    );
  }

  public subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public onEnded(listener: EndedListener): () => void {
    this.endedListeners.add(listener);
    return () => {
      this.endedListeners.delete(listener);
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
      repeatMode: this.repeatMode,
      error: this.error,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      fn(snap);
    }
  }

  public setRepeatMode(mode: RepeatMode): void {
    this.repeatMode = mode;
    if (this.audioEl) {
      this.audioEl.loop = mode === 'one';
    }
    this.emit();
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
    el.loop = this.repeatMode === 'one';

    if (!isSameTrack) {
      el.pause();
      el.src = streamUrl;
      el.currentTime = 0;
      el.load();
    }

    this.syncMediaSessionMetadata(track);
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
    this.syncMediaSessionPlaybackState();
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
