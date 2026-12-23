export type Genre = 'afropop' | 'makossa' | 'bikutsi' | 'mbole' | 'hiphop';

export type AppView =
  | 'discover'
  | 'beats'
  | 'events'
  | 'mastering'
  | 'charts'
  | 'library'
  | 'artists'
  | 'checkout'
  | 'studio'
  | 'admin'
  | 'legal'
  | 'sitemap';

export type StudioTab = 'overview' | 'catalog' | 'upload' | 'payouts';

export type MoMoNetwork = 'mtn' | 'orange';

export type PaymentMethod = MoMoNetwork | 'fapshi';

export type CatalogItemKind = 'song' | 'beat';

export type AccountTier = 'free' | 'featured' | 'gold';

export type OwnershipStatus = 'verified' | 'pending' | 'rejected';

export type VoiceTagPosition = 'start' | 'end' | 'both';

export interface VoiceTagConfig {
  enabled: boolean;
  defaultPosition: VoiceTagPosition;
  customTagUploaded: boolean;
  tagUrl: string;
  tagFilename?: string;
}

export type OwnershipProofType =
  | 'sonacam_cert'
  | 'isrc_distributor'
  | 'daw_stems_proof'
  | 'split_sheet'
  | 'id_declaration';

export interface AccountPlanDefinition {
  id: AccountTier;
  name: string;
  monthlyPriceXaf: number;
  maxUploads: number | null; // null = unlimited
  creatorCommissionDiscountPct: number; // % reduction on Lungobay platform profit
  buyerDiscountPct: number; // % discount for member purchases
  featuredPlacement: boolean;
  zeroPlatformWithdrawFee: boolean;
  highlights: string[];
}

export type BeatLicenseTier = 'lease' | 'stems' | 'exclusive';

export interface BeatLicensePrices {
  lease: number; // MP3 Lease XAF
  stems: number; // WAV + Trackout Stems XAF
  exclusive: number; // Exclusive Rights XAF
}

export interface PlatformFeeConfig {
  fapshiCollectionFeePct: number; // e.g. 3.0% (Fapshi standard collection fee)
  songPlatformProfitPct: number; // e.g. 7.0% Lungobay net profit on songs/EPs
  beatPlatformProfitPct: number; // e.g. 12.0% Lungobay net profit on producer beats
  ticketPlatformProfitPct: number; // e.g. 8.0% Lungobay net profit on live show tickets
  fapshiPayoutFeePct: number; // e.g. 0.0% (Fapshi payout API fee)
  mtnMomoFeePct: number; // e.g. 1.5% MTN MoMo withdrawal/cashout fee
  orangeMomoFeePct: number; // e.g. 1.5% Orange Money withdrawal/cashout fee
  platformPayoutFeePct: number; // e.g. 0.0% optional platform withdrawal fee
  minPayoutXaf: number;
  maxPayoutXaf: number;
}

export interface SaleFeeBreakdown {
  grossAmount: number;
  fapshiCollectionFee: number;
  platformProfit: number;
  totalDeducted: number;
  creatorNetShare: number;
  fapshiCollectionFeePct: number;
  platformProfitPct: number;
  creatorSharePct: number;
}

export interface WithdrawalFeeBreakdown {
  requestedAmount: number;
  fapshiPayoutFee: number;
  momoOperatorFee: number;
  platformWithdrawalFee: number;
  totalFees: number;
  netPayoutAmount: number;
  fapshiPayoutFeePct: number;
  momoOperatorFeePct: number;
  platformWithdrawalFeePct: number;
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
  earnings: number; // Net XAF earned by artist/producer
  epId?: string;
  trackNumber?: number;
  featuredInFresh?: boolean;
  bpm: number;
  keyFreq: number;
  mood: 'makossa' | 'afropop' | 'bikutsi' | 'mbole' | 'soul' | 'hiphop';
  // Ownership & Copyright Authenticity
  ownershipStatus?: OwnershipStatus;
  isrcCode?: string;
  rightsHolderName?: string;
  proofType?: OwnershipProofType;
  proofDocumentUrl?: string;
  audioSha256?: string;
  verifiedAt?: string;
  rejectionReason?: string;
  voiceTagPosition?: VoiceTagPosition;
  voiceTagBaked?: boolean;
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
  accountTier: AccountTier;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'listener' | 'artist' | 'producer' | 'artist_producer' | 'promoter';
  isAdmin: boolean;
  accountTier: AccountTier;
  tierExpiresAt?: string;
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
  artistId?: string;
  artistName?: string;
  network: MoMoNetwork;
  maskedNumber: string;
  dateLabel: string;
  amount: number; // Gross requested amount debited from creator wallet
  fapshiFee: number;
  momoFee: number;
  platformFee: number;
  netAmount: number; // Actual net XAF sent to creator's MoMo wallet
  status: 'Settled' | 'Processing' | 'Failed';
  fapshiTransId?: string;
  failureReason?: string;
}

