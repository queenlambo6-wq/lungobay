import { useState, useEffect, FormEvent } from 'react';
import {
  AudioWaveform,
  BadgeCheck,
  CheckCircle2,
  LayoutDashboard,
  Disc3,
  CloudUpload,
  Banknote,
  ArrowLeft,
  X,
  Play,
  Pause,
  Loader2,
  AlertCircle,
  LogOut,
  FileAudio,
  Image as ImageIcon,
  Radio,
  Trash2,
  Pencil,
  ShieldCheck,
  Clock,
  AlertTriangle,
  FileCheck2,
  Fingerprint,
  Sparkles,
  Volume2,
  Download,
  TrendingUp,
  Receipt,
} from 'lucide-react';
import { AiCoverStudioModal } from './AiCoverStudioModal';
import { EditReleaseModal } from './EditReleaseModal';
import { audioEngine } from '../utils/audioEngine';
import {
  AuthUser,
  BeatLicensePrices,
  CatalogItemKind,
  FapshiGatewayStatus,
  Genre,
  MoMoNetwork,
  OwnershipProofType,
  PayoutRecord,
  PlatformFeeConfig,
  PurchaseRecord,
  StudioTab,
  Track,
  VoiceTagPosition,
} from '../types';
import { formatXAF } from '../data/catalog';
import { CoverArt } from './CoverArt';
import { LanguageToggle, useI18n } from '../i18n';
import { api, ApiError, StudioFinanceSummary } from '../api/client';
import { isValidCameroonPhone } from '../utils/payment';
import { TierBadge } from './TierBadge';

export interface UploadReleasePayload {
  kind: CatalogItemKind;
  title: string;
  genre: Genre;
  city: string;
  duration: string;
  price: number;
  bpm?: number;
  musicalKey?: string;
  beatPrices?: BeatLicensePrices;
  audioFile?: File | null;
  coverFile?: File | null;
}

interface ArtistStudioViewProps {
  user: AuthUser | null;
  tracks: Track[];
  payouts: PayoutRecord[];
  fapshiStatus: FapshiGatewayStatus | null;
  feeConfig: PlatformFeeConfig | null;
  currentTrackId: string;
  isPlaying: boolean;
  initialTab?: StudioTab;
  initialUploadKind?: CatalogItemKind;
  onPlayTrack: (track: Track) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onTrackUploaded: (track: Track) => void;
  onTrackPriceUpdated: (track: Track) => void;
  onTrackDeleted: (trackId: string) => void;
  onPayoutCompleted: (payout: PayoutRecord, nextWalletBalance: number) => void;
  onRefreshStudio: () => Promise<void>;
  onOpenPlans: () => void;
  onBackToDiscover: () => void;
}

