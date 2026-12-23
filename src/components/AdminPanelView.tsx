import { useState, useEffect, FormEvent } from 'react';
import {
  ArrowLeft,
  Shield,
  Sliders,
  Users,
  Disc3,
  Receipt,
  CheckCircle2,
  Loader2,
  Trash2,
  Star,
  BadgeCheck,
  TrendingUp,
  Banknote,
  Mail,
  LogOut,
  RefreshCw,
  Database,
  Download,
  FileAudio,
  ShieldCheck,
  Clock,
  AlertTriangle,
  ExternalLink,
  Fingerprint,
  Volume2,
  Play,
} from 'lucide-react';
import { AccountTier, AuthUser, PlatformFeeConfig, VoiceTagPosition } from '../types';
import { AdminOverviewPayload, api, ApiError, DatabaseStatsPayload } from '../api/client';
import { formatXAF } from '../data/catalog';
import { LanguageToggle, useI18n } from '../i18n';
import { TierBadge } from './TierBadge';
import { audioEngine } from '../utils/audioEngine';

type AdminTab = 'overview' | 'rights' | 'mixing' | 'fees' | 'users' | 'catalog' | 'ledger' | 'database';

interface AdminPanelViewProps {
  user: AuthUser | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onBackToDiscover: () => void;
  onPlatformMutated: () => Promise<void>;
}

