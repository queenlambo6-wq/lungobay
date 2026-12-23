import { useState, useEffect, useRef } from 'react';
import {
  X,
  Ticket,
  Calendar,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Loader2,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  Smartphone,
} from 'lucide-react';
import {
  AuthUser,
  FapshiGatewayStatus,
  PaymentMethod,
  PlatformFeeConfig,
  ShowEvent,
} from '../types';
import { formatXAF } from '../data/catalog';
import { api, ApiError } from '../api/client';
import { isValidCameroonPhone } from '../utils/payment';
import { CoverArt } from './CoverArt';

interface BuyTicketModalProps {
  event: ShowEvent | null;
  user: AuthUser | null;
  fapshiStatus: FapshiGatewayStatus | null;
  feeConfig: PlatformFeeConfig | null;
  onClose: () => void;
  onTicketPurchased: () => Promise<void>;
}

export function BuyTicketModal({
  event,
  user,
  fapshiStatus,
  feeConfig,
  onClose,
  onTicketPurchased,
}: BuyTicketModalProps) {
  const [tierId, setTierId] = useState<string>('regular');
  const [quantity, setQuantity] = useState<number>(1);
  const [attendeeName, setAttendeeName] = useState<string>(user?.name || '');
  const [email, setEmail] = useState<string>(user?.email || '');
  const [method, setMethod] = useState<PaymentMethod>('mtn');
  const [phone, setPhone] = useState<string>(
    fapshiStatus?.env === 'sandbox' ? '670000000' : user?.momoPhone || '677412890'
  );
  const [step, setStep] = useState<'form' | 'submitting' | 'awaiting' | 'done'>('form');
  const [error, setError] = useState('');
  const [pendingTxId, setPendingTxId] = useState<string | null>(null);
  const [fapshiTransId, setFapshiTransId] = useState<string | null>(null);
  const [hostedUrl, setHostedUrl] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<string>('CREATED');
  const [checking, setChecking] = useState(false);

  const pollRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    stopPolling();
    if (event) {
      setTierId(event.tiers[0]?.id || 'regular');
      setQuantity(1);
      setStep('form');
      setError('');
      setPendingTxId(null);
      setFapshiTransId(null);
      setHostedUrl(null);
      setLiveStatus('CREATED');
    }
    if (user?.name) setAttendeeName(user.name);
    if (user?.email) setEmail(user.email);
  }, [event, user?.name, user?.email]);

  useEffect(() => () => stopPolling(), []);

  if (!event) return null;

  const selectedTier = event.tiers.find((t) => t.id === tierId) || event.tiers[0];
  const remaining = selectedTier ? Math.max(0, selectedTier.capacity - selectedTier.sold) : 0;
  const totalAmount = (selectedTier?.price || 0) * quantity;

  const checkStatusOnce = async (txId: string) => {
    setChecking(true);
    try {
      const res = await api.getPaymentStatus(txId);
      setLiveStatus(res.status);
      if (res.status === 'SUCCESSFUL') {
        stopPolling();
        await onTicketPurchased();
        setStep('done');
      } else if (res.status === 'FAILED' || res.status === 'EXPIRED') {
        stopPolling();
        setStep('form');
        setError(res.failureReason || `Payment ${res.status.toLowerCase()}. Please try again.`);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        stopPolling();
        setStep('form');
        setError(err.message);
      }
    } finally {
      setChecking(false);
    }
  };

  const handlePay = async () => {
    if (!selectedTier || remaining < quantity) {
      setError('Selected ticket tier does not have enough seats available.');
      return;
    }
    if (!attendeeName.trim()) {
      setError('Enter the attendee name for the e-ticket pass.');
      return;
    }
    if (method !== 'fapshi' && !isValidCameroonPhone(phone)) {
      setError('Enter a valid 9-digit Cameroon MTN or Orange Mobile Money number.');
      return;
    }

    setError('');
    setStep('submitting');
    try {
      if (method === 'fapshi') {
        const res = await api.initiateHostedPay({
          itemType: 'ticket',
          itemId: event.id,
          ticketTierId: selectedTier.id,
          quantity,
          email: email.trim() || undefined,
          payerName: attendeeName.trim(),
        });
        setPendingTxId(res.transactionId);
        setFapshiTransId(res.fapshiTransId);
        setHostedUrl(res.checkoutUrl);
        setLiveStatus(res.status);
        setStep('awaiting');
        window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
        stopPolling();
        pollRef.current = window.setInterval(() => {
          void checkStatusOnce(res.transactionId);
        }, 3000);
      } else {
        const res = await api.directPay({
          itemType: 'ticket',
          itemId: event.id,
          ticketTierId: selectedTier.id,
          quantity,
          phone,
          network: method,
          email: email.trim() || undefined,
          payerName: attendeeName.trim(),
        });
        setPendingTxId(res.transactionId);
        setFapshiTransId(res.fapshiTransId);
        setLiveStatus(res.status);
        if (res.status === 'SUCCESSFUL') {
          await onTicketPurchased();
          setStep('done');
        } else {
          setStep('awaiting');
          stopPolling();
          pollRef.current = window.setInterval(() => {
            void checkStatusOnce(res.transactionId);
          }, 3000);
        }
      }
    } catch (err) {
      setStep('form');
      setError(err instanceof ApiError ? err.message : 'Ticket checkout failed.');
    }
  };

  const fapshiPct = feeConfig?.fapshiCollectionFeePct ?? 3;
  const ticketProfitPct = feeConfig?.ticketPlatformProfitPct ?? 8;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Buy Show Tickets"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl bg-white border border-light-outline-variant p-6 flex flex-col gap-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <CoverArt
              src={event.cover}
              alt={event.title}
              className="w-12 h-12 rounded-md object-cover border border-light-outline-variant shrink-0"
            />
            <div className="min-w-0">
              <h3 className="font-headline text-title-lg text-light-on-surface truncate">
                {event.title}
              </h3>
              <p className="font-label text-xs text-light-on-surface-variant flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-studio-red" />
                  {event.eventDate} · {event.doorsTime}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-studio-red" />
                  {event.venue}, {event.city}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket checkout"
            className="w-8 h-8 rounded-md hover:bg-light-surface-container-low flex items-center justify-center text-light-on-surface-variant shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {step === 'done' ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-lg bg-studio-black text-white p-5 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-headline text-title-md">Ticket Confirmed!</h4>
                <p className="font-body text-sm text-studio-muted mt-1">
                  Your official Lungobay E-Ticket Pass ({selectedTier?.name} ×{quantity}) is ready in{' '}
                  <strong>My Tickets</strong>. Show your unique <code>LB-TIX</code> code at the gate!
                </p>
                {fapshiTransId && (
                  <p className="font-mono text-xs text-studio-muted mt-2">
                    Fapshi Ref: {fapshiTransId}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-md bg-studio-red text-white py-3 font-label text-label-lg hover:bg-studio-red-hover"
            >
              View My E-Ticket Pass
            </button>
          </div>
        ) : step === 'awaiting' ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-lg bg-studio-black text-white p-5 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-studio-red font-label text-sm">
                <Smartphone className="w-4 h-4 animate-pulse" />
                <span>Awaiting Fapshi Mobile Money Approval ({liveStatus})</span>
              </div>
              <p className="font-body text-xs text-studio-muted">
                {hostedUrl
                  ? 'Complete payment on the Fapshi checkout page. Your e-ticket pass will unlock automatically.'
                  : 'Approve the Mobile Money PIN prompt on your phone to unlock your digital show pass.'}
              </p>
              {fapshiTransId && (
                <p className="font-mono text-[11px] text-white/75">Ref: {fapshiTransId}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {hostedUrl && (
                <a
                  href={hostedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md bg-studio-red text-white py-2.5 font-label text-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Fapshi Checkout</span>
                </a>
              )}
              <button
                type="button"
                disabled={checking || !pendingTxId}
                onClick={() => pendingTxId && void checkStatusOnce(pendingTxId)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-light-outline-variant py-2.5 font-label text-xs hover:bg-light-surface-container-low"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                <span>Verify Status</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Tier Picker */}
            <div className="flex flex-col gap-2">
              <span className="font-label text-xs text-light-on-surface-variant">
                1. Choose Pass Tier
              </span>
              <div className="flex flex-col gap-2">
                {event.tiers.map((tier) => {
                  const left = Math.max(0, tier.capacity - tier.sold);
                  const active = tier.id === selectedTier?.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      disabled={left === 0}
                      onClick={() => setTierId(tier.id)}
                      className={`rounded-lg border p-3 text-left flex items-center justify-between gap-3 transition-colors ${
                        active
                          ? 'border-studio-red bg-red-50/40'
                          : 'border-light-outline-variant bg-white hover:border-studio-black'
                      } disabled:opacity-50`}
                    >
                      <div className="min-w-0">
                        <p className="font-title text-sm text-light-on-surface">{tier.name}</p>
                        <p className="font-body text-xs text-light-on-surface-variant">{tier.perks}</p>
                        <p className="font-mono text-[11px] text-light-on-surface-variant mt-0.5">
                          {left > 0 ? `${left} left of ${tier.capacity}` : 'SOLD OUT'}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-studio-red shrink-0 tabular-nums">
                        {formatXAF(tier.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity + Attendee Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Quantity</label>
                <select
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-mono text-sm"
                >
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                    <option key={n} value={n} disabled={n > remaining}>
                      {n} {n === 1 ? 'Ticket' : 'Tickets'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">
                  Attendee Full Name *
                </label>
                <input
                  type="text"
                  value={attendeeName}
                  onChange={(e) => setAttendeeName(e.target.value)}
                  placeholder="Full name printed on E-Ticket"
                  className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-body text-sm"
                />
              </div>
            </div>

            {/* Payment Method */}
            <div className="flex flex-col gap-2">
              <span className="font-label text-xs text-light-on-surface-variant">
                2. Fapshi Mobile Money Payment
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'mtn' as PaymentMethod, label: 'MTN MoMo' },
                  { id: 'orange' as PaymentMethod, label: 'Orange Money' },
                  { id: 'fapshi' as PaymentMethod, label: 'Fapshi Web' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`rounded-md py-2 px-2.5 font-label text-xs transition-colors ${
                      method === m.id
                        ? 'bg-studio-black text-white'
                        : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {method !== 'fapshi' && (
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-xs text-light-on-surface-variant">
                      Cameroon MoMo Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="677412890"
                      className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-sm"
                    />
                  </div>
                )}
                <div className={`flex flex-col gap-1 ${method === 'fapshi' ? 'sm:col-span-2' : ''}`}>
                  <label className="font-label text-xs text-light-on-surface-variant">
                    Email for E-Ticket Copy (optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Summary */}
            <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-3.5 flex flex-col gap-1 font-mono text-xs">
              <div className="flex justify-between">
                <span className="text-light-on-surface-variant">
                  {selectedTier?.name} × {quantity}
                </span>
                <span className="font-semibold text-light-on-surface">{formatXAF(totalAmount)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-light-on-surface-variant">
                <span>Promoter Payout (after {fapshiPct}% Fapshi + {ticketProfitPct}% platform fee)</span>
                <span>Direct to {event.promoterName}</span>
              </div>
            </div>

            {error && (
              <div className="rounded-md bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-studio-red">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={step === 'submitting' || remaining < quantity}
              onClick={() => void handlePay()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-studio-red text-white py-3 font-label text-label-lg hover:bg-studio-red-hover transition-colors disabled:opacity-60 tabular-nums"
            >
              {step === 'submitting' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Ticket className="w-4 h-4" />
              )}
              <span>
                {step === 'submitting'
                  ? 'Connecting to Fapshi MoMo...'
                  : `Pay ${formatXAF(totalAmount)} & Get E-Ticket`}
              </span>
            </button>

            <p className="text-center font-body text-[11px] text-light-on-surface-variant flex items-center justify-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Instant scannable LB-TIX code · Secured by Fapshi Mobile Money</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
