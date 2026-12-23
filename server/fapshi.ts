import crypto from 'node:crypto';
import https from 'node:https';
import type { MoMoNetwork } from '../src/types';
import { isSmtpConfigured } from './mailer';

export type FapshiEnvironment = 'sandbox' | 'live';

export interface FapshiConfig {
  env: FapshiEnvironment;
  baseUrl: string;
  collectionApiUser: string;
  collectionApiKey: string;
  payoutApiUser: string;
  payoutApiKey: string;
  webhookSecret: string;
  appUrl: string;
}

export class FapshiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 502, code = 'FAPSHI_API_ERROR', details?: unknown) {
    super(message);
    this.name = 'FapshiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function getFapshiConfig(): FapshiConfig {
  const rawEnv = (process.env.FAPSHI_ENV || 'sandbox').trim().toLowerCase();
  const env: FapshiEnvironment = rawEnv === 'live' ? 'live' : 'sandbox';
  const baseUrl = env === 'live' ? 'https://live.fapshi.com' : 'https://sandbox.fapshi.com';
  const port = process.env.PORT || '3000';
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const fallbackAppUrl = vercelHost ? `https://${vercelHost}` : `http://localhost:${port}`;
  const appUrl = (process.env.APP_URL || fallbackAppUrl).replace(/\/+$/, '');

  return {
    env,
    baseUrl,
    collectionApiUser: (process.env.FAPSHI_COLLECTION_APIUSER || '').trim(),
    collectionApiKey: (process.env.FAPSHI_COLLECTION_APIKEY || '').trim(),
    payoutApiUser: (process.env.FAPSHI_PAYOUT_APIUSER || '').trim(),
    payoutApiKey: (process.env.FAPSHI_PAYOUT_APIKEY || '').trim(),
    webhookSecret: (process.env.FAPSHI_WEBHOOK_SECRET || '').trim(),
    appUrl,
  };
}

/**
 * Normalizes a Cameroon phone number to Fapshi's required 9-digit format (e.g. "677412890").
 * Accepts "+237 677 412 890", "237677412890", "677-412-890", or "677412890".
 */
export function normalizeCameroonPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  let local = digits;
  if (digits.startsWith('237') && digits.length === 12) {
    local = digits.slice(3);
  } else if (digits.startsWith('00237') && digits.length === 14) {
    local = digits.slice(5);
  }
  if (!/^6\d{8}$/.test(local)) {
    throw new FapshiError(
      'Enter a valid 9-digit Cameroon Mobile Money number starting with 6 (e.g. 677412890 or +237 677 412 890).',
      400,
      'INVALID_CAMEROON_PHONE'
    );
  }
  return local;
}

export function networkToFapshiMedium(network: MoMoNetwork): 'mobile money' | 'orange money' {
  return network === 'orange' ? 'orange money' : 'mobile money';
}

export function detectNetworkFromPhone(local9: string): MoMoNetwork {
  // Cameroon Orange prefixes: 69x, 655-659; MTN prefixes: 67x, 68x, 650-654
  if (/^(69\d|65[5-9])/.test(local9)) return 'orange';
  return 'mtn';
}