export function AdminPanelView({
  user,
  onOpenAuth,
  onLogout,
  onBackToDiscover,
  onPlatformMutated,
}: AdminPanelViewProps) {
  const { lang } = useI18n();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const [dbStats, setDbStats] = useState<DatabaseStatsPayload | null>(null);
  const [backingUp, setBackingUp] = useState(false);
  const [syncingMedia, setSyncingMedia] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Fee form state
  const [feeForm, setFeeForm] = useState<PlatformFeeConfig | null>(null);
  const [savingFees, setSavingFees] = useState(false);
  const [simBeatPrice, setSimBeatPrice] = useState('15000');
  const [simWithdrawAmt, setSimWithdrawAmt] = useState('50000');
  const [simWithdrawNet, setSimWithdrawNet] = useState<'mtn' | 'orange'>('mtn');

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 4000);
  };

  const loadAdminData = async () => {
    setLoading(true);
    setError('');
    try {
      const [res, dbRes] = await Promise.all([api.getAdminOverview(), api.getDatabaseStats()]);
      setData(res);
      setDbStats(dbRes);
      setFeeForm(res.feeConfig);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load admin dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.isAdmin) {
      void loadAdminData();
    }
  }, [user?.id, user?.isAdmin]);

  if (!user || !user.isAdmin) {
    return (
      <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
        <header className="px-4 sm:px-6 py-4 bg-studio-black text-white border-b border-studio-border">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <button
              type="button"
              onClick={onBackToDiscover}
              className="inline-flex items-center gap-2 text-studio-muted hover:text-white"
            >
              <ArrowLeft className="w-5 h-5" />
              <span className="font-label text-label-lg">
                {lang === 'fr' ? 'Retour à Découvrir' : 'Back to Discover'}
              </span>
            </button>
            <LanguageToggle variant="dark" />
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-lg bg-white border border-light-outline-variant p-8 text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-md bg-studio-black text-white flex items-center justify-center">
              <Shield className="w-6 h-6 text-studio-red" />
            </div>
            <h1 className="font-headline text-headline-md text-light-on-surface">
              Lungobay Admin Control Panel
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {user
                ? `Signed in as ${user.email}, which does not have Administrator privileges.`
                : 'Sign in with an Administrator account (admin@lungobay.cm) to manage platform profit margins, Fapshi/MoMo fees, artists, and catalog moderation.'}
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="w-full rounded-md bg-studio-red text-white px-6 py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors"
            >
              Sign In as Admin
            </button>
          </div>
        </main>
      </div>
    );
  }

  const handleSaveFees = async (e: FormEvent) => {
    e.preventDefault();
    if (!feeForm) return;
    setSavingFees(true);
    try {
      const res = await api.updateAdminFees(feeForm);
      setFeeForm(res.feeConfig);
      setData((prev) => (prev ? { ...prev, feeConfig: res.feeConfig } : prev));
      await onPlatformMutated();
      showNotice('Platform profit & Fapshi/MoMo fee rates saved live.');
    } catch (err) {
      showNotice(err instanceof ApiError ? err.message : 'Failed to save fee settings.');
    } finally {
      setSavingFees(false);
    }
  };

  // Live Simulator calculations
  const activeFees = feeForm || data?.feeConfig;
  const beatGross = Math.max(0, Number(simBeatPrice) || 0);
  const simFapshiCol = Math.round((beatGross * (activeFees?.fapshiCollectionFeePct ?? 3)) / 100);
  const simBeatProfit = Math.round((beatGross * (activeFees?.beatPlatformProfitPct ?? 12)) / 100);
  const simCreatorBeatNet = Math.max(0, beatGross - simFapshiCol - simBeatProfit);

  const wGross = Math.max(0, Number(simWithdrawAmt) || 0);
  const simFapshiOut = Math.round((wGross * (activeFees?.fapshiPayoutFeePct ?? 0)) / 100);
  const simMomoOutPct =
    simWithdrawNet === 'orange'
      ? (activeFees?.orangeMomoFeePct ?? 1.5)
      : (activeFees?.mtnMomoFeePct ?? 1.5);
  const simMomoOut = Math.round((wGross * simMomoOutPct) / 100);
  const simPlatOut = Math.round((wGross * (activeFees?.platformPayoutFeePct ?? 0)) / 100);
  const simNetOut = Math.max(0, wGross - simFapshiOut - simMomoOut - simPlatOut);

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      {/* Admin Top Header */}
      <header className="px-4 sm:px-6 py-4 bg-studio-black text-white border-b border-studio-border sticky top-0 z-20">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToDiscover}
              className="w-8 h-8 rounded-md hover:bg-studio-elevated text-studio-muted hover:text-white flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-8 h-8 rounded-md bg-studio-red text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="font-headline text-title-md text-white block truncate">
                Lungobay Admin Control Panel
              </span>
              <span className="font-mono text-[11px] text-studio-muted block truncate">
                {user.email} · Fapshi {data?.fapshi.env.toUpperCase() || 'SANDBOX'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              className="inline-flex items-center gap-1.5 rounded-md bg-studio-elevated border border-studio-border text-white px-3 py-1.5 font-label text-label-sm hover:border-studio-red"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <LanguageToggle variant="dark" />
            <button
              type="button"
              onClick={onLogout}
              title="Sign out"
              className="w-8 h-8 rounded-md bg-studio-elevated border border-studio-border text-studio-muted hover:text-white flex items-center justify-center"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Admin Tab Bar */}
      <div className="bg-white border-b border-light-outline-variant px-4 sm:px-6 sticky top-[65px] z-10">
        <div className="max-w-6xl mx-auto flex items-center gap-1 overflow-x-auto no-scrollbar py-2">
          {(() => {
            const pendingRightsCount =
              data?.tracks.filter((tr) => tr.ownershipStatus === 'pending').length ?? 0;
            return [
              { id: 'overview' as AdminTab, label: 'Profit & Overview', icon: TrendingUp },
              {
                id: 'rights' as AdminTab,
                label:
                  pendingRightsCount > 0
                    ? `Rights & Authenticity (${pendingRightsCount} pending)`
                    : 'Rights & Authenticity',
                icon: ShieldCheck,
              },
              {
                id: 'mixing' as AdminTab,
                label: `Mix & Master (${data?.mixOrders?.length ?? 0})`,
                icon: FileAudio,
              },
              { id: 'fees' as AdminTab, label: 'Fees & Commissions', icon: Sliders },
              { id: 'users' as AdminTab, label: `Artists & Users (${data?.users.length ?? 0})`, icon: Users },
              { id: 'catalog' as AdminTab, label: `Catalog (${data?.tracks.length ?? 0})`, icon: Disc3 },
              { id: 'ledger' as AdminTab, label: 'Fapshi & Email Ledger', icon: Receipt },
              { id: 'database' as AdminTab, label: 'Safe Database & Backups', icon: Database },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md font-label text-label-sm whitespace-nowrap transition-colors ${
                  tab === id
                    ? 'bg-studio-black text-white'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ));
          })()}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 pb-16 flex flex-col gap-6">
        {notice && (
          <div className="rounded-md bg-studio-black text-white px-4 py-3 flex items-center gap-2 font-label text-label-sm">
            <CheckCircle2 className="w-4 h-4 text-studio-red shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-studio-red font-body text-sm">
            {error}
          </div>
        )}

        {!data ? (
          <div className="py-16 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-studio-red" />
          </div>
        ) : (
          <>
            {/* OVERVIEW TAB */}
            {tab === 'overview' && (
              <div className="flex flex-col gap-6">
                {/* Profit Hero Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-lg bg-studio-black text-white border border-studio-border p-5 flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-studio-red">
                      Lungobay Net Profit
                    </span>
                    <p className="font-headline text-headline-lg tabular-nums">
                      {formatXAF(data.stats.platformTotalProfitXaf)}
                    </p>
                    <p className="font-mono text-[11px] text-studio-muted">
                      Beats: {formatXAF(data.stats.beatSalesProfitXaf)} · Songs:{' '}
                      {formatXAF(data.stats.songSalesProfitXaf)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-white border border-light-outline-variant p-5 flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Gross Sales Volume
                    </span>
                    <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                      {formatXAF(data.stats.grossVolumeXaf)}
                    </p>
                    <p className="font-mono text-[11px] text-light-on-surface-variant">
                      {data.stats.successfulSalesCount} confirmed Fapshi orders
                    </p>
                  </div>

                  <div className="rounded-lg bg-white border border-light-outline-variant p-5 flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Fapshi + MoMo Fees
                    </span>
                    <p className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                      {formatXAF(data.stats.fapshiTotalFeesXaf + data.stats.momoWithdrawalFeesXaf)}
                    </p>
                    <p className="font-mono text-[11px] text-light-on-surface-variant">
                      Fapshi: {formatXAF(data.stats.fapshiTotalFeesXaf)} · MoMo:{' '}
                      {formatXAF(data.stats.momoWithdrawalFeesXaf)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-white border border-light-outline-variant p-5 flex flex-col gap-1.5">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Creator Wallets Pending
                    </span>
                    <p className="font-headline text-headline-lg text-studio-red tabular-nums">
                      {formatXAF(data.stats.pendingCreatorWalletsXaf)}
                    </p>
                    <p className="font-mono text-[11px] text-light-on-surface-variant">
                      Disbursed net: {formatXAF(data.stats.totalDisbursedNetXaf)}
                    </p>
                  </div>
                </div>

                {/* Gateway & Active Fee Rates Snapshot */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-lg bg-white border border-light-outline-variant p-5 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-headline text-title-lg">Active Fee &amp; Profit Schedule</h2>
                      <button
                        type="button"
                        onClick={() => setTab('fees')}
                        className="font-label text-label-sm text-studio-red hover:underline"
                      >
                        Edit Rates
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 font-mono text-xs">
                      <div className="rounded bg-light-surface-container-low p-3">
                        <span className="text-light-on-surface-variant block">Beat Profit Margin</span>
                        <strong className="text-studio-red text-sm">
                          {data.feeConfig.beatPlatformProfitPct}%
                        </strong>
                      </div>
                      <div className="rounded bg-light-surface-container-low p-3">
                        <span className="text-light-on-surface-variant block">Song Profit Margin</span>
                        <strong className="text-studio-red text-sm">
                          {data.feeConfig.songPlatformProfitPct}%
                        </strong>
                      </div>
                      <div className="rounded bg-light-surface-container-low p-3">
                        <span className="text-light-on-surface-variant block">Fapshi Collection Fee</span>
                        <strong className="text-light-on-surface text-sm">
                          {data.feeConfig.fapshiCollectionFeePct}%
                        </strong>
                      </div>
                      <div className="rounded bg-light-surface-container-low p-3">
                        <span className="text-light-on-surface-variant block">Withdrawal MoMo Fees</span>
                        <strong className="text-light-on-surface text-sm">
                          MTN {data.feeConfig.mtnMomoFeePct}% · OM {data.feeConfig.orangeMomoFeePct}%
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-white border border-light-outline-variant p-5 flex flex-col gap-3">
                    <h2 className="font-headline text-title-lg">Fapshi &amp; Email Infrastructure</h2>
                    <div className="flex flex-col gap-2 text-xs font-mono">
                      <div className="flex justify-between py-1 border-b border-light-outline-variant">
                        <span className="text-light-on-surface-variant">Fapshi Environment</span>
                        <span className="uppercase font-semibold">{data.fapshi.env}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-light-outline-variant">
                        <span className="text-light-on-surface-variant">Collections API</span>
                        <span>
                          {data.fapshi.collectionConfigured
                            ? `Connected (${data.fapshi.collectionApiUserMasked})`
                            : 'Not Configured (.env)'}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-light-outline-variant">
                        <span className="text-light-on-surface-variant">Payouts API</span>
                        <span>
                          {data.fapshi.payoutConfigured
                            ? `Connected (${data.fapshi.payoutApiUserMasked})`
                            : 'Not Configured (.env)'}
                        </span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-light-outline-variant">
                        <span className="text-light-on-surface-variant">SMTP Email Delivery</span>
                        <span>{data.fapshi.smtpConfigured ? 'Configured' : 'Link-Ready (Set SMTP in .env)'}</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-light-on-surface-variant">Webhook Endpoint</span>
                        <span className="truncate max-w-[260px]">{data.fapshi.webhookUrl}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* RIGHTS & OWNERSHIP AUTHENTICITY REVIEW TAB */}
            {tab === 'rights' && (
              <div className="flex flex-col gap-4">
                <div className="rounded-lg bg-studio-black text-white border border-studio-border p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="font-label text-label-sm text-studio-red">
                      Copyright &amp; Master Ownership Verification Gate
                    </span>
                    <h2 className="font-headline text-headline-md mt-0.5">
                      Song &amp; Beat Authenticity Queue
                    </h2>
                    <p className="font-body text-sm text-studio-muted mt-1">
                      Only tracks marked <strong>Verified</strong> can be purchased or licensed on Lungobay. Duplicate SHA-256 audio masters are blocked automatically at upload.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs">
                    <span className="rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 px-3 py-1.5">
                      Pending: {data.tracks.filter((x) => x.ownershipStatus === 'pending').length}
                    </span>
                    <span className="rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 px-3 py-1.5">
                      Verified: {data.tracks.filter((x) => (x.ownershipStatus || 'verified') === 'verified').length}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
                  {[...data.tracks]
                    .sort((a, b) => {
                      const rank = (s?: string) => (s === 'pending' ? 0 : s === 'rejected' ? 1 : 2);
                      return rank(a.ownershipStatus) - rank(b.ownershipStatus);
                    })
                    .map((tr) => {
                      const st = tr.ownershipStatus || 'verified';
                      return (
                        <div
                          key={tr.id}
                          className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-light-surface-container-low/40"
                        >
                          <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-title text-title-md text-light-on-surface">
                                {tr.title}
                              </span>
                              <span className="font-mono text-[11px] uppercase px-2 py-0.5 rounded bg-light-surface-container-low text-light-on-surface-variant">
                                {tr.kind} · {formatXAF(tr.price)}
                              </span>
                              {st === 'verified' ? (
                                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5 font-label text-xs">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>Verified Authentic</span>
                                </span>
                              ) : st === 'rejected' ? (
                                <span className="inline-flex items-center gap-1 rounded bg-red-50 border border-red-200 text-studio-red px-2 py-0.5 font-label text-xs">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>Rejected</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-300 text-amber-800 px-2 py-0.5 font-label text-xs">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>Pending Verification (Sales Locked)</span>
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-light-on-surface-variant">
                              <span>
                                Artist: <strong className="text-light-on-surface">{tr.artist}</strong> ({tr.city})
                              </span>
                              <span>
                                Rights Holder:{' '}
                                <strong className="text-light-on-surface">
                                  {tr.rightsHolderName || tr.artist}
                                </strong>
                              </span>
                              <span>
                                Proof Type:{' '}
                                <strong className="text-light-on-surface">
                                  {tr.proofType || 'sonacam_cert'}
                                </strong>
                              </span>
                              {tr.isrcCode && (
                                <span className="font-mono">ISRC: {tr.isrcCode}</span>
                              )}
                            </div>

                            {tr.audioSha256 && (
                              <p className="font-mono text-[11px] text-light-on-surface-variant flex items-center gap-1 truncate">
                                <Fingerprint className="w-3.5 h-3.5 text-studio-red shrink-0" />
                                <span className="truncate">SHA-256: {tr.audioSha256}</span>
                              </p>
                            )}

                            {tr.rejectionReason && st === 'rejected' && (
                              <p className="font-body text-xs text-studio-red">
                                Reason: {tr.rejectionReason}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {tr.proofDocumentUrl && (
                              <a
                                href={tr.proofDocumentUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded border border-light-outline-variant bg-white px-3 py-1.5 font-label text-xs text-light-on-surface hover:border-studio-black"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>View Proof Doc</span>
                              </a>
                            )}

                            {st !== 'verified' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const res = await api.reviewOwnership(tr.id, { status: 'verified' });
                                    setData((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            tracks: prev.tracks.map((item) =>
                                              item.id === tr.id ? res.track : item
                                            ),
                                          }
                                        : prev
                                    );
                                    await onPlatformMutated();
                                    showNotice(
                                      `Verified ownership for "${tr.title}" — commercial sales unlocked.`
                                    );
                                  } catch (err) {
                                    showNotice(err instanceof ApiError ? err.message : 'Approval failed.');
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded bg-emerald-600 text-white px-3.5 py-1.5 font-label text-xs hover:bg-emerald-700 transition-colors"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>Approve &amp; Unlock Sales</span>
                              </button>
                            )}

                            {st !== 'rejected' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const reason = window.prompt(
                                    `Reason for rejecting ownership proof for "${tr.title}"?`,
                                    'Insufficient copyright proof — please upload SONACAM certificate or DAW project stems.'
                                  );
                                  if (reason === null) return;
                                  try {
                                    const res = await api.reviewOwnership(tr.id, {
                                      status: 'rejected',
                                      reason,
                                    });
                                    setData((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            tracks: prev.tracks.map((item) =>
                                              item.id === tr.id ? res.track : item
                                            ),
                                          }
                                        : prev
                                    );
                                    await onPlatformMutated();
                                    showNotice(
                                      `Rejected ownership proof for "${tr.title}" — sales remain locked.`
                                    );
                                  } catch (err) {
                                    showNotice(err instanceof ApiError ? err.message : 'Rejection failed.');
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 text-studio-red px-3 py-1.5 font-label text-xs hover:bg-studio-red hover:text-white transition-colors"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* MIX & MASTERING STEM ORDERS FULFILLMENT TAB */}
            {tab === 'mixing' && (
              <div className="flex flex-col gap-4">
                <div className="rounded-lg bg-studio-black text-white border border-studio-border p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="font-label text-label-sm text-studio-red">
                      Lungobay Audio Engineering Queue
                    </span>
                    <h2 className="font-headline text-headline-md mt-0.5">
                      Mix &amp; Mastering Stem Orders ({data.mixOrders?.length ?? 0})
                    </h2>
                    <p className="font-body text-sm text-studio-muted mt-1">
                      Download artist stems, mark orders In Progress, and upload the finished mastered WAV/MP3 straight back to the artist.
                    </p>
                  </div>
                </div>

                <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
                  {!data.mixOrders || data.mixOrders.length === 0 ? (
                    <p className="p-8 text-center font-body text-sm text-light-on-surface-variant">
                      No stem mix/mastering orders submitted yet.
                    </p>
                  ) : (
                    data.mixOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="flex flex-col gap-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-title text-title-md text-light-on-surface">
                              {ord.trackTitle}
                            </span>
                            <span className="rounded bg-light-surface-container-low px-2 py-0.5 font-mono text-xs">
                              {ord.serviceLabel} · {formatXAF(ord.amountXaf)} ({ord.paymentStatus})
                            </span>
                            <span className="rounded-full bg-studio-black text-white px-2.5 py-0.5 font-mono text-[10px] uppercase">
                              {ord.orderStatus.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="font-label text-xs text-light-on-surface-variant">
                            Artist: <strong>{ord.artistName}</strong> ({ord.artistEmail || 'no email'}) ·{' '}
                            {ord.genre} · {ord.bpm} BPM · Submitted {ord.createdAt}
                          </p>
                          {ord.notes && (
                            <p className="font-body text-xs text-light-on-surface-variant">
                              Artist Notes: {ord.notes}
                            </p>
                          )}
                          {ord.referenceUrl && (
                            <p className="font-mono text-[11px] text-studio-red truncate">
                              Ref: {ord.referenceUrl}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {ord.hasStems && (
                            <a
                              href={`/api/mixing/orders/${encodeURIComponent(ord.id)}/stems`}
                              className="inline-flex items-center gap-1 rounded border border-light-outline-variant bg-white px-3 py-1.5 font-label text-xs hover:border-studio-black"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download Stems</span>
                            </a>
                          )}
                          {ord.orderStatus === 'submitted' && (
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await api.deliverMixOrderMaster(ord.id, {
                                  orderStatus: 'in_progress',
                                  engineerNotes: 'Assigned to Lungobay Mastering Engineer.',
                                });
                                setData((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        mixOrders: (prev.mixOrders || []).map((x) =>
                                          x.id === ord.id ? res.order : x
                                        ),
                                      }
                                    : prev
                                );
                                showNotice(res.message);
                              }}
                              className="rounded border border-studio-black px-3 py-1.5 font-label text-xs hover:bg-studio-black hover:text-white"
                            >
                              Mark In Progress
                            </button>
                          )}
                          <label className="inline-flex items-center gap-1.5 rounded bg-emerald-600 text-white px-3.5 py-1.5 font-label text-xs hover:bg-emerald-700 cursor-pointer">
                            <FileAudio className="w-3.5 h-3.5" />
                            <span>
                              {ord.hasMasteredFile ? 'Replace Master' : 'Upload Finished Master'}
                            </span>
                            <input
                              type="file"
                              accept="audio/*,.wav,.mp3,.flac"
                              className="hidden"
                              onChange={async (e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                if (!f) return;
                                const note =
                                  window.prompt(
                                    `Optional engineer mastering note for "${ord.trackTitle}":`,
                                    'Mixed & mastered to -9.5 LUFS (-0.5 dBTP) — ready for Spotify, Apple Music & club playback!'
                                  ) || undefined;
                                try {
                                  const res = await api.deliverMixOrderMaster(ord.id, {
                                    orderStatus: 'mastered_ready',
                                    engineerNotes: note,
                                    masterFile: f,
                                  });
                                  setData((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          mixOrders: (prev.mixOrders || []).map((x) =>
                                            x.id === ord.id ? res.order : x
                                          ),
                                        }
                                      : prev
                                  );
                                  showNotice(res.message);
                                } catch (err) {
                                  showNotice(err instanceof ApiError ? err.message : 'Delivery failed.');
                                }
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* FEES & COMMISSIONS TAB */}
            {tab === 'fees' && feeForm && (
              <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-6 items-start">
                <form
                  onSubmit={(e) => void handleSaveFees(e)}
                  className="rounded-lg bg-white border border-light-outline-variant p-6 flex flex-col gap-5"
                >
                  <div>
                    <h2 className="font-headline text-headline-md">
                      Profit Margins, Fapshi Fees &amp; MoMo Withdrawal Fees
                    </h2>
                    <p className="font-body text-body-md text-light-on-surface-variant mt-1">
                      Deducted automatically on every beat/song sale and every creator MoMo payout.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-label-sm text-light-on-surface-variant">
                        Beat Platform Profit Commission (%)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={50}
                        value={feeForm.beatPlatformProfitPct}
                        onChange={(e) =>
                          setFeeForm({ ...feeForm, beatPlatformProfitPct: Number(e.target.value) })
                        }
                        className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-mono-md"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-label-sm text-light-on-surface-variant">
                        Song / EP Platform Profit Commission (%)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={50}
                        value={feeForm.songPlatformProfitPct}
                        onChange={(e) =>
                          setFeeForm({ ...feeForm, songPlatformProfitPct: Number(e.target.value) })
                        }
                        className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-mono-md"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-label-sm text-light-on-surface-variant">
                        Show Tickets Platform Profit Commission (%)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={50}
                        value={feeForm.ticketPlatformProfitPct ?? 8}
                        onChange={(e) =>
                          setFeeForm({ ...feeForm, ticketPlatformProfitPct: Number(e.target.value) })
                        }
                        className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-mono-md"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-label-sm text-light-on-surface-variant">
                        Fapshi Collection Fee (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={25}
                        value={feeForm.fapshiCollectionFeePct}
                        onChange={(e) =>
                          setFeeForm({ ...feeForm, fapshiCollectionFeePct: Number(e.target.value) })
                        }
                        className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-mono-md"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-label-sm text-light-on-surface-variant">
                        Fapshi Payout API Fee (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={20}
                        value={feeForm.fapshiPayoutFeePct}
                        onChange={(e) =>
                          setFeeForm({ ...feeForm, fapshiPayoutFeePct: Number(e.target.value) })
                        }
                        className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-mono-md"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-label-sm text-light-on-surface-variant">
                        MTN MoMo Withdrawal Fee (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={20}
                        value={feeForm.mtnMomoFeePct}
                        onChange={(e) =>
                          setFeeForm({ ...feeForm, mtnMomoFeePct: Number(e.target.value) })
                        }
                        className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-mono-md"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-label-sm text-light-on-surface-variant">
                        Orange Money Withdrawal Fee (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={20}
                        value={feeForm.orangeMomoFeePct}
                        onChange={(e) =>
                          setFeeForm({ ...feeForm, orangeMomoFeePct: Number(e.target.value) })
                        }
                        className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-mono-md"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-label-sm text-light-on-surface-variant">
                        Lungobay Withdrawal Fee (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        max={20}
                        value={feeForm.platformPayoutFeePct}
                        onChange={(e) =>
                          setFeeForm({ ...feeForm, platformPayoutFeePct: Number(e.target.value) })
                        }
                        className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-mono-md"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="font-label text-label-sm text-light-on-surface-variant">
                        Min Withdrawal (XAF)
                      </label>
                      <input
                        type="number"
                        min={100}
                        max={500000}
                        step={100}
                        value={feeForm.minPayoutXaf}
                        onChange={(e) =>
                          setFeeForm({ ...feeForm, minPayoutXaf: Number(e.target.value) })
                        }
                        className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-mono-md"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingFees}
                    className="self-start rounded-md bg-studio-red text-white px-6 py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors disabled:opacity-60"
                  >
                    {savingFees ? 'Saving...' : 'Save Live Fee & Profit Rules'}
                  </button>
                </form>

                {/* Live Profit & Withdrawal Simulator */}
                <aside className="rounded-lg bg-studio-black text-white border border-studio-border p-5 flex flex-col gap-4">
                  <h3 className="font-headline text-title-lg">Live Profit &amp; Fee Simulator</h3>

                  <div className="flex flex-col gap-2 border-b border-studio-border pb-4">
                    <label className="font-label text-label-sm text-studio-muted">
                      1. Sample Beat Sale Price (XAF)
                    </label>
                    <input
                      type="number"
                      value={simBeatPrice}
                      onChange={(e) => setSimBeatPrice(e.target.value)}
                      className="rounded-md bg-studio-elevated border border-studio-border px-3 py-2 font-mono text-mono-md text-white"
                    />
                    <div className="flex flex-col gap-1 font-mono text-xs pt-1">
                      <div className="flex justify-between text-studio-muted">
                        <span>Fapshi Fee ({feeForm.fapshiCollectionFeePct}%)</span>
                        <span>-{formatXAF(simFapshiCol)}</span>
                      </div>
                      <div className="flex justify-between text-studio-red font-semibold">
                        <span>Lungobay Profit ({feeForm.beatPlatformProfitPct}%)</span>
                        <span>+{formatXAF(simBeatProfit)}</span>
                      </div>
                      <div className="flex justify-between text-white font-semibold pt-1 border-t border-studio-border">
                        <span>Producer Net Credit</span>
                        <span>{formatXAF(simCreatorBeatNet)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <label className="font-label text-label-sm text-studio-muted">
                        2. Sample Creator Withdrawal (XAF)
                      </label>
                      <select
                        value={simWithdrawNet}
                        onChange={(e) => setSimWithdrawNet(e.target.value as 'mtn' | 'orange')}
                        className="rounded bg-studio-elevated border border-studio-border px-2 py-0.5 font-label text-xs text-white"
                      >
                        <option value="mtn">MTN MoMo</option>
                        <option value="orange">Orange Money</option>
                      </select>
                    </div>
                    <input
                      type="number"
                      value={simWithdrawAmt}
                      onChange={(e) => setSimWithdrawAmt(e.target.value)}
                      className="rounded-md bg-studio-elevated border border-studio-border px-3 py-2 font-mono text-mono-md text-white"
                    />
                    <div className="flex flex-col gap-1 font-mono text-xs pt-1">
                      <div className="flex justify-between text-studio-muted">
                        <span>Fapshi Payout Fee ({feeForm.fapshiPayoutFeePct}%)</span>
                        <span>-{formatXAF(simFapshiOut)}</span>
                      </div>
                      <div className="flex justify-between text-studio-muted">
                        <span>
                          {simWithdrawNet === 'mtn' ? 'MTN MoMo' : 'Orange'} Fee ({simMomoOutPct}%)
                        </span>
                        <span>-{formatXAF(simMomoOut)}</span>
                      </div>
                      <div className="flex justify-between text-studio-red">
                        <span>Platform Withdrawal Fee ({feeForm.platformPayoutFeePct}%)</span>
                        <span>-{formatXAF(simPlatOut)}</span>
                      </div>
                      <div className="flex justify-between text-white font-semibold pt-1 border-t border-studio-border">
                        <span>Net Sent to Artist Phone</span>
                        <span>{formatXAF(simNetOut)}</span>
                      </div>
                    </div>
                  </div>
                </aside>

                {/* Platform Voice Tag Studio Controls */}
                {data.voiceTagConfig && (
                  <div className="lg:col-span-2 rounded-lg bg-white border border-light-outline-variant p-6 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-md bg-studio-black text-white flex items-center justify-center">
                          <Volume2 className="w-5 h-5 text-studio-red" />
                        </div>
                        <div>
                          <h3 className="font-headline text-title-lg text-light-on-surface">
                            Lungobay Platform Voice Tag Engine
                          </h3>
                          <p className="font-body text-xs text-light-on-surface-variant">
                            Active file: <code>{data.voiceTagConfig.tagFilename}</code> · Applied automatically to all uploaded songs &amp; beats.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (data.voiceTagConfig) audioEngine.setVoiceTagConfig(data.voiceTagConfig);
                          audioEngine.previewVoiceTag();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-md bg-studio-black text-white px-4 py-2 font-label text-xs hover:bg-studio-red transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play Active Voice Tag</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 cursor-pointer font-label text-xs">
                        <input
                          type="checkbox"
                          checked={data.voiceTagConfig.enabled}
                          onChange={async (e) => {
                            const res = await api.updateAdminVoiceTag({ enabled: e.target.checked });
                            audioEngine.setVoiceTagConfig(res.voiceTagConfig);
                            setData((prev) =>
                              prev ? { ...prev, voiceTagConfig: res.voiceTagConfig } : prev
                            );
                            await onPlatformMutated();
                            showNotice(
                              `Platform Voice Tag ${res.voiceTagConfig.enabled ? 'ENABLED' : 'PAUSED'} globally.`
                            );
                          }}
                          className="accent-studio-red w-4 h-4"
                        />
                        <span>Enforce Voice Tag on All Platform Uploads</span>
                      </label>

                      <div className="flex items-center gap-2">
                        <span className="font-label text-xs text-light-on-surface-variant">
                          Default Placement:
                        </span>
                        <select
                          value={data.voiceTagConfig.defaultPosition}
                          onChange={async (e) => {
                            const pos = e.target.value as VoiceTagPosition;
                            const res = await api.updateAdminVoiceTag({ defaultPosition: pos });
                            audioEngine.setVoiceTagConfig(res.voiceTagConfig);
                            setData((prev) =>
                              prev ? { ...prev, voiceTagConfig: res.voiceTagConfig } : prev
                            );
                            await onPlatformMutated();
                            showNotice(`Default voice tag placement set to "${pos.toUpperCase()}".`);
                          }}
                          className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 font-label text-xs"
                        >
                          <option value="start">Start of Track</option>
                          <option value="end">End of Track</option>
                          <option value="both">Both Start &amp; End</option>
                        </select>
                      </div>

                      <label className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low px-3 py-1.5 font-label text-xs cursor-pointer hover:border-studio-black">
                        <FileAudio className="w-3.5 h-3.5 text-studio-red" />
                        <span>Upload Custom Studio Tag (WAV / MP3)</span>
                        <input
                          type="file"
                          accept="audio/wav,audio/mpeg,.wav,.mp3"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (!f) return;
                            try {
                              const res = await api.uploadAdminVoiceTag(f);
                              audioEngine.setVoiceTagConfig(res.voiceTagConfig);
                              setData((prev) =>
                                prev ? { ...prev, voiceTagConfig: res.voiceTagConfig } : prev
                              );
                              await onPlatformMutated();
                              showNotice(res.message);
                            } catch (err) {
                              showNotice(err instanceof ApiError ? err.message : 'Upload failed.');
                            }
                          }}
                        />
                      </label>

                      {data.voiceTagConfig.customTagUploaded && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await api.updateAdminVoiceTag({ resetToDefault: true });
                            audioEngine.setVoiceTagConfig(res.voiceTagConfig);
                            setData((prev) =>
                              prev ? { ...prev, voiceTagConfig: res.voiceTagConfig } : prev
                            );
                            await onPlatformMutated();
                            showNotice('Reset to built-in Lungobay studio voice tag.');
                          }}
                          className="font-label text-xs text-studio-red hover:underline"
                        >
                          Reset to Built-In Tag
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ARTISTS & USERS TAB */}
            {tab === 'users' && (
              <div className="rounded-lg bg-white border border-light-outline-variant overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                      <th className="py-3 px-4">Creator / User</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Account Tier</th>
                      <th className="py-3 px-4">MoMo Wallet</th>
                      <th className="py-3 px-4 text-right">Balance (XAF)</th>
                      <th className="py-3 px-4 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {data.users.map((u) => (
                      <tr key={u.id} className="hover:bg-light-surface-container-low/50">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-title text-title-md text-light-on-surface">
                              {u.name}
                            </span>
                            {u.verifiedMoMo && <BadgeCheck className="w-4 h-4 text-studio-red" />}
                            <TierBadge tier={u.accountTier} showFree />
                            {u.isAdmin && (
                              <span className="rounded bg-studio-black text-white px-1.5 py-0.5 font-mono text-[10px]">
                                ADMIN
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-xs text-light-on-surface-variant">
                            {u.email} · {u.city}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={u.role}
                            onChange={async (e) => {
                              const nextRole = e.target.value as AuthUser['role'];
                              try {
                                const res = await api.updateAdminUser(u.id, { role: nextRole });
                                setData((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        users: prev.users.map((item) =>
                                          item.id === u.id ? res.user : item
                                        ),
                                      }
                                    : prev
                                );
                                await onPlatformMutated();
                                showNotice(`Updated ${u.name} role to ${nextRole}.`);
                              } catch (err) {
                                showNotice(err instanceof ApiError ? err.message : 'Update failed.');
                              }
                            }}
                            className="rounded border border-light-outline-variant bg-white px-2 py-1 font-label text-xs"
                          >
                            <option value="listener">Listener</option>
                            <option value="artist">Artist</option>
                            <option value="producer">Producer</option>
                            <option value="artist_producer">Artist &amp; Producer</option>
                            <option value="promoter">Show Promoter</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            aria-label={`Account tier for ${u.name}`}
                            value={u.accountTier || 'free'}
                            onChange={async (e) => {
                              const nextTier = e.target.value as AccountTier;
                              try {
                                const res = await api.updateAdminUser(u.id, { accountTier: nextTier });
                                setData((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        users: prev.users.map((item) =>
                                          item.id === u.id ? res.user : item
                                        ),
                                      }
                                    : prev
                                );
                                await onPlatformMutated();
                                showNotice(`Updated ${u.name} account tier to ${nextTier.toUpperCase()}.`);
                              } catch (err) {
                                showNotice(err instanceof ApiError ? err.message : 'Tier update failed.');
                              }
                            }}
                            className="rounded border border-light-outline-variant bg-white px-2 py-1 font-label text-xs uppercase"
                          >
                            <option value="free">Free</option>
                            <option value="featured">Featured</option>
                            <option value="gold">Gold</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-light-on-surface-variant">
                          {u.momoNetwork.toUpperCase()} · {u.momoMasked}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-mono-sm font-semibold tabular-nums">
                          {formatXAF(u.walletBalance)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await api.updateAdminUser(u.id, {
                                  verifiedMoMo: !u.verifiedMoMo,
                                });
                                setData((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        users: prev.users.map((item) =>
                                          item.id === u.id ? res.user : item
                                        ),
                                      }
                                    : prev
                                );
                                await onPlatformMutated();
                                showNotice(
                                  `${u.name} MoMo verification ${res.user.verifiedMoMo ? 'enabled' : 'removed'}.`
                                );
                              }}
                              className="rounded border border-light-outline-variant px-2.5 py-1 font-label text-xs hover:bg-studio-black hover:text-white transition-colors"
                            >
                              {u.verifiedMoMo ? 'Unverify' : 'Verify MoMo'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* CATALOG MODERATION TAB */}
            {tab === 'catalog' && (
              <div className="rounded-lg bg-white border border-light-outline-variant overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
                      <th className="py-3 px-4">Release</th>
                      <th className="py-3 px-4">Type · Genre</th>
                      <th className="py-3 px-4 text-right">Price</th>
                      <th className="py-3 px-4 text-right">Sales / Streams</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {data.tracks.map((tr) => (
                      <tr key={tr.id} className="hover:bg-light-surface-container-low/50">
                        <td className="py-3 px-4">
                          <p className="font-title text-title-md text-light-on-surface">{tr.title}</p>
                          <p className="font-label text-xs text-light-on-surface-variant">
                            {tr.artist} · {tr.city}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-label text-xs text-light-on-surface-variant uppercase">
                          {tr.kind} · {tr.genre}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-mono-sm tabular-nums">
                          {formatXAF(tr.price)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-light-on-surface-variant tabular-nums">
                          {tr.buys} sales · {tr.streams.toLocaleString('en-US')} plays
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <label
                              title="Upload real HD audio master into SQLite database"
                              className="inline-flex items-center gap-1 rounded px-2.5 py-1 font-label text-xs border border-light-outline-variant text-light-on-surface hover:border-studio-red hover:text-studio-red cursor-pointer"
                            >
                              <FileAudio className="w-3 h-3" />
                              <span>{tr.audioUrl ? 'Replace HD' : 'Upload HD'}</span>
                              <input
                                type="file"
                                accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!file) return;
                                  try {
                                    const res = await api.uploadTrackAudio(tr.id, file);
                                    setData((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            tracks: prev.tracks.map((item) =>
                                              item.id === tr.id ? res.track : item
                                            ),
                                          }
                                        : prev
                                    );
                                    await onPlatformMutated();
                                    showNotice(
                                      `Uploaded HD master "${file.name}" for "${tr.title}" into SQLite.`
                                    );
                                  } catch (err) {
                                    showNotice(
                                      err instanceof ApiError ? err.message : 'Upload failed.'
                                    );
                                  }
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await api.updateAdminTrack(tr.id, {
                                  featuredInFresh: !tr.featuredInFresh,
                                });
                                setData((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        tracks: prev.tracks.map((item) =>
                                          item.id === tr.id ? res.track : item
                                        ),
                                      }
                                    : prev
                                );
                                await onPlatformMutated();
                                showNotice(
                                  `"${tr.title}" ${res.track.featuredInFresh ? 'featured on Discover' : 'removed from Featured'}.`
                                );
                              }}
                              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-label text-xs border transition-colors ${
                                tr.featuredInFresh
                                  ? 'bg-studio-black text-white border-studio-black'
                                  : 'border-light-outline-variant text-light-on-surface hover:border-studio-black'
                              }`}
                            >
                              <Star className="w-3 h-3" />
                              <span>{tr.featuredInFresh ? 'Featured' : 'Feature'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Delete "${tr.title}" from Lungobay?`)) return;
                                await api.deleteAdminTrack(tr.id);
                                setData((prev) =>
                                  prev
                                    ? { ...prev, tracks: prev.tracks.filter((x) => x.id !== tr.id) }
                                    : prev
                                );
                                await onPlatformMutated();
                                showNotice(`Deleted "${tr.title}".`);
                              }}
                              className="p-1.5 rounded border border-light-outline-variant text-light-on-surface-variant hover:text-studio-red hover:border-studio-red"
                              title="Delete release"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* LEDGER TAB (TRANSACTIONS, PAYOUTS & EMAIL DELIVERIES) */}
            {tab === 'ledger' && (
              <div className="flex flex-col gap-6">
                {/* Sales Ledger */}
                <section className="flex flex-col gap-2">
                  <h2 className="font-headline text-title-lg flex items-center gap-2">
                    <Receipt className="w-5 h-5 text-studio-red" />
                    Fapshi Collections &amp; Profit Ledger ({data.transactions.length})
                  </h2>
                  <div className="rounded-lg bg-white border border-light-outline-variant overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-light-outline-variant font-label text-light-on-surface-variant">
                          <th className="py-2.5 px-3">Item / Ref</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Gross</th>
                          <th className="py-2.5 px-3 text-right">Fapshi Fee</th>
                          <th className="py-2.5 px-3 text-right">Our Profit</th>
                          <th className="py-2.5 px-3 text-right">Creator Net</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant font-mono">
                        {data.transactions.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-6 text-center font-body text-light-on-surface-variant">
                              No Fapshi collection transactions yet.
                            </td>
                          </tr>
                        ) : (
                          data.transactions.map((tx) => (
                            <tr key={tx.id}>
                              <td className="py-2.5 px-3">
                                <span className="font-sans font-medium text-light-on-surface block">
                                  {tx.title} ({tx.itemType})
                                </span>
                                <span className="text-[11px] text-light-on-surface-variant">
                                  {tx.fapshiTransId || tx.id} · {tx.purchasedAt}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">{tx.status || 'SUCCESSFUL'}</td>
                              <td className="py-2.5 px-3 text-right">{formatXAF(tx.amount)}</td>
                              <td className="py-2.5 px-3 text-right text-light-on-surface-variant">
                                {formatXAF(tx.fapshiFee)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-studio-red font-semibold">
                                +{formatXAF(tx.platformFee)}
                              </td>
                              <td className="py-2.5 px-3 text-right">{formatXAF(tx.artistShare)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Payouts Ledger */}
                <section className="flex flex-col gap-2">
                  <h2 className="font-headline text-title-lg flex items-center gap-2">
                    <Banknote className="w-5 h-5 text-studio-red" />
                    Creator MoMo Withdrawals ({data.payouts.length})
                  </h2>
                  <div className="rounded-lg bg-white border border-light-outline-variant overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-light-outline-variant font-label text-light-on-surface-variant">
                          <th className="py-2.5 px-3">Creator / Destination</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Requested</th>
                          <th className="py-2.5 px-3 text-right">Fapshi + MoMo Fees</th>
                          <th className="py-2.5 px-3 text-right">Net Sent</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-outline-variant font-mono">
                        {data.payouts.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2.5 px-3">
                              <span className="font-sans font-medium text-light-on-surface block">
                                {p.artistName || p.artistId} · {p.network.toUpperCase()} {p.maskedNumber}
                              </span>
                              <span className="text-[11px] text-light-on-surface-variant">
                                {p.dateLabel} · {p.fapshiTransId || p.id}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">{p.status}</td>
                            <td className="py-2.5 px-3 text-right">{formatXAF(p.amount)}</td>
                            <td className="py-2.5 px-3 text-right text-light-on-surface-variant">
                              {formatXAF(p.fapshiFee + p.momoFee + p.platformFee)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-semibold">
                              {formatXAF(p.netAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Email Delivery Logs */}
                <section className="flex flex-col gap-2">
                  <h2 className="font-headline text-title-lg flex items-center gap-2">
                    <Mail className="w-5 h-5 text-studio-red" />
                    Buyer Email Deliveries ({data.emailDeliveries.length})
                  </h2>
                  <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
                    {data.emailDeliveries.length === 0 ? (
                      <p className="p-5 text-center font-body text-sm text-light-on-surface-variant">
                        No email deliveries sent yet.
                      </p>
                    ) : (
                      data.emailDeliveries.map((eml) => (
                        <div key={eml.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <p className="font-label text-light-on-surface">
                              {eml.recipientEmail} — {eml.itemTitle}
                            </p>
                            <p className="font-mono text-[11px] text-light-on-surface-variant">
                              {eml.createdAt} · {eml.status}
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-studio-red">
                            {eml.downloadLinks.length} download link(s)
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* SAFE DATABASE & HOT BACKUPS TAB */}
            {tab === 'database' && dbStats && (
              <div className="flex flex-col gap-5">
                <div className="rounded-lg bg-studio-black text-white border border-studio-border p-6 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-studio-red">
                      Persistent Single-File Database · {dbStats.durability}
                    </span>
                    <h2 className="font-headline text-headline-md">
                      Lungobay Safe Database &amp; Media Vault
                    </h2>
                    <p className="font-mono text-xs text-studio-muted break-all">
                      {dbStats.dbPath} · {(dbStats.dbSizeBytes / 1024).toFixed(1)} KB total ·{' '}
                      {(dbStats.mediaBlobBytes / (1024 * 1024)).toFixed(2)} MB stored HD audio/covers
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={syncingMedia}
                      onClick={async () => {
                        setSyncingMedia(true);
                        try {
                          const res = await api.syncAdminCatalogMedia(false);
                          await loadAdminData();
                          await onPlatformMutated();
                          showNotice(res.message);
                        } catch (err) {
                          showNotice(err instanceof ApiError ? err.message : 'Media sync failed.');
                        } finally {
                          setSyncingMedia(false);
                        }
                      }}
                      className="inline-flex items-center gap-2 rounded-md bg-studio-elevated border border-studio-border text-white px-4 py-2.5 font-label text-label-sm hover:border-studio-red disabled:opacity-60"
                    >
                      <RefreshCw className={`w-4 h-4 ${syncingMedia ? 'animate-spin' : ''}`} />
                      <span>{syncingMedia ? 'Syncing Real Media...' : 'Sync Real Audios & Covers'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={backingUp}
                      onClick={async () => {
                        setBackingUp(true);
                        try {
                          const res = await api.createDatabaseBackup();
                          setDbStats(res.stats);
                          showNotice(res.message);
                        } catch (err) {
                          showNotice(err instanceof ApiError ? err.message : 'Backup failed.');
                        } finally {
                          setBackingUp(false);
                        }
                      }}
                      className="inline-flex items-center gap-2 rounded-md bg-studio-red text-white px-4 py-2.5 font-label text-label-sm hover:bg-studio-red-hover disabled:opacity-60"
                    >
                      <Database className="w-4 h-4" />
                      <span>{backingUp ? 'Creating Snapshot...' : 'Create Hot Backup'}</span>
                    </button>
                    <a
                      href="/api/admin/database/download"
                      className="inline-flex items-center gap-2 rounded-md bg-white text-studio-black px-4 py-2.5 font-label text-label-sm hover:bg-light-surface-container"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download .db Backup</span>
                    </a>
                  </div>
                </div>

                {/* Table Row Counts */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  {[
                    { label: 'Users & Artists', value: dbStats.tables.users },
                    { label: 'Songs & Beats', value: dbStats.tables.tracks },
                    { label: 'HD Media Blobs', value: dbStats.tables.mediaBlobs },
                    { label: 'Fapshi Orders', value: dbStats.tables.transactions },
                    { label: 'Owned Licenses', value: dbStats.tables.entitlements },
                    { label: 'MoMo Payouts', value: dbStats.tables.payouts },
                    { label: 'Email Logs', value: dbStats.tables.emailDeliveries },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg bg-white border border-light-outline-variant p-3.5 flex flex-col gap-1"
                    >
                      <span className="font-label text-[11px] text-light-on-surface-variant">
                        {item.label}
                      </span>
                      <span className="font-headline text-title-lg tabular-nums">{item.value}</span>
                    </div>
                  ))}
                </div>

                {/* Hot Backup History */}
                <section className="flex flex-col gap-2">
                  <h3 className="font-headline text-title-lg">
                    Saved Hot Backup Snapshots ({dbStats.backups.length})
                  </h3>
                  <div className="rounded-lg bg-white border border-light-outline-variant divide-y divide-light-outline-variant">
                    {dbStats.backups.length === 0 ? (
                      <p className="p-5 text-center font-body text-sm text-light-on-surface-variant">
                        No backup snapshots yet. Click &quot;Create Hot Backup&quot; above to create an atomic SQLite snapshot.
                      </p>
                    ) : (
                      dbStats.backups.map((bk) => (
                        <div key={bk.filename} className="p-3.5 flex items-center justify-between gap-3 text-xs font-mono">
                          <span className="text-light-on-surface truncate">{bk.filename}</span>
                          <span className="text-light-on-surface-variant shrink-0">
                            {(bk.sizeBytes / 1024).toFixed(1)} KB · {new Date(bk.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
