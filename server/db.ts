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
import { DEFAULT_FEE_CONFIG } from './fees';
import { buildStudioCoverSvg } from './aiCover';
import type {
  ArtistProfile,
  BeatLicensePrices,
  BeatLicenseTier,
  CatalogItemKind,
  EmailDeliveryRecord,
  EventTicketPass,
  EventTicketTier,
  Genre,
  MixMasterOrder,
  MixOrderStatus,
  MixServiceTier,
  MoMoNetwork,
  OwnershipProofType,
  OwnershipStatus,
  PaymentMethod,
  PayoutRecord,
  PlatformFeeConfig,
  PurchaseRecord,
  ReleaseEP,
  ShowEvent,
  Track,
  VoiceTagConfig,
  VoiceTagPosition,
} from '../src/types';

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'lungobay-data')
  : path.resolve(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'lungobay.db');
export const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUPS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = FULL;');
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
  const local =
    digits.startsWith('237') && digits.length >= 12 ? digits.slice(3, 12) : digits.slice(-9);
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

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'listener',
      is_admin INTEGER NOT NULL DEFAULT 0,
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
      fapshi_fee INTEGER NOT NULL DEFAULT 0,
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
      fapshi_fee INTEGER NOT NULL DEFAULT 0,
      momo_fee INTEGER NOT NULL DEFAULT 0,
      platform_fee INTEGER NOT NULL DEFAULT 0,
      net_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'PROCESSING',
      message TEXT,
      failure_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      settled_at TEXT
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      id TEXT PRIMARY KEY,
      fapshi_collection_fee_pct REAL NOT NULL DEFAULT 3.0,
      song_platform_profit_pct REAL NOT NULL DEFAULT 7.0,
      beat_platform_profit_pct REAL NOT NULL DEFAULT 12.0,
      fapshi_payout_fee_pct REAL NOT NULL DEFAULT 0.0,
      mtn_momo_fee_pct REAL NOT NULL DEFAULT 1.5,
      orange_momo_fee_pct REAL NOT NULL DEFAULT 1.5,
      platform_payout_fee_pct REAL NOT NULL DEFAULT 0.0,
      min_payout_xaf INTEGER NOT NULL DEFAULT 500,
      max_payout_xaf INTEGER NOT NULL DEFAULT 500000,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_deliveries (
      id TEXT PRIMARY KEY,
      transaction_id TEXT NOT NULL,
      recipient_email TEXT NOT NULL,
      item_title TEXT NOT NULL,
      status TEXT NOT NULL,
      download_links TEXT NOT NULL,
      receipt_url TEXT NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS media_blobs (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      sha256 TEXT NOT NULL,
      data BLOB NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_likes (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      buyer_token TEXT NOT NULL,
      track_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(buyer_token, track_id)
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      promoter_id TEXT NOT NULL,
      promoter_name TEXT NOT NULL,
      title TEXT NOT NULL,
      lineup TEXT NOT NULL,
      venue TEXT NOT NULL,
      city TEXT NOT NULL,
      event_date TEXT NOT NULL,
      doors_time TEXT NOT NULL DEFAULT '19:00',
      genre_label TEXT NOT NULL DEFAULT 'Live Concert',
      description TEXT NOT NULL DEFAULT '',
      cover TEXT,
      cover_blob_id TEXT,
      tiers TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY,
      ticket_code TEXT UNIQUE NOT NULL,
      event_id TEXT NOT NULL,
      transaction_id TEXT NOT NULL,
      buyer_token TEXT NOT NULL,
      user_id TEXT,
      buyer_name TEXT NOT NULL,
      buyer_email TEXT,
      buyer_phone TEXT,
      tier_id TEXT NOT NULL,
      tier_name TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price INTEGER NOT NULL,
      total_amount INTEGER NOT NULL,
      checked_in INTEGER NOT NULL DEFAULT 0,
      checked_in_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS mix_orders (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      buyer_token TEXT NOT NULL,
      artist_name TEXT NOT NULL,
      artist_email TEXT,
      track_title TEXT NOT NULL,
      genre TEXT NOT NULL DEFAULT 'Afropop',
      bpm INTEGER NOT NULL DEFAULT 110,
      service_tier TEXT NOT NULL DEFAULT 'two_track_mix',
      amount_xaf INTEGER NOT NULL DEFAULT 25000,
      transaction_id TEXT,
      payment_status TEXT NOT NULL DEFAULT 'UNPAID',
      order_status TEXT NOT NULL DEFAULT 'submitted',
      reference_url TEXT,
      notes TEXT,
      stems_blob_id TEXT,
      stems_filename TEXT,
      stems_size_bytes INTEGER,
      mastered_blob_id TEXT,
      mastered_filename TEXT,
      engineer_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_fapshi ON transactions(fapshi_trans_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_buyer ON transactions(buyer_token);
    CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
    CREATE INDEX IF NOT EXISTS idx_entitlements_buyer ON entitlements(buyer_token);
    CREATE INDEX IF NOT EXISTS idx_entitlements_user ON entitlements(user_id);
    CREATE INDEX IF NOT EXISTS idx_payouts_artist ON payouts(artist_id);
    CREATE INDEX IF NOT EXISTS idx_email_deliveries_tx ON email_deliveries(transaction_id);
    CREATE INDEX IF NOT EXISTS idx_media_blobs_kind ON media_blobs(kind);
    CREATE INDEX IF NOT EXISTS idx_user_likes_buyer ON user_likes(buyer_token);
    CREATE INDEX IF NOT EXISTS idx_events_promoter ON events(promoter_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_event ON tickets(event_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_buyer ON tickets(buyer_token);
    CREATE INDEX IF NOT EXISTS idx_tickets_code ON tickets(ticket_code);
    CREATE INDEX IF NOT EXISTS idx_mix_orders_user ON mix_orders(user_id);
    CREATE INDEX IF NOT EXISTS idx_mix_orders_buyer ON mix_orders(buyer_token);
  `);

  // Safe migrations for existing databases
  ensureColumn('users', 'is_admin', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('users', 'account_tier', "TEXT NOT NULL DEFAULT 'free'");
  ensureColumn('users', 'tier_expires_at', 'TEXT');
  ensureColumn('transactions', 'fapshi_fee', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('payouts', 'fapshi_fee', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('payouts', 'momo_fee', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('payouts', 'platform_fee', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('payouts', 'net_amount', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('tracks', 'audio_blob_id', 'TEXT');
  ensureColumn('tracks', 'cover_blob_id', 'TEXT');
  ensureColumn('tracks', 'ownership_status', "TEXT NOT NULL DEFAULT 'verified'");
  ensureColumn('tracks', 'isrc_code', 'TEXT');
  ensureColumn('tracks', 'rights_holder_name', 'TEXT');
  ensureColumn('tracks', 'proof_type', 'TEXT');
  ensureColumn('tracks', 'proof_blob_id', 'TEXT');
  ensureColumn('tracks', 'proof_document_url', 'TEXT');
  ensureColumn('tracks', 'audio_sha256', 'TEXT');
  ensureColumn('tracks', 'verified_at', 'TEXT');
  ensureColumn('tracks', 'rejection_reason', 'TEXT');
  ensureColumn('tracks', 'voice_tag_position', "TEXT NOT NULL DEFAULT 'start'");
  ensureColumn('platform_settings', 'ticket_platform_profit_pct', 'REAL NOT NULL DEFAULT 8.0');
  ensureColumn('platform_settings', 'voice_tag_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('platform_settings', 'voice_tag_default_position', "TEXT NOT NULL DEFAULT 'start'");
  ensureColumn('platform_settings', 'voice_tag_blob_id', 'TEXT');

  // Backfill net_amount on legacy seeded payouts
  db.exec(`
    UPDATE payouts
    SET momo_fee = CAST(ROUND(amount * 0.015) AS INTEGER),
        net_amount = amount - CAST(ROUND(amount * 0.015) AS INTEGER)
    WHERE net_amount = 0 AND amount > 0
  `);

  seedInitialData();
}

function seedInitialData(): void {
  // 1. Default fee configuration
  db.prepare(`
    INSERT OR IGNORE INTO platform_settings (
      id, fapshi_collection_fee_pct, song_platform_profit_pct, beat_platform_profit_pct,
      fapshi_payout_fee_pct, mtn_momo_fee_pct, orange_momo_fee_pct,
      platform_payout_fee_pct, min_payout_xaf, max_payout_xaf
    ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    DEFAULT_FEE_CONFIG.fapshiCollectionFeePct,
    DEFAULT_FEE_CONFIG.songPlatformProfitPct,
    DEFAULT_FEE_CONFIG.beatPlatformProfitPct,
    DEFAULT_FEE_CONFIG.fapshiPayoutFeePct,
    DEFAULT_FEE_CONFIG.mtnMomoFeePct,
    DEFAULT_FEE_CONFIG.orangeMomoFeePct,
    DEFAULT_FEE_CONFIG.platformPayoutFeePct,
    DEFAULT_FEE_CONFIG.minPayoutXaf,
    DEFAULT_FEE_CONFIG.maxPayoutXaf
  );

  // 2. Ensure Platform Admin user exists
  const adminHash = hashPassword('admin2026');
  db.prepare(`
    INSERT OR IGNORE INTO users (
      id, email, password_hash, name, role, is_admin, city, genre_label, bio,
      initials, momo_phone, momo_network, verified_momo, wallet_balance
    ) VALUES (
      'admin', 'admin@lungobay.cm', ?, 'Lungobay Admin', 'listener', 1,
      'Douala', 'Platform Operations', 'Lungobay platform administrator managing fees, artists, and Fapshi payouts.',
      'LA', '670000000', 'mtn', 1, 0
    )
  `).run(adminHash);

  // 3. Ensure all seeded Artists & Producers exist (including Kezzy West & Chaze Black Hero!)
  const demoHash = hashPassword('lungobay2026');
  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (
      id, email, password_hash, name, role, is_admin, city, genre_label, bio, avatar,
      initials, momo_phone, momo_network, verified_momo, monthly_streams,
      releases_count, wallet_balance, direct_sales_count, direct_sales_revenue
    ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const roleMap: Record<ArtistProfile['role'], string> = {
    Artist: 'artist',
    Producer: 'producer',
    'Artist & Producer': 'artist_producer',
  };

  for (const artist of INITIAL_ARTISTS) {
    const email =
      artist.id === 'kezzy-west'
        ? 'kezzywest@lungobay.cm'
        : artist.id === 'chaze-black-hero'
          ? 'chazeblackhero@lungobay.cm'
          : `${artist.id}@lungobay.cm`;
    const isLocko = artist.id === 'locko';
    const isKezzy = artist.id === 'kezzy-west';
    const isChaze = artist.id === 'chaze-black-hero';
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
      isLocko ? INITIAL_WALLET_BALANCE : isKezzy ? 312000 : isChaze ? 148500 : 85000,
      isLocko ? INITIAL_ARTIST_DIRECT_SALES : isKezzy ? 474 : isChaze ? 401 : 62,
      isLocko ? INITIAL_ARTIST_DIRECT_REVENUE : isKezzy ? 1260750 : isChaze ? 180450 : 145000
    );
  }

  // Seed showcase account tiers on seeded artists (only if still default 'free')
  db.exec(`
    UPDATE users SET account_tier = 'gold'
    WHERE id IN ('locko', 'kezzy-west', 'manu-dibango', 'mr-leo', 'daphne', 'jovi', 'admin') AND account_tier = 'free';
    UPDATE users SET account_tier = 'featured'
    WHERE id IN ('chaze-black-hero', 'charlotte-dipanda', 'salatiel', 'tenor', 'magasco', 'rinyu', 'cysoul', 'krys-m') AND account_tier = 'free';
  `);

  // 4. Featured EP
  db.prepare(`
    INSERT OR IGNORE INTO eps (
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

  // 5. Ensure all catalog tracks & beats exist (including Kezzy West & Chaze Black Hero!)
  const insertTrack = db.prepare(`
    INSERT OR IGNORE INTO tracks (
      id, kind, title, artist, artist_id, city, genre, genre_label, album,
      year, itunes_query, cover, cover_accent, audio_url, duration, duration_sec,
      price, beat_prices, musical_key, streams, buys, earnings, ep_id,
      track_number, featured_in_fresh, bpm, key_freq, mood,
      ownership_status, isrc_code, rights_holder_name, proof_type, verified_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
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
      tr.mood,
      tr.ownershipStatus || 'verified',
      tr.isrcCode ?? `CM-LB1-26-${tr.id.slice(0, 6).toUpperCase()}`,
      tr.rightsHolderName ?? tr.artist,
      tr.proofType ?? 'sonacam_cert'
    );
  }

  // Backfill ownership metadata on any pre-existing seeded tracks (e.g. Kezzy West & Chaze Black Hero)
  const backfillOwnership = db.prepare(`
    UPDATE tracks
    SET isrc_code = COALESCE(isrc_code, ?),
        rights_holder_name = COALESCE(rights_holder_name, ?),
        proof_type = COALESCE(proof_type, ?),
        verified_at = COALESCE(verified_at, datetime('now'))
    WHERE id = ?
  `);
  for (const tr of INITIAL_TRACKS) {
    backfillOwnership.run(
      tr.isrcCode ?? `CM-LB1-26-${tr.id.replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase()}`,
      tr.rightsHolderName ?? tr.artist,
      tr.proofType ?? 'sonacam_cert',
      tr.id
    );
  }

  // Ensure Kezzy West & Chaze Black Hero accounts have complete SQLite-backed covers, avatars, and payout history
  ensureFeaturedCreatorMedia('kezzy-west', 'Kezzy Westbeatz', 'afro_luxury', 'Buea');
  ensureFeaturedCreatorMedia('chaze-black-hero', 'Chaze Black Hero', 'bamenda_trap', 'Bamenda');

  // Seed dedicated Show Promoter account & 5 Live Cameroon Concerts
  seedPromoterAndEvents(demoHash);

  // 6. Initial Payouts (Locko + Kezzy West + Chaze Black Hero)
  const insertSeedPayout = db.prepare(`
    INSERT OR IGNORE INTO payouts (
      id, external_id, fapshi_trans_id, artist_id, network, phone, masked_number,
      amount, fapshi_fee, momo_fee, platform_fee, net_amount, status, message, created_at, settled_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of INITIAL_PAYOUTS) {
    insertSeedPayout.run(
      p.id,
      `seed-${p.id}`,
      `FAP-SEED-${p.id.toUpperCase()}`,
      'locko',
      p.network,
      p.network === 'mtn' ? '670000000' : '690000000',
      p.maskedNumber,
      p.amount,
      p.fapshiFee,
      p.momoFee,
      p.platformFee,
      p.netAmount,
      'SUCCESSFUL',
      'Lungobay artist royalty settlement',
      new Date(Date.now() - 86400_000 * 3).toISOString(),
      new Date(Date.now() - 86400_000 * 3).toISOString()
    );
  }

  const creatorSeedPayouts = [
    {
      id: 'pay_seed_kezzy_1',
      artistId: 'kezzy-west',
      network: 'mtn',
      phone: '670000000',
      masked: '670 *** 000',
      amount: 120000,
      daysAgo: 4,
      msg: 'Kezzy Westbeatz beat licensing & song royalties',
    },
    {
      id: 'pay_seed_kezzy_2',
      artistId: 'kezzy-west',
      network: 'mtn',
      phone: '670000000',
      masked: '670 *** 000',
      amount: 75000,
      daysAgo: 11,
      msg: 'Kezzy Westbeatz weekly Fapshi MoMo payout',
    },
    {
      id: 'pay_seed_chaze_1',
      artistId: 'chaze-black-hero',
      network: 'mtn',
      phone: '670000000',
      masked: '670 *** 000',
      amount: 65000,
      daysAgo: 5,
      msg: 'Chaze Black Hero direct song sales settlement',
    },
  ];
  for (const cp of creatorSeedPayouts) {
    const momoFee = Math.round(cp.amount * 0.015);
    const ts = new Date(Date.now() - 86400_000 * cp.daysAgo).toISOString();
    insertSeedPayout.run(
      cp.id,
      `seed-${cp.id}`,
      `FAP-${cp.id.toUpperCase()}`,
      cp.artistId,
      cp.network,
      cp.phone,
      cp.masked,
      cp.amount,
      0,
      momoFee,
      0,
      cp.amount - momoFee,
      'SUCCESSFUL',
      cp.msg,
      ts,
      ts
    );
  }
}

function ensureFeaturedCreatorMedia(
  artistId: string,
  artistDisplay: string,
  style: 'afro_luxury' | 'bamenda_trap',
  city: string
): void {
  const tracksNeedingCover = db
    .prepare(
      `SELECT id, title, artist, genre_label, city, cover, cover_blob_id
       FROM tracks
       WHERE artist_id = ? AND (cover_blob_id IS NULL OR cover IS NULL OR cover LIKE '/src/%')`
    )
    .all(artistId) as unknown as Array<{
    id: string;
    title: string;
    artist: string;
    genre_label: string;
    city: string;
    cover: string | null;
    cover_blob_id: string | null;
  }>;

  let firstCoverUrl: string | null = null;
  for (let i = 0; i < tracksNeedingCover.length; i++) {
    const tr = tracksNeedingCover[i];
    const seed =
      tr.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 17) + (i + 1) * 997;
    const svgBuf = buildStudioCoverSvg(
      {
        title: tr.title,
        artist: tr.artist || artistDisplay,
        genre: tr.genre_label,
        city: tr.city || city,
        style,
        includeText: true,
      },
      style,
      Math.abs(seed)
    );
    const saved = saveMediaBlob({
      kind: 'cover',
      filename: `${tr.id}-studio-cover.svg`,
      mimeType: 'image/svg+xml',
      buffer: svgBuf,
    });
    const url = `/api/media/${saved.id}`;
    if (!firstCoverUrl) firstCoverUrl = url;
    db.prepare('UPDATE tracks SET cover_blob_id = ?, cover = ? WHERE id = ?').run(
      saved.id,
      url,
      tr.id
    );
  }

  // Also ensure the artist's profile avatar points to a real SQLite /api/media/ blob (not a dev /src/ path)
  const userRow = db
    .prepare('SELECT avatar FROM users WHERE id = ?')
    .get(artistId) as { avatar: string | null } | undefined;
  if (userRow && (!userRow.avatar || userRow.avatar.startsWith('/src/'))) {
    const existingTrackCover = db
      .prepare("SELECT cover FROM tracks WHERE artist_id = ? AND cover LIKE '/api/media/%' LIMIT 1")
      .get(artistId) as { cover: string } | undefined;
    const avatarUrl = existingTrackCover?.cover || firstCoverUrl;
    if (avatarUrl) {
      db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(avatarUrl, artistId);
    }
  }
}

function seedPromoterAndEvents(demoHash: string): void {
  // 1. Seed a verified Cameroon Show Promoter account
  db.prepare(`
    INSERT OR IGNORE INTO users (
      id, email, password_hash, name, role, is_admin, account_tier, city, genre_label, bio,
      initials, momo_phone, momo_network, verified_momo, monthly_streams,
      releases_count, wallet_balance, direct_sales_count, direct_sales_revenue
    ) VALUES (
      'douala-live-events', 'promoter@lungobay.cm', ?, 'Douala Live Events', 'promoter', 0, 'gold',
      'Douala', 'Live Concerts & Festivals',
      'Official Cameroonian live show promoter hosting concerts across Douala, Yaoundé, Buea, Bamenda & Kribi with instant Fapshi MoMo e-tickets.',
      'DL', '670000000', 'mtn', 1, 0, 5, 425000, 184, 1850000
    )
  `).run(demoHash);

  const seededEvents: Array<{
    id: string;
    promoterId: string;
    promoterName: string;
    title: string;
    lineup: string;
    venue: string;
    city: string;
    eventDate: string;
    doorsTime: string;
    genreLabel: string;
    description: string;
    style: 'afro_luxury' | 'douala_neon' | 'makossa_vinyl' | 'bamenda_trap' | 'abstract_wave';
    featured: number;
    tiers: EventTicketTier[];
  }> = [
    {
      id: 'evt-sawa-nights-douala',
      promoterId: 'douala-live-events',
      promoterName: 'Douala Live Events',
      title: 'Sawa Nights Live: Locko, Daphne & Mr Leo',
      lineup: 'Locko · Daphne · Mr Leo · DJ Karl',
      venue: 'CanalOlympia Bessengue',
      city: 'Douala',
      eventDate: '2027-01-16',
      doorsTime: '19:30',
      genreLabel: 'Afropop & Makossa Live',
      description:
        'An unforgettable live band experience in the heart of Douala featuring Locko, Daphne, and Mr Leo performing their biggest hits back-to-back.',
      style: 'afro_luxury',
      featured: 1,
      tiers: [
        { id: 'regular', name: 'Regular Standing', price: 5000, capacity: 400, sold: 142, perks: 'Main arena access + digital QR pass' },
        { id: 'vip', name: 'VIP Front Stage', price: 15000, capacity: 120, sold: 48, perks: 'Front-row pit, fast-track gate & welcome drink' },
        { id: 'table', name: 'VVIP Lounge Table (4 Pax)', price: 75000, capacity: 20, sold: 6, perks: 'Reserved lounge table for 4 + bottle service & artist meet' },
      ],
    },
    {
      id: 'evt-bamenda-hiphop-fest',
      promoterId: 'kezzy-west',
      promoterName: 'Kezzy Westbeatz × Bamenda Live',
      title: 'Bamenda Hip-Hop & Afrobeats Fest: Chaze Black Hero & Kezzy West',
      lineup: 'Chaze Black Hero · Kezzy West · Jovi · Magasco',
      venue: 'Ayaba Hotel Grounds',
      city: 'Bamenda',
      eventDate: '2027-01-23',
      doorsTime: '18:00',
      genreLabel: 'Hip-Hop / Rap & Afrobeats',
      description:
        'Bamenda stands up! Live performances of "Freedom", "Ceaser", "Book of Micah", and exclusive live beat showcases by Kezzy Westbeatz.',
      style: 'bamenda_trap',
      featured: 1,
      tiers: [
        { id: 'regular', name: 'General Access', price: 3000, capacity: 500, sold: 186, perks: 'Full festival grounds access' },
        { id: 'vip', name: 'VIP Backstage Zone', price: 10000, capacity: 100, sold: 39, perks: 'VIP deck view + meet Chaze & Kezzy West' },
        { id: 'table', name: 'Gold Crew Table (5 Pax)', price: 50000, capacity: 15, sold: 4, perks: '5 VIP passes + private booth & drinks' },
      ],
    },
    {
      id: 'evt-yaounde-mega-concert',
      promoterId: 'douala-live-events',
      promoterName: 'Douala Live Events',
      title: 'Yaoundé Urban Mega Show: Tenor, Krys M & Salatiel',
      lineup: 'Tenor · Krys M · Salatiel · Lady Ponce',
      venue: 'Palais des Sports de Yaoundé',
      city: 'Yaoundé',
      eventDate: '2027-02-06',
      doorsTime: '19:00',
      genreLabel: 'Mbole, Bikutsi & Afropop',
      description:
        'Cameroon’s biggest indoor arena celebration uniting Yaoundé’s Bikutsi, Mbole, and Afropop superstars on one 360-degree stage.',
      style: 'douala_neon',
      featured: 1,
      tiers: [
        { id: 'regular', name: 'Tribune Standard', price: 5000, capacity: 800, sold: 274, perks: 'Seated arena access + instant e-ticket' },
        { id: 'vip', name: 'Golden Circle VIP', price: 20000, capacity: 180, sold: 62, perks: 'Golden circle floor + express MoMo gate' },
        { id: 'table', name: 'Royal Box (6 Pax)', price: 100000, capacity: 12, sold: 3, perks: 'Private panoramic box for 6 + refreshments' },
      ],
    },
    {
      id: 'evt-buea-mountain-wave',
      promoterId: 'kezzy-west',
      promoterName: 'Kezzy Westbeatz Live',
      title: 'Buea Mountain Wave: Kezzy West, Rinyu & Tzy Panchak',
      lineup: 'Kezzy West · Rinyu · Tzy Panchak · Blanche Bailly',
      venue: 'Molyko Omnisport Arena',
      city: 'Buea',
      eventDate: '2027-02-14',
      doorsTime: '18:30',
      genreLabel: 'Afrosounds & Valentine Live',
      description:
        'A special Valentine’s live night at the foot of Mount Cameroon with live vocals from Rinyu, Kezzy West, and Tzy Panchak.',
      style: 'abstract_wave',
      featured: 0,
      tiers: [
        { id: 'regular', name: 'Regular Entry', price: 4000, capacity: 350, sold: 95, perks: 'General floor entry' },
        { id: 'vip', name: 'Couples VIP Pass (2 Pax)', price: 15000, capacity: 80, sold: 28, perks: 'Entry for 2 + VIP seating & roses' },
      ],
    },
    {
      id: 'evt-kribi-makossa-sunset',
      promoterId: 'douala-live-events',
      promoterName: 'Douala Live Events',
      title: 'Kribi Beach Makossa Sunset: Charlotte Dipanda & Cysoul',
      lineup: 'Charlotte Dipanda · Cysoul · Petit Pays',
      venue: 'Tara Plage Ocean Stage',
      city: 'Kribi',
      eventDate: '2027-02-27',
      doorsTime: '17:00',
      genreLabel: 'Acoustic Makossa & Afro-Soul',
      description:
        'Open-air sunset concert on the golden sands of Kribi featuring live acoustic bands and classic Cameroonian Makossa melodies.',
      style: 'makossa_vinyl',
      featured: 0,
      tiers: [
        { id: 'regular', name: 'Beachfront Access', price: 7500, capacity: 300, sold: 112, perks: 'Open-air ocean stage access' },
        { id: 'vip', name: 'Cabana Lounge VIP', price: 25000, capacity: 60, sold: 24, perks: 'Shaded beach cabana + grilled fish & drink' },
      ],
    },
  ];

  const insertEvent = db.prepare(`
    INSERT OR IGNORE INTO events (
      id, promoter_id, promoter_name, title, lineup, venue, city, event_date, doors_time,
      genre_label, description, cover, cover_blob_id, tiers, status, featured
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)
  `);

  for (let i = 0; i < seededEvents.length; i++) {
    const ev = seededEvents[i];
    const exists = db.prepare('SELECT id FROM events WHERE id = ?').get(ev.id) as
      | { id: string }
      | undefined;
    if (exists) continue;
    const posterSvg = buildStudioCoverSvg(
      {
        title: ev.title.split(':')[0],
        artist: ev.lineup.split('·')[0].trim(),
        genre: ev.genreLabel,
        city: ev.city,
        style: ev.style,
        includeText: true,
      },
      ev.style,
      7001 + i * 313
    );
    const saved = saveMediaBlob({
      kind: 'cover',
      filename: `${ev.id}-poster.svg`,
      mimeType: 'image/svg+xml',
      buffer: posterSvg,
    });
    insertEvent.run(
      ev.id,
      ev.promoterId,
      ev.promoterName,
      ev.title,
      ev.lineup,
      ev.venue,
      ev.city,
      ev.eventDate,
      ev.doorsTime,
      ev.genreLabel,
      ev.description,
      `/api/media/${saved.id}`,
      saved.id,
      JSON.stringify(ev.tiers),
      ev.featured
    );
  }
}

export function getPlatformFeeConfig(): PlatformFeeConfig {
  const row = db.prepare("SELECT * FROM platform_settings WHERE id = 'default'").get() as unknown as
    | {
        fapshi_collection_fee_pct: number;
        song_platform_profit_pct: number;
        beat_platform_profit_pct: number;
        ticket_platform_profit_pct?: number;
        fapshi_payout_fee_pct: number;
        mtn_momo_fee_pct: number;
        orange_momo_fee_pct: number;
        platform_payout_fee_pct: number;
        min_payout_xaf: number;
        max_payout_xaf: number;
      }
    | undefined;

  if (!row) return DEFAULT_FEE_CONFIG;
  return {
    fapshiCollectionFeePct: Number(row.fapshi_collection_fee_pct),
    songPlatformProfitPct: Number(row.song_platform_profit_pct),
    beatPlatformProfitPct: Number(row.beat_platform_profit_pct),
    ticketPlatformProfitPct: Number(row.ticket_platform_profit_pct ?? 8.0),
    fapshiPayoutFeePct: Number(row.fapshi_payout_fee_pct),
    mtnMomoFeePct: Number(row.mtn_momo_fee_pct),
    orangeMomoFeePct: Number(row.orange_momo_fee_pct),
    platformPayoutFeePct: Number(row.platform_payout_fee_pct),
    minPayoutXaf: Number(row.min_payout_xaf),
    maxPayoutXaf: Number(row.max_payout_xaf),
  };
}

export function updatePlatformFeeConfig(patch: Partial<PlatformFeeConfig>): PlatformFeeConfig {
  const cur = getPlatformFeeConfig();
  const clampPct = (v: unknown, fallback: number, max = 50) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(max, Number(n.toFixed(2)))) : fallback;
  };
  const next: PlatformFeeConfig = {
    fapshiCollectionFeePct: clampPct(patch.fapshiCollectionFeePct, cur.fapshiCollectionFeePct, 25),
    songPlatformProfitPct: clampPct(patch.songPlatformProfitPct, cur.songPlatformProfitPct, 50),
    beatPlatformProfitPct: clampPct(patch.beatPlatformProfitPct, cur.beatPlatformProfitPct, 50),
    ticketPlatformProfitPct: clampPct(patch.ticketPlatformProfitPct, cur.ticketPlatformProfitPct, 50),
    fapshiPayoutFeePct: clampPct(patch.fapshiPayoutFeePct, cur.fapshiPayoutFeePct, 20),
    mtnMomoFeePct: clampPct(patch.mtnMomoFeePct, cur.mtnMomoFeePct, 20),
    orangeMomoFeePct: clampPct(patch.orangeMomoFeePct, cur.orangeMomoFeePct, 20),
    platformPayoutFeePct: clampPct(patch.platformPayoutFeePct, cur.platformPayoutFeePct, 20),
    minPayoutXaf: Math.max(
      100,
      Math.min(500000, Math.round(Number(patch.minPayoutXaf ?? cur.minPayoutXaf) || cur.minPayoutXaf))
    ),
    maxPayoutXaf: Math.max(
      100,
      Math.min(500000, Math.round(Number(patch.maxPayoutXaf ?? cur.maxPayoutXaf) || cur.maxPayoutXaf))
    ),
  };

  db.prepare(`
    UPDATE platform_settings
    SET fapshi_collection_fee_pct = ?,
        song_platform_profit_pct = ?,
        beat_platform_profit_pct = ?,
        ticket_platform_profit_pct = ?,
        fapshi_payout_fee_pct = ?,
        mtn_momo_fee_pct = ?,
        orange_momo_fee_pct = ?,
        platform_payout_fee_pct = ?,
        min_payout_xaf = ?,
        max_payout_xaf = ?,
        updated_at = datetime('now')
    WHERE id = 'default'
  `).run(
    next.fapshiCollectionFeePct,
    next.songPlatformProfitPct,
    next.beatPlatformProfitPct,
    next.ticketPlatformProfitPct,
    next.fapshiPayoutFeePct,
    next.mtnMomoFeePct,
    next.orangeMomoFeePct,
    next.platformPayoutFeePct,
    next.minPayoutXaf,
    next.maxPayoutXaf
  );

  return next;
}

export function getVoiceTagConfig(): VoiceTagConfig & { blobId: string | null } {
  const row = db
    .prepare(
      "SELECT voice_tag_enabled, voice_tag_default_position, voice_tag_blob_id FROM platform_settings WHERE id = 'default'"
    )
    .get() as
    | {
        voice_tag_enabled?: number;
        voice_tag_default_position?: string;
        voice_tag_blob_id?: string | null;
      }
    | undefined;

  const rawPos = row?.voice_tag_default_position;
  const defaultPosition: VoiceTagPosition =
    rawPos === 'end' || rawPos === 'both' ? rawPos : 'start';
  const blobId = row?.voice_tag_blob_id ?? null;
  let tagFilename: string | undefined;
  if (blobId) {
    const meta = db.prepare('SELECT filename FROM media_blobs WHERE id = ?').get(blobId) as
      | { filename: string }
      | undefined;
    tagFilename = meta?.filename;
  }

  return {
    enabled: row?.voice_tag_enabled !== 0,
    defaultPosition,
    customTagUploaded: Boolean(blobId && tagFilename),
    tagUrl: `/api/platform/voice-tag.wav${blobId ? `?v=${encodeURIComponent(blobId)}` : ''}`,
    tagFilename: tagFilename || 'lungobay-voice-tag.wav (Built-In Studio Tag)',
    blobId: blobId && tagFilename ? blobId : null,
  };
}

export function updateVoiceTagConfig(patch: {
  enabled?: boolean;
  defaultPosition?: VoiceTagPosition;
  blobId?: string | null;
}): VoiceTagConfig & { blobId: string | null } {
  const cur = getVoiceTagConfig();
  const nextEnabled = typeof patch.enabled === 'boolean' ? patch.enabled : cur.enabled;
  const nextPos: VoiceTagPosition =
    patch.defaultPosition === 'start' ||
    patch.defaultPosition === 'end' ||
    patch.defaultPosition === 'both'
      ? patch.defaultPosition
      : cur.defaultPosition;
  const nextBlobId = patch.blobId !== undefined ? patch.blobId : cur.blobId;

  db.prepare(`
    UPDATE platform_settings
    SET voice_tag_enabled = ?,
        voice_tag_default_position = ?,
        voice_tag_blob_id = ?,
        updated_at = datetime('now')
    WHERE id = 'default'
  `).run(nextEnabled ? 1 : 0, nextPos, nextBlobId);

  return getVoiceTagConfig();
}

export interface DbUserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: string;
  is_admin: number;
  account_tier: string;
  tier_expires_at: string | null;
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
  audio_blob_id: string | null;
  cover_blob_id: string | null;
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
  ownership_status: string;
  isrc_code: string | null;
  rights_holder_name: string | null;
  proof_type: string | null;
  proof_blob_id: string | null;
  proof_document_url: string | null;
  audio_sha256: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  voice_tag_position: string | null;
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
  fapshi_fee: number;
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
  artist_name?: string;
  network: string;
  phone: string;
  masked_number: string;
  amount: number;
  fapshi_fee: number;
  momo_fee: number;
  platform_fee: number;
  net_amount: number;
  status: string;
  message: string | null;
  failure_reason: string | null;
  created_at: string;
  settled_at: string | null;
}

export interface DbEmailDeliveryRow {
  id: string;
  transaction_id: string;
  recipient_email: string;
  item_title: string;
  status: string;
  download_links: string;
  receipt_url: string;
  error_message: string | null;
  created_at: string;
}

export interface DbMediaBlobRow {
  id: string;
  kind: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  data: Uint8Array;
  created_at: string;
}

export interface DbEventRow {
  id: string;
  promoter_id: string;
  promoter_name: string;
  title: string;
  lineup: string;
  venue: string;
  city: string;
  event_date: string;
  doors_time: string;
  genre_label: string;
  description: string;
  cover: string | null;
  cover_blob_id: string | null;
  tiers: string;
  status: string;
  featured: number;
  created_at: string;
}

export interface DbTicketRow {
  id: string;
  ticket_code: string;
  event_id: string;
  transaction_id: string;
  buyer_token: string;
  user_id: string | null;
  buyer_name: string;
  buyer_email: string | null;
  buyer_phone: string | null;
  tier_id: string;
  tier_name: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
  checked_in: number;
  checked_in_at: string | null;
  created_at: string;
}

export interface DbMixOrderRow {
  id: string;
  user_id: string | null;
  buyer_token: string;
  artist_name: string;
  artist_email: string | null;
  track_title: string;
  genre: string;
  bpm: number;
  service_tier: string;
  amount_xaf: number;
  transaction_id: string | null;
  payment_status: string;
  order_status: string;
  reference_url: string | null;
  notes: string | null;
  stems_blob_id: string | null;
  stems_filename: string | null;
  stems_size_bytes: number | null;
  mastered_blob_id: string | null;
  mastered_filename: string | null;
  engineer_notes: string | null;
  created_at: string;
  updated_at: string;
}

const MIX_TIER_LABELS: Record<MixServiceTier, string> = {
  master_only: 'Pro Stereo Mastering',
  two_track_mix: '2-Track Vocal Mix & Master',
  full_stem_mix: 'Full Multi-Track Stem Mix & Master',
};

export function mapMixOrderRow(row: DbMixOrderRow): MixMasterOrder {
  const tier: MixServiceTier =
    row.service_tier === 'master_only' || row.service_tier === 'full_stem_mix'
      ? row.service_tier
      : 'two_track_mix';
  const status: MixOrderStatus =
    row.order_status === 'in_progress' || row.order_status === 'mastered_ready'
      ? row.order_status
      : 'submitted';
  return {
    id: row.id,
    userId: row.user_id ?? undefined,
    artistName: row.artist_name,
    artistEmail: row.artist_email ?? undefined,
    trackTitle: row.track_title,
    genre: row.genre,
    bpm: row.bpm,
    serviceTier: tier,
    serviceLabel: MIX_TIER_LABELS[tier],
    amountXaf: row.amount_xaf,
    paymentStatus: row.payment_status === 'PAID' ? 'PAID' : 'UNPAID',
    orderStatus: status,
    referenceUrl: row.reference_url ?? undefined,
    notes: row.notes ?? undefined,
    stemsFilename: row.stems_filename ?? undefined,
    stemsSizeBytes: row.stems_size_bytes ?? undefined,
    hasStems: Boolean(row.stems_blob_id),
    masteredFilename: row.mastered_filename ?? undefined,
    hasMasteredFile: Boolean(row.mastered_blob_id),
    engineerNotes: row.engineer_notes ?? undefined,
    createdAt: formatShortDate(row.created_at),
  };
}

export function mapEventRow(row: DbEventRow): ShowEvent {
  const tiers = JSON.parse(row.tiers) as EventTicketTier[];
  const totalSold = tiers.reduce((s, t) => s + (t.sold || 0), 0);
  const totalCapacity = tiers.reduce((s, t) => s + (t.capacity || 0), 0);
  const minPrice = tiers.length > 0 ? Math.min(...tiers.map((t) => t.price)) : 0;
  return {
    id: row.id,
    promoterId: row.promoter_id,
    promoterName: row.promoter_name,
    title: row.title,
    lineup: row.lineup,
    venue: row.venue,
    city: row.city,
    eventDate: row.event_date,
    doorsTime: row.doors_time,
    genreLabel: row.genre_label,
    description: row.description,
    cover: row.cover ?? undefined,
    tiers,
    status: (row.status as ShowEvent['status']) || 'published',
    featured: row.featured === 1,
    totalSold,
    totalCapacity,
    minPrice,
  };
}

export function mapTicketRow(row: DbTicketRow, event?: DbEventRow | null): EventTicketPass {
  return {
    id: row.id,
    ticketCode: row.ticket_code,
    eventId: row.event_id,
    eventTitle: event?.title || 'Lungobay Live Show',
    eventVenue: event?.venue || 'Cameroon Arena',
    eventCity: event?.city || 'Douala',
    eventDate: event?.event_date || '',
    doorsTime: event?.doors_time || '19:00',
    eventCover: event?.cover ?? undefined,
    transactionId: row.transaction_id,
    buyerName: row.buyer_name,
    buyerEmail: row.buyer_email ?? undefined,
    buyerPhone: row.buyer_phone ?? undefined,
    tierId: row.tier_id,
    tierName: row.tier_name,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    totalAmount: row.total_amount,
    checkedIn: row.checked_in === 1,
    checkedInAt: row.checked_in_at ?? undefined,
    createdAt: formatShortDate(row.created_at),
  };
}

export function saveMediaBlob(params: {
  kind: 'audio' | 'cover' | 'proof';
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): { id: string; sha256: string } {
  const id = `blob_${params.kind}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');
  db.prepare(`
    INSERT INTO media_blobs (id, kind, filename, mime_type, size_bytes, sha256, data)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.kind,
    params.filename,
    params.mimeType,
    params.buffer.length,
    sha256,
    new Uint8Array(params.buffer)
  );
  return { id, sha256 };
}

export function findTrackByAudioSha256(sha256: string, excludeTrackId?: string): DbTrackRow | undefined {
  if (excludeTrackId) {
    return db
      .prepare('SELECT * FROM tracks WHERE audio_sha256 = ? AND id != ? LIMIT 1')
      .get(sha256, excludeTrackId) as unknown as DbTrackRow | undefined;
  }
  return db
    .prepare('SELECT * FROM tracks WHERE audio_sha256 = ? LIMIT 1')
    .get(sha256) as unknown as DbTrackRow | undefined;
}

export function getMediaBlob(id: string): DbMediaBlobRow | undefined {
  return db.prepare('SELECT * FROM media_blobs WHERE id = ?').get(id) as unknown as
    | DbMediaBlobRow
    | undefined;
}

export function createHotDatabaseBackup(): { filename: string; path: string; sizeBytes: number } {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `lungobay-backup-${stamp}.db`;
  const dest = path.join(BACKUPS_DIR, filename);
  const escaped = dest.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);
  const stat = fs.statSync(dest);
  return { filename, path: dest, sizeBytes: stat.size };
}

export function getDatabaseStats() {
  const countOf = (table: string) =>
    (db.prepare(`SELECT COUNT(*) as c FROM ${table}`).get() as { c: number }).c;

  let dbSizeBytes = 0;
  try {
    dbSizeBytes = fs.statSync(DB_PATH).size;
  } catch {
    dbSizeBytes = 0;
  }

  const blobBytes =
    (db.prepare('SELECT COALESCE(SUM(size_bytes), 0) as total FROM media_blobs').get() as {
      total: number;
    }).total || 0;

  let backups: Array<{ filename: string; sizeBytes: number; createdAt: string }> = [];
  try {
    backups = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.endsWith('.db'))
      .map((filename) => {
        const st = fs.statSync(path.join(BACKUPS_DIR, filename));
        return {
          filename,
          sizeBytes: st.size,
          createdAt: st.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 15);
  } catch {
    backups = [];
  }

  return {
    dbPath: DB_PATH,
    dbSizeBytes,
    mediaBlobBytes: blobBytes,
    durability: 'SQLite WAL · synchronous=FULL',
    tables: {
      users: countOf('users'),
      tracks: countOf('tracks'),
      transactions: countOf('transactions'),
      entitlements: countOf('entitlements'),
      payouts: countOf('payouts'),
      mediaBlobs: countOf('media_blobs'),
      emailDeliveries: countOf('email_deliveries'),
    },
    backups,
  };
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
    ownershipStatus:
      row.ownership_status === 'pending' || row.ownership_status === 'rejected'
        ? (row.ownership_status as OwnershipStatus)
        : 'verified',
    isrcCode: row.isrc_code ?? undefined,
    rightsHolderName: row.rights_holder_name ?? undefined,
    proofType: (row.proof_type as OwnershipProofType) ?? undefined,
    proofDocumentUrl: row.proof_document_url ?? undefined,
    audioSha256: row.audio_sha256 ?? undefined,
    verifiedAt: row.verified_at ? formatShortDate(row.verified_at) : undefined,
    rejectionReason: row.rejection_reason ?? undefined,
    voiceTagPosition:
      row.voice_tag_position === 'end' || row.voice_tag_position === 'both'
        ? row.voice_tag_position
        : 'start',
    voiceTagBaked: (() => {
      if (!row.audio_blob_id && !row.audio_url) return true; // HD Studio WAV (baked server-side)
      if (row.audio_blob_id) {
        const meta = db
          .prepare('SELECT mime_type FROM media_blobs WHERE id = ?')
          .get(row.audio_blob_id) as { mime_type?: string } | undefined;
        if (meta?.mime_type && meta.mime_type.toLowerCase().includes('wav')) return true;
      }
      if (row.audio_url && row.audio_url.toLowerCase().endsWith('.wav')) return true;
      return false;
    })(),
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
    accountTier:
      row.account_tier === 'gold' || row.account_tier === 'featured' ? row.account_tier : 'free',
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
    artistId: row.artist_id,
    trackIds: JSON.parse(row.track_ids) as string[],
    amount: row.amount,
    fapshiFee: row.fapshi_fee || 0,
    platformFee: row.platform_fee || 0,
    artistShare: row.artist_share,
    network: row.payment_method as PaymentMethod,
    phone: row.buyer_phone || row.buyer_email || 'Fapshi',
    buyerEmail: row.buyer_email ?? undefined,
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
    artistId: row.artist_id,
    artistName: row.artist_name,
    network: (row.network === 'orange' ? 'orange' : 'mtn') as MoMoNetwork,
    maskedNumber: row.masked_number,
    dateLabel: formatShortDate(row.settled_at || row.created_at),
    amount: row.amount,
    fapshiFee: row.fapshi_fee || 0,
    momoFee: row.momo_fee || 0,
    platformFee: row.platform_fee || 0,
    netAmount: row.net_amount || Math.max(0, row.amount - (row.fapshi_fee || 0) - (row.momo_fee || 0) - (row.platform_fee || 0)),
    status: statusMap[row.status] || 'Processing',
    fapshiTransId: row.fapshi_trans_id ?? undefined,
    failureReason: row.failure_reason ?? undefined,
  };
}

export function mapEmailDeliveryRow(row: DbEmailDeliveryRow): EmailDeliveryRecord {
  return {
    id: row.id,
    transactionId: row.transaction_id,
    recipientEmail: row.recipient_email,
    itemTitle: row.item_title,
    status: row.status as EmailDeliveryRecord['status'],
    downloadLinks: JSON.parse(row.download_links) as EmailDeliveryRecord['downloadLinks'],
    receiptUrl: row.receipt_url,
    errorMessage: row.error_message ?? undefined,
    createdAt: formatShortDate(row.created_at),
  };
}

export function getFeaturedEp(): ReleaseEP {
  const row = db.prepare('SELECT * FROM eps LIMIT 1').get() as unknown as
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
 * Unlocks permanent entitlements for all included tracks and credits creator net share
 * (after Fapshi collection fee + Lungobay platform profit) to the creator wallet.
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

        if (fresh.item_type === 'subscription') {
          const targetTier =
            fresh.item_id === 'gold' || fresh.item_id === 'featured' ? fresh.item_id : 'featured';
          const expiresIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
          if (fresh.user_id) {
            db.prepare('UPDATE users SET account_tier = ?, tier_expires_at = ? WHERE id = ?').run(
              targetTier,
              expiresIso,
              fresh.user_id
            );
          }
        } else if (fresh.item_type === 'ticket') {
          const evRow = db
            .prepare('SELECT * FROM events WHERE id = ?')
            .get(fresh.item_id) as unknown as DbEventRow | undefined;
          if (evRow) {
            const [tierIdRaw, qtyRaw] = String(fresh.license_tier || 'regular:1').split(':');
            const qty = Math.max(1, Math.min(10, parseInt(qtyRaw || '1', 10) || 1));
            const tiers = JSON.parse(evRow.tiers) as EventTicketTier[];
            const tier = tiers.find((t) => t.id === tierIdRaw) || tiers[0];
            if (tier) {
              tier.sold = (tier.sold || 0) + qty;
              const allSoldOut = tiers.every((t) => t.sold >= t.capacity);
              db.prepare('UPDATE events SET tiers = ?, status = ? WHERE id = ?').run(
                JSON.stringify(tiers),
                allSoldOut ? 'sold_out' : evRow.status,
                evRow.id
              );
              const ticketId = `tix_${crypto.randomUUID().slice(0, 12)}`;
              const ticketCode = `LB-TIX-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
              db.prepare(`
                INSERT OR IGNORE INTO tickets (
                  id, ticket_code, event_id, transaction_id, buyer_token, user_id,
                  buyer_name, buyer_email, buyer_phone, tier_id, tier_name,
                  quantity, unit_price, total_amount
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              `).run(
                ticketId,
                ticketCode,
                evRow.id,
                fresh.id,
                fresh.buyer_token,
                fresh.user_id,
                fresh.buyer_name || 'Lungobay Guest',
                fresh.buyer_email,
                fresh.buyer_phone,
                tier.id,
                tier.name,
                qty,
                tier.price,
                fresh.amount
              );
            }
          }
          db.prepare(`
            UPDATE users
            SET wallet_balance = wallet_balance + ?,
                direct_sales_count = direct_sales_count + 1,
                direct_sales_revenue = direct_sales_revenue + ?
            WHERE id = ?
          `).run(fresh.artist_share, fresh.artist_share, fresh.artist_id);
        } else if (fresh.item_type === 'mixing') {
          db.prepare(`
            UPDATE mix_orders
            SET payment_status = 'PAID',
                transaction_id = ?,
                order_status = CASE WHEN order_status = 'submitted' THEN 'in_progress' ELSE order_status END,
                updated_at = datetime('now')
            WHERE id = ?
          `).run(fresh.id, fresh.item_id);
          db.prepare(`
            UPDATE users
            SET wallet_balance = wallet_balance + ?,
                direct_sales_count = direct_sales_count + 1,
                direct_sales_revenue = direct_sales_revenue + ?
            WHERE id = ?
          `).run(fresh.artist_share, fresh.artist_share, fresh.artist_id);
        } else {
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
