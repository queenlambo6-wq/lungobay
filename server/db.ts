import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  FEATURED_EP,
  INITIAL_ARTISTS,
  INITIAL_ARTIST_DIRECT_REVENUE,
  INITIAL_ARTIST_DIRECT_SALES,
  INITIAL_PAYOUTS,
  INITIAL_TRACKS,
  INITIAL_WALLET_BALANCE,
} from '../src/data/catalog';
import type {
  ArtistProfile,
  BeatLicensePrices,
  BeatLicenseTier,
  CatalogItemKind,
  Genre,
  MoMoNetwork,
  PaymentMethod,
  PayoutRecord,
  PurchaseRecord,
  ReleaseEP,
  Track,
} from '../src/types';

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'lungobay-data')
  : path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'lungobay.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password: string, existingSalt?: string): string {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function maskCameroonPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const local = digits.startsWith('237') && digits.length >= 12 ? digits.slice(3, 12) : digits.slice(-9);
  if (local.length < 6) return phone;
  return `+237 ${local.slice(0, 3)} ••• ${local.slice(-3)}`;
}

export function formatShortDate(isoOrDate?: string | Date | null): string {
  const d = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(d.getTime())) return 'Now';
  const day = String(d.getDate()).padStart(2, '0');
  const month = d.toLocaleString('en-US', { month: 'short' });
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month} · ${hh}:${mm}`;
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'listener',
      city TEXT NOT NULL DEFAULT 'Douala',
      genre_label TEXT NOT NULL DEFAULT 'Afropop',
      bio TEXT NOT NULL DEFAULT '',
      avatar TEXT,
      initials TEXT NOT NULL,
      momo_phone TEXT NOT NULL DEFAULT '670000000',
      momo_network TEXT NOT NULL DEFAULT 'mtn',
      verified_momo INTEGER NOT NULL DEFAULT 1,
      monthly_streams INTEGER NOT NULL DEFAULT 0,
      releases_count INTEGER NOT NULL DEFAULT 0,
      wallet_balance INTEGER NOT NULL DEFAULT 0,
      direct_sales_count INTEGER NOT NULL DEFAULT 0,
      direct_sales_revenue INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS eps (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      artist_id TEXT NOT NULL,
      city TEXT NOT NULL,
      genre TEXT NOT NULL,
      genre_label TEXT NOT NULL,
      cover TEXT NOT NULL,
      ep_price INTEGER NOT NULL,
      single_price INTEGER NOT NULL,
      savings_percent INTEGER NOT NULL,
      track_ids TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tracks (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      artist_id TEXT NOT NULL,
      city TEXT NOT NULL,
      genre TEXT NOT NULL,
      genre_label TEXT NOT NULL,
      album TEXT,
      year INTEGER,
      itunes_query TEXT,
      cover TEXT,
      cover_accent TEXT,
      audio_url TEXT,
      duration TEXT NOT NULL,
      duration_sec INTEGER NOT NULL,
      price INTEGER NOT NULL,
      beat_prices TEXT,
      musical_key TEXT,
      streams INTEGER NOT NULL DEFAULT 0,
      buys INTEGER NOT NULL DEFAULT 0,
      earnings INTEGER NOT NULL DEFAULT 0,
      ep_id TEXT,
      track_number INTEGER,
      featured_in_fresh INTEGER NOT NULL DEFAULT 0,
      bpm INTEGER NOT NULL DEFAULT 116,
      key_freq REAL NOT NULL DEFAULT 220,
      mood TEXT NOT NULL DEFAULT 'afropop',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      external_id TEXT UNIQUE NOT NULL,
      fapshi_trans_id TEXT UNIQUE,
      user_id TEXT,
      buyer_token TEXT NOT NULL,
      buyer_email TEXT,
      buyer_name TEXT,
      buyer_phone TEXT,
      item_type TEXT NOT NULL,
      item_id TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      artist_id TEXT NOT NULL,
      track_ids TEXT NOT NULL,
      license_tier TEXT,
      amount INTEGER NOT NULL,
      artist_share INTEGER NOT NULL,
      platform_fee INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      fapshi_mode TEXT NOT NULL,
      checkout_url TEXT,
      status TEXT NOT NULL DEFAULT 'CREATED',
      financial_trans_id TEXT,
      failure_reason TEXT,
      settled_to_wallet INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      confirmed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS entitlements (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      buyer_token TEXT NOT NULL,
      track_id TEXT NOT NULL,
      transaction_id TEXT NOT NULL,
      license_tier TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(buyer_token, track_id, transaction_id)
    );

    CREATE TABLE IF NOT EXISTS payouts (
      id TEXT PRIMARY KEY,
      external_id TEXT UNIQUE NOT NULL,
      fapshi_trans_id TEXT,
      artist_id TEXT NOT NULL,
      network TEXT NOT NULL,
      phone TEXT NOT NULL,
      masked_number TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'PROCESSING',
      message TEXT,
      failure_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      settled_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_fapshi ON transactions(fapshi_trans_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_buyer ON transactions(buyer_token);
    CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
    CREATE INDEX IF NOT EXISTS idx_entitlements_buyer ON entitlements(buyer_token);
    CREATE INDEX IF NOT EXISTS idx_entitlements_user ON entitlements(user_id);
    CREATE INDEX IF NOT EXISTS idx_payouts_artist ON payouts(artist_id);
  `);

  seedInitialData();
}

