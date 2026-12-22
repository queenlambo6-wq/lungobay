import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { BeatLicenseTier } from './types';

export type Language = 'en' | 'fr';

const LANG_STORAGE_KEY = 'lungobay_lang_v1';

const DICTIONARY = {
  en: {
    brandSub: 'Music & Beats · CM',
    navDiscover: 'Discover',
    navBeats: 'Beats Store',
    navCharts: 'Cameroon Charts',
    navLibrary: 'Purchased Music',
    navArtists: 'Artists & Producers',
    creatorMode: 'Creator Mode',
    studioCardTitle: 'Artist & Beat Studio',
    studioCardDesc: 'Sell songs or beats & cash out via MoMo',
    searchPlaceholder: 'Search Locko, Makossa, Bikutsi, or producer beats...',
    momoDirectPay: 'Fapshi MoMo Pay',
    featuredRelease: 'Featured Release',
    featuredSubtitle: '5-track lossless Douala EP',
    playRelease: 'Play release',
    pauseRelease: 'Pause release',
    buyEp: 'Buy EP',
    epOwned: 'EP Owned',
    allReleases: 'All Releases',
    allBeats: 'All Beats',
    iconicFresh: 'Iconic & Fresh from Cameroon',
    allCameroonSongs: 'All Cameroon songs',
    matchingSongs: 'Matching songs',
    songsLabel: 'songs',
    showFeatured: 'Show featured',
    seeAll: 'See all',
    noSongsMatch: 'No songs match your filter',
    resetFilters: 'Reset filters',
    buyTrack: 'Buy track',
    owned: 'Owned',
    licensed: 'Licensed',
    producerBeatsTitle: 'Producer Beats for License',
    producerBeatsSub:
      'Untagged MP3 leases, WAV trackout stems, and exclusive rights — 90% direct to producers.',
    beatsStore: 'Beats Store',
    cameroonTop5: 'Cameroon Top 5',
    updatedHourly: 'Updated hourly',
    instantPayoutsTitle: 'Instant Creator Payouts',
    instantPayoutsDesc:
      "90% of every XAF song purchase and beat license settles directly to the artist's or producer's MTN or Orange MoMo wallet.",
    license: 'License',
    buy: 'Buy',
    ownedWav: 'Owned · WAV',
    beatsMarketplaceEyebrow: 'Beats & Instrumentals Marketplace',
    beatsMarketplaceTitle: 'Cameroon Producer Beats',
    beatsMarketplaceSub:
      'License untagged MP3 leases, 24-bit WAV + stems, or exclusive rights via MTN MoMo, Orange Money, or Fapshi Checkout.',
    sellYourBeats: 'Sell your beats',
    searchBeatsPlaceholder: 'Search beats, producers, key (e.g. F Minor)...',
    anyBpm: 'Any BPM',
    noBeatsMatch: 'No beats match your filters',
    fromPrice: 'From',
    stemsShort: 'Stems',
    licenseBeat: 'License Beat',
    forBeatmakers: 'For Beatmakers & Producers',
    keep90Title: 'Keep 90% of every lease, stems pack, and exclusive beat sale',
    keep90Desc:
      'Upload your untagged WAV instrumentals, set your own XAF tiers, and withdraw instantly to MTN MoMo or Orange Money.',
    uploadABeat: 'Upload a Beat',
    chartsTitle: 'Cameroon Charts',
    chartsSub: 'Ranked by verified streams, song purchases, and producer beat licenses.',
    all: 'All',
    songsTab: 'Songs',
    beatsTab: 'Beats',
    colRelease: 'Release',
    colOriginFormat: 'Origin · Format',
    colStreams: 'Streams',
    colAction: 'Action',
    libraryTitle: 'Purchased Music & Beats',
    librarySub: 'Lossless WAV songs, untagged beat stems, and verified Fapshi MoMo receipts.',
    libraryEmptyTitle: 'Your library is empty',
    libraryEmptyDesc:
      'Buy Cameroonian tracks or license producer beats via MTN MoMo, Orange Money, or Fapshi Checkout to unlock permanent offline WAV downloads.',
    buySawaEp: 'Buy Sawa Romance EP',
    browseBeatsStore: 'Browse Beats Store',
    discoverSongs: 'Discover Songs',
    downloadWav: 'Download WAV',
    momoReceipts: 'Payment Receipts',
    fullEpLabel: 'Full EP',
    singleTrackLabel: 'Single Track',
    artistsProducersTitle: 'Artists & Producers',
    artistsProducersSub:
      'Verified Cameroonian musicians and beatmakers receiving 90% direct MoMo payouts.',
    artistsTab: 'Artists',
    producersTab: 'Producers',
    roleArtist: 'Artist',
    roleProducer: 'Producer',
    roleBoth: 'Artist & Producer',
    streamsPerMo: 'streams/mo',
    verified: 'Verified',
    play: 'Play',
    viewBeats: 'View Beats',
    creatorBannerTitle: 'Artist or beatmaker in Cameroon?',
    creatorBannerDesc:
      'Open Creator & Producer Studio to sell songs or beats and cash out via MTN or Orange MoMo.',
    openCreatorStudio: 'Open Creator Studio',
    // Buy Modal
    modalLicenseBeat: 'License Beat',
    modalBuyTrack: 'Buy Track',
    selectLicenseTier: 'Select license tier',
    selectMomoNetwork: 'Select payment method',
    momoPhoneLabel: 'MTN or Orange MoMo Number',
    cardMethodShort: 'Card',
    cardMethodFull: 'Visa / Mastercard',
    cardholderLabel: 'Cardholder name',
    cardNumberLabel: 'Card number',
    expiryLabel: 'Expiry (MM/YY)',
    cvcLabel: 'CVC',
    cardSecuredHelp: 'Encrypted 3D Secure card checkout. Instant download unlock.',
    invalidMomoError: 'Enter a valid Cameroon MoMo number (e.g. +237 677 412 890).',
    invalidCardNameError: 'Enter the cardholder name.',
    invalidCardNumberError: 'Enter a valid 16-digit Visa or Mastercard number.',
    invalidExpiryError: 'Enter a valid expiry date (MM/YY).',
    invalidCvcError: 'Enter a valid 3 or 4-digit CVC.',
    zeroBuyerFeeNote: 'settles directly to {creator}. Zero buyer fee.',
    sendingUssd: 'Sending USSD push prompt...',
    authorizingCard: 'Authorizing card payment...',
    payWithMomo: 'Pay {amount} with MoMo',
    payWithCard: 'Pay {amount} by Card',
    orBuyFullEp: 'Or buy the full 5-track EP & save 40%',
    paymentApprovedVia: 'Payment approved via',
    done: 'Done',
    // Checkout
    backToDiscover: 'Back to Discover',
    back: 'Back',
    checkoutTitle: 'Lungobay Checkout',
    checkoutShort: 'Checkout',
    momoSecured: 'MoMo & Card',
    completePurchase: 'Complete your music purchase',
    checkoutLead: 'Own lossless WAV & 320kbps MP3 files forever. Stream offline anytime.',
    chooseFormat: 'Choose format',
    fullEpTracks: 'Full EP ({count} tracks)',
    fullEpShort: 'Full EP ({count})',
    savePercent: 'Save {percent}%',
    singleTrackOnly: 'Single Track Only',
    oneTrack: '1 track',
    includedTracks: 'Included tracks',
    tracksCount: '{count} tracks',
    trackCount: '1 track',
    payWithMobileMoney: 'Payment Details',
    mobileMoneyNetwork: 'Payment method',
    cameroonMomoNumber: 'Cameroon MoMo number',
    momoPhoneShort: 'MoMo phone number',
    ussdHelp: 'You will receive a USSD push prompt on your phone to approve.',
    subtotal: 'Subtotal',
    musicSubtotal: 'Music subtotal',
    momoTxFee: 'Transaction fee',
    momoFeeShort: 'Fee',
    totalDue: 'Total due',
    total: 'Total',
    directToArtist: '90% direct to artist:',
    settlesInstantlyTo: "settles instantly to {artist}'s creator wallet.",
    approvingUssd: 'Approving via USSD...',
    purchaseComplete: 'Purchase complete',
    openPurchasedMusic: 'Open Purchased Music',
    // Studio
    studioTitle: 'Lungobay Studio',
    studioProfileSub: 'Locko · Artist & Producer · Douala',
    availableMomoBalance: 'Available MoMo Balance',
    instantSettlement: 'Instant settlement',
    songsAndBeatsRev: 'Songs & Beats Revenue',
    withdrawToMomo: 'Withdraw to MoMo',
    uploadBeatBtn: '+ Upload Beat',
    streams30d: 'Streams (30d)',
    vsLastMo: '+18.4% vs last mo',
    songAndBeatSales: 'Song & Beat Sales',
    topEarningCatalog: 'Top earning songs & beats',
    uploadReleaseBtn: '+ Upload release',
    recentMomoPayouts: 'Recent MoMo payouts',
    zeroFee: 'Zero fee',
    yourCatalogTitle: 'Your Songs & Beats Catalog',
    catalogSub: '{songs} songs · {beats} producer beats earning 90% direct MoMo payouts.',
    uploadShort: '+ Upload',
    uploadHeading: 'Upload Song or Producer Beat',
    uploadSub: 'Sell music downloads or license beats directly to artists with 90% instant MoMo payouts.',
    uploadSongTab: 'Upload Song',
    uploadBeatTab: 'Upload Producer Beat',
    songTitleLabel: 'Song Title',
    beatTitleLabel: 'Beat Title',
    genreLabel: 'Genre',
    cityLabel: 'City',
    durationLabel: 'Duration (MM:SS)',
    trackPriceLabel: 'Track Price (XAF)',
    musicalKeyLabel: 'Musical Key',
    mp3LeaseLabel: 'MP3 Lease (XAF)',
    wavStemsLabel: 'WAV + Stems (XAF)',
    exclusiveLabel: 'Exclusive (XAF)',
    creatorShareNote: 'Your 90% creator payout per {unit}:',
    unitDownload: 'download',
    unitLease: 'MP3 lease',
    publishSong: 'Publish song',
    publishBeat: 'Publish beat to Beats Store',
    payoutLedger: 'Payout Ledger',
    settlementsZeroFee: '{count} settlements · Zero fee',
    tabOverview: 'Overview',
    tabCatalog: 'Catalog',
    tabUpload: 'Upload',
    tabPayouts: 'Payouts',
    momoWalletNetwork: 'MoMo wallet network',
    amountXaf: 'Amount (XAF)',
    availLabel: 'Avail:',
    destination: 'Destination',
    sendInstantPayout: 'Send Instant Payout',
    momoInfoDesc:
      "Buy Cameroonian songs or license producer beats in XAF using MTN Mobile Money, Orange Money, or Fapshi Hosted Checkout with zero buyer fees. 90% settles to the creator's wallet for instant Fapshi MoMo payouts.",
    studioBalanceLive: 'Creator Studio balance (live)',
    close: 'Close',
    playsWord: 'plays',
    buysWord: 'buys',
    licensesWord: 'licenses',
    beatWord: 'Beat',
    songWord: 'Song',
    settledWord: 'Settled',
    // Beat License Tiers
    tierLeaseName: 'Basic MP3 Lease',
    tierLeaseDeliv: 'Untagged 320kbps MP3',
    tierStemsName: 'Premium WAV + Stems',
    tierStemsDeliv: '24-bit WAV + Full Trackout Stems',
    tierExclusiveName: 'Exclusive Rights',
    tierExclusiveDeliv: '24-bit WAV + Stems + Signed Transfer Contract',
  },
  fr: {
    brandSub: 'Musique & Beats · CM',
    navDiscover: 'Découvrir',
    navBeats: 'Boutique Beats',
    navCharts: 'Top Cameroun',
    navLibrary: 'Mes Achats',
    navArtists: 'Artistes & Beatmakers',
    creatorMode: 'Mode Créateur',
    studioCardTitle: 'Studio Artiste & Beats',
    studioCardDesc: 'Vendez vos sons ou beats & encaissez par MoMo',
    searchPlaceholder: 'Rechercher Locko, Makossa, Bikutsi ou un beat...',
    momoDirectPay: 'Fapshi MoMo',
    featuredRelease: 'Sortie à la Une',
    featuredSubtitle: 'EP 5 titres sans perte · Douala',
    playRelease: 'Écouter l’EP',
    pauseRelease: 'Mettre en pause',
    buyEp: 'Acheter l’EP',
    epOwned: 'EP acquis',
    allReleases: 'Toutes les sorties',
    allBeats: 'Tous les beats',
    iconicFresh: 'Classiques & Nouveautés du Cameroun',
    allCameroonSongs: 'Tous les titres du Cameroun',
    matchingSongs: 'Titres trouvés',
    songsLabel: 'titres',
    showFeatured: 'Voir la sélection',
    seeAll: 'Tout voir',
    noSongsMatch: 'Aucun titre ne correspond à votre filtre',
    resetFilters: 'Réinitialiser',
    buyTrack: 'Acheter',
    owned: 'Acquis',
    licensed: 'Licencié',
    producerBeatsTitle: 'Beats & Instrumentales à Licencier',
    producerBeatsSub:
      'Licences MP3 sans tag, WAV + pistes séparées (stems) et exclusivités — 90 % versés au beatmaker.',
    beatsStore: 'Boutique Beats',
    cameroonTop5: 'Top 5 Cameroun',
    updatedHourly: 'Mis à jour chaque heure',
    instantPayoutsTitle: 'Paiements Créateurs Instantanés',
    instantPayoutsDesc:
      '90 % de chaque achat de titre ou licence de beat en XAF arrive directement sur le compte MTN MoMo ou Orange Money de l’artiste ou du producteur.',
    license: 'Licence',
    buy: 'Acheter',
    ownedWav: 'Acquis · WAV',
    beatsMarketplaceEyebrow: 'Marché des Beats & Instrumentales',
    beatsMarketplaceTitle: 'Beats des Producteurs Camerounais',
    beatsMarketplaceSub:
      'Achetez vos licences MP3, WAV 24-bit + stems ou droits exclusifs via MTN MoMo, Orange Money ou Fapshi Checkout.',
    sellYourBeats: 'Vendre vos beats',
    searchBeatsPlaceholder: 'Rechercher un beat, producteur, tonalité (ex. F Minor)...',
    anyBpm: 'Tous BPM',
    noBeatsMatch: 'Aucun beat ne correspond à vos filtres',
    fromPrice: 'Dès',
    stemsShort: 'Stems',
    licenseBeat: 'Licencier',
    forBeatmakers: 'Pour Beatmakers & Producteurs',
    keep90Title: 'Gardez 90 % de chaque licence, pack stems et vente exclusive',
    keep90Desc:
      'Mettez en ligne vos instrumentales WAV, fixez vos tarifs en XAF et retirez instantanément sur MTN MoMo ou Orange Money.',
    uploadABeat: 'Publier un Beat',
    chartsTitle: 'Classement Cameroun',
    chartsSub: 'Classé selon les écoutes vérifiées, achats de titres et licences de beats.',
    all: 'Tout',
    songsTab: 'Chansons',
    beatsTab: 'Beats',
    colRelease: 'Titre',
    colOriginFormat: 'Ville · Format',
    colStreams: 'Écoutes',
    colAction: 'Action',
    libraryTitle: 'Musique & Beats Achetés',
    librarySub: 'Titres WAV sans perte, beats sans tag et reçus Fapshi MoMo vérifiés.',
    libraryEmptyTitle: 'Votre bibliothèque est vide',
    libraryEmptyDesc:
      'Achetez des titres camerounais ou licenciez des beats via MTN MoMo, Orange Money ou Fapshi Checkout pour débloquer vos téléchargements WAV.',
    buySawaEp: 'Acheter l’EP Sawa Romance',
    browseBeatsStore: 'Explorer la Boutique Beats',
    discoverSongs: 'Découvrir les chansons',
    downloadWav: 'Télécharger WAV',
    momoReceipts: 'Reçus de Paiement',
    fullEpLabel: 'EP Complet',
    singleTrackLabel: 'Titre Single',
    artistsProducersTitle: 'Artistes & Producteurs',
    artistsProducersSub:
      'Musiciens et beatmakers camerounais vérifiés recevant 90 % par paiement MoMo direct.',
    artistsTab: 'Artistes',
    producersTab: 'Producteurs',
    roleArtist: 'Artiste',
    roleProducer: 'Producteur',
    roleBoth: 'Artiste & Producteur',
    streamsPerMo: 'écoutes/mois',
    verified: 'Vérifié',
    play: 'Écouter',
    viewBeats: 'Voir les Beats',
    creatorBannerTitle: 'Artiste ou beatmaker au Cameroun ?',
    creatorBannerDesc:
      'Ouvrez le Studio Créateur pour vendre vos sons ou beats et retirer via MTN ou Orange MoMo.',
    openCreatorStudio: 'Ouvrir le Studio',
    // Buy Modal
    modalLicenseBeat: 'Licencier le Beat',
    modalBuyTrack: 'Acheter le Titre',
    selectLicenseTier: 'Choisir le type de licence',
    selectMomoNetwork: 'Choisir le moyen de paiement',
    momoPhoneLabel: 'Numéro MTN MoMo ou Orange Money',
    cardMethodShort: 'Carte',
    cardMethodFull: 'Visa / Mastercard',
    cardholderLabel: 'Nom sur la carte',
    cardNumberLabel: 'Numéro de carte',
    expiryLabel: 'Expiration (MM/AA)',
    cvcLabel: 'CVC',
    cardSecuredHelp: 'Paiement par carte chiffré 3D Secure. Téléchargement immédiat.',
    invalidMomoError: 'Entrez un numéro MoMo camerounais valide (ex. +237 677 412 890).',
    invalidCardNameError: 'Entrez le nom du titulaire de la carte.',
    invalidCardNumberError: 'Entrez un numéro de carte Visa ou Mastercard valide à 16 chiffres.',
    invalidExpiryError: 'Entrez une date d’expiration valide (MM/AA).',
    invalidCvcError: 'Entrez un code CVC valide à 3 ou 4 chiffres.',
    zeroBuyerFeeNote: 'reversés directement à {creator}. Zéro frais acheteur.',
    sendingUssd: 'Envoi de la demande USSD...',
    authorizingCard: 'Autorisation de la carte...',
    payWithMomo: 'Payer {amount} avec MoMo',
    payWithCard: 'Payer {amount} par Carte',
    orBuyFullEp: 'Ou acheter l’EP complet (5 titres) et économiser 40 %',
    paymentApprovedVia: 'Paiement validé via',
    done: 'Terminer',
    // Checkout
    backToDiscover: 'Retour à Découvrir',
    back: 'Retour',
    checkoutTitle: 'Paiement Lungobay',
    checkoutShort: 'Paiement',
    momoSecured: 'MoMo & Carte',
    completePurchase: 'Finaliser votre achat musical',
    checkoutLead:
      'Possédez vos fichiers WAV sans perte et MP3 320kbps à vie. Écoute hors ligne illimitée.',
    chooseFormat: 'Choisir le format',
    fullEpTracks: 'EP Complet ({count} titres)',
    fullEpShort: 'EP Complet ({count})',
    savePercent: '-{percent} %',
    singleTrackOnly: 'Titre Unique',
    oneTrack: '1 titre',
    includedTracks: 'Titres inclus',
    tracksCount: '{count} titres',
    trackCount: '1 titre',
    payWithMobileMoney: 'Détails du paiement',
    mobileMoneyNetwork: 'Moyen de paiement',
    cameroonMomoNumber: 'Numéro MoMo Cameroun',
    momoPhoneShort: 'Numéro MoMo',
    ussdHelp: 'Vous recevrez une notification USSD sur votre téléphone pour confirmer.',
    subtotal: 'Sous-total',
    musicSubtotal: 'Sous-total musique',
    momoTxFee: 'Frais de transaction',
    momoFeeShort: 'Frais',
    totalDue: 'Total à payer',
    total: 'Total',
    directToArtist: '90 % directs à l’artiste :',
    settlesInstantlyTo: 'versés instantanément sur le portefeuille créateur de {artist}.',
    approvingUssd: 'Validation USSD en cours...',
    purchaseComplete: 'Achat confirmé',
    openPurchasedMusic: 'Ouvrir Mes Achats',
    // Studio
    studioTitle: 'Lungobay Studio',
    studioProfileSub: 'Locko · Artiste & Producteur · Douala',
    availableMomoBalance: 'Solde MoMo Disponible',
    instantSettlement: 'Virement instantané',
    songsAndBeatsRev: 'Revenus Chansons & Beats',
    withdrawToMomo: 'Retirer vers MoMo',
    uploadBeatBtn: '+ Publier un Beat',
    streams30d: 'Écoutes (30j)',
    vsLastMo: '+18,4 % vs mois dernier',
    songAndBeatSales: 'Ventes Sons & Beats',
    topEarningCatalog: 'Titres & beats les plus rentables',
    uploadReleaseBtn: '+ Publier',
    recentMomoPayouts: 'Derniers retraits MoMo',
    zeroFee: 'Zéro frais',
    yourCatalogTitle: 'Votre Catalogue Sons & Beats',
    catalogSub: '{songs} titres · {beats} beats générant 90 % de revenus directs par MoMo.',
    uploadShort: '+ Publier',
    uploadHeading: 'Publier une Chanson ou un Beat',
    uploadSub:
      'Vendez vos titres ou licenciez vos instrumentales directement avec 90 % de reversement MoMo.',
    uploadSongTab: 'Publier un Titre',
    uploadBeatTab: 'Publier un Beat',
    songTitleLabel: 'Titre de la chanson',
    beatTitleLabel: 'Nom du Beat',
    genreLabel: 'Genre',
    cityLabel: 'Ville',
    durationLabel: 'Durée (MM:SS)',
    trackPriceLabel: 'Prix du titre (XAF)',
    musicalKeyLabel: 'Tonalité (Key)',
    mp3LeaseLabel: 'Licence MP3 (XAF)',
    wavStemsLabel: 'WAV + Stems (XAF)',
    exclusiveLabel: 'Exclusivité (XAF)',
    creatorShareNote: 'Votre revenu net (90 %) par {unit} :',
    unitDownload: 'téléchargement',
    unitLease: 'licence MP3',
    publishSong: 'Publier le titre',
    publishBeat: 'Publier dans la Boutique Beats',
    payoutLedger: 'Historique des Retraits',
    settlementsZeroFee: '{count} virements · Zéro frais',
    tabOverview: 'Aperçu',
    tabCatalog: 'Catalogue',
    tabUpload: 'Publier',
    tabPayouts: 'Retraits',
    momoWalletNetwork: 'Réseau du compte MoMo',
    amountXaf: 'Montant (XAF)',
    availLabel: 'Dispo :',
    destination: 'Destination',
    sendInstantPayout: 'Envoyer le retrait instantané',
    momoInfoDesc:
      'Achetez des titres camerounais ou licenciez des beats en XAF avec MTN Mobile Money, Orange Money ou Fapshi Checkout sans frais acheteur. 90 % sont crédités au créateur pour un retrait Fapshi MoMo instantané.',
    studioBalanceLive: 'Solde Studio Créateur (en direct)',
    close: 'Fermer',
    playsWord: 'écoutes',
    buysWord: 'achats',
    licensesWord: 'licences',
    beatWord: 'Beat',
    songWord: 'Titre',
    settledWord: 'Payé',
    // Beat License Tiers
    tierLeaseName: 'Licence MP3 Standard',
    tierLeaseDeliv: 'MP3 320kbps sans tag',
    tierStemsName: 'Premium WAV + Stems',
    tierStemsDeliv: 'WAV 24-bit + Pistes séparées (Stems)',
    tierExclusiveName: 'Droits Exclusifs',
    tierExclusiveDeliv: 'WAV 24-bit + Stems + Contrat de cession',
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARY.en;

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  tierInfo: (tier: BeatLicenseTier) => { name: string; deliverables: string };
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'fr' || saved === 'en') return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const setLang = (next: Language) => setLangState(next);

  const t = (key: TranslationKey, vars?: Record<string, string | number>): string => {
    let text: string = DICTIONARY[lang][key] ?? DICTIONARY.en[key];
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replace(`{${k}}`, String(v));
      }
    }
    return text;
  };

  const tierInfo = (tier: BeatLicenseTier) => {
    if (tier === 'lease') {
      return { name: t('tierLeaseName'), deliverables: t('tierLeaseDeliv') };
    }
    if (tier === 'stems') {
      return { name: t('tierStemsName'), deliverables: t('tierStemsDeliv') };
    }
    return { name: t('tierExclusiveName'), deliverables: t('tierExclusiveDeliv') };
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t, tierInfo }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within LanguageProvider');
  }
  return ctx;
}

export function LanguageToggle({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const { lang, setLang } = useI18n();
  const wrapperClass =
    variant === 'dark'
      ? 'inline-flex items-center rounded-md bg-studio-charcoal border border-studio-border p-0.5 shrink-0'
      : 'inline-flex items-center rounded-md bg-white border border-light-outline-variant p-0.5 shrink-0';

  const activeClass =
    variant === 'dark'
      ? 'bg-studio-red text-white'
      : 'bg-studio-black text-white';

  const inactiveClass =
    variant === 'dark'
      ? 'text-studio-muted hover:text-white'
      : 'text-light-on-surface-variant hover:text-light-on-surface';

  return (
    <div role="group" aria-label="Language switch" className={wrapperClass}>
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`px-2 py-1 rounded text-[11px] font-mono font-semibold transition-colors ${
          lang === 'en' ? activeClass : inactiveClass
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('fr')}
        aria-pressed={lang === 'fr'}
        className={`px-2 py-1 rounded text-[11px] font-mono font-semibold transition-colors ${
          lang === 'fr' ? activeClass : inactiveClass
        }`}
      >
        FR
      </button>
    </div>
  );
}
