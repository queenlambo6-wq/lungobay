export type Genre = 'afropop' | 'makossa' | 'bikutsi' | 'mbole';

export type AppView =
  | 'discover'
  | 'beats'
  | 'charts'
  | 'library'
  | 'artists'
  | 'checkout'
  | 'studio';

export type StudioTab = 'overview' | 'catalog' | 'upload' | 'payouts';

export type MoMoNetwork = 'mtn' | 'orange';

export type PaymentMethod = MoMoNetwork | 'fapshi';

export type CatalogItemKind = 'song' | 'beat';

export type BeatLicenseTier = 'lease' | 'stems' | 'exclusive';

export interface BeatLicensePrices {
  lease: number; // MP3 Lease XAF
  stems: number; // WAV + Trackout Stems XAF
  exclusive: number; // Exclusive Rights XAF
}

export interface Track {
  id: string;
  kind: CatalogItemKind;
  title: string;
  artist: string;
  artistId: string;
  city: string;
  genre: Genre;
  genreLabel: string;
  album?: string;
  year?: number;
  itunesQuery?: string;
  cover?: string;
  coverAccent?: {
    from: string;
    to: string;
    label: string;
  };
  audioUrl?: string;
  duration: string;
  durationSec: number;
  price: number; // Song price OR base lease price for beats (XAF)
  beatPrices?: BeatLicensePrices;
  musicalKey?: string;
  streams: number;
  buys: number;
  earnings: number; // XAF earned by artist/producer
  epId?: string;
  trackNumber?: number;
  featuredInFresh?: boolean;
  bpm: number;
  keyFreq: number;
  mood: 'makossa' | 'afropop' | 'bikutsi' | 'mbole' | 'soul';
}

export interface ReleaseEP {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  city: string;
  genre: Genre;
  genreLabel: string;
  cover: string;
  epPrice: number;
  singlePrice: number;
  savingsPercent: number;
  trackIds: string[];
  description: string;
}

export interface ArtistProfile {
  id: string;
  role: 'Artist' | 'Producer' | 'Artist & Producer';
  name: string;
  city: string;
  genreLabel: string;
  avatar?: string;
  initials: string;
  bio: string;
  monthlyStreams: number;
  releasesCount: number;
  verifiedMoMo: boolean;
  momoMasked: string;
  momoNetwork: MoMoNetwork;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'listener' | 'artist' | 'producer' | 'artist_producer';
  city: string;
  genreLabel: string;
  bio: string;
  avatar?: string;
  initials: string;
  momoPhone: string;
  momoMasked: string;
  momoNetwork: MoMoNetwork;
  verifiedMoMo: boolean;
  walletBalance: number;
  directSalesCount: number;
  directSalesRevenue: number;
}

export interface PayoutRecord {
  id: string;
  network: MoMoNetwork;
  maskedNumber: string;
  dateLabel: string;
  amount: number;
  status: 'Settled' | 'Processing' | 'Failed';
  fapshiTransId?: string;
  failureReason?: string;
}

export interface PurchaseRecord {
  id: string;
  itemId: string;
  itemType: 'track' | 'ep' | 'beat';
  licenseTier?: BeatLicenseTier;
  title: string;
  artist: string;
  trackIds: string[];
  amount: number;
  artistShare: number;
  network: PaymentMethod;
  phone: string;
  purchasedAt: string;
  fapshiTransId?: string;
  financialTransId?: string;
  status?: string;
}

export interface FapshiGatewayStatus {
  env: 'sandbox' | 'live';
  baseUrl: string;
  collectionConfigured: boolean;
  payoutConfigured: boolean;
  webhookSecretConfigured: boolean;
  collectionApiUserMasked: string | null;
  payoutApiUserMasked: string | null;
  webhookUrl: string;
  balances?: {
    collection: number | null;
    payout: number | null;
  };
  sandboxTestNumbers?: {
    mtnSuccess: string;
    mtnFail: string;
    orangeSuccess: string;
    orangeFail: string;
  };
}
