import {
  BadgeCheck,
  Play,
  Pause,
  Search,
  Menu,
  Check,
  ArrowRight,
  Download,
  Heart,
  ListPlus,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { AuthUser, Genre, ReleaseEP, Track } from '../types';
import { ASSETS, GENRE_FILTERS, formatXAF } from '../data/catalog';
import { CoverArt } from './CoverArt';
import { LanguageToggle, useI18n } from '../i18n';

interface DiscoverViewProps {
  user: AuthUser | null;
  tracks: Track[];
  featuredEp: ReleaseEP;
  selectedGenre: 'all' | Genre;
  searchQuery: string;
  showAllReleases: boolean;
  currentTrackId: string;
  isPlaying: boolean;
  purchasedTrackIds: Set<string>;
  likedTrackIds: Set<string>;
  onSearchChange: (q: string) => void;
  onSelectGenre: (genre: 'all' | Genre) => void;
  onToggleShowAll: () => void;
  onPlayTrack: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onBuyTrack: (track: Track) => void;
  onOpenEpCheckout: (option: 'ep' | 'single') => void;
  onOpenBeatsStore: () => void;
  onOpenMobileMenu: () => void;
  onOpenStudio: () => void;
  onShowMoMoInfo: () => void;
  isAppInstalled: boolean;
  onInstallApp: () => void;
}

export function DiscoverView({
  user,
  tracks,
  featuredEp,
  selectedGenre,
  searchQuery,
  showAllReleases,
  currentTrackId,
  isPlaying,
  purchasedTrackIds,
  likedTrackIds,
  onSearchChange,
  onSelectGenre,
  onToggleShowAll,
  onPlayTrack,
  onToggleLike,
  onAddToQueue,
  onBuyTrack,
  onOpenEpCheckout,
  onOpenBeatsStore,
  onOpenMobileMenu,
  onOpenStudio,
  onShowMoMoInfo,
  isAppInstalled,
  onInstallApp,
}: DiscoverViewProps) {
  const { t, lang } = useI18n();
  const songs = tracks.filter((tItem) => tItem.kind === 'song');
  const beats = tracks.filter((tItem) => tItem.kind === 'beat');

  const featuredLeadTrack = songs.find((s) => s.id === featuredEp.trackIds[0]) || songs[0];
  const isFeaturedPlaying = currentTrackId === featuredLeadTrack?.id && isPlaying;
  const isEpFullyOwned = featuredEp.trackIds.every((id) => purchasedTrackIds.has(id));

  const q = searchQuery.trim().toLowerCase();

  const filteredSongs = songs.filter((track) => {
    const matchesSearch =
      !q ||
      track.title.toLowerCase().includes(q) ||
      track.artist.toLowerCase().includes(q) ||
      track.city.toLowerCase().includes(q) ||
      track.genreLabel.toLowerCase().includes(q);

    const matchesGenre = selectedGenre === 'all' || track.genre === selectedGenre;

    if (q || selectedGenre !== 'all' || showAllReleases) {
      return matchesSearch && matchesGenre;
    }
    return Boolean(track.featuredInFresh);
  });

  const featuredBeats = beats
    .filter((b) => {
      const matchesSearch =
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.artist.toLowerCase().includes(q) ||
        b.genreLabel.toLowerCase().includes(q);
      const matchesGenre = selectedGenre === 'all' || b.genre === selectedGenre;
      return matchesSearch && matchesGenre;
    })
    .slice(0, 3);

  return (
    <main className="p-4 sm:p-6 lg:p-8 pb-28 flex flex-col gap-7 sm:gap-8 min-w-0">
      {/* Top Search & Utility Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 flex-1 min-w-[200px] max-w-md">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden w-10 h-10 rounded-md bg-white border border-light-outline-variant flex items-center justify-center text-light-on-surface shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="relative flex-1 min-w-0">
            <Search className="w-[17px] h-[17px] text-light-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label={t('searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full rounded-md bg-white border border-light-outline-variant pl-10 pr-4 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-studio-black"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <LanguageToggle variant="light" />
          {!isAppInstalled && (
            <button
              type="button"
              onClick={onInstallApp}
              className="inline-flex items-center gap-1.5 rounded-md bg-studio-black text-white px-3 py-2 font-label text-label-sm hover:bg-studio-red transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'fr' ? 'Installer' : 'Install App'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onShowMoMoInfo}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-md bg-white border border-light-outline-variant text-light-on-surface px-3.5 py-2 font-label text-label-sm hover:border-studio-black transition-colors whitespace-nowrap shrink-0"
          >
            <BadgeCheck className="w-4 h-4 text-studio-red shrink-0" />
            <span>{t('momoDirectPay')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenStudio}
            aria-label={user ? `${user.name} Studio` : t('studioCardTitle')}
            title={user ? `${user.name} (${user.accountTier.toUpperCase()})` : t('studioCardTitle')}
            className="rounded-full focus-visible:ring-2 focus-visible:ring-studio-red shrink-0"
          >
            <CoverArt
              src={user?.avatar || ASSETS.artistAvatar}
              alt={user ? `${user.name} profile avatar` : 'Studio profile avatar'}
              fallbackLabel={user?.initials || 'LB'}
              className="w-10 h-10 rounded-full object-cover border border-light-outline-variant hover:border-studio-red transition-colors"
            />
          </button>
        </div>
      </header>

      {/* Featured Release Hero — High-Contrast Obsidian Black Editorial Banner */}
      <section
        aria-labelledby="featured-release-title"
        className="rounded-lg bg-studio-black text-white border border-studio-border p-5 sm:p-6 grid grid-cols-1 md:grid-cols-[216px_1fr] gap-5 sm:gap-6 items-center"
      >
        <CoverArt
          src={featuredEp.cover}
          alt={`${featuredEp.title} album cover`}
          className="w-full max-w-[240px] md:max-w-none mx-auto md:mx-0 aspect-square rounded-md object-cover border border-studio-border"
        />

        <div className="flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-label-sm font-label">
            <span className="text-studio-red font-semibold">{t('featuredRelease')}</span>
            <span aria-hidden="true" className="text-studio-muted">·</span>
            <span className="text-studio-muted">
              {featuredEp.city} · {featuredEp.genreLabel}
            </span>
          </div>

          <div>
            <h1
              id="featured-release-title"
              className="font-display text-display-lg text-white text-balance"
            >
              {featuredEp.title}
            </h1>
            <p className="font-body text-body-lg text-studio-muted mt-1">
              {featuredEp.artist} · {t('featuredSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => featuredLeadTrack && onPlayTrack(featuredLeadTrack)}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-studio-red text-white px-5 py-2.5 font-label text-label-lg transition-colors duration-150 hover:bg-studio-red-hover whitespace-nowrap shrink-0"
            >
              {isFeaturedPlaying ? (
                <Pause className="w-[18px] h-[18px] fill-current" />
              ) : (
                <Play className="w-[18px] h-[18px] fill-current" />
              )}
              <span>{isFeaturedPlaying ? t('pauseRelease') : t('playRelease')}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenEpCheckout('ep')}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-white text-studio-black px-5 py-2.5 font-label text-label-lg transition-colors duration-150 hover:bg-light-surface-container whitespace-nowrap shrink-0 tabular-nums"
            >
              {isEpFullyOwned ? (
                <>
                  <Check className="w-4 h-4 text-studio-red" />
                  <span>{t('epOwned')}</span>
                </>
              ) : (
                <span>
                  {t('buyEp')} · {formatXAF(featuredEp.epPrice)}
                </span>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Genre Interactive Filter Tabs */}
      <section aria-label="Genre filters" className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {GENRE_FILTERS.map((chip) => {
          const active = selectedGenre === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectGenre(chip.id)}
              className={`inline-flex items-center justify-center rounded-md px-4 py-1.5 font-label text-label-sm transition-colors duration-150 whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-studio-black text-white'
                  : 'bg-white border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
              }`}
            >
              {chip.id === 'all' ? t('allReleases') : chip.label}
            </button>
          );
        })}
      </section>

      {/* Fresh Cameroon Songs Grid */}
      <section aria-labelledby="fresh-releases-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="fresh-releases-heading" className="font-headline text-headline-md text-light-on-surface">
            {q
              ? `${t('matchingSongs')} (${filteredSongs.length})`
              : selectedGenre !== 'all'
                ? `${GENRE_FILTERS.find((g) => g.id === selectedGenre)?.label} ${t('songsLabel')}`
                : showAllReleases
                  ? t('allCameroonSongs')
                  : t('iconicFresh')}
          </h2>
          {!q && selectedGenre === 'all' && (
            <button
              type="button"
              onClick={onToggleShowAll}
              className="font-label text-label-lg text-studio-red hover:underline whitespace-nowrap shrink-0"
            >
              {showAllReleases ? t('showFeatured') : `${t('seeAll')} (${songs.length})`}
            </button>
          )}
        </div>

        {filteredSongs.length === 0 ? (
          <div className="rounded-lg bg-white border border-light-outline-variant p-10 text-center flex flex-col items-center gap-3">
            <p className="font-title text-title-md text-light-on-surface">{t('noSongsMatch')}</p>
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onSelectGenre('all');
              }}
              className="mt-1 rounded-md bg-studio-black text-white px-5 py-2 font-label text-label-sm hover:bg-studio-charcoal transition-colors"
            >
              {t('resetFilters')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
            {filteredSongs.map((track) => {
              const active = currentTrackId === track.id && isPlaying;
              const owned = purchasedTrackIds.has(track.id);
              const liked = likedTrackIds.has(track.id);
              const isVerified = (track.ownershipStatus || 'verified') === 'verified';
              return (
                <article
                  key={track.id}
                  className="group h-full rounded-lg bg-white border border-light-outline-variant p-4 flex flex-col justify-between gap-3 transition-transform duration-150 hover:-translate-y-0.5 hover:border-light-outline"
                >
                  <div className="flex flex-col gap-3">
                    <div className="relative overflow-hidden rounded-md">
                      <CoverArt
                        src={track.cover}
                        alt={`${track.title} cover art`}
                        fallbackLabel={track.coverAccent?.label}
                        fallbackFrom={track.coverAccent?.from}
                        fallbackTo={track.coverAccent?.to}
                        className="w-full aspect-square rounded-md object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                      <div className="absolute top-2.5 left-2.5 flex items-center gap-1">
                        {isVerified ? (
                          <span
                            title={`Verified Authentic · Rights Holder: ${track.rightsHolderName || track.artist}`}
                            className="inline-flex items-center gap-1 rounded-full bg-black/75 backdrop-blur-sm text-emerald-300 px-2 py-0.5 font-label text-[10px]"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>Verified</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/90 text-studio-black px-2 py-0.5 font-label text-[10px]">
                            <Clock className="w-3 h-3" />
                            <span>Pending Rights</span>
                          </span>
                        )}
                      </div>
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                        <button
                          type="button"
                          aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
                          onClick={() => onToggleLike(track)}
                          className={`w-8 h-8 rounded-full backdrop-blur-sm flex items-center justify-center transition-colors ${
                            liked
                              ? 'bg-studio-red text-white'
                              : 'bg-black/65 text-white/90 hover:bg-black/85'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          title="Add to Up Next Queue"
                          aria-label={`Add ${track.title} to queue`}
                          onClick={() => onAddToQueue(track)}
                          className="w-8 h-8 rounded-full bg-black/65 backdrop-blur-sm text-white/90 hover:bg-black/85 flex items-center justify-center transition-colors"
                        >
                          <ListPlus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        aria-label={`${active ? 'Pause' : 'Play'} ${track.title}`}
                        onClick={() => onPlayTrack(track)}
                        className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-studio-red text-white flex items-center justify-center shadow-lg hover:scale-105 hover:bg-studio-red-hover transition-all duration-150"
                      >
                        {active ? (
                          <Pause className="w-[18px] h-[18px] fill-current" />
                        ) : (
                          <Play className="w-[18px] h-[18px] fill-current ml-0.5" />
                        )}
                      </button>
                    </div>

                    <div className="flex flex-col gap-1 min-w-0">
                      <h3 className="font-title text-title-md text-light-on-surface truncate">
                        {track.title}
                      </h3>
                      <p className="font-body text-body-md text-light-on-surface-variant truncate">
                        {track.artist} · {track.city}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-light-outline-variant gap-2">
                    <span className="font-mono text-mono-sm text-light-on-surface tabular-nums whitespace-nowrap">
                      {formatXAF(track.price)}
                    </span>
                    {owned ? (
                      <span className="inline-flex items-center gap-1 font-label text-label-sm text-studio-red">
                        <Check className="w-3.5 h-3.5" />
                        {t('owned')}
                      </span>
                    ) : isVerified ? (
                      <button
                        type="button"
                        onClick={() => onBuyTrack(track)}
                        className="rounded-md bg-light-surface-container-low hover:bg-studio-black text-light-on-surface hover:text-white px-3 py-1 font-label text-label-sm transition-colors whitespace-nowrap shrink-0"
                      >
                        {t('buyTrack')}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-label text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5">
                        <Clock className="w-3 h-3" />
                        <span>Pending Check</span>
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Featured Producer Beats Strip */}
      {featuredBeats.length > 0 && (
        <section aria-labelledby="featured-beats-heading" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 id="featured-beats-heading" className="font-headline text-headline-md text-light-on-surface">
                {t('producerBeatsTitle')}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {t('producerBeatsSub')}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBeatsStore}
              className="inline-flex items-center gap-1 font-label text-label-lg text-studio-red hover:underline whitespace-nowrap shrink-0"
            >
              <span>{t('beatsStore')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
            {featuredBeats.map((beat) => {
              const active = currentTrackId === beat.id && isPlaying;
              const owned = purchasedTrackIds.has(beat.id);
              return (
                <div
                  key={beat.id}
                  className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-light-surface-container-low/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrack(beat)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left group"
                  >
                    <div className="relative w-12 h-12 rounded-md overflow-hidden shrink-0 border border-light-outline-variant">
                      <CoverArt
                        src={beat.cover}
                        alt={beat.title}
                        fallbackLabel={beat.coverAccent?.label}
                        fallbackFrom={beat.coverAccent?.from}
                        fallbackTo={beat.coverAccent?.to}
                        className="w-12 h-12 object-cover"
                      />
                      <div
                        className={`absolute inset-0 bg-black/55 flex items-center justify-center transition-opacity ${
                          active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {active ? (
                          <Pause className="w-4 h-4 text-white fill-current" />
                        ) : (
                          <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                        )}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="font-title text-title-md text-light-on-surface truncate">
                        {beat.title}
                      </p>
                      <p className="font-mono text-mono-sm text-light-on-surface-variant truncate tabular-nums">
                        {beat.artist} · {beat.bpm} BPM{beat.musicalKey ? ` · ${beat.musicalKey}` : ''}
                      </p>
                    </div>
                  </button>

                  {owned ? (
                    <span className="inline-flex items-center gap-1 font-label text-label-sm text-studio-red shrink-0">
                      <Check className="w-3.5 h-3.5" />
                      {t('licensed')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onBuyTrack(beat)}
                      className="rounded-md bg-studio-black text-white px-3.5 py-2 font-mono text-mono-sm hover:bg-studio-red transition-colors whitespace-nowrap shrink-0 tabular-nums"
                    >
                      {formatXAF(beat.price)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