export function verifyWebhookSecret(incomingHeader: string | undefined): boolean {
  const { webhookSecret } = getFapshiConfig();
  if (!webhookSecret) return true; // If user hasn't set a static secret, verify via live payment-status check
  if (!incomingHeader) return false;
  const a = Buffer.from(incomingHeader.trim());
  const b = Buffer.from(webhookSecret);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function httpsJsonRequest(
  urlStr: string,
  options: {
    method: 'GET' | 'POST';
    headers: Record<string, string>;
    body?: string;
    timeoutMs: number;
  }
): Promise<{ statusCode: number; text: string }> {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = https.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || 443,
        path: `${u.pathname}${u.search}`,
        method: options.method,
        headers: options.headers,
        family: 4,
        timeout: options.timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode || 500,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(Object.assign(new Error('Fapshi request timed out'), { name: 'AbortError' }));
    });
    req.on('error', (err) => reject(err));
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function fapshiFetch<T>(
  endpoint: string,
  options: {
    method: 'GET' | 'POST';
    service: 'collection' | 'payout';
    body?: Record<string, unknown>;
  }
): Promise<T> {
  const cfg = getFapshiConfig();
  const apiuser = options.service === 'payout' ? cfg.payoutApiUser : cfg.collectionApiUser;
  const apikey = options.service === 'payout' ? cfg.payoutApiKey : cfg.collectionApiKey;

  if (!apiuser || !apikey) {
    const label =
      options.service === 'payout'
        ? 'FAPSHI_PAYOUT_APIUSER and FAPSHI_PAYOUT_APIKEY'
        : 'FAPSHI_COLLECTION_APIUSER and FAPSHI_COLLECTION_APIKEY';
    throw new FapshiError(
      `Fapshi ${options.service} credentials are not configured yet. Set ${label} in your .env file and restart the server.`,
      503,
      'FAPSHI_NOT_CONFIGURED'
    );
  }

  const url = `${cfg.baseUrl}${endpoint}`;
  const payloadStr = options.body ? JSON.stringify(options.body) : undefined;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    apiuser,
    apikey,
  };
  if (payloadStr) {
    headers['Content-Length'] = String(Buffer.byteLength(payloadStr));
  }

  try {
    const res = await httpsJsonRequest(url, {
      method: options.method,
      headers,
      body: payloadStr,
      timeoutMs: 20_000,
    });

    const text = res.text;
    let parsed: Record<string, unknown> = {};
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      parsed = { raw: text };
    }

    if (res.statusCode < 200 || res.statusCode >= 300) {
      const msg =
        (typeof parsed.message === 'string' && parsed.message) ||
        (typeof parsed.error === 'string' && parsed.error) ||
        `Fapshi API returned HTTP ${res.statusCode}`;
      throw new FapshiError(
        msg,
        res.statusCode >= 400 && res.statusCode < 500 ? 400 : 502,
        'FAPSHI_REJECTED',
        parsed
      );
    }

    return parsed as T;
  } catch (err) {
    if (err instanceof FapshiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new FapshiError('Fapshi gateway request timed out. Please retry.', 504, 'FAPSHI_TIMEOUT');
    }
    throw new FapshiError(
      `Could not reach Fapshi gateway (${cfg.baseUrl}): ${err instanceof Error ? err.message : 'Network error'}`,
      502,
      'FAPSHI_NETWORK_ERROR'
    );
  }
}

export interface DirectPayRequest {
  amount: number;
  phone: string;
  network?: MoMoNetwork;
  email?: string;
  userId?: string;
  externalId: string;
  payerName?: string;
  reason?: string;
}

export interface DirectPayResponse {
  transId: string;
  status?: string;
  message?: string;
  dateInitiated?: string;
  medium?: string;
  amount?: number;
}

export async function createDirectPay(req: DirectPayRequest): Promise<DirectPayResponse> {
  if (!Number.isInteger(req.amount) || req.amount < 100) {
    throw new FapshiError('Minimum Fapshi payment amount is 100 XAF.', 400, 'INVALID_AMOUNT');
  }
  const localPhone = normalizeCameroonPhone(req.phone);
  const medium = req.network ? networkToFapshiMedium(req.network) : undefined;

  const payload: Record<string, unknown> = {
    amount: req.amount,
    phone: localPhone,
    externalId: req.externalId,
  };
  if (medium) payload.medium = medium;
  if (req.email) payload.email = req.email;
  if (req.userId) payload.userId = req.userId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  if (req.payerName) payload.payerName = req.payerName.slice(0, 100);
  if (req.reason) payload.reason = req.reason.slice(0, 140);

  return fapshiFetch<DirectPayResponse>('/direct-pay', {
    method: 'POST',
    service: 'collection',
    body: payload,
  });
}

export interface InitiatePayRequest {
  amount: number;
  email?: string;
  userId?: string;
  externalId: string;
  redirectUrl: string;
  reason?: string;
}

export interface InitiatePayResponse {
  message?: string;
  link: string;
  transId: string;
  dateInitiated?: string;
}