export function ArtistStudioView({
  user,
  tracks,
  payouts,
  fapshiStatus,
  feeConfig,
  currentTrackId,
  isPlaying,
  initialTab = 'overview',
  initialUploadKind = 'song',
  onPlayTrack,
  onOpenAuth,
  onLogout,
  onUserUpdated,
  onTrackUploaded,
  onTrackPriceUpdated,
  onTrackDeleted,
  onPayoutCompleted,
  onRefreshStudio,
  onOpenPlans,
  onBackToDiscover,
}: ArtistStudioViewProps) {
  const { t, lang } = useI18n();
  const [activeTab, setActiveTab] = useState<StudioTab>(initialTab);
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('50000');
  const [withdrawNetwork, setWithdrawNetwork] = useState<MoMoNetwork>(user?.momoNetwork || 'mtn');
  const [withdrawPhone, setWithdrawPhone] = useState(user?.momoPhone || '670000000');
  const [withdrawError, setWithdrawError] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const [toast, setToast] = useState('');

  // Studio Profile & MoMo wallet settings
  const [editingWallet, setEditingWallet] = useState(false);
  const [walletNameInput, setWalletNameInput] = useState(user?.name || '');
  const [walletCityInput, setWalletCityInput] = useState(user?.city || 'Douala');
  const [walletBioInput, setWalletBioInput] = useState(user?.bio || '');
  const [walletPhoneInput, setWalletPhoneInput] = useState(user?.momoPhone || '670000000');
  const [walletNetInput, setWalletNetInput] = useState<MoMoNetwork>(user?.momoNetwork || 'mtn');
  const [savingWallet, setSavingWallet] = useState(false);

  // Full Release Manager modal & ownership proof resubmission
  const [managingTrack, setManagingTrack] = useState<Track | null>(null);
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [editTrackTitle, setEditTrackTitle] = useState('');
  const [editTrackCity, setEditTrackCity] = useState('');
  const [proofTrackId, setProofTrackId] = useState<string | null>(null);
  const [resubmitHolder, setResubmitHolder] = useState('');
  const [resubmitProofType, setResubmitProofType] = useState<OwnershipProofType>('sonacam_cert');
  const [resubmitIsrc, setResubmitIsrc] = useState('');
  const [resubmitFile, setResubmitFile] = useState<File | null>(null);
  const [submittingProof, setSubmittingProof] = useState(false);

  // Live Fapshi gateway balances & Creator Finance Ledger
  const [gwDetails, setGwDetails] = useState<FapshiGatewayStatus | null>(fapshiStatus);
  const [recentSales, setRecentSales] = useState<PurchaseRecord[]>([]);
  const [financeSummary, setFinanceSummary] = useState<StudioFinanceSummary | null>(null);

  // Upload state
  const [uploadKind, setUploadKind] = useState<CatalogItemKind>(initialUploadKind);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadGenre, setUploadGenre] = useState<Genre>('makossa');
  const [uploadCity, setUploadCity] = useState(user?.city || 'Douala');
  const [uploadDuration, setUploadDuration] = useState('03:24');
  const [uploadSongPrice, setUploadSongPrice] = useState('500');
  const [uploadBpm, setUploadBpm] = useState('116');
  const [uploadKey, setUploadKey] = useState('A Minor');
  const [uploadLeasePrice, setUploadLeasePrice] = useState('15000');
  const [uploadStemsPrice, setUploadStemsPrice] = useState('35000');
  const [uploadExclusivePrice, setUploadExclusivePrice] = useState('120000');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [aiCover, setAiCover] = useState<{ blobId: string; coverUrl: string; provider: string } | null>(null);
  const [aiCoverModalOpen, setAiCoverModalOpen] = useState(false);
  const [aiCoverTargetTrack, setAiCoverTargetTrack] = useState<Track | null>(null);
  const [voiceTagPosition, setVoiceTagPosition] = useState<VoiceTagPosition>('start');
  const [rightsHolderName, setRightsHolderName] = useState(user?.name || '');
  const [proofType, setProofType] = useState<OwnershipProofType>('sonacam_cert');
  const [isrcCode, setIsrcCode] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [ownershipAttestation, setOwnershipAttestation] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setUploadKind(initialUploadKind);
  }, [initialUploadKind]);

  useEffect(() => {
    if (user) {
      setWithdrawNetwork(user.momoNetwork);
      setWithdrawPhone(user.momoPhone);
      setWalletNameInput(user.name);
      setWalletCityInput(user.city || 'Douala');
      setWalletBioInput(user.bio || '');
      setWalletPhoneInput(user.momoPhone);
      setWalletNetInput(user.momoNetwork);
      setUploadCity(user.city || 'Douala');
      setRightsHolderName(user.name || '');
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    api
      .getStudioOverview()
      .then((ov) => {
        setGwDetails(ov.fapshi);
        setRecentSales(ov.recentSales || []);
        if (ov.financeSummary) setFinanceSummary(ov.financeSummary);
      })
      .catch(() => {});
    void onRefreshStudio();
  }, [user?.id]);

  const handleExportFinanceCsv = () => {
    const rows: string[][] = [
      ['Type', 'Date', 'Description', 'Gross (XAF)', 'Fees (XAF)', 'Net (XAF)', 'Status', 'Fapshi Ref'],
      ...recentSales.map((s) => [
        `SALE (${s.itemType.toUpperCase()})`,
        s.purchasedAt,
        s.title,
        String(s.amount),
        String((s.fapshiFee || 0) + (s.platformFee || 0)),
        String(s.artistShare),
        s.status || 'SUCCESSFUL',
        s.fapshiTransId || s.id,
      ]),
      ...payouts.map((p) => [
        `WITHDRAWAL (${p.network.toUpperCase()})`,
        p.dateLabel,
        `${p.maskedNumber}`,
        String(p.amount),
        String((p.fapshiFee || 0) + (p.momoFee || 0) + (p.platformFee || 0)),
        String(p.netAmount),
        p.status,
        p.fapshiTransId || p.id,
      ]),
    ];
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lungobay-finance-statement-${(user?.name || 'creator').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 4200);
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
        <header className="px-4 sm:px-6 py-4 bg-studio-black text-white border-b border-studio-border">
          <div className="max-w-3xl mx-auto flex items-center justify-between">
            <button
              type="button"
              onClick={onBackToDiscover}
              className="inline-flex items-center gap-2 text-studio-muted hover:text-white"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="font-label text-label-lg">{t('backToDiscover')}</span>
            </button>
            <LanguageToggle variant="dark" />
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-lg bg-white border border-light-outline-variant p-8 text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-md bg-studio-red text-white flex items-center justify-center">
              <AudioWaveform className="w-6 h-6" />
            </div>
            <h1 className="font-headline text-headline-md text-light-on-surface">
              {t('studioTitle')}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {lang === 'fr'
                ? 'Connectez-vous ou créez un compte Artiste / Beatmaker pour publier vos titres, uploader vos fichiers audio WAV/MP3 et retirer vos gains via Fapshi MoMo.'
                : 'Sign in or create an Artist / Producer account to upload real WAV/MP3 tracks, manage pricing, and withdraw 90% earnings via Fapshi Mobile Money.'}
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="w-full rounded-md bg-studio-red text-white px-6 py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors"
            >
              {lang === 'fr' ? 'Connexion / Créer un compte' : 'Sign In / Create Studio Account'}
            </button>
          </div>
        </main>
      </div>
    );
  }

  const walletBalance = user.walletBalance;
  const directSalesCount = user.directSalesCount;
  const directSalesRevenue = user.directSalesRevenue;
  const studioCatalog = tracks.filter((tr) => tr.artistId === user.id);
  const studioSongs = studioCatalog.filter((tr) => tr.kind === 'song');
  const studioBeats = studioCatalog.filter((tr) => tr.kind === 'beat');
  const topEarningItems = [...studioCatalog].sort((a, b) => b.earnings - a.earnings).slice(0, 4);
  const totalStreams = studioCatalog.reduce((sum, tr) => sum + tr.streams, 0);

  const handleOpenPayoutModal = () => {
    const suggested = Math.min(50000, walletBalance);
    setWithdrawAmount(String(suggested > 0 ? suggested : 0));
    setWithdrawNetwork(user.momoNetwork);
    setWithdrawPhone(user.momoPhone);
    setWithdrawError('');
    setPayoutModalOpen(true);
  };

  const handleConfirmPayout = async () => {
    const amount = parseInt(withdrawAmount || '0', 10);
    if (!Number.isFinite(amount) || amount < 100 || amount > 500_000) {
      setWithdrawError(
        lang === 'fr'
          ? 'Le retrait Fapshi MoMo doit être compris entre 100 XAF et 500 000 XAF.'
          : 'Fapshi MoMo payout must be between 100 XAF and 500,000 XAF.'
      );
      return;
    }
    if (amount > walletBalance) {
      setWithdrawError(
        lang === 'fr'
          ? `Solde insuffisant. Maximum disponible : ${formatXAF(walletBalance)}.`
          : `Insufficient balance. Max available is ${formatXAF(walletBalance)}.`
      );
      return;
    }
    if (!isValidCameroonPhone(withdrawPhone)) {
      setWithdrawError(t('invalidMomoError'));
      return;
    }

    setWithdrawError('');
    setWithdrawing(true);
    try {
      const res = await api.requestPayout({
        amount,
        network: withdrawNetwork,
        phone: withdrawPhone,
      });
      onPayoutCompleted(res.payout, res.walletBalance);
      setPayoutModalOpen(false);
      showNotice(
        `${formatXAF(amount)} ${lang === 'fr' ? 'envoyés via Fapshi MoMo' : 'disbursed via Fapshi MoMo'} (${res.payout.maskedNumber}).`
      );
    } catch (err) {
      setWithdrawError(err instanceof ApiError ? err.message : 'Fapshi payout failed.');
    } finally {
      setWithdrawing(false);
    }
  };

  const handleSaveWalletSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidCameroonPhone(walletPhoneInput)) {
      showNotice(t('invalidMomoError'));
      return;
    }
    setSavingWallet(true);
    try {
      const res = await api.updateProfile({
        name: walletNameInput.trim() || undefined,
        city: walletCityInput.trim() || undefined,
        bio: walletBioInput.trim(),
        momoPhone: walletPhoneInput,
        momoNetwork: walletNetInput,
      });
      onUserUpdated(res.user);
      setEditingWallet(false);
      showNotice(
        lang === 'fr'
          ? 'Profil artiste et portefeuille MoMo mis à jour.'
          : 'Artist profile & MoMo payout wallet updated.'
      );
    } catch (err) {
      showNotice(err instanceof ApiError ? err.message : 'Could not update MoMo wallet.');
    } finally {
      setSavingWallet(false);
    }
  };

  const handleAudioFileSelected = (file: File | null) => {
    setAudioFile(file);
    if (!file) return;
    // Auto-extract audio duration in browser
    const url = URL.createObjectURL(file);
    const audio = new Audio(url);
    audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const mins = Math.floor(audio.duration / 60);
        const secs = Math.floor(audio.duration % 60);
        setUploadDuration(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
      }
      URL.revokeObjectURL(url);
    });
    audio.addEventListener('error', () => URL.revokeObjectURL(url));
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!uploadTitle.trim()) {
      setUploadError(
        lang === 'fr'
          ? 'Entrez un titre avant de publier.'
          : uploadKind === 'beat'
            ? 'Enter a beat title before publishing.'
            : 'Enter a track title before publishing.'
      );
      return;
    }

    const price =
      uploadKind === 'beat'
        ? parseInt(uploadLeasePrice || '15000', 10)
        : parseInt(uploadSongPrice || '500', 10);

    if (!Number.isFinite(price) || price < 100) {
      setUploadError(
        lang === 'fr'
          ? 'Le prix minimum Fapshi est de 100 XAF.'
          : 'Minimum price is 100 XAF (Fapshi minimum).'
      );
      return;
    }

    if (!rightsHolderName.trim()) {
      setUploadError(
        lang === 'fr'
          ? 'Indiquez le nom légal du titulaire des droits d’auteur.'
          : 'Enter the legal copyright / master rights holder name.'
      );
      return;
    }

    if (!ownershipAttestation) {
      setUploadError(
        lang === 'fr'
          ? 'Vous devez certifier que vous détenez 100 % des droits avant de vendre.'
          : 'You must confirm the legal ownership attestation before submitting.'
      );
      return;
    }

    setUploadError('');
    setUploading(true);
    try {
      const res = await api.uploadTrack({
        kind: uploadKind,
        title: uploadTitle.trim(),
        genre: uploadGenre,
        city: uploadCity.trim() || 'Douala',
        duration: /^\d{2}:\d{2}$/.test(uploadDuration.trim()) ? uploadDuration.trim() : '03:24',
        price,
        bpm: uploadKind === 'beat' ? parseInt(uploadBpm || '116', 10) : undefined,
        musicalKey: uploadKind === 'beat' ? uploadKey.trim() || 'A Minor' : undefined,
        stemsPrice: uploadKind === 'beat' ? parseInt(uploadStemsPrice || '35000', 10) : undefined,
        exclusivePrice:
          uploadKind === 'beat' ? parseInt(uploadExclusivePrice || '120000', 10) : undefined,
        rightsHolderName: rightsHolderName.trim(),
        proofType,
        isrcCode: isrcCode.trim() || undefined,
        attestation: true,
        audioFile,
        coverFile,
        aiCoverBlobId: !coverFile && aiCover ? aiCover.blobId : null,
        voiceTagPosition,
        proofFile,
      });

      onTrackUploaded(res.track);
      setUploadTitle('');
      setAudioFile(null);
      setCoverFile(null);
      setAiCover(null);
      setIsrcCode('');
      setProofFile(null);
      setOwnershipAttestation(false);
      setActiveTab('catalog');
      showNotice(
        res.track.ownershipStatus === 'verified'
          ? lang === 'fr'
            ? 'Titre publié et vérifié pour la vente en direct !'
            : 'Release published & verified for live sales!'
          : lang === 'fr'
            ? 'Titre publié en écoute ! En attente de vérification des droits par l’Admin pour activer les ventes.'
            : 'Release uploaded for streaming! Pending Admin Ownership Authenticity review before sales unlock.'
      );
    } catch (err) {
      setUploadError(err instanceof ApiError ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Top Studio Header — Obsidian Black */}
      <header className="px-4 sm:px-6 py-4 bg-studio-black text-white border-b border-studio-border sticky top-0 z-20">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToDiscover}
              aria-label={t('backToDiscover')}
              className="w-8 h-8 rounded-md hover:bg-studio-elevated text-studio-muted hover:text-white flex items-center justify-center transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-8 h-8 rounded-md bg-studio-red text-white flex items-center justify-center shrink-0">
              <AudioWaveform className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <span className="font-headline text-title-md text-white flex items-center gap-2 truncate">
                <span>{t('studioTitle')}</span>
                <TierBadge tier={user.accountTier} showFree />
              </span>
              <span className="font-label text-label-sm text-studio-muted block truncate">
                {user.name} · {user.city}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenPlans}
              className="hidden sm:inline-flex items-center gap-1 rounded-md bg-amber-400 text-studio-black px-2.5 py-1 font-label text-label-sm hover:bg-amber-300 transition-colors whitespace-nowrap"
            >
              <span>{user.accountTier === 'gold' ? 'Gold Plan' : 'Upgrade Plan'}</span>
            </button>
            <LanguageToggle variant="dark" />
            <button
              type="button"
              onClick={() => setActiveTab('payouts')}
              className="hidden sm:inline-flex items-center gap-1 rounded-md bg-studio-elevated border border-studio-border text-white px-2.5 py-1 font-label text-label-sm whitespace-nowrap"
            >
              <BadgeCheck className="w-3.5 h-3.5 text-studio-red" />
              <span>Fapshi</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              title={lang === 'fr' ? 'Déconnexion' : 'Sign out'}
              className="w-8 h-8 rounded-md bg-studio-elevated border border-studio-border text-studio-muted hover:text-white flex items-center justify-center"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Content */}
      <main className="flex-1 w-full max-w-3xl mx-auto p-4 sm:p-6 pb-24 flex flex-col gap-6">
        {toast && (
          <div className="rounded-md bg-studio-black text-white px-4 py-3 flex items-center gap-2 font-label text-label-sm">
            <CheckCircle2 className="w-4 h-4 text-studio-red shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {activeTab === 'overview' && (
          <>
            {/* MoMo Balance & Instant Withdrawal Card */}
            <article className="rounded-lg bg-studio-black text-white border border-studio-border p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h1 className="font-title text-title-md text-studio-muted">
                  {t('availableMomoBalance')}
                </h1>
                <span className="font-label text-label-sm text-studio-red whitespace-nowrap">
                  Fapshi Payout API · {gwDetails?.env === 'live' ? 'LIVE' : 'SANDBOX'}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <p className="font-display text-display-lg-mobile sm:text-display-lg text-white tabular-nums">
                  {formatXAF(walletBalance)}
                </p>
                <p className="font-mono text-mono-sm text-studio-muted tabular-nums">
                  {user.momoNetwork === 'mtn' ? 'MTN MoMo' : 'Orange Money'} · {user.momoMasked} ·{' '}
                  {t('songsAndBeatsRev')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleOpenPayoutModal}
                  className="w-full sm:w-auto sm:min-w-[210px] inline-flex items-center justify-center gap-2 rounded-md bg-studio-red text-white px-6 py-3 font-label text-label-lg transition-colors duration-150 hover:bg-studio-red-hover"
                >
                  <span>{t('withdrawToMomo')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadKind('beat');
                    setActiveTab('upload');
                  }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-md bg-studio-elevated border border-studio-border text-white px-5 py-3 font-label text-label-sm hover:bg-white hover:text-studio-black transition-colors"
                >
                  <span>{t('uploadBeatBtn')}</span>
                </button>
              </div>
            </article>

            {/* 2-Column Performance Summary */}
            <section
              aria-label="30-day performance"
              className="grid grid-cols-2 gap-3 sm:gap-4 items-stretch"
            >
              <div className="rounded-lg bg-white border border-light-outline-variant p-4 sm:p-5 flex flex-col justify-between gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {t('streams30d')}
                </span>
                <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                  {totalStreams.toLocaleString('en-US')}
                </p>
                <span className="font-label text-label-sm text-studio-red">
                  {studioCatalog.length} {lang === 'fr' ? 'sorties actives' : 'live releases'}
                </span>
              </div>

              <div className="rounded-lg bg-white border border-light-outline-variant p-4 sm:p-5 flex flex-col justify-between gap-1.5">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {t('songAndBeatSales')}
                </span>
                <p className="font-headline text-headline-md text-light-on-surface tabular-nums">
                  {directSalesCount.toLocaleString('en-US')}
                </p>
                <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                  {formatXAF(directSalesRevenue)}
                </span>
              </div>
            </section>

            {/* Top Earning Songs & Beats */}
            <section aria-labelledby="top-tracks-heading" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="top-tracks-heading"
                  className="font-headline text-title-lg text-light-on-surface"
                >
                  {t('topEarningCatalog')}
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('upload')}
                  className="font-label text-label-sm text-studio-red hover:underline whitespace-nowrap"
                >
                  {t('uploadReleaseBtn')}
                </button>
              </div>

              {topEarningItems.length === 0 ? (
                <div className="rounded-lg bg-white border border-light-outline-variant p-6 text-center">
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {lang === 'fr'
                      ? 'Aucun titre publié pour l’instant. Uploadez votre premier son ou beat !'
                      : 'No releases uploaded yet. Upload your first song or beat to start earning 90% via Fapshi MoMo.'}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {topEarningItems.map((track) => {
                    const active = currentTrackId === track.id && isPlaying;
                    return (
                      <div
                        key={track.id}
                        className="rounded-lg bg-white border border-light-outline-variant p-3 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left group"
                        >
                          <div className="relative w-11 h-11 rounded overflow-hidden shrink-0">
                            <CoverArt
                              src={track.cover}
                              alt={`${track.title} cover`}
                              fallbackLabel={track.coverAccent?.label}
                              fallbackFrom={track.coverAccent?.from}
                              fallbackTo={track.coverAccent?.to}
                              className="w-11 h-11 object-cover"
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
                              {track.title}
                            </p>
                            <p className="font-label text-label-sm text-light-on-surface-variant truncate tabular-nums">
                              {track.kind === 'beat' ? t('beatWord') : t('songWord')} ·{' '}
                              {track.streams.toLocaleString('en-US')} {t('playsWord')} · {track.buys}{' '}
                              {track.kind === 'beat' ? t('licensesWord') : t('buysWord')}
                            </p>
                          </div>
                        </button>
                        <span className="font-mono text-mono-sm text-studio-red font-semibold tabular-nums shrink-0">
                          {formatXAF(track.earnings)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Recent MoMo Payouts Ledger */}
            <section aria-labelledby="payouts-heading" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 id="payouts-heading" className="font-headline text-title-lg text-light-on-surface">
                  {t('recentMomoPayouts')}
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('payouts')}
                  className="font-label text-label-sm text-studio-red hover:underline whitespace-nowrap"
                >
                  {lang === 'fr' ? 'Voir Fapshi & retraits' : 'Gateway & full ledger'}
                </button>
              </div>

              <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
                {payouts.length === 0 ? (
                  <div className="p-5 text-center font-body text-body-md text-light-on-surface-variant">
                    {lang === 'fr' ? 'Aucun retrait effectué.' : 'No Fapshi MoMo payouts yet.'}
                  </div>
                ) : (
                  payouts.slice(0, 4).map((p) => (
                    <div key={p.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {p.status === 'Failed' ? (
                          <AlertCircle className="w-5 h-5 text-studio-red shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-5 h-5 text-studio-red shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="font-label text-label-lg text-light-on-surface truncate">
                            {p.network === 'mtn' ? 'MTN MoMo' : 'Orange Money'} · {p.maskedNumber}
                          </p>
                          <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums truncate">
                            {p.dateLabel} · {p.status}
                            {p.fapshiTransId ? ` · ${p.fapshiTransId}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-mono-md text-light-on-surface tabular-nums shrink-0">
                        {formatXAF(p.amount)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </>
        )}

        {activeTab === 'catalog' && (
          <section className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  {t('yourCatalogTitle')}
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {t('catalogSub', { songs: studioSongs.length, beats: studioBeats.length })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className="rounded-md bg-studio-red text-white px-4 py-2 font-label text-label-sm hover:bg-studio-red-hover transition-colors whitespace-nowrap shrink-0"
              >
                {t('uploadShort')}
              </button>
            </div>

            <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
              {studioCatalog.map((track) => {
                const active = currentTrackId === track.id && isPlaying;
                const priceOptions =
                  track.kind === 'beat'
                    ? [10000, 15000, 20000, 25000, 35000]
                    : [300, 500, 750, 1000, 1500];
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
                        <p className="font-title text-title-md text-light-on-surface truncate flex flex-wrap items-center gap-1.5">
                          <span className="truncate">{track.title}</span>
                          {active && <Pause className="w-3.5 h-3.5 text-studio-red fill-current" />}
                          {(track.ownershipStatus || 'verified') === 'verified' ? (
                            <span className="inline-flex items-center gap-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 px-1.5 py-0.5 font-label text-[10px]">
                              <ShieldCheck className="w-3 h-3" />
                              <span>Verified</span>
                            </span>
                          ) : track.ownershipStatus === 'rejected' ? (
                            <span className="inline-flex items-center gap-0.5 rounded bg-red-50 border border-red-200 text-studio-red px-1.5 py-0.5 font-label text-[10px]">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Rejected</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 px-1.5 py-0.5 font-label text-[10px]">
                              <Clock className="w-3 h-3" />
                              <span>Pending Rights</span>
                            </span>
                          )}
                        </p>
                        <p className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                          {track.kind === 'beat' ? `${t('beatWord')} · ${track.bpm} BPM` : track.genreLabel} ·{' '}
                          {track.streams.toLocaleString('en-US')} {t('playsWord')} · {track.buys}{' '}
                          {track.kind === 'beat' ? t('licensesWord') : t('buysWord')}
                          {track.isrcCode ? ` · ISRC ${track.isrcCode}` : ''} ·{' '}
                          Tag: {track.voiceTagPosition === 'both' ? 'Start & End' : track.voiceTagPosition === 'end' ? 'End' : 'Start'}
                        </p>
                        {track.ownershipStatus === 'rejected' && track.rejectionReason && (
                          <p className="font-body text-xs text-studio-red mt-0.5">
                            Rejection reason: {track.rejectionReason}
                          </p>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Price for ${track.title}`}
                        value={priceOptions.includes(track.price) ? track.price : priceOptions[1]}
                        onChange={async (e) => {
                          const nextPrice = Number(e.target.value);
                          try {
                            const res = await api.updateTrack(track.id, { price: nextPrice });
                            onTrackPriceUpdated(res.track);
                            showNotice(
                              lang === 'fr'
                                ? `Tarif mis à jour : ${formatXAF(nextPrice)}.`
                                : `Updated "${track.title}" price to ${formatXAF(nextPrice)}.`
                            );
                          } catch (err) {
                            showNotice(err instanceof ApiError ? err.message : 'Update failed.');
                          }
                        }}
                        className="rounded-md border border-light-outline-variant bg-white px-2.5 py-1.5 font-mono text-mono-sm text-light-on-surface tabular-nums"
                      >
                        {priceOptions.map((val) => (
                          <option key={val} value={val}>
                            {formatXAF(val)}
                          </option>
                        ))}
                      </select>
                      <label
                        title="Upload / replace HD Audio Master (MP3/WAV/FLAC)"
                        className="p-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-studio-red hover:border-studio-red cursor-pointer"
                      >
                        <FileAudio className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const res = await api.uploadTrackAudio(track.id, file);
                              onTrackPriceUpdated(res.track);
                              showNotice(
                                `Saved HD master "${file.name}" for "${track.title}" into database.`
                              );
                            } catch (err) {
                              showNotice(err instanceof ApiError ? err.message : 'Audio upload failed.');
                            }
                          }}
                        />
                      </label>
                      <label
                        title="Upload / replace Cover Art image (JPG/PNG/WEBP)"
                        className="p-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-studio-red hover:border-studio-red cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const res = await api.uploadTrackCover(track.id, file);
                              onTrackPriceUpdated(res.track);
                              showNotice(`Updated cover art for "${track.title}"!`);
                            } catch (err) {
                              showNotice(err instanceof ApiError ? err.message : 'Cover upload failed.');
                            }
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        title="Generate Free AI Cover Art for this release"
                        onClick={() => {
                          setAiCoverTargetTrack(track);
                          setAiCoverModalOpen(true);
                        }}
                        className="p-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-studio-red hover:border-studio-red"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Submit or update Ownership Authenticity proof"
                        onClick={() => {
                          if (proofTrackId === track.id) {
                            setProofTrackId(null);
                          } else {
                            setProofTrackId(track.id);
                            setResubmitHolder(track.rightsHolderName || user.name);
                            setResubmitProofType(track.proofType || 'sonacam_cert');
                            setResubmitIsrc(track.isrcCode || '');
                            setResubmitFile(null);
                          }
                        }}
                        className="p-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-emerald-700 hover:border-emerald-500"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Manage all release details, audio, cover art, pricing, BPM, ISRC & voice tag"
                        onClick={() => setManagingTrack(track)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-studio-black bg-studio-black text-white font-label text-xs hover:bg-studio-red hover:border-studio-red transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                        <span className="hidden sm:inline">Manage</span>
                      </button>
                      <button
                        type="button"
                        title="Delete release"
                        onClick={async () => {
                          if (!window.confirm(`Delete "${track.title}" from your catalog?`)) return;
                          try {
                            await api.deleteTrack(track.id);
                            onTrackDeleted(track.id);
                            showNotice(`Deleted "${track.title}".`);
                          } catch (err) {
                            showNotice(err instanceof ApiError ? err.message : 'Delete failed.');
                          }
                        }}
                        className="p-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-studio-red hover:border-studio-red"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono text-mono-sm text-studio-red font-semibold tabular-nums w-24 text-right">
                        {formatXAF(track.earnings)}
                      </span>
                    </div>
                    {editingTrackId === track.id && (
                      <div className="w-full pt-3 mt-2 border-t border-light-outline-variant flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={editTrackTitle}
                          onChange={(e) => setEditTrackTitle(e.target.value)}
                          placeholder="Track title"
                          className="flex-1 min-w-[160px] rounded border border-light-outline-variant px-2.5 py-1.5 font-body text-xs"
                        />
                        <input
                          type="text"
                          value={editTrackCity}
                          onChange={(e) => setEditTrackCity(e.target.value)}
                          placeholder="City"
                          className="w-28 rounded border border-light-outline-variant px-2.5 py-1.5 font-body text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.updateTrack(track.id, {
                                title: editTrackTitle,
                                city: editTrackCity,
                              });
                              onTrackPriceUpdated(res.track);
                              setEditingTrackId(null);
                              showNotice(`Saved changes to "${res.track.title}".`);
                            } catch (err) {
                              showNotice(err instanceof ApiError ? err.message : 'Save failed.');
                            }
                          }}
                          className="rounded bg-studio-black text-white px-3 py-1.5 font-label text-xs hover:bg-studio-red"
                        >
                          Save
                        </button>
                      </div>
                    )}
                    {proofTrackId === track.id && (
                      <div className="w-full pt-3 mt-2 border-t border-light-outline-variant flex flex-col gap-2.5 bg-light-surface-container-low/70 rounded-md p-3">
                        <p className="font-label text-xs text-light-on-surface flex items-center gap-1.5">
                          <FileCheck2 className="w-4 h-4 text-studio-red" />
                          <span>Submit Ownership Proof for &quot;{track.title}&quot;</span>
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={resubmitHolder}
                            onChange={(e) => setResubmitHolder(e.target.value)}
                            placeholder="Legal Rights Holder Name"
                            className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 font-body text-xs"
                          />
                          <select
                            value={resubmitProofType}
                            onChange={(e) => setResubmitProofType(e.target.value as OwnershipProofType)}
                            className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 font-body text-xs"
                          >
                            <option value="sonacam_cert">SONACAM / SOCILADRA Cert</option>
                            <option value="isrc_distributor">ISRC / Distributor Proof</option>
                            <option value="daw_stems_proof">DAW Project / Stems Proof</option>
                            <option value="split_sheet">Signed Split Sheet</option>
                            <option value="id_declaration">National ID Declaration</option>
                          </select>
                          <input
                            type="text"
                            value={resubmitIsrc}
                            onChange={(e) => setResubmitIsrc(e.target.value)}
                            placeholder="ISRC (optional, e.g. CM-LB1-26-0001)"
                            className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 font-mono text-xs"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 rounded border border-dashed border-light-outline-variant bg-white px-3 py-1.5 font-label text-xs cursor-pointer hover:border-studio-black">
                            <FileCheck2 className="w-3.5 h-3.5 text-studio-red" />
                            <span>{resubmitFile ? resubmitFile.name : 'Attach Proof PDF / Image'}</span>
                            <input
                              type="file"
                              accept=".pdf,image/jpeg,image/png,image/webp"
                              className="hidden"
                              onChange={(e) => setResubmitFile(e.target.files?.[0] || null)}
                            />
                          </label>
                          <button
                            type="button"
                            disabled={submittingProof}
                            onClick={async () => {
                              setSubmittingProof(true);
                              try {
                                const res = await api.submitOwnershipProof(track.id, {
                                  rightsHolderName: resubmitHolder.trim() || user.name,
                                  proofType: resubmitProofType,
                                  isrcCode: resubmitIsrc.trim() || undefined,
                                  proofFile: resubmitFile,
                                });
                                onTrackPriceUpdated(res.track);
                                setProofTrackId(null);
                                showNotice(res.message);
                              } catch (err) {
                                showNotice(err instanceof ApiError ? err.message : 'Proof submission failed.');
                              } finally {
                                setSubmittingProof(false);
                              }
                            }}
                            className="rounded bg-studio-red text-white px-3.5 py-1.5 font-label text-xs hover:bg-studio-red-hover disabled:opacity-60"
                          >
                            {submittingProof ? 'Submitting...' : 'Submit Proof for Review'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {activeTab === 'upload' && (
          <section className="flex flex-col gap-4">
            <div>
              <h1 className="font-headline text-headline-md text-light-on-surface">
                {t('uploadHeading')}
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {t('uploadSub')}
              </p>
            </div>

            {/* Song vs Beat Toggle */}
            <div className="grid grid-cols-2 gap-2 bg-white border border-light-outline-variant p-1 rounded-md">
              <button
                type="button"
                onClick={() => setUploadKind('song')}
                className={`py-2.5 rounded font-label text-label-lg transition-colors ${
                  uploadKind === 'song'
                    ? 'bg-studio-black text-white'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {t('uploadSongTab')}
              </button>
              <button
                type="button"
                onClick={() => setUploadKind('beat')}
                className={`py-2.5 rounded font-label text-label-lg transition-colors ${
                  uploadKind === 'beat'
                    ? 'bg-studio-red text-white'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {t('uploadBeatTab')}
              </button>
            </div>

            <form
              onSubmit={(e) => void handleUploadSubmit(e)}
              className="rounded-lg bg-white border border-light-outline-variant p-5 sm:p-6 flex flex-col gap-4"
            >
              {/* Real Audio & Cover Art File Upload */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low p-3.5 flex items-center gap-3 cursor-pointer hover:border-studio-black transition-colors">
                  <FileAudio className="w-5 h-5 text-studio-red shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-label text-label-sm text-light-on-surface truncate">
                      {audioFile
                        ? audioFile.name
                        : lang === 'fr'
                          ? 'Fichier Audio (MP3 / WAV)'
                          : 'Master Audio (MP3 / WAV)'}
                    </p>
                    <p className="font-body text-[11px] text-light-on-surface-variant">
                      {audioFile
                        ? `${(audioFile.size / (1024 * 1024)).toFixed(2)} MB`
                        : 'Max 50 MB · Streamed & sold lossless'}
                    </p>
                  </div>
                  <input
                    type="file"
                    accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg"
                    className="hidden"
                    onChange={(e) => handleAudioFileSelected(e.target.files?.[0] || null)}
                  />
                </label>

                <div className="rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center gap-3">
                    {aiCover && !coverFile ? (
                      <img
                        src={aiCover.coverUrl}
                        alt="AI Cover preview"
                        className="w-11 h-11 rounded object-cover border border-light-outline-variant shrink-0"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-studio-red shrink-0" />
                    )}
                    <label className="min-w-0 flex-1 cursor-pointer">
                      <p className="font-label text-label-sm text-light-on-surface truncate">
                        {coverFile
                          ? coverFile.name
                          : aiCover
                            ? 'AI Cover Art Selected (Free)'
                            : lang === 'fr'
                              ? 'Pochette — Optionnel (JPG / PNG)'
                              : 'Cover Art — Optional (JPG / PNG)'}
                      </p>
                      <p className="font-body text-[11px] text-light-on-surface-variant">
                        {coverFile
                          ? `${Math.round(coverFile.size / 1024)} KB · Custom upload`
                          : aiCover
                            ? `1000×1000 · ${aiCover.provider}`
                            : 'Upload your own OR create free with AI'}
                      </p>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          setCoverFile(f);
                          if (f) setAiCover(null);
                        }}
                      />
                    </label>
                    {(coverFile || aiCover) && (
                      <button
                        type="button"
                        onClick={() => {
                          setCoverFile(null);
                          setAiCover(null);
                        }}
                        className="text-xs font-label text-light-on-surface-variant hover:text-studio-red shrink-0"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setAiCoverTargetTrack(null);
                      setAiCoverModalOpen(true);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded bg-studio-black text-white px-3 py-1.5 font-label text-xs hover:bg-studio-red transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {aiCover
                        ? 'Customize / Regenerate Free AI Cover'
                        : 'Create Free Cover Art with AI (Optional)'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="upload-title"
                  className="font-label text-label-sm text-light-on-surface-variant"
                >
                  {uploadKind === 'beat' ? t('beatTitleLabel') : t('songTitleLabel')}
                </label>
                <input
                  id="upload-title"
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => {
                    setUploadTitle(e.target.value);
                    if (uploadError) setUploadError('');
                  }}
                  placeholder={
                    uploadKind === 'beat'
                      ? 'e.g. Bonapriso Bounce (Afropop × Makossa Beat)'
                      : 'e.g. Douala Midnight'
                  }
                  className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-studio-black outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="upload-genre"
                    className="font-label text-label-sm text-light-on-surface-variant"
                  >
                    {t('genreLabel')}
                  </label>
                  <select
                    id="upload-genre"
                    value={uploadGenre}
                    onChange={(e) => setUploadGenre(e.target.value as Genre)}
                    className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-body text-body-md text-light-on-surface"
                  >
                    <option value="afropop">Afropop / Afrobeats</option>
                    <option value="hiphop">Hip-Hop / Rap</option>
                    <option value="makossa">Makossa</option>
                    <option value="bikutsi">Bikutsi</option>
                    <option value="mbole">Mbole</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="upload-city"
                    className="font-label text-label-sm text-light-on-surface-variant"
                  >
                    {t('cityLabel')}
                  </label>
                  <input
                    id="upload-city"
                    type="text"
                    value={uploadCity}
                    onChange={(e) => setUploadCity(e.target.value)}
                    placeholder="Douala"
                    className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-body text-body-md text-light-on-surface"
                  />
                </div>
              </div>

              {uploadKind === 'beat' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="upload-bpm" className="font-label text-label-sm text-light-on-surface-variant">
                        BPM
                      </label>
                      <input
                        id="upload-bpm"
                        type="number"
                        min={70}
                        max={180}
                        value={uploadBpm}
                        onChange={(e) => setUploadBpm(e.target.value)}
                        className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="upload-key" className="font-label text-label-sm text-light-on-surface-variant">
                        {t('musicalKeyLabel')}
                      </label>
                      <input
                        id="upload-key"
                        type="text"
                        value={uploadKey}
                        onChange={(e) => setUploadKey(e.target.value)}
                        placeholder="A Minor"
                        className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="upload-duration" className="font-label text-label-sm text-light-on-surface-variant">
                        {t('durationLabel')}
                      </label>
                      <input
                        id="upload-duration"
                        type="text"
                        value={uploadDuration}
                        onChange={(e) => setUploadDuration(e.target.value)}
                        className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="upload-lease" className="font-label text-label-sm text-light-on-surface-variant">
                        {t('mp3LeaseLabel')}
                      </label>
                      <input
                        id="upload-lease"
                        type="number"
                        min={1000}
                        step={500}
                        value={uploadLeasePrice}
                        onChange={(e) => setUploadLeasePrice(e.target.value)}
                        className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="upload-stems" className="font-label text-label-sm text-light-on-surface-variant">
                        {t('wavStemsLabel')}
                      </label>
                      <input
                        id="upload-stems"
                        type="number"
                        min={2000}
                        step={1000}
                        value={uploadStemsPrice}
                        onChange={(e) => setUploadStemsPrice(e.target.value)}
                        className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="upload-exclusive" className="font-label text-label-sm text-light-on-surface-variant">
                        {t('exclusiveLabel')}
                      </label>
                      <input
                        id="upload-exclusive"
                        type="number"
                        min={10000}
                        step={5000}
                        value={uploadExclusivePrice}
                        onChange={(e) => setUploadExclusivePrice(e.target.value)}
                        className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="upload-duration" className="font-label text-label-sm text-light-on-surface-variant">
                      {t('durationLabel')}
                    </label>
                    <input
                      id="upload-duration"
                      type="text"
                      value={uploadDuration}
                      onChange={(e) => setUploadDuration(e.target.value)}
                      className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="upload-price" className="font-label text-label-sm text-light-on-surface-variant">
                      {t('trackPriceLabel')}
                    </label>
                    <input
                      id="upload-price"
                      type="number"
                      min={100}
                      step={50}
                      value={uploadSongPrice}
                      onChange={(e) => setUploadSongPrice(e.target.value)}
                      className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums"
                    />
                  </div>
                </div>
              )}

              {/* Lungobay Platform Voice Tag Placement (Applied to All Uploads) */}
              <div className="rounded-lg bg-studio-black text-white border border-studio-border p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-studio-red shrink-0" />
                    <h3 className="font-title text-sm text-white">
                      Lungobay Platform Voice Tag (Required on All Uploads)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => audioEngine.previewVoiceTag()}
                    className="inline-flex items-center gap-1 rounded bg-studio-elevated border border-studio-border px-2.5 py-1 font-label text-xs text-white hover:border-studio-red"
                  >
                    <Play className="w-3 h-3 fill-current text-studio-red" />
                    <span>Preview Tag</span>
                  </button>
                </div>
                <p className="font-body text-xs text-studio-muted">
                  Every song, beat, or project uploaded on Lungobay automatically carries our official &quot;Lungobay&quot; voice tag on streaming previews. Choose where it plays:
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'start' as VoiceTagPosition, label: 'Start of Track' },
                    { id: 'end' as VoiceTagPosition, label: 'End of Track' },
                    { id: 'both' as VoiceTagPosition, label: 'Start & End' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVoiceTagPosition(opt.id)}
                      className={`rounded-md py-2 px-2.5 font-label text-xs transition-colors ${
                        voiceTagPosition === opt.id
                          ? 'bg-studio-red text-white'
                          : 'bg-studio-elevated border border-studio-border text-studio-muted hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ownership & Authenticity Proof Section (Required Before Selling) */}
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col gap-3">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-studio-red shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-title text-title-md text-light-on-surface">
                      {lang === 'fr'
                        ? 'Authenticité & Preuve de Propriété (Obligatoire avant vente)'
                        : 'Ownership Authenticity & Copyright Proof (Required Before Selling)'}
                    </h3>
                    <p className="font-body text-xs text-light-on-surface-variant mt-0.5">
                      {lang === 'fr'
                        ? 'Chaque fichier audio est protégé par empreinte SHA-256 anti-vol. Les ventes s’activent dès que l’Admin vérifie votre preuve.'
                        : 'Every uploaded master is SHA-256 fingerprinted to block stolen re-uploads. Buyers can purchase once Admin verifies your ownership proof.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="upload-rights-holder" className="font-label text-xs text-light-on-surface-variant">
                      Legal Rights Holder / Label Name *
                    </label>
                    <input
                      id="upload-rights-holder"
                      type="text"
                      value={rightsHolderName}
                      onChange={(e) => setRightsHolderName(e.target.value)}
                      placeholder="e.g. Kezzy Westbeatz / Bamenda"
                      className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-body text-sm"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="upload-proof-type" className="font-label text-xs text-light-on-surface-variant">
                      Authenticity Proof Type *
                    </label>
                    <select
                      id="upload-proof-type"
                      value={proofType}
                      onChange={(e) => setProofType(e.target.value as OwnershipProofType)}
                      className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-body text-sm"
                    >
                      <option value="sonacam_cert">SONACAM / SOCILADRA Certificate</option>
                      <option value="isrc_distributor">ISRC / Distributor Dashboard Proof</option>
                      <option value="daw_stems_proof">Original DAW Project &amp; Stems Proof</option>
                      <option value="split_sheet">Signed Producer Split Sheet</option>
                      <option value="id_declaration">Cameroon ID + Sworn Ownership Declaration</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="upload-isrc" className="font-label text-xs text-light-on-surface-variant">
                      ISRC Code (optional)
                    </label>
                    <input
                      id="upload-isrc"
                      type="text"
                      value={isrcCode}
                      onChange={(e) => setIsrcCode(e.target.value)}
                      placeholder="e.g. CM-LB1-26-0102"
                      className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-xs text-light-on-surface-variant">
                      Proof Document (PDF / JPG / PNG)
                    </span>
                    <label className="rounded-md border border-dashed border-light-outline-variant bg-white px-3 py-2 flex items-center gap-2 cursor-pointer hover:border-studio-black">
                      <FileCheck2 className="w-4 h-4 text-studio-red shrink-0" />
                      <span className="font-body text-xs text-light-on-surface truncate">
                        {proofFile ? proofFile.name : 'Upload SONACAM / DAW / Split Sheet proof'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ownershipAttestation}
                    onChange={(e) => {
                      setOwnershipAttestation(e.target.checked);
                      if (uploadError) setUploadError('');
                    }}
                    className="mt-1 accent-studio-red w-4 h-4 shrink-0"
                  />
                  <span className="font-body text-xs text-light-on-surface leading-relaxed">
                    I legally attest that I own 100% of the master and publishing rights (or hold cleared splits) for this{' '}
                    {uploadKind === 'beat' ? 'beat' : 'song'}, and I authorize Lungobay to verify its SHA-256 audio fingerprint and copyright documentation before unlocking commercial sales.
                  </span>
                </label>

                <p className="font-mono text-[11px] text-light-on-surface-variant flex items-center gap-1.5">
                  <Fingerprint className="w-3.5 h-3.5 text-studio-red shrink-0" />
                  <span>Auto-checked against existing Lungobay SHA-256 master fingerprints on upload.</span>
                </p>
              </div>

              {uploadError && <p className="font-body text-xs text-studio-red">{uploadError}</p>}

              {(() => {
                const rawUnit = Math.max(
                  0,
                  Number(uploadKind === 'beat' ? uploadLeasePrice : uploadSongPrice) || 0
                );
                const fPct = feeConfig?.fapshiCollectionFeePct ?? 3;
                const pPct =
                  uploadKind === 'beat'
                    ? (feeConfig?.beatPlatformProfitPct ?? 12)
                    : (feeConfig?.songPlatformProfitPct ?? 7);
                const fFee = Math.round((rawUnit * fPct) / 100);
                const pFee = Math.round((rawUnit * pPct) / 100);
                const net = Math.max(0, rawUnit - fFee - pFee);
                return (
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Net creator earnings per {uploadKind === 'beat' ? 'MP3 lease' : 'sale'} (after{' '}
                    {fPct}% Fapshi + {pPct}% platform fee):{' '}
                    <strong className="font-mono text-studio-red tabular-nums">{formatXAF(net)}</strong>
                  </p>
                );
              })()}

              <button
                type="submit"
                disabled={uploading}
                className="w-full sm:w-auto sm:self-start rounded-md bg-studio-red text-white px-6 py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                {uploading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {uploading
                    ? lang === 'fr'
                      ? 'Publication...'
                      : 'Publishing...'
                    : uploadKind === 'beat'
                      ? t('publishBeat')
                      : t('publishSong')}
                </span>
              </button>
            </form>
          </section>
        )}

        {activeTab === 'payouts' && (
          <section className="flex flex-col gap-4">
            <div className="rounded-lg bg-studio-black text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-label text-label-sm text-studio-muted">
                  {t('availableMomoBalance')}
                </p>
                <p className="font-display text-display-lg-mobile text-white tabular-nums mt-0.5">
                  {formatXAF(walletBalance)}
                </p>
                <p className="font-mono text-mono-sm text-studio-muted mt-1">
                  {user.momoNetwork === 'mtn' ? 'MTN MoMo' : 'Orange Money'} · {user.momoMasked}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportFinanceCsv}
                  className="inline-flex items-center gap-1.5 rounded-md bg-studio-elevated border border-studio-border text-white px-3.5 py-3 font-label text-label-sm hover:border-studio-red transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingWallet((v) => !v)}
                  className="rounded-md bg-studio-elevated border border-studio-border text-white px-4 py-3 font-label text-label-sm hover:bg-white hover:text-studio-black transition-colors"
                >
                  {lang === 'fr' ? 'Modifier MoMo' : 'Edit Wallet'}
                </button>
                <button
                  type="button"
                  onClick={handleOpenPayoutModal}
                  className="rounded-md bg-studio-red text-white px-6 py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors whitespace-nowrap"
                >
                  {t('withdrawToMomo')}
                </button>
              </div>
            </div>

            {/* 4-Card Creator Finance Analytics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg bg-white border border-light-outline-variant p-3.5">
                <span className="font-label text-[11px] text-light-on-surface-variant flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Total Net Earned</span>
                </span>
                <p className="font-headline text-title-lg text-light-on-surface tabular-nums mt-1">
                  {formatXAF(financeSummary?.netEarnedXaf ?? directSalesRevenue)}
                </p>
              </div>
              <div className="rounded-lg bg-white border border-light-outline-variant p-3.5">
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Withdrawn to MoMo
                </span>
                <p className="font-headline text-title-lg text-light-on-surface tabular-nums mt-1">
                  {formatXAF(
                    financeSummary?.withdrawnNetXaf ??
                      payouts
                        .filter((p) => p.status === 'Settled')
                        .reduce((s, p) => s + p.netAmount, 0)
                  )}
                </p>
              </div>
              <div className="rounded-lg bg-white border border-light-outline-variant p-3.5">
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Fapshi &amp; Platform Fees
                </span>
                <p className="font-headline text-title-lg text-light-on-surface-variant tabular-nums mt-1">
                  {formatXAF(
                    (financeSummary?.fapshiFeesXaf ?? 0) +
                      (financeSummary?.platformFeesXaf ?? 0) +
                      (financeSummary?.withdrawalFeesXaf ?? 0)
                  )}
                </p>
              </div>
              <div className="rounded-lg bg-white border border-light-outline-variant p-3.5">
                <span className="font-label text-[11px] text-light-on-surface-variant">
                  Confirmed Orders
                </span>
                <p className="font-headline text-title-lg text-studio-red tabular-nums mt-1">
                  {directSalesCount.toLocaleString('en-US')}
                </p>
              </div>
            </div>

            {editingWallet && (
              <form
                onSubmit={(e) => void handleSaveWalletSettings(e)}
                className="rounded-lg bg-white border border-light-outline-variant p-4 flex flex-col gap-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-label-sm text-light-on-surface-variant">
                      Artist / Studio Name
                    </label>
                    <input
                      type="text"
                      value={walletNameInput}
                      onChange={(e) => setWalletNameInput(e.target.value)}
                      className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-body text-sm"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-label-sm text-light-on-surface-variant">
                      City
                    </label>
                    <input
                      type="text"
                      value={walletCityInput}
                      onChange={(e) => setWalletCityInput(e.target.value)}
                      className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-body text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-light-on-surface-variant">
                    Artist Bio
                  </label>
                  <input
                    type="text"
                    value={walletBioInput}
                    onChange={(e) => setWalletBioInput(e.target.value)}
                    className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-body text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-label-sm text-light-on-surface-variant">
                      MoMo Network
                    </label>
                    <select
                      value={walletNetInput}
                      onChange={(e) => setWalletNetInput(e.target.value as MoMoNetwork)}
                      className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-label text-label-sm"
                    >
                      <option value="mtn">MTN MoMo</option>
                      <option value="orange">Orange Money</option>
                    </select>
                  </div>
                  <div className="flex-1 min-w-[180px] flex flex-col gap-1">
                    <label className="font-label text-label-sm text-light-on-surface-variant">
                      Cameroon MoMo Number
                    </label>
                    <input
                      type="tel"
                      value={walletPhoneInput}
                      onChange={(e) => setWalletPhoneInput(e.target.value)}
                      placeholder="677412890"
                      className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-mono text-mono-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingWallet}
                    className="rounded-md bg-studio-black text-white px-4 py-2 font-label text-label-sm hover:bg-studio-red transition-colors"
                  >
                    {savingWallet ? 'Saving...' : 'Save Profile & Wallet'}
                  </button>
                </div>
              </form>
            )}

            {/* Fapshi Gateway Live Diagnostic Card */}
            {gwDetails && (
              <div className="rounded-lg bg-white border border-light-outline-variant p-4 sm:p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-studio-red" />
                    <h3 className="font-title text-title-md text-light-on-surface">
                      Fapshi MoMo Gateway Status
                    </h3>
                  </div>
                  <span className="font-mono text-xs uppercase px-2 py-0.5 rounded bg-studio-black text-white">
                    {gwDetails.env}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3">
                    <p className="font-label text-light-on-surface-variant">Collection Service</p>
                    <p className="font-mono text-light-on-surface mt-0.5">
                      {gwDetails.collectionConfigured
                        ? `Connected (${gwDetails.collectionApiUserMasked})`
                        : 'Not configured in .env'}
                    </p>
                    {gwDetails.balances?.collection !== null &&
                      gwDetails.balances?.collection !== undefined && (
                        <p className="font-mono text-studio-red mt-1">
                          Fapshi Balance: {formatXAF(gwDetails.balances.collection)}
                        </p>
                      )}
                  </div>
                  <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3">
                    <p className="font-label text-light-on-surface-variant">Payout Service</p>
                    <p className="font-mono text-light-on-surface mt-0.5">
                      {gwDetails.payoutConfigured
                        ? `Connected (${gwDetails.payoutApiUserMasked})`
                        : 'Not configured in .env'}
                    </p>
                    {gwDetails.balances?.payout !== null &&
                      gwDetails.balances?.payout !== undefined && (
                        <p className="font-mono text-studio-red mt-1">
                          Fapshi Payout Balance: {formatXAF(gwDetails.balances.payout)}
                        </p>
                      )}
                  </div>
                </div>
                <div className="font-mono text-[11px] text-light-on-surface-variant break-all">
                  Webhook URL: <span className="text-light-on-surface">{gwDetails.webhookUrl}</span>
                </div>
              </div>
            )}

            {/* Incoming Royalties & Direct Sales Statement */}
            <div className="flex items-center justify-between pt-2">
              <h2 className="font-headline text-title-lg text-light-on-surface flex items-center gap-2">
                <Receipt className="w-5 h-5 text-studio-red" />
                <span>Incoming Sales &amp; Royalty Statement ({recentSales.length})</span>
              </h2>
            </div>
            <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
              {recentSales.length === 0 ? (
                <div className="p-5 text-center font-body text-sm text-light-on-surface-variant">
                  Confirmed Fapshi Mobile Money song, beat &amp; show ticket sales appear here automatically in real time.
                </div>
              ) : (
                recentSales.map((s) => (
                  <div key={s.id} className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-label text-sm text-light-on-surface truncate">
                        {s.title}{' '}
                        <span className="font-mono text-[10px] uppercase text-light-on-surface-variant">
                          ({s.itemType})
                        </span>
                      </p>
                      <p className="font-mono text-[11px] text-light-on-surface-variant truncate">
                        {s.purchasedAt} · Gross {formatXAF(s.amount)} · Fees{' '}
                        {formatXAF((s.fapshiFee || 0) + (s.platformFee || 0))}
                        {s.fapshiTransId ? ` · ${s.fapshiTransId}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold text-emerald-700 shrink-0 tabular-nums">
                      +{formatXAF(s.artistShare)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                {t('payoutLedger')}
              </h2>
              <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                {t('settlementsZeroFee', { count: payouts.length })}
              </span>
            </div>

            <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
              {payouts.length === 0 ? (
                <div className="p-6 text-center font-body text-body-md text-light-on-surface-variant">
                  {lang === 'fr' ? 'Aucun retrait enregistré.' : 'No Fapshi payouts recorded yet.'}
                </div>
              ) : (
                payouts.map((p) => (
                  <div key={p.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {p.status === 'Failed' ? (
                        <AlertCircle className="w-5 h-5 text-studio-red shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-5 h-5 text-studio-red shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-label text-label-lg text-light-on-surface truncate">
                          {p.network === 'mtn' ? 'MTN MoMo' : 'Orange Money'} · {p.maskedNumber}
                        </p>
                        <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums truncate">
                          {p.dateLabel} · {p.status}
                          {p.fapshiTransId ? ` · ${p.fapshiTransId}` : ''}
                        </p>
                        {p.failureReason && (
                          <p className="font-body text-xs text-studio-red mt-0.5">{p.failureReason}</p>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono text-mono-md text-light-on-surface tabular-nums block">
                        {formatXAF(p.netAmount)}
                      </span>
                      <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                        Gross {formatXAF(p.amount)} · Fees {formatXAF(p.fapshiFee + p.momoFee + p.platformFee)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}
      </main>

      {/* Sticky Bottom Studio Navigation */}
      <nav
        aria-label="Creator Studio navigation"
        className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-light-outline-variant"
      >
        <div className="max-w-3xl mx-auto px-4 py-2 grid grid-cols-4 gap-1">
          {[
            { id: 'overview' as StudioTab, label: t('tabOverview'), icon: LayoutDashboard },
            { id: 'catalog' as StudioTab, label: t('tabCatalog'), icon: Disc3 },
            { id: 'upload' as StudioTab, label: t('tabUpload'), icon: CloudUpload },
            { id: 'payouts' as StudioTab, label: lang === 'fr' ? 'Finances' : 'Finance', icon: Banknote },
          ].map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center gap-1 py-1 rounded-md transition-colors ${
                  active
                    ? 'text-studio-red'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                <Icon className="w-[21px] h-[21px]" />
                <span className="font-label text-label-sm">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Full Streaming Release Manager Modal (Audio, Cover Art, Metadata, Pricing, ISRC, Voice Tag) */}
      <EditReleaseModal
        track={managingTrack}
        onClose={() => setManagingTrack(null)}
        onSaved={(updated) => {
          onTrackPriceUpdated(updated);
          setManagingTrack(updated);
        }}
        onOpenAiCoverForTrack={(tr) => {
          setAiCoverTargetTrack(tr);
          setAiCoverModalOpen(true);
        }}
      />

      {/* Free Optional AI Cover Art Studio Modal (DistroKid-style) */}
      <AiCoverStudioModal
        open={aiCoverModalOpen}
        defaultTitle={aiCoverTargetTrack ? aiCoverTargetTrack.title : uploadTitle || 'New Release'}
        defaultArtist={aiCoverTargetTrack ? aiCoverTargetTrack.artist : user.name}
        defaultGenre={aiCoverTargetTrack ? aiCoverTargetTrack.genreLabel : uploadGenre}
        defaultCity={aiCoverTargetTrack ? aiCoverTargetTrack.city : uploadCity || user.city}
        onClose={() => {
          setAiCoverModalOpen(false);
          setAiCoverTargetTrack(null);
        }}
        onSelectCover={async (generated) => {
          if (aiCoverTargetTrack) {
            try {
              const res = await api.applyAiCoverToTrack(aiCoverTargetTrack.id, generated.blobId);
              onTrackPriceUpdated(res.track);
              showNotice(`Applied free AI cover art to "${res.track.title}".`);
            } catch (err) {
              showNotice(err instanceof ApiError ? err.message : 'Could not update track cover.');
            }
          } else {
            setCoverFile(null);
            setAiCover(generated);
            showNotice('Free AI Cover Art attached! Ready to publish.');
          }
        }}
      />

      {/* Real Fapshi MoMo Payout Sheet */}
      {payoutModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payout-sheet-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !withdrawing) setPayoutModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-t-xl sm:rounded-lg bg-white border border-light-outline-variant p-6 flex flex-col gap-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 id="payout-sheet-title" className="font-headline text-title-lg text-light-on-surface">
                  {t('withdrawToMomo')}
                </h3>
                <p className="font-mono text-[11px] text-light-on-surface-variant">
                  Fapshi POST /payout · 100 – 500,000 XAF
                </p>
              </div>
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => !withdrawing && setPayoutModalOpen(false)}
                className="w-8 h-8 rounded-md hover:bg-light-surface-container-low flex items-center justify-center text-light-on-surface-variant"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {t('momoWalletNetwork')}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setWithdrawNetwork('mtn')}
                  className={`rounded-md px-3 py-2 font-label text-label-sm transition-colors ${
                    withdrawNetwork === 'mtn'
                      ? 'bg-studio-black text-white'
                      : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface'
                  }`}
                >
                  MTN MoMo
                </button>
                <button
                  type="button"
                  onClick={() => setWithdrawNetwork('orange')}
                  className={`rounded-md px-3 py-2 font-label text-label-sm transition-colors ${
                    withdrawNetwork === 'orange'
                      ? 'bg-studio-black text-white'
                      : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface'
                  }`}
                >
                  Orange Money
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="withdraw-phone"
                className="font-label text-label-sm text-light-on-surface-variant"
              >
                {t('cameroonMomoNumber')}
              </label>
              <input
                id="withdraw-phone"
                type="tel"
                value={withdrawPhone}
                onChange={(e) => {
                  setWithdrawPhone(e.target.value);
                  if (withdrawError) setWithdrawError('');
                }}
                placeholder="677412890"
                className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums focus:border-studio-black outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="withdraw-amount"
                  className="font-label text-label-sm text-light-on-surface-variant"
                >
                  {t('amountXaf')}
                </label>
                <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {t('availLabel')} {formatXAF(walletBalance)}
                </span>
              </div>
              <input
                id="withdraw-amount"
                type="number"
                min={100}
                max={500000}
                value={withdrawAmount}
                onChange={(e) => {
                  setWithdrawAmount(e.target.value);
                  if (withdrawError) setWithdrawError('');
                }}
                className="rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-mono text-mono-md text-light-on-surface tabular-nums focus:border-studio-black outline-none"
              />
              <div className="flex items-center gap-2 pt-1">
                {[10000, 50000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setWithdrawAmount(String(Math.min(preset, walletBalance)));
                      setWithdrawError('');
                    }}
                    className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-1 font-mono text-mono-sm text-light-on-surface hover:bg-studio-black hover:text-white tabular-nums transition-colors"
                  >
                    {preset.toLocaleString('en-US')}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setWithdrawAmount(String(Math.min(500000, walletBalance)));
                    setWithdrawError('');
                  }}
                  className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-3 py-1 font-label text-label-sm text-light-on-surface hover:bg-studio-black hover:text-white transition-colors"
                >
                  Max
                </button>
              </div>
              {withdrawError && (
                <p className="font-body text-xs text-studio-red mt-1">{withdrawError}</p>
              )}
            </div>

            {/* Live Fapshi + MTN/Orange MoMo Withdrawal Fee Calculator */}
            {(() => {
              const reqAmt = Math.max(0, parseInt(withdrawAmount || '0', 10) || 0);
              const fPct = feeConfig?.fapshiPayoutFeePct ?? 0;
              const mPct =
                withdrawNetwork === 'orange'
                  ? (feeConfig?.orangeMomoFeePct ?? 1.5)
                  : (feeConfig?.mtnMomoFeePct ?? 1.5);
              const pPct = feeConfig?.platformPayoutFeePct ?? 0;
              const fFee = Math.round((reqAmt * fPct) / 100);
              const mFee = Math.round((reqAmt * mPct) / 100);
              const pFee = Math.round((reqAmt * pPct) / 100);
              const netSent = Math.max(0, reqAmt - fFee - mFee - pFee);
              return (
                <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3.5 flex flex-col gap-1.5 font-mono text-xs">
                  <div className="flex justify-between text-light-on-surface-variant">
                    <span>Requested Withdrawal</span>
                    <span>{formatXAF(reqAmt)}</span>
                  </div>
                  <div className="flex justify-between text-light-on-surface-variant">
                    <span>Fapshi Payout Fee ({fPct}%)</span>
                    <span>-{formatXAF(fFee)}</span>
                  </div>
                  <div className="flex justify-between text-light-on-surface-variant">
                    <span>
                      {withdrawNetwork === 'mtn' ? 'MTN MoMo' : 'Orange Money'} Fee ({mPct}%)
                    </span>
                    <span>-{formatXAF(mFee)}</span>
                  </div>
                  {pPct > 0 && (
                    <div className="flex justify-between text-light-on-surface-variant">
                      <span>Platform Fee ({pPct}%)</span>
                      <span>-{formatXAF(pFee)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-light-on-surface font-semibold pt-1.5 border-t border-light-outline-variant text-sm">
                    <span>Net Received on Phone</span>
                    <span className="text-studio-red">{formatXAF(netSent)}</span>
                  </div>
                </div>
              );
            })()}

            <button
              type="button"
              disabled={withdrawing}
              onClick={() => void handleConfirmPayout()}
              className="w-full rounded-md bg-studio-red text-white px-6 py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {withdrawing && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {withdrawing
                  ? lang === 'fr'
                    ? 'Envoi via Fapshi...'
                    : 'Disbursing via Fapshi...'
                  : t('sendInstantPayout')}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
