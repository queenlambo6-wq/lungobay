import { Zap, Play, Pause, Check, Clock } from 'lucide-react';
import { Track } from '../types';
import { formatXAF } from '../data/catalog';
import { CoverArt } from './CoverArt';
import { useI18n } from '../i18n';

interface TopChartSidebarProps {
  chartTracks: Track[];
  currentTrackId: string;
  isPlaying: boolean;
  purchasedTrackIds: Set<string>;
  onPlayTrack: (track: Track) => void;
  onBuyTrack: (track: Track) => void;
}

export function TopChartSidebar({
  chartTracks,
  currentTrackId,
  isPlaying,
  purchasedTrackIds,
  onPlayTrack,
  onBuyTrack,
}: TopChartSidebarProps) {
  const { t } = useI18n();

  return (
    <aside className="bg-white border-t lg:border-t-0 lg:border-l border-light-outline-variant p-5 sm:p-6 pb-28 flex flex-col gap-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-headline text-title-lg text-light-on-surface">{t('cameroonTop5')}</h2>
        <span className="font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">
          {t('updatedHourly')}
        </span>
      </div>

      <ol className="flex flex-col gap-2">
        {chartTracks.slice(0, 5).map((track, idx) => {
          const active = currentTrackId === track.id;
          const owned = purchasedTrackIds.has(track.id);
          return (
            <li
              key={track.id}
              className={`rounded-md bg-light-surface-container-low border p-2.5 flex items-center justify-between gap-2.5 transition-colors ${
                active ? 'border-studio-red bg-white' : 'border-light-outline-variant'
              }`}
            >
              <button
                type="button"
                onClick={() => onPlayTrack(track)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left group"
              >
                <span
                  className={`font-mono text-mono-sm tabular-nums w-5 text-center shrink-0 ${
                    idx === 0 || active
                      ? 'text-studio-red font-semibold'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="relative w-10 h-10 rounded overflow-hidden shrink-0">
                  <CoverArt
                    src={track.cover}
                    alt={`${track.title} cover`}
                    fallbackLabel={track.coverAccent?.label}
                    fallbackFrom={track.coverAccent?.from}
                    fallbackTo={track.coverAccent?.to}
                    className="w-10 h-10 object-cover"
                  />
                  <div
                    className={`absolute inset-0 bg-black/55 flex items-center justify-center transition-opacity ${
                      active && isPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {active && isPlaying ? (
                      <Pause className="w-4 h-4 text-white fill-current" />
                    ) : (
                      <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                    )}
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="font-label text-label-lg text-light-on-surface truncate">
                    {track.title}
                  </p>
                  <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                    {track.artist}
                  </p>
                </div>
              </button>

              {owned ? (
                <span className="shrink-0 inline-flex items-center gap-1 font-label text-label-sm text-studio-red">
                  <Check className="w-3.5 h-3.5" />
                  {t('owned')}
                </span>
              ) : (track.ownershipStatus || 'verified') === 'verified' ? (
                <button
                  type="button"
                  onClick={() => onBuyTrack(track)}
                  className="shrink-0 rounded-md bg-white border border-light-outline-variant text-light-on-surface px-2.5 py-1 font-mono text-mono-sm tabular-nums hover:bg-studio-black hover:text-white hover:border-studio-black transition-colors whitespace-nowrap"
                >
                  {formatXAF(track.price)}
                </button>
              ) : (
                <span className="shrink-0 inline-flex items-center gap-1 font-label text-xs text-amber-700">
                  <Clock className="w-3 h-3" />
                  Pending
                </span>
              )}
            </li>
          );
        })}
      </ol>

      {/* Direct-to-Creator Promise Note */}
      <div className="rounded-lg bg-studio-black text-white p-4 flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5 text-studio-red">
          <Zap className="w-4 h-4 fill-current shrink-0" />
          <span className="font-label text-label-sm">{t('instantPayoutsTitle')}</span>
        </div>
        <p className="font-body text-body-md text-studio-muted text-pretty">
          {t('instantPayoutsDesc')}
        </p>
      </div>
    </aside>
  );
}
