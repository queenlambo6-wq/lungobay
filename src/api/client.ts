import type {
  AccountPlanDefinition,
  AccountTier,
  ArtistProfile,
  AuthUser,
  BeatLicenseTier,
  CatalogItemKind,
  EmailDeliveryRecord,
  EventTicketPass,
  EventTicketTier,
  FapshiGatewayStatus,
  Genre,
  MixMasterOrder,
  MixServiceTier,
  MoMoNetwork,
  OwnershipProofType,
  OwnershipStatus,
  PayoutRecord,
  PlatformFeeConfig,
  PurchaseRecord,
  ReleaseEP,
  ShowEvent,
  Track,
  VoiceTagConfig,
  VoiceTagPosition,
  WithdrawalFeeBreakdown,
} from '../types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers:
      init?.body instanceof FormData
        ? init.headers
        : {
            'Content-Type': 'application/json',
            ...(init?.headers || {}),
          },
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { error: text || `HTTP ${res.status}` };
  }

  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : `Request failed (${res.status})`,
      res.status,
      typeof data.code === 'string' ? data.code : undefined,
      data.details
    );
  }
  return data as T;
}

export interface BootstrapPayload {
  user: AuthUser | null;
  tracks: Track[];
  featuredEp: ReleaseEP;
  artists: ArtistProfile[];
  events: ShowEvent[];
  myTickets: EventTicketPass[];
  purchasedTrackIds: string[];
  likedTrackIds: string[];
  purchases: PurchaseRecord[];
  payouts: PayoutRecord[];
  feeConfig: PlatformFeeConfig;
  voiceTagConfig?: VoiceTagConfig;
  accountPlans: AccountPlanDefinition[];
  fapshi: FapshiGatewayStatus;
}

export interface DirectPayResult {
  transactionId: string;
  externalId: string;
  fapshiTransId: string;
  status: string;
  amount: number;
  fapshiFee: number;
  platformFee: number;
  artistShare: number;
  phone: string;
  network: MoMoNetwork;
  message: string;
  purchase?: PurchaseRecord;
}

export interface HostedPayResult {
  transactionId: string;
  externalId: string;
  fapshiTransId: string;
  checkoutUrl: string;
  status: string;
  amount: number;
  fapshiFee: number;
  platformFee: number;
  artistShare: number;
}

export interface PaymentStatusResult {
  transactionId: string;
  fapshiTransId: string | null;
  status: 'CREATED' | 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'EXPIRED' | string;
  financialTransId: string | null;
  failureReason: string | null;
  amount: number;
  fapshiFee: number;
  platformFee: number;
  artistShare: number;
  title: string;
  artist: string;
  trackIds: string[];
  purchase?: PurchaseRecord;
}

export interface StudioFinanceSummary {
  availableBalanceXaf: number;
  grossSalesXaf: number;
  fapshiFeesXaf: number;
  platformFeesXaf: number;
  netEarnedXaf: number;
  songSalesXaf: number;
  beatSalesXaf: number;
  ticketSalesXaf: number;
  withdrawnGrossXaf: number;
  withdrawnNetXaf: number;
  withdrawalFeesXaf: number;
}

export interface StudioOverviewPayload {
  user: AuthUser;
  payouts: PayoutRecord[];
  recentSales: PurchaseRecord[];
  financeSummary?: StudioFinanceSummary;
  feeConfig: PlatformFeeConfig;
  voiceTagConfig?: VoiceTagConfig;
  fapshi: FapshiGatewayStatus;
}

export interface DatabaseStatsPayload {
  dbPath: string;
  dbSizeBytes: number;
  mediaBlobBytes: number;
  durability: string;
  tables: {
    users: number;
    tracks: number;
    transactions: number;
    entitlements: number;
    payouts: number;
    mediaBlobs: number;
    emailDeliveries: number;
  };
  backups: Array<{ filename: string; sizeBytes: number; createdAt: string }>;
}

export interface AdminOverviewPayload {
  stats: {
    grossVolumeXaf: number;
    successfulSalesCount: number;
    platformTotalProfitXaf: number;
    beatSalesProfitXaf: number;
    songSalesProfitXaf: number;
    platformPayoutProfitXaf: number;
    fapshiTotalFeesXaf: number;
    momoWithdrawalFeesXaf: number;
    creatorNetEarnedXaf: number;
    totalDisbursedNetXaf: number;
    pendingCreatorWalletsXaf: number;
    totalUsers: number;
    totalTracks: number;
  };
  feeConfig: PlatformFeeConfig;
  voiceTagConfig?: VoiceTagConfig;
  fapshi: FapshiGatewayStatus;
  users: AuthUser[];
  tracks: Track[];
  transactions: PurchaseRecord[];
  payouts: PayoutRecord[];
  emailDeliveries: EmailDeliveryRecord[];
  mixOrders?: MixMasterOrder[];
}

