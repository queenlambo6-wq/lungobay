import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import {
  db,
  DbPayoutRow,
  DbTrackRow,
  DbTransactionRow,
  DbUserRow,
  getFeaturedEp,
  hashPassword,
  initDatabase,
  mapArtistRow,
  mapPayoutRow,
  mapTrackRow,
  mapTransactionToPurchase,
  maskCameroonPhone,
  settleTransactionIfPaid,
  verifyPassword,
} from './db';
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
import { generateSeedTrackWavBuffer } from './wav';
import type { AuthUser, BeatLicenseTier, Genre, MoMoNetwork } from '../src/types';

// Also load .env.local if present (common in Vite/AI Studio projects)
import dotenv from 'dotenv';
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
fs.mkdirSync(AUDIO_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(COVER_UPLOAD_DIR, { recursive: true });

const SESSION_COOKIE = 'lungobay_session';
const BUYER_COOKIE = 'lungobay_buyer';

const uploadStorage = multer.diskStorage({
  destination: (_req, file, cb) => {
    if (file.fieldname === 'cover') {
      cb(null, COVER_UPLOAD_DIR);
    } else {
      cb(null, AUDIO_UPLOAD_DIR);
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
    const safePrefix = file.fieldname === 'cover' ? 'cover' : 'audio';
    cb(null, `${safePrefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const uploadMiddleware = multer({
  storage: uploadStorage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB max audio file
  },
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
        file.mimetype.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(file.originalname || '');
      if (!ok) {
        cb(new Error('Cover art must be JPG, PNG, or WEBP.'));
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
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as AuthUser['role'],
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
  const row = db
    .prepare(
      `
      SELECT u.* FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires_at > datetime('now')
    `
    )
    .get(token) as DbUserRow | undefined;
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
    ? (db
        .prepare('SELECT DISTINCT track_id FROM entitlements WHERE user_id = ? OR buyer_token = ?')
        .all(userId, buyerToken) as { track_id: string }[])
    : (db
        .prepare('SELECT DISTINCT track_id FROM entitlements WHERE buyer_token = ?')
        .all(buyerToken) as { track_id: string }[]);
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

/**
 * Resolves authoritative server-side pricing for any purchase request.
 * Never trusts client-submitted prices.
 */
function resolvePurchaseItem(params: {
  itemType: 'track' | 'ep' | 'beat';
  itemId: string;
  licenseTier?: BeatLicenseTier;
}): {
  itemType: 'track' | 'ep' | 'beat';
  itemId: string;
  title: string;
  artist: string;
  artistId: string;
  trackIds: string[];
  amount: number;
  licenseTier: BeatLicenseTier | null;
} {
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
      amount: ep.epPrice,
      licenseTier: null,
    };
  }

  const row = db.prepare('SELECT * FROM tracks WHERE id = ?').get(params.itemId) as
    | DbTrackRow
    | undefined;
  if (!row) {
    throw new FapshiError('Requested track or beat was not found.', 404, 'ITEM_NOT_FOUND');
  }
  const track = mapTrackRow(row);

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
      amount,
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
    amount: track.price,
    licenseTier: null,
  };
}

export function createApiApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // Serve uploaded audio and cover art
  app.use('/uploads', express.static(UPLOADS_ROOT));

  // Attach user & buyer cookie context to all /api requests
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const authed = req as AuthedRequest;
    authed.currentUser = getSessionUser(req);
    authed.buyerToken = ensureBuyerToken(req, res);
    next();
  });

  // =========================================================
  // 1. FAPSHI GATEWAY STATUS & HEALTH
  // =========================================================
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'lungobay-api', fapshi: getPublicGatewayStatus() });
  });

  app.get('/api/fapshi/status', async (req, res) => {
    const baseStatus = getPublicGatewayStatus();
    const includeBalances = req.query.balances === '1';
    if (includeBalances) {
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

    let payouts = [] as ReturnType<typeof mapPayoutRow>[];
    if (authed.currentUser) {
      const payoutRows = queryAll<DbPayoutRow>(
        'SELECT * FROM payouts WHERE artist_id = ? ORDER BY created_at DESC',
        authed.currentUser.id
      );
      payouts = payoutRows.map(mapPayoutRow);
    }

    res.json({
      user: authed.currentUser ? toAuthUser(authed.currentUser) : null,
      tracks: trackRows.map(mapTrackRow),
      featuredEp,
      artists: artistRows.map(mapArtistRow),
      purchasedTrackIds,
      purchases,
      payouts,
      fapshi: getPublicGatewayStatus(),
    });
  });

  app.post('/api/tracks/:id/stream', (req, res) => {
    const trackId = req.params.id;
    const track = db.prepare('SELECT id, artist_id, streams FROM tracks WHERE id = ?').get(trackId) as
      | { id: string; artist_id: string; streams: number }
      | undefined;
    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    db.prepare('UPDATE tracks SET streams = streams + 1 WHERE id = ?').run(trackId);
    db.prepare('UPDATE users SET monthly_streams = monthly_streams + 1 WHERE id = ?').run(track.artist_id);
    res.json({ ok: true, streams: track.streams + 1 });
  });

  // =========================================================
  // 3. AUTHENTICATION & CREATOR PROFILE
  // =========================================================
  app.get('/api/auth/me', (req, res) => {
    const authed = req as AuthedRequest;
    res.json({
      user: authed.currentUser ? toAuthUser(authed.currentUser) : null,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const authed = req as AuthedRequest;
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
        cleanNetwork = momoNetwork === 'orange' || momoNetwork === 'mtn' ? momoNetwork : detectNetworkFromPhone(cleanPhone);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid Cameroon phone.' });
        return;
      }
    }

    const validRoles = ['listener', 'artist', 'producer', 'artist_producer'];
    const safeRole = validRoles.includes(role) ? role : 'artist_producer';
    const userId = `usr_${crypto.randomUUID().slice(0, 10)}`;
    const safeName = name.trim();
    const safeCity = typeof city === 'string' && city.trim() ? city.trim() : 'Douala';

    db.prepare(`
      INSERT INTO users (
        id, email, password_hash, name, role, city, genre_label, bio,
        initials, momo_phone, momo_network, verified_momo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      userId,
      normalizedEmail,
      hashPassword(password),
      safeName,
      safeRole,
      safeCity,
      safeRole === 'producer' ? 'Afropop · Makossa Beats' : 'Afropop · Makossa',
      safeRole === 'listener'
        ? 'Cameroonian music supporter on Lungobay.'
        : `Independent creator based in ${safeCity} receiving 90% direct MoMo payouts via Fapshi.`,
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
    const authed = req as AuthedRequest;
    const { email, password } = req.body || {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(String(email).trim().toLowerCase()) as DbUserRow | undefined;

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
    const authed = req as AuthedRequest;
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const { name, city, bio, momoPhone, momoNetwork, role } = req.body || {};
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

    const validRoles = ['listener', 'artist', 'producer', 'artist_producer'];
    const nextRole = validRoles.includes(role) ? role : authed.currentUser.role;
    const nextName = typeof name === 'string' && name.trim().length >= 2 ? name.trim() : authed.currentUser.name;
    const nextCity = typeof city === 'string' && city.trim() ? city.trim() : authed.currentUser.city;
    const nextBio = typeof bio === 'string' ? bio.trim() : authed.currentUser.bio;

    db.prepare(`
      UPDATE users
      SET name = ?, city = ?, bio = ?, momo_phone = ?, momo_network = ?, role = ?, initials = ?
      WHERE id = ?
    `).run(
      nextName,
      nextCity,
      nextBio,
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
  // 4. REAL FAPSHI COLLECTION PAYMENTS (DIRECT PAY + HOSTED)
  // =========================================================
  app.post('/api/payments/direct-pay', async (req, res) => {
    const authed = req as AuthedRequest;
    try {
      const { itemType, itemId, licenseTier, phone, network, email, payerName } = req.body || {};
      const item = resolvePurchaseItem({
        itemType,
        itemId,
        licenseTier,
      });

      const localPhone = normalizeCameroonPhone(String(phone || ''));
      const resolvedNetwork: MoMoNetwork =
        network === 'orange' || network === 'mtn' ? network : detectNetworkFromPhone(localPhone);

      const txId = `tx_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      const externalId = `lb_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const artistShare = Math.round(item.amount * 0.9);
      const platformFee = item.amount - artistShare;

      const payerEmail =
        (typeof email === 'string' && email.trim()) ||
        authed.currentUser?.email ||
        `buyer_${localPhone}@lungobay.cm`;
      const safePayerName =
        (typeof payerName === 'string' && payerName.trim()) || authed.currentUser?.name || 'Lungobay Fan';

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
          amount, artist_share, platform_fee, payment_method, fapshi_mode, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'direct', ?)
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
        item.amount,
        artistShare,
        platformFee,
        resolvedNetwork,
        initialStatus
      );

      // If sandbox settled immediately, run settlement right away
      let finalTx = queryOne<DbTransactionRow>('SELECT * FROM transactions WHERE id = ?', txId)!;
      if (initialStatus === 'SUCCESSFUL') {
        finalTx = settleTransactionIfPaid(txId, 'SUCCESSFUL') || finalTx;
      }

      res.status(201).json({
        transactionId: finalTx.id,
        externalId: finalTx.external_id,
        fapshiTransId: finalTx.fapshi_trans_id,
        status: finalTx.status,
        amount: finalTx.amount,
        artistShare: finalTx.artist_share,
        phone: finalTx.buyer_phone,
        network: resolvedNetwork,
        message: fapshiRes.message || 'Mobile Money prompt sent to your phone. Enter your PIN to approve.',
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
    const authed = req as AuthedRequest;
    try {
      const { itemType, itemId, licenseTier, email } = req.body || {};
      const item = resolvePurchaseItem({
        itemType,
        itemId,
        licenseTier,
      });

      const cfg = getFapshiConfig();
      const txId = `tx_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
      const externalId = `lb_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const artistShare = Math.round(item.amount * 0.9);
      const platformFee = item.amount - artistShare;

      const payerEmail =
        (typeof email === 'string' && email.trim()) || authed.currentUser?.email || undefined;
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
          amount, artist_share, platform_fee, payment_method, fapshi_mode, checkout_url, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'fapshi', 'hosted', ?, 'CREATED')
      `).run(
        txId,
        externalId,
        fapshiRes.transId,
        authed.currentUser?.id ?? null,
        authed.buyerToken,
        payerEmail ?? null,
        authed.currentUser?.name ?? null,
        null,
        item.itemType,
        item.itemId,
        item.title,
        item.artist,
        item.artistId,
        JSON.stringify(item.trackIds),
        item.licenseTier,
        item.amount,
        artistShare,
        platformFee,
        fapshiRes.link
      );

      res.status(201).json({
        transactionId: txId,
        externalId,
        fapshiTransId: fapshiRes.transId,
        checkoutUrl: fapshiRes.link,
        status: 'CREATED',
        amount: item.amount,
        artistShare,
      });
    } catch (err) {
      if (err instanceof FapshiError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code, details: err.details });
        return;
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Hosted checkout initiation failed.' });
    }
  });

  app.get('/api/payments/:id/status', async (req, res) => {
    const authed = asAuthed(req);
    try {
      const tx = db
        .prepare('SELECT * FROM transactions WHERE id = ? OR fapshi_trans_id = ?')
        .get(req.params.id, req.params.id) as DbTransactionRow | undefined;

      if (!tx) {
        res.status(404).json({ error: 'Transaction not found.' });
        return;
      }

      // Ensure requester owns this transaction
      const isOwner =
        tx.buyer_token === authed.buyerToken ||
        (authed.currentUser && tx.user_id === authed.currentUser.id);
      if (!isOwner) {
        res.status(403).json({ error: 'Unauthorized transaction lookup.' });
        return;
      }

      let updated = tx;
      if (tx.fapshi_trans_id && tx.status !== 'SUCCESSFUL' && tx.status !== 'FAILED' && tx.status !== 'EXPIRED') {
        const liveStatus = await getPaymentStatus(tx.fapshi_trans_id, 'collection');
        const resolvedStatus = (liveStatus.status || tx.status).toUpperCase();
        updated =
          settleTransactionIfPaid(
            tx.id,
            resolvedStatus,
            liveStatus.financialTransId ?? null,
            resolvedStatus === 'FAILED' ? liveStatus.message || 'Payment declined by MoMo operator.' : null
          ) || tx;
      }

      res.json({
        transactionId: updated.id,
        fapshiTransId: updated.fapshi_trans_id,
        status: updated.status,
        financialTransId: updated.financial_trans_id,
        failureReason: updated.failure_reason,
        amount: updated.amount,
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

      // Check collection transaction first
      const tx = db
        .prepare('SELECT * FROM transactions WHERE fapshi_trans_id = ? OR external_id = ?')
        .get(fapshiTransId, externalId) as DbTransactionRow | undefined;

      if (tx) {
        // Defense in depth: verify directly with Fapshi API when credentials are present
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
        settleTransactionIfPaid(
          tx.id,
          verifiedStatus,
          financialTransId,
          verifiedStatus === 'FAILED' ? payload.message || 'Payment failed.' : null
        );
        res.json({ received: true, type: 'collection', status: verifiedStatus });
        return;
      }

      // Check payout transaction
      const payout = db
        .prepare('SELECT * FROM payouts WHERE fapshi_trans_id = ? OR external_id = ?')
        .get(fapshiTransId, externalId) as DbPayoutRow | undefined;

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
  // 6. SERVER-VERIFIED DOWNLOADS & LICENSE CERTIFICATES
  // =========================================================
  app.get('/api/tracks/:id/download', (req, res) => {
    const authed = asAuthed(req);
    const trackRow = db.prepare('SELECT * FROM tracks WHERE id = ?').get(req.params.id) as
      | DbTrackRow
      | undefined;
    if (!trackRow) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }

    const ownedIds = new Set(getOwnedTrackIds(authed.currentUser?.id ?? null, authed.buyerToken));
    const isCreator = authed.currentUser && authed.currentUser.id === trackRow.artist_id;
    if (!ownedIds.has(trackRow.id) && !isCreator) {
      res.status(403).json({ error: 'Purchase this track via Fapshi MoMo to unlock lossless download.' });
      return;
    }

    const safeBase = `${trackRow.title}-${trackRow.artist}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (trackRow.audio_url && trackRow.audio_url.startsWith('/uploads/audio/')) {
      const diskPath = path.join(UPLOADS_ROOT, trackRow.audio_url.replace(/^\/uploads\//, ''));
      if (fs.existsSync(diskPath)) {
        const ext = path.extname(diskPath) || '.wav';
        res.download(diskPath, `${safeBase}${ext}`);
        return;
      }
    }

    const wav = generateSeedTrackWavBuffer(trackRow.key_freq || 220, 5);
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Disposition', `attachment; filename="${safeBase}.wav"`);
    res.send(wav);
  });

  app.get('/api/purchases/:id/receipt', (req, res) => {
    const authed = asAuthed(req);
    const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(req.params.id) as
      | DbTransactionRow
      | undefined;
    if (!tx || tx.status !== 'SUCCESSFUL') {
      res.status(404).json({ error: 'Verified receipt not found.' });
      return;
    }
    const isOwner =
      tx.buyer_token === authed.buyerToken ||
      (authed.currentUser && tx.user_id === authed.currentUser.id);
    if (!isOwner) {
      res.status(403).json({ error: 'Unauthorized receipt request.' });
      return;
    }

    const receiptLines = [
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
      `Amount Paid:           ${tx.amount.toLocaleString('en-US')} XAF`,
      `Creator Direct Share:  ${tx.artist_share.toLocaleString('en-US')} XAF (90%)`,
      `Payment Channel:       ${tx.payment_method.toUpperCase()} (${tx.buyer_phone || tx.buyer_email || 'Fapshi'})`,
      '--------------------------------------------------------------------',
      tx.item_type === 'beat'
        ? `LICENSE GRANT: Grants the buyer commercial rights under the Lungobay\n"${(tx.license_tier || 'lease').toUpperCase()}" beat license tier for "${tx.title}" by ${tx.artist}.`
        : `OWNERSHIP GRANT: Grants permanent offline lossless WAV + MP3 access\nfor "${tx.title}" by ${tx.artist}.`,
      '====================================================================',
    ].join('\n');

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="lungobay-receipt-${tx.id}.txt"`);
    res.send(receiptLines);
  });

  // =========================================================
  // 7. ARTIST & PRODUCER STUDIO (UPLOADS, PRICING, FAPSHI PAYOUTS)
  // =========================================================
  app.get('/api/studio/overview', async (req, res) => {
    const authed = req as AuthedRequest;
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
      "SELECT * FROM transactions WHERE artist_id = ? AND status = 'SUCCESSFUL' ORDER BY confirmed_at DESC LIMIT 20",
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
      const authed = req as AuthedRequest;
      if (!authed.currentUser) {
        res.status(401).json({ error: 'Please sign in to upload songs or beats.' });
        return;
      }
      uploadMiddleware.fields([
        { name: 'audio', maxCount: 1 },
        { name: 'cover', maxCount: 1 },
      ])(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const authed = req as AuthedRequest;
      const user = authed.currentUser!;
      const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
      const audioFile = files.audio?.[0];
      const coverFile = files.cover?.[0];

      const kind = req.body.kind === 'beat' ? 'beat' : 'song';
      const title = String(req.body.title || '').trim();
      if (!title) {
        res.status(400).json({ error: 'Enter a title before publishing.' });
        return;
      }

      const validGenres: Genre[] = ['afropop', 'makossa', 'bikutsi', 'mbole'];
      const genre: Genre = validGenres.includes(req.body.genre) ? req.body.genre : 'makossa';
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

      const bpmRaw = parseInt(String(req.body.bpm || '116'), 10);
      const bpm = Number.isFinite(bpmRaw) ? Math.min(180, Math.max(70, bpmRaw)) : 116;
      const musicalKey = kind === 'beat' ? String(req.body.musicalKey || 'A Minor').trim() : null;

      const genreLabelMap: Record<Genre, string> = {
        makossa: kind === 'beat' ? 'Makossa Instrumental' : 'Makossa',
        afropop: kind === 'beat' ? 'Afropop Instrumental' : 'Afropop',
        bikutsi: kind === 'beat' ? 'Bikutsi Instrumental' : 'Bikutsi',
        mbole: kind === 'beat' ? 'Mbole Instrumental' : 'Mbole',
      };

      const id = `trk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const audioUrl = audioFile ? `/uploads/audio/${audioFile.filename}` : null;
      const coverUrl = coverFile
        ? `/uploads/covers/${coverFile.filename}`
        : kind === 'beat'
          ? '/src/assets/images/cover_yaounde_nights_1797962676729.jpg'
          : '/src/assets/images/cover_wouri_echoes_1797962676473.jpg';

      // Promote listener to creator automatically on first upload
      if (user.role === 'listener') {
        db.prepare("UPDATE users SET role = 'artist_producer' WHERE id = ?").run(user.id);
      }

      db.prepare(`
        INSERT INTO tracks (
          id, kind, title, artist, artist_id, city, genre, genre_label,
          cover, audio_url, duration, duration_sec, price, beat_prices,
          musical_key, featured_in_fresh, bpm, key_freq, mood
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 220, ?)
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
        duration,
        durationSec,
        price,
        beatPricesJson,
        musicalKey,
        bpm,
        genre
      );

      db.prepare('UPDATE users SET releases_count = releases_count + 1 WHERE id = ?').run(user.id);

      const created = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', id)!;
      res.status(201).json({ track: mapTrackRow(created) });
    }
  );

  app.patch('/api/studio/tracks/:id', (req, res) => {
    const authed = asAuthed(req);
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Please sign in first.' });
      return;
    }
    const track = db.prepare('SELECT * FROM tracks WHERE id = ?').get(req.params.id) as
      | DbTrackRow
      | undefined;
    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    if (track.artist_id !== authed.currentUser.id) {
      res.status(403).json({ error: 'You can only update your own releases.' });
      return;
    }

    const price = parseInt(String(req.body?.price || ''), 10);
    if (!Number.isFinite(price) || price < 100) {
      res.status(400).json({ error: 'Minimum price is 100 XAF.' });
      return;
    }

    let nextBeatPrices = track.beat_prices;
    if (track.beat_prices) {
      const parsed = JSON.parse(track.beat_prices) as { lease: number; stems: number; exclusive: number };
      parsed.lease = price;
      nextBeatPrices = JSON.stringify(parsed);
    }

    db.prepare('UPDATE tracks SET price = ?, beat_prices = ? WHERE id = ?').run(
      price,
      nextBeatPrices,
      track.id
    );
    const updated = queryOne<DbTrackRow>('SELECT * FROM tracks WHERE id = ?', track.id)!;
    res.json({ track: mapTrackRow(updated) });
  });

  app.post('/api/studio/payouts', async (req, res) => {
    const authed = req as AuthedRequest;
    if (!authed.currentUser) {
      res.status(401).json({ error: 'Please sign in to withdraw earnings.' });
      return;
    }

    const amount = parseInt(String(req.body?.amount || '0'), 10);
    const rawPhone = String(req.body?.phone || authed.currentUser.momo_phone || '').trim();
    const rawNetwork = req.body?.network;

    if (!Number.isInteger(amount) || amount < 100 || amount > 500_000) {
      res.status(400).json({
        error: 'Fapshi MoMo payout must be between 100 XAF and 500,000 XAF per transaction.',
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
      rawNetwork === 'orange' || rawNetwork === 'mtn' ? rawNetwork : detectNetworkFromPhone(localPhone);
    const payoutId = `pay_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const externalId = `lb_pay_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const maskedNumber = maskCameroonPhone(localPhone);

    // Atomically verify & deduct wallet balance BEFORE calling Fapshi /payout (prevents race/double-payout)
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
          id, external_id, artist_id, network, phone, masked_number, amount, status, message
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PROCESSING', ?)
      `).run(
        payoutId,
        externalId,
        currentUserRow.id,
        network,
        localPhone,
        maskedNumber,
        amount,
        `Lungobay creator payout to ${currentUserRow.name}`
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(500).json({ error: err instanceof Error ? err.message : 'Could not reserve payout balance.' });
      return;
    }

    // Now invoke real Fapshi POST /payout
    try {
      const fapshiRes = await sendPayout({
        amount,
        phone: localPhone,
        network,
        name: currentUserRow.name,
        email: currentUserRow.email,
        userId: currentUserRow.id,
        externalId,
        message: `Lungobay artist royalty payout (${maskedNumber})`,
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
        walletBalance: updatedUser.wallet_balance,
        message: fapshiRes.message || 'Payout disbursed via Fapshi MoMo.',
      });
    } catch (err) {
      // Refund wallet balance on any Fapshi failure!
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

  return app;
}

export async function createApp() {
  const app = createApiApp();

  // =========================================================
  // 8. FRONTEND SERVING (VITE MIDDLEWARE IN DEV / DIST IN PROD)
  // =========================================================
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
        console.log(`  Webhook URL:     ${gw.webhookUrl}\n`);
      });
    })
    .catch((err) => {
      console.error('Failed to start Lungobay server:', err);
      process.exit(1);
    });
}
