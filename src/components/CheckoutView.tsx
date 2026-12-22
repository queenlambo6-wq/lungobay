import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  AudioWaveform,
  Lock,
  CheckCircle2,
  BadgeCheck,
  Play,
  Pause,
  ArrowRight,
  ExternalLink,
  Loader2,
  RefreshCw,
  AlertCircle,
  Smartphone,
  Download,
  Mail,
  FileText,
} from 'lucide-react';
import {
  AuthUser,
  FapshiGatewayStatus,
  PaymentMethod,
  PlatformFeeConfig,
  PurchaseRecord,
  ReleaseEP,
  Track,
} from '../types';
import { ASSETS, formatXAF } from '../data/catalog';
import { CoverArt } from './CoverArt';
import { LanguageToggle, useI18n } from '../i18n';
import { api, ApiError } from '../api/client';
import { formatPaymentMethodLabel, isValidCameroonPhone } from '../utils/payment';
import { downloadPurchaseReceipt, downloadTrackWav } from '../utils/audioEngine';

interface CheckoutViewProps {
  ep: ReleaseEP;
  tracks: Track[];
  user: AuthUser | null;
  fapshiStatus: FapshiGatewayStatus | null;
  feeConfig: PlatformFeeConfig | null;
  initialOption: 'ep' | 'single';
  currentTrackId: string;
  isPlaying: boolean;
  onPlayTrack: (track: Track) => void;
  onBack: () => void;
  onPurchaseSettled: (purchase: PurchaseRecord) => void;
  onGoToLibrary: () => void;
}