export const api = {
  bootstrap: () => apiRequest<BootstrapPayload>('/api/bootstrap'),

  getFapshiStatus: (includeBalances = false) =>
    apiRequest<FapshiGatewayStatus>(`/api/fapshi/status${includeBalances ? '?balances=1' : ''}`),

  recordStream: (trackId: string) =>
    apiRequest<{ ok: boolean; streams: number }>(`/api/tracks/${encodeURIComponent(trackId)}/stream`, {
      method: 'POST',
    }),

  toggleLike: (trackId: string) =>
    apiRequest<{ liked: boolean; likedTrackIds: string[] }>(
      `/api/tracks/${encodeURIComponent(trackId)}/like`,
      { method: 'POST' }
    ),

  // Auth
  login: (email: string, password: string) =>
    apiRequest<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload: {
    email: string;
    password: string;
    name: string;
    role: AuthUser['role'];
    city: string;
    momoPhone: string;
    momoNetwork: MoMoNetwork;
  }) =>
    apiRequest<{ user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    apiRequest<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  updateProfile: (payload: {
    name?: string;
    city?: string;
    bio?: string;
    genreLabel?: string;
    momoPhone?: string;
    momoNetwork?: MoMoNetwork;
    role?: AuthUser['role'];
  }) =>
    apiRequest<{ user: AuthUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Fapshi Collections (Songs, Beats, EPs, Show Tickets, and Featured/Gold Account Upgrades)
  directPay: (payload: {
    itemType: 'track' | 'ep' | 'beat' | 'subscription' | 'ticket' | 'mixing';
    itemId: string;
    licenseTier?: BeatLicenseTier;
    ticketTierId?: string;
    quantity?: number;
    phone: string;
    network: MoMoNetwork;
    email?: string;
    payerName?: string;
  }) =>
    apiRequest<DirectPayResult>('/api/payments/direct-pay', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  initiateHostedPay: (payload: {
    itemType: 'track' | 'ep' | 'beat' | 'subscription' | 'ticket' | 'mixing';
    itemId: string;
    licenseTier?: BeatLicenseTier;
    ticketTierId?: string;
    quantity?: number;
    email?: string;
    payerName?: string;
  }) =>
    apiRequest<HostedPayResult>('/api/payments/initiate-pay', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Live Shows, Ticketing & Promoter Portal
  createEvent: (payload: {
    title: string;
    lineup: string;
    venue: string;
    city: string;
    eventDate: string;
    doorsTime: string;
    genreLabel: string;
    description: string;
    tiers: Array<Pick<EventTicketTier, 'id' | 'name' | 'price' | 'capacity' | 'perks'>>;
    aiCoverBlobId?: string | null;
  }) =>
    apiRequest<{ event: ShowEvent }>('/api/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteEvent: (eventId: string) =>
    apiRequest<{ ok: boolean; deletedId: string }>(
      `/api/events/${encodeURIComponent(eventId)}`,
      { method: 'DELETE' }
    ),

  checkInTicket: (ticketCode: string) =>
    apiRequest<{ ok: boolean; message: string; ticket: EventTicketPass }>(
      '/api/promoter/check-in',
      {
        method: 'POST',
        body: JSON.stringify({ ticketCode }),
      }
    ),

  getPaymentStatus: (transactionId: string) =>
    apiRequest<PaymentStatusResult>(`/api/payments/${encodeURIComponent(transactionId)}/status`),

  // Email delivery of purchased tracks / beats
  sendPurchaseEmail: (purchaseId: string, email: string) =>
    apiRequest<{ delivery: EmailDeliveryRecord; message: string }>(
      `/api/purchases/${encodeURIComponent(purchaseId)}/send-email`,
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      }
    ),

  // Studio & Fapshi Payouts
  getStudioOverview: () => apiRequest<StudioOverviewPayload>('/api/studio/overview'),

  uploadTrack: (payload: {
    kind: CatalogItemKind;
    title: string;
    genre: Genre;
    city: string;
    duration: string;
    price: number;
    bpm?: number;
    musicalKey?: string;
    stemsPrice?: number;
    exclusivePrice?: number;
    audioFile?: File | null;
    coverFile?: File | null;
    aiCoverBlobId?: string | null;
    voiceTagPosition?: VoiceTagPosition;
    rightsHolderName: string;
    proofType: OwnershipProofType;
    isrcCode?: string;
    proofFile?: File | null;
    attestation: boolean;
  }) => {
    const fd = new FormData();
    fd.append('kind', payload.kind);
    fd.append('title', payload.title);
    fd.append('genre', payload.genre);
    fd.append('city', payload.city);
    fd.append('duration', payload.duration);
    fd.append('price', String(payload.price));
    fd.append('rightsHolderName', payload.rightsHolderName);
    fd.append('proofType', payload.proofType);
    fd.append('attestation', String(payload.attestation));
    if (payload.isrcCode) fd.append('isrcCode', payload.isrcCode);
    if (payload.bpm !== undefined) fd.append('bpm', String(payload.bpm));
    if (payload.musicalKey) fd.append('musicalKey', payload.musicalKey);
    if (payload.stemsPrice !== undefined) fd.append('stemsPrice', String(payload.stemsPrice));
    if (payload.exclusivePrice !== undefined)
      fd.append('exclusivePrice', String(payload.exclusivePrice));
    if (payload.audioFile) fd.append('audio', payload.audioFile);
    if (payload.coverFile) fd.append('cover', payload.coverFile);
    if (payload.aiCoverBlobId) fd.append('aiCoverBlobId', payload.aiCoverBlobId);
    if (payload.voiceTagPosition) fd.append('voiceTagPosition', payload.voiceTagPosition);
    if (payload.proofFile) fd.append('proof', payload.proofFile);

    return apiRequest<{ track: Track }>('/api/studio/tracks', {
      method: 'POST',
      body: fd,
    });
  },

  generateAiCover: (payload: {
    title: string;
    artist?: string;
    genre?: string;
    city?: string;
    style?: string;
    prompt?: string;
    mode?: 'auto' | 'instant';
    includeText?: boolean;
    explicitBadge?: boolean;
  }) =>
    apiRequest<{
      blobId: string;
      coverUrl: string;
      provider: string;
      style: string;
      promptUsed: string;
      mimeType: string;
      free: boolean;
    }>('/api/studio/ai-cover', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  applyAiCoverToTrack: (trackId: string, aiCoverBlobId: string) =>
    apiRequest<{ track: Track; message: string }>(
      `/api/studio/tracks/${encodeURIComponent(trackId)}/cover`,
      {
        method: 'PATCH',
        body: JSON.stringify({ aiCoverBlobId }),
      }
    ),

  submitOwnershipProof: (
    trackId: string,
    payload: {
      rightsHolderName: string;
      proofType: OwnershipProofType;
      isrcCode?: string;
      proofFile?: File | null;
    }
  ) => {
    const fd = new FormData();
    fd.append('rightsHolderName', payload.rightsHolderName);
    fd.append('proofType', payload.proofType);
    if (payload.isrcCode) fd.append('isrcCode', payload.isrcCode);
    if (payload.proofFile) fd.append('proof', payload.proofFile);
    return apiRequest<{ track: Track; message: string }>(
      `/api/studio/tracks/${encodeURIComponent(trackId)}/ownership-proof`,
      { method: 'POST', body: fd }
    );
  },

  updateTrack: (
    trackId: string,
    payload: {
      title?: string;
      genre?: Genre;
      city?: string;
      album?: string;
      year?: number;
      duration?: string;
      bpm?: number;
      musicalKey?: string;
      price?: number;
      stemsPrice?: number;
      exclusivePrice?: number;
      isrcCode?: string;
      rightsHolderName?: string;
      voiceTagPosition?: VoiceTagPosition;
    }
  ) =>
    apiRequest<{ track: Track }>(`/api/studio/tracks/${encodeURIComponent(trackId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  uploadTrackCover: (trackId: string, coverFile: File) => {
    const fd = new FormData();
    fd.append('cover', coverFile);
    return apiRequest<{ track: Track; message: string }>(
      `/api/studio/tracks/${encodeURIComponent(trackId)}/cover-upload`,
      { method: 'POST', body: fd }
    );
  },

  deleteTrack: (trackId: string) =>
    apiRequest<{ ok: boolean; deletedId: string }>(
      `/api/studio/tracks/${encodeURIComponent(trackId)}`,
      { method: 'DELETE' }
    ),

  uploadTrackAudio: (trackId: string, audioFile: File) => {
    const fd = new FormData();
    fd.append('audio', audioFile);
    return apiRequest<{ track: Track; savedInDatabase: boolean; sizeBytes: number }>(
      `/api/studio/tracks/${encodeURIComponent(trackId)}/audio`,
      {
        method: 'POST',
        body: fd,
      }
    );
  },

  requestPayout: (payload: { amount: number; network: MoMoNetwork; phone: string }) =>
    apiRequest<{
      payout: PayoutRecord;
      breakdown: WithdrawalFeeBreakdown;
      walletBalance: number;
      message: string;
    }>('/api/studio/payouts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Admin Control Panel
  getAdminOverview: () => apiRequest<AdminOverviewPayload>('/api/admin/overview'),

  updateAdminFees: (patch: Partial<PlatformFeeConfig>) =>
    apiRequest<{ feeConfig: PlatformFeeConfig }>('/api/admin/settings/fees', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  updateAdminUser: (
    userId: string,
    patch: {
      role?: AuthUser['role'];
      verifiedMoMo?: boolean;
      isAdmin?: boolean;
      accountTier?: AccountTier;
      walletBalance?: number;
    }
  ) =>
    apiRequest<{ user: AuthUser }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  updateAdminTrack: (
    trackId: string,
    patch: { featuredInFresh?: boolean; price?: number; title?: string }
  ) =>
    apiRequest<{ track: Track }>(`/api/admin/tracks/${encodeURIComponent(trackId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteAdminTrack: (trackId: string) =>
    apiRequest<{ ok: boolean; deletedId: string }>(
      `/api/admin/tracks/${encodeURIComponent(trackId)}`,
      { method: 'DELETE' }
    ),

  reviewOwnership: (
    trackId: string,
    payload: { status: OwnershipStatus; reason?: string; isrcCode?: string }
  ) =>
    apiRequest<{ track: Track }>(
      `/api/admin/tracks/${encodeURIComponent(trackId)}/ownership`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  getDatabaseStats: () => apiRequest<DatabaseStatsPayload>('/api/admin/database/stats'),

  createDatabaseBackup: () =>
    apiRequest<{
      backup: { filename: string; path: string; sizeBytes: number };
      stats: DatabaseStatsPayload;
      message: string;
    }>('/api/admin/database/backup', { method: 'POST' }),

  syncAdminCatalogMedia: (force = false) =>
    apiRequest<{
      checked: number;
      audiosStored: number;
      coversStored: number;
      message: string;
    }>('/api/admin/catalog/sync-media', {
      method: 'POST',
      body: JSON.stringify({ force }),
    }),

  updateAdminVoiceTag: (patch: {
    enabled?: boolean;
    defaultPosition?: VoiceTagPosition;
    resetToDefault?: boolean;
  }) =>
    apiRequest<{ voiceTagConfig: VoiceTagConfig }>('/api/admin/voice-tag', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  uploadAdminVoiceTag: (audioFile: File) => {
    const fd = new FormData();
    fd.append('audio', audioFile);
    return apiRequest<{ voiceTagConfig: VoiceTagConfig; message: string }>(
      '/api/admin/voice-tag/upload',
      { method: 'POST', body: fd }
    );
  },

  // Mix & Mastering Stem Orders
  getMixOrders: () =>
    apiRequest<{
      orders: MixMasterOrder[];
      packages: Array<{
        id: MixServiceTier;
        name: string;
        priceXaf: number;
        turnaround: string;
        desc: string;
      }>;
    }>('/api/mixing/orders'),

  submitMixOrder: (payload: {
    trackTitle: string;
    artistName: string;
    artistEmail?: string;
    genre: string;
    bpm: number;
    serviceTier: MixServiceTier;
    referenceUrl?: string;
    notes?: string;
    stemsFile?: File | null;
  }) => {
    const fd = new FormData();
    fd.append('trackTitle', payload.trackTitle);
    fd.append('artistName', payload.artistName);
    if (payload.artistEmail) fd.append('artistEmail', payload.artistEmail);
    fd.append('genre', payload.genre);
    fd.append('bpm', String(payload.bpm));
    fd.append('serviceTier', payload.serviceTier);
    if (payload.referenceUrl) fd.append('referenceUrl', payload.referenceUrl);
    if (payload.notes) fd.append('notes', payload.notes);
    if (payload.stemsFile) fd.append('stems', payload.stemsFile);
    return apiRequest<{ order: MixMasterOrder }>('/api/mixing/orders', {
      method: 'POST',
      body: fd,
    });
  },

  deliverMixOrderMaster: (
    orderId: string,
    payload: { orderStatus?: 'in_progress' | 'mastered_ready'; engineerNotes?: string; masterFile?: File | null }
  ) => {
    const fd = new FormData();
    if (payload.orderStatus) fd.append('orderStatus', payload.orderStatus);
    if (payload.engineerNotes) fd.append('engineerNotes', payload.engineerNotes);
    if (payload.masterFile) fd.append('master', payload.masterFile);
    return apiRequest<{ order: MixMasterOrder; message: string }>(
      `/api/admin/mixing/orders/${encodeURIComponent(orderId)}/deliver`,
      { method: 'POST', body: fd }
    );
  },
};
