import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  AudioWaveform,
  Compass,
  Sliders,
  TrendingUp,
  Library,
  Mic,
  ArrowRight,
  X,
  BadgeCheck,
  User as UserIcon,
  CheckCircle2,
  Loader2,
  Radio,
  Download,
  Smartphone,
  Shield,
  Crown,
  Ticket,
  FileText,
  Map as MapIcon,
  Sparkles,
} from 'lucide-react';
import {
  AccountPlanDefinition,
  AppView,
  ArtistProfile,
  AuthUser,
  CatalogItemKind,
  EventTicketPass,
  FapshiGatewayStatus,
  Genre,
  PayoutRecord,
  PlatformFeeConfig,
  PurchaseRecord,
  ReleaseEP,
  ShowEvent,
  StudioTab,
  Track,
} from './types';
import {
  FEATURED_EP,
  INITIAL_ARTISTS,
  INITIAL_CHART_TRACK_IDS,
  INITIAL_TRACKS,
  formatXAF,
} from './data/catalog';
import { audioEngine, downloadTrackWav, RepeatMode } from './utils/audioEngine';
import { DiscoverView } from './components/DiscoverView';
import { BeatsStoreView } from './components/BeatsStoreView';
import { EventsView } from './components/EventsView';
import { MixMasteringView } from './components/MixMasteringView';
import { BuyTicketModal } from './components/BuyTicketModal';
import { SiteMapView, TermsAndPolicyView } from './components/LegalViews';
import { TopChartSidebar } from './components/TopChartSidebar';
import { PlayerDock } from './components/PlayerDock';
import { NowPlayingOverlay } from './components/NowPlayingOverlay';
import { BuyModal } from './components/BuyModal';
import { CheckoutView } from './components/CheckoutView';
import { ArtistStudioView } from './components/ArtistStudioView';
import { ArtistsView, ChartsView, LibraryView } from './components/SecondaryViews';
import { AuthModal } from './components/AuthModal';
import { InstallAppModal } from './components/InstallAppModal';
import { AdminPanelView } from './components/AdminPanelView';
import { PlansModal } from './components/PlansModal';
import { TierBadge } from './components/TierBadge';
import { usePwaInstall } from './hooks/usePwaInstall';
import { LanguageToggle, useI18n } from './i18n';
import { api } from './api/client';

