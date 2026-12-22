import { useEffect } from 'react';
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  Volume2,
  VolumeX,
  ListMusic,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Download,
  Check,
  X,
  Loader2,
  Fingerprint,
  FileCheck2,
  Trash2,
} from 'lucide-react';
import { OwnershipProofType, Track } from '../types';
import { formatTime, formatXAF } from '../data/catalog';
import { CoverArt } from './CoverArt';
import { RepeatMode } from '../utils/audioEngine';
import { useI18n } from '../i18n';

interface NowPlayingOverlayProps {
  open: boolean;
  track: Track;
  isPlaying: boolean;
  isBuffering: boolean;
  audioError: string | null;
  progressSec: number;
  durationSec: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  isOwned: boolean;
  queuedTracks: Track[];
  upNextTracks: Track[];
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: (track: Track) => void;
  onPlayTrack: (track: Track) => void;
  onRemoveFromQueue: (index: number) => void;
  onClearQueue: () => void;
  onBuy: (track: Track) => void;
  onDownload: (track: Track) => void;
}

const PROOF_TYPE_LABELS: Record<OwnershipProofType, string> = {
  sonacam_cert: 'SONACAM / SOCILADRA Certificate',
  isrc_distributor: 'ISRC / Official Distributor Proof',
  daw_stems_proof: 'Original DAW Project & Stems',
  split_sheet: 'Signed Split Sheet / Master Agreement',
  id_declaration: 'Verified ID & Legal Ownership Sworn Declaration',
};

