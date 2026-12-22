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
} from 'lucide-react';
import { Track } from '../types';
import { formatTime, formatXAF } from '../data/catalog';
import { CoverArt } from './CoverArt';
import { useI18n } from '../i18n';

interface PlayerDockProps {
  track: Track;
  isPlaying: boolean;
  isBuffering?: boolean;
  audioError?: string | null;
  progressSec: number;
  durationSec: number;
  volume: number;
  isMuted: boolean;
  isOwned: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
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
  isOwned,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onBuy,
  onDownload,
}: PlayerDockProps) {
  const { t } = useI18n();
  const safeDuration = durationSec > 0 ? durationSec : track.durationSec || 20;
  const progressPercent = Math.min(100, (progressSec / safeDuration) * 100);
  const effectiveVolume = isMuted ? 0 : Math.round(volume * 100);

  return (
    <footer className="fixed bottom-0 inset-x-0 z-30 bg-studio-black text-white border-t border-studio-border px-4 sm:px-6 py-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.35)]">
      <div className="max-w-[1440px] mx-auto grid grid-cols-[minmax(0,1.2fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-6">
        {/* Now Playing */}
        <div className="flex items-center gap-3 min-w-0">
          <CoverArt
            src={track.cover}
            alt={`${track.title} cover art`}
            fallbackLabel={track.coverAccent?.label}
            fallbackFrom={track.coverAccent?.from}
            fallbackTo={track.coverAccent?.to}
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-md object-cover border border-studio-border shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <p className="font-title text-title-md text-white truncate">{track.title}</p>
              <span className="hidden sm:inline-flex items-center rounded bg-studio-elevated border border-studio-border px-1.5 py-0.5 font-mono text-[10px] text-studio-red shrink-0">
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
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-3 sm:gap-5">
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
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-studio-red text-white transition-transform duration-150 hover:scale-105 hover:bg-studio-red-hover"
            >
              {isBuffering ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin" />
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
          </div>

          <div className="hidden md:flex items-center gap-2.5 w-72">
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

        {/* Volume Slider & Quick Buy / Download */}
        <div className="flex items-center justify-end gap-2 sm:gap-3 shrink-0">
          <div className="hidden md:flex items-center gap-2">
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
              className="inline-flex items-center gap-1.5 rounded-md bg-white text-studio-black px-3.5 sm:px-4 py-2 font-label text-label-sm hover:bg-light-surface-container transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="w-3.5 h-3.5 text-studio-red" />
              <span className="hidden sm:inline">{t('ownedWav')}</span>
              <Download className="w-3.5 h-3.5 sm:hidden" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onBuy(track)}
              className="rounded-md bg-white text-studio-black px-3.5 sm:px-4 py-2 font-label text-label-sm hover:bg-studio-red hover:text-white transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              <span className="hidden sm:inline">
                {track.kind === 'beat' ? t('license') : t('buy')} · {formatXAF(track.price)}
              </span>
              <span className="sm:hidden">{formatXAF(track.price)}</span>
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