function seedInitialData(): void {
  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (existingUsers.count === 0) {
    const demoHash = hashPassword('lungobay2026');
    const insertUser = db.prepare(`
      INSERT INTO users (
        id, email, password_hash, name, role, city, genre_label, bio, avatar,
        initials, momo_phone, momo_network, verified_momo, monthly_streams,
        releases_count, wallet_balance, direct_sales_count, direct_sales_revenue
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const roleMap: Record<ArtistProfile['role'], string> = {
      Artist: 'artist',
      Producer: 'producer',
      'Artist & Producer': 'artist_producer',
    };

    for (const artist of INITIAL_ARTISTS) {
      const email = `${artist.id}@lungobay.cm`;
      const isLocko = artist.id === 'locko';
      const defaultPhone = artist.momoNetwork === 'mtn' ? '670000000' : '690000000';
      insertUser.run(
        artist.id,
        email,
        demoHash,
        artist.name,
        roleMap[artist.role],
        artist.city,
        artist.genreLabel,
        artist.bio,
        artist.avatar ?? null,
        artist.initials,
        defaultPhone,
        artist.momoNetwork,
        artist.verifiedMoMo ? 1 : 0,
        artist.monthlyStreams,
        artist.releasesCount,
        isLocko ? INITIAL_WALLET_BALANCE : 85000,
        isLocko ? INITIAL_ARTIST_DIRECT_SALES : 62,
        isLocko ? INITIAL_ARTIST_DIRECT_REVENUE : 145000
      );
    }
  }

  const existingEps = db.prepare('SELECT COUNT(*) as count FROM eps').get() as { count: number };
  if (existingEps.count === 0) {
    db.prepare(`
      INSERT INTO eps (
        id, title, artist, artist_id, city, genre, genre_label, cover,
        ep_price, single_price, savings_percent, track_ids, description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      FEATURED_EP.id,
      FEATURED_EP.title,
      FEATURED_EP.artist,
      FEATURED_EP.artistId,
      FEATURED_EP.city,
      FEATURED_EP.genre,
      FEATURED_EP.genreLabel,
      FEATURED_EP.cover,
      FEATURED_EP.epPrice,
      FEATURED_EP.singlePrice,
      FEATURED_EP.savingsPercent,
      JSON.stringify(FEATURED_EP.trackIds),
      FEATURED_EP.description
    );
  }

  const existingTracks = db.prepare('SELECT COUNT(*) as count FROM tracks').get() as { count: number };
  if (existingTracks.count === 0) {
    const insertTrack = db.prepare(`
      INSERT INTO tracks (
        id, kind, title, artist, artist_id, city, genre, genre_label, album,
        year, itunes_query, cover, cover_accent, audio_url, duration, duration_sec,
        price, beat_prices, musical_key, streams, buys, earnings, ep_id,
        track_number, featured_in_fresh, bpm, key_freq, mood
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const tr of INITIAL_TRACKS) {
      insertTrack.run(
        tr.id,
        tr.kind,
        tr.title,
        tr.artist,
        tr.artistId,
        tr.city,
        tr.genre,
        tr.genreLabel,
        tr.album ?? null,
        tr.year ?? null,
        tr.itunesQuery ?? null,
        tr.cover ?? null,
        tr.coverAccent ? JSON.stringify(tr.coverAccent) : null,
        null,
        tr.duration,
        tr.durationSec,
        tr.price,
        tr.beatPrices ? JSON.stringify(tr.beatPrices) : null,
        tr.musicalKey ?? null,
        tr.streams,
        tr.buys,
        tr.earnings,
        tr.epId ?? null,
        tr.trackNumber ?? null,
        tr.featuredInFresh ? 1 : 0,
        tr.bpm,
        tr.keyFreq,
        tr.mood
      );
    }
  }

  const existingPayouts = db.prepare('SELECT COUNT(*) as count FROM payouts').get() as { count: number };
  if (existingPayouts.count === 0) {
    const insertPayout = db.prepare(`
      INSERT INTO payouts (
        id, external_id, fapshi_trans_id, artist_id, network, phone, masked_number,
        amount, status, message, created_at, settled_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of INITIAL_PAYOUTS) {
      insertPayout.run(
        p.id,
        `seed-${p.id}`,
        `FAP-SEED-${p.id.toUpperCase()}`,
        'locko',
        p.network,
        p.network === 'mtn' ? '670000000' : '690000000',
        p.maskedNumber,
        p.amount,
        'SUCCESSFUL',
        'Lungobay artist royalty settlement',
        new Date(Date.now() - 86400_000 * 3).toISOString(),
        new Date(Date.now() - 86400_000 * 3).toISOString()
      );
    }
  }
}

export interface DbUserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: string;
  city: string;
  genre_label: string;
  bio: string;
  avatar: string | null;
  initials: string;
  momo_phone: string;
  momo_network: string;
  verified_momo: number;
  monthly_streams: number;
  releases_count: number;
  wallet_balance: number;
  direct_sales_count: number;
  direct_sales_revenue: number;
  created_at: string;
}

export interface DbTrackRow {
  id: string;
  kind: string;
  title: string;
  artist: string;
  artist_id: string;
  city: string;
  genre: string;
  genre_label: string;
  album: string | null;
  year: number | null;
  itunes_query: string | null;
  cover: string | null;
  cover_accent: string | null;
  audio_url: string | null;
  duration: string;
  duration_sec: number;
  price: number;
  beat_prices: string | null;
  musical_key: string | null;
  streams: number;
  buys: number;
  earnings: number;
  ep_id: string | null;
  track_number: number | null;
  featured_in_fresh: number;
  bpm: number;
  key_freq: number;
  mood: string;
}

export interface DbTransactionRow {
  id: string;
  external_id: string;
  fapshi_trans_id: string | null;
  user_id: string | null;
  buyer_token: string;
  buyer_email: string | null;
  buyer_name: string | null;
  buyer_phone: string | null;
  item_type: string;
  item_id: string;
  title: string;
  artist: string;
  artist_id: string;
  track_ids: string;
  license_tier: string | null;
  amount: number;
  artist_share: number;
  platform_fee: number;
  payment_method: string;
  fapshi_mode: string;
  checkout_url: string | null;
  status: string;
  financial_trans_id: string | null;
  failure_reason: string | null;
  settled_to_wallet: number;
  created_at: string;
  confirmed_at: string | null;
}

export interface DbPayoutRow {
  id: string;
  external_id: string;
  fapshi_trans_id: string | null;
  artist_id: string;
  network: string;
  phone: string;
  masked_number: string;
  amount: number;
  status: string;
  message: string | null;
  failure_reason: string | null;
  created_at: string;
  settled_at: string | null;
}

export function mapTrackRow(row: DbTrackRow): Track {
  return {
    id: row.id,
    kind: row.kind as CatalogItemKind,
    title: row.title,
    artist: row.artist,
    artistId: row.artist_id,
    city: row.city,
    genre: row.genre as Genre,
    genreLabel: row.genre_label,
    album: row.album ?? undefined,
    year: row.year ?? undefined,
    itunesQuery: row.itunes_query ?? undefined,
    cover: row.cover ?? undefined,
    coverAccent: row.cover_accent ? (JSON.parse(row.cover_accent) as Track['coverAccent']) : undefined,
    audioUrl: row.audio_url ?? undefined,
    duration: row.duration,
    durationSec: row.duration_sec,
    price: row.price,
    beatPrices: row.beat_prices ? (JSON.parse(row.beat_prices) as BeatLicensePrices) : undefined,
    musicalKey: row.musical_key ?? undefined,
    streams: row.streams,
    buys: row.buys,
    earnings: row.earnings,
    epId: row.ep_id ?? undefined,
    trackNumber: row.track_number ?? undefined,
    featuredInFresh: row.featured_in_fresh === 1,
    bpm: row.bpm,
    keyFreq: row.key_freq,
    mood: row.mood as Track['mood'],
  };
}

export function mapArtistRow(row: DbUserRow): ArtistProfile {
  const roleLabelMap: Record<string, ArtistProfile['role']> = {
    artist: 'Artist',
    producer: 'Producer',
    artist_producer: 'Artist & Producer',
  };
  return {
    id: row.id,
    role: roleLabelMap[row.role] || 'Artist',
    name: row.name,
    city: row.city,
    genreLabel: row.genre_label,
    avatar: row.avatar ?? undefined,
    initials: row.initials,
    bio: row.bio,
    monthlyStreams: row.monthly_streams,
    releasesCount: row.releases_count,
    verifiedMoMo: row.verified_momo === 1,
    momoMasked: maskCameroonPhone(row.momo_phone),
    momoNetwork: (row.momo_network === 'orange' ? 'orange' : 'mtn') as MoMoNetwork,
  };
}

export function mapTransactionToPurchase(row: DbTransactionRow): PurchaseRecord {
  return {
    id: row.id,
    itemId: row.item_id,
    itemType: row.item_type as PurchaseRecord['itemType'],
    licenseTier: (row.license_tier as BeatLicenseTier) || undefined,
    title: row.title,
    artist: row.artist,
    trackIds: JSON.parse(row.track_ids) as string[],
    amount: row.amount,
    artistShare: row.artist_share,
    network: row.payment_method as PaymentMethod,
    phone: row.buyer_phone || row.buyer_email || 'Fapshi',
    purchasedAt: formatShortDate(row.confirmed_at || row.created_at),
    fapshiTransId: row.fapshi_trans_id ?? undefined,
    financialTransId: row.financial_trans_id ?? undefined,
    status: row.status,
  };
}

export function mapPayoutRow(row: DbPayoutRow): PayoutRecord {
  const statusMap: Record<string, PayoutRecord['status']> = {
    SUCCESSFUL: 'Settled',
    Settled: 'Settled',
    FAILED: 'Failed',
    Failed: 'Failed',
  };
  return {
    id: row.id,
    network: (row.network === 'orange' ? 'orange' : 'mtn') as MoMoNetwork,
    maskedNumber: row.masked_number,
    dateLabel: formatShortDate(row.settled_at || row.created_at),
    amount: row.amount,
    status: statusMap[row.status] || 'Processing',
    fapshiTransId: row.fapshi_trans_id ?? undefined,
    failureReason: row.failure_reason ?? undefined,
  };
}

export function getFeaturedEp(): ReleaseEP {
  const row = db.prepare('SELECT * FROM eps LIMIT 1').get() as
    | {
        id: string;
        title: string;
        artist: string;
        artist_id: string;
        city: string;
        genre: string;
        genre_label: string;
        cover: string;
        ep_price: number;
        single_price: number;
        savings_percent: number;
        track_ids: string;
        description: string;
      }
    | undefined;
  if (!row) return FEATURED_EP;
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    artistId: row.artist_id,
    city: row.city,
    genre: row.genre as Genre,
    genreLabel: row.genre_label,
    cover: row.cover,
    epPrice: row.ep_price,
    singlePrice: row.single_price,
    savingsPercent: row.savings_percent,
    trackIds: JSON.parse(row.track_ids) as string[],
    description: row.description,
  };
}

