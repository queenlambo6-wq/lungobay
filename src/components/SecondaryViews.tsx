import { useState } from 'react';
import {
  Play,
  Pause,
  Download,
  Check,
  Menu,
  BadgeCheck,
  Library,
  ArrowRight,
  Mail,
  FileText,
  Heart,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { ArtistProfile, PurchaseRecord, Track } from '../types';
import { formatXAF } from '../data/catalog';
import { CoverArt } from './CoverArt';
import { LanguageToggle, useI18n } from '../i18n';
import { formatPaymentMethodLabel } from '../utils/payment';
import { downloadPurchaseReceipt } from '../utils/audioEngine';
import { api, ApiError } from '../api/client';
import { TierBadge } from './TierBadge';

interface ChartsViewProps {
  tracks: Track[];
  currentTrackId: string;
  isPlaying: boolean;
  purchasedTrackIds: Set<string>;
  onPlayTrack: (track: Track) => void;
  onBuyTrack: (track: Track) => void;
  onOpenMobileMenu: () => void;
}

export function ChartsView({
  tracks,
  currentTrackId,
  isPlaying,
  purchasedTrackIds,
  onPlayTrack,
  onBuyTrack,
  onOpenMobileMenu,
}: ChartsViewProps) {
  const { t } = useI18n();
  const [cityFilter, setCityFilter] = useState('All');
  const [kindFilter, setKindFilter] = useState<'all' | 'song' | 'beat'>('all');
  const cities = ['All', 'Douala', 'Yaoundé', 'Buea', 'Bamenda', 'Kribi'];

  const ranked = [...tracks]
    .filter(
      (tr) =>
        (cityFilter === 'All' || tr.city === cityFilter) &&
        (kindFilter === 'all' || tr.kind === kindFilter)
    )
    .sort((a, b) => b.streams - a.streams);

  return (
    <main className="p-4 sm:p-6 lg:p-8 pb-28 flex flex-col gap-6 min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden w-10 h-10 rounded-md bg-white border border-light-outline-variant flex items-center justify-center shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {t('chartsTitle')}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {t('chartsSub')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <LanguageToggle variant="light" />
          <div className="inline-flex items-center bg-white border border-light-outline-variant rounded-md p-0.5">
            {[
              { id: 'all' as const, label: t('all') },
              { id: 'song' as const, label: t('songsTab') },
              { id: 'beat' as const, label: t('beatsTab') },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setKindFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded font-label text-label-sm transition-colors ${
                  kindFilter === tab.id
                    ? 'bg-studio-black text-white'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {cities.map((city) => (
          <button
            key={city}
            type="button"
            onClick={() => setCityFilter(city)}
            className={`rounded-md px-4 py-1.5 font-label text-label-sm transition-colors whitespace-nowrap shrink-0 ${
              cityFilter === city
                ? 'bg-studio-red text-white'
                : 'bg-white border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
            }`}
          >
            {city === 'All' ? t('all') : city}
          </button>
        ))}
      </div>

      <div className="rounded-lg bg-white border border-light-outline-variant overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-light-outline-variant text-light-on-surface-variant font-label text-label-sm">
              <th className="py-3 px-4 w-12">#</th>
              <th className="py-3 px-4">{t('colRelease')}</th>
              <th className="py-3 px-4 hidden sm:table-cell">{t('colOriginFormat')}</th>
              <th className="py-3 px-4 text-right hidden md:table-cell">{t('colStreams')}</th>
              <th className="py-3 px-4 text-right">{t('colAction')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {ranked.map((track, idx) => {
              const active = currentTrackId === track.id && isPlaying;
              const owned = purchasedTrackIds.has(track.id);
              return (
                <tr key={track.id} className="hover:bg-light-surface-container-low/60 transition-colors">
                  <td className="py-3 px-4 font-mono text-mono-sm text-studio-red tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track)}
                      className="flex items-center gap-3 text-left min-w-0"
                    >
                      <div className="relative w-10 h-10 rounded overflow-hidden shrink-0">
                        <CoverArt
                          src={track.cover}
                          alt={track.title}
                          fallbackLabel={track.coverAccent?.label}
                          fallbackFrom={track.coverAccent?.from}
                          fallbackTo={track.coverAccent?.to}
                          className="w-10 h-10 object-cover"
                        />
                        <div
                          className={`absolute inset-0 bg-black/55 flex items-center justify-center ${
                            active ? 'opacity-100' : 'opacity-0 hover:opacity-100'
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
                          {track.title}
                        </p>
                        <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                          {track.artist}
                        </p>
                      </div>
                    </button>
                  </td>
                  <td className="py-3 px-4 font-body text-body-md text-light-on-surface-variant hidden sm:table-cell whitespace-nowrap">
                    {track.city} ·{' '}
                    {track.kind === 'beat'
                      ? `${t('beatWord')} (${track.bpm} BPM)`
                      : track.genreLabel}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-mono-sm text-light-on-surface tabular-nums hidden md:table-cell">
                    {track.streams.toLocaleString('en-US')}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {owned ? (
                      <span className="inline-flex items-center gap-1 font-label text-label-sm text-studio-red">
                        <Check className="w-3.5 h-3.5" />
                        {track.kind === 'beat' ? t('licensed') : t('owned')}
                      </span>
                    ) : (track.ownershipStatus || 'verified') === 'verified' ? (
                      <button
                        type="button"
                        onClick={() => onBuyTrack(track)}
                        className="rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface px-3 py-1 font-mono text-mono-sm tabular-nums hover:bg-studio-black hover:text-white hover:border-studio-black transition-colors whitespace-nowrap"
                      >
                        {formatXAF(track.price)}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-label text-xs text-amber-700">
                        <Clock className="w-3 h-3" />
                        Pending
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}

interface LibraryViewProps {
  tracks: Track[];
  purchasedTrackIds: Set<string>;
  likedTrackIds: Set<string>;
  purchases: PurchaseRecord[];
  currentTrackId: string;
  isPlaying: boolean;
  onPlayTrack: (track: Track) => void;
  onToggleLike: (track: Track) => void;
  onDownloadTrack: (track: Track) => void;
  onGoToDiscover: () => void;
  onGoToBeats: () => void;
  onOpenEpCheckout: () => void;
  onOpenMobileMenu: () => void;
}

export function LibraryView({
  tracks,
  purchasedTrackIds,
  likedTrackIds,
  purchases,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onToggleLike,
  onDownloadTrack,
  onGoToDiscover,
  onGoToBeats,
  onOpenEpCheckout,
  onOpenMobileMenu,
}: LibraryViewProps) {
  const { t, tierInfo, lang } = useI18n();
  const ownedTracks = tracks.filter((tr) => purchasedTrackIds.has(tr.id));
  const likedTracks = tracks.filter((tr) => likedTrackIds.has(tr.id));
  const [emailingPurchaseId, setEmailingPurchaseId] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [emailStatusMsg, setEmailStatusMsg] = useState<Record<string, string>>({});
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);

  const handleSendEmailCopy = async (purchase: PurchaseRecord) => {
    const target = emailInput.trim() || purchase.buyerEmail || '';
    if (!target || !target.includes('@')) {
      setEmailStatusMsg((prev) => ({
        ...prev,
        [purchase.id]: lang === 'fr' ? 'Entrez une adresse email valide.' : 'Enter a valid email address.',
      }));
      return;
    }
    setSendingEmailId(purchase.id);
    try {
      const res = await api.sendPurchaseEmail(purchase.id, target);
      setEmailStatusMsg((prev) => ({ ...prev, [purchase.id]: res.message }));
      setEmailingPurchaseId(null);
    } catch (err) {
      setEmailStatusMsg((prev) => ({
        ...prev,
        [purchase.id]: err instanceof ApiError ? err.message : 'Email delivery failed.',
      }));
    } finally {
      setSendingEmailId(null);
    }
  };

  return (
    <main className="p-4 sm:p-6 lg:p-8 pb-28 flex flex-col gap-6 min-w-0">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden w-10 h-10 rounded-md bg-white border border-light-outline-variant flex items-center justify-center shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {t('libraryTitle')}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {t('librarySub')}
            </p>
          </div>
        </div>
        <LanguageToggle variant="light" />
      </header>

      {/* Spotify-style Liked Songs Playlist Section */}
      {likedTracks.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="rounded-lg bg-studio-black text-white p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-md bg-studio-red text-white flex items-center justify-center shrink-0">
                <Heart className="w-6 h-6 fill-current" />
              </div>
              <div>
                <h2 className="font-headline text-title-lg text-white">
                  {lang === 'fr' ? 'Titres Likés' : 'Liked Songs'}
                </h2>
                <p className="font-label text-label-sm text-studio-muted">
                  {likedTracks.length} {lang === 'fr' ? 'titres sauvegardés' : 'saved tracks'} · HD Stream Ready
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onPlayTrack(likedTracks[0])}
              className="inline-flex items-center gap-2 rounded-full bg-studio-red text-white px-5 py-2.5 font-label text-label-sm hover:bg-studio-red-hover transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{lang === 'fr' ? 'Tout lire' : 'Play All'}</span>
            </button>
          </div>

          <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
            {likedTracks.map((track) => {
              const active = currentTrackId === track.id && isPlaying;
              return (
                <div key={track.id} className="p-3.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <CoverArt
                      src={track.cover}
                      alt={track.title}
                      fallbackLabel={track.coverAccent?.label}
                      fallbackFrom={track.coverAccent?.from}
                      fallbackTo={track.coverAccent?.to}
                      className="w-11 h-11 rounded-md object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-title text-title-md text-light-on-surface truncate flex items-center gap-1.5">
                        <span>{track.title}</span>
                        {track.ownershipStatus === 'verified' && (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                        {active && <Pause className="w-3.5 h-3.5 text-studio-red fill-current" />}
                      </p>
                      <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                        {track.artist} · {track.city} · {track.duration}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLike(track)}
                    aria-label={`Remove ${track.title} from Liked Songs`}
                    className="p-2 rounded-full text-studio-red hover:bg-light-surface-container-low"
                  >
                    <Heart className="w-4 h-4 fill-current" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {ownedTracks.length === 0 ? (
        <div className="rounded-lg bg-white border border-light-outline-variant p-8 sm:p-12 flex flex-col items-center text-center gap-4">
          <div className="w-12 h-12 rounded-md bg-studio-black text-white flex items-center justify-center">
            <Library className="w-6 h-6" />
          </div>
          <div className="max-w-md">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              {t('libraryEmptyTitle')}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              {t('libraryEmptyDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenEpCheckout}
              className="rounded-md bg-studio-red text-white px-5 py-2.5 font-label text-label-lg hover:bg-studio-red-hover transition-colors"
            >
              {t('buySawaEp')}
            </button>
            <button
              type="button"
              onClick={onGoToBeats}
              className="rounded-md bg-studio-black text-white px-5 py-2.5 font-label text-label-lg hover:bg-studio-charcoal transition-colors"
            >
              {t('browseBeatsStore')}
            </button>
            <button
              type="button"
              onClick={onGoToDiscover}
              className="rounded-md bg-white border border-light-outline-variant text-light-on-surface px-5 py-2.5 font-label text-label-lg hover:bg-light-surface-container-low transition-colors"
            >
              {t('discoverSongs')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
            {ownedTracks.map((track) => {
              const active = currentTrackId === track.id && isPlaying;
              return (
                <div
                  key={track.id}
                  className="p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                  >
                    <CoverArt
                      src={track.cover}
                      alt={track.title}
                      fallbackLabel={track.coverAccent?.label}
                      fallbackFrom={track.coverAccent?.from}
                      fallbackTo={track.coverAccent?.to}
                      className="w-12 h-12 rounded-md object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-title text-title-md text-light-on-surface truncate flex items-center gap-1.5">
                        <span>{track.title}</span>
                        {active && <Pause className="w-3.5 h-3.5 text-studio-red fill-current" />}
                      </p>
                      <p className="font-label text-label-sm text-light-on-surface-variant truncate">
                        {track.artist} · {track.kind === 'beat' ? 'Beat WAV' : 'Lossless WAV + MP3'} · {track.duration}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDownloadTrack(track)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-studio-black text-white px-4 py-2 font-label text-label-sm hover:bg-studio-red transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>{lang === 'fr' ? 'Re-télécharger WAV' : 'Re-download WAV'}</span>
                  </button>
                </div>
              );
            })}
          </div>

          {purchases.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                {t('momoReceipts')}
              </h2>
              <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
                {purchases.map((rec) => (
                  <div key={rec.id} className="p-4 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-label text-label-lg text-light-on-surface truncate">
                          {rec.title} ·{' '}
                          {rec.itemType === 'ep'
                            ? t('fullEpLabel')
                            : rec.itemType === 'beat' && rec.licenseTier
                              ? tierInfo(rec.licenseTier).name
                              : t('singleTrackLabel')}
                        </p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums truncate">
                          {formatPaymentMethodLabel(rec.network, rec.phone)} · {rec.purchasedAt}
                          {rec.fapshiTransId ? ` · ${rec.fapshiTransId}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (emailingPurchaseId === rec.id) {
                              setEmailingPurchaseId(null);
                            } else {
                              setEmailingPurchaseId(rec.id);
                              setEmailInput(rec.buyerEmail && !rec.buyerEmail.endsWith('@lungobay.cm') ? rec.buyerEmail : '');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1 font-label text-label-sm text-light-on-surface hover:bg-studio-black hover:text-white transition-colors"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>{lang === 'fr' ? 'Envoyer par email' : 'Email Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadPurchaseReceipt(rec.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-1 font-label text-label-sm text-light-on-surface hover:bg-studio-black hover:text-white transition-colors"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Receipt</span>
                        </button>
                        <span className="font-mono text-mono-md text-studio-red tabular-nums">
                          {formatXAF(rec.amount)}
                        </span>
                      </div>
                    </div>

                    {emailingPurchaseId === rec.id && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="email"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          placeholder="you@example.com"
                          className="flex-1 min-w-[200px] rounded-md border border-light-outline-variant bg-white px-3 py-1.5 font-body text-xs text-light-on-surface focus:border-studio-black outline-none"
                        />
                        <button
                          type="button"
                          disabled={sendingEmailId === rec.id}
                          onClick={() => void handleSendEmailCopy(rec)}
                          className="rounded-md bg-studio-red text-white px-3.5 py-1.5 font-label text-label-sm hover:bg-studio-red-hover disabled:opacity-60"
                        >
                          {sendingEmailId === rec.id
                            ? '...'
                            : lang === 'fr'
                              ? 'Envoyer les liens'
                              : 'Send Links'}
                        </button>
                      </div>
                    )}

                    {emailStatusMsg[rec.id] && (
                      <p className="font-body text-xs text-light-on-surface-variant">
                        {emailStatusMsg[rec.id]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}

interface ArtistsViewProps {
  artists: ArtistProfile[];
  tracks: Track[];
  onPlayTrack: (track: Track) => void;
  onOpenEpCheckout: () => void;
  onOpenBeatsStore: () => void;
  onOpenStudio: () => void;
  onOpenMobileMenu: () => void;
}

export function ArtistsView({
  artists,
  tracks,
  onPlayTrack,
  onOpenEpCheckout,
  onOpenBeatsStore,
  onOpenStudio,
  onOpenMobileMenu,
}: ArtistsViewProps) {
  const { t } = useI18n();
  const [roleFilter, setRoleFilter] = useState<'all' | 'artists' | 'producers'>('all');

  const visible = artists.filter((a) => {
    if (roleFilter === 'artists') return a.role === 'Artist' || a.role === 'Artist & Producer';
    if (roleFilter === 'producers') return a.role === 'Producer' || a.role === 'Artist & Producer';
    return true;
  });

  const translateRole = (role: ArtistProfile['role']) => {
    if (role === 'Artist') return t('roleArtist');
    if (role === 'Producer') return t('roleProducer');
    return t('roleBoth');
  };

  return (
    <main className="p-4 sm:p-6 lg:p-8 pb-28 flex flex-col gap-6 min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden w-10 h-10 rounded-md bg-white border border-light-outline-variant flex items-center justify-center shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              {t('artistsProducersTitle')}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {t('artistsProducersSub')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <LanguageToggle variant="light" />
          <div className="inline-flex items-center bg-white border border-light-outline-variant rounded-md p-0.5">
            {[
              { id: 'all' as const, label: t('all') },
              { id: 'artists' as const, label: t('artistsTab') },
              { id: 'producers' as const, label: t('producersTab') },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded font-label text-label-sm transition-colors ${
                  roleFilter === tab.id
                    ? 'bg-studio-black text-white'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        {visible.map((artist) => {
          const leadTrack = tracks.find((tr) => tr.artistId === artist.id);
          return (
            <article
              key={artist.id}
              className="rounded-lg bg-white border border-light-outline-variant p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <CoverArt
                  src={artist.avatar}
                  alt={artist.name}
                  fallbackLabel={artist.initials}
                  fallbackFrom="#0b0b0d"
                  fallbackTo={artist.role === 'Producer' ? '#c8102e' : '#27272a'}
                  className="w-16 h-16 rounded-full object-cover border border-light-outline-variant shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-headline text-title-lg text-light-on-surface truncate">
                      {artist.name}
                    </h2>
                    {artist.verifiedMoMo && (
                      <BadgeCheck className="w-4 h-4 text-studio-red shrink-0" />
                    )}
                    <TierBadge tier={artist.accountTier} />
                  </div>
                  <p className="font-label text-label-sm text-light-on-surface-variant">
                    <span className="text-studio-red">{translateRole(artist.role)}</span> · {artist.city} ·{' '}
                    <span className="tabular-nums">
                      {artist.monthlyStreams.toLocaleString('en-US')} {t('streamsPerMo')}
                    </span>
                  </p>
                  <p className="font-body text-body-md text-light-on-surface-variant mt-2">
                    {artist.bio}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-light-outline-variant">
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {artist.momoNetwork === 'mtn' ? 'MTN MoMo' : 'Orange Money'} · {t('verified')}
                </span>
                <div className="flex items-center gap-2">
                  {leadTrack && (
                    <button
                      type="button"
                      onClick={() => onPlayTrack(leadTrack)}
                      className="inline-flex items-center gap-1 rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-1.5 font-label text-label-sm text-light-on-surface hover:bg-studio-black hover:text-white transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{t('play')}</span>
                    </button>
                  )}
                  {artist.role === 'Producer' ? (
                    <button
                      type="button"
                      onClick={onOpenBeatsStore}
                      className="inline-flex items-center gap-1 rounded-md bg-studio-red text-white px-3 py-1.5 font-label text-label-sm hover:bg-studio-red-hover transition-colors"
                    >
                      <span>{t('viewBeats')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : artist.id === 'locko' ? (
                    <button
                      type="button"
                      onClick={onOpenEpCheckout}
                      className="inline-flex items-center gap-1 rounded-md bg-studio-red text-white px-3 py-1.5 font-label text-label-sm hover:bg-studio-red-hover transition-colors"
                    >
                      <span>{t('buyEp')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="rounded-lg bg-studio-black text-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-title text-title-md text-white">{t('creatorBannerTitle')}</p>
          <p className="font-body text-body-md text-studio-muted">{t('creatorBannerDesc')}</p>
        </div>
        <button
          type="button"
          onClick={onOpenStudio}
          className="rounded-md bg-studio-red text-white px-5 py-2.5 font-label text-label-sm hover:bg-studio-red-hover transition-colors whitespace-nowrap"
        >
          {t('openCreatorStudio')}
        </button>
      </div>
    </main>
  );
}