export function CheckoutView({
  ep,
  tracks,
  user,
  fapshiStatus,
  feeConfig,
  initialOption,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onBack,
  onPurchaseSettled,
  onGoToLibrary,
}: CheckoutViewProps) {
  const { t, lang } = useI18n();
  const [option, setOption] = useState<'ep' | 'single'>(initialOption);
  const [method, setMethod] = useState<PaymentMethod>('mtn');
  const [phone, setPhone] = useState(
    fapshiStatus?.env === 'sandbox' ? '670000000' : user?.momoPhone || '+237 677 412 890'
  );
  const [email, setEmail] = useState(user?.email || '');
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState<'idle' | 'submitting' | 'awaiting' | 'success'>('idle');
  const [pendingTxId, setPendingTxId] = useState<string | null>(null);
  const [fapshiTransId, setFapshiTransId] = useState<string | null>(null);
  const [hostedUrl, setHostedUrl] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<string>('CREATED');
  const [settledPurchase, setSettledPurchase] = useState<PurchaseRecord | null>(null);
  const [checking, setChecking] = useState(false);
  const [deliveryEmail, setDeliveryEmail] = useState(user?.email || '');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailNotice, setEmailNotice] = useState('');

  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    stopPolling();
    setOption(initialOption);
    setStatus('idle');
    setError('');
    setErrorCode(undefined);
    setPendingTxId(null);
    setFapshiTransId(null);
    setHostedUrl(null);
    setSettledPurchase(null);
  }, [initialOption, ep.id]);

  useEffect(() => () => stopPolling(), []);

  const epTracks = ep.trackIds
    .map((id) => tracks.find((tr) => tr.id === id))
    .filter((tr): tr is Track => Boolean(tr));

  const visibleTracks = option === 'ep' ? epTracks : epTracks.slice(0, 1);
  const totalAmount = option === 'ep' ? ep.epPrice : ep.singlePrice;
  const fapshiPct = feeConfig?.fapshiCollectionFeePct ?? 3.0;
  const platformPct = feeConfig?.songPlatformProfitPct ?? 7.0;
  const fapshiFee = Math.round((totalAmount * fapshiPct) / 100);
  const platformFee = Math.round((totalAmount * platformPct) / 100);
  const artistShare = Math.max(0, totalAmount - fapshiFee - platformFee);

  const handleSendToEmail = async () => {
    if (!settledPurchase) return;
    const target = deliveryEmail.trim() || email.trim();
    if (!target || !target.includes('@')) {
      setEmailNotice(lang === 'fr' ? 'Entrez une adresse email valide.' : 'Enter a valid email address.');
      return;
    }
    setSendingEmail(true);
    setEmailNotice('');
    try {
      const res = await api.sendPurchaseEmail(settledPurchase.id, target);
      setEmailNotice(res.message);
    } catch (err) {
      setEmailNotice(err instanceof ApiError ? err.message : 'Email delivery failed.');
    } finally {
      setSendingEmail(false);
    }
  };

  const checkStatusOnce = async (txId: string) => {
    setChecking(true);
    try {
      const res = await api.getPaymentStatus(txId);
      setLiveStatus(res.status);
      if (res.status === 'SUCCESSFUL' && res.purchase) {
        stopPolling();
        setSettledPurchase(res.purchase);
        onPurchaseSettled(res.purchase);
        setStatus('success');
      } else if (res.status === 'FAILED' || res.status === 'EXPIRED') {
        stopPolling();
        setStatus('idle');
        setError(
          res.failureReason ||
            (lang === 'fr'
              ? 'Paiement refusé ou expiré sur Fapshi.'
              : 'Payment failed or expired on Fapshi.')
        );
      }
    } catch {
      // ignore transient network errors while polling
    } finally {
      setChecking(false);
    }
  };

  const startPolling = (txId: string) => {
    stopPolling();
    pollRef.current = window.setInterval(() => {
      void checkStatusOnce(txId);
    }, 3000);
  };

  const handlePay = async () => {
    setError('');
    setErrorCode(undefined);

    const itemType = option === 'ep' ? 'ep' : 'track';
    const itemId = option === 'ep' ? ep.id : ep.trackIds[0];

    if (method === 'fapshi') {
      setStatus('submitting');
      try {
        const res = await api.initiateHostedPay({
          itemType,
          itemId,
          email: email.trim() || undefined,
        });
        setPendingTxId(res.transactionId);
        setFapshiTransId(res.fapshiTransId);
        setHostedUrl(res.checkoutUrl);
        setLiveStatus(res.status);
        setStatus('awaiting');
        startPolling(res.transactionId);
        window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
      } catch (err) {
        setStatus('idle');
        if (err instanceof ApiError) {
          setError(err.message);
          setErrorCode(err.code);
        } else {
          setError('Could not initiate Fapshi hosted checkout.');
        }
      }
      return;
    }

    if (!isValidCameroonPhone(phone)) {
      setError(t('invalidMomoError'));
      return;
    }

    setStatus('submitting');
    try {
      const res = await api.directPay({
        itemType,
        itemId,
        phone,
        network: method,
        email: email.trim() || undefined,
        payerName: user?.name,
      });

      setPendingTxId(res.transactionId);
      setFapshiTransId(res.fapshiTransId);
      setLiveStatus(res.status);

      if (res.status === 'SUCCESSFUL' && res.purchase) {
        setSettledPurchase(res.purchase);
        onPurchaseSettled(res.purchase);
        setStatus('success');
      } else {
        setStatus('awaiting');
        startPolling(res.transactionId);
      }
    } catch (err) {
      setStatus('idle');
      if (err instanceof ApiError) {
        setError(err.message);
        setErrorCode(err.code);
      } else {
        setError('Could not initiate Fapshi Direct Pay.');
      }
    }
  };

  const ctaIdleText =
    method === 'fapshi'
      ? `${lang === 'fr' ? 'Payer via Fapshi' : 'Pay via Fapshi'} · ${formatXAF(totalAmount)}`
      : t('payWithMomo', { amount: formatXAF(totalAmount) });

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Contextual Obsidian Header */}
      <header className="bg-studio-black text-white border-b border-studio-border px-4 sm:px-6 lg:px-8 py-4 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-studio-muted hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="font-label text-label-lg hidden sm:inline">{t('backToDiscover')}</span>
            <span className="font-label text-label-lg sm:hidden">{t('back')}</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-md bg-studio-red text-white hidden sm:flex items-center justify-center">
              <AudioWaveform className="w-[18px] h-[18px]" />
            </div>
            <span className="font-headline text-title-md text-white whitespace-nowrap">
              <span className="hidden sm:inline">{t('checkoutTitle')}</span>
              <span className="sm:hidden">{t('checkoutShort')}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle variant="dark" />
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-md bg-studio-elevated border border-studio-border text-white px-2.5 sm:px-3 py-1 font-label text-label-sm whitespace-nowrap shrink-0">
              <Lock className="w-3.5 h-3.5 text-studio-red" />
              <span>Fapshi · {fapshiStatus?.env === 'live' ? 'LIVE' : 'SANDBOX'}</span>
            </span>
          </div>
        </div>
      </header>

      {/* Main Responsive Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 pb-28 lg:pb-12 grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-6 lg:gap-8 items-start">
        {/* Left Column */}
        <section aria-labelledby="order-items-heading" className="flex flex-col gap-5 lg:gap-6">
          <div className="hidden lg:block">
            <h1 id="order-items-heading" className="font-headline text-headline-lg text-light-on-surface">
              {t('completePurchase')}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              {t('checkoutLead')}
            </p>
          </div>

          {/* Mobile compact Release Summary Card */}
          <article className="lg:hidden rounded-lg bg-white border border-light-outline-variant p-4 flex items-center gap-4">
            <CoverArt
              src={ep.cover}
              alt={`${ep.title} cover art`}
              className="w-16 h-16 rounded-md object-cover border border-light-outline-variant shrink-0"
            />
            <div className="min-w-0 flex-1">
              <span className="font-label text-label-sm text-studio-red">Lossless WAV + MP3</span>
              <h1 className="font-headline text-title-lg text-light-on-surface truncate">
                {ep.title}
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant truncate">
                {ep.artist} · {ep.city}
              </p>
            </div>
          </article>

          {/* Format Choice */}
          <div className="flex flex-col gap-2">
            <h2 className="lg:hidden font-title text-title-md text-light-on-surface">
              {t('chooseFormat')}
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  setOption('ep');
                  if (status === 'success') setStatus('idle');
                }}
                className={`rounded-lg bg-white p-3.5 sm:p-4 text-left flex flex-col gap-1 transition-colors ${
                  option === 'ep'
                    ? 'border-2 border-studio-black'
                    : 'border border-light-outline-variant hover:bg-light-surface-container-low'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="font-title text-title-md text-light-on-surface whitespace-nowrap">
                    <span className="hidden sm:inline">
                      {t('fullEpTracks', { count: epTracks.length })}
                    </span>
                    <span className="sm:hidden">
                      {t('fullEpShort', { count: epTracks.length })}
                    </span>
                  </span>
                  <span className="hidden sm:inline font-label text-label-sm text-studio-red whitespace-nowrap">
                    {t('savePercent', { percent: ep.savingsPercent })}
                  </span>
                </div>
                <span
                  className={`font-mono text-mono-md tabular-nums ${
                    option === 'ep' ? 'text-studio-red font-semibold' : 'text-light-on-surface'
                  }`}
                >
                  {formatXAF(ep.epPrice)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOption('single');
                  if (status === 'success') setStatus('idle');
                }}
                className={`rounded-lg bg-white p-3.5 sm:p-4 text-left flex flex-col gap-1 transition-colors ${
                  option === 'single'
                    ? 'border-2 border-studio-black'
                    : 'border border-light-outline-variant hover:bg-light-surface-container-low'
                }`}
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="font-title text-title-md text-light-on-surface whitespace-nowrap">
                    <span className="hidden sm:inline">{t('singleTrackOnly')}</span>
                    <span className="sm:hidden">{t('singleTrackLabel')}</span>
                  </span>
                  <span className="hidden sm:inline font-label text-label-sm text-light-on-surface-variant whitespace-nowrap">
                    {t('oneTrack')}
                  </span>
                </div>
                <span
                  className={`font-mono text-mono-md tabular-nums ${
                    option === 'single' ? 'text-studio-red font-semibold' : 'text-light-on-surface'
                  }`}
                >
                  {formatXAF(ep.singlePrice)}
                </span>
              </button>
            </div>
          </div>

          {/* Desktop Release Card & Included Tracks */}
          <article className="hidden lg:flex rounded-lg bg-white border border-light-outline-variant p-6 flex-col gap-4">
            <div className="flex items-center gap-4">
              <CoverArt
                src={ep.cover}
                alt={`${ep.title} cover art`}
                className="w-20 h-20 rounded-md object-cover border border-light-outline-variant shrink-0"
              />
              <div className="min-w-0 flex-1">
                <span className="font-label text-label-sm text-studio-red">
                  {ep.city} · {ep.genreLabel}
                </span>
                <h2 className="font-headline text-title-lg text-light-on-surface truncate">
                  {ep.title}
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {ep.artist} · Lossless WAV + MP3
                </p>
              </div>
            </div>

            <div className="border-t border-light-outline-variant pt-4 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {t('includedTracks')}
                </span>
                <span className="font-label text-label-sm text-light-on-surface tabular-nums">
                  {visibleTracks.length === 1
                    ? t('trackCount')
                    : t('tracksCount', { count: visibleTracks.length })}
                </span>
              </div>

              <ul className="divide-y divide-light-outline-variant">
                {visibleTracks.map((track, idx) => {
                  const active = currentTrackId === track.id && isPlaying;
                  return (
                    <li key={track.id} className="py-2 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left group"
                      >
                        <span className="w-6 font-mono text-mono-sm text-light-on-surface-variant tabular-nums flex items-center justify-center shrink-0">
                          {active ? (
                            <Pause className="w-3.5 h-3.5 text-studio-red fill-current" />
                          ) : (
                            <>
                              <span className="group-hover:hidden">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <Play className="w-3.5 h-3.5 text-studio-red fill-current hidden group-hover:block" />
                            </>
                          )}
                        </span>
                        <span
                          className={`font-body text-body-md truncate ${
                            active ? 'text-studio-red font-semibold' : 'text-light-on-surface'
                          }`}
                        >
                          {track.title}
                        </span>
                      </button>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums shrink-0">
                        {track.duration}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </article>
        </section>

        {/* Right Column — Real Fapshi Payment */}
        <aside
          aria-labelledby="payment-heading"
          className="flex flex-col gap-5 lg:rounded-lg lg:bg-white lg:border lg:border-light-outline-variant lg:p-6"
        >
          <div className="hidden lg:flex items-center justify-between gap-2">
            <h2
              id="payment-heading"
              className="font-headline text-headline-md text-light-on-surface"
            >
              {t('payWithMobileMoney')}
            </h2>
            <span className="font-mono text-[11px] uppercase px-2 py-0.5 rounded bg-light-surface-container-low border border-light-outline-variant">
              Fapshi
            </span>
          </div>

          <div className="rounded-lg bg-white border border-light-outline-variant p-4 lg:p-0 lg:border-0 lg:bg-transparent flex flex-col gap-4 lg:gap-5">
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                <span className="hidden lg:inline">{t('selectMomoNetwork')}</span>
                <span className="lg:hidden">{t('mobileMoneyNetwork')}</span>
              </span>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMethod('mtn');
                    setError('');
                    if (status === 'success') setStatus('idle');
                  }}
                  className={`rounded-md px-2.5 py-2.5 font-label text-label-sm transition-colors whitespace-nowrap ${
                    method === 'mtn'
                      ? 'bg-studio-black text-white'
                      : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                  }`}
                >
                  MTN MoMo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('orange');
                    setError('');
                    if (status === 'success') setStatus('idle');
                  }}
                  className={`rounded-md px-2.5 py-2.5 font-label text-label-sm transition-colors whitespace-nowrap ${
                    method === 'orange'
                      ? 'bg-studio-black text-white'
                      : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                  }`}
                >
                  Orange
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMethod('fapshi');
                    setError('');
                    if (status === 'success') setStatus('idle');
                  }}
                  className={`rounded-md px-2.5 py-2.5 font-label text-label-sm transition-colors inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                    method === 'fapshi'
                      ? 'bg-studio-black text-white'
                      : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container'
                  }`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Fapshi Web</span>
                </button>
              </div>
            </div>

            {method === 'fapshi' ? (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkout-fapshi-email"
                  className="font-label text-label-sm text-light-on-surface-variant"
                >
                  {lang === 'fr' ? 'Email pour reçu Fapshi (optionnel)' : 'Receipt Email (optional)'}
                </label>
                <input
                  id="checkout-fapshi-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="fan@lungobay.cm"
                  className="w-full rounded-md border border-light-outline-variant bg-white px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:outline-none focus:border-studio-black"
                />
                <p className="font-label text-label-sm text-light-on-surface-variant">
                  {lang === 'fr'
                    ? 'Ouvre la page officielle Fapshi pour MTN MoMo & Orange Money.'
                    : 'Opens the official Fapshi Checkout page supporting MTN MoMo & Orange Money.'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="checkout-momo-phone"
                  className="font-label text-label-sm text-light-on-surface-variant"
                >
                  <span className="hidden lg:inline">{t('cameroonMomoNumber')}</span>
                  <span className="lg:hidden">{t('momoPhoneShort')}</span>
                </label>
                <input
                  id="checkout-momo-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (error) setError('');
                  }}
                  className="w-full rounded-md border border-light-outline-variant bg-white px-3.5 sm:px-4 py-2.5 sm:py-3 font-mono text-mono-md text-light-on-surface tabular-nums focus:outline-none focus:border-studio-black"
                />
                {fapshiStatus?.sandboxTestNumbers && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="font-label text-[11px] text-light-on-surface-variant">
                      Fapshi Sandbox:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('mtn');
                        setPhone(fapshiStatus.sandboxTestNumbers!.mtnSuccess);
                      }}
                      className="rounded bg-light-surface-container-low border border-light-outline-variant px-2 py-0.5 font-mono text-[11px] hover:border-studio-black"
                    >
                      MTN OK ({fapshiStatus.sandboxTestNumbers.mtnSuccess})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('orange');
                        setPhone(fapshiStatus.sandboxTestNumbers!.orangeSuccess);
                      }}
                      className="rounded bg-light-surface-container-low border border-light-outline-variant px-2 py-0.5 font-mono text-[11px] hover:border-studio-black"
                    >
                      OM OK ({fapshiStatus.sandboxTestNumbers.orangeSuccess})
                    </button>
                  </div>
                )}
                {!error && (
                  <p className="hidden lg:block font-label text-label-sm text-light-on-surface-variant">
                    {t('ussdHelp')}
                  </p>
                )}

                <label
                  htmlFor="checkout-delivery-email"
                  className="font-label text-label-sm text-light-on-surface-variant mt-2"
                >
                  {lang === 'fr'
                    ? 'Email pour recevoir vos fichiers (optionnel)'
                    : 'Delivery email for download links (optional)'}
                </label>
                <input
                  id="checkout-delivery-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setDeliveryEmail(e.target.value);
                  }}
                  placeholder="you@example.com"
                  className="w-full rounded-md border border-light-outline-variant bg-white px-3.5 py-2 font-body text-body-md text-light-on-surface focus:outline-none focus:border-studio-black"
                />
              </div>
            )}

            {error && (
              <div className="rounded-md bg-red-50 border border-red-200 p-3 flex flex-col gap-1">
                <div className="flex items-start gap-2 text-studio-red">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <p className="font-body text-xs">{error}</p>
                </div>
                {errorCode === 'FAPSHI_NOT_CONFIGURED' && (
                  <p className="font-mono text-[11px] text-light-on-surface-variant pl-6">
                    Configure FAPSHI_COLLECTION_APIUSER &amp; FAPSHI_COLLECTION_APIKEY in .env.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="font-body text-body-md text-light-on-surface-variant">
                <span className="hidden lg:inline">{t('subtotal')}</span>
                <span className="lg:hidden">{t('musicSubtotal')}</span>
              </span>
              <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                {formatXAF(totalAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-body text-body-md text-light-on-surface-variant">
                <span className="hidden lg:inline">{t('momoTxFee')}</span>
                <span className="lg:hidden">{t('momoFeeShort')}</span>
              </span>
              <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                0 XAF
              </span>
            </div>
            <div className="border-t border-light-outline-variant pt-2.5 flex items-center justify-between">
              <span className="font-title text-title-md text-light-on-surface">
                <span className="hidden lg:inline">{t('totalDue')}</span>
                <span className="lg:hidden">{t('total')}</span>
              </span>
              <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                {formatXAF(totalAmount)}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-2.5 px-1 lg:px-0">
            <CoverArt
              src={ASSETS.artistAvatar}
              alt={ep.artist}
              fallbackLabel="LK"
              className="hidden lg:block w-8 h-8 rounded-full object-cover shrink-0 border border-light-outline-variant"
            />
            <BadgeCheck className="lg:hidden w-5 h-5 text-studio-red shrink-0 mt-0.5" />
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              <strong className="text-light-on-surface font-semibold">{t('directToArtist')}</strong>{' '}
              <span className="tabular-nums font-mono text-studio-red">{formatXAF(artistShare)}</span>{' '}
              {t('settlesInstantlyTo', { artist: ep.artist })}
            </p>
          </div>

          {status === 'awaiting' ? (
            <div className="rounded-md bg-studio-black text-white p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                {hostedUrl ? (
                  <ExternalLink className="w-5 h-5 text-studio-red shrink-0" />
                ) : (
                  <Smartphone className="w-5 h-5 text-studio-red shrink-0" />
                )}
                <span className="font-label text-label-lg">
                  {hostedUrl
                    ? lang === 'fr'
                      ? 'En attente de validation sur Fapshi'
                      : 'Awaiting Fapshi Checkout completion'
                    : lang === 'fr'
                      ? 'Confirmez le code PIN MoMo sur votre téléphone'
                      : 'Approve USSD PIN prompt on your phone'}
                </span>
              </div>
              <div className="flex items-center justify-between font-mono text-[11px] text-studio-muted">
                <span>Fapshi ID: {fapshiTransId}</span>
                <span className="inline-flex items-center gap-1.5 text-white">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-studio-red" />
                  {liveStatus}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {hostedUrl && (
                  <a
                    href={hostedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md bg-studio-red text-white px-4 py-2 font-label text-label-sm hover:bg-studio-red-hover"
                  >
                    <span>Open Fapshi</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  disabled={checking || !pendingTxId}
                  onClick={() => pendingTxId && void checkStatusOnce(pendingTxId)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-studio-elevated border border-studio-border text-white px-3.5 py-2 font-label text-label-sm hover:bg-white hover:text-studio-black transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                  <span>{lang === 'fr' ? 'Vérifier' : 'Check Status'}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handlePay()}
              disabled={status === 'submitting'}
              className="hidden lg:inline-flex w-full items-center justify-center gap-2 rounded-md bg-studio-red text-white px-6 py-3.5 font-label text-label-lg transition-colors duration-150 hover:bg-studio-red-hover disabled:opacity-70"
            >
              {status === 'submitting' && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {status === 'submitting'
                  ? t('approvingUssd')
                  : status === 'success'
                    ? t('purchaseComplete')
                    : ctaIdleText}
              </span>
            </button>
          )}

          {status === 'success' && settledPurchase && (
            <div className="rounded-md bg-studio-black text-white p-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-studio-red shrink-0" />
                <span className="font-label text-label-lg">
                  {t('paymentApprovedVia')}{' '}
                  {formatPaymentMethodLabel(settledPurchase.network, settledPurchase.phone)}
                </span>
              </div>
              <p className="font-body text-body-md text-studio-muted">
                {lang === 'fr'
                  ? 'Ajouté dans Mes Achats (écoute & re-téléchargement illimités).'
                  : 'Added to your Purchased Music library for permanent playback & unlimited re-downloads.'}
              </p>
              {settledPurchase.fapshiTransId && (
                <p className="font-mono text-[11px] text-studio-muted">
                  Fapshi Ref: {settledPurchase.fapshiTransId}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {visibleTracks.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => downloadTrackWav(tr)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-studio-red text-white px-3 py-1.5 font-label text-label-sm hover:bg-studio-red-hover"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="truncate max-w-[150px]">{tr.title}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => downloadPurchaseReceipt(settledPurchase.id)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-studio-elevated border border-studio-border text-white px-3 py-1.5 font-label text-label-sm hover:bg-white hover:text-studio-black"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Receipt</span>
                </button>
              </div>

              <div className="border-t border-studio-border pt-2.5 flex flex-col gap-2">
                <span className="font-label text-[11px] text-studio-muted inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-studio-red" />
                  {lang === 'fr' ? 'Envoyer une copie par email :' : 'Send download links to email:'}
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="email"
                    value={deliveryEmail || email}
                    onChange={(e) => setDeliveryEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="flex-1 min-w-0 rounded-md bg-studio-elevated border border-studio-border px-3 py-1.5 font-body text-xs text-white placeholder:text-studio-muted focus:border-studio-red outline-none"
                  />
                  <button
                    type="button"
                    disabled={sendingEmail}
                    onClick={() => void handleSendToEmail()}
                    className="rounded-md bg-white text-studio-black px-3 py-1.5 font-label text-label-sm hover:bg-studio-red hover:text-white transition-colors"
                  >
                    {sendingEmail ? '...' : 'Send'}
                  </button>
                </div>
                {emailNotice && <p className="font-body text-xs text-studio-muted">{emailNotice}</p>}
              </div>

              <button
                type="button"
                onClick={onGoToLibrary}
                className="self-start inline-flex items-center gap-1.5 font-label text-label-sm text-white underline underline-offset-4 hover:text-studio-red transition-colors"
              >
                <span>{t('openPurchasedMusic')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </aside>
      </main>

      {/* Sticky Bottom Pay Bar (Mobile only) */}
      <footer className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-light-outline-variant p-4">
        <button
          type="button"
          onClick={() => {
            if (status === 'success') onGoToLibrary();
            else if (status === 'awaiting' && pendingTxId) void checkStatusOnce(pendingTxId);
            else void handlePay();
          }}
          disabled={status === 'submitting'}
          className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-studio-red text-white px-6 py-3 font-label text-label-lg transition-colors duration-150 hover:bg-studio-red-hover disabled:opacity-70"
        >
          <span>
            {status === 'submitting'
              ? t('approvingUssd')
              : status === 'awaiting'
                ? lang === 'fr'
                  ? 'Vérifier le paiement Fapshi'
                  : 'Check Fapshi Status'
                : status === 'success'
                  ? t('openPurchasedMusic')
                  : ctaIdleText}
          </span>
        </button>
      </footer>
    </div>
  );
}