/**
 * Idempotently settles a Fapshi transaction once confirmed as SUCCESSFUL.
 * Unlocks entitlements for all included tracks and credits 90% artist_share to the creator wallet.
 */
export function settleTransactionIfPaid(
  transactionId: string,
  fapshiStatus: string,
  financialTransId?: string | null,
  failureReason?: string | null
): DbTransactionRow | null {
  const normalized = (fapshiStatus || 'CREATED').toUpperCase();
  const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId) as unknown as
    | DbTransactionRow
    | undefined;
  if (!tx) return null;

  if (normalized === 'SUCCESSFUL') {
    db.exec('BEGIN IMMEDIATE');
    try {
      const fresh = db
        .prepare('SELECT * FROM transactions WHERE id = ?')
        .get(transactionId) as unknown as DbTransactionRow;
      if (fresh.settled_to_wallet === 0) {
        const nowIso = new Date().toISOString();
        db.prepare(`
          UPDATE transactions
          SET status = 'SUCCESSFUL',
              financial_trans_id = COALESCE(?, financial_trans_id),
              settled_to_wallet = 1,
              confirmed_at = COALESCE(confirmed_at, ?)
          WHERE id = ?
        `).run(financialTransId ?? null, nowIso, transactionId);

        const trackIds = JSON.parse(fresh.track_ids) as string[];
        const insertEntitlement = db.prepare(`
          INSERT OR IGNORE INTO entitlements (id, user_id, buyer_token, track_id, transaction_id, license_tier)
          VALUES (?, ?, ?, ?, ?, ?)
        `);
        for (const tid of trackIds) {
          insertEntitlement.run(
            `ent_${crypto.randomUUID().slice(0, 12)}`,
            fresh.user_id,
            fresh.buyer_token,
            tid,
            fresh.id,
            fresh.license_tier
          );
        }

        const leadTrackId = trackIds[0];
        if (leadTrackId) {
          db.prepare('UPDATE tracks SET buys = buys + 1, earnings = earnings + ? WHERE id = ?').run(
            fresh.artist_share,
            leadTrackId
          );
        }

        db.prepare(`
          UPDATE users
          SET wallet_balance = wallet_balance + ?,
              direct_sales_count = direct_sales_count + 1,
              direct_sales_revenue = direct_sales_revenue + ?
          WHERE id = ?
        `).run(fresh.artist_share, fresh.artist_share, fresh.artist_id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } else if (normalized === 'FAILED' || normalized === 'EXPIRED') {
    if (tx.settled_to_wallet === 0) {
      db.prepare(`
        UPDATE transactions
        SET status = ?, failure_reason = COALESCE(?, failure_reason)
        WHERE id = ?
      `).run(normalized, failureReason ?? null, transactionId);
    }
  } else if (tx.settled_to_wallet === 0 && tx.status !== normalized) {
    db.prepare('UPDATE transactions SET status = ? WHERE id = ?').run(normalized, transactionId);
  }

  return db.prepare('SELECT * FROM transactions WHERE id = ?').get(transactionId) as unknown as DbTransactionRow;
}
