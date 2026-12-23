import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

dns.setDefaultResultOrder('ipv4first');
import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import dotenv from 'dotenv';
import {
  BACKUPS_DIR,
  createHotDatabaseBackup,
  db,
  DbEmailDeliveryRow,
  DbEventRow,
  DbMixOrderRow,
  DbPayoutRow,
  DbTicketRow,
  DbTrackRow,
  DbTransactionRow,
  DbUserRow,
  findTrackByAudioSha256,
  getDatabaseStats,
  getFeaturedEp,
  getMediaBlob,
  getPlatformFeeConfig,
  getVoiceTagConfig,
  hashPassword,
  initDatabase,
  mapArtistRow,
  mapEmailDeliveryRow,
  mapEventRow,
  mapMixOrderRow,
  mapPayoutRow,
  mapTicketRow,
  mapTrackRow,
  mapTransactionToPurchase,
  maskCameroonPhone,
  saveMediaBlob,
  settleTransactionIfPaid,
  updatePlatformFeeConfig,
  updateVoiceTagConfig,
  verifyPassword,
} from './db';
import { bakeVoiceTagIntoWav, getBuiltInVoiceTagWav, isPcm16Wav } from './voiceTag';
import { AI_COVER_STYLES, AiCoverStyleId, buildStudioCoverSvg, generateAiCoverArt } from './aiCover';
import {
  createDirectPay,
  createHostedPay,
  detectNetworkFromPhone,
  FapshiError,
  getFapshiConfig,
  getPaymentStatus,
  getPublicGatewayStatus,
  getServiceBalance,
  normalizeCameroonPhone,
  sendPayout,
  verifyWebhookSecret,
} from './fapshi';
import { renderHdStereoWav } from './hdAudio';
import {
  ACCOUNT_PLANS,
  calculateSaleBreakdown,
  calculateWithdrawalBreakdown,
  getPlanForTier,
  MIX_SERVICE_PACKAGES,
} from './fees';
import { syncCatalogRealMediaToDatabase } from './mediaSync';
import { sendPurchaseDeliveryEmail, verifySignedDownloadToken } from './mailer';
import type { AccountTier, AuthUser, BeatLicenseTier, EventTicketTier, Genre, MoMoNetwork, VoiceTagPosition } from '../src/types';

const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath, override: true });
}

initDatabase();

const UPLOADS_ROOT = process.env.VERCEL
  ? path.join(os.tmpdir(), 'lungobay-uploads')
  : path.resolve(process.cwd(), 'uploads');