export async function createHostedPay(req: InitiatePayRequest): Promise<InitiatePayResponse> {
  if (!Number.isInteger(req.amount) || req.amount < 100) {
    throw new FapshiError('Minimum Fapshi payment amount is 100 XAF.', 400, 'INVALID_AMOUNT');
  }
  const payload: Record<string, unknown> = {
    amount: req.amount,
    externalId: req.externalId,
    redirectUrl: req.redirectUrl,
  };
  if (req.email) payload.email = req.email;
  if (req.userId) payload.userId = req.userId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  if (req.reason) payload.reason = req.reason.slice(0, 140);

  return fapshiFetch<InitiatePayResponse>('/initiate-pay', {
    method: 'POST',
    service: 'collection',
    body: payload,
  });
}

export interface PaymentStatusResponse {
  transId: string;
  status: 'CREATED' | 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'EXPIRED' | string;
  medium?: string;
  serviceName?: string;
  amount?: number;
  revenue?: number;
  payerName?: string;
  email?: string;
  externalId?: string;
  userId?: string;
  financialTransId?: string | null;
  dateInitiated?: string;
  dateConfirmed?: string | null;
  message?: string;
}

export async function getPaymentStatus(
  transId: string,
  service: 'collection' | 'payout' = 'collection'
): Promise<PaymentStatusResponse> {
  return fapshiFetch<PaymentStatusResponse>(`/payment-status/${encodeURIComponent(transId)}`, {
    method: 'GET',
    service,
  });
}

export interface PayoutRequest {
  amount: number;
  phone: string;
  network?: MoMoNetwork;
  name?: string;
  email?: string;
  userId?: string;
  externalId: string;
  message?: string;
}

export interface PayoutResponse {
  transId?: string;
  message?: string;
  status?: string;
  dateInitiated?: string;
}

export async function sendPayout(req: PayoutRequest): Promise<PayoutResponse> {
  if (!Number.isInteger(req.amount) || req.amount < 100 || req.amount > 500_000) {
    throw new FapshiError(
      'Fapshi payout amount must be between 100 XAF and 500,000 XAF per transaction.',
      400,
      'INVALID_PAYOUT_AMOUNT'
    );
  }
  const localPhone = normalizeCameroonPhone(req.phone);
  const medium = req.network ? networkToFapshiMedium(req.network) : undefined;

  const payload: Record<string, unknown> = {
    amount: req.amount,
    phone: localPhone,
    externalId: req.externalId,
  };
  if (medium) payload.medium = medium;
  if (req.name) payload.name = req.name.slice(0, 100);
  if (req.email) payload.email = req.email;
  if (req.userId) payload.userId = req.userId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 100);
  if (req.message) payload.message = req.message.slice(0, 140);

  return fapshiFetch<PayoutResponse>('/payout', {
    method: 'POST',
    service: 'payout',
    body: payload,
  });
}

export interface BalanceResponse {
  service?: string;
  balance?: number;
  currency?: string;
}

export async function getServiceBalance(service: 'collection' | 'payout'): Promise<BalanceResponse | null> {
  try {
    return await fapshiFetch<BalanceResponse>('/balance', {
      method: 'GET',
      service,
    });
  } catch {
    return null;
  }
}

export function getPublicGatewayStatus() {
  const cfg = getFapshiConfig();
  const maskId = (val: string) =>
    val.length > 8 ? `${val.slice(0, 4)}••••${val.slice(-4)}` : val ? '••••' : null;

  return {
    env: cfg.env,
    baseUrl: cfg.baseUrl,
    collectionConfigured: Boolean(cfg.collectionApiUser && cfg.collectionApiKey),
    payoutConfigured: Boolean(cfg.payoutApiUser && cfg.payoutApiKey),
    webhookSecretConfigured: Boolean(cfg.webhookSecret),
    smtpConfigured: isSmtpConfigured(),
    collectionApiUserMasked: maskId(cfg.collectionApiUser),
    payoutApiUserMasked: maskId(cfg.payoutApiUser),
    webhookUrl: `${cfg.appUrl}/api/webhooks/fapshi`,
    sandboxTestNumbers:
      cfg.env === 'sandbox'
        ? {
            mtnSuccess: '670000000',
            mtnFail: '670000001',
            orangeSuccess: '690000000',
            orangeFail: '690000001',
          }
        : undefined,
  };
}