export function NowPlayingOverlay({
  open,
  track,
  isPlaying,
  isBuffering,
  audioError,
  progressSec,
  durationSec,
  volume,
  isMuted,
  shuffle,
  repeatMode,
  isLiked,
  isOwned,
  queuedTracks,
  upNextTracks,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onPlayTrack,
  onRemoveFromQueue,
  onClearQueue,
  onBuy,
  onDownload,
}: NowPlayingOverlayProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const safeDuration = durationSec > 0 ? durationSec : track.durationSec || 20;
  const progressPercent = Math.min(100, (progressSec / safeDuration) * 100);
  const effectiveVolume = isMuted ? 0 : Math.round(volume * 100);
  const ownershipStatus = track.ownershipStatus || 'verified';
  const isVerified = ownershipStatus === 'verified';

  return (
    <div
      className="fixed inset-0 z-50 bg-studio-black text-white flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Full-Screen Now Playing"
    >
      {/* Ambient blurred backdrop from album art (Apple Music / Spotify style) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-30">
        <img
          src={track.cover}
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover scale-125 blur-3xl saturate-150"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-studio-black/70 via-studio-black/85 to-studio-black" />
      </div>

      {/* Top Header */}
      <header className="relative z-10 flex items-center justify-between px-4 sm:px-8 py-4 border-b border-white/10">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/20 px-3.5 py-2 font-label text-label-sm text-white transition-colors"
        >
          <ChevronDown className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="text-center hidden sm:block">
          <p className="font-mono text-[10px] tracking-[0.2em] uppercase text-white/60">
            Playing From Lungobay HD Stream
          </p>
          <p className="font-label text-label-sm text-white">
            {track.city} · {track.genreLabel}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-studio-red/20 border border-studio-red/40 px-3 py-1 font-mono text-[11px] text-white">
            <span className={`w-1.5 h-1.5 rounded-full bg-studio-red ${isPlaying ? 'animate-pulse' : ''}`} />
            {track.audioUrl ? 'HD MASTER' : 'HD 44.1kHz'}
          </span>
          <button
            type="button"
            aria-label="Close full screen player"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content: Stage + Up Next Queue */}
      <div className="relative z-10 flex-1 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-8 items-start">
          {/* Left: Cover Art + Transport + Ownership Certificate */}
          <div className="flex flex-col items-center lg:items-stretch gap-6">
            <div className="w-full max-w-[340px] mx-auto relative">
              <div className="rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.65)] border border-white/15 aspect-square">
                <CoverArt
                  src={track.cover}
                  alt={track.title}
                  fallbackLabel={track.coverAccent?.label}
                  fallbackFrom={track.coverAccent?.from}
                  fallbackTo={track.coverAccent?.to}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Animated Equalizer indicator */}
              {isPlaying && (
                <div className="absolute bottom-3 left-3 inline-flex items-end gap-0.5 bg-black/75 backdrop-blur-sm rounded-full px-2.5 py-1.5 border border-white/15">
                  <span className="w-1 h-2.5 bg-studio-red rounded-full animate-bounce" style={{ animationDuration: '0.65s' }} />
                  <span className="w-1 h-4 bg-white rounded-full animate-bounce" style={{ animationDuration: '0.45s', animationDelay: '0.1s' }} />
                  <span className="w-1 h-3 bg-studio-red rounded-full animate-bounce" style={{ animationDuration: '0.55s', animationDelay: '0.2s' }} />
                  <span className="w-1 h-3.5 bg-white rounded-full animate-bounce" style={{ animationDuration: '0.5s', animationDelay: '0.15s' }} />
                </div>
              )}
            </div>

            {/* Track Title, Artist & Heart */}
            <div className="w-full max-w-xl mx-auto flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-headline text-2xl sm:text-3xl text-white truncate">
                    {track.title}
                  </h1>
                </div>
                <p className="font-body text-base text-white/75 mt-0.5 truncate">
                  {track.artist} · {track.city}
                  {track.kind === 'beat' ? ` · ${track.bpm} BPM${track.musicalKey ? ` (${track.musicalKey})` : ''}` : ''}
                </p>
                {audioError && <p className="font-body text-xs text-studio-red mt-1">{audioError}</p>}
              </div>

              <button
                type="button"
                onClick={() => onToggleLike(track)}
                aria-label={isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                className={`w-11 h-11 rounded-full border flex items-center justify-center shrink-0 transition-all ${
                  isLiked
                    ? 'bg-studio-red border-studio-red text-white scale-105'
                    : 'bg-white/10 border-white/15 text-white/80 hover:text-white hover:bg-white/20'
                }`}
              >
                <Heart className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
              </button>
            </div>

            {/* Scrubber */}
            <div className="w-full max-w-xl mx-auto flex flex-col gap-1.5">
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(safeDuration))}
                step={1}
                value={Math.min(Math.floor(progressSec), Math.floor(safeDuration))}
                aria-label="Seek track progress"
                onChange={(e) => onSeek(Number(e.target.value))}
                className="lungobay-range w-full h-1.5 rounded-full"
                style={{
                  background: `linear-gradient(to right, #c8102e 0%, #c8102e ${progressPercent}%, rgba(255,255,255,0.22) ${progressPercent}%, rgba(255,255,255,0.22) 100%)`,
                }}
              />
              <div className="flex items-center justify-between font-mono text-xs text-white/60 tabular-nums">
                <span>{formatTime(progressSec)}</span>
                <span>{formatTime(safeDuration)}</span>
              </div>
            </div>

            {/* Spotify / Apple Music Transport Controls */}
            <div className="w-full max-w-xl mx-auto flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label="Toggle shuffle"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  shuffle ? 'text-studio-red bg-studio-red/15' : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                <Shuffle className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-4 sm:gap-6">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous track"
                  className="w-11 h-11 rounded-full flex items-center justify-center text-white hover:bg-white/10 transition-colors"
                >
                  <SkipBack className="w-6 h-6 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-16 h-16 rounded-full bg-white text-studio-black flex items-center justify-center shadow-xl hover:scale-105 transition-transform"
                >
                  {isBuffering ? (
                    <Loader2 className="w-7 h-7 animate-spin text-studio-red" />
                  ) : isPlaying ? (
                    <Pause className="w-7 h-7 fill-current" />
                  ) : (
                    <Play className="w-7 h-7 fill-current ml-1" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next track"
                  className="w-11 h-11 rounded-full flex items-center justify-center text-white hover:bg-white/10 transition-colors"
                >
                  <SkipForward className="w-6 h-6 fill-current" />
                </button>
              </div>

              <button
                type="button"
                onClick={onCycleRepeat}
                aria-label={`Repeat mode: ${repeatMode}`}
                title={`Repeat: ${repeatMode}`}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  repeatMode !== 'off'
                    ? 'text-studio-red bg-studio-red/15'
                    : 'text-white/65 hover:text-white hover:bg-white/10'
                }`}
              >
                {repeatMode === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
              </button>
            </div>

            {/* Volume + Buy / Download Bar */}
            <div className="w-full max-w-xl mx-auto flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2.5 flex-1 min-w-[140px] max-w-[200px]">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="text-white/70 hover:text-white"
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={effectiveVolume}
                  onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                  aria-label="Volume"
                  className="lungobay-range flex-1 h-1 rounded-full"
                  style={{
                    background: `linear-gradient(to right, #ffffff 0%, #ffffff ${effectiveVolume}%, rgba(255,255,255,0.22) ${effectiveVolume}%, rgba(255,255,255,0.22) 100%)`,
                  }}
                />
              </div>

              {isOwned ? (
                <button
                  type="button"
                  onClick={() => onDownload(track)}
                  className="inline-flex items-center gap-2 rounded-full bg-white text-studio-black px-5 py-2.5 font-label text-label-sm hover:bg-light-surface-container transition-colors"
                >
                  <Check className="w-4 h-4 text-studio-red" />
                  <span>{t('ownedWav')}</span>
                  <Download className="w-4 h-4" />
                </button>
              ) : isVerified ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onBuy(track);
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-studio-red text-white px-5 py-2.5 font-label text-label-sm hover:bg-studio-red-hover transition-colors tabular-nums"
                >
                  <span>
                    {track.kind === 'beat' ? t('license') : t('buy')} · {formatXAF(track.price)}
                  </span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 px-4 py-2 font-label text-xs">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Sales Locked · Pending Ownership Review</span>
                </span>
              )}
            </div>

            {/* Ownership Authenticity Certificate Strip */}
            <div className="w-full max-w-xl mx-auto rounded-xl bg-white/5 border border-white/10 p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-label text-xs uppercase tracking-wider">
                  {isVerified ? (
                    <>
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-300">Verified Authentic Ownership</span>
                    </>
                  ) : ownershipStatus === 'rejected' ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-studio-red" />
                      <span className="text-studio-red">Ownership Proof Rejected</span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-4 h-4 text-amber-400" />
                      <span className="text-amber-300">Pending Ownership Verification</span>
                    </>
                  )}
                </span>
                {track.isrcCode && (
                  <span className="font-mono text-[11px] text-white/75 bg-white/10 px-2 py-0.5 rounded">
                    ISRC: {track.isrcCode}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-white/75 pt-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileCheck2 className="w-3.5 h-3.5 text-white/50 shrink-0" />
                  <span className="truncate">
                    Rights Holder: <strong className="text-white">{track.rightsHolderName || track.artist}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-white/50 shrink-0" />
                  <span className="truncate">
                    Proof: <strong className="text-white">{track.proofType ? PROOF_TYPE_LABELS[track.proofType] : 'Official Rights Registry'}</strong>
                  </span>
                </div>
                {track.audioSha256 && (
                  <div className="sm:col-span-2 flex items-center gap-1.5 font-mono text-[11px] text-white/55 truncate">
                    <Fingerprint className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Master Audio SHA-256: {track.audioSha256.slice(0, 28)}…</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Up Next Queue Panel (Apple Music / Spotify style) */}
          <aside className="rounded-2xl bg-white/5 border border-white/10 p-5 flex flex-col gap-4 max-h-[72vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <ListMusic className="w-5 h-5 text-studio-red" />
                <h2 className="font-headline text-title-lg text-white">Up Next</h2>
              </div>
              {queuedTracks.length > 0 && (
                <button
                  type="button"
                  onClick={onClearQueue}
                  className="inline-flex items-center gap-1 font-label text-xs text-white/65 hover:text-studio-red transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Queue</span>
                </button>
              )}
            </div>

            {queuedTracks.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <p className="font-label text-[11px] uppercase tracking-wider text-studio-red">
                  Queued by You ({queuedTracks.length})
                </p>
                {queuedTracks.map((qt, idx) => (
                  <div
                    key={`${qt.id}-${idx}`}
                    className="flex items-center justify-between gap-2.5 p-2 rounded-lg hover:bg-white/10 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveFromQueue(idx);
                        onPlayTrack(qt);
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <CoverArt
                        src={qt.cover}
                        alt={qt.title}
                        fallbackLabel={qt.coverAccent?.label}
                        fallbackFrom={qt.coverAccent?.from}
                        fallbackTo={qt.coverAccent?.to}
                        className="w-10 h-10 rounded object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-title text-sm text-white truncate">{qt.title}</p>
                        <p className="font-label text-xs text-white/60 truncate">
                          {qt.artist} · {qt.duration}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFromQueue(idx)}
                      aria-label={`Remove ${qt.title} from queue`}
                      className="p-1.5 rounded hover:bg-white/10 text-white/50 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <p className="font-label text-[11px] uppercase tracking-wider text-white/50">
                {shuffle ? 'Shuffled Cameroon Radio' : 'Playing Next in Catalog'}
              </p>
              {upNextTracks.map((ut) => (
                <button
                  key={ut.id}
                  type="button"
                  onClick={() => onPlayTrack(ut)}
                  className="flex items-center justify-between gap-3 p-2 rounded-lg hover:bg-white/10 transition-colors text-left group"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="relative w-10 h-10 rounded overflow-hidden shrink-0">
                      <CoverArt
                        src={ut.cover}
                        alt={ut.title}
                        fallbackLabel={ut.coverAccent?.label}
                        fallbackFrom={ut.coverAccent?.from}
                        fallbackTo={ut.coverAccent?.to}
                        className="w-10 h-10 object-cover"
                      />
                      <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                        <Play className="w-3.5 h-3.5 text-white fill-current ml-0.5" />
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="font-title text-sm text-white truncate flex items-center gap-1">
                        <span className="truncate">{ut.title}</span>
                        {ut.ownershipStatus === 'verified' && (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                      </p>
                      <p className="font-label text-xs text-white/60 truncate">
                        {ut.artist} · {ut.city}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-white/50 tabular-nums shrink-0">
                    {ut.duration}
                  </span>
                </button>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