const AUDIO_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'audio');
const COVER_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'covers');
const PROOF_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'proofs');
fs.mkdirSync(AUDIO_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(COVER_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(PROOF_UPLOAD_DIR, { recursive: true });

const SESSION_COOKIE = 'lungobay_session';
const BUYER_COOKIE = 'lungobay_buyer';

const uploadStorage = multer.diskStorage({
  destination: (_req, file, cb) => {
    if (file.fieldname === 'cover') cb(null, COVER_UPLOAD_DIR);
    else if (file.fieldname === 'proof') cb(null, PROOF_UPLOAD_DIR);
    else cb(null, AUDIO_UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext =
      path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
    const safePrefix =
      file.fieldname === 'cover' ? 'cover' : file.fieldname === 'proof' ? 'proof' : 'audio';
    cb(null, `${safePrefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const uploadMiddleware = multer({
  storage: uploadStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === 'audio') {
      const ok =
        file.mimetype.startsWith('audio/') ||
        /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(file.originalname || '');
      if (!ok) {
        cb(new Error('Audio file must be MP3, WAV, FLAC, M4A, or OGG.'));
        return;
      }
      cb(null, true);
      return;
    }
    if (file.fieldname === 'cover') {
      const ok =
        file.mimetype.startsWith('image/') ||
        /\.(jpg|jpeg|png|webp)$/i.test(file.originalname || '');
      if (!ok) {
        cb(new Error('Cover art must be JPG, PNG, or WEBP.'));
        return;
      }
      cb(null, true);
      return;
    }
    if (file.fieldname === 'proof') {
      const ok =
        file.mimetype === 'application/pdf' ||
        file.mimetype.startsWith('image/') ||
        /\.(pdf|jpg|jpeg|png|webp)$/i.test(file.originalname || '');
      if (!ok) {
        cb(new Error('Ownership proof must be PDF, JPG, PNG, or WEBP.'));
        return;
      }
      cb(null, true);
      return;
    }
    if (file.fieldname === 'stems' || file.fieldname === 'master') {
      const ok =
        file.mimetype.startsWith('audio/') ||
        file.mimetype.includes('zip') ||
        file.mimetype.includes('rar') ||
        file.mimetype === 'application/octet-stream' ||
        /\.(zip|rar|7z|wav|mp3|flac|m4a|ogg|aif|aiff)$/i.test(file.originalname || '');
      if (!ok) {
        cb(new Error('Stems or master file must be ZIP, RAR, WAV, MP3, FLAC, or M4A.'));
        return;
      }
      cb(null, true);
      return;
    }
    cb(null, false);
  },
});

interface AuthedRequest extends Request {
  currentUser: DbUserRow | null;
  buyerToken: string;
}

function asAuthed(req: Request): AuthedRequest {
  return req as unknown as AuthedRequest;
}

function queryOne<T>(sql: string, ...params: (string | number | null)[]): T | undefined {
  return db.prepare(sql).get(...params) as unknown as T | undefined;
}

function queryAll<T>(sql: string, ...params: (string | number | null)[]): T[] {
  return db.prepare(sql).all(...params) as unknown as T[];
}

function toAuthUser(row: DbUserRow): AuthUser {
  const tier: AccountTier =
    row.account_tier === 'gold' || row.account_tier === 'featured' ? row.account_tier : 'free';
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as AuthUser['role'],
    isAdmin: row.is_admin === 1,
    accountTier: tier,
    tierExpiresAt: row.tier_expires_at ?? undefined,
    city: row.city,
    genreLabel: row.genre_label,
    bio: row.bio,
    avatar: row.avatar ?? undefined,
    initials: row.initials,
    momoPhone: row.momo_phone,
    momoMasked: maskCameroonPhone(row.momo_phone),
    momoNetwork: (row.momo_network === 'orange' ? 'orange' : 'mtn') as MoMoNetwork,
    verifiedMoMo: row.verified_momo === 1,
    walletBalance: row.wallet_balance,
    directSalesCount: row.direct_sales_count,
    directSalesRevenue: row.direct_sales_revenue,
  };
}

function getSessionUser(req: Request): DbUserRow | null {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token || typeof token !== 'string') return null;
  const row = queryOne<DbUserRow>(
    `SELECT u.* FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > datetime('now')`,
    token
  );
  return row || null;
}

function ensureBuyerToken(req: Request, res: Response): string {
  const existing = req.cookies?.[BUYER_COOKIE];
  if (existing && typeof existing === 'string' && existing.length >= 16) {
    return existing;
  }
  const token = `buyer_${crypto.randomBytes(16).toString('hex')}`;
  res.cookie(BUYER_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 365 * 24 * 60 * 60 * 1000,
  });
  return token;
}

function createSession(res: Response, userId: string): void {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    userId,
    expiresAt
  );
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

function mergeGuestEntitlements(buyerToken: string, userId: string): void {
  db.prepare('UPDATE entitlements SET user_id = ? WHERE buyer_token = ? AND user_id IS NULL').run(
    userId,
    buyerToken
  );
  db.prepare('UPDATE transactions SET user_id = ? WHERE buyer_token = ? AND user_id IS NULL').run(
    userId,
    buyerToken
  );
}

function getOwnedTrackIds(userId: string | null, buyerToken: string): string[] {
  const rows = userId
    ? queryAll<{ track_id: string }>(
        'SELECT DISTINCT track_id FROM entitlements WHERE user_id = ? OR buyer_token = ?',
        userId,
        buyerToken
      )
    : queryAll<{ track_id: string }>(
        'SELECT DISTINCT track_id FROM entitlements WHERE buyer_token = ?',
        buyerToken
      );
  return rows.map((r) => r.track_id);
}

function getUserPurchases(userId: string | null, buyerToken: string) {
  const rows = userId
    ? queryAll<DbTransactionRow>(
        `SELECT * FROM transactions
         WHERE (user_id = ? OR buyer_token = ?) AND status = 'SUCCESSFUL'
         ORDER BY COALESCE(confirmed_at, created_at) DESC`,
        userId,
        buyerToken
      )
    : queryAll<DbTransactionRow>(
        `SELECT * FROM transactions
         WHERE buyer_token = ? AND status = 'SUCCESSFUL'
         ORDER BY COALESCE(confirmed_at, created_at) DESC`,
        buyerToken
      );
  return rows.map(mapTransactionToPurchase);
}

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function buildReceiptText(tx: DbTransactionRow): string {
  return [
    '====================================================================',
    '               LUNGOBAY CAMEROON — VERIFIED RECEIPT                 ',
    '                  Powered by Fapshi MoMo Gateway                    ',
    '====================================================================',
    `Receipt ID:            ${tx.id}`,
    `Order Ref:             ${tx.external_id}`,
    `Fapshi Transaction ID: ${tx.fapshi_trans_id || 'N/A'}`,
    `Operator Ref:          ${tx.financial_trans_id || 'Settled via Fapshi'}`,
    `Status:                ${tx.status}`,
    `Date Confirmed:        ${tx.confirmed_at || tx.created_at}`,
    '--------------------------------------------------------------------',
    `Item:                  ${tx.title}`,
    `Creator:               ${tx.artist}`,
    `Type:                  ${tx.item_type.toUpperCase()}${tx.license_tier ? ` (${tx.license_tier.toUpperCase()} LICENSE)` : ''}`,
    `Gross Amount Paid:     ${tx.amount.toLocaleString('en-US')} XAF`,
    `Fapshi Gateway Fee:    ${(tx.fapshi_fee || 0).toLocaleString('en-US')} XAF`,
    `Lungobay Platform Fee: ${(tx.platform_fee || 0).toLocaleString('en-US')} XAF`,
    `Creator Net Share:     ${tx.artist_share.toLocaleString('en-US')} XAF`,
    `Payment Channel:       ${tx.payment_method.toUpperCase()} (${tx.buyer_phone || tx.buyer_email || 'Fapshi'})`,
    '--------------------------------------------------------------------',
    tx.item_type === 'beat'
      ? `LICENSE GRANT: Grants the buyer commercial rights under the Lungobay\n"${(tx.license_tier || 'lease').toUpperCase()}" beat license tier for "${tx.title}" by ${tx.artist}.\nYou may stream & re-download anytime from Lungobay -> Purchased Music.`
      : `OWNERSHIP GRANT: Grants permanent lossless WAV + MP3 access for\n"${tx.title}" by ${tx.artist}. Stream & re-download anytime in Lungobay.`,
    '====================================================================',
  ].join('\n');
}

function streamBufferWithRange(
  req: Request,
  res: Response,
  buf: Buffer,
  contentType: string,
  extraHeaders?: Record<string, string>
): void {
  const total = buf.length;
  const range = req.headers.range;
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  }

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? parseInt(match[1], 10) : 0;
      const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
      if (start >= total || start > end) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const chunk = buf.subarray(start, end + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', chunk.length);
      res.send(chunk);
      return;
    }
  }

  res.status(200);
  res.setHeader('Content-Length', total);
  res.send(buf);
}

const hdAudioCache = new Map<string, { buf: Buffer; mimeType: string; source: string }>();

async function resolveTrackStreamBuffer(
  trackRow: DbTrackRow
): Promise<{ buf: Buffer; mimeType: string; source: string }> {
  // 1. Creator-uploaded HD audio stored safely inside SQLite media_blobs
  if (trackRow.audio_blob_id) {
    const blob = getMediaBlob(trackRow.audio_blob_id);
    if (blob) {
      const rawMime = blob.mime_type || 'audio/mpeg';
      const safeMime =
        rawMime.includes('m4p') || rawMime.includes('m4a') || rawMime.includes('aac')
          ? 'audio/mp4'
          : rawMime;
      return {
        buf: Buffer.from(blob.data),
        mimeType: safeMime,
        source: 'master-db',
      };
    }
  }

  // 2. Creator-uploaded HD audio on disk
  if (trackRow.audio_url && trackRow.audio_url.startsWith('/uploads/audio/')) {
    const diskPath = path.join(UPLOADS_ROOT, trackRow.audio_url.replace(/^\/uploads\//, ''));
    if (fs.existsSync(diskPath)) {
      const ext = path.extname(diskPath).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.mp3': 'audio/mpeg',
        '.wav': 'audio/wav',
        '.m4a': 'audio/mp4',
        '.ogg': 'audio/ogg',
        '.flac': 'audio/flac',
        '.aac': 'audio/aac',
      };
      return {
        buf: fs.readFileSync(diskPath),
        mimeType: mimeMap[ext] || 'audio/mpeg',
        source: 'master-disk',
      };
    }
  }

  const cached = hdAudioCache.get(trackRow.id);
  if (cached) return cached;

  // 3. Official Apple/iTunes high-quality audio preview fetched server-side (zero CORS issues!)
  if (trackRow.kind === 'song' && trackRow.itunes_query) {
    try {
      const ctrl = new AbortController();
      const t1 = setTimeout(() => ctrl.abort(), 3500);
      const searchRes = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(trackRow.itunes_query)}&entity=song&limit=5`,
        { signal: ctrl.signal }
      );
      clearTimeout(t1);
      if (searchRes.ok) {
        const json = (await searchRes.json()) as {
          results?: Array<{ previewUrl?: string; artistName?: string }>;
        };
        const results = json.results || [];
        const artistFirst = trackRow.artist.toLowerCase().split(' ')[0];
        const match =
          results.find(
            (r) => r.previewUrl && r.artistName?.toLowerCase().includes(artistFirst)
          ) || results.find((r) => Boolean(r.previewUrl));

        if (match?.previewUrl) {
          const ctrl2 = new AbortController();
          const t2 = setTimeout(() => ctrl2.abort(), 5000);
          const audioRes = await fetch(match.previewUrl, { signal: ctrl2.signal });
          clearTimeout(t2);
          if (audioRes.ok) {
            const arr = Buffer.from(await audioRes.arrayBuffer());
            if (arr.length > 4096) {
              const entry = {
                buf: arr,
                mimeType: audioRes.headers.get('content-type') || 'audio/mp4',
                source: 'hd-preview',
              };
              hdAudioCache.set(trackRow.id, entry);
              return entry;
            }
          }
        }
      }
    } catch {
      // Fall through seamlessly to HD Stereo Studio WAV renderer
    }
  }

  // 4. Studio-grade 44.1kHz 16-bit Stereo HD WAV renderer (instant, lush stereo Afrobeats/Makossa/Hip-Hop/Bikutsi/Mbole)
  const mapped = mapTrackRow(trackRow);
  const wav = renderHdStereoWav(mapped, 20);
  const entry = {
    buf: wav,
    mimeType: 'audio/wav',
    source: 'hd-studio-wav',
  };
  if (hdAudioCache.size > 40) {
    const oldest = hdAudioCache.keys().next().value;
    if (oldest) hdAudioCache.delete(oldest);
  }
  hdAudioCache.set(trackRow.id, entry);
  return entry;
}

function streamTrackFile(res: Response, trackRow: DbTrackRow): void {
  const safeBase = `${trackRow.title}-${trackRow.artist}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  if (trackRow.audio_blob_id) {
    const blob = getMediaBlob(trackRow.audio_blob_id);
    if (blob) {
      const ext = path.extname(blob.filename) || '.wav';
      res.setHeader('Content-Type', blob.mime_type || 'audio/wav');
      res.setHeader('Content-Disposition', `attachment; filename="${safeBase}${ext}"`);
      res.send(Buffer.from(blob.data));
      return;
    }
  }

  if (trackRow.audio_url && trackRow.audio_url.startsWith('/uploads/audio/')) {
    const diskPath = path.join(UPLOADS_ROOT, trackRow.audio_url.replace(/^\/uploads\//, ''));
    if (fs.existsSync(diskPath)) {
      const ext = path.extname(diskPath) || '.wav';
      res.download(diskPath, `${safeBase}${ext}`);
      return;
    }
  }

  const wav = renderHdStereoWav(mapTrackRow(trackRow), 24);
  res.setHeader('Content-Type', 'audio/wav');
  res.setHeader('Content-Disposition', `attachment; filename="${safeBase}-hd-44khz.wav"`);
  res.send(wav);
}

async function deliverPurchaseToEmail(tx: DbTransactionRow, recipientEmail: string) {
  const trackIds = JSON.parse(tx.track_ids) as string[];
  const tracks = trackIds
    .map((id) => queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', id))
    .filter((r): r is DbTrackRow => Boolean(r))
    .map((r) => ({ id: r.id, title: r.title }));

  const result = await sendPurchaseDeliveryEmail({
    toEmail: recipientEmail,
    buyerName: tx.buyer_name,
    transactionId: tx.id,
    fapshiTransId: tx.fapshi_trans_id,
    itemTitle: tx.title,
    artistName: tx.artist,
    itemType: tx.item_type,
    licenseTier: tx.license_tier,
    amountXaf: tx.amount,
    tracks: tracks.length > 0 ? tracks : [{ id: tx.item_id, title: tx.title }],
  });

  const deliveryId = `eml_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  db.prepare(`
    INSERT INTO email_deliveries (
      id, transaction_id, recipient_email, item_title, status, download_links, receipt_url, error_message
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    deliveryId,
    tx.id,
    recipientEmail,
    tx.title,
    result.status,
    JSON.stringify(result.downloadLinks),
    result.receiptUrl,
    result.errorMessage ?? null
  );

  // Update buyer_email on transaction if not set
  if (!tx.buyer_email || tx.buyer_email.endsWith('@lungobay.cm')) {
    db.prepare('UPDATE transactions SET buyer_email = ? WHERE id = ?').run(recipientEmail, tx.id);
  }

  const row = queryOne<DbEmailDeliveryRow>('SELECT * FROM email_deliveries WHERE id = ?', deliveryId)!;
  return mapEmailDeliveryRow(row);
}

function resolvePurchaseItem(
  params: {
    itemType: 'track' | 'ep' | 'beat' | 'subscription' | 'ticket' | 'mixing';
    itemId: string;
    licenseTier?: BeatLicenseTier;
    ticketTierId?: string;
    quantity?: number;
  },
  buyerTier: AccountTier = 'free'
): {
  itemType: 'track' | 'ep' | 'beat' | 'subscription' | 'ticket' | 'mixing';
  itemId: string;
  title: string;
  artist: string;
  artistId: string;
  trackIds: string[];
  amount: number;
  licenseTier: string | null;
} {
  if (params.itemType === 'mixing') {
    const order = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', params.itemId);
    if (!order) {
      throw new FapshiError('Mix & Mastering project order not found.', 404, 'MIX_ORDER_NOT_FOUND');
    }
    const pkg =
      MIX_SERVICE_PACKAGES[order.service_tier as keyof typeof MIX_SERVICE_PACKAGES] ||
      MIX_SERVICE_PACKAGES.two_track_mix;
    return {
      itemType: 'mixing',
      itemId: order.id,
      title: `${pkg.name}: ${order.track_title}`,
      artist: 'Lungobay Mastering Engineers',
      artistId: 'kezzy-west',
      trackIds: [],
      amount: order.amount_xaf,
      licenseTier: order.service_tier,
    };
  }

  if (params.itemType === 'ticket') {
    const ev = queryOne<DbEventRow>('SELECT * FROM events WHERE id = ?', params.itemId);
    if (!ev || ev.status === 'cancelled') {
      throw new FapshiError('Show event not found or cancelled.', 404, 'EVENT_NOT_FOUND');
    }
    const tiers = JSON.parse(ev.tiers) as EventTicketTier[];
    const tier = tiers.find((t) => t.id === params.ticketTierId) || tiers[0];
    if (!tier) {
      throw new FapshiError('Selected ticket tier is unavailable.', 400, 'INVALID_TICKET_TIER');
    }
    const qty = Math.max(1, Math.min(10, Math.round(Number(params.quantity || 1))));
    const remaining = Math.max(0, tier.capacity - (tier.sold || 0));
    if (remaining < qty) {
      throw new FapshiError(
        `Only ${remaining} ticket(s) remaining for ${tier.name}.`,
        409,
        'TICKETS_SOLD_OUT'
      );
    }
    const gross = tier.price * qty;
    return {
      itemType: 'ticket',
      itemId: ev.id,
      title: `${ev.title} — ${tier.name} (×${qty})`,
      artist: ev.promoter_name,
      artistId: ev.promoter_id,
      trackIds: [],
      amount: gross,
      licenseTier: `${tier.id}:${qty}`,
    };
  }

  if (params.itemType === 'subscription') {
    if (params.itemId !== 'featured' && params.itemId !== 'gold') {
      throw new FapshiError('Choose Featured or Gold account plan.', 400, 'INVALID_PLAN');
    }
    const plan = ACCOUNT_PLANS[params.itemId];
    return {
      itemType: 'subscription',
      itemId: plan.id,
      title: `${plan.name} (30-Day Membership)`,
      artist: 'Lungobay Platform',
      artistId: 'admin',
      trackIds: [],
      amount: plan.monthlyPriceXaf,
      licenseTier: null,
    };
  }

  const applyGoldDiscount = (rawAmount: number) => {
    const pct = getPlanForTier(buyerTier).buyerDiscountPct;
    if (!pct) return rawAmount;
    return Math.max(100, Math.round(rawAmount * (1 - pct / 100)));
  };

  if (params.itemType === 'ep') {
    const ep = getFeaturedEp();
    if (ep.id !== params.itemId) {
      throw new FapshiError('Requested EP was not found.', 404, 'ITEM_NOT_FOUND');
    }
    return {
      itemType: 'ep',
      itemId: ep.id,
      title: ep.title,
      artist: ep.artist,
      artistId: ep.artistId,
      trackIds: ep.trackIds,
      amount: applyGoldDiscount(ep.epPrice),
      licenseTier: null,
    };
  }

  const row = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', params.itemId);
  if (!row) {
    throw new FapshiError('Requested track or beat was not found.', 404, 'ITEM_NOT_FOUND');
  }
  const track = mapTrackRow(row);
  if (track.ownershipStatus !== 'verified') {
    throw new FapshiError(
      `"${track.title}" is awaiting Ownership Authenticity Verification before it can be sold on Lungobay.`,
      403,
      'OWNERSHIP_NOT_VERIFIED'
    );
  }

  if (track.kind === 'beat' || params.itemType === 'beat') {
    const tier: BeatLicenseTier = params.licenseTier || 'lease';
    const prices = track.beatPrices || {
      lease: track.price,
      stems: Math.round(track.price * 2.2),
      exclusive: Math.round(track.price * 7),
    };
    const amount = prices[tier];
    if (!amount || amount < 100) {
      throw new FapshiError('Invalid beat license tier.', 400, 'INVALID_LICENSE_TIER');
    }
    return {
      itemType: 'beat',
      itemId: track.id,
      title: track.title,
      artist: track.artist,
      artistId: track.artistId,
      trackIds: [track.id],
      amount: applyGoldDiscount(amount),
      licenseTier: tier,
    };
  }

  return {
    itemType: 'track',
    itemId: track.id,
    title: track.title,
    artist: track.artist,
    artistId: track.artistId,
    trackIds: [track.id],
    amount: applyGoldDiscount(track.price),
    licenseTier: null,
  };
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authed = asAuthed(req);
  if (!authed.currentUser || authed.currentUser.is_admin !== 1) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

export function createApiApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  app.use('/uploads', express.static(UPLOADS_ROOT));

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const authed = asAuthed(req);
    authed.currentUser = getSessionUser(req);
    authed.buyerToken = ensureBuyerToken(req, res);
    next();
  });

  // =========================================================
  // 1. FAPSHI GATEWAY STATUS, HEALTH & FEE CONFIG
  // =========================================================
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'lungobay-api',
      fapshi: getPublicGatewayStatus(),
      feeConfig: getPlatformFeeConfig(),
    });
  });

  app.get('/api/fapshi/status', async (req, res) => {
    const baseStatus = getPublicGatewayStatus();
    if (req.query.balances === '1') {
      const [colBal, payBal] = await Promise.all([
        baseStatus.collectionConfigured ? getServiceBalance('collection') : Promise.resolve(null),
        baseStatus.payoutConfigured ? getServiceBalance('payout') : Promise.resolve(null),
      ]);
      res.json({
        ...baseStatus,
        balances: {
          collection: typeof colBal?.balance === 'number' ? colBal.balance : null,
          payout: typeof payBal?.balance === 'number' ? payBal.balance : null,
        },
      });
      return;
    }
    res.json(baseStatus);
  });

  // =========================================================
  // 2. BOOTSTRAP & CATALOG
  // =========================================================
  app.get('/api/bootstrap', (req, res) => {
    const authed = asAuthed(req);
    const trackRows = queryAll<DbTrackRow>('SELECT * FROM tracks ORDER BY created_at DESC, streams DESC');
    const artistRows = queryAll<DbUserRow>(
      "SELECT * FROM users WHERE role != 'listener' ORDER BY monthly_streams DESC"
    );
    const featuredEp = getFeaturedEp();
    const purchasedTrackIds = getOwnedTrackIds(authed.currentUser?.id ?? null, authed.buyerToken);
    const purchases = getUserPurchases(authed.currentUser?.id ?? null, authed.buyerToken);
    const likedRows = authed.currentUser
      ? queryAll<{ track_id: string }>(
          'SELECT DISTINCT track_id FROM user_likes WHERE user_id = ? OR buyer_token = ?',
          authed.currentUser.id,
          authed.buyerToken
        )
      : queryAll<{ track_id: string }>(
          'SELECT DISTINCT track_id FROM user_likes WHERE buyer_token = ?',
          authed.buyerToken
        );
    const likedTrackIds = likedRows.map((r) => r.track_id);

    let payouts = [] as ReturnType<typeof mapPayoutRow>[];
    if (authed.currentUser) {
      const payoutRows = queryAll<DbPayoutRow>(
        'SELECT * FROM payouts WHERE artist_id = ? ORDER BY created_at DESC',
        authed.currentUser.id
      );
      payouts = payoutRows.map(mapPayoutRow);
    }

    const eventRows = queryAll<DbEventRow>(
      "SELECT * FROM events WHERE status != 'cancelled' ORDER BY featured DESC, event_date ASC"
    );
    const eventMap = new Map(eventRows.map((e) => [e.id, e]));
    const myTicketRows = authed.currentUser
      ? queryAll<DbTicketRow>(
          'SELECT * FROM tickets WHERE user_id = ? OR buyer_token = ? ORDER BY created_at DESC',
          authed.currentUser.id,
          authed.buyerToken
        )
      : queryAll<DbTicketRow>(
          'SELECT * FROM tickets WHERE buyer_token = ? ORDER BY created_at DESC',
          authed.buyerToken
        );

    res.json({
      user: authed.currentUser ? toAuthUser(authed.currentUser) : null,
      tracks: trackRows.map(mapTrackRow),
      featuredEp,
      artists: artistRows.map(mapArtistRow),
      events: eventRows.map(mapEventRow),
      myTickets: myTicketRows.map((t) => mapTicketRow(t, eventMap.get(t.event_id))),
      purchasedTrackIds,
      likedTrackIds,
      purchases,
      payouts,
      feeConfig: getPlatformFeeConfig(),
      voiceTagConfig: (() => {
        const { blobId: _ignored, ...pub } = getVoiceTagConfig();
        return pub;
      })(),
      accountPlans: Object.values(ACCOUNT_PLANS),
      fapshi: getPublicGatewayStatus(),
    });
  });

  app.post('/api/tracks/:id/stream', (req, res) => {
    const trackId = req.params.id;
    const track = queryOne<{ id: string; artist_id: string; streams: number }>(
      'SELECT id, artist_id, streams FROM tracks WHERE id = ?',
      trackId
    );
    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    db.prepare('UPDATE tracks SET streams = streams + 1 WHERE id = ?').run(trackId);
    db.prepare('UPDATE users SET monthly_streams = monthly_streams + 1 WHERE id = ?').run(track.artist_id);
    res.json({ ok: true, streams: track.streams + 1 });
  });

  // Toggle Liked Song (Spotify / Apple Music heart persistence)
  app.post('/api/tracks/:id/like', (req, res) => {
    const authed = asAuthed(req);
    const trackId = req.params.id;
    const existing = queryOne<{ id: string }>(
      'SELECT id FROM user_likes WHERE buyer_token = ? AND track_id = ?',
      authed.buyerToken,
      trackId
    );
    let liked = false;
    if (existing) {
      db.prepare('DELETE FROM user_likes WHERE id = ?').run(existing.id);
      liked = false;
    } else {
      db.prepare(
        'INSERT OR IGNORE INTO user_likes (id, user_id, buyer_token, track_id) VALUES (?, ?, ?, ?)'
      ).run(`lik_${crypto.randomUUID().slice(0, 12)}`, authed.currentUser?.id ?? null, authed.buyerToken, trackId);
      liked = true;
    }
    const likedRows = authed.currentUser
      ? queryAll<{ track_id: string }>(
          'SELECT DISTINCT track_id FROM user_likes WHERE user_id = ? OR buyer_token = ?',
          authed.currentUser.id,
          authed.buyerToken
        )
      : queryAll<{ track_id: string }>(
          'SELECT DISTINCT track_id FROM user_likes WHERE buyer_token = ?',
          authed.buyerToken
        );
    res.json({ liked, likedTrackIds: likedRows.map((r) => r.track_id) });
  });

  // Serve the official Lungobay Platform Voice Tag WAV (built-in or Admin custom upload)
  app.get('/api/platform/voice-tag.wav', (req, res) => {
    const cfg = getVoiceTagConfig();
    if (cfg.blobId) {
      const blob = getMediaBlob(cfg.blobId);
      if (blob) {
        streamBufferWithRange(req, res, Buffer.from(blob.data), blob.mime_type || 'audio/wav', {
          'Cache-Control': 'public, max-age=3600',
        });
        return;
      }
    }
    streamBufferWithRange(req, res, getBuiltInVoiceTagWav(), 'audio/wav', {
      'Cache-Control': 'public, max-age=3600',
    });
  });

  // Real Same-Origin HD Audio Stream (HTTP 206 Range streaming + automatic Lungobay Voice Tag!)
  app.get('/api/tracks/:id/stream-audio', async (req, res) => {
    try {
      const trackRow = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
      if (!trackRow) {
        res.status(404).json({ error: 'Track not found.' });
        return;
      }
      const audio = await resolveTrackStreamBuffer(trackRow);
      const tagCfg = getVoiceTagConfig();
      const rawPos = trackRow.voice_tag_position || tagCfg.defaultPosition;
      const tagPos: VoiceTagPosition =
        rawPos === 'end' || rawPos === 'both' ? rawPos : 'start';

      let finalBuf = audio.buf;
      let voiceTagHeader = 'disabled';

      if (tagCfg.enabled) {
        // Physically bake the Lungobay voice tag into PCM WAV streams (studio beats + uploaded WAVs!)
        if (isPcm16Wav(audio.buf)) {
          const customTagBlob = tagCfg.blobId ? getMediaBlob(tagCfg.blobId) : null;
          const tagWav =
            customTagBlob && isPcm16Wav(Buffer.from(customTagBlob.data))
              ? Buffer.from(customTagBlob.data)
              : getBuiltInVoiceTagWav();
          finalBuf = bakeVoiceTagIntoWav(audio.buf, tagWav, tagPos);
          voiceTagHeader = `baked-${tagPos}`;
        } else {
          // Compressed MP3 / M4A / OGG streams get real-time synced voice tag overlay in audioEngine
          voiceTagHeader = `overlay-${tagPos}`;
        }
      }

      streamBufferWithRange(req, res, finalBuf, audio.mimeType, {
        'X-Lungobay-Audio-Source': audio.source,
        'X-Lungobay-Voice-Tag': voiceTagHeader,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Audio stream error.' });
    }
  });

  // Serve media blobs stored safely inside SQLite (covers, AI covers & uploaded masters)
  app.get('/api/media/:id', (req, res) => {
    const blob = getMediaBlob(req.params.id);
    if (!blob) {
      res.status(404).send('Media not found');
      return;
    }
    streamBufferWithRange(req, res, Buffer.from(blob.data), blob.mime_type, {
      'Cache-Control': 'public, max-age=86400',
    });
  });

  // =========================================================
  // 3. AUTHENTICATION & CREATOR PROFILE
  // =========================================================
  app.get('/api/auth/me', (req, res) => {
    const authed = asAuthed(req);
    res.json({ user: authed.currentUser ? toAuthUser(authed.currentUser) : null });
  });

  app.post('/api/auth/register', (req, res) => {
    const authed = asAuthed(req);
    const { email, password, name, role, city, momoPhone, momoNetwork } = req.body || {};

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Enter your display or artist name.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    let cleanPhone = '670000000';
    let cleanNetwork: MoMoNetwork = momoNetwork === 'orange' ? 'orange' : 'mtn';
    if (momoPhone && typeof momoPhone === 'string' && momoPhone.trim()) {
      try {
        cleanPhone = normalizeCameroonPhone(momoPhone);
        cleanNetwork =
          momoNetwork === 'orange' || momoNetwork === 'mtn'
            ? momoNetwork
            : detectNetworkFromPhone(cleanPhone);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid Cameroon phone.' });
        return;
      }
    }

    const validRoles = ['listener', 'artist', 'producer', 'artist_producer', 'promoter'];
    const safeRole = validRoles.includes(role) ? role : 'artist_producer';
    const userId = `usr_${crypto.randomUUID().slice(0, 10)}`;
    const safeName = name.trim();
    const safeCity = typeof city === 'string' && city.trim() ? city.trim() : 'Douala';

    db.prepare(`
      INSERT INTO users (
        id, email, password_hash, name, role, is_admin, city, genre_label, bio,
        initials, momo_phone, momo_network, verified_momo
      ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      userId,
      normalizedEmail,
      hashPassword(password),
      safeName,
      safeRole,
      safeCity,
      safeRole === 'producer' ? 'Afrobeats · Makossa Beats' : 'Afropop · Hip-Hop',
      safeRole === 'listener'
        ? 'Cameroonian music supporter on Lungobay.'
        : `Independent creator based in ${safeCity} receiving direct MoMo payouts via Fapshi.`,
      computeInitials(safeName),
      cleanPhone,
      cleanNetwork
    );

    createSession(res, userId);
    mergeGuestEntitlements(authed.buyerToken, userId);

    const created = queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', userId)!;
    res.status(201).json({ user: toAuthUser(created) });
  });

  app.post('/api/auth/login', (req, res) => {
    const authed = asAuthed(req);
    const { email, password } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = queryOne<DbUserRow>(
      'SELECT * FROM users WHERE email = ?',
      String(email).trim().toLowerCase()
    );

    if (!row || !verifyPassword(String(password), row.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    createSession(res, row.id);
    mergeGuestEntitlements(authed.buyerToken, row.id);
    res.json({ user: toAuthUser(row) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = req.cookies?.[SESSION_COOKIE];
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    res.clearCookie(SESSION_COOKIE);
    res.json({ ok: true });
  });

  app.patch('/api/auth/profile', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const { name, city, bio, momoPhone, momoNetwork, role, genreLabel } = req.body || {};
    let cleanPhone = authed.currentUser.momo_phone;
    let cleanNetwork = authed.currentUser.momo_network;

    if (momoPhone && typeof momoPhone === 'string') {
      try {
        cleanPhone = normalizeCameroonPhone(momoPhone);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid MoMo phone number.' });
        return;
      }
    }
    if (momoNetwork === 'mtn' || momoNetwork === 'orange') {
      cleanNetwork = momoNetwork;
    }

    const validRoles = ['listener', 'artist', 'producer', 'artist_producer', 'promoter'];
    const nextRole = validRoles.includes(role) ? role : authed.currentUser.role;
    const nextName =
      typeof name === 'string' && name.trim().length >= 2 ? name.trim() : authed.currentUser.name;
    const nextCity =
      typeof city === 'string' && city.trim() ? city.trim() : authed.currentUser.city;
    const nextBio = typeof bio === 'string' ? bio.trim() : authed.currentUser.bio;
    const nextGenre =
      typeof genreLabel === 'string' && genreLabel.trim()
        ? genreLabel.trim()
        : authed.currentUser.genre_label;

    db.prepare(`
      UPDATE users
      SET name = ?, city = ?, bio = ?, genre_label = ?, momo_phone = ?, momo_network = ?, role = ?, initials = ?
      WHERE id = ?
    `).run(
      nextName,
      nextCity,
      nextBio,
      nextGenre,
      cleanPhone,
      cleanNetwork,
      nextRole,
      computeInitials(nextName),
      authed.currentUser.id
    );

    const updated = queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', authed.currentUser.id)!;
    res.json({ user: toAuthUser(updated) });
  });

  // =========================================================
  // 4. REAL FAPSHI COLLECTION PAYMENTS WITH PROFIT & FEE SPLIT
  // =========================================================
  app.post('/api/payments/direct-pay', async (req, res) => {
    const authed = asAuthed(req);
    try {
      const { itemType, itemId, licenseTier, ticketTierId, quantity, phone, network, email, payerName } = req.body || {};
      if (itemType === 'subscription' && !authed.currentUser) {
        res.status(401).json({ error: 'Sign in first to upgrade your account to Featured or Gold.' });
        return;
      }
      const buyerTier: AccountTier =
        authed.currentUser?.account_tier === 'gold' || authed.currentUser?.account_tier === 'featured'
          ? (authed.currentUser.account_tier as AccountTier)
          : 'free';
      const item = resolvePurchaseItem({ itemType, itemId, licenseTier, ticketTierId, quantity }, buyerTier);

      const creatorRow = queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', item.artistId);
      const creatorTier: AccountTier =
        creatorRow?.account_tier === 'gold' || creatorRow?.account_tier === 'featured'
          ? (creatorRow.account_tier as AccountTier)
          : 'free';

      const localPhone = normalizeCameroonPhone(String(phone || ''));
      const resolvedNetwork: MoMoNetwork =
        network === 'orange' || network === 'mtn' ? network : detectNetworkFromPhone(localPhone);

      const feeCfg = getPlatformFeeConfig();
      const split = calculateSaleBreakdown(item.amount, item.itemType, feeCfg, creatorTier);

      const txId = `tx_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      const externalId = `lb_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

      const explicitEmail = typeof email === 'string' && email.includes('@') ? email.trim() : '';
      const payerEmail =
        explicitEmail || authed.currentUser?.email || `buyer_${localPhone}@lungobay.cm`;
      const safePayerName =
        (typeof payerName === 'string' && payerName.trim()) ||
        authed.currentUser?.name ||
        'Lungobay Fan';

      const fapshiRes = await createDirectPay({
        amount: item.amount,
        phone: localPhone,
        network: resolvedNetwork,
        email: payerEmail,
        userId: authed.currentUser?.id || authed.buyerToken,
        externalId,
        payerName: safePayerName,
        reason: `Lungobay: ${item.title} by ${item.artist}`,
      });

      const initialStatus = (fapshiRes.status || 'CREATED').toUpperCase();

      db.prepare(`
        INSERT INTO transactions (
          id, external_id, fapshi_trans_id, user_id, buyer_token, buyer_email, buyer_name,
          buyer_phone, item_type, item_id, title, artist, artist_id, track_ids, license_tier,
          amount, fapshi_fee, artist_share, platform_fee, payment_method, fapshi_mode, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'direct', ?)
      `).run(
        txId,
        externalId,
        fapshiRes.transId,
        authed.currentUser?.id ?? null,
        authed.buyerToken,
        payerEmail,
        safePayerName,
        `+237 ${localPhone}`,
        item.itemType,
        item.itemId,
        item.title,
        item.artist,
        item.artistId,
        JSON.stringify(item.trackIds),
        item.licenseTier,
        split.grossAmount,
        split.fapshiCollectionFee,
        split.creatorNetShare,
        split.platformProfit,
        resolvedNetwork,
        initialStatus
      );

      let finalTx = queryOne<DbTransactionRow>('SELECT * FROM transactions WHERE id = ?', txId)!;
      if (initialStatus === 'SUCCESSFUL') {
        finalTx = settleTransactionIfPaid(txId, 'SUCCESSFUL') || finalTx;
        if (explicitEmail) {
          void deliverPurchaseToEmail(finalTx, explicitEmail).catch(() => {});
        }
      }

      res.status(201).json({
        transactionId: finalTx.id,
        externalId: finalTx.external_id,
        fapshiTransId: finalTx.fapshi_trans_id,
        status: finalTx.status,
        amount: finalTx.amount,
        fapshiFee: finalTx.fapshi_fee,
        platformFee: finalTx.platform_fee,
        artistShare: finalTx.artist_share,
        phone: finalTx.buyer_phone,
        network: resolvedNetwork,
        message:
          fapshiRes.message || 'Mobile Money prompt sent to your phone. Enter your PIN to approve.',
        purchase: finalTx.status === 'SUCCESSFUL' ? mapTransactionToPurchase(finalTx) : undefined,
      });
    } catch (err) {
      if (err instanceof FapshiError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code, details: err.details });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Payment initiation failed.' });
    }
  });

  app.post('/api/payments/initiate-pay', async (req, res) => {
    const authed = asAuthed(req);
    try {
      const { itemType, itemId, licenseTier, ticketTierId, quantity, email, payerName } = req.body || {};
      if (itemType === 'subscription' && !authed.currentUser) {
        res.status(401).json({ error: 'Sign in first to upgrade your account to Featured or Gold.' });
        return;
      }
      const buyerTier: AccountTier =
        authed.currentUser?.account_tier === 'gold' || authed.currentUser?.account_tier === 'featured'
          ? (authed.currentUser.account_tier as AccountTier)
          : 'free';
      const item = resolvePurchaseItem({ itemType, itemId, licenseTier, ticketTierId, quantity }, buyerTier);

      const creatorRow = queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', item.artistId);
      const creatorTier: AccountTier =
        creatorRow?.account_tier === 'gold' || creatorRow?.account_tier === 'featured'
          ? (creatorRow.account_tier as AccountTier)
          : 'free';

      const feeCfg = getPlatformFeeConfig();
      const split = calculateSaleBreakdown(item.amount, item.itemType, feeCfg, creatorTier);

      const cfg = getFapshiConfig();
      const txId = `tx_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      const externalId = `lb_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

      const payerEmail =
        (typeof email === 'string' && email.includes('@') && email.trim()) ||
        authed.currentUser?.email ||
        undefined;
      const redirectUrl = `${cfg.appUrl}/?fapshi_tx=${encodeURIComponent(txId)}`;

      const fapshiRes = await createHostedPay({
        amount: item.amount,
        email: payerEmail,
        userId: authed.currentUser?.id || authed.buyerToken,
        externalId,
        redirectUrl,
        reason: `Lungobay: ${item.title} by ${item.artist}`,
      });

      db.prepare(`
        INSERT INTO transactions (
          id, external_id, fapshi_trans_id, user_id, buyer_token, buyer_email, buyer_name,
          buyer_phone, item_type, item_id, title, artist, artist_id, track_ids, license_tier,
          amount, fapshi_fee, artist_share, platform_fee, payment_method, fapshi_mode, checkout_url, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'fapshi', 'hosted', ?, 'CREATED')
      `).run(
        txId,
        externalId,
        fapshiRes.transId,
        authed.currentUser?.id ?? null,
        authed.buyerToken,
        payerEmail ?? null,
        (typeof payerName === 'string' && payerName.trim()) || authed.currentUser?.name || null,
        null,
        item.itemType,
        item.itemId,
        item.title,
        item.artist,
        item.artistId,
        JSON.stringify(item.trackIds),
        item.licenseTier,
        split.grossAmount,
        split.fapshiCollectionFee,
        split.creatorNetShare,
        split.platformProfit,
        fapshiRes.link
      );

      res.status(201).json({
        transactionId: txId,
        externalId,
        fapshiTransId: fapshiRes.transId,
        checkoutUrl: fapshiRes.link,
        status: 'CREATED',
        amount: split.grossAmount,
        fapshiFee: split.fapshiCollectionFee,
        platformFee: split.platformProfit,
        artistShare: split.creatorNetShare,
      });
    } catch (err) {
      if (err instanceof FapshiError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code, details: err.details });
        return;
      }
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Hosted checkout initiation failed.',
      });
    }
  });

  app.get('/api/payments/:id/status', async (req, res) => {
    const authed = asAuthed(req);
    try {
      const tx = queryOne<DbTransactionRow>(
        'SELECT * FROM transactions WHERE id = ? OR fapshi_trans_id = ?',
        req.params.id,
        req.params.id
      );

      if (!tx) {
        res.status(404).json({ error: 'Transaction not found.' });
        return;
      }

      const isOwner =
        tx.buyer_token === authed.buyerToken ||
        (authed.currentUser &&
          (tx.user_id === authed.currentUser.id || authed.currentUser.is_admin === 1));
      if (!isOwner) {
        res.status(403).json({ error: 'Unauthorized transaction lookup.' });
        return;
      }

      let updated = tx;
      const wasSettled = tx.settled_to_wallet === 1;
      if (
        tx.fapshi_trans_id &&
        tx.status !== 'SUCCESSFUL' &&
        tx.status !== 'FAILED' &&
        tx.status !== 'EXPIRED'
      ) {
        const liveStatus = await getPaymentStatus(tx.fapshi_trans_id, 'collection');
        const resolvedStatus = (liveStatus.status || tx.status).toUpperCase();
        updated =
          settleTransactionIfPaid(
            tx.id,
            resolvedStatus,
            liveStatus.financialTransId ?? null,
            resolvedStatus === 'FAILED'
              ? liveStatus.message || 'Payment declined by MoMo operator.'
              : null
          ) || tx;

        if (
          !wasSettled &&
          updated.status === 'SUCCESSFUL' &&
          updated.buyer_email &&
          !updated.buyer_email.endsWith('@lungobay.cm')
        ) {
          void deliverPurchaseToEmail(updated, updated.buyer_email).catch(() => {});
        }
      }

      res.json({
        transactionId: updated.id,
        fapshiTransId: updated.fapshi_trans_id,
        status: updated.status,
        financialTransId: updated.financial_trans_id,
        failureReason: updated.failure_reason,
        amount: updated.amount,
        fapshiFee: updated.fapshi_fee,
        platformFee: updated.platform_fee,
        artistShare: updated.artist_share,
        title: updated.title,
        artist: updated.artist,
        trackIds: JSON.parse(updated.track_ids) as string[],
        purchase: updated.status === 'SUCCESSFUL' ? mapTransactionToPurchase(updated) : undefined,
      });
    } catch (err) {
      if (err instanceof FapshiError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Status check failed.' });
    }
  });

  // =========================================================
  // 5. FAPSHI WEBHOOK RECEIVER (POST /api/webhooks/fapshi)
  // =========================================================
  app.post('/api/webhooks/fapshi', async (req, res) => {
    try {
      const incomingSecret = req.header('x-wh-secret');
      if (!verifyWebhookSecret(incomingSecret)) {
        res.status(401).json({ error: 'Invalid webhook secret.' });
        return;
      }

      const payload = req.body || {};
      const fapshiTransId = typeof payload.transId === 'string' ? payload.transId : '';
      const externalId = typeof payload.externalId === 'string' ? payload.externalId : '';

      if (!fapshiTransId && !externalId) {
        res.status(400).json({ error: 'Missing transId or externalId in webhook payload.' });
        return;
      }

      const tx = queryOne<DbTransactionRow>(
        'SELECT * FROM transactions WHERE fapshi_trans_id = ? OR external_id = ?',
        fapshiTransId,
        externalId
      );

      if (tx) {
        const wasSettled = tx.settled_to_wallet === 1;
        let verifiedStatus = String(payload.status || tx.status).toUpperCase();
        let financialTransId: string | null = payload.financialTransId ?? null;
        if (tx.fapshi_trans_id) {
          try {
            const live = await getPaymentStatus(tx.fapshi_trans_id, 'collection');
            verifiedStatus = String(live.status || verifiedStatus).toUpperCase();
            financialTransId = live.financialTransId ?? financialTransId;
          } catch {
            // Fall back to authenticated webhook payload if live verify temporarily times out
          }
        }
        const settled = settleTransactionIfPaid(
          tx.id,
          verifiedStatus,
          financialTransId,
          verifiedStatus === 'FAILED' ? payload.message || 'Payment failed.' : null
        );
        if (
          !wasSettled &&
          settled?.status === 'SUCCESSFUL' &&
          settled.buyer_email &&
          !settled.buyer_email.endsWith('@lungobay.cm')
        ) {
          void deliverPurchaseToEmail(settled, settled.buyer_email).catch(() => {});
        }
        res.json({ received: true, type: 'collection', status: verifiedStatus });
        return;
      }

      const payout = queryOne<DbPayoutRow>(
        'SELECT * FROM payouts WHERE fapshi_trans_id = ? OR external_id = ?',
        fapshiTransId,
        externalId
      );

      if (payout) {
        const nextStatus = String(payload.status || payout.status).toUpperCase();
        if (nextStatus === 'SUCCESSFUL' && payout.status !== 'SUCCESSFUL') {
          db.prepare(
            "UPDATE payouts SET status = 'SUCCESSFUL', settled_at = COALESCE(settled_at, datetime('now')) WHERE id = ?"
          ).run(payout.id);
        } else if (nextStatus === 'FAILED' && payout.status === 'PROCESSING') {
          db.exec('BEGIN IMMEDIATE');
          try {
            db.prepare("UPDATE payouts SET status = 'FAILED', failure_reason = ? WHERE id = ?").run(
              payload.message || 'Payout failed on operator network.',
              payout.id
            );
            db.prepare('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?').run(
              payout.amount,
              payout.artist_id
            );
            db.exec('COMMIT');
          } catch (e) {
            db.exec('ROLLBACK');
            throw e;
          }
        }
        res.json({ received: true, type: 'payout', status: nextStatus });
        return;
      }

      res.json({ received: true, matched: false });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Webhook handling error.' });
    }
  });

  // =========================================================
  // 6. PERMANENT DOWNLOADS, RECEIPTS & EMAIL DELIVERY
  // =========================================================
  app.get('/api/tracks/:id/download', (req, res) => {
    const authed = asAuthed(req);
    const trackRow = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
    if (!trackRow) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }

    const ownedIds = new Set(getOwnedTrackIds(authed.currentUser?.id ?? null, authed.buyerToken));
    const isCreatorOrAdmin =
      authed.currentUser &&
      (authed.currentUser.id === trackRow.artist_id || authed.currentUser.is_admin === 1);
    if (!ownedIds.has(trackRow.id) && !isCreatorOrAdmin) {
      res.status(403).json({ error: 'Purchase this track via Fapshi MoMo to unlock lossless download.' });
      return;
    }

    streamTrackFile(res, trackRow);
  });

  app.get('/api/purchases/:id/receipt', (req, res) => {
    const authed = asAuthed(req);
    const tx = queryOne<DbTransactionRow>('SELECT * FROM transactions WHERE id = ?', req.params.id);
    if (!tx || tx.status !== 'SUCCESSFUL') {
      res.status(404).json({ error: 'Verified receipt not found.' });
      return;
    }
    const isOwner =
      tx.buyer_token === authed.buyerToken ||
      (authed.currentUser &&
        (tx.user_id === authed.currentUser.id || authed.currentUser.is_admin === 1));
    if (!isOwner) {
      res.status(403).json({ error: 'Unauthorized receipt request.' });
      return;
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="lungobay-receipt-${tx.id}.txt"`);
    res.send(buildReceiptText(tx));
  });

  app.post('/api/purchases/:id/send-email', async (req, res) => {
    const authed = asAuthed(req);
    const tx = queryOne<DbTransactionRow>('SELECT * FROM transactions WHERE id = ?', req.params.id);
    if (!tx || tx.status !== 'SUCCESSFUL') {
      res.status(404).json({ error: 'Confirmed purchase not found.' });
      return;
    }

    const isOwner =
      tx.buyer_token === authed.buyerToken ||
      (authed.currentUser &&
        (tx.user_id === authed.currentUser.id || authed.currentUser.is_admin === 1));
    if (!isOwner) {
      res.status(403).json({ error: 'Unauthorized email delivery request.' });
      return;
    }

    const email = String(req.body?.email || tx.buyer_email || authed.currentUser?.email || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address to receive your files.' });
      return;
    }

    const delivery = await deliverPurchaseToEmail(tx, email);
    res.json({
      delivery,
      message:
        delivery.status === 'SENT'
          ? `Download links & license sent to ${email}.`
          : delivery.errorMessage ||
            `Delivery prepared for ${email}. Configure SMTP in .env for automatic inbox delivery; you can download directly right now.`,
    });
  });

  // Signed permanent download link endpoint (clicked directly from buyer's email!)
  app.get('/api/dl/:token', (req, res) => {
    const verified = verifySignedDownloadToken(req.params.token);
    if (!verified) {
      res.status(403).send('Invalid or corrupted Lungobay download link.');
      return;
    }

    const tx = queryOne<DbTransactionRow>(
      "SELECT * FROM transactions WHERE id = ? AND status = 'SUCCESSFUL'",
      verified.transactionId
    );
    if (!tx) {
      res.status(404).send('Verified purchase not found for this download link.');
      return;
    }

    if (verified.kind === 'receipt') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="lungobay-receipt-${tx.id}.txt"`);
      res.send(buildReceiptText(tx));
      return;
    }

    const allowedTracks = JSON.parse(tx.track_ids) as string[];
    if (!allowedTracks.includes(verified.trackId)) {
      res.status(403).send('Track is not included in this purchase.');
      return;
    }

    const trackRow = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', verified.trackId);
    if (!trackRow) {
      res.status(404).send('Track file not found.');
      return;
    }
    streamTrackFile(res, trackRow);
  });

  // =========================================================
  // 7. ARTIST & PRODUCER STUDIO (MANAGEMENT, UPLOADS, FAPSHI PAYOUTS)
  // =========================================================
  app.get('/api/studio/overview', async (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Sign in to access Creator & Producer Studio.' });
      return;
    }

    const user = queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', authed.currentUser.id)!;
    const payoutRows = queryAll<DbPayoutRow>(
      'SELECT * FROM payouts WHERE artist_id = ? ORDER BY created_at DESC',
      user.id
    );
    const salesRows = queryAll<DbTransactionRow>(
      "SELECT * FROM transactions WHERE artist_id = ? AND status = 'SUCCESSFUL' ORDER BY COALESCE(confirmed_at, created_at) DESC LIMIT 50",
      user.id
    );

    const salesAgg = queryOne<{
      gross_sales: number | null;
      fapshi_fees: number | null;
      platform_fees: number | null;
      net_earned: number | null;
      song_sales: number | null;
      beat_sales: number | null;
      ticket_sales: number | null;
    }>(
      `SELECT
        SUM(amount) as gross_sales,
        SUM(fapshi_fee) as fapshi_fees,
        SUM(platform_fee) as platform_fees,
        SUM(artist_share) as net_earned,
        SUM(CASE WHEN item_type IN ('track', 'ep') THEN artist_share ELSE 0 END) as song_sales,
        SUM(CASE WHEN item_type = 'beat' THEN artist_share ELSE 0 END) as beat_sales,
        SUM(CASE WHEN item_type = 'ticket' THEN artist_share ELSE 0 END) as ticket_sales
      FROM transactions
      WHERE artist_id = ? AND status = 'SUCCESSFUL'`,
      user.id
    );

    const payoutAgg = queryOne<{
      withdrawn_gross: number | null;
      withdrawn_net: number | null;
      withdraw_fees: number | null;
    }>(
      `SELECT
        SUM(amount) as withdrawn_gross,
        SUM(net_amount) as withdrawn_net,
        SUM(fapshi_fee + momo_fee + platform_fee) as withdraw_fees
      FROM payouts
      WHERE artist_id = ? AND status = 'SUCCESSFUL'`,
      user.id
    );

    const gwStatus = getPublicGatewayStatus();
    const [colBal, payBal] = await Promise.all([
      gwStatus.collectionConfigured ? getServiceBalance('collection') : Promise.resolve(null),
      gwStatus.payoutConfigured ? getServiceBalance('payout') : Promise.resolve(null),
    ]);

    res.json({
      user: toAuthUser(user),
      payouts: payoutRows.map(mapPayoutRow),
      recentSales: salesRows.map(mapTransactionToPurchase),
      financeSummary: {
        availableBalanceXaf: user.wallet_balance,
        grossSalesXaf: Math.max(salesAgg?.gross_sales || 0, user.direct_sales_revenue),
        fapshiFeesXaf: salesAgg?.fapshi_fees || 0,
        platformFeesXaf: salesAgg?.platform_fees || 0,
        netEarnedXaf: Math.max(salesAgg?.net_earned || 0, user.direct_sales_revenue),
        songSalesXaf: salesAgg?.song_sales || 0,
        beatSalesXaf: salesAgg?.beat_sales || 0,
        ticketSalesXaf: salesAgg?.ticket_sales || 0,
        withdrawnGrossXaf: payoutAgg?.withdrawn_gross || 0,
        withdrawnNetXaf: payoutAgg?.withdrawn_net || 0,
        withdrawalFeesXaf: payoutAgg?.withdraw_fees || 0,
      },
      feeConfig: getPlatformFeeConfig(),
      voiceTagConfig: (() => {
        const { blobId: _ignored, ...pub } = getVoiceTagConfig();
        return pub;
      })(),
      fapshi: {
        ...gwStatus,
        balances: {
          collection: typeof colBal?.balance === 'number' ? colBal.balance : null,
          payout: typeof payBal?.balance === 'number' ? payBal.balance : null,
        },
      },
    });
  });

  app.post(
    '/api/studio/tracks',
    (req, res, next) => {
      const authed = asAuthed(req);
      if (!authed.currentUser) {
        res.status(401).json({ error: 'Please sign in to upload songs or beats.' });
        return;
      }
      uploadMiddleware.fields([
        { name: 'audio', maxCount: 1 },
        { name: 'cover', maxCount: 1 },
        { name: 'proof', maxCount: 1 },
      ])(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const authed = asAuthed(req);
      const user = authed.currentUser!;

      // Enforce Free / Featured / Gold upload quota
      const userPlan = getPlanForTier(user.account_tier);
      if (userPlan.maxUploads !== null && user.is_admin !== 1) {
        const currentCount =
          (queryOne<{ c: number }>('SELECT COUNT(*) as c FROM tracks WHERE artist_id = ?', user.id)
            ?.c ?? 0);
        if (currentCount >= userPlan.maxUploads) {
          res.status(403).json({
            error: `Your ${userPlan.name} allows up to ${userPlan.maxUploads} uploads. Upgrade to Featured (25 uploads) or Gold (Unlimited) to publish more!`,
            code: 'UPGRADE_REQUIRED',
          });
          return;
        }
      }

      const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
      const audioFile = files.audio?.[0];
      const coverFile = files.cover?.[0];
      const proofFile = files.proof?.[0];

      const kind = req.body.kind === 'beat' ? 'beat' : 'song';
      const title = String(req.body.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Enter a title before publishing.' });
        return;
      }

      // Ownership & Copyright Authenticity validation
      const rightsHolderName = String(req.body.rightsHolderName || user.name || '').trim();
      const attestation = String(req.body.attestation || '').toLowerCase() === 'true';
      if (!attestation && user.is_admin !== 1) {
        res.status(400).json({
          error:
            'You must confirm the Copyright & Master Ownership Attestation before submitting a release for sale.',
        });
        return;
      }
      if (rightsHolderName.length < 2) {
        res.status(400).json({ error: 'Enter the legal rights holder / master owner name.' });
        return;
      }

      const validProofTypes = [
        'sonacam_cert',
        'isrc_distributor',
        'daw_stems_proof',
        'split_sheet',
        'id_declaration',
      ];
      const proofType = validProofTypes.includes(req.body.proofType)
        ? String(req.body.proofType)
        : 'sonacam_cert';
      const isrcCode = String(req.body.isrcCode || '').trim() || null;

      const validGenres: Genre[] = ['afropop', 'makossa', 'bikutsi', 'mbole', 'hiphop'];
      const genre: Genre = validGenres.includes(req.body.genre) ? req.body.genre : 'afropop';
      const city = String(req.body.city || user.city || 'Douala').trim();
      const rawDuration = String(req.body.duration || '03:24').trim();
      const duration = /^\d{2}:\d{2}$/.test(rawDuration) ? rawDuration : '03:24';
      const [mm, ss] = duration.split(':').map(Number);
      const durationSec = Math.max(15, (mm || 3) * 60 + (ss || 20));

      const price = parseInt(String(req.body.price || (kind === 'beat' ? '15000' : '500')), 10);
      if (!Number.isFinite(price) || price < 100) {
        res.status(400).json({ error: 'Minimum price is 100 XAF (Fapshi minimum).' });
        return;
      }

      let beatPricesJson: string | null = null;
      if (kind === 'beat') {
        const lease = Math.max(1000, price);
        const stemsRaw = parseInt(String(req.body.stemsPrice || lease * 2), 10);
        const exclRaw = parseInt(String(req.body.exclusivePrice || lease * 6), 10);
        beatPricesJson = JSON.stringify({
          lease,
          stems: Number.isFinite(stemsRaw) && stemsRaw >= lease ? stemsRaw : lease * 2,
          exclusive: Number.isFinite(exclRaw) && exclRaw >= lease ? exclRaw : lease * 6,
        });
      }

      const bpmRaw = parseInt(String(req.body.bpm || '112'), 10);
      const bpm = Number.isFinite(bpmRaw) ? Math.min(180, Math.max(70, bpmRaw)) : 112;
      const musicalKey = kind === 'beat' ? String(req.body.musicalKey || 'A Minor').trim() : null;

      const genreLabelMap: Record<Genre, string> = {
        makossa: kind === 'beat' ? 'Makossa Instrumental' : 'Makossa',
        afropop: kind === 'beat' ? 'Afrobeats Instrumental' : 'Afropop',
        bikutsi: kind === 'beat' ? 'Bikutsi Instrumental' : 'Bikutsi',
        mbole: kind === 'beat' ? 'Mbole Instrumental' : 'Mbole',
        hiphop: kind === 'beat' ? 'Hip-Hop / Rap Beat' : 'Hip-Hop / Rap',
      };

      const id = `trk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      let audioBlobId: string | null = null;
      let audioSha256: string | null = null;
      let coverBlobId: string | null = null;
      let proofBlobId: string | null = null;

      // Persist uploaded audio & check SHA-256 fingerprint against existing catalog to block stolen re-uploads!
      if (audioFile && fs.existsSync(audioFile.path)) {
        const audioBuf = fs.readFileSync(audioFile.path);
        const fingerprint = crypto.createHash('sha256').update(audioBuf).digest('hex');
        const duplicate = findTrackByAudioSha256(fingerprint);
        if (duplicate && duplicate.artist_id !== user.id) {
          res.status(409).json({
            error: `Copyright Fingerprint Match: This master audio file is already registered on Lungobay by ${duplicate.artist} ("${duplicate.title}"). Upload blocked to protect original ownership.`,
            code: 'COPYRIGHT_DUPLICATE',
          });
          return;
        }
        audioSha256 = fingerprint;
        if (audioBuf.length <= 25 * 1024 * 1024) {
          const saved = saveMediaBlob({
            kind: 'audio',
            filename: audioFile.originalname || audioFile.filename,
            mimeType: audioFile.mimetype || 'audio/mpeg',
            buffer: audioBuf,
          });
          audioBlobId = saved.id;
        }
      }

      if (coverFile && fs.existsSync(coverFile.path)) {
        const coverBuf = fs.readFileSync(coverFile.path);
        if (coverBuf.length <= 10 * 1024 * 1024) {
          const saved = saveMediaBlob({
            kind: 'cover',
            filename: coverFile.originalname || coverFile.filename,
            mimeType: coverFile.mimetype || 'image/jpeg',
            buffer: coverBuf,
          });
          coverBlobId = saved.id;
        }
      } else if (typeof req.body.aiCoverBlobId === 'string' && req.body.aiCoverBlobId.trim()) {
        const requestedBlob = getMediaBlob(req.body.aiCoverBlobId.trim());
        if (requestedBlob && requestedBlob.kind === 'cover') {
          coverBlobId = requestedBlob.id;
        }
      }

      if (proofFile && fs.existsSync(proofFile.path)) {
        const proofBuf = fs.readFileSync(proofFile.path);
        if (proofBuf.length <= 15 * 1024 * 1024) {
          const saved = saveMediaBlob({
            kind: 'proof',
            filename: proofFile.originalname || proofFile.filename,
            mimeType: proofFile.mimetype || 'application/pdf',
            buffer: proofBuf,
          });
          proofBlobId = saved.id;
        }
      }

      const audioUrl = audioBlobId
        ? `/api/tracks/${id}/stream-audio`
        : audioFile
          ? `/uploads/audio/${audioFile.filename}`
          : null;
      const coverUrl = coverBlobId
        ? `/api/media/${coverBlobId}`
        : coverFile
          ? `/uploads/covers/${coverFile.filename}`
          : kind === 'beat'
            ? '/src/assets/images/cover_yaounde_nights_1797962676729.jpg'
            : '/src/assets/images/cover_wouri_echoes_1797962676473.jpg';
      const proofDocumentUrl = proofBlobId
        ? `/api/media/${proofBlobId}`
        : proofFile
          ? `/uploads/proofs/${proofFile.filename}`
          : null;

      // New artist uploads require Admin Ownership Authenticity Verification before sales unlock
      const initialOwnershipStatus = user.is_admin === 1 ? 'verified' : 'pending';
      const defaultTagPos = getVoiceTagConfig().defaultPosition;
      const rawTagPos = String(req.body.voiceTagPosition || defaultTagPos);
      const voiceTagPosition: VoiceTagPosition =
        rawTagPos === 'end' || rawTagPos === 'both' || rawTagPos === 'start'
          ? rawTagPos
          : defaultTagPos;

      if (user.role === 'listener') {
        db.prepare("UPDATE users SET role = 'artist_producer' WHERE id = ?").run(user.id);
      }

      db.prepare(`
        INSERT INTO tracks (
          id, kind, title, artist, artist_id, city, genre, genre_label,
          cover, audio_url, audio_blob_id, cover_blob_id, duration, duration_sec,
          price, beat_prices, musical_key, featured_in_fresh, bpm, key_freq, mood,
          ownership_status, isrc_code, rights_holder_name, proof_type, proof_blob_id,
          proof_document_url, audio_sha256, verified_at, voice_tag_position
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 220, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        kind,
        title,
        kind === 'beat' && !user.name.toLowerCase().includes('beat') ? `${user.name} Beats` : user.name,
        user.id,
        city,
        genre,
        genreLabelMap[genre],
        coverUrl,
        audioUrl,
        audioBlobId,
        coverBlobId,
        duration,
        durationSec,
        price,
        beatPricesJson,
        musicalKey,
        bpm,
        genre,
        initialOwnershipStatus,
        isrcCode,
        rightsHolderName,
        proofType,
        proofBlobId,
        proofDocumentUrl,
        audioSha256,
        initialOwnershipStatus === 'verified' ? new Date().toISOString() : null,
        voiceTagPosition
      );

      db.prepare('UPDATE users SET releases_count = releases_count + 1 WHERE id = ?').run(user.id);

      const created = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', id)!;
      res.status(201).json({ track: mapTrackRow(created) });
    }
  );

  // Free Optional AI Cover Art Generator (DistroKid-style, 0 XAF for all creators!)
  app.post('/api/studio/ai-cover', async (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Sign in to generate free AI cover art.' });
      return;
    }
    try {
      const user = authed.currentUser;
      const title = String(req.body?.title || 'Untitled Release').trim().slice(0, 80);
      const artist = String(req.body?.artist || user.name || 'Lungobay Artist').trim().slice(0, 60);
      const genre = String(req.body?.genre || 'Afropop').trim().slice(0, 40);
      const city = String(req.body?.city || user.city || 'Douala').trim().slice(0, 40);
      const customPrompt = String(req.body?.prompt || '').trim().slice(0, 320);
      const styleRaw = String(req.body?.style || 'afro_luxury');
      const style: AiCoverStyleId =
        styleRaw in AI_COVER_STYLES ? (styleRaw as AiCoverStyleId) : 'afro_luxury';
      const mode = req.body?.mode === 'instant' ? 'instant' : 'auto';
      const includeText = req.body?.includeText !== false;
      const explicitBadge = Boolean(req.body?.explicitBadge);

      const generated = await generateAiCoverArt({
        title,
        artist,
        genre,
        city,
        style,
        customPrompt,
        mode,
        includeText,
        explicitBadge,
      });

      const saved = saveMediaBlob({
        kind: 'cover',
        filename: generated.filename,
        mimeType: generated.mimeType,
        buffer: generated.buffer,
      });

      res.status(201).json({
        blobId: saved.id,
        coverUrl: `/api/media/${saved.id}`,
        provider: generated.provider,
        style: generated.style,
        promptUsed: generated.promptUsed,
        mimeType: generated.mimeType,
        free: true,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'AI cover generation failed.',
      });
    }
  });

  // Apply an AI-generated (or uploaded) cover blob to an existing track in Studio Catalog
  app.patch('/api/studio/tracks/:id/cover', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const track = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    if (track.artist_id !== authed.currentUser.id && authed.currentUser.is_admin !== 1) {
      res.status(403).json({ error: 'You can only update cover art on your own releases.' });
      return;
    }
    const blobId = String(req.body?.aiCoverBlobId || '').trim();
    const blob = getMediaBlob(blobId);
    if (!blob || blob.kind !== 'cover') {
      res.status(400).json({ error: 'Valid AI cover art blob ID is required.' });
      return;
    }
    const coverUrl = `/api/media/${blob.id}`;
    db.prepare('UPDATE tracks SET cover_blob_id = ?, cover = ? WHERE id = ?').run(
      blob.id,
      coverUrl,
      track.id
    );
    const updated = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', track.id)!;
    res.json({ track: mapTrackRow(updated), message: 'Cover art updated and saved in SQLite.' });
  });

  // Submit or resubmit Ownership Authenticity Proof for an existing release
  app.post(
    '/api/studio/tracks/:id/ownership-proof',
    (req, res, next) => {
      const authed = asAuthed(req);
      if (!authed.currentUser) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      uploadMiddleware.single('proof')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Proof upload failed.' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const authed = asAuthed(req);
      const track = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
      if (!track) {
        res.status(404).json({ error: 'Track not found.' });
        return;
      }
      if (track.artist_id !== authed.currentUser!.id && authed.currentUser!.is_admin !== 1) {
        res.status(403).json({ error: 'Unauthorized.' });
        return;
      }

      const rightsHolderName = String(req.body?.rightsHolderName || track.rights_holder_name || authed.currentUser!.name).trim();
      const isrcCode = String(req.body?.isrcCode || track.isrc_code || '').trim() || null;
      const proofType = String(req.body?.proofType || track.proof_type || 'sonacam_cert');

      let proofBlobId = track.proof_blob_id;
      let proofDocumentUrl = track.proof_document_url;
      if (req.file && fs.existsSync(req.file.path)) {
        const buf = fs.readFileSync(req.file.path);
        const saved = saveMediaBlob({
          kind: 'proof',
          filename: req.file.originalname || req.file.filename,
          mimeType: req.file.mimetype || 'application/pdf',
          buffer: buf,
        });
        proofBlobId = saved.id;
        proofDocumentUrl = `/api/media/${saved.id}`;
      }

      db.prepare(`
        UPDATE tracks
        SET ownership_status = 'pending',
            rights_holder_name = ?,
            isrc_code = ?,
            proof_type = ?,
            proof_blob_id = ?,
            proof_document_url = ?,
            rejection_reason = NULL
        WHERE id = ?
      `).run(rightsHolderName, isrcCode, proofType, proofBlobId, proofDocumentUrl, track.id);

      const updated = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', track.id)!;
      res.json({
        track: mapTrackRow(updated),
        message: 'Ownership proof submitted for Admin verification.',
      });
    }
  );

  // Upload or replace a real HD audio master file on ANY existing song or beat (saved into SQLite!)
  app.post(
    '/api/studio/tracks/:id/audio',
    (req, res, next) => {
      const authed = asAuthed(req);
      if (!authed.currentUser) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      uploadMiddleware.single('audio')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Audio upload failed.' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const authed = asAuthed(req);
      const track = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
      if (!track) {
        res.status(404).json({ error: 'Track not found.' });
        return;
      }
      if (track.artist_id !== authed.currentUser!.id && authed.currentUser!.is_admin !== 1) {
        res.status(403).json({ error: 'You can only upload audio for your own releases.' });
        return;
      }
      const audioFile = req.file;
      if (!audioFile || !fs.existsSync(audioFile.path)) {
        res.status(400).json({ error: 'Select an MP3, WAV, FLAC, M4A, or OGG audio file.' });
        return;
      }

      const buf = fs.readFileSync(audioFile.path);
      const fingerprint = crypto.createHash('sha256').update(buf).digest('hex');
      const duplicate = findTrackByAudioSha256(fingerprint, track.id);
      if (duplicate && duplicate.artist_id !== authed.currentUser!.id && authed.currentUser!.is_admin !== 1) {
        res.status(409).json({
          error: `Copyright Fingerprint Match: Audio already registered by ${duplicate.artist} ("${duplicate.title}").`,
          code: 'COPYRIGHT_DUPLICATE',
        });
        return;
      }

      const savedBlob =
        buf.length <= 25 * 1024 * 1024
          ? saveMediaBlob({
              kind: 'audio',
              filename: audioFile.originalname || audioFile.filename,
              mimeType: audioFile.mimetype || 'audio/mpeg',
              buffer: buf,
            })
          : null;
      const blobId = savedBlob?.id ?? null;

      const audioUrl = blobId
        ? `/api/tracks/${track.id}/stream-audio`
        : `/uploads/audio/${audioFile.filename}`;

      db.prepare('UPDATE tracks SET audio_url = ?, audio_blob_id = ?, audio_sha256 = ? WHERE id = ?').run(
        audioUrl,
        blobId,
        fingerprint,
        track.id
      );
      hdAudioCache.delete(track.id);

      const updated = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', track.id)!;
      res.json({
        track: mapTrackRow(updated),
        savedInDatabase: Boolean(blobId),
        sizeBytes: buf.length,
      });
    }
  );

  // Upload & replace Cover Art image directly on ANY existing song or beat (saved into SQLite!)
  app.post(
    '/api/studio/tracks/:id/cover-upload',
    (req, res, next) => {
      const authed = asAuthed(req);
      if (!authed.currentUser) {
        res.status(401).json({ error: 'Please sign in first.' });
        return;
      }
      uploadMiddleware.single('cover')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Cover upload failed.' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const authed = asAuthed(req);
      const track = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
      if (!track) {
        res.status(404).json({ error: 'Track not found.' });
        return;
      }
      if (track.artist_id !== authed.currentUser!.id && authed.currentUser!.is_admin !== 1) {
        res.status(403).json({ error: 'You can only update cover art on your own releases.' });
        return;
      }
      const coverFile = req.file;
      if (!coverFile || !fs.existsSync(coverFile.path)) {
        res.status(400).json({ error: 'Select a JPG, PNG, or WEBP cover art image.' });
        return;
      }
      const buf = fs.readFileSync(coverFile.path);
      if (buf.length > 10 * 1024 * 1024) {
        res.status(400).json({ error: 'Cover art image must be under 10 MB.' });
        return;
      }
      const saved = saveMediaBlob({
        kind: 'cover',
        filename: coverFile.originalname || coverFile.filename,
        mimeType: coverFile.mimetype || 'image/jpeg',
        buffer: buf,
      });
      const coverUrl = `/api/media/${saved.id}`;
      db.prepare('UPDATE tracks SET cover_blob_id = ?, cover = ? WHERE id = ?').run(
        saved.id,
        coverUrl,
        track.id
      );
      const updated = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', track.id)!;
      res.json({ track: mapTrackRow(updated), message: 'Cover art uploaded & saved into database.' });
    }
  );

  app.patch('/api/studio/tracks/:id', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const track = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    if (track.artist_id !== authed.currentUser.id && authed.currentUser.is_admin !== 1) {
      res.status(403).json({ error: 'You can only update your own releases.' });
      return;
    }

    const body = req.body || {};
    const nextTitle =
      typeof body.title === 'string' && body.title.trim().length >= 2
        ? body.title.trim()
        : track.title;
    const validGenres: Genre[] = ['afropop', 'makossa', 'bikutsi', 'mbole', 'hiphop'];
    const nextGenre: Genre = validGenres.includes(body.genre) ? body.genre : (track.genre as Genre);
    const genreLabelMap: Record<Genre, string> = {
      makossa: track.kind === 'beat' ? 'Makossa Instrumental' : 'Makossa',
      afropop: track.kind === 'beat' ? 'Afrobeats Instrumental' : 'Afropop',
      bikutsi: track.kind === 'beat' ? 'Bikutsi Instrumental' : 'Bikutsi',
      mbole: track.kind === 'beat' ? 'Mbole Instrumental' : 'Mbole',
      hiphop: track.kind === 'beat' ? 'Hip-Hop / Rap Beat' : 'Hip-Hop / Rap',
    };
    const nextGenreLabel = genreLabelMap[nextGenre] || track.genre_label;
    const nextCity =
      typeof body.city === 'string' && body.city.trim() ? body.city.trim() : track.city;
    const nextAlbum =
      typeof body.album === 'string' ? body.album.trim() || null : track.album;
    const nextYear =
      body.year !== undefined && Number.isFinite(Number(body.year))
        ? Math.max(1960, Math.min(2035, Math.round(Number(body.year))))
        : track.year;
    const rawDuration = typeof body.duration === 'string' ? body.duration.trim() : '';
    const nextDuration = /^\d{2}:\d{2}$/.test(rawDuration) ? rawDuration : track.duration;
    const [dm, ds] = nextDuration.split(':').map(Number);
    const nextDurationSec = Math.max(15, (dm || 3) * 60 + (ds || 0));
    const nextBpm =
      body.bpm !== undefined && Number.isFinite(Number(body.bpm))
        ? Math.max(60, Math.min(200, Math.round(Number(body.bpm))))
        : track.bpm;
    const nextKey =
      typeof body.musicalKey === 'string' ? body.musicalKey.trim() || null : track.musical_key;
    const nextIsrc =
      typeof body.isrcCode === 'string' ? body.isrcCode.trim() || null : track.isrc_code;
    const nextRightsHolder =
      typeof body.rightsHolderName === 'string' && body.rightsHolderName.trim().length >= 2
        ? body.rightsHolderName.trim()
        : track.rights_holder_name;
    const nextVoiceTagPos: VoiceTagPosition =
      body.voiceTagPosition === 'start' ||
      body.voiceTagPosition === 'end' ||
      body.voiceTagPosition === 'both'
        ? body.voiceTagPosition
        : ((track.voice_tag_position as VoiceTagPosition) || 'start');

    const nextPrice =
      body.price !== undefined ? parseInt(String(body.price), 10) : track.price;

    if (!Number.isFinite(nextPrice) || nextPrice < 100) {
      res.status(400).json({ error: 'Minimum price is 100 XAF.' });
      return;
    }

    let nextBeatPrices = track.beat_prices;
    if (track.kind === 'beat') {
      const existing = track.beat_prices
        ? (JSON.parse(track.beat_prices) as { lease: number; stems: number; exclusive: number })
        : { lease: track.price, stems: track.price * 2, exclusive: track.price * 6 };
      const lease = nextPrice;
      const stems =
        body.stemsPrice !== undefined && Number.isFinite(Number(body.stemsPrice))
          ? Math.max(lease, Math.round(Number(body.stemsPrice)))
          : existing.stems;
      const exclusive =
        body.exclusivePrice !== undefined && Number.isFinite(Number(body.exclusivePrice))
          ? Math.max(stems, Math.round(Number(body.exclusivePrice)))
          : existing.exclusive;
      nextBeatPrices = JSON.stringify({ lease, stems, exclusive });
    }

    db.prepare(`
      UPDATE tracks
      SET title = ?,
          genre = ?,
          genre_label = ?,
          city = ?,
          album = ?,
          year = ?,
          duration = ?,
          duration_sec = ?,
          bpm = ?,
          musical_key = ?,
          price = ?,
          beat_prices = ?,
          isrc_code = ?,
          rights_holder_name = ?,
          voice_tag_position = ?
      WHERE id = ?
    `).run(
      nextTitle,
      nextGenre,
      nextGenreLabel,
      nextCity,
      nextAlbum,
      nextYear,
      nextDuration,
      nextDurationSec,
      nextBpm,
      nextKey,
      nextPrice,
      nextBeatPrices,
      nextIsrc,
      nextRightsHolder,
      nextVoiceTagPos,
      track.id
    );

    const updated = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', track.id)!;
    res.json({ track: mapTrackRow(updated) });
  });

  app.delete('/api/studio/tracks/:id', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const track = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    if (track.artist_id !== authed.currentUser.id && authed.currentUser.is_admin !== 1) {
      res.status(403).json({ error: 'You can only delete your own releases.' });
      return;
    }
    db.prepare('DELETE FROM tracks WHERE id = ?').run(track.id);
    db.prepare(
      'UPDATE users SET releases_count = MAX(0, releases_count - 1) WHERE id = ?'
    ).run(track.artist_id);
    res.json({ ok: true, deletedId: track.id });
  });

  // Real Fapshi Artist Payout with Fapshi + MTN/Orange MoMo Fee Deduction
  app.post('/api/studio/payouts', async (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Please sign in to withdraw earnings.' });
      return;
    }

    const feeCfg = getPlatformFeeConfig();
    const amount = parseInt(String(req.body?.amount || '0'), 10);
    const rawPhone = String(req.body?.phone || authed.currentUser.momo_phone || '').trim();
    const rawNetwork = req.body?.network;

    const minAllowed = Math.max(100, feeCfg.minPayoutXaf);
    const maxAllowed = Math.min(500_000, feeCfg.maxPayoutXaf);

    if (!Number.isInteger(amount) || amount < minAllowed || amount > maxAllowed) {
      res.status(400).json({
        error: `MoMo withdrawal must be between ${minAllowed.toLocaleString('en-US')} XAF and ${maxAllowed.toLocaleString('en-US')} XAF.`,
      });
      return;
    }

    let localPhone: string;
    try {
      localPhone = normalizeCameroonPhone(rawPhone);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid Cameroon MoMo phone.' });
      return;
    }

    const network: MoMoNetwork =
      rawNetwork === 'orange' || rawNetwork === 'mtn'
        ? rawNetwork
        : detectNetworkFromPhone(localPhone);

    const creatorTier: AccountTier =
      authed.currentUser.account_tier === 'gold' || authed.currentUser.account_tier === 'featured'
        ? (authed.currentUser.account_tier as AccountTier)
        : 'free';
    const breakdown = calculateWithdrawalBreakdown(amount, network, feeCfg, creatorTier);
    if (breakdown.netPayoutAmount < 100) {
      res.status(400).json({
        error: 'Net payout after Fapshi & MoMo fees must be at least 100 XAF.',
      });
      return;
    }

    const payoutId = `pay_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const externalId = `lb_pay_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const maskedNumber = maskCameroonPhone(localPhone);

    // Atomically reserve requested gross withdrawal amount from creator wallet
    db.exec('BEGIN IMMEDIATE');
    let currentUserRow: DbUserRow;
    try {
      currentUserRow = queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', authed.currentUser.id)!;

      if (amount > currentUserRow.wallet_balance) {
        db.exec('ROLLBACK');
        res.status(400).json({
          error: `Insufficient wallet balance. Available: ${currentUserRow.wallet_balance.toLocaleString('en-US')} XAF.`,
        });
        return;
      }

      db.prepare('UPDATE users SET wallet_balance = wallet_balance - ? WHERE id = ?').run(
        amount,
        currentUserRow.id
      );

      db.prepare(`
        INSERT INTO payouts (
          id, external_id, artist_id, network, phone, masked_number,
          amount, fapshi_fee, momo_fee, platform_fee, net_amount, status, message
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PROCESSING', ?)
      `).run(
        payoutId,
        externalId,
        currentUserRow.id,
        network,
        localPhone,
        maskedNumber,
        breakdown.requestedAmount,
        breakdown.fapshiPayoutFee,
        breakdown.momoOperatorFee,
        breakdown.platformWithdrawalFee,
        breakdown.netPayoutAmount,
        `Lungobay payout to ${currentUserRow.name} (Net ${breakdown.netPayoutAmount} XAF after fees)`
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Could not reserve payout balance.' });
      return;
    }

    try {
      // Disburse the exact net amount after Fapshi & MoMo fees
      const fapshiRes = await sendPayout({
        amount: breakdown.netPayoutAmount,
        phone: localPhone,
        network,
        name: currentUserRow.name,
        email: currentUserRow.email,
        userId: currentUserRow.id,
        externalId,
        message: `Lungobay royalty payout (${maskedNumber})`,
      });

      const resolvedStatus =
        fapshiRes.status && fapshiRes.status.toUpperCase() === 'FAILED' ? 'FAILED' : 'SUCCESSFUL';

      if (resolvedStatus === 'FAILED') {
        throw new FapshiError(fapshiRes.message || 'Fapshi rejected payout.', 400, 'FAPSHI_PAYOUT_FAILED');
      }

      db.prepare(`
        UPDATE payouts
        SET fapshi_trans_id = ?, status = 'SUCCESSFUL', settled_at = datetime('now')
        WHERE id = ?
      `).run(fapshiRes.transId ?? null, payoutId);

      const updatedUser = queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', currentUserRow.id)!;
      const updatedPayout = queryOne<DbPayoutRow>('SELECT * FROM payouts WHERE id = ?', payoutId)!;

      res.status(201).json({
        payout: mapPayoutRow(updatedPayout),
        breakdown,
        walletBalance: updatedUser.wallet_balance,
        message: fapshiRes.message || 'Net payout disbursed via Fapshi MoMo.',
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Fapshi payout error.';
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare("UPDATE payouts SET status = 'FAILED', failure_reason = ? WHERE id = ?").run(
          reason,
          payoutId
        );
        db.prepare('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?').run(
          amount,
          currentUserRow.id
        );
        db.exec('COMMIT');
      } catch {
        db.exec('ROLLBACK');
      }

      if (err instanceof FapshiError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code, details: err.details });
        return;
      }
      res.status(502).json({ error: reason });
    }
  });

  // =========================================================
  // 8. ADMIN CONTROL PANEL APIs
  // =========================================================
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    const users = queryAll<DbUserRow>('SELECT * FROM users ORDER BY created_at DESC');
    const tracks = queryAll<DbTrackRow>('SELECT * FROM tracks ORDER BY created_at DESC, streams DESC');
    const transactions = queryAll<DbTransactionRow>(
      'SELECT * FROM transactions ORDER BY created_at DESC LIMIT 100'
    );
    const payouts = queryAll<DbPayoutRow>(
      `SELECT p.*, u.name as artist_name
       FROM payouts p
       LEFT JOIN users u ON u.id = p.artist_id
       ORDER BY p.created_at DESC LIMIT 100`
    );
    const emailDeliveries = queryAll<DbEmailDeliveryRow>(
      'SELECT * FROM email_deliveries ORDER BY created_at DESC LIMIT 50'
    );

    const txTotals = queryOne<{
      gross_volume: number | null;
      fapshi_collection_fees: number | null;
      platform_sales_profit: number | null;
      creator_net_earned: number | null;
      successful_count: number | null;
      beat_sales_profit: number | null;
      song_sales_profit: number | null;
    }>(`
      SELECT
        SUM(amount) as gross_volume,
        SUM(fapshi_fee) as fapshi_collection_fees,
        SUM(platform_fee) as platform_sales_profit,
        SUM(artist_share) as creator_net_earned,
        COUNT(*) as successful_count,
        SUM(CASE WHEN item_type = 'beat' THEN platform_fee ELSE 0 END) as beat_sales_profit,
        SUM(CASE WHEN item_type != 'beat' THEN platform_fee ELSE 0 END) as song_sales_profit
      FROM transactions
      WHERE status = 'SUCCESSFUL'
    `);

    const payoutTotals = queryOne<{
      gross_withdrawn: number | null;
      net_disbursed: number | null;
      fapshi_payout_fees: number | null;
      momo_operator_fees: number | null;
      platform_payout_profit: number | null;
    }>(`
      SELECT
        SUM(amount) as gross_withdrawn,
        SUM(net_amount) as net_disbursed,
        SUM(fapshi_fee) as fapshi_payout_fees,
        SUM(momo_fee) as momo_operator_fees,
        SUM(platform_fee) as platform_payout_profit
      FROM payouts
      WHERE status = 'SUCCESSFUL'
    `);

    const pendingWallets = queryOne<{ total_wallets: number | null }>(
      'SELECT SUM(wallet_balance) as total_wallets FROM users'
    );

    const gwStatus = getPublicGatewayStatus();
    const [colBal, payBal] = await Promise.all([
      gwStatus.collectionConfigured ? getServiceBalance('collection') : Promise.resolve(null),
      gwStatus.payoutConfigured ? getServiceBalance('payout') : Promise.resolve(null),
    ]);

    const platformSalesProfit = txTotals?.platform_sales_profit || 0;
    const platformPayoutProfit = payoutTotals?.platform_payout_profit || 0;

    res.json({
      stats: {
        grossVolumeXaf: txTotals?.gross_volume || 0,
        successfulSalesCount: txTotals?.successful_count || 0,
        platformTotalProfitXaf: platformSalesProfit + platformPayoutProfit,
        beatSalesProfitXaf: txTotals?.beat_sales_profit || 0,
        songSalesProfitXaf: txTotals?.song_sales_profit || 0,
        platformPayoutProfitXaf: platformPayoutProfit,
        fapshiTotalFeesXaf:
          (txTotals?.fapshi_collection_fees || 0) + (payoutTotals?.fapshi_payout_fees || 0),
        momoWithdrawalFeesXaf: payoutTotals?.momo_operator_fees || 0,
        creatorNetEarnedXaf: txTotals?.creator_net_earned || 0,
        totalDisbursedNetXaf: payoutTotals?.net_disbursed || 0,
        pendingCreatorWalletsXaf: pendingWallets?.total_wallets || 0,
        totalUsers: users.length,
        totalTracks: tracks.length,
      },
      feeConfig: getPlatformFeeConfig(),
      voiceTagConfig: (() => {
        const { blobId: _ignored, ...pub } = getVoiceTagConfig();
        return pub;
      })(),
      fapshi: {
        ...gwStatus,
        balances: {
          collection: typeof colBal?.balance === 'number' ? colBal.balance : null,
          payout: typeof payBal?.balance === 'number' ? payBal.balance : null,
        },
      },
      users: users.map(toAuthUser),
      tracks: tracks.map(mapTrackRow),
      transactions: transactions.map(mapTransactionToPurchase),
      payouts: payouts.map(mapPayoutRow),
      emailDeliveries: emailDeliveries.map(mapEmailDeliveryRow),
      mixOrders: queryAll<DbMixOrderRow>('SELECT * FROM mix_orders ORDER BY created_at DESC').map(
        mapMixOrderRow
      ),
    });
  });

  app.patch('/api/admin/settings/fees', requireAdmin, (req, res) => {
    const updated = updatePlatformFeeConfig(req.body || {});
    res.json({ feeConfig: updated });
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
    const user = queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', req.params.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const body = req.body || {};
    const validRoles = ['listener', 'artist', 'producer', 'artist_producer', 'promoter'];
    const nextRole = validRoles.includes(body.role) ? body.role : user.role;
    const nextVerified =
      typeof body.verifiedMoMo === 'boolean' ? (body.verifiedMoMo ? 1 : 0) : user.verified_momo;
    const nextAdmin =
      typeof body.isAdmin === 'boolean' ? (body.isAdmin ? 1 : 0) : user.is_admin;
    const validTiers: AccountTier[] = ['free', 'featured', 'gold'];
    const nextTier: AccountTier = validTiers.includes(body.accountTier)
      ? body.accountTier
      : ((user.account_tier as AccountTier) || 'free');
    const nextWallet =
      typeof body.walletBalance === 'number' && Number.isFinite(body.walletBalance)
        ? Math.max(0, Math.round(body.walletBalance))
        : user.wallet_balance;

    db.prepare(`
      UPDATE users
      SET role = ?, verified_momo = ?, is_admin = ?, account_tier = ?, wallet_balance = ?
      WHERE id = ?
    `).run(nextRole, nextVerified, nextAdmin, nextTier, nextWallet, user.id);

    const updated = queryOne<DbUserRow>('SELECT * FROM users WHERE id = ?', user.id)!;
    res.json({ user: toAuthUser(updated) });
  });

  app.patch('/api/admin/tracks/:id', requireAdmin, (req, res) => {
    const track = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }

    const body = req.body || {};
    const nextFeatured =
      typeof body.featuredInFresh === 'boolean'
        ? body.featuredInFresh
          ? 1
          : 0
        : track.featured_in_fresh;
    const nextPrice =
      body.price !== undefined && Number.isFinite(Number(body.price))
        ? Math.max(100, Math.round(Number(body.price)))
        : track.price;
    const nextTitle =
      typeof body.title === 'string' && body.title.trim().length >= 2
        ? body.title.trim()
        : track.title;

    db.prepare('UPDATE tracks SET featured_in_fresh = ?, price = ?, title = ? WHERE id = ?').run(
      nextFeatured,
      nextPrice,
      nextTitle,
      track.id
    );

    const updated = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', track.id)!;
    res.json({ track: mapTrackRow(updated) });
  });

  app.delete('/api/admin/tracks/:id', requireAdmin, (req, res) => {
    const track = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    db.prepare('DELETE FROM tracks WHERE id = ?').run(track.id);
    res.json({ ok: true, deletedId: track.id });
  });

  // Admin Ownership Authenticity Review (Approve to unlock sales, or Reject with reason)
  app.patch('/api/admin/tracks/:id/ownership', requireAdmin, (req, res) => {
    const track = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', req.params.id);
    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    const status = req.body?.status;
    if (status !== 'verified' && status !== 'rejected' && status !== 'pending') {
      res.status(400).json({ error: 'Status must be verified, rejected, or pending.' });
      return;
    }
    const reason = status === 'rejected' ? String(req.body?.reason || 'Insufficient ownership proof.').trim() : null;
    const isrc =
      typeof req.body?.isrcCode === 'string' && req.body.isrcCode.trim()
        ? req.body.isrcCode.trim()
        : track.isrc_code;

    db.prepare(`
      UPDATE tracks
      SET ownership_status = ?,
          isrc_code = ?,
          rejection_reason = ?,
          verified_at = CASE WHEN ? = 'verified' THEN datetime('now') ELSE verified_at END
      WHERE id = ?
    `).run(status, isrc, reason, status, track.id);

    const updated = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', track.id)!;
    res.json({ track: mapTrackRow(updated) });
  });

  // Admin Database Health, Hot Backups & Full SQLite Export
  app.get('/api/admin/database/stats', requireAdmin, (_req, res) => {
    res.json(getDatabaseStats());
  });

  app.post('/api/admin/database/backup', requireAdmin, (_req, res) => {
    try {
      const backup = createHotDatabaseBackup();
      res.status(201).json({
        backup,
        stats: getDatabaseStats(),
        message: `Safe hot backup created: ${backup.filename}`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Backup failed.' });
    }
  });

  app.get('/api/admin/database/download', requireAdmin, (_req, res) => {
    try {
      const snapshot = createHotDatabaseBackup();
      res.download(snapshot.path, snapshot.filename, () => {
        void BACKUPS_DIR;
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database export failed.' });
    }
  });

  // Admin Platform Voice Tag Controls (Global toggle, default start/end/both placement, & custom audio upload)
  app.patch('/api/admin/voice-tag', requireAdmin, (req, res) => {
    const { enabled, defaultPosition, resetToDefault } = req.body || {};
    const updated = updateVoiceTagConfig({
      enabled: typeof enabled === 'boolean' ? enabled : undefined,
      defaultPosition:
        defaultPosition === 'start' || defaultPosition === 'end' || defaultPosition === 'both'
          ? defaultPosition
          : undefined,
      blobId: resetToDefault ? null : undefined,
    });
    const { blobId: _ignored, ...pub } = updated;
    res.json({ voiceTagConfig: pub });
  });

  app.post(
    '/api/admin/voice-tag/upload',
    requireAdmin,
    (req, res, next) => {
      uploadMiddleware.single('audio')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Voice tag upload failed.' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const file = req.file;
      if (!file || !fs.existsSync(file.path)) {
        res.status(400).json({ error: 'Select a WAV or MP3 audio file for the Lungobay voice tag.' });
        return;
      }
      const buf = fs.readFileSync(file.path);
      if (buf.length > 5 * 1024 * 1024) {
        res.status(400).json({ error: 'Voice tag file must be under 5 MB.' });
        return;
      }
      const saved = saveMediaBlob({
        kind: 'audio',
        filename: file.originalname || 'custom-lungobay-voice-tag.wav',
        mimeType: file.mimetype || 'audio/wav',
        buffer: buf,
      });
      const updated = updateVoiceTagConfig({ blobId: saved.id, enabled: true });
      const { blobId: _ignored, ...pub } = updated;
      res.status(201).json({
        voiceTagConfig: pub,
        message: `Uploaded custom Lungobay voice tag "${file.originalname}" (${(buf.length / 1024).toFixed(1)} KB).`,
      });
    }
  );

  // Sync real official song audios & high-res cover arts from iTunes + Deezer into SQLite media_blobs
  app.post('/api/admin/catalog/sync-media', requireAdmin, async (req, res) => {
    try {
      const force = Boolean(req.body?.force);
      const onlyTrackId = typeof req.body?.trackId === 'string' ? req.body.trackId : undefined;
      const report = await syncCatalogRealMediaToDatabase({ force, onlyTrackId });
      hdAudioCache.clear();
      res.json({
        ...report,
        message: `Synced ${report.audiosStored} real audio(s) and ${report.coversStored} official cover art(s) into SQLite database.`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Media sync failed.' });
    }
  });

  // =========================================================
  // 8. LIVE SHOWS, TICKETING & PROMOTER PORTAL
  // =========================================================
  app.get('/api/events', (_req, res) => {
    const rows = queryAll<DbEventRow>(
      "SELECT * FROM events WHERE status != 'cancelled' ORDER BY featured DESC, event_date ASC"
    );
    res.json({ events: rows.map(mapEventRow) });
  });

  app.post('/api/events', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Sign in as a Show Promoter or Artist to create a live show.' });
      return;
    }
    const user = authed.currentUser;
    const title = String(req.body?.title || '').trim();
    const venue = String(req.body?.venue || '').trim();
    const city = String(req.body?.city || user.city || 'Douala').trim();
    const lineup = String(req.body?.lineup || user.name).trim();
    const eventDate = String(req.body?.eventDate || '').trim();
    const doorsTime = String(req.body?.doorsTime || '19:00').trim();
    const genreLabel = String(req.body?.genreLabel || 'Live Concert').trim();
    const description = String(req.body?.description || '').trim();

    if (title.length < 3 || venue.length < 2 || !eventDate) {
      res.status(400).json({ error: 'Show title, venue, and event date are required.' });
      return;
    }

    const rawTiers = Array.isArray(req.body?.tiers) ? req.body.tiers : [];
    const tiers: EventTicketTier[] = rawTiers
      .map((t: Partial<EventTicketTier>, idx: number) => ({
        id: String(t.id || `tier_${idx + 1}`).toLowerCase().replace(/[^a-z0-9_-]/g, ''),
        name: String(t.name || `Tier ${idx + 1}`).trim(),
        price: Math.max(500, Math.round(Number(t.price) || 5000)),
        capacity: Math.max(10, Math.round(Number(t.capacity) || 100)),
        sold: 0,
        perks: String(t.perks || 'Standard show entry + QR e-ticket').trim(),
      }))
      .filter((t: EventTicketTier) => t.name.length > 0)
      .slice(0, 5);

    if (tiers.length === 0) {
      res.status(400).json({ error: 'Add at least one ticket tier (e.g. Regular or VIP).' });
      return;
    }

    let coverBlobId: string | null = null;
    let coverUrl: string | null = null;
    const reqBlobId = typeof req.body?.aiCoverBlobId === 'string' ? req.body.aiCoverBlobId.trim() : '';
    if (reqBlobId) {
      const b = getMediaBlob(reqBlobId);
      if (b && b.kind === 'cover') {
        coverBlobId = b.id;
        coverUrl = `/api/media/${b.id}`;
      }
    }

    const eventId = `evt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    if (!coverUrl) {
      const svg = buildStudioCoverSvg(
        { title, artist: lineup.split('·')[0].trim(), genre: genreLabel, city, style: 'douala_neon', includeText: true },
        'douala_neon',
        crypto.randomInt(1000, 999999)
      );
      const saved = saveMediaBlob({
        kind: 'cover',
        filename: `${eventId}-poster.svg`,
        mimeType: 'image/svg+xml',
        buffer: svg,
      });
      coverBlobId = saved.id;
      coverUrl = `/api/media/${saved.id}`;
    }

    if (user.role === 'listener') {
      db.prepare("UPDATE users SET role = 'promoter' WHERE id = ?").run(user.id);
    }

    db.prepare(`
      INSERT INTO events (
        id, promoter_id, promoter_name, title, lineup, venue, city, event_date, doors_time,
        genre_label, description, cover, cover_blob_id, tiers, status, featured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)
    `).run(
      eventId,
      user.id,
      user.name,
      title,
      lineup,
      venue,
      city,
      eventDate,
      doorsTime,
      genreLabel,
      description || `Live show hosted by ${user.name} at ${venue}, ${city}.`,
      coverUrl,
      coverBlobId,
      JSON.stringify(tiers),
      user.account_tier === 'gold' || user.is_admin === 1 ? 1 : 0
    );

    const created = queryOne<DbEventRow>('SELECT * FROM events WHERE id = ?', eventId)!;
    res.status(201).json({ event: mapEventRow(created) });
  });

  app.delete('/api/events/:id', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const ev = queryOne<DbEventRow>('SELECT * FROM events WHERE id = ?', req.params.id);
    if (!ev) {
      res.status(404).json({ error: 'Show not found.' });
      return;
    }
    if (ev.promoter_id !== authed.currentUser.id && authed.currentUser.is_admin !== 1) {
      res.status(403).json({ error: 'Only the show promoter or Admin can remove this event.' });
      return;
    }
    db.prepare('DELETE FROM events WHERE id = ?').run(ev.id);
    res.json({ ok: true, deletedId: ev.id });
  });

  // Promoter Gate Scanner & Ticket Verification Check-In
  app.post('/api/promoter/check-in', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Sign in as a Show Promoter or Admin to scan tickets.' });
      return;
    }
    const code = String(req.body?.ticketCode || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Enter a ticket code (e.g. LB-TIX-A1B2C3).' });
      return;
    }
    const ticket = queryOne<DbTicketRow>('SELECT * FROM tickets WHERE upper(ticket_code) = ?', code);
    if (!ticket) {
      res.status(404).json({ error: `Ticket code "${code}" is invalid or not found.`, code: 'TICKET_NOT_FOUND' });
      return;
    }
    const ev = queryOne<DbEventRow>('SELECT * FROM events WHERE id = ?', ticket.event_id);
    if (ev && ev.promoter_id !== authed.currentUser.id && authed.currentUser.is_admin !== 1) {
      res.status(403).json({ error: 'This ticket belongs to another promoter’s event.' });
      return;
    }
    if (ticket.checked_in === 1) {
      res.status(409).json({
        error: `Ticket ${ticket.ticket_code} was ALREADY checked in at ${ticket.checked_in_at || 'earlier'}.`,
        code: 'ALREADY_CHECKED_IN',
        ticket: mapTicketRow(ticket, ev),
      });
      return;
    }
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE tickets SET checked_in = 1, checked_in_at = ? WHERE id = ?').run(nowIso, ticket.id);
    const updated = queryOne<DbTicketRow>('SELECT * FROM tickets WHERE id = ?', ticket.id)!;
    res.json({
      ok: true,
      message: `Valid Ticket! Checked in ${updated.buyer_name} (${updated.tier_name} ×${updated.quantity}).`,
      ticket: mapTicketRow(updated, ev),
    });
  });

  // Printable / Downloadable Official Lungobay E-Ticket Pass
  app.get('/api/tickets/:id/pass', (req, res) => {
    const authed = asAuthed(req);
    const ticket = queryOne<DbTicketRow>(
      'SELECT * FROM tickets WHERE id = ? OR upper(ticket_code) = ?',
      req.params.id,
      req.params.id.toUpperCase()
    );
    if (!ticket) {
      res.status(404).send('Ticket pass not found.');
      return;
    }
    const ev = queryOne<DbEventRow>('SELECT * FROM events WHERE id = ?', ticket.event_id);
    const canView =
      ticket.buyer_token === authed.buyerToken ||
      (authed.currentUser &&
        (ticket.user_id === authed.currentUser.id ||
          ev?.promoter_id === authed.currentUser.id ||
          authed.currentUser.is_admin === 1));
    if (!canView) {
      res.status(403).send('Unauthorized ticket pass download.');
      return;
    }

    const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Lungobay E-Ticket · ${ticket.ticket_code}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #0b0b0d; color: #fff; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; padding:24px; }
  .pass { width:100%; max-width:460px; background:#141418; border:1px solid #2b2b33; border-radius:16px; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,.55); }
  .top { background:#c8102e; padding:18px 24px; display:flex; justify-content:space-between; align-items:center; }
  .body { padding:24px; display:flex; flex-direction:column; gap:14px; }
  .label { font-size:11px; text-transform:uppercase; letter-spacing:1.5px; color:#a1a1aa; }
  .val { font-size:16px; font-weight:700; margin-top:2px; }
  .code { background:#0b0b0d; border:1px dashed #c8102e; border-radius:10px; padding:16px; text-align:center; font-family:monospace; font-size:24px; letter-spacing:3px; color:#fff; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
</style></head>
<body>
  <div class="pass">
    <div class="top"><strong>LUNGOBAY LIVE PASS</strong><span style="font-family:monospace;font-size:12px;">VERIFIED FAPSHI MOMO</span></div>
    <div class="body">
      <div><div class="label">Show / Event</div><div class="val">${ev?.title || 'Lungobay Live Show'}</div></div>
      <div class="grid">
        <div><div class="label">Venue</div><div class="val">${ev?.venue || 'Venue'}</div></div>
        <div><div class="label">City</div><div class="val">${ev?.city || 'Cameroon'}</div></div>
        <div><div class="label">Date & Doors</div><div class="val">${ev?.event_date || ''} · ${ev?.doors_time || '19:00'}</div></div>
        <div><div class="label">Pass Tier</div><div class="val">${ticket.tier_name} (×${ticket.quantity})</div></div>
        <div><div class="label">Attendee</div><div class="val">${ticket.buyer_name}</div></div>
        <div><div class="label">Total Paid</div><div class="val">${ticket.total_amount.toLocaleString('en-US')} XAF</div></div>
      </div>
      <div class="code">${ticket.ticket_code}</div>
      <div style="font-size:12px;color:#a1a1aa;text-align:center;">Present this code at the venue gate for instant Lungobay Promoter Check-In.</div>
    </div>
  </div>
</body></html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="lungobay-ticket-${ticket.ticket_code}.html"`);
    res.send(html);
  });

  // =========================================================
  // 8B. MIX & MASTERING STEM SUBMISSIONS & ENGINEER DELIVERY
  // =========================================================
  app.get('/api/mixing/orders', (req, res) => {
    const authed = asAuthed(req);
    const rows = authed.currentUser
      ? authed.currentUser.is_admin === 1
        ? queryAll<DbMixOrderRow>('SELECT * FROM mix_orders ORDER BY created_at DESC')
        : queryAll<DbMixOrderRow>(
            'SELECT * FROM mix_orders WHERE user_id = ? OR buyer_token = ? ORDER BY created_at DESC',
            authed.currentUser.id,
            authed.buyerToken
          )
      : queryAll<DbMixOrderRow>(
          'SELECT * FROM mix_orders WHERE buyer_token = ? ORDER BY created_at DESC',
          authed.buyerToken
        );
    res.json({
      orders: rows.map(mapMixOrderRow),
      packages: Object.values(MIX_SERVICE_PACKAGES),
    });
  });

  app.post(
    '/api/mixing/orders',
    (req, res, next) => {
      uploadMiddleware.single('stems')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Stem upload failed.' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const authed = asAuthed(req);
      const trackTitle = String(req.body?.trackTitle || '').trim();
      const artistName = String(req.body?.artistName || authed.currentUser?.name || '').trim();
      const artistEmail = String(req.body?.artistEmail || authed.currentUser?.email || '').trim();
      const genre = String(req.body?.genre || 'Afropop').trim();
      const bpm = Math.max(60, Math.min(200, parseInt(String(req.body?.bpm || '110'), 10) || 110));
      const rawTier = String(req.body?.serviceTier || 'two_track_mix');
      const serviceTier =
        rawTier === 'master_only' || rawTier === 'full_stem_mix' ? rawTier : 'two_track_mix';
      const pkg = MIX_SERVICE_PACKAGES[serviceTier];
      const referenceUrl = String(req.body?.referenceUrl || '').trim() || null;
      const notes = String(req.body?.notes || '').trim() || null;

      if (trackTitle.length < 2 || artistName.length < 2) {
        res.status(400).json({ error: 'Enter both track title and artist name.' });
        return;
      }

      const file = req.file;
      let stemsBlobId: string | null = null;
      let stemsFilename: string | null = null;
      let stemsSizeBytes: number | null = null;

      if (file && fs.existsSync(file.path)) {
        const buf = fs.readFileSync(file.path);
        const saved = saveMediaBlob({
          kind: 'audio',
          filename: file.originalname || file.filename,
          mimeType: file.mimetype || 'application/octet-stream',
          buffer: buf,
        });
        stemsBlobId = saved.id;
        stemsFilename = file.originalname || file.filename;
        stemsSizeBytes = buf.length;
      }

      const id = `mix_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      db.prepare(`
        INSERT INTO mix_orders (
          id, user_id, buyer_token, artist_name, artist_email, track_title, genre, bpm,
          service_tier, amount_xaf, payment_status, order_status, reference_url, notes,
          stems_blob_id, stems_filename, stems_size_bytes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNPAID', 'submitted', ?, ?, ?, ?, ?)
      `).run(
        id,
        authed.currentUser?.id ?? null,
        authed.buyerToken,
        artistName,
        artistEmail || null,
        trackTitle,
        genre,
        bpm,
        serviceTier,
        pkg.priceXaf,
        referenceUrl,
        notes,
        stemsBlobId,
        stemsFilename,
        stemsSizeBytes
      );

      const created = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', id)!;
      res.status(201).json({ order: mapMixOrderRow(created) });
    }
  );

  app.get('/api/mixing/orders/:id/stems', (req, res) => {
    const authed = asAuthed(req);
    const order = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', req.params.id);
    if (!order || !order.stems_blob_id) {
      res.status(404).send('Stems file not found.');
      return;
    }
    const allowed =
      order.buyer_token === authed.buyerToken ||
      (authed.currentUser && (order.user_id === authed.currentUser.id || authed.currentUser.is_admin === 1));
    if (!allowed) {
      res.status(403).send('Unauthorized.');
      return;
    }
    const blob = getMediaBlob(order.stems_blob_id);
    if (!blob) {
      res.status(404).send('Stems blob missing.');
      return;
    }
    res.setHeader('Content-Type', blob.mime_type || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${(order.stems_filename || 'stems.zip').replace(/"/g, '')}"`
    );
    res.send(Buffer.from(blob.data));
  });

  app.get('/api/mixing/orders/:id/master', (req, res) => {
    const authed = asAuthed(req);
    const order = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', req.params.id);
    if (!order || !order.mastered_blob_id) {
      res.status(404).send('Finished master not ready yet.');
      return;
    }
    const allowed =
      order.buyer_token === authed.buyerToken ||
      (authed.currentUser && (order.user_id === authed.currentUser.id || authed.currentUser.is_admin === 1));
    if (!allowed) {
      res.status(403).send('Unauthorized.');
      return;
    }
    const blob = getMediaBlob(order.mastered_blob_id);
    if (!blob) {
      res.status(404).send('Master blob missing.');
      return;
    }
    res.setHeader('Content-Type', blob.mime_type || 'audio/wav');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${(order.mastered_filename || 'lungobay-master.wav').replace(/"/g, '')}"`
    );
    res.send(Buffer.from(blob.data));
  });

  app.post(
    '/api/admin/mixing/orders/:id/deliver',
    requireAdmin,
    (req, res, next) => {
      uploadMiddleware.single('master')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Master delivery upload failed.' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const order = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Mix order not found.' });
        return;
      }
      const engineerNotes = String(req.body?.engineerNotes || '').trim() || order.engineer_notes;
      let masteredBlobId = order.mastered_blob_id;
      let masteredFilename = order.mastered_filename;
      let nextStatus =
        req.body?.orderStatus === 'in_progress' || req.body?.orderStatus === 'mastered_ready'
          ? String(req.body.orderStatus)
          : order.order_status;

      if (req.file && fs.existsSync(req.file.path)) {
        const buf = fs.readFileSync(req.file.path);
        const saved = saveMediaBlob({
          kind: 'audio',
          filename: req.file.originalname || req.file.filename,
          mimeType: req.file.mimetype || 'audio/wav',
          buffer: buf,
        });
        masteredBlobId = saved.id;
        masteredFilename = req.file.originalname || req.file.filename;
        nextStatus = 'mastered_ready';
      }

      db.prepare(`
        UPDATE mix_orders
        SET mastered_blob_id = ?,
            mastered_filename = ?,
            engineer_notes = ?,
            order_status = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(masteredBlobId, masteredFilename, engineerNotes, nextStatus, order.id);

      const updated = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', order.id)!;
      res.json({
        order: mapMixOrderRow(updated),
        message: `Updated "${updated.track_title}" (${updated.order_status.replace('_', ' ')}).`,
      });
    }
  );

  // =========================================================
  // 9. DYNAMIC SEO SITEMAP.XML & ROBOTS.TXT
  // =========================================================
  app.get('/robots.txt', (req, res) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /api/admin/\nSitemap: ${origin}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    const nowDate = new Date().toISOString().slice(0, 10);
    const staticViews = [
      { loc: `${origin}/`, priority: '1.0', freq: 'daily' },
      { loc: `${origin}/?view=beats`, priority: '0.9', freq: 'daily' },
      { loc: `${origin}/?view=events`, priority: '0.9', freq: 'daily' },
      { loc: `${origin}/?view=mastering`, priority: '0.9', freq: 'weekly' },
      { loc: `${origin}/?view=charts`, priority: '0.8', freq: 'daily' },
      { loc: `${origin}/?view=artists`, priority: '0.8', freq: 'weekly' },
      { loc: `${origin}/?view=library`, priority: '0.6', freq: 'weekly' },
      { loc: `${origin}/?view=studio`, priority: '0.7', freq: 'weekly' },
      { loc: `${origin}/?view=legal`, priority: '0.5', freq: 'monthly' },
      { loc: `${origin}/?view=sitemap`, priority: '0.5', freq: 'weekly' },
    ];
    const events = queryAll<DbEventRow>("SELECT id FROM events WHERE status != 'cancelled'");
    const eventUrls = events.map((ev) => ({
      loc: `${origin}/?view=events&amp;event=${encodeURIComponent(ev.id)}`,
      priority: '0.8',
      freq: 'daily',
    }));

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...staticViews, ...eventUrls]
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${nowDate}</lastmod>
    <changefreq>${u.freq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });

  return app;
}

export async function createApp() {
  const app = createApiApp();

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // =========================================================
  // 8. LIVE SHOWS, TICKETING & PROMOTER PORTAL
  // =========================================================
  app.get('/api/events', (_req, res) => {
    const rows = queryAll<DbEventRow>(
      "SELECT * FROM events WHERE status != 'cancelled' ORDER BY featured DESC, event_date ASC"
    );
    res.json({ events: rows.map(mapEventRow) });
  });

  app.post('/api/events', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Sign in as a Show Promoter or Artist to create a live show.' });
      return;
    }
    const user = authed.currentUser;
    const title = String(req.body?.title || '').trim();
    const venue = String(req.body?.venue || '').trim();
    const city = String(req.body?.city || user.city || 'Douala').trim();
    const lineup = String(req.body?.lineup || user.name).trim();
    const eventDate = String(req.body?.eventDate || '').trim();
    const doorsTime = String(req.body?.doorsTime || '19:00').trim();
    const genreLabel = String(req.body?.genreLabel || 'Live Concert').trim();
    const description = String(req.body?.description || '').trim();

    if (title.length < 3 || venue.length < 2 || !eventDate) {
      res.status(400).json({ error: 'Show title, venue, and event date are required.' });
      return;
    }

    const rawTiers = Array.isArray(req.body?.tiers) ? req.body.tiers : [];
    const tiers: EventTicketTier[] = rawTiers
      .map((t: Partial<EventTicketTier>, idx: number) => ({
        id: String(t.id || `tier_${idx + 1}`).toLowerCase().replace(/[^a-z0-9_-]/g, ''),
        name: String(t.name || `Tier ${idx + 1}`).trim(),
        price: Math.max(500, Math.round(Number(t.price) || 5000)),
        capacity: Math.max(10, Math.round(Number(t.capacity) || 100)),
        sold: 0,
        perks: String(t.perks || 'Standard show entry + QR e-ticket').trim(),
      }))
      .filter((t: EventTicketTier) => t.name.length > 0)
      .slice(0, 5);

    if (tiers.length === 0) {
      res.status(400).json({ error: 'Add at least one ticket tier (e.g. Regular or VIP).' });
      return;
    }

    let coverBlobId: string | null = null;
    let coverUrl: string | null = null;
    const reqBlobId = typeof req.body?.aiCoverBlobId === 'string' ? req.body.aiCoverBlobId.trim() : '';
    if (reqBlobId) {
      const b = getMediaBlob(reqBlobId);
      if (b && b.kind === 'cover') {
        coverBlobId = b.id;
        coverUrl = `/api/media/${b.id}`;
      }
    }

    const eventId = `evt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    if (!coverUrl) {
      const svg = buildStudioCoverSvg(
        { title, artist: lineup.split('·')[0].trim(), genre: genreLabel, city, style: 'douala_neon', includeText: true },
        'douala_neon',
        crypto.randomInt(1000, 999999)
      );
      const saved = saveMediaBlob({
        kind: 'cover',
        filename: `${eventId}-poster.svg`,
        mimeType: 'image/svg+xml',
        buffer: svg,
      });
      coverBlobId = saved.id;
      coverUrl = `/api/media/${saved.id}`;
    }

    if (user.role === 'listener') {
      db.prepare("UPDATE users SET role = 'promoter' WHERE id = ?").run(user.id);
    }

    db.prepare(`
      INSERT INTO events (
        id, promoter_id, promoter_name, title, lineup, venue, city, event_date, doors_time,
        genre_label, description, cover, cover_blob_id, tiers, status, featured
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)
    `).run(
      eventId,
      user.id,
      user.name,
      title,
      lineup,
      venue,
      city,
      eventDate,
      doorsTime,
      genreLabel,
      description || `Live show hosted by ${user.name} at ${venue}, ${city}.`,
      coverUrl,
      coverBlobId,
      JSON.stringify(tiers),
      user.account_tier === 'gold' || user.is_admin === 1 ? 1 : 0
    );

    const created = queryOne<DbEventRow>('SELECT * FROM events WHERE id = ?', eventId)!;
    res.status(201).json({ event: mapEventRow(created) });
  });

  app.delete('/api/events/:id', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const ev = queryOne<DbEventRow>('SELECT * FROM events WHERE id = ?', req.params.id);
    if (!ev) {
      res.status(404).json({ error: 'Show not found.' });
      return;
    }
    if (ev.promoter_id !== authed.currentUser.id && authed.currentUser.is_admin !== 1) {
      res.status(403).json({ error: 'Only the show promoter or Admin can remove this event.' });
      return;
    }
    db.prepare('DELETE FROM events WHERE id = ?').run(ev.id);
    res.json({ ok: true, deletedId: ev.id });
  });

  // Promoter Gate Scanner & Ticket Verification Check-In
  app.post('/api/promoter/check-in', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Sign in as a Show Promoter or Admin to scan tickets.' });
      return;
    }
    const code = String(req.body?.ticketCode || '').trim().toUpperCase();
    if (!code) {
      res.status(400).json({ error: 'Enter a ticket code (e.g. LB-TIX-A1B2C3).' });
      return;
    }
    const ticket = queryOne<DbTicketRow>('SELECT * FROM tickets WHERE upper(ticket_code) = ?', code);
    if (!ticket) {
      res.status(404).json({ error: `Ticket code "${code}" is invalid or not found.`, code: 'TICKET_NOT_FOUND' });
      return;
    }
    const ev = queryOne<DbEventRow>('SELECT * FROM events WHERE id = ?', ticket.event_id);
    if (ev && ev.promoter_id !== authed.currentUser.id && authed.currentUser.is_admin !== 1) {
      res.status(403).json({ error: 'This ticket belongs to another promoter’s event.' });
      return;
    }
    if (ticket.checked_in === 1) {
      res.status(409).json({
        error: `Ticket ${ticket.ticket_code} was ALREADY checked in at ${ticket.checked_in_at || 'earlier'}.`,
        code: 'ALREADY_CHECKED_IN',
        ticket: mapTicketRow(ticket, ev),
      });
      return;
    }
    const nowIso = new Date().toISOString();
    db.prepare('UPDATE tickets SET checked_in = 1, checked_in_at = ? WHERE id = ?').run(nowIso, ticket.id);
    const updated = queryOne<DbTicketRow>('SELECT * FROM tickets WHERE id = ?', ticket.id)!;
    res.json({
      ok: true,
      message: `Valid Ticket! Checked in ${updated.buyer_name} (${updated.tier_name} ×${updated.quantity}).`,
      ticket: mapTicketRow(updated, ev),
    });
  });

  // Printable / Downloadable Official Lungobay E-Ticket Pass
  app.get('/api/tickets/:id/pass', (req, res) => {
    const authed = asAuthed(req);
    const ticket = queryOne<DbTicketRow>(
      'SELECT * FROM tickets WHERE id = ? OR upper(ticket_code) = ?',
      req.params.id,
      req.params.id.toUpperCase()
    );
    if (!ticket) {
      res.status(404).send('Ticket pass not found.');
      return;
    }
    const ev = queryOne<DbEventRow>('SELECT * FROM events WHERE id = ?', ticket.event_id);
    const canView =
      ticket.buyer_token === authed.buyerToken ||
      (authed.currentUser &&
        (ticket.user_id === authed.currentUser.id ||
          ev?.promoter_id === authed.currentUser.id ||
          authed.currentUser.is_admin === 1));
    if (!canView) {
      res.status(403).send('Unauthorized ticket pass download.');
      return;
    }

    const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Lungobay E-Ticket · ${ticket.ticket_code}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #0b0b0d; color: #fff; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; padding:24px; }
  .pass { width:100%; max-width:460px; background:#141418; border:1px solid #2b2b33; border-radius:16px; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,.55); }
  .top { background:#c8102e; padding:18px 24px; display:flex; justify-content:space-between; align-items:center; }
  .body { padding:24px; display:flex; flex-direction:column; gap:14px; }
  .label { font-size:11px; text-transform:uppercase; letter-spacing:1.5px; color:#a1a1aa; }
  .val { font-size:16px; font-weight:700; margin-top:2px; }
  .code { background:#0b0b0d; border:1px dashed #c8102e; border-radius:10px; padding:16px; text-align:center; font-family:monospace; font-size:24px; letter-spacing:3px; color:#fff; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
</style></head>
<body>
  <div class="pass">
    <div class="top"><strong>LUNGOBAY LIVE PASS</strong><span style="font-family:monospace;font-size:12px;">VERIFIED FAPSHI MOMO</span></div>
    <div class="body">
      <div><div class="label">Show / Event</div><div class="val">${ev?.title || 'Lungobay Live Show'}</div></div>
      <div class="grid">
        <div><div class="label">Venue</div><div class="val">${ev?.venue || 'Venue'}</div></div>
        <div><div class="label">City</div><div class="val">${ev?.city || 'Cameroon'}</div></div>
        <div><div class="label">Date & Doors</div><div class="val">${ev?.event_date || ''} · ${ev?.doors_time || '19:00'}</div></div>
        <div><div class="label">Pass Tier</div><div class="val">${ticket.tier_name} (×${ticket.quantity})</div></div>
        <div><div class="label">Attendee</div><div class="val">${ticket.buyer_name}</div></div>
        <div><div class="label">Total Paid</div><div class="val">${ticket.total_amount.toLocaleString('en-US')} XAF</div></div>
      </div>
      <div class="code">${ticket.ticket_code}</div>
      <div style="font-size:12px;color:#a1a1aa;text-align:center;">Present this code at the venue gate for instant Lungobay Promoter Check-In.</div>
    </div>
  </div>
</body></html>`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="lungobay-ticket-${ticket.ticket_code}.html"`);
    res.send(html);
  });

  // =========================================================
  // 8B. MIX & MASTERING STEM SUBMISSIONS & ENGINEER DELIVERY
  // =========================================================
  app.get('/api/mixing/orders', (req, res) => {
    const authed = asAuthed(req);
    const rows = authed.currentUser
      ? authed.currentUser.is_admin === 1
        ? queryAll<DbMixOrderRow>('SELECT * FROM mix_orders ORDER BY created_at DESC')
        : queryAll<DbMixOrderRow>(
            'SELECT * FROM mix_orders WHERE user_id = ? OR buyer_token = ? ORDER BY created_at DESC',
            authed.currentUser.id,
            authed.buyerToken
          )
      : queryAll<DbMixOrderRow>(
          'SELECT * FROM mix_orders WHERE buyer_token = ? ORDER BY created_at DESC',
          authed.buyerToken
        );
    res.json({
      orders: rows.map(mapMixOrderRow),
      packages: Object.values(MIX_SERVICE_PACKAGES),
    });
  });

  app.post(
    '/api/mixing/orders',
    (req, res, next) => {
      uploadMiddleware.single('stems')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Stem upload failed.' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const authed = asAuthed(req);
      const trackTitle = String(req.body?.trackTitle || '').trim();
      const artistName = String(req.body?.artistName || authed.currentUser?.name || '').trim();
      const artistEmail = String(req.body?.artistEmail || authed.currentUser?.email || '').trim();
      const genre = String(req.body?.genre || 'Afropop').trim();
      const bpm = Math.max(60, Math.min(200, parseInt(String(req.body?.bpm || '110'), 10) || 110));
      const rawTier = String(req.body?.serviceTier || 'two_track_mix');
      const serviceTier =
        rawTier === 'master_only' || rawTier === 'full_stem_mix' ? rawTier : 'two_track_mix';
      const pkg = MIX_SERVICE_PACKAGES[serviceTier];
      const referenceUrl = String(req.body?.referenceUrl || '').trim() || null;
      const notes = String(req.body?.notes || '').trim() || null;

      if (trackTitle.length < 2 || artistName.length < 2) {
        res.status(400).json({ error: 'Enter both track title and artist name.' });
        return;
      }

      const file = req.file;
      let stemsBlobId: string | null = null;
      let stemsFilename: string | null = null;
      let stemsSizeBytes: number | null = null;

      if (file && fs.existsSync(file.path)) {
        const buf = fs.readFileSync(file.path);
        const saved = saveMediaBlob({
          kind: 'audio',
          filename: file.originalname || file.filename,
          mimeType: file.mimetype || 'application/octet-stream',
          buffer: buf,
        });
        stemsBlobId = saved.id;
        stemsFilename = file.originalname || file.filename;
        stemsSizeBytes = buf.length;
      }

      const id = `mix_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      db.prepare(`
        INSERT INTO mix_orders (
          id, user_id, buyer_token, artist_name, artist_email, track_title, genre, bpm,
          service_tier, amount_xaf, payment_status, order_status, reference_url, notes,
          stems_blob_id, stems_filename, stems_size_bytes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNPAID', 'submitted', ?, ?, ?, ?, ?)
      `).run(
        id,
        authed.currentUser?.id ?? null,
        authed.buyerToken,
        artistName,
        artistEmail || null,
        trackTitle,
        genre,
        bpm,
        serviceTier,
        pkg.priceXaf,
        referenceUrl,
        notes,
        stemsBlobId,
        stemsFilename,
        stemsSizeBytes
      );

      const created = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', id)!;
      res.status(201).json({ order: mapMixOrderRow(created) });
    }
  );

  app.get('/api/mixing/orders/:id/stems', (req, res) => {
    const authed = asAuthed(req);
    const order = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', req.params.id);
    if (!order || !order.stems_blob_id) {
      res.status(404).send('Stems file not found.');
      return;
    }
    const allowed =
      order.buyer_token === authed.buyerToken ||
      (authed.currentUser && (order.user_id === authed.currentUser.id || authed.currentUser.is_admin === 1));
    if (!allowed) {
      res.status(403).send('Unauthorized.');
      return;
    }
    const blob = getMediaBlob(order.stems_blob_id);
    if (!blob) {
      res.status(404).send('Stems blob missing.');
      return;
    }
    res.setHeader('Content-Type', blob.mime_type || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${(order.stems_filename || 'stems.zip').replace(/"/g, '')}"`
    );
    res.send(Buffer.from(blob.data));
  });

  app.get('/api/mixing/orders/:id/master', (req, res) => {
    const authed = asAuthed(req);
    const order = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', req.params.id);
    if (!order || !order.mastered_blob_id) {
      res.status(404).send('Finished master not ready yet.');
      return;
    }
    const allowed =
      order.buyer_token === authed.buyerToken ||
      (authed.currentUser && (order.user_id === authed.currentUser.id || authed.currentUser.is_admin === 1));
    if (!allowed) {
      res.status(403).send('Unauthorized.');
      return;
    }
    const blob = getMediaBlob(order.mastered_blob_id);
    if (!blob) {
      res.status(404).send('Master blob missing.');
      return;
    }
    res.setHeader('Content-Type', blob.mime_type || 'audio/wav');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${(order.mastered_filename || 'lungobay-master.wav').replace(/"/g, '')}"`
    );
    res.send(Buffer.from(blob.data));
  });

  app.post(
    '/api/admin/mixing/orders/:id/deliver',
    requireAdmin,
    (req, res, next) => {
      uploadMiddleware.single('master')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Master delivery upload failed.' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const order = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Mix order not found.' });
        return;
      }
      const engineerNotes = String(req.body?.engineerNotes || '').trim() || order.engineer_notes;
      let masteredBlobId = order.mastered_blob_id;
      let masteredFilename = order.mastered_filename;
      let nextStatus =
        req.body?.orderStatus === 'in_progress' || req.body?.orderStatus === 'mastered_ready'
          ? String(req.body.orderStatus)
          : order.order_status;

      if (req.file && fs.existsSync(req.file.path)) {
        const buf = fs.readFileSync(req.file.path);
        const saved = saveMediaBlob({
          kind: 'audio',
          filename: req.file.originalname || req.file.filename,
          mimeType: req.file.mimetype || 'audio/wav',
          buffer: buf,
        });
        masteredBlobId = saved.id;
        masteredFilename = req.file.originalname || req.file.filename;
        nextStatus = 'mastered_ready';
      }

      db.prepare(`
        UPDATE mix_orders
        SET mastered_blob_id = ?,
            mastered_filename = ?,
            engineer_notes = ?,
            order_status = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(masteredBlobId, masteredFilename, engineerNotes, nextStatus, order.id);

      const updated = queryOne<DbMixOrderRow>('SELECT * FROM mix_orders WHERE id = ?', order.id)!;
      res.json({
        order: mapMixOrderRow(updated),
        message: `Updated "${updated.track_title}" (${updated.order_status.replace('_', ' ')}).`,
      });
    }
  );

  // =========================================================
  // 9. DYNAMIC SEO SITEMAP.XML & ROBOTS.TXT
  // =========================================================
  app.get('/robots.txt', (req, res) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      `User-agent: *\nAllow: /\nDisallow: /api/admin/\nSitemap: ${origin}/sitemap.xml\n`
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    const nowDate = new Date().toISOString().slice(0, 10);
    const staticViews = [
      { loc: `${origin}/`, priority: '1.0', freq: 'daily' },
      { loc: `${origin}/?view=beats`, priority: '0.9', freq: 'daily' },
      { loc: `${origin}/?view=events`, priority: '0.9', freq: 'daily' },
      { loc: `${origin}/?view=mastering`, priority: '0.9', freq: 'weekly' },
      { loc: `${origin}/?view=charts`, priority: '0.8', freq: 'daily' },
      { loc: `${origin}/?view=artists`, priority: '0.8', freq: 'weekly' },
      { loc: `${origin}/?view=library`, priority: '0.6', freq: 'weekly' },
      { loc: `${origin}/?view=studio`, priority: '0.7', freq: 'weekly' },
      { loc: `${origin}/?view=legal`, priority: '0.5', freq: 'monthly' },
      { loc: `${origin}/?view=sitemap`, priority: '0.5', freq: 'weekly' },
    ];
    const events = queryAll<DbEventRow>("SELECT id FROM events WHERE status != 'cancelled'");
    const eventUrls = events.map((ev) => ({
      loc: `${origin}/?view=events&amp;event=${encodeURIComponent(ev.id)}`,
      priority: '0.8',
      freq: 'daily',
    }));

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...staticViews, ...eventUrls]
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${nowDate}</lastmod>
    <changefreq>${u.freq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });

  return app;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase().endsWith(path.join('server', 'index.ts').toLowerCase());

if (isDirectRun) {
  const port = Number(process.env.PORT || 3000);
  createApp()
    .then((app) => {
      app.listen(port, '0.0.0.0', () => {
        const gw = getPublicGatewayStatus();
        console.log(`\n  Lungobay Full-Stack Server running at http://localhost:${port}`);
        console.log(`  Fapshi Gateway: ${gw.env.toUpperCase()} (${gw.baseUrl})`);
        console.log(
          `  Collections API: ${gw.collectionConfigured ? 'CONFIGURED' : 'NOT CONFIGURED (set FAPSHI_COLLECTION_APIUSER/APIKEY)'}`
        );
        console.log(
          `  Payouts API:     ${gw.payoutConfigured ? 'CONFIGURED' : 'NOT CONFIGURED (set FAPSHI_PAYOUT_APIUSER/APIKEY)'}`
        );
        console.log(
          `  SMTP Email:      ${gw.smtpConfigured ? 'CONFIGURED' : 'NOT CONFIGURED (set SMTP_HOST/USER/PASS for live email delivery)'}`
        );
        console.log(`  Webhook URL:     ${gw.webhookUrl}\n`);
      });
    })
    .catch((err) => {
      console.error('Failed to start Lungobay server:', err);
      process.exit(1);
    });
}