export default function App() {
  const { t, lang } = useI18n();

  const [view, setView] = useState<AppView>(() => {
    if (typeof window === 'undefined') return 'discover';
    const v = new URLSearchParams(window.location.search).get('view');
    if (
      v === 'beats' ||
      v === 'events' ||
      v === 'mastering' ||
      v === 'charts' ||
      v === 'library' ||
      v === 'artists' ||
      v === 'studio' ||
      v === 'admin' ||
      v === 'legal' ||
      v === 'sitemap'
    ) {
      return v;
    }
    return 'discover';
  });
  const [studioInitialTab, setStudioInitialTab] = useState<StudioTab>('overview');
  const [studioUploadKind, setStudioUploadKind] = useState<CatalogItemKind>('song');

  // Server-backed state
  const [bootstrapped, setBootstrapped] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tracks, setTracks] = useState<Track[]>(INITIAL_TRACKS);
  const [featuredEp, setFeaturedEp] = useState<ReleaseEP>(FEATURED_EP);
  const [artists, setArtists] = useState<ArtistProfile[]>(INITIAL_ARTISTS);
  const [events, setEvents] = useState<ShowEvent[]>([]);
  const [myTickets, setMyTickets] = useState<EventTicketPass[]>([]);
  const [buyTicketEvent, setBuyTicketEvent] = useState<ShowEvent | null>(null);
  const [purchasedList, setPurchasedList] = useState<string[]>([]);
  const [likedList, setLikedList] = useState<string[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRecord[]>([]);
  const [feeConfig, setFeeConfig] = useState<PlatformFeeConfig | null>(null);
  const [accountPlans, setAccountPlans] = useState<AccountPlanDefinition[]>([]);
  const [fapshiStatus, setFapshiStatus] = useState<FapshiGatewayStatus | null>(null);

  // Discovery controls
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<'all' | Genre>('all');
  const [showAllReleases, setShowAllReleases] = useState(false);

  // Player controls (synced live with real HTML5 HD audio element)
  const [currentTrackId, setCurrentTrackId] = useState<string>(INITIAL_TRACKS[0].id);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [progressSec, setProgressSec] = useState<number>(0);
  const [audioDurationSec, setAudioDurationSec] = useState<number>(INITIAL_TRACKS[0].durationSec);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');
  const [queueTrackIds, setQueueTrackIds] = useState<string[]>([]);
  const [nowPlayingOpen, setNowPlayingOpen] = useState<boolean>(false);
  const recordedStreamIds = useRef<Set<string>>(new Set());

  // Modals & Drawers
  const [buyModalTrack, setBuyModalTrack] = useState<Track | null>(null);
  const [checkoutOption, setCheckoutOption] = useState<'ep' | 'single'>('ep');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [momoInfoOpen, setMomoInfoOpen] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [installModalOpen, setInstallModalOpen] = useState<boolean>(false);
  const [plansModalOpen, setPlansModalOpen] = useState<boolean>(false);
  const [globalNotice, setGlobalNotice] = useState<string>('');

  const pwa = usePwaInstall();

  const showGlobalNotice = useCallback((msg: string) => {
    setGlobalNotice(msg);
    window.setTimeout(() => setGlobalNotice(''), 6000);
  }, []);

  const handleInstallAppClick = useCallback(async () => {
    setMobileMenuOpen(false);
    if (pwa.canPromptNatively) {
      const outcome = await pwa.triggerInstall();
      if (outcome === 'accepted') {
        showGlobalNotice(
          lang === 'fr'
            ? 'Lungobay installé sur votre appareil !'
            : 'Lungobay installed on your device!'
        );
        return;
      }
      if (outcome === 'dismissed') return;
    }
    setInstallModalOpen(true);
  }, [pwa, lang, showGlobalNotice]);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await api.bootstrap();
      setUser(data.user);
      if (data.tracks.length > 0) setTracks(data.tracks);
      if (data.featuredEp) setFeaturedEp(data.featuredEp);
      if (data.artists.length > 0) setArtists(data.artists);
      if (Array.isArray(data.events)) setEvents(data.events);
      if (Array.isArray(data.myTickets)) setMyTickets(data.myTickets);
      setPurchasedList(data.purchasedTrackIds);
      if (Array.isArray(data.likedTrackIds)) setLikedList(data.likedTrackIds);
      setPurchases(data.purchases);
      setPayouts(data.payouts);
      setFeeConfig(data.feeConfig);
      if (data.voiceTagConfig) audioEngine.setVoiceTagConfig(data.voiceTagConfig);
      if (Array.isArray(data.accountPlans)) setAccountPlans(data.accountPlans);
      setFapshiStatus(data.fapshi);
    } catch {
      // Keep fallback UI visible if backend temporarily restarts
    } finally {
      setBootstrapped(true);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  // Automatically verify return from Fapshi Hosted Checkout (?fapshi_tx=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const returningTx = params.get('fapshi_tx');
    if (!returningTx) return;

    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, '', cleanUrl);

    api
      .getPaymentStatus(returningTx)
      .then((res) => {
        if (res.status === 'SUCCESSFUL') {
          showGlobalNotice(
            lang === 'fr'
              ? `Paiement Fapshi confirmé pour "${res.title}" (${res.fapshiTransId}). Téléchargement débloqué !`
              : `Fapshi payment confirmed for "${res.title}" (${res.fapshiTransId}). Download unlocked!`
          );
          setView('library');
          void refreshBootstrap();
        } else {
          showGlobalNotice(
            lang === 'fr'
              ? `Statut Fapshi (${res.fapshiTransId || returningTx}) : ${res.status}`
              : `Fapshi payment status (${res.fapshiTransId || returningTx}): ${res.status}`
          );
        }
      })
      .catch(() => {});
  }, [lang, refreshBootstrap, showGlobalNotice]);

  const purchasedTrackIds = useMemo(() => new Set(purchasedList), [purchasedList]);
  const likedTrackIds = useMemo(() => new Set(likedList), [likedList]);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) || tracks[0],
    [tracks, currentTrackId]
  );

  const queuedTracks = useMemo(
    () =>
      queueTrackIds
        .map((id) => tracks.find((tr) => tr.id === id))
        .filter((tr): tr is Track => Boolean(tr)),
    [queueTrackIds, tracks]
  );

  const upNextTracks = useMemo(() => {
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const ordered: Track[] = [];
    for (let i = 1; i <= Math.min(10, tracks.length - 1); i++) {
      const nextItem = tracks[(idx + i) % tracks.length];
      if (nextItem && nextItem.id !== currentTrackId) ordered.push(nextItem);
    }
    return ordered;
  }, [tracks, currentTrackId]);

  const chartTracks = useMemo(() => {
    const curated = INITIAL_CHART_TRACK_IDS.map((id) => tracks.find((t) => t.id === id)).filter(
      (t): t is Track => Boolean(t)
    );
    return curated.length > 0 ? curated : [...tracks].sort((a, b) => b.streams - a.streams).slice(0, 5);
  }, [tracks]);

  const beats = useMemo(() => tracks.filter((t) => t.kind === 'beat'), [tracks]);

  // Subscribe to real HD HTML5 audio engine state
  useEffect(() => {
    const unsubscribe = audioEngine.subscribe((snap) => {
      setIsPlaying(snap.isPlaying);
      setIsBuffering(snap.isBuffering);
      setAudioError(snap.error);
      setProgressSec(snap.currentTime);
      if (snap.duration > 0) setAudioDurationSec(snap.duration);
      setVolume(snap.volume);
      setIsMuted(snap.muted);
      setRepeatMode(snap.repeatMode);
    });
    return () => {
      unsubscribe();
      audioEngine.stop();
    };
  }, []);

  const recordStreamOnce = useCallback((track: Track) => {
    if (recordedStreamIds.current.has(track.id)) return;
    recordedStreamIds.current.add(track.id);
    api
      .recordStream(track.id)
      .then((res) => {
        setTracks((prev) =>
          prev.map((tr) => (tr.id === track.id ? { ...tr, streams: res.streams } : tr))
        );
      })
      .catch(() => {});
  }, []);

  const handlePlayTrack = useCallback(
    (track: Track) => {
      if (track.id === currentTrackId && (isPlaying || isBuffering)) {
        audioEngine.stop();
        return;
      }
      if (track.id !== currentTrackId) {
        setCurrentTrackId(track.id);
        setProgressSec(0);
        setAudioDurationSec(track.durationSec);
      }
      audioEngine.start(track);
      recordStreamOnce(track);
    },
    [currentTrackId, isPlaying, isBuffering, recordStreamOnce]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying || isBuffering) {
      audioEngine.stop();
    } else {
      audioEngine.start(currentTrack);
      recordStreamOnce(currentTrack);
    }
  }, [isPlaying, isBuffering, currentTrack, recordStreamOnce]);

  const handlePrev = useCallback(() => {
    if (progressSec > 3) {
      audioEngine.seek(0);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const prev = tracks[(idx - 1 + tracks.length) % tracks.length];
    setCurrentTrackId(prev.id);
    setProgressSec(0);
    setAudioDurationSec(prev.durationSec);
    if (isPlaying) {
      audioEngine.start(prev);
      recordStreamOnce(prev);
    }
  }, [tracks, currentTrackId, isPlaying, progressSec, recordStreamOnce]);

  const pickNextTrack = useCallback(
    (forceAutoPlay = false) => {
      if (queueTrackIds.length > 0) {
        const [nextQueuedId, ...rest] = queueTrackIds;
        const queuedTrack = tracks.find((tr) => tr.id === nextQueuedId);
        setQueueTrackIds(rest);
        if (queuedTrack) {
          setCurrentTrackId(queuedTrack.id);
          setProgressSec(0);
          setAudioDurationSec(queuedTrack.durationSec);
          if (isPlaying || forceAutoPlay) {
            audioEngine.start(queuedTrack);
            recordStreamOnce(queuedTrack);
          }
          return;
        }
      }

      if (tracks.length === 0) return;
      const idx = tracks.findIndex((t) => t.id === currentTrackId);
      let next: Track;
      if (shuffle && tracks.length > 1) {
        const pool = tracks.filter((tr) => tr.id !== currentTrackId);
        next = pool[Math.floor(Math.random() * pool.length)] || tracks[0];
      } else {
        if (forceAutoPlay && repeatMode === 'off' && idx === tracks.length - 1) {
          return;
        }
        next = tracks[(idx + 1) % tracks.length];
      }
      setCurrentTrackId(next.id);
      setProgressSec(0);
      setAudioDurationSec(next.durationSec);
      if (isPlaying || forceAutoPlay) {
        audioEngine.start(next);
        recordStreamOnce(next);
      }
    },
    [queueTrackIds, tracks, currentTrackId, shuffle, repeatMode, isPlaying, recordStreamOnce]
  );

  const handleNext = useCallback(() => {
    pickNextTrack(false);
  }, [pickNextTrack]);

  // Continuous Spotify / Apple Music auto-advance on track end
  useEffect(() => {
    return audioEngine.onEnded(() => {
      pickNextTrack(true);
    });
  }, [pickNextTrack]);

  // Wire OS lockscreen / headset Media Session controls
  useEffect(() => {
    audioEngine.setMediaSessionHandlers({
      onPlay: () => {
        if (currentTrack) {
          audioEngine.start(currentTrack);
          recordStreamOnce(currentTrack);
        }
      },
      onPause: () => audioEngine.stop(),
      onPrev: () => handlePrev(),
      onNext: () => pickNextTrack(true),
      onSeekTo: (sec) => audioEngine.seek(sec),
    });
  }, [currentTrack, handlePrev, pickNextTrack, recordStreamOnce]);

  const handleCycleRepeat = useCallback(() => {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    const next = order[(order.indexOf(repeatMode) + 1) % order.length];
    setRepeatMode(next);
    audioEngine.setRepeatMode(next);
  }, [repeatMode]);

  const handleToggleLike = useCallback(
    async (track: Track) => {
      const wasLiked = likedList.includes(track.id);
      setLikedList((prev) =>
        wasLiked ? prev.filter((id) => id !== track.id) : [track.id, ...prev]
      );
      try {
        const res = await api.toggleLike(track.id);
        setLikedList(res.likedTrackIds);
      } catch {
        // Revert if network fails
        setLikedList((prev) =>
          wasLiked ? [track.id, ...prev] : prev.filter((id) => id !== track.id)
        );
      }
    },
    [likedList]
  );

  const handleAddToQueue = useCallback(
    (track: Track) => {
      setQueueTrackIds((prev) => [...prev, track.id]);
      showGlobalNotice(
        lang === 'fr'
          ? `"${track.title}" ajouté à la file d’attente.`
          : `Added "${track.title}" to Up Next queue.`
      );
    },
    [lang, showGlobalNotice]
  );

  const handlePurchaseSettled = useCallback(
    (purchase: PurchaseRecord) => {
      setPurchasedList((prev) => {
        const next = new Set(prev);
        purchase.trackIds.forEach((id) => next.add(id));
        return Array.from(next);
      });
      setPurchases((prev) => [purchase, ...prev.filter((p) => p.id !== purchase.id)]);
      // Refresh authoritative server state (wallet balances, track buys, artist stats)
      void refreshBootstrap();
    },
    [refreshBootstrap]
  );

  const handleRefreshStudio = useCallback(async () => {
    try {
      const overview = await api.getStudioOverview();
      setUser(overview.user);
      setPayouts(overview.payouts);
      setFeeConfig(overview.feeConfig);
      setFapshiStatus(overview.fapshi);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const handleLogout = useCallback(async () => {
    await api.logout().catch(() => {});
    setUser(null);
    setPayouts([]);
    setView('discover');
    void refreshBootstrap();
  }, [refreshBootstrap]);

  const openEpCheckout = (option: 'ep' | 'single' = 'ep') => {
    setCheckoutOption(option);
    setView('checkout');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const openStudio = (tab: StudioTab = 'overview', uploadKind: CatalogItemKind = 'song') => {
    setStudioInitialTab(tab);
    setStudioUploadKind(uploadKind);
    setView('studio');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const navigate = (nextView: AppView) => {
    setView(nextView);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  if (view === 'checkout') {
    return (
      <CheckoutView
        ep={featuredEp}
        tracks={tracks}
        user={user}
        fapshiStatus={fapshiStatus}
        feeConfig={feeConfig}
        initialOption={checkoutOption}
        currentTrackId={currentTrackId}
        isPlaying={isPlaying}
        onPlayTrack={handlePlayTrack}
        onBack={() => navigate('discover')}
        onPurchaseSettled={handlePurchaseSettled}
        onGoToLibrary={() => navigate('library')}
      />
    );
  }

  if (view === 'admin') {
    return (
      <>
        <AdminPanelView
          user={user}
          onOpenAuth={() => setAuthModalOpen(true)}
          onLogout={() => void handleLogout()}
          onBackToDiscover={() => navigate('discover')}
          onPlatformMutated={refreshBootstrap}
        />
        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={(u) => {
            setUser(u);
            void refreshBootstrap();
          }}
        />
      </>
    );
  }

  if (view === 'studio') {
    return (
      <>
        <ArtistStudioView
          user={user}
          tracks={tracks}
          payouts={payouts}
          fapshiStatus={fapshiStatus}
          feeConfig={feeConfig}
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          initialTab={studioInitialTab}
          initialUploadKind={studioUploadKind}
          onPlayTrack={handlePlayTrack}
          onOpenAuth={() => setAuthModalOpen(true)}
          onLogout={() => void handleLogout()}
          onUserUpdated={(updated) => setUser(updated)}
          onTrackUploaded={(newTrack) => setTracks((prev) => [newTrack, ...prev])}
          onTrackPriceUpdated={(updated) =>
            setTracks((prev) => prev.map((tr) => (tr.id === updated.id ? updated : tr)))
          }
          onTrackDeleted={(deletedId) =>
            setTracks((prev) => prev.filter((tr) => tr.id !== deletedId))
          }
          onPayoutCompleted={(payout, nextBalance) => {
            setPayouts((prev) => [payout, ...prev]);
            setUser((prev) => (prev ? { ...prev, walletBalance: nextBalance } : prev));
          }}
          onRefreshStudio={handleRefreshStudio}
          onOpenPlans={() => setPlansModalOpen(true)}
          onBackToDiscover={() => navigate('discover')}
        />
        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={(u) => {
            setUser(u);
            void refreshBootstrap();
          }}
        />
        <PlansModal
          open={plansModalOpen}
          user={user}
          plans={accountPlans}
          fapshiStatus={fapshiStatus}
          onClose={() => setPlansModalOpen(false)}
          onOpenAuth={() => setAuthModalOpen(true)}
          onTierUpgraded={refreshBootstrap}
        />
      </>
    );
  }

  const navItems: { id: AppView; label: string; icon: typeof Compass; count?: number }[] = [
    { id: 'discover', label: t('navDiscover'), icon: Compass },
    { id: 'beats', label: t('navBeats'), icon: Sliders, count: beats.length },
    {
      id: 'events',
      label: lang === 'fr' ? 'Billets Shows' : 'Show Tickets',
      icon: Ticket,
      count: events.length > 0 ? events.length : undefined,
    },
    {
      id: 'mastering',
      label: lang === 'fr' ? 'Mix & Mastering' : 'Mix & Master',
      icon: Sparkles,
    },
    { id: 'charts', label: t('navCharts'), icon: TrendingUp },
    {
      id: 'library',
      label: t('navLibrary'),
      icon: Library,
      count: purchasedList.length > 0 ? purchasedList.length : undefined,
    },
    { id: 'artists', label: t('navArtists'), icon: Mic },
  ];

  const renderSidebarContent = (isDrawer = false) => (
    <div className="flex flex-col justify-between gap-6 h-full">
      <div className="flex flex-col gap-7">
        {/* Brand Mark */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('discover')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="w-9 h-9 rounded-md bg-studio-red text-white flex items-center justify-center shrink-0">
              <AudioWaveform className="w-5 h-5" />
            </div>
            <div>
              <span className="font-headline text-title-lg text-white tracking-tight block leading-tight">
                Lungobay
              </span>
              <span className="font-label text-label-sm text-studio-muted block">
                {t('brandSub')}
              </span>
            </div>
          </button>

          {isDrawer && (
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={() => setMobileMenuOpen(false)}
              className="w-8 h-8 rounded-md hover:bg-studio-elevated flex items-center justify-center text-studio-muted hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Primary Nav */}
        <nav aria-label="Main navigation" className="flex flex-col gap-1">
          {navItems.map(({ id, label, icon: Icon, count }) => {
            const active = view === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-md font-label text-label-lg transition-colors duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-studio-red text-white'
                    : 'text-studio-muted hover:bg-studio-elevated hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {count !== undefined && (
                  <span
                    className={`font-mono text-mono-sm tabular-nums ${
                      active ? 'text-white' : 'text-studio-muted'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col gap-3">
        {/* Account Status / Sign In Button */}
        {user ? (
          <div className="rounded-md bg-studio-elevated border border-studio-border px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="font-label text-label-sm text-white truncate">{user.name}</p>
                <TierBadge tier={user.accountTier} showFree />
              </div>
              <p className="font-mono text-[11px] text-studio-muted truncate">
                {formatXAF(user.walletBalance)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="font-label text-[11px] text-studio-muted hover:text-studio-red shrink-0"
            >
              {lang === 'fr' ? 'Sortir' : 'Sign out'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              setAuthModalOpen(true);
            }}
            className="w-full rounded-md bg-studio-elevated border border-studio-border px-3.5 py-2.5 flex items-center justify-center gap-2 font-label text-label-sm text-white hover:border-studio-red transition-colors"
          >
            <UserIcon className="w-4 h-4 text-studio-red" />
            <span>{lang === 'fr' ? 'Connexion / Inscription' : 'Sign In / Sign Up'}</span>
          </button>
        )}

        {/* Free / Featured / Gold Plans Button */}
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setPlansModalOpen(true);
          }}
          className="w-full rounded-md bg-amber-400/15 border border-amber-400/40 px-3.5 py-2 flex items-center justify-between gap-2 font-label text-label-sm text-amber-300 hover:bg-amber-400 hover:text-studio-black transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <Crown className="w-4 h-4 shrink-0" />
            <span>
              {user?.accountTier === 'gold'
                ? 'Gold Member'
                : user?.accountTier === 'featured'
                  ? 'Featured · Go Gold'
                  : 'Free · Featured · Gold'}
            </span>
          </span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center justify-between px-1">
          <span className="font-label text-label-sm text-studio-muted">Language / Langue</span>
          <LanguageToggle variant="dark" />
        </div>

        {/* One-Click Install App Button */}
        {!pwa.isInstalled && (
          <button
            type="button"
            onClick={() => void handleInstallAppClick()}
            className="w-full rounded-md bg-white text-studio-black px-3.5 py-2.5 flex items-center justify-center gap-2 font-label text-label-sm hover:bg-studio-red hover:text-white transition-colors"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{lang === 'fr' ? 'Installer l’app Lungobay' : 'Install Lungobay App'}</span>
          </button>
        )}

        {/* Creator & Producer Studio Switch Card */}
        <button
          type="button"
          onClick={() => openStudio('overview', 'song')}
          className="w-full text-left rounded-lg bg-studio-charcoal border border-studio-border p-4 flex flex-col gap-1.5 hover:border-studio-red transition-colors duration-150"
        >
          <div className="flex items-center justify-between w-full">
            <span className="font-label text-label-sm text-studio-red">{t('creatorMode')}</span>
            <ArrowRight className="w-4 h-4 text-white" />
          </div>
          <p className="font-title text-title-md text-white">{t('studioCardTitle')}</p>
          <p className="font-body text-body-md text-studio-muted">{t('studioCardDesc')}</p>
        </button>

        {/* Admin Control Panel Switch */}
        <button
          type="button"
          onClick={() => navigate('admin')}
          className="w-full rounded-md bg-studio-elevated border border-studio-border px-3.5 py-2 flex items-center justify-between gap-2 font-label text-label-sm text-studio-muted hover:text-white hover:border-studio-red transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <Shield className="w-4 h-4 text-studio-red" />
            <span>{lang === 'fr' ? 'Panneau Admin' : 'Admin Control Panel'}</span>
          </span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        {/* Legal Terms, Privacy Policy & Site Map Links */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-studio-border text-[11px] font-label text-studio-muted">
          <button
            type="button"
            onClick={() => navigate('legal')}
            className="inline-flex items-center gap-1 hover:text-white transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-studio-red" />
            <span>Terms &amp; Policy</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('sitemap')}
            className="inline-flex items-center gap-1 hover:text-white transition-colors"
          >
            <MapIcon className="w-3.5 h-3.5 text-studio-red" />
            <span>Site Map</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {globalNotice && (
        <div className="bg-studio-black text-white px-4 py-2.5 text-center border-b border-studio-border flex items-center justify-center gap-2 font-label text-label-sm">
          <CheckCircle2 className="w-4 h-4 text-studio-red shrink-0" />
          <span>{globalNotice}</span>
        </div>
      )}

      {/* Dismissible Direct Website Install Banner (Mobile & Tablet) */}
      {pwa.showBanner && (
        <div className="lg:hidden bg-studio-black text-white border-b border-studio-border px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-md bg-studio-red text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="font-label text-label-sm text-white truncate">
                {lang === 'fr' ? 'Installez l’app Lungobay' : 'Get the Lungobay App'}
              </p>
              <p className="font-body text-[11px] text-studio-muted truncate">
                {lang === 'fr' ? 'Accès rapide · Sans Play Store' : '1-tap home screen · No store needed'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleInstallAppClick()}
              className="rounded-md bg-studio-red text-white px-3 py-1.5 font-label text-label-sm hover:bg-studio-red-hover transition-colors whitespace-nowrap"
            >
              {lang === 'fr' ? 'Installer' : 'Install'}
            </button>
            <button
              type="button"
              aria-label="Dismiss install banner"
              onClick={pwa.dismissBanner}
              className="w-7 h-7 rounded-md hover:bg-studio-elevated flex items-center justify-center text-studio-muted hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[248px_1fr_316px]">
        {/* Left Navigation Rail — Obsidian Black */}
        <aside className="hidden lg:flex flex-col sticky top-0 h-screen bg-studio-black text-white border-r border-studio-border p-5 pb-24 overflow-y-auto">
          {renderSidebarContent(false)}
        </aside>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden bg-black/60 flex"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileMenuOpen(false);
            }}
          >
            <aside className="w-[276px] max-w-[85vw] h-full bg-studio-black text-white border-r border-studio-border p-5 overflow-y-auto shadow-2xl">
              {renderSidebarContent(true)}
            </aside>
          </div>
        )}

        {/* Center Main Content */}
        {!bootstrapped && tracks.length === 0 ? (
          <main className="p-8 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-studio-red" />
          </main>
        ) : (
          <>
            {view === 'discover' && (
              <DiscoverView
                user={user}
                tracks={tracks}
                featuredEp={featuredEp}
                selectedGenre={selectedGenre}
                searchQuery={searchQuery}
                showAllReleases={showAllReleases}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                purchasedTrackIds={purchasedTrackIds}
                likedTrackIds={likedTrackIds}
                onSearchChange={setSearchQuery}
                onSelectGenre={(g) => setSelectedGenre(g)}
                onToggleShowAll={() => setShowAllReleases((s) => !s)}
                onPlayTrack={handlePlayTrack}
                onToggleLike={(tr) => void handleToggleLike(tr)}
                onAddToQueue={handleAddToQueue}
                onBuyTrack={(track) => setBuyModalTrack(track)}
                onOpenEpCheckout={openEpCheckout}
                onOpenBeatsStore={() => navigate('beats')}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onOpenStudio={() => openStudio('overview', 'song')}
                onShowMoMoInfo={() => setMomoInfoOpen(true)}
                isAppInstalled={pwa.isInstalled}
                onInstallApp={() => void handleInstallAppClick()}
              />
            )}

            {view === 'beats' && (
              <BeatsStoreView
                beats={beats}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                purchasedTrackIds={purchasedTrackIds}
                likedTrackIds={likedTrackIds}
                onPlayTrack={handlePlayTrack}
                onToggleLike={(tr) => void handleToggleLike(tr)}
                onAddToQueue={handleAddToQueue}
                onLicenseBeat={(beat) => setBuyModalTrack(beat)}
                onOpenStudioUpload={() => openStudio('upload', 'beat')}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
              />
            )}

            {view === 'events' && (
              <EventsView
                user={user}
                events={events}
                myTickets={myTickets}
                onBuyTickets={(ev) => setBuyTicketEvent(ev)}
                onEventCreated={(ev) => setEvents((prev) => [ev, ...prev])}
                onEventDeleted={(id) => setEvents((prev) => prev.filter((e) => e.id !== id))}
                onOpenAuth={() => setAuthModalOpen(true)}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
              />
            )}

            {view === 'mastering' && (
              <MixMasteringView
                user={user}
                tracks={tracks}
                fapshiStatus={fapshiStatus}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
                onPauseGlobalPlayer={() => audioEngine.stop()}
              />
            )}

            {view === 'legal' && (
              <TermsAndPolicyView
                feeConfig={feeConfig}
                onNavigate={navigate}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
              />
            )}

            {view === 'sitemap' && (
              <SiteMapView
                artists={artists}
                events={events}
                trackCount={tracks.length}
                onNavigate={navigate}
                onOpenStudio={() => openStudio('overview', 'song')}
                onOpenPlans={() => setPlansModalOpen(true)}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
              />
            )}

            {view === 'charts' && (
              <ChartsView
                tracks={tracks}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                purchasedTrackIds={purchasedTrackIds}
                onPlayTrack={handlePlayTrack}
                onBuyTrack={(track) => setBuyModalTrack(track)}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
              />
            )}

            {view === 'library' && (
              <LibraryView
                tracks={tracks}
                purchasedTrackIds={purchasedTrackIds}
                likedTrackIds={likedTrackIds}
                purchases={purchases}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                onPlayTrack={handlePlayTrack}
                onToggleLike={(tr) => void handleToggleLike(tr)}
                onDownloadTrack={downloadTrackWav}
                onGoToDiscover={() => navigate('discover')}
                onGoToBeats={() => navigate('beats')}
                onOpenEpCheckout={() => openEpCheckout('ep')}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
              />
            )}

            {view === 'artists' && (
              <ArtistsView
                artists={artists}
                tracks={tracks}
                onPlayTrack={handlePlayTrack}
                onOpenEpCheckout={() => openEpCheckout('ep')}
                onOpenBeatsStore={() => navigate('beats')}
                onOpenStudio={() => openStudio('overview', 'beat')}
                onOpenMobileMenu={() => setMobileMenuOpen(true)}
              />
            )}
          </>
        )}

        {/* Right Sidebar: Live Cameroon Top 5 Chart */}
        <TopChartSidebar
          chartTracks={chartTracks}
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          purchasedTrackIds={purchasedTrackIds}
          onPlayTrack={handlePlayTrack}
          onBuyTrack={(track) => setBuyModalTrack(track)}
        />
      </div>

      {/* Sticky Bottom HD Audio Player Dock */}
      <PlayerDock
        track={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        audioError={audioError}
        progressSec={progressSec}
        durationSec={audioDurationSec}
        volume={volume}
        isMuted={isMuted}
        shuffle={shuffle}
        repeatMode={repeatMode}
        isLiked={likedTrackIds.has(currentTrack.id)}
        queueCount={queueTrackIds.length}
        isOwned={purchasedTrackIds.has(currentTrack.id)}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={(sec) => audioEngine.seek(sec)}
        onVolumeChange={(v) => audioEngine.setVolume(v)}
        onToggleMute={() => audioEngine.setMuted(!isMuted)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={handleCycleRepeat}
        onToggleLike={(tr) => void handleToggleLike(tr)}
        onOpenNowPlaying={() => setNowPlayingOpen(true)}
        onBuy={(track) => setBuyModalTrack(track)}
        onDownload={downloadTrackWav}
      />

      {/* Full-Screen Spotify / Apple Music Now Playing & Queue Overlay */}
      <NowPlayingOverlay
        open={nowPlayingOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        audioError={audioError}
        progressSec={progressSec}
        durationSec={audioDurationSec}
        volume={volume}
        isMuted={isMuted}
        shuffle={shuffle}
        repeatMode={repeatMode}
        isLiked={likedTrackIds.has(currentTrack.id)}
        isOwned={purchasedTrackIds.has(currentTrack.id)}
        queuedTracks={queuedTracks}
        upNextTracks={upNextTracks}
        onClose={() => setNowPlayingOpen(false)}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={(sec) => audioEngine.seek(sec)}
        onVolumeChange={(v) => audioEngine.setVolume(v)}
        onToggleMute={() => audioEngine.setMuted(!isMuted)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={handleCycleRepeat}
        onToggleLike={(tr) => void handleToggleLike(tr)}
        onPlayTrack={handlePlayTrack}
        onRemoveFromQueue={(idx) =>
          setQueueTrackIds((prev) => prev.filter((_, i) => i !== idx))
        }
        onClearQueue={() => setQueueTrackIds([])}
        onBuy={(track) => setBuyModalTrack(track)}
        onDownload={downloadTrackWav}
      />

      {/* Real Fapshi MoMo Show Ticket Checkout Modal */}
      <BuyTicketModal
        event={buyTicketEvent}
        user={user}
        fapshiStatus={fapshiStatus}
        feeConfig={feeConfig}
        onClose={() => setBuyTicketEvent(null)}
        onTicketPurchased={refreshBootstrap}
      />

      {/* Real Fapshi MoMo Purchase & Beat Licensing Modal */}
      <BuyModal
        track={buyModalTrack}
        user={user}
        fapshiStatus={fapshiStatus}
        feeConfig={feeConfig}
        onClose={() => setBuyModalTrack(null)}
        onPurchaseSettled={handlePurchaseSettled}
        onOpenFullCheckout={(track) => {
          setCheckoutOption(track.epId ? 'ep' : 'single');
          navigate('checkout');
        }}
        onGoToLibrary={() => navigate('library')}
      />

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          void refreshBootstrap();
        }}
      />

      {/* Account Tiers (Free / Featured / Gold) Modal */}
      <PlansModal
        open={plansModalOpen}
        user={user}
        plans={accountPlans}
        fapshiStatus={fapshiStatus}
        onClose={() => setPlansModalOpen(false)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onTierUpgraded={refreshBootstrap}
      />

      {/* Direct Website PWA Install Modal */}
      <InstallAppModal
        open={installModalOpen}
        isIos={pwa.isIos}
        isInstalled={pwa.isInstalled}
        canPromptNatively={pwa.canPromptNatively}
        installing={pwa.installing}
        onClose={() => setInstallModalOpen(false)}
        onNativeInstall={async () => {
          const outcome = await pwa.triggerInstall();
          if (outcome === 'accepted') {
            setInstallModalOpen(false);
            showGlobalNotice(
              lang === 'fr'
                ? 'Lungobay installé sur votre appareil !'
                : 'Lungobay installed on your device!'
            );
          }
        }}
      />

      {/* Fapshi MoMo Gateway Status & Info Dialog */}
      {momoInfoOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMomoInfoOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-lg bg-white border border-light-outline-variant p-6 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-studio-red">
                <BadgeCheck className="w-5 h-5" />
                <h3 className="font-headline text-title-lg text-light-on-surface">
                  Fapshi MoMo Gateway
                </h3>
              </div>
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => setMomoInfoOpen(false)}
                className="w-8 h-8 rounded-md hover:bg-light-surface-container-low flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {t('momoInfoDesc')}
            </p>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-2 text-center font-label text-label-sm text-light-on-surface">
                MTN MoMo
              </div>
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-2.5 py-2 text-center font-label text-label-sm text-light-on-surface">
                Orange Money
              </div>
              <div className="rounded-md bg-studio-black px-2.5 py-2 text-center font-label text-label-sm text-white">
                Fapshi Web
              </div>
            </div>
            {fapshiStatus && (
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3.5 flex flex-col gap-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-label text-light-on-surface-variant">
                    <Radio className="w-3.5 h-3.5 text-studio-red" />
                    Environment
                  </span>
                  <span className="font-mono font-semibold uppercase text-light-on-surface">
                    {fapshiStatus.env} ({fapshiStatus.baseUrl.replace('https://', '')})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-label text-light-on-surface-variant">Collections API</span>
                  <span className="font-mono text-light-on-surface">
                    {fapshiStatus.collectionConfigured ? 'Connected' : 'Configure .env'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-label text-light-on-surface-variant">Payouts API</span>
                  <span className="font-mono text-light-on-surface">
                    {fapshiStatus.payoutConfigured ? 'Connected' : 'Configure .env'}
                  </span>
                </div>
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMomoInfoOpen(false);
                  openStudio('payouts', 'beat');
                }}
                className="flex-1 rounded-md bg-studio-red text-white px-4 py-2.5 font-label text-label-sm hover:bg-studio-red-hover transition-colors"
              >
                {t('openCreatorStudio')}
              </button>
              <button
                type="button"
                onClick={() => setMomoInfoOpen(false)}
                className="rounded-md border border-light-outline-variant px-4 py-2.5 font-label text-label-sm text-light-on-surface hover:bg-light-surface-container-low transition-colors"
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
