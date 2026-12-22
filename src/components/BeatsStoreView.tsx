import { useState } from 'react';
import {
  Play,
  Pause,
  Search,
  Menu,
  Check,
  Sliders,
  ArrowUpRight,
  Heart,
  ListPlus,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { Genre, Track } from '../types';
import { GENRE_FILTERS, formatXAF } from '../data/catalog';
import { CoverArt } from './CoverArt';
import { LanguageToggle, useI18n } from '../i18n';

interface BeatsStoreViewProps {
  beats: Track[];
  currentTrackId: string;
  isPlaying: boolean;
  purchasedTrackIds: Set<string>;
  likedTrackIds: Set<string>;
  onPlayTrack: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onLicenseBeat: (track: Track) => void;
  onOpenStudioUpload: () => void;
  onOpenMobileMenu: () => void;
}

export function BeatsStoreView({
  beats,
  currentTrackId,
  isPlaying,
  purchasedTrackIds,
  likedTrackIds,
  onPlayTrack,
  onToggleLike,
  onAddToQueue,
  onLicenseBeat,
  onOpenStudioUpload,
  onOpenMobileMenu,
}: BeatsStoreViewProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [genre, setGenre] = useState<'all' | Genre>('all');
  const [bpmFilter, setBpmFilter] = useState<'all' | 'slow' | 'mid' | 'fast'>('all');

  const q = search.trim().toLowerCase();

  const filtered = beats.filter((beat) => {
    const matchesSearch =
      !q ||
      beat.title.toLowerCase().includes(q) ||
      beat.artist.toLowerCase().includes(q) ||
      beat.city.toLowerCase().includes(q) ||
      (beat.musicalKey && beat.musicalKey.toLowerCase().includes(q));
    const matchesGenre = genre === 'all' || beat.genre === genre;
    const matchesBpm =
      bpmFilter === 'all' ||
      (bpmFilter === 'slow' && beat.bpm < 110) ||
      (bpmFilter === 'mid' && beat.bpm >= 110 && beat.bpm <= 122) ||
      (bpmFilter === 'fast' && beat.bpm > 122);
    return matchesSearch && matchesGenre && matchesBpm;
  });

  return (
    <main className="p-4 sm:p-6 lg:p-8 pb-28 flex flex-col gap-6 min-w-0">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden w-10 h-10 rounded-md bg-white border border-light-outline-variant flex items-center justify-center shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <p className="font-label text-label-sm text-studio-red">
              {t('beatsMarketplaceEyebrow')}
            </p>
            <h1 className="font-headline text-headline-lg text-light-on-surface mt-0.5">
              {t('beatsMarketplaceTitle')}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              {t('beatsMarketplaceSub')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <LanguageToggle variant="light" />
          <button
            type="button"
            onClick={onOpenStudioUpload}
            className="inline-flex items-center gap-1.5 rounded-md bg-studio-black text-white px-4 py-2.5 font-label text-label-sm hover:bg-studio-charcoal transition-colors whitespace-nowrap shrink-0"
          >
            <span>{t('sellYourBeats')}</span>
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Search & BPM Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchBeatsPlaceholder')}
            aria-label={t('searchBeatsPlaceholder')}
            className="w-full rounded-md bg-white border border-light-outline-variant pl-10 pr-4 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-studio-black"
          />
        </div>

        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-light-on-surface-variant hidden sm:block" />
          <div className="inline-flex items-center bg-light-surface-container-low border border-light-outline-variant rounded-md p-0.5">
            {[
              { id: 'all' as const, label: t('anyBpm') },
              { id: 'slow' as const, label: '< 110' },
              { id: 'mid' as const, label: '110–122' },
              { id: 'fast' as const, label: '123+' },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBpmFilter(b.id)}
                className={`px-3 py-1.5 rounded font-mono text-mono-sm transition-colors whitespace-nowrap ${
                  bpmFilter === b.id
                    ? 'bg-studio-black text-white'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Genre Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {GENRE_FILTERS.map((chip) => {
          const active = genre === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => setGenre(chip.id)}
              className={`inline-flex items-center justify-center rounded-md px-4 py-1.5 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-studio-red text-white'
                  : 'bg-white border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
              }`}
            >
              {chip.id === 'all' ? t('allBeats') : chip.label}
            </button>
          );
        })}
      </div>

      {/* Beat Catalog List */}
      {filtered.length === 0 ? (
        <div className="rounded-lg bg-white border border-light-outline-variant p-10 text-center flex flex-col items-center gap-3">
          <p className="font-title text-title-md text-light-on-surface">{t('noBeatsMatch')}</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setGenre('all');
              setBpmFilter('all');
            }}
            className="rounded-md bg-studio-black text-white px-4 py-2 font-label text-label-sm hover:bg-studio-charcoal"
          >
            {t('resetFilters')}
          </button>
        </div>
      ) : (
        <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
          {filtered.map((beat) => {
            const active = currentTrackId === beat.id && isPlaying;
            const owned = purchasedTrackIds.has(beat.id);
            const liked = likedTrackIds.has(beat.id);
            const isVerified = (beat.ownershipStatus || 'verified') === 'verified';
            const leasePrice = beat.beatPrices?.lease ?? beat.price;
            const stemsPrice = beat.beatPrices?.stems ?? Math.round(leasePrice * 2.2);

            return (
              <div
                key={beat.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-light-surface-container-low/50 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    aria-label={`${active ? 'Pause' : 'Play'} ${beat.title}`}
                    onClick={() => onPlayTrack(beat)}
                    className="relative w-14 h-14 rounded-md overflow-hidden shrink-0 group border border-light-outline-variant"
                  >
                    <CoverArt
                      src={beat.cover}
                      alt={beat.title}
                      fallbackLabel={beat.coverAccent?.label}
                      fallbackFrom={beat.coverAccent?.from}
                      fallbackTo={beat.coverAccent?.to}
                      className="w-14 h-14 object-cover"
                    />
                    <div
                      className={`absolute inset-0 bg-black/55 flex items-center justify-center transition-opacity ${
                        active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      {active ? (
                        <Pause className="w-5 h-5 text-white fill-current" />
                      ) : (
                        <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                      )}
                    </div>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(beat)}
                        className="font-title text-title-md text-light-on-surface hover:text-studio-red transition-colors text-left truncate"
                      >
                        {beat.title}
                      </button>
                      {isVerified ? (
                        <span
                          title={`Verified Authentic Beat · Rights: ${beat.rightsHolderName || beat.artist}`}
                          className="inline-flex items-center gap-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 px-1.5 py-0.5 font-label text-[10px] shrink-0"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>Verified</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700 px-1.5 py-0.5 font-label text-[10px] shrink-0">
                          <Clock className="w-3 h-3" />
                          <span>Pending</span>
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-body-md text-light-on-surface-variant mt-0.5">
                      <span>{beat.artist}</span>
                      <span aria-hidden="true">·</span>
                      <span>{beat.city}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {beat.bpm} BPM
                      </span>
                      {beat.musicalKey && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            {beat.musicalKey}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* License CTA */}
                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 border-t sm:border-t-0 border-light-outline-variant pt-3 sm:pt-0">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={liked ? `Unlike ${beat.title}` : `Like ${beat.title}`}
                      onClick={() => onToggleLike(beat)}
                      className={`w-8 h-8 rounded-md border flex items-center justify-center transition-colors ${
                        liked
                          ? 'bg-studio-red border-studio-red text-white'
                          : 'border-light-outline-variant text-light-on-surface-variant hover:text-studio-red hover:border-studio-red'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      title="Add to Up Next Queue"
                      aria-label={`Add ${beat.title} to queue`}
                      onClick={() => onAddToQueue(beat)}
                      className="w-8 h-8 rounded-md border border-light-outline-variant text-light-on-surface-variant hover:text-studio-black hover:border-studio-black flex items-center justify-center transition-colors"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="font-mono text-mono-md text-light-on-surface tabular-nums">
                      {t('fromPrice')} {formatXAF(leasePrice)}
                    </p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {t('stemsShort')} {formatXAF(stemsPrice)}
                    </p>
                  </div>

                  {owned ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface px-3.5 py-2 font-label text-label-sm whitespace-nowrap">
                      <Check className="w-4 h-4 text-studio-red" />
                      {t('licensed')}
                    </span>
                  ) : isVerified ? (
                    <button
                      type="button"
                      onClick={() => onLicenseBeat(beat)}
                      className="rounded-md bg-studio-red text-white px-4 py-2 font-label text-label-sm hover:bg-studio-red-hover transition-colors whitespace-nowrap shrink-0"
                    >
                      {t('licenseBeat')}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 font-label text-xs whitespace-nowrap">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Pending Rights</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Producer Payout Callout */}
      <div className="rounded-lg bg-studio-black text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <p className="font-label text-label-sm text-studio-red">{t('forBeatmakers')}</p>
          <h2 className="font-headline text-title-lg text-white mt-0.5">{t('keep90Title')}</h2>
          <p className="font-body text-body-md text-studio-muted mt-1">{t('keep90Desc')}</p>
        </div>
        <button
          type="button"
          onClick={onOpenStudioUpload}
          className="rounded-md bg-studio-red text-white px-5 py-2.5 font-label text-label-sm hover:bg-studio-red-hover transition-colors whitespace-nowrap shrink-0"
        >
          {t('uploadABeat')}
        </button>
      </div>
    </main>
  );
}
