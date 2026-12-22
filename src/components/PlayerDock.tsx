import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Download,
  Check,
  Loader2,
  Heart,
  Shuffle,
  Repeat,
  Repeat1,
  ListMusic,
  Maximize2,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { Track } from '../types';
import { formatTime, formatXAF } from '../data/catalog';
import { CoverArt } from './CoverArt';
import { useI18n } from '../i18n';
import { RepeatMode } from '../utils/audioEngine';

interface PlayerDockProps {
  track: Track;
  isPlaying: boolean;
  isBuffering?: boolean;
  audioError?: string | null;
  progressSec: number;
  durationSec: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  queueCount: number;
  isOwned: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (track: Track) => void;
  onOpenNowPlaying: () => void;
  onBuy: (track: Track) => void;
  onDownload: (track: Track) => void;
}

export function PlayerDock({
  track,
  isPlaying,
  isBuffering = false,
  audioError = null,
  progressSec,
  durationSec,
  volume,
  isMuted,
  shuffle,
  repeatMode,
  isLiked,
  queueCount,
  isOwned,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onOpenNowPlaying,
  onBuy,
  onDownload,
}: PlayerDockProps) {
  const { t } = useI18n();
  const safeDuration = durationSec > 0 ? durationSec : track.durationSec || 20;
  const progressPercent = Math.min(100, (progressSec / safeDuration) * 100);
  const effectiveVolume = isMuted ? 0 : Math.round(volume * 100);
  const isVerified = (track.ownershipStatus || 'verified') === 'verified';

  return (
    <footer className="fixed bottom-0 inset-x-0 z-30 bg-studio-black/95 backdrop-blur-md text-white border-t border-studio-border px-3 sm:px-6 py-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.4)]">
      {/* Slim mobile progress bar along top edge (Spotify / Apple Music mobile feel) */}
      <div className="md:hidden absolute top-0 inset-x-0 h-[2px] bg-studio-border">
        <div
          className="h-full bg-studio-red transition-all duration-150"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="max-w-[1440px] mx-auto grid grid-cols-[minmax(0,1.25fr)_auto_minmax(0,1.1fr)] items-center gap-2 sm:gap-5">
        {/* Left: Now Playing Track + Like */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenNowPlaying}
            className="relative group shrink-0 rounded-md overflow-hidden"
            aria-label="Open full-screen Now Playing"
          >
            <CoverArt
              src={track.cover}
              alt={`${track.title} cover art`}
              fallbackLabel={track.coverAccent?.label}
              fallbackFrom={track.coverAccent?.from}
              fallbackTo={track.coverAccent?.to}
              className="w-11 h-11 sm:w-12 sm:h-12 object-cover border border-studio-border"
            />
            <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <Maximize2 className="w-4 h-4 text-white" />
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenNowPlaying}
            className="min-w-0 text-left flex-1"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="font-title text-title-md text-white truncate hover:underline">
                {track.title}
              </p>
              {isVerified && (
                <span title={`Verified Authentic · Rights: ${track.rightsHolderName || track.artist}`}>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                </span>
              )}
              <span className="hidden lg:inline-flex items-center rounded bg-studio-elevated border border-studio-border px-1.5 py-0.5 font-mono text-[10px] text-studio-red shrink-0">
                {track.audioUrl ? 'HD MASTER' : 'HD 44.1kHz'}
              </span>
            </div>
            <p className="font-label text-label-sm text-studio-muted truncate">
              {audioError ? (
                <span className="text-studio-red">{audioError}</span>
              ) : (
                <>
                  {track.artist} ·{' '}
                  {track.kind === 'beat' ? `${track.bpm} BPM ${t('beatWord')}` : track.city}
                </>
              )}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onToggleLike(track)}
            aria-label={isLiked ? 'Unlike track' : 'Like track'}
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
              isLiked
                ? 'text-studio-red'
                : 'text-studio-muted hover:text-white hover:bg-studio-elevated'
            }`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
          </button>
        </div>

        {/* Center: Spotify / Apple Music Transport Controls + Scrubber */}
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-1.5 sm:gap-4">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              title={shuffle ? 'Shuffle On' : 'Shuffle Off'}
              className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition-colors ${
                shuffle
                  ? 'text-studio-red bg-studio-red/15'
                  : 'text-studio-muted hover:text-white hover:bg-studio-elevated'
              }`}
            >
              <Shuffle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="w-8 h-8 rounded-full flex items-center justify-center text-studio-muted hover:text-white hover:bg-studio-elevated transition-colors"
            >
              <SkipBack className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause track' : 'Play track'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-white text-studio-black transition-transform duration-150 hover:scale-105"
            >
              {isBuffering ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin text-studio-red" />
              ) : isPlaying ? (
                <Pause className="w-[18px] h-[18px] fill-current" />
              ) : (
                <Play className="w-[18px] h-[18px] fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="w-8 h-8 rounded-full flex items-center justify-center text-studio-muted hover:text-white hover:bg-studio-elevated transition-colors"
            >
              <SkipForward className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            </button>
            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeatMode}`}
              title={`Repeat: ${repeatMode}`}
              className={`hidden sm:flex w-8 h-8 rounded-full items-center justify-center transition-colors ${
                repeatMode !== 'off'
                  ? 'text-studio-red bg-studio-red/15'
                  : 'text-studio-muted hover:text-white hover:bg-studio-elevated'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-4 h-4" />
              ) : (
                <Repeat className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="hidden md:flex items-center gap-2.5 w-72 lg:w-96">
            <span className="font-mono text-mono-sm text-studio-muted tabular-nums w-10 text-right">
              {formatTime(progressSec)}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.floor(safeDuration))}
              step={1}
              value={Math.min(Math.floor(progressSec), Math.floor(safeDuration))}
              aria-label="Seek track progress"
              onChange={(e) => onSeek(Number(e.target.value))}
              className="lungobay-range flex-1 h-1 rounded-full"
              style={{
                background: `linear-gradient(to right, #c8102e 0%, #c8102e ${progressPercent}%, #27272e ${progressPercent}%, #27272e 100%)`,
              }}
            />
            <span className="font-mono text-mono-sm text-studio-muted tabular-nums w-10">
              {formatTime(safeDuration)}
            </span>
          </div>
        </div>

        {/* Right: Queue, Full-Screen, Volume & Quick Buy / Download */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenNowPlaying}
            aria-label="Up Next Queue & Now Playing"
            title="Up Next Queue & Now Playing"
            className="relative w-8 h-8 rounded-md flex items-center justify-center text-studio-muted hover:text-white hover:bg-studio-elevated transition-colors"
          >
            <ListMusic className="w-[18px] h-[18px]" />
            {queueCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-studio-red text-white font-mono text-[10px] flex items-center justify-center">
                {queueCount}
              </span>
            )}
          </button>

          <div className="hidden lg:flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="w-8 h-8 rounded-md flex items-center justify-center text-studio-muted hover:text-white hover:bg-studio-elevated transition-colors"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-[18px] h-[18px]" />
              ) : (
                <Volume2 className="w-[18px] h-[18px]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={effectiveVolume}
              aria-label="Audio volume"
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className="lungobay-range w-20 h-1 rounded-full"
              style={{
                background: `linear-gradient(to right, #ffffff 0%, #ffffff ${effectiveVolume}%, #27272e ${effectiveVolume}%, #27272e 100%)`,
              }}
            />
          </div>

          {isOwned ? (
            <button
              type="button"
              onClick={() => onDownload(track)}
              className="inline-flex items-center gap-1.5 rounded-md bg-white text-studio-black px-3 sm:px-3.5 py-2 font-label text-label-sm hover:bg-light-surface-container transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="w-3.5 h-3.5 text-studio-red" />
              <span className="hidden sm:inline">{t('ownedWav')}</span>
              <Download className="w-3.5 h-3.5 sm:hidden" />
            </button>
          ) : isVerified ? (
            <button
              type="button"
              onClick={() => onBuy(track)}
              className="rounded-md bg-studio-red text-white px-3 sm:px-3.5 py-2 font-label text-label-sm hover:bg-studio-red-hover transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              <span className="hidden sm:inline">
                {track.kind === 'beat' ? t('license') : t('buy')} · {formatXAF(track.price)}
              </span>
              <span className="sm:hidden">{formatXAF(track.price)}</span>
            </button>
          ) : (
            <span
              title="Sales unlock after Admin verifies ownership authenticity"
              className="inline-flex items-center gap-1 rounded-md bg-studio-elevated border border-amber-400/40 text-amber-300 px-2.5 py-2 font-label text-xs whitespace-nowrap shrink-0"
            >
              <Clock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Pending Review</span>
            </span>
          )}
        </div>
      </div>
    </footer>
  );
}
