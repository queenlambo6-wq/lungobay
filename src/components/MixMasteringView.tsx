import { useState, useEffect, useRef, FormEvent } from 'react';
import {
  Sliders,
  Sparkles,
  Play,
  Pause,
  Download,
  Upload,
  Menu,
  Power,
  Activity,
  Waves,
  Gauge,
  Radio,
  Layers,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileArchive,
  Clock,
  Smartphone,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import {
  AuthUser,
  FapshiGatewayStatus,
  MixMasterOrder,
  MixServiceTier,
  PaymentMethod,
  Track,
} from '../types';
import { formatTime, formatXAF } from '../data/catalog';
import { LanguageToggle } from '../i18n';
import { api, ApiError } from '../api/client';
import { isValidCameroonPhone } from '../utils/payment';
import {
  AudioAnalysisReport,
  buildMasterAssistantParams,
  DEFAULT_OZONE_PARAMS,
  ExciterMode,
  LungobayOzoneEngine,
  MASTERING_PRESETS,
  MasteringPresetId,
  OzoneParams,
  renderMasteredWavBlob,
} from '../utils/ozoneMasteringEngine';

interface MixMasteringViewProps {
  user: AuthUser | null;
  tracks: Track[];
  fapshiStatus: FapshiGatewayStatus | null;
  onOpenMobileMenu: () => void;
  onPauseGlobalPlayer: () => void;
}

const SERVICE_PACKAGES: Array<{
  id: MixServiceTier;
  name: string;
  priceXaf: number;
  turnaround: string;
  desc: string;
  badge?: string;
}> = [
  {
    id: 'master_only',
    name: 'Pro Stereo Mastering',
    priceXaf: 10000,
    turnaround: '24 Hours',
    desc: 'Submit your stereo WAV mix for analog EQ, loudness calibration (-9/-14 LUFS) & release master.',
  },
  {
    id: 'two_track_mix',
    name: '2-Track Vocal Mix & Master',
    priceXaf: 25000,
    turnaround: '48 Hours',
    badge: 'MOST POPULAR',
    desc: 'Beat + Vocal stems mixed by Lungobay engineers: tuning, vocal chain, FX sends & full master.',
  },
  {
    id: 'full_stem_mix',
    name: 'Full Multi-Track Stem Mix & Master',
    priceXaf: 50000,
    turnaround: '72 Hours',
    badge: 'STUDIO PRO',
    desc: 'Unlimited drum/instrument/vocal ZIP stems: complete mix, automation, analog master + radio edit.',
  },
];

export function MixMasteringView({
  user,
  tracks,
  fapshiStatus,
  onOpenMobileMenu,
  onPauseGlobalPlayer,
}: MixMasteringViewProps) {
  const [activeTab, setActiveTab] = useState<'ozone' | 'stems'>('ozone');

  // =========================================================
  // TAB 1: OZONE-CLASS ONLINE MASTERING CONSOLE STATE
  // =========================================================
  const engineRef = useRef<LungobayOzoneEngine | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [params, setParams] = useState<OzoneParams>(DEFAULT_OZONE_PARAMS);
  const [selectedPreset, setSelectedPreset] = useState<MasteringPresetId>('afrobeats_club');
  const [loadedName, setLoadedName] = useState<string>('');
  const [loadingAudio, setLoadingAudio] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<AudioAnalysisReport | null>(null);
  const [assistantApplied, setAssistantApplied] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);
  const [ozoneError, setOzoneError] = useState<string>('');

  // Live meters state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [leftDb, setLeftDb] = useState(-60);
  const [rightDb, setRightDb] = useState(-60);
  const [peakDb, setPeakDb] = useState(-60);
  const [lufsShort, setLufsShort] = useState(-60);
  const [grDb, setGrDb] = useState(0);

  // =========================================================
  // TAB 2: STEM SUBMISSION FOR HUMAN MIX & MASTERING STATE
  // =========================================================
  const [orders, setOrders] = useState<MixMasterOrder[]>([]);
  const [serviceTier, setServiceTier] = useState<MixServiceTier>('two_track_mix');
  const [trackTitle, setTrackTitle] = useState('');
  const [artistName, setArtistName] = useState(user?.name || '');
  const [artistEmail, setArtistEmail] = useState(user?.email || '');
  const [genre, setGenre] = useState('Afropop / Afrobeats');
  const [bpm, setBpm] = useState('112');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [stemsFile, setStemsFile] = useState<File | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderNotice, setOrderNotice] = useState('');
  const [orderError, setOrderError] = useState('');

  // Inline Fapshi payment state for an unpaid mix order
  const [payingOrder, setPayingOrder] = useState<MixMasterOrder | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('mtn');
  const [payPhone, setPayPhone] = useState(user?.momoPhone || '677412890');
  const [payBusy, setPayBusy] = useState(false);
  const [payMsg, setPayMsg] = useState('');
  const [payTxId, setPayTxId] = useState<string | null>(null);
  const [payHostedUrl, setPayHostedUrl] = useState<string | null>(null);

  useEffect(() => {
    const engine = new LungobayOzoneEngine();
    engineRef.current = engine;
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.updateParams(params);
  }, [params]);

  useEffect(() => {
    if (user?.name && !artistName) setArtistName(user.name);
    if (user?.email && !artistEmail) setArtistEmail(user.email);
  }, [user?.name, user?.email]);

  const loadOrders = async () => {
    try {
      const res = await api.getMixOrders();
      setOrders(res.orders);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadOrders();
  }, [user?.id]);

  // 60fps FFT Spectrum Canvas + Stereo VU / LUFS Metering Loop
  useEffect(() => {
    let lastUiUpdate = 0;
    const renderLoop = (ts: number) => {
      const engine = engineRef.current;
      if (engine) {
        const snap = engine.getMeterSnapshot();
        if (ts - lastUiUpdate > 55) {
          lastUiUpdate = ts;
          setIsPlaying(snap.isPlaying);
          setCurrentTime(snap.currentTime);
          setDuration(snap.duration);
          setLeftDb(snap.leftRmsDb);
          setRightDb(snap.rightRmsDb);
          setPeakDb(snap.peakDb);
          setLufsShort(snap.lufsShort);
          setGrDb(snap.gainReductionDb);
        }

        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const w = canvas.width;
            const h = canvas.height;
            ctx.fillStyle = '#09090d';
            ctx.fillRect(0, 0, w, h);

            // Studio frequency grid lines
            ctx.strokeStyle = 'rgba(255,255,255,0.06)';
            ctx.lineWidth = 1;
            for (let gx = 1; gx < 6; gx++) {
              const x = (w / 6) * gx;
              ctx.beginPath();
              ctx.moveTo(x, 0);
              ctx.lineTo(x, h);
              ctx.stroke();
            }
            for (let gy = 1; gy < 4; gy++) {
              const y = (h / 4) * gy;
              ctx.beginPath();
              ctx.moveTo(0, y);
              ctx.lineTo(w, y);
              ctx.stroke();
            }

            // Center 0 dB EQ reference line
            ctx.strokeStyle = 'rgba(255,255,255,0.14)';
            ctx.beginPath();
            ctx.moveTo(0, h * 0.5);
            ctx.lineTo(w, h * 0.5);
            ctx.stroke();

            // Real-time FFT Spectrum Fill
            const bins = snap.spectrum;
            const usefulBins = Math.min(bins.length, 96);
            const grad = ctx.createLinearGradient(0, 0, 0, h);
            if (params.bypassAll) {
              grad.addColorStop(0, 'rgba(161, 161, 170, 0.55)');
              grad.addColorStop(1, 'rgba(161, 161, 170, 0.05)');
            } else {
              grad.addColorStop(0, 'rgba(200, 16, 46, 0.72)');
              grad.addColorStop(0.55, 'rgba(34, 211, 238, 0.35)');
              grad.addColorStop(1, 'rgba(34, 211, 238, 0.03)');
            }

            ctx.beginPath();
            ctx.moveTo(0, h);
            for (let i = 0; i < usefulBins; i++) {
              // Logarithmic horizontal spread like Ozone Spectrum
              const normX = Math.log10(1 + i * 0.25) / Math.log10(1 + (usefulBins - 1) * 0.25);
              const x = normX * w;
              const amp = bins[i] / 255;
              const y = h - amp * (h * 0.88);
              ctx.lineTo(x, y);
            }
            ctx.lineTo(w, h);
            ctx.closePath();
            ctx.fillStyle = grad;
            ctx.fill();

            ctx.strokeStyle = params.bypassAll ? '#a1a1aa' : '#22d3ee';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            for (let i = 0; i < usefulBins; i++) {
              const normX = Math.log10(1 + i * 0.25) / Math.log10(1 + (usefulBins - 1) * 0.25);
              const x = normX * w;
              const amp = bins[i] / 255;
              const y = h - amp * (h * 0.88);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();

            // Interactive 5-Band EQ Curve Overlay (when EQ active)
            if (params.eqEnabled && !params.bypassAll) {
              const pts = [
                { x: 0.08 * w, db: params.eqLowShelf },
                { x: 0.27 * w, db: params.eqLowMid },
                { x: 0.50 * w, db: params.eqMid },
                { x: 0.73 * w, db: params.eqPresence },
                { x: 0.92 * w, db: params.eqAirShelf },
              ];
              ctx.strokeStyle = '#f59e0b';
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.moveTo(0, h * 0.5 - (pts[0].db / 12) * h * 0.65);
              for (let i = 0; i < pts.length; i++) {
                const px = pts[i].x;
                const py = h * 0.5 - (pts[i].db / 12) * h * 0.65;
                ctx.lineTo(px, py);
              }
              ctx.lineTo(w, h * 0.5 - (pts[4].db / 12) * h * 0.65);
              ctx.stroke();

              for (const pt of pts) {
                const py = h * 0.5 - (pt.db / 12) * h * 0.65;
                ctx.fillStyle = '#c8102e';
                ctx.beginPath();
                ctx.arc(pt.x, py, 4.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.5;
                ctx.stroke();
              }
            }
          }
        }
      }
      rafRef.current = requestAnimationFrame(renderLoop);
    };
    rafRef.current = requestAnimationFrame(renderLoop);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [params]);

  const handleLoadLocalFile = async (file: File | null) => {
    if (!file || !engineRef.current) return;
    onPauseGlobalPlayer();
    setLoadingAudio(true);
    setOzoneError('');
    setAssistantApplied(false);
    try {
      const report = await engineRef.current.loadFile(file);
      setLoadedName(file.name);
      setAnalysis(report);
      setDuration(report.durationSec);
      setCurrentTime(0);
    } catch {
      setOzoneError('Could not decode audio file. Please use WAV, MP3, M4A, OGG, or FLAC.');
    } finally {
      setLoadingAudio(false);
    }
  };

  const handleLoadCatalogTrack = async (track: Track) => {
    if (!engineRef.current) return;
    onPauseGlobalPlayer();
    setLoadingAudio(true);
    setOzoneError('');
    setAssistantApplied(false);
    try {
      const report = await engineRef.current.loadUrl(
        `/api/tracks/${encodeURIComponent(track.id)}/stream-audio`
      );
      setLoadedName(`${track.title} — ${track.artist}`);
      setAnalysis(report);
      setDuration(report.durationSec);
      setCurrentTime(0);
    } catch (err) {
      setOzoneError(err instanceof Error ? err.message : 'Failed to load track into console.');
    } finally {
      setLoadingAudio(false);
    }
  };

  const handleApplyPreset = (presetId: MasteringPresetId) => {
    const found = MASTERING_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPreset(presetId);
    setParams((prev) => ({ ...prev, ...found.params, bypassAll: false }));
    setAssistantApplied(false);
  };

  const handleRunMasterAssistant = () => {
    if (!analysis) return;
    const autoParams = buildMasterAssistantParams(analysis, selectedPreset);
    setParams(autoParams);
    setAssistantApplied(true);
  };

  const handleExportMasteredWav = async () => {
    const buf = engineRef.current?.getBuffer();
    if (!buf) return;
    setExporting(true);
    setOzoneError('');
    try {
      const wavBlob = await renderMasteredWavBlob(buf, params);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement('a');
      const baseSlug = (loadedName || 'track')
        .replace(/\.[^.]+$/, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      a.href = url;
      a.download = `${baseSlug}-lungobay-ozone-mastered.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setOzoneError('Offline WAV bounce failed. Try a shorter track or retry.');
    } finally {
      setExporting(false);
    }
  };

  // Stem Order Submission
  const handleSubmitStems = async (e: FormEvent) => {
    e.preventDefault();
    if (!trackTitle.trim() || !artistName.trim()) {
      setOrderError('Enter your Track Title and Artist Name.');
      return;
    }
    setSubmittingOrder(true);
    setOrderError('');
    setOrderNotice('');
    try {
      const res = await api.submitMixOrder({
        trackTitle: trackTitle.trim(),
        artistName: artistName.trim(),
        artistEmail: artistEmail.trim() || undefined,
        genre,
        bpm: parseInt(bpm || '112', 10) || 112,
        serviceTier,
        referenceUrl: referenceUrl.trim() || undefined,
        notes: notes.trim() || undefined,
        stemsFile,
      });
      setOrders((prev) => [res.order, ...prev]);
      setPayingOrder(res.order);
      setTrackTitle('');
      setReferenceUrl('');
      setNotes('');
      setStemsFile(null);
      setOrderNotice(
        `Project "${res.order.trackTitle}" uploaded! Complete Fapshi MoMo payment below to assign your Lungobay engineer.`
      );
    } catch (err) {
      setOrderError(err instanceof ApiError ? err.message : 'Stem submission failed.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handlePayMixOrder = async () => {
    if (!payingOrder) return;
    if (payMethod !== 'fapshi' && !isValidCameroonPhone(payPhone)) {
      setPayMsg('Enter a valid 9-digit Cameroon MTN or Orange Mobile Money number.');
      return;
    }
    setPayBusy(true);
    setPayMsg('');
    try {
      if (payMethod === 'fapshi') {
        const res = await api.initiateHostedPay({
          itemType: 'mixing',
          itemId: payingOrder.id,
          email: payingOrder.artistEmail || artistEmail || undefined,
          payerName: payingOrder.artistName,
        });
        setPayTxId(res.transactionId);
        setPayHostedUrl(res.checkoutUrl);
        setPayMsg(`Fapshi checkout opened (${res.fapshiTransId}). Click "Verify Payment" once paid.`);
        window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
      } else {
        const res = await api.directPay({
          itemType: 'mixing',
          itemId: payingOrder.id,
          phone: payPhone,
          network: payMethod,
          email: payingOrder.artistEmail || artistEmail || undefined,
          payerName: payingOrder.artistName,
        });
        setPayTxId(res.transactionId);
        if (res.status === 'SUCCESSFUL') {
          await loadOrders();
          setPayingOrder(null);
          setOrderNotice(`Payment confirmed! Our studio engineer has started mixing "${payingOrder.trackTitle}".`);
        } else {
          setPayMsg(res.message || 'Approve the MoMo prompt on your phone, then click Verify Payment.');
        }
      }
    } catch (err) {
      setPayMsg(err instanceof ApiError ? err.message : 'Fapshi MoMo payment failed.');
    } finally {
      setPayBusy(false);
    }
  };

  const handleVerifyMixPay = async () => {
    if (!payTxId) return;
    setPayBusy(true);
    try {
      const res = await api.getPaymentStatus(payTxId);
      if (res.status === 'SUCCESSFUL') {
        await loadOrders();
        setPayingOrder(null);
        setPayTxId(null);
        setPayHostedUrl(null);
        setOrderNotice('Fapshi payment confirmed! Your mix & mastering order is now In Progress.');
      } else {
        setPayMsg(`Current Fapshi status: ${res.status}`);
      }
    } catch (err) {
      setPayMsg(err instanceof ApiError ? err.message : 'Status check failed.');
    } finally {
      setPayBusy(false);
    }
  };

  const dbToMeterPct = (db: number) => Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
  const demoTrack = tracks.find((t) => t.id === 'beat-kezzy-buea-nights') || tracks[0];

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
              LUNGOBAY PRO AUDIO SUITE · OZONE-CLASS DSP &amp; HUMAN ENGINEERS
            </p>
            <h1 className="font-headline text-headline-lg text-light-on-surface mt-0.5">
              Mix &amp; Mastering Studio
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              Master tracks instantly online with our Ozone-style 6-module DSP console, or submit stems to Lungobay engineers.
            </p>
          </div>
        </div>
        <LanguageToggle variant="light" />
      </header>

      {/* Primary Mode Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-white border border-light-outline-variant p-1.5 rounded-xl">
        <button
          type="button"
          onClick={() => setActiveTab('ozone')}
          className={`rounded-lg px-4 py-3 flex items-center justify-center gap-2 font-label text-sm transition-colors ${
            activeTab === 'ozone'
              ? 'bg-studio-black text-white shadow'
              : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low'
          }`}
        >
          <Sparkles className="w-4 h-4 text-studio-red" />
          <span>Online AI Mastering Console (Ozone-Style · Free)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('stems')}
          className={`rounded-lg px-4 py-3 flex items-center justify-center gap-2 font-label text-sm transition-colors ${
            activeTab === 'stems'
              ? 'bg-studio-red text-white shadow'
              : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low'
          }`}
        >
          <FileArchive className="w-4 h-4" />
          <span>Submit Stems for Human Mix &amp; Master ({orders.length})</span>
        </button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: OZONE-CLASS ONLINE MASTERING CONSOLE                       */}
      {/* ================================================================= */}
      {activeTab === 'ozone' && (
        <section className="rounded-2xl bg-[#0b0b0f] text-white border border-studio-border p-4 sm:p-6 flex flex-col gap-5 shadow-2xl">
          {/* Top Console Bar: Upload / Load Demo + Transport + A/B + Export */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 rounded-md bg-studio-red hover:bg-studio-red-hover text-white px-4 py-2 font-label text-xs cursor-pointer transition-colors">
                <Upload className="w-4 h-4" />
                <span>{loadedName ? 'Load Another Track' : 'Drop / Load Audio (WAV / MP3)'}</span>
                <input
                  type="file"
                  accept="audio/*,.wav,.mp3,.flac,.m4a,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    e.target.value = '';
                    void handleLoadLocalFile(f);
                  }}
                />
              </label>

              {demoTrack && (
                <button
                  type="button"
                  disabled={loadingAudio}
                  onClick={() => void handleLoadCatalogTrack(demoTrack)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-white/10 hover:bg-white/15 border border-white/15 text-white px-3 py-2 font-label text-xs transition-colors"
                >
                  <Radio className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Try with &quot;{demoTrack.title.slice(0, 18)}&quot;</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!analysis}
                onClick={handleRunMasterAssistant}
                className="inline-flex items-center gap-1.5 rounded-md bg-amber-400 text-studio-black px-3.5 py-2 font-label text-xs font-semibold hover:bg-amber-300 disabled:opacity-40 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Master Assistant (AI Auto)</span>
              </button>

              <button
                type="button"
                disabled={!analysis}
                onClick={() => setParams((p) => ({ ...p, bypassAll: !p.bypassAll }))}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 font-mono text-xs font-semibold border transition-colors disabled:opacity-40 ${
                  params.bypassAll
                    ? 'bg-zinc-800 border-zinc-500 text-zinc-200'
                    : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{params.bypassAll ? 'A: ORIGINAL (BYPASS)' : 'B: MASTERED (ACTIVE)'}</span>
              </button>

              <button
                type="button"
                disabled={!analysis || exporting}
                onClick={() => void handleExportMasteredWav()}
                className="inline-flex items-center gap-1.5 rounded-md bg-white text-studio-black px-4 py-2 font-label text-xs font-semibold hover:bg-cyan-300 disabled:opacity-40 transition-colors"
              >
                {exporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{exporting ? 'Bouncing 44.1kHz WAV...' : 'Export Mastered WAV'}</span>
              </button>
            </div>
          </div>

          {ozoneError && (
            <div className="rounded-md bg-red-950/60 border border-studio-red/50 px-3.5 py-2 text-xs text-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-studio-red shrink-0" />
              <span>{ozoneError}</span>
            </div>
          )}

          {/* Spectrum Analyzer Canvas + Stereo VU / LUFS / GR Metering Bay */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-4 items-stretch">
            <div className="rounded-xl bg-[#09090d] border border-white/10 p-3 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-white/80 truncate flex items-center gap-2">
                  <Activity className="w-3.5 h-3.5 text-cyan-400" />
                  <span>
                    {loadingAudio
                      ? 'Decoding & Analyzing Audio Spectrum...'
                      : loadedName || 'Load any song or beat to activate real-time Ozone DSP'}
                  </span>
                </span>
                <span className="text-amber-300">
                  {assistantApplied ? 'MASTER ASSISTANT CALIBRATED' : '64-BIT FLOAT DSP CHAIN'}
                </span>
              </div>

              <div className="relative rounded-lg overflow-hidden border border-white/10 bg-[#09090d]">
                <canvas
                  ref={canvasRef}
                  width={760}
                  height={190}
                  className="w-full h-[175px] sm:h-[195px] block"
                />
                <div className="absolute bottom-1.5 inset-x-3 flex justify-between font-mono text-[10px] text-white/35 pointer-events-none">
                  <span>30Hz</span>
                  <span>100Hz</span>
                  <span>400Hz</span>
                  <span>1.2kHz</span>
                  <span>4.2kHz</span>
                  <span>12kHz</span>
                  <span>20kHz</span>
                </div>
              </div>

              {/* Scrubber + Play/Pause Transport */}
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={!analysis || loadingAudio}
                  onClick={() => {
                    if (isPlaying) engineRef.current?.pause();
                    else {
                      onPauseGlobalPlayer();
                      engineRef.current?.play();
                    }
                  }}
                  className="w-10 h-10 rounded-full bg-studio-red hover:bg-studio-red-hover text-white flex items-center justify-center shrink-0 disabled:opacity-40"
                  aria-label={isPlaying ? 'Pause mastering preview' : 'Play mastering preview'}
                >
                  {loadingAudio ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <span className="font-mono text-xs text-white/60 tabular-nums w-10 text-right">
                  {formatTime(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, Math.floor(duration))}
                  step={1}
                  value={Math.min(Math.floor(currentTime), Math.floor(duration))}
                  disabled={!analysis}
                  onChange={(e) => engineRef.current?.seek(Number(e.target.value))}
                  className="lungobay-range flex-1 h-1.5 rounded-full"
                  style={{
                    background: `linear-gradient(to right, #22d3ee 0%, #22d3ee ${
                      duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
                    }%, rgba(255,255,255,0.16) ${
                      duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0
                    }%, rgba(255,255,255,0.16) 100%)`,
                  }}
                />
                <span className="font-mono text-xs text-white/60 tabular-nums w-10">
                  {formatTime(duration)}
                </span>
              </div>
            </div>

            {/* Live Stereo Meters + LUFS + Gain Reduction */}
            <div className="rounded-xl bg-[#121218] border border-white/10 p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-[11px] font-mono text-white/60">
                <span>OUTPUT METERS</span>
                <span className="text-cyan-400">44.1kHz</span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 flex-1 min-h-[115px] items-end px-2">
                {[
                  { label: 'L', pct: dbToMeterPct(leftDb), color: 'from-emerald-500 via-amber-400 to-studio-red' },
                  { label: 'R', pct: dbToMeterPct(rightDb), color: 'from-emerald-500 via-amber-400 to-studio-red' },
                  {
                    label: 'GR',
                    pct: Math.min(100, Math.abs(grDb) * 8),
                    color: 'from-cyan-400 to-studio-red',
                  },
                ].map((m) => (
                  <div key={m.label} className="flex flex-col items-center gap-1 h-full">
                    <div className="w-5 flex-1 rounded bg-black/70 border border-white/10 overflow-hidden flex flex-col justify-end">
                      <div
                        className={`w-full bg-gradient-to-t ${m.color} transition-all duration-75`}
                        style={{ height: `${m.pct}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-white/65">{m.label}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 font-mono text-[11px]">
                <div className="rounded bg-black/50 p-2">
                  <span className="text-white/45 block text-[9px]">SHORT LUFS</span>
                  <strong className="text-cyan-300 tabular-nums">
                    {isPlaying ? `${lufsShort.toFixed(1)}` : '--.-'}
                  </strong>
                </div>
                <div className="rounded bg-black/50 p-2">
                  <span className="text-white/45 block text-[9px]">TRUE PEAK</span>
                  <strong
                    className={`tabular-nums ${peakDb > -0.5 ? 'text-studio-red' : 'text-emerald-300'}`}
                  >
                    {isPlaying ? `${peakDb.toFixed(1)} dB` : '--.-'}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Master Assistant Analysis Report */}
          {analysis && (
            <div className="rounded-lg bg-white/5 border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-amber-300 font-body">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{analysis.recommendation}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-white/70">
                <span>In LUFS: {analysis.estimatedLufs}</span>
                <span>Peak: {analysis.inputPeakDb} dB</span>
                <span>Crest: {analysis.crestFactorDb} dB</span>
                <span>
                  L/M/H: {analysis.lowEnergyPct}%/{analysis.midEnergyPct}%/{analysis.highEnergyPct}%
                </span>
              </div>
            </div>
          )}

          {/* Genre Target Presets */}
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-white/50">
              Ozone Target Mastering Profiles
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {MASTERING_PRESETS.map((pr) => {
                const active = selectedPreset === pr.id;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => handleApplyPreset(pr.id)}
                    className={`rounded-lg p-2.5 text-left border transition-all ${
                      active
                        ? 'bg-studio-red/20 border-studio-red text-white'
                        : 'bg-white/5 border-white/10 text-white/75 hover:border-white/30'
                    }`}
                  >
                    <p className="font-label text-xs text-white truncate">{pr.name}</p>
                    <p className="font-mono text-[10px] text-cyan-300 mt-0.5">{pr.targetLufs}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6-Module Ozone Mastering Rack */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {/* Module 1: 5-Band Mastering EQ */}
            <div className="rounded-xl bg-[#13131a] border border-white/10 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label text-xs uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5" />
                  1. Equalizer (5-Band)
                </span>
                <button
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, eqEnabled: !p.eqEnabled }))}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                    params.eqEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/40'
                  }`}
                >
                  {params.eqEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              {[
                { key: 'eqLowShelf' as const, label: '65Hz Low Shelf' },
                { key: 'eqLowMid' as const, label: '240Hz Low-Mid' },
                { key: 'eqMid' as const, label: '1.2kHz Mid Focus' },
                { key: 'eqPresence' as const, label: '4.2kHz Presence' },
                { key: 'eqAirShelf' as const, label: '12kHz Air Shelf' },
              ].map((b) => (
                <div key={b.key} className="flex items-center gap-2 text-xs">
                  <span className="w-28 text-white/70 font-mono text-[11px]">{b.label}</span>
                  <input
                    type="range"
                    min={-6}
                    max={6}
                    step={0.2}
                    value={params[b.key]}
                    onChange={(e) => setParams((p) => ({ ...p, [b.key]: Number(e.target.value) }))}
                    className="flex-1 accent-amber-400"
                  />
                  <span className="w-11 text-right font-mono text-[11px] text-amber-300 tabular-nums">
                    {params[b.key] > 0 ? `+${params[b.key].toFixed(1)}` : params[b.key].toFixed(1)}
                  </span>
                </div>
              ))}
            </div>

            {/* Module 2: Harmonic Exciter */}
            <div className="rounded-xl bg-[#13131a] border border-white/10 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label text-xs uppercase tracking-wider text-orange-400 flex items-center gap-1.5">
                  <Waves className="w-3.5 h-3.5" />
                  2. Analog Exciter
                </span>
                <button
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, exciterEnabled: !p.exciterEnabled }))}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                    params.exciterEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/40'
                  }`}
                >
                  {params.exciterEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['tape', 'tube', 'digital'] as ExciterMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setParams((p) => ({ ...p, exciterMode: m }))}
                    className={`rounded py-1.5 font-mono text-[11px] uppercase ${
                      params.exciterMode === m
                        ? 'bg-orange-500 text-studio-black font-bold'
                        : 'bg-white/5 text-white/65 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="w-24 text-white/70 font-mono text-[11px]">Drive</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={params.exciterDrive}
                  onChange={(e) => setParams((p) => ({ ...p, exciterDrive: Number(e.target.value) }))}
                  className="flex-1 accent-orange-400"
                />
                <span className="w-10 text-right font-mono text-[11px] text-orange-300">{params.exciterDrive}%</span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="w-24 text-white/70 font-mono text-[11px]">Parallel Mix</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={params.exciterMix}
                  onChange={(e) => setParams((p) => ({ ...p, exciterMix: Number(e.target.value) }))}
                  className="flex-1 accent-orange-400"
                />
                <span className="w-10 text-right font-mono text-[11px] text-orange-300">{params.exciterMix}%</span>
              </div>
              <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-white/70">Low-End Focus Punch</span>
                  <button
                    type="button"
                    onClick={() => setParams((p) => ({ ...p, lowFocusEnabled: !p.lowFocusEnabled }))}
                    className={`px-1.5 py-0.5 rounded font-mono text-[9px] ${
                      params.lowFocusEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/40'
                    }`}
                  >
                    {params.lowFocusEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={params.lowFocusPunch}
                    onChange={(e) => setParams((p) => ({ ...p, lowFocusPunch: Number(e.target.value) }))}
                    className="flex-1 accent-studio-red"
                  />
                  <span className="w-10 text-right font-mono text-[11px] text-studio-red">{params.lowFocusPunch}%</span>
                </div>
              </div>
            </div>

            {/* Module 3: Glue Dynamics Compressor */}
            <div className="rounded-xl bg-[#13131a] border border-white/10 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label text-xs uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5" />
                  3. Glue Dynamics
                </span>
                <button
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, dynamicsEnabled: !p.dynamicsEnabled }))}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                    params.dynamicsEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/40'
                  }`}
                >
                  {params.dynamicsEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-24 text-white/70 font-mono text-[11px]">Threshold</span>
                <input
                  type="range"
                  min={-36}
                  max={0}
                  step={1}
                  value={params.compThreshold}
                  onChange={(e) => setParams((p) => ({ ...p, compThreshold: Number(e.target.value) }))}
                  className="flex-1 accent-cyan-400"
                />
                <span className="w-12 text-right font-mono text-[11px] text-cyan-300">{params.compThreshold} dB</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-24 text-white/70 font-mono text-[11px]">Ratio</span>
                <input
                  type="range"
                  min={1.2}
                  max={8}
                  step={0.2}
                  value={params.compRatio}
                  onChange={(e) => setParams((p) => ({ ...p, compRatio: Number(e.target.value) }))}
                  className="flex-1 accent-cyan-400"
                />
                <span className="w-12 text-right font-mono text-[11px] text-cyan-300">{params.compRatio.toFixed(1)}:1</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-24 text-white/70 font-mono text-[11px]">Attack</span>
                <input
                  type="range"
                  min={2}
                  max={60}
                  value={params.compAttackMs}
                  onChange={(e) => setParams((p) => ({ ...p, compAttackMs: Number(e.target.value) }))}
                  className="flex-1 accent-cyan-400"
                />
                <span className="w-12 text-right font-mono text-[11px] text-cyan-300">{params.compAttackMs}ms</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-24 text-white/70 font-mono text-[11px]">Makeup</span>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={0.2}
                  value={params.compMakeupDb}
                  onChange={(e) => setParams((p) => ({ ...p, compMakeupDb: Number(e.target.value) }))}
                  className="flex-1 accent-cyan-400"
                />
                <span className="w-12 text-right font-mono text-[11px] text-cyan-300">+{params.compMakeupDb.toFixed(1)}</span>
              </div>
            </div>

            {/* Module 4: Mid/Side Stereo Imager */}
            <div className="rounded-xl bg-[#13131a] border border-white/10 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label text-xs uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  4. M/S Stereo Imager
                </span>
                <button
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, imagerEnabled: !p.imagerEnabled }))}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                    params.imagerEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/40'
                  }`}
                >
                  {params.imagerEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <p className="font-body text-xs text-white/55">
                True Mid/Side matrix — widen stereo vocals &amp; synths without losing center mono punch.
              </p>
              <div className="flex items-center gap-2">
                <span className="w-20 text-white/70 font-mono text-[11px]">Width</span>
                <input
                  type="range"
                  min={50}
                  max={180}
                  value={params.stereoWidthPct}
                  onChange={(e) => setParams((p) => ({ ...p, stereoWidthPct: Number(e.target.value) }))}
                  className="flex-1 accent-purple-400"
                />
                <span className="w-12 text-right font-mono text-[11px] text-purple-300">
                  {params.stereoWidthPct}%
                </span>
              </div>
              <div className="flex justify-between font-mono text-[10px] text-white/40">
                <span>50% Narrow</span>
                <span>100% Natural</span>
                <span>180% Club Wide</span>
              </div>
            </div>

            {/* Module 5: IRC Brickwall Maximizer */}
            <div className="md:col-span-2 rounded-xl bg-[#13131a] border border-studio-red/40 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-label text-xs uppercase tracking-wider text-studio-red flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  5. IRC Brickwall Maximizer &amp; True Peak Limiter
                </span>
                <button
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, maximizerEnabled: !p.maximizerEnabled }))}
                  className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                    params.maximizerEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-white/40'
                  }`}
                >
                  {params.maximizerEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between font-mono text-xs">
                    <span className="text-white/70">Maximizer Loudness Drive</span>
                    <span className="text-studio-red font-semibold">+{params.maximizerDriveDb.toFixed(1)} dB</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={0.2}
                    value={params.maximizerDriveDb}
                    onChange={(e) => setParams((p) => ({ ...p, maximizerDriveDb: Number(e.target.value) }))}
                    className="w-full accent-studio-red"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between font-mono text-xs">
                    <span className="text-white/70">True Peak Ceiling (dBTP)</span>
                    <span className="text-emerald-300 font-semibold">{params.maximizerCeilingDb.toFixed(1)} dBTP</span>
                  </div>
                  <input
                    type="range"
                    min={-2.0}
                    max={-0.1}
                    step={0.1}
                    value={params.maximizerCeilingDb}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, maximizerCeilingDb: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-400"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* TAB 2: HUMAN ENGINEER STEM MIXING & MASTERING SUBMISSIONS         */}
      {/* ================================================================= */}
      {activeTab === 'stems' && (
        <div className="flex flex-col gap-6">
          {orderNotice && (
            <div className="rounded-md bg-studio-black text-white px-4 py-3 flex items-center gap-2 font-label text-label-sm">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{orderNotice}</span>
            </div>
          )}

          {/* 3 Service Tiers */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SERVICE_PACKAGES.map((pkg) => {
              const active = serviceTier === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setServiceTier(pkg.id)}
                  className={`rounded-xl p-5 text-left border transition-all flex flex-col justify-between gap-3 ${
                    active
                      ? 'bg-studio-black text-white border-studio-red ring-2 ring-studio-red/30'
                      : 'bg-white text-light-on-surface border-light-outline-variant hover:border-studio-black'
                  }`}
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-studio-red uppercase">
                        {pkg.turnaround}
                      </span>
                      {pkg.badge && (
                        <span className="rounded-full bg-amber-400 text-studio-black px-2 py-0.5 font-mono text-[10px] font-bold">
                          {pkg.badge}
                        </span>
                      )}
                    </div>
                    <h3 className="font-headline text-title-md">{pkg.name}</h3>
                    <p
                      className={`font-body text-xs ${
                        active ? 'text-studio-muted' : 'text-light-on-surface-variant'
                      }`}
                    >
                      {pkg.desc}
                    </p>
                  </div>
                  <p className="font-headline text-xl tabular-nums">
                    {formatXAF(pkg.priceXaf)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Stem Upload Form */}
          <form
            onSubmit={(e) => void handleSubmitStems(e)}
            className="rounded-xl bg-white border border-light-outline-variant p-5 sm:p-6 flex flex-col gap-4"
          >
            <div>
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Submit Your Stems to Lungobay Studio Engineers
              </h2>
              <p className="font-body text-xs text-light-on-surface-variant mt-0.5">
                Upload your multi-track stems (.ZIP / .RAR / .WAV / .MP3 up to 50 MB) stored safely in our vault.
              </p>
            </div>

            <label className="rounded-lg border-2 border-dashed border-light-outline-variant bg-light-surface-container-low p-5 flex flex-col sm:flex-row items-center justify-between gap-3 cursor-pointer hover:border-studio-red transition-colors">
              <div className="flex items-center gap-3 min-w-0">
                <FileArchive className="w-7 h-7 text-studio-red shrink-0" />
                <div className="min-w-0">
                  <p className="font-title text-sm text-light-on-surface truncate">
                    {stemsFile ? stemsFile.name : 'Upload Stems Package (ZIP / RAR / WAV / MP3)'}
                  </p>
                  <p className="font-body text-xs text-light-on-surface-variant">
                    {stemsFile
                      ? `${(stemsFile.size / (1024 * 1024)).toFixed(2)} MB · Ready to upload`
                      : 'Export dry stems at 44.1kHz/24-bit WAV inside a ZIP or attach your stereo bounce'}
                  </p>
                </div>
              </div>
              <span className="rounded-md bg-studio-black text-white px-4 py-2 font-label text-xs shrink-0">
                Choose Stems File
              </span>
              <input
                type="file"
                accept=".zip,.rar,.7z,audio/*,.wav,.mp3,.flac,.m4a"
                className="hidden"
                onChange={(e) => setStemsFile(e.target.files?.[0] || null)}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Track / Project Title *</label>
                <input
                  type="text"
                  required
                  value={trackTitle}
                  onChange={(e) => setTrackTitle(e.target.value)}
                  placeholder="e.g. Bamenda Sunrise (Final Stems)"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Artist Name *</label>
                <input
                  type="text"
                  required
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  placeholder="Artist name"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Email (for delivery)</label>
                <input
                  type="email"
                  value={artistEmail}
                  onChange={(e) => setArtistEmail(e.target.value)}
                  placeholder="artist@email.com"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Genre</label>
                <input
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Tempo (BPM)</label>
                <input
                  type="number"
                  min={60}
                  max={200}
                  value={bpm}
                  onChange={(e) => setBpm(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">
                  Reference Song Link (optional)
                </label>
                <input
                  type="text"
                  value={referenceUrl}
                  onChange={(e) => setReferenceUrl(e.target.value)}
                  placeholder="e.g. Spotify / YouTube link for loudness & vocal vibe"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">
                  Notes for Mixing / Mastering Engineer
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Heavy 808 punch, crisp auto-tuned hook, warm radio-ready vocals..."
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm resize-none"
                />
              </div>
            </div>

            {orderError && <p className="font-body text-xs text-studio-red">{orderError}</p>}

            <button
              type="submit"
              disabled={submittingOrder}
              className="self-start inline-flex items-center gap-2 rounded-md bg-studio-red text-white px-6 py-3 font-label text-label-lg hover:bg-studio-red-hover disabled:opacity-60"
            >
              {submittingOrder && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {submittingOrder
                  ? 'Uploading Stems...'
                  : `Submit Stems & Proceed to Fapshi MoMo (${formatXAF(
                      SERVICE_PACKAGES.find((p) => p.id === serviceTier)?.priceXaf || 25000
                    )})`}
              </span>
            </button>
          </form>

          {/* Inline Fapshi Checkout Box for Unpaid Mix Order */}
          {payingOrder && (
            <div className="rounded-xl bg-studio-black text-white border border-studio-red p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] text-studio-red uppercase">
                    Fapshi {fapshiStatus?.env.toUpperCase() || 'LIVE'} Checkout
                  </span>
                  <h3 className="font-headline text-title-md">
                    Pay for &quot;{payingOrder.trackTitle}&quot; — {payingOrder.serviceLabel}
                  </h3>
                </div>
                <span className="font-headline text-xl text-amber-300 tabular-nums">
                  {formatXAF(payingOrder.amountXaf)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 max-w-md">
                {[
                  { id: 'mtn' as PaymentMethod, label: 'MTN MoMo' },
                  { id: 'orange' as PaymentMethod, label: 'Orange Money' },
                  { id: 'fapshi' as PaymentMethod, label: 'Fapshi Web' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPayMethod(m.id)}
                    className={`rounded-md py-2 font-label text-xs ${
                      payMethod === m.id
                        ? 'bg-studio-red text-white'
                        : 'bg-studio-elevated border border-studio-border text-studio-muted'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {payMethod !== 'fapshi' && (
                  <input
                    type="tel"
                    value={payPhone}
                    onChange={(e) => setPayPhone(e.target.value)}
                    placeholder="677412890"
                    className="rounded-md bg-studio-elevated border border-studio-border px-3 py-2 font-mono text-sm text-white w-52"
                  />
                )}
                <button
                  type="button"
                  disabled={payBusy}
                  onClick={() => void handlePayMixOrder()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-studio-red text-white px-5 py-2 font-label text-xs hover:bg-studio-red-hover disabled:opacity-60"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>{payBusy ? 'Connecting...' : `Pay ${formatXAF(payingOrder.amountXaf)}`}</span>
                </button>
                {payTxId && (
                  <button
                    type="button"
                    disabled={payBusy}
                    onClick={() => void handleVerifyMixPay()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-white text-studio-black px-4 py-2 font-label text-xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${payBusy ? 'animate-spin' : ''}`} />
                    <span>Verify Payment</span>
                  </button>
                )}
                {payHostedUrl && (
                  <a
                    href={payHostedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-label text-xs text-amber-300 underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Fapshi Link</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPayingOrder(null)}
                  className="font-label text-xs text-studio-muted hover:text-white ml-auto"
                >
                  Pay Later
                </button>
              </div>
              {payMsg && <p className="font-body text-xs text-amber-300">{payMsg}</p>}
            </div>
          )}

          {/* My Submitted Mix & Master Projects */}
          <section className="flex flex-col gap-3">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              My Stem Submissions &amp; Master Deliveries ({orders.length})
            </h2>
            {orders.length === 0 ? (
              <div className="rounded-lg bg-white border border-light-outline-variant p-8 text-center font-body text-sm text-light-on-surface-variant">
                No stem projects submitted yet. Upload your stems above or try the free Ozone Online Mastering Console!
              </div>
            ) : (
              <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-title text-title-md text-light-on-surface">
                          {ord.trackTitle}
                        </span>
                        <span className="rounded bg-light-surface-container-low px-2 py-0.5 font-mono text-[11px]">
                          {ord.serviceLabel}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${
                            ord.orderStatus === 'mastered_ready'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : ord.orderStatus === 'in_progress'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {ord.orderStatus.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="font-label text-xs text-light-on-surface-variant mt-0.5">
                        {ord.artistName} · {ord.genre} · {ord.bpm} BPM · {formatXAF(ord.amountXaf)} (
                        {ord.paymentStatus})
                        {ord.stemsFilename ? ` · Stems: ${ord.stemsFilename}` : ''}
                      </p>
                      {ord.engineerNotes && (
                        <p className="font-body text-xs text-emerald-700 mt-1">
                          Engineer Note: {ord.engineerNotes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {ord.paymentStatus === 'UNPAID' && (
                        <button
                          type="button"
                          onClick={() => setPayingOrder(ord)}
                          className="rounded-md bg-studio-red text-white px-3.5 py-2 font-label text-xs hover:bg-studio-red-hover"
                        >
                          Pay via MoMo
                        </button>
                      )}
                      {ord.hasMasteredFile ? (
                        <a
                          href={`/api/mixing/orders/${encodeURIComponent(ord.id)}/master`}
                          className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 text-white px-3.5 py-2 font-label text-xs hover:bg-emerald-700"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Master</span>
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-label text-xs text-light-on-surface-variant">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Awaiting Master</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
