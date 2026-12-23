import { useState } from 'react';
import {
  FileText,
  ShieldCheck,
  Lock,
  Ticket,
  Menu,
  Map as MapIcon,
  Compass,
  Sliders,
  TrendingUp,
  Library,
  Mic,
  Crown,
  Shield,
  ExternalLink,
  ArrowRight,
  Music2,
  Scale,
} from 'lucide-react';
import { AppView, ArtistProfile, PlatformFeeConfig, ShowEvent } from '../types';
import { LanguageToggle } from '../i18n';

interface TermsAndPolicyViewProps {
  feeConfig: PlatformFeeConfig | null;
  onNavigate: (view: AppView) => void;
  onOpenMobileMenu: () => void;
}

export function TermsAndPolicyView({
  feeConfig,
  onNavigate,
  onOpenMobileMenu,
}: TermsAndPolicyViewProps) {
  const [section, setSection] = useState<'terms' | 'privacy' | 'tickets_copyright'>('terms');

  const fapshiPct = feeConfig?.fapshiCollectionFeePct ?? 3;
  const songPct = feeConfig?.songPlatformProfitPct ?? 7;
  const beatPct = feeConfig?.beatPlatformProfitPct ?? 12;
  const ticketPct = feeConfig?.ticketPlatformProfitPct ?? 8;
  const mtnPct = feeConfig?.mtnMomoFeePct ?? 1.5;
  const orangePct = feeConfig?.orangeMomoFeePct ?? 1.5;

  return (
    <main className="p-4 sm:p-6 lg:p-8 pb-28 flex flex-col gap-6 min-w-0">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden w-10 h-10 rounded-md bg-white border border-light-outline-variant flex items-center justify-center shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <p className="font-label text-label-sm text-studio-red">
              LUNGOBAY CAMEROON · LEGAL &amp; COMPLIANCE
            </p>
            <h1 className="font-headline text-headline-lg text-light-on-surface mt-0.5">
              Terms of Service &amp; Privacy Policy
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              Last updated: December 23, 2026 · Applicable to Listeners, Artists, Beatmakers &amp; Show Promoters.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle variant="light" />
          <button
            type="button"
            onClick={() => onNavigate('sitemap')}
            className="inline-flex items-center gap-1.5 rounded-md bg-white border border-light-outline-variant px-3.5 py-2 font-label text-xs text-light-on-surface hover:border-studio-black"
          >
            <MapIcon className="w-3.5 h-3.5 text-studio-red" />
            <span>Site Map</span>
          </button>
        </div>
      </header>

      {/* Policy Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1.5 bg-white border border-light-outline-variant p-1 rounded-lg self-start">
        {[
          { id: 'terms' as const, label: 'Terms of Service', icon: Scale },
          { id: 'privacy' as const, label: 'Privacy Policy', icon: Lock },
          { id: 'tickets_copyright' as const, label: 'Tickets, Rights & Refunds', icon: ShieldCheck },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 font-label text-xs transition-colors ${
              section === id
                ? 'bg-studio-black text-white'
                : 'text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container-low'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {section === 'terms' && (
        <article className="rounded-xl bg-white border border-light-outline-variant p-6 sm:p-8 flex flex-col gap-6 font-body text-sm text-light-on-surface leading-relaxed">
          <section className="flex flex-col gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              1. Acceptance of Terms &amp; Platform Scope
            </h2>
            <p className="text-light-on-surface-variant">
              By accessing, streaming audio, purchasing songs or beat licenses, buying live show tickets, or
              publishing content on <strong>Lungobay</strong>, you agree to these Terms of Service in compliance
              with Cameroonian electronic commerce regulations (Law No. 2010/021) and OHADA commercial standards.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              2. Account Tiers (Free, Featured &amp; Gold)
            </h2>
            <ul className="list-disc pl-5 text-light-on-surface-variant space-y-1">
              <li>
                <strong>Free Accounts (0 XAF/mo):</strong> Stream all HD music, purchase songs/beats/tickets via
                Fapshi MoMo, use the Free AI Cover Art Studio, and upload up to 3 releases.
              </li>
              <li>
                <strong>Featured Accounts (5,000 XAF/mo):</strong> Featured spotlight badge, priority discovery
                placement, up to 25 HD uploads, and 2% reduced platform commission.
              </li>
              <li>
                <strong>Gold Accounts (15,000 XAF/mo):</strong> Unlimited HD uploads, lowest platform commission
                (up to 50% off), 0% platform withdrawal surcharge, and 10% automatic member discount on songs &amp;
                beats.
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              3. Fapshi Mobile Money Payments, Commissions &amp; Payouts
            </h2>
            <p className="text-light-on-surface-variant">
              All Mobile Money collections (MTN MoMo, Orange Money, Fapshi Hosted Checkout) and creator/promoter
              payouts are processed through the <strong>Fapshi Payment Gateway</strong>:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 font-mono text-xs">
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3">
                <span className="text-light-on-surface-variant block">Fapshi Collection Fee</span>
                <strong className="text-base text-light-on-surface">{fapshiPct}%</strong>
              </div>
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3">
                <span className="text-light-on-surface-variant block">Songs / EPs Commission</span>
                <strong className="text-base text-studio-red">{songPct}%</strong>
              </div>
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3">
                <span className="text-light-on-surface-variant block">Producer Beats Commission</span>
                <strong className="text-base text-studio-red">{beatPct}%</strong>
              </div>
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3">
                <span className="text-light-on-surface-variant block">Show Tickets Commission</span>
                <strong className="text-base text-studio-red">{ticketPct}%</strong>
              </div>
            </div>
            <p className="text-light-on-surface-variant text-xs pt-1">
              Creator &amp; Promoter withdrawals to Mobile Money incur standard operator cashout fees (MTN MoMo{' '}
              {mtnPct}%, Orange Money {orangePct}%) and are bounded by Fapshi limits (100 – 500,000 XAF per
              disbursement).
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              4. Music Licensing &amp; Optional AI Cover Art
            </h2>
            <p className="text-light-on-surface-variant">
              Purchasing a song grants permanent personal listening and lossless re-download access inside your
              Lungobay Library. Beat licenses grant commercial usage rights strictly according to the selected tier
              (MP3 Lease, WAV + Trackout Stems, or Exclusive Rights). Artwork created with Lungobay&apos;s optional
              <strong> Free AI Cover Art Studio</strong> may be used royalty-free for releases hosted on Lungobay
              and partner streaming platforms.
            </p>
          </section>
        </article>
      )}

      {section === 'privacy' && (
        <article className="rounded-xl bg-white border border-light-outline-variant p-6 sm:p-8 flex flex-col gap-6 font-body text-sm text-light-on-surface leading-relaxed">
          <section className="flex flex-col gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              1. Information We Collect
            </h2>
            <ul className="list-disc pl-5 text-light-on-surface-variant space-y-1">
              <li>
                <strong>Account Data:</strong> Display/artist name, email address, city, creator role, and securely
                salted `scrypt` password hashes.
              </li>
              <li>
                <strong>Payment &amp; Payout Metadata:</strong> Masked Cameroon Mobile Money numbers, Fapshi
                transaction references, and order receipts. Lungobay never sees or stores your MTN/Orange MoMo PIN.
              </li>
              <li>
                <strong>Ownership Authenticity Records:</strong> Legal rights holder names, ISRC codes, SHA-256
                audio master fingerprints, and uploaded proof certificates (SONACAM/SOCILADRA, DAW stems, split
                sheets) used strictly for copyright verification.
              </li>
              <li>
                <strong>Listening &amp; Ticketing Preferences:</strong> Liked songs, purchased library entitlements,
                and confirmed concert e-ticket codes (`LB-TIX-...`).
              </li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              2. How We Store &amp; Protect Your Data
            </h2>
            <p className="text-light-on-surface-variant">
              All catalog media, ownership proofs, transaction ledgers, and e-tickets are stored in Lungobay&apos;s
              ACID-durable SQLite database (`WAL` + `FULL` synchronous mode) with atomic hot backup snapshots and
              HTTP-only session cookies. Signed download tokens expire automatically and are scoped to verified
              buyers only.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              3. Third-Party Services &amp; Your Rights
            </h2>
            <p className="text-light-on-surface-variant">
              Mobile Money transactions are routed through Fapshi (Cameroon). You may update your artist/promoter
              profile, replace your MoMo payout number, remove uploaded tracks or shows, or request full account
              deletion by contacting <strong>support@lungobay.cm</strong>.
            </p>
          </section>
        </article>
      )}

      {section === 'tickets_copyright' && (
        <article className="rounded-xl bg-white border border-light-outline-variant p-6 sm:p-8 flex flex-col gap-6 font-body text-sm text-light-on-surface leading-relaxed">
          <section className="flex flex-col gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              <span>Copyright Ownership Authenticity Gate</span>
            </h2>
            <p className="text-light-on-surface-variant">
              To protect Cameroonian artists and producers from unauthorized re-uploads, every newly uploaded song
              or beat undergoes automatic <strong>SHA-256 master audio duplicate detection</strong> and requires a
              legal copyright attestation plus proof (SONACAM/SOCILADRA certificate, ISRC, DAW stems, split sheet,
              or ID declaration). Unverified uploads remain locked from commercial checkout until approved by
              Lungobay Rights Administrators.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface flex items-center gap-2">
              <Ticket className="w-5 h-5 text-studio-red" />
              <span>Show Promoters, E-Tickets &amp; Refund Policy</span>
            </h2>
            <ul className="list-disc pl-5 text-light-on-surface-variant space-y-1">
              <li>
                <strong>Single-Use Scannable Passes:</strong> Each confirmed ticket generates a unique{' '}
                <code>LB-TIX-XXXXXX</code> code. Once scanned via the Lungobay Promoter Gate Scanner, the pass is
                marked checked-in and cannot be reused.
              </li>
              <li>
                <strong>Show Cancellations &amp; Postponements:</strong> Show Promoters are responsible for honoring
                announced venues, dates, and lineups. If an event is cancelled by the promoter, buyers are entitled
                to a refund from the event&apos;s ticket escrow or transfer to the rescheduled date.
              </li>
              <li>
                <strong>Digital Audio Downloads:</strong> Because lossless audio and beat stems are delivered
                instantly upon Fapshi payment confirmation, digital music purchases are non-refundable once
                unlocked, except in cases of verified duplicate billing or copyright takedown.
              </li>
            </ul>
          </section>
        </article>
      )}
    </main>
  );
}

interface SiteMapViewProps {
  artists: ArtistProfile[];
  events: ShowEvent[];
  trackCount: number;
  onNavigate: (view: AppView) => void;
  onOpenStudio: () => void;
  onOpenPlans: () => void;
  onOpenMobileMenu: () => void;
}

export function SiteMapView({
  artists,
  events,
  trackCount,
  onNavigate,
  onOpenStudio,
  onOpenPlans,
  onOpenMobileMenu,
}: SiteMapViewProps) {
  return (
    <main className="p-4 sm:p-6 lg:p-8 pb-28 flex flex-col gap-6 min-w-0">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden w-10 h-10 rounded-md bg-white border border-light-outline-variant flex items-center justify-center shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div>
            <p className="font-label text-label-sm text-studio-red">LUNGOBAY DIRECTORY &amp; SEO INDEX</p>
            <h1 className="font-headline text-headline-lg text-light-on-surface mt-0.5">
              Lungobay Site Map
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              Complete directory of all streaming sections, live Cameroon shows, creator tools, and legal policies.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle variant="light" />
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md bg-studio-black text-white px-3.5 py-2 font-mono text-xs hover:bg-studio-red transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>/sitemap.xml</span>
          </a>
        </div>
      </header>

      {/* Primary Platform Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Column 1: Music & Discovery */}
        <section className="rounded-xl bg-white border border-light-outline-variant p-5 flex flex-col gap-3">
          <h2 className="font-headline text-title-md flex items-center gap-2 text-light-on-surface">
            <Music2 className="w-4 h-4 text-studio-red" />
            <span>Music Streaming &amp; Store ({trackCount} Releases)</span>
          </h2>
          <div className="flex flex-col divide-y divide-light-outline-variant">
            {[
              { view: 'discover' as AppView, label: 'Discover Cameroon Music (Home)', icon: Compass },
              { view: 'beats' as AppView, label: 'Producer Beats & Stems Marketplace', icon: Sliders },
              { view: 'charts' as AppView, label: 'Cameroon Live Charts (Douala, Yaoundé, Buea, Bamenda)', icon: TrendingUp },
              { view: 'library' as AppView, label: 'My Library, Liked Songs & Lossless Re-Downloads', icon: Library },
              { view: 'artists' as AppView, label: `Verified Cameroonian Artists & Producers (${artists.length})`, icon: Mic },
            ].map(({ view, label, icon: Icon }) => (
              <button
                key={view}
                type="button"
                onClick={() => onNavigate(view)}
                className="py-2.5 flex items-center justify-between gap-2 text-left hover:text-studio-red transition-colors"
              >
                <span className="inline-flex items-center gap-2 font-body text-sm">
                  <Icon className="w-4 h-4 text-studio-red shrink-0" />
                  <span>{label}</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
              </button>
            ))}
          </div>
        </section>

        {/* Column 2: Live Shows & Promoters */}
        <section className="rounded-xl bg-white border border-light-outline-variant p-5 flex flex-col gap-3">
          <h2 className="font-headline text-title-md flex items-center gap-2 text-light-on-surface">
            <Ticket className="w-4 h-4 text-studio-red" />
            <span>Live Shows &amp; Promoter Ticketing ({events.length} Upcoming)</span>
          </h2>
          <div className="flex flex-col divide-y divide-light-outline-variant">
            <button
              type="button"
              onClick={() => onNavigate('events')}
              className="py-2.5 flex items-center justify-between gap-2 text-left hover:text-studio-red transition-colors"
            >
              <span className="font-label text-sm">Browse All Live Cameroon Shows &amp; Buy MoMo Tickets</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </button>
            {events.slice(0, 5).map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => onNavigate('events')}
                className="py-2 flex items-center justify-between gap-2 text-left hover:text-studio-red transition-colors"
              >
                <span className="font-body text-xs truncate">
                  {ev.title} — <span className="text-light-on-surface-variant">{ev.city} ({ev.eventDate})</span>
                </span>
                <ArrowRight className="w-3 h-3 shrink-0 opacity-50" />
              </button>
            ))}
          </div>
        </section>

        {/* Column 3: Creators, AI Studio & Admin */}
        <section className="rounded-xl bg-white border border-light-outline-variant p-5 flex flex-col gap-3">
          <h2 className="font-headline text-title-md flex items-center gap-2 text-light-on-surface">
            <Crown className="w-4 h-4 text-amber-500" />
            <span>Creator Studio, Accounts &amp; Admin</span>
          </h2>
          <div className="flex flex-col divide-y divide-light-outline-variant">
            <button
              type="button"
              onClick={() => onNavigate('mastering')}
              className="py-2.5 flex items-center justify-between gap-2 text-left hover:text-studio-red"
            >
              <span className="font-body text-sm">Mix &amp; Mastering Studio (Ozone Online Mastering Console &amp; Stem Submissions)</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </button>
            <button
              type="button"
              onClick={onOpenStudio}
              className="py-2.5 flex items-center justify-between gap-2 text-left hover:text-studio-red"
            >
              <span className="font-body text-sm">Artist &amp; Producer Studio (Uploads, Free AI Cover Art, MoMo Payouts)</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </button>
            <button
              type="button"
              onClick={onOpenPlans}
              className="py-2.5 flex items-center justify-between gap-2 text-left hover:text-studio-red"
            >
              <span className="font-body text-sm">Membership Plans: Free, Featured &amp; Gold Accounts</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="py-2.5 flex items-center justify-between gap-2 text-left hover:text-studio-red"
            >
              <span className="inline-flex items-center gap-2 font-body text-sm">
                <Shield className="w-4 h-4 text-studio-red" />
                <span>Admin Control Panel (Rights Verification, Fees, Safe DB Backups)</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </button>
          </div>
        </section>

        {/* Column 4: Legal, Policies & Machine-Readable SEO */}
        <section className="rounded-xl bg-white border border-light-outline-variant p-5 flex flex-col gap-3">
          <h2 className="font-headline text-title-md flex items-center gap-2 text-light-on-surface">
            <FileText className="w-4 h-4 text-studio-red" />
            <span>Policies, Legal &amp; Crawler Feeds</span>
          </h2>
          <div className="flex flex-col divide-y divide-light-outline-variant">
            <button
              type="button"
              onClick={() => onNavigate('legal')}
              className="py-2.5 flex items-center justify-between gap-2 text-left hover:text-studio-red"
            >
              <span className="font-body text-sm">Terms of Service, Privacy Policy &amp; Refund Rules</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </button>
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noreferrer"
              className="py-2.5 flex items-center justify-between gap-2 text-left hover:text-studio-red"
            >
              <span className="font-mono text-xs">XML Sitemap (/sitemap.xml)</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </a>
            <a
              href="/robots.txt"
              target="_blank"
              rel="noreferrer"
              className="py-2.5 flex items-center justify-between gap-2 text-left hover:text-studio-red"
            >
              <span className="font-mono text-xs">Search Engine Robots (/robots.txt)</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </a>
          </div>
        </section>
      </div>

      {/* Directory of Cameroon Artists on Lungobay */}
      <section className="rounded-xl bg-white border border-light-outline-variant p-5 flex flex-col gap-3">
        <h2 className="font-headline text-title-md text-light-on-surface">
          Featured Cameroon Artists &amp; Producers Directory ({artists.length})
        </h2>
        <div className="flex flex-wrap gap-2">
          {artists.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => onNavigate('artists')}
              className="rounded-full bg-light-surface-container-low border border-light-outline-variant px-3 py-1 font-label text-xs text-light-on-surface hover:border-studio-red hover:text-studio-red transition-colors"
            >
              {a.name} · {a.city}
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