export interface PurchaseRecord {
  id: string;
  itemId: string;
  itemType: 'track' | 'ep' | 'beat' | 'subscription' | 'ticket' | 'mixing';
  licenseTier?: BeatLicenseTier;
  title: string;
  artist: string;
  artistId?: string;
  trackIds: string[];
  amount: number;
  fapshiFee: number;
  platformFee: number; // Lungobay platform net profit
  artistShare: number;
  network: PaymentMethod;
  phone: string;
  buyerEmail?: string;
  purchasedAt: string;
  fapshiTransId?: string;
  financialTransId?: string;
  status?: string;
}

export interface EmailDeliveryRecord {
  id: string;
  transactionId: string;
  recipientEmail: string;
  itemTitle: string;
  status: 'SENT' | 'QUEUED_SMTP_NOT_CONFIGURED' | 'FAILED';
  downloadLinks: Array<{ trackId: string; title: string; url: string }>;
  receiptUrl: string;
  errorMessage?: string;
  createdAt: string;
}

export interface FapshiGatewayStatus {
  env: 'sandbox' | 'live';
  baseUrl: string;
  collectionConfigured: boolean;
  payoutConfigured: boolean;
  webhookSecretConfigured: boolean;
  smtpConfigured: boolean;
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

export interface EventTicketTier {
  id: string;
  name: string;
  price: number; // XAF
  capacity: number;
  sold: number;
  perks: string;
}

export interface ShowEvent {
  id: string;
  promoterId: string;
  promoterName: string;
  title: string;
  lineup: string;
  venue: string;
  city: string;
  eventDate: string; // e.g. 2026-12-28
  doorsTime: string; // e.g. 19:00
  genreLabel: string;
  description: string;
  cover?: string;
  tiers: EventTicketTier[];
  status: 'published' | 'sold_out' | 'cancelled';
  featured: boolean;
  totalSold: number;
  totalCapacity: number;
  minPrice: number;
}

export interface EventTicketPass {
  id: string;
  ticketCode: string;
  eventId: string;
  eventTitle: string;
  eventVenue: string;
  eventCity: string;
  eventDate: string;
  doorsTime: string;
  eventCover?: string;
  transactionId: string;
  buyerName: string;
  buyerEmail?: string;
  buyerPhone?: string;
  tierId: string;
  tierName: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  checkedIn: boolean;
  checkedInAt?: string;
  createdAt: string;
}

export type MixServiceTier = 'master_only' | 'two_track_mix' | 'full_stem_mix';

export type MixOrderStatus = 'submitted' | 'in_progress' | 'mastered_ready';

export interface MixMasterOrder {
  id: string;
  userId?: string;
  artistName: string;
  artistEmail?: string;
  trackTitle: string;
  genre: string;
  bpm: number;
  serviceTier: MixServiceTier;
  serviceLabel: string;
  amountXaf: number;
  paymentStatus: 'UNPAID' | 'PAID';
  orderStatus: MixOrderStatus;
  referenceUrl?: string;
  notes?: string;
  stemsFilename?: string;
  stemsSizeBytes?: number;
  hasStems: boolean;
  masteredFilename?: string;
  hasMasteredFile: boolean;
  engineerNotes?: string;
  createdAt: string;
}
