import { useState, FormEvent } from 'react';
import {
  Ticket,
  Calendar,
  MapPin,
  Search,
  Menu,
  Plus,
  QrCode,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Trash2,
  X,
  Users,
  Mic,
  Loader2,
} from 'lucide-react';
import { AuthUser, EventTicketPass, ShowEvent } from '../types';
import { formatXAF } from '../data/catalog';
import { CoverArt } from './CoverArt';
import { LanguageToggle } from '../i18n';
import { api, ApiError } from '../api/client';
import { AiCoverStudioModal } from './AiCoverStudioModal';

interface EventsViewProps {
  user: AuthUser | null;
  events: ShowEvent[];
  myTickets: EventTicketPass[];
  onBuyTickets: (event: ShowEvent) => void;
  onEventCreated: (event: ShowEvent) => void;
  onEventDeleted: (eventId: string) => void;
  onOpenAuth: () => void;
  onOpenMobileMenu: () => void;
}

export function EventsView({
  user,
  events,
  myTickets,
  onBuyTickets,
  onEventCreated,
  onEventDeleted,
  onOpenAuth,
  onOpenMobileMenu,
}: EventsViewProps) {
  const [cityFilter, setCityFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [aiPosterOpen, setAiPosterOpen] = useState(false);
  const [notice, setNotice] = useState('');

  // Create Show form state
  const [evTitle, setEvTitle] = useState('');
  const [evLineup, setEvLineup] = useState('');
  const [evVenue, setEvVenue] = useState('');
  const [evCity, setEvCity] = useState(user?.city || 'Douala');
  const [evDate, setEvDate] = useState('2027-03-15');
  const [evDoors, setEvDoors] = useState('19:00');
  const [evGenre, setEvGenre] = useState('Afropop & Hip-Hop Live');
  const [evDesc, setEvDesc] = useState('');
  const [regPrice, setRegPrice] = useState('5000');
  const [regCap, setRegCap] = useState('300');
  const [vipPrice, setVipPrice] = useState('15000');
  const [vipCap, setVipCap] = useState('80');
  const [aiPoster, setAiPoster] = useState<{ blobId: string; coverUrl: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [createErr, setCreateErr] = useState('');

  // Gate Scanner state
  const [scanCode, setScanCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<{ ok: boolean; text: string } | null>(null);

  const cities = ['All', 'Douala', 'Yaoundé', 'Buea', 'Bamenda', 'Kribi'];
  const q = search.trim().toLowerCase();

  const filtered = events.filter((ev) => {
    const matchesCity = cityFilter === 'All' || ev.city.toLowerCase() === cityFilter.toLowerCase();
    const matchesSearch =
      !q ||
      ev.title.toLowerCase().includes(q) ||
      ev.lineup.toLowerCase().includes(q) ||
      ev.venue.toLowerCase().includes(q) ||
      ev.city.toLowerCase().includes(q) ||
      ev.promoterName.toLowerCase().includes(q);
    return matchesCity && matchesSearch;
  });

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim() || !evVenue.trim() || !evDate) {
      setCreateErr('Enter show title, venue, and date.');
      return;
    }
    setCreating(true);
    setCreateErr('');
    try {
      const tiers = [
        {
          id: 'regular',
          name: 'Regular Entry',
          price: Math.max(500, parseInt(regPrice || '5000', 10)),
          capacity: Math.max(10, parseInt(regCap || '300', 10)),
          perks: 'General venue access + scannable e-ticket',
        },
        ...(parseInt(vipPrice || '0', 10) > 0
          ? [
              {
                id: 'vip',
                name: 'VIP Front Stage',
                price: Math.max(1000, parseInt(vipPrice || '15000', 10)),
                capacity: Math.max(5, parseInt(vipCap || '80', 10)),
                perks: 'Front-stage VIP access + express gate entry',
              },
            ]
          : []),
      ];
      const res = await api.createEvent({
        title: evTitle.trim(),
        lineup: evLineup.trim() || user?.name || 'Live Cameroon Artists',
        venue: evVenue.trim(),
        city: evCity.trim() || 'Douala',
        eventDate: evDate,
        doorsTime: evDoors || '19:00',
        genreLabel: evGenre.trim() || 'Live Concert',
        description: evDesc.trim(),
        tiers,
        aiCoverBlobId: aiPoster?.blobId || null,
      });
      onEventCreated(res.event);
      setCreateOpen(false);
      setEvTitle('');
      setEvLineup('');
      setEvVenue('');
      setEvDesc('');
      setAiPoster(null);
      setNotice(`Live show "${res.event.title}" published! Fans can now buy tickets via Fapshi MoMo.`);
      window.setTimeout(() => setNotice(''), 5000);
    } catch (err) {
      setCreateErr(err instanceof ApiError ? err.message : 'Could not publish live show.');
    } finally {
      setCreating(false);
    }
  };

  const handleScanSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!scanCode.trim()) return;
    setScanning(true);
    setScanResult(null);
    try {
      const res = await api.checkInTicket(scanCode.trim());
      setScanResult({ ok: true, text: res.message });
      setScanCode('');
    } catch (err) {
      setScanResult({
        ok: false,
        text: err instanceof ApiError ? err.message : 'Ticket verification failed.',
      });
    } finally {
      setScanning(false);
    }
  };

  return (
    <main className="p-4 sm:p-6 lg:p-8 pb-28 flex flex-col gap-6 min-w-0">
      {/* Header */}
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
              LIVE CONCERTS &amp; SHOW PROMOTERS · FAPSHI MOMO E-TICKETS
            </p>
            <h1 className="font-headline text-headline-lg text-light-on-surface mt-0.5">
              Cameroon Live Shows &amp; Tickets
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant mt-1">
              Buy verified concert passes with MTN MoMo &amp; Orange Money, or host your own show as a promoter.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <LanguageToggle variant="light" />
          <button
            type="button"
            onClick={() => (user ? setScannerOpen(true) : onOpenAuth())}
            className="inline-flex items-center gap-1.5 rounded-md bg-white border border-light-outline-variant text-light-on-surface px-3.5 py-2 font-label text-label-sm hover:border-studio-black transition-colors"
          >
            <QrCode className="w-4 h-4 text-studio-red" />
            <span>Gate Scanner</span>
          </button>
          <button
            type="button"
            onClick={() => (user ? setCreateOpen(true) : onOpenAuth())}
            className="inline-flex items-center gap-1.5 rounded-md bg-studio-red text-white px-4 py-2 font-label text-label-sm hover:bg-studio-red-hover transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Host a Show</span>
          </button>
        </div>
      </header>

      {notice && (
        <div className="rounded-md bg-studio-black text-white px-4 py-3 flex items-center gap-2 font-label text-label-sm">
          <CheckCircle2 className="w-4 h-4 text-studio-red shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* My Confirmed E-Tickets Section */}
      {myTickets.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-headline text-title-lg text-light-on-surface flex items-center gap-2">
            <Ticket className="w-5 h-5 text-studio-red" />
            <span>My E-Ticket Passes ({myTickets.length})</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {myTickets.map((tix) => (
              <div
                key={tix.id}
                className="rounded-xl bg-studio-black text-white border border-studio-border p-4 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-title text-title-md text-white truncate">{tix.eventTitle}</p>
                    <p className="font-label text-xs text-studio-muted">
                      {tix.eventDate} · {tix.doorsTime} · {tix.eventVenue}, {tix.eventCity}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase shrink-0 ${
                      tix.checkedIn
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-studio-red text-white'
                    }`}
                  >
                    {tix.checkedIn ? 'Checked In' : 'Valid Pass'}
                  </span>
                </div>

                <div className="rounded-lg bg-studio-elevated border border-dashed border-studio-red/60 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-label text-[10px] text-studio-muted uppercase block">
                      Gate Entry Code · {tix.tierName} (×{tix.quantity})
                    </span>
                    <span className="font-mono text-base font-bold tracking-widest text-white">
                      {tix.ticketCode}
                    </span>
                  </div>
                  <a
                    href={`/api/tickets/${encodeURIComponent(tix.id)}/pass`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded bg-white text-studio-black px-3 py-1.5 font-label text-xs hover:bg-studio-red hover:text-white transition-colors shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Pass</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search & City Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search concerts, artists, venues, or cities..."
            className="w-full rounded-md bg-white border border-light-outline-variant pl-10 pr-4 py-2.5 font-body text-sm text-light-on-surface focus:outline-none focus:border-studio-black"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {cities.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCityFilter(c)}
              className={`rounded-md px-3.5 py-1.5 font-label text-label-sm transition-colors whitespace-nowrap ${
                cityFilter === c
                  ? 'bg-studio-black text-white'
                  : 'bg-white border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Live Shows Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-lg bg-white border border-light-outline-variant p-10 text-center flex flex-col items-center gap-3">
          <Ticket className="w-8 h-8 text-light-on-surface-variant" />
          <p className="font-title text-title-md">No upcoming shows match your filter.</p>
          <button
            type="button"
            onClick={() => {
              setCityFilter('All');
              setSearch('');
            }}
            className="rounded-md bg-studio-black text-white px-4 py-2 font-label text-xs"
          >
            Show All Cameroon Events
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          {filtered.map((ev) => {
            const pctSold =
              ev.totalCapacity > 0
                ? Math.min(100, Math.round((ev.totalSold / ev.totalCapacity) * 100))
                : 0;
            const canDelete = user && (user.id === ev.promoterId || user.isAdmin);
            return (
              <article
                key={ev.id}
                className="rounded-xl bg-white border border-light-outline-variant overflow-hidden flex flex-col justify-between shadow-sm hover:border-light-outline transition-all"
              >
                <div>
                  <div className="relative h-48 bg-studio-black overflow-hidden">
                    <CoverArt
                      src={ev.cover}
                      alt={ev.title}
                      className="w-full h-full object-cover opacity-90"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="rounded-full bg-studio-red text-white px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                        {ev.eventDate} · {ev.doorsTime}
                      </span>
                      <span className="rounded-full bg-black/70 backdrop-blur-sm text-white px-2.5 py-0.5 font-label text-[11px]">
                        {ev.city}
                      </span>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        title="Remove show"
                        onClick={async () => {
                          if (!window.confirm(`Remove "${ev.title}" from Live Shows?`)) return;
                          try {
                            await api.deleteEvent(ev.id);
                            onEventDeleted(ev.id);
                          } catch {
                            // ignore
                          }
                        }}
                        className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/70 text-white hover:bg-studio-red flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <div className="absolute bottom-3 inset-x-4 text-white">
                      <p className="font-mono text-[11px] text-amber-300 uppercase tracking-wide">
                        {ev.genreLabel}
                      </p>
                      <h2 className="font-headline text-xl leading-snug line-clamp-2">{ev.title}</h2>
                    </div>
                  </div>

                  <div className="p-4 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-light-on-surface-variant">
                      <span className="inline-flex items-center gap-1 font-medium text-light-on-surface">
                        <MapPin className="w-3.5 h-3.5 text-studio-red" />
                        {ev.venue}, {ev.city}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Mic className="w-3.5 h-3.5 text-studio-red" />
                        {ev.lineup}
                      </span>
                    </div>

                    <p className="font-body text-xs text-light-on-surface-variant line-clamp-2">
                      {ev.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {ev.tiers.map((tier) => (
                        <span
                          key={tier.id}
                          className="rounded bg-light-surface-container-low border border-light-outline-variant px-2 py-0.5 font-mono text-[11px] text-light-on-surface tabular-nums"
                        >
                          {tier.name}: {formatXAF(tier.price)}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3.5 border-t border-light-outline-variant bg-light-surface-container-low/40 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-label text-xs text-light-on-surface truncate">
                      By {ev.promoterName}
                    </p>
                    <p className="font-mono text-[11px] text-light-on-surface-variant flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      <span>
                        {ev.totalSold}/{ev.totalCapacity} passes claimed ({pctSold}%)
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={ev.status === 'sold_out'}
                    onClick={() => onBuyTickets(ev)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-studio-red text-white px-4 py-2 font-label text-xs hover:bg-studio-red-hover transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 tabular-nums"
                  >
                    <Ticket className="w-3.5 h-3.5" />
                    <span>
                      {ev.status === 'sold_out'
                        ? 'Sold Out'
                        : `Tickets · From ${formatXAF(ev.minPrice)}`}
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Promoter CTA Banner */}
      <section className="rounded-xl bg-studio-black text-white border border-studio-border p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-xl">
          <span className="font-label text-xs text-studio-red uppercase tracking-wider">
            For Cameroon Show Promoters &amp; Event Organizers
          </span>
          <h2 className="font-headline text-title-lg text-white mt-0.5">
            Sell Concert Tickets Directly via MTN MoMo &amp; Orange Money
          </h2>
          <p className="font-body text-sm text-studio-muted mt-1">
            Publish concerts in minutes, generate free AI show posters, verify scannable{' '}
            <code>LB-TIX</code> passes at the door, and withdraw ticket proceeds straight to MoMo via Fapshi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (user ? setCreateOpen(true) : onOpenAuth())}
            className="rounded-md bg-studio-red text-white px-5 py-2.5 font-label text-label-sm hover:bg-studio-red-hover"
          >
            Create Live Show
          </button>
          <button
            type="button"
            onClick={() => (user ? setScannerOpen(true) : onOpenAuth())}
            className="rounded-md bg-studio-elevated border border-studio-border text-white px-4 py-2.5 font-label text-label-sm hover:border-studio-red"
          >
            Open Gate Scanner
          </button>
        </div>
      </section>

      {/* Create Live Show Modal (Promoter Tool) */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !creating) setCreateOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="w-full max-w-xl rounded-xl bg-white border border-light-outline-variant p-6 flex flex-col gap-4 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-headline text-title-lg">Host a Live Show on Lungobay</h3>
                <p className="font-body text-xs text-light-on-surface-variant">
                  Sell tickets via Fapshi MoMo · Instant e-tickets &amp; gate check-in
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="w-8 h-8 rounded-md hover:bg-light-surface-container-low flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Show Title *</label>
                <input
                  type="text"
                  required
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder="e.g. Douala Afrobeats Summer Festival"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">
                  Performing Artists / Lineup
                </label>
                <input
                  type="text"
                  value={evLineup}
                  onChange={(e) => setEvLineup(e.target.value)}
                  placeholder="e.g. Kezzy West · Chaze Black Hero · Daphne"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Venue *</label>
                <input
                  type="text"
                  required
                  value={evVenue}
                  onChange={(e) => setEvVenue(e.target.value)}
                  placeholder="e.g. CanalOlympia Bessengue"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">City *</label>
                <input
                  type="text"
                  required
                  value={evCity}
                  onChange={(e) => setEvCity(e.target.value)}
                  placeholder="Douala"
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Event Date *</label>
                <input
                  type="date"
                  required
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Doors Time</label>
                <input
                  type="time"
                  value={evDoors}
                  onChange={(e) => setEvDoors(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Show Category / Genre</label>
                <input
                  type="text"
                  value={evGenre}
                  onChange={(e) => setEvGenre(e.target.value)}
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">Description</label>
                <textarea
                  rows={2}
                  value={evDesc}
                  onChange={(e) => setEvDesc(e.target.value)}
                  placeholder="Tell fans what to expect at the show..."
                  className="rounded-md border border-light-outline-variant px-3 py-2 font-body text-sm resize-none"
                />
              </div>
            </div>

            {/* Ticket Tiers */}
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="font-label text-[11px]">Regular Price (XAF)</label>
                <input
                  type="number"
                  min={500}
                  value={regPrice}
                  onChange={(e) => setRegPrice(e.target.value)}
                  className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-[11px]">Regular Seats</label>
                <input
                  type="number"
                  min={10}
                  value={regCap}
                  onChange={(e) => setRegCap(e.target.value)}
                  className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-[11px]">VIP Price (XAF)</label>
                <input
                  type="number"
                  min={0}
                  value={vipPrice}
                  onChange={(e) => setVipPrice(e.target.value)}
                  className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-[11px]">VIP Seats</label>
                <input
                  type="number"
                  min={0}
                  value={vipCap}
                  onChange={(e) => setVipCap(e.target.value)}
                  className="rounded border border-light-outline-variant bg-white px-2.5 py-1.5 font-mono text-xs"
                />
              </div>
            </div>

            {/* Optional Free AI Show Poster */}
            <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-light-outline-variant p-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {aiPoster && (
                  <img
                    src={aiPoster.coverUrl}
                    alt="AI Show Poster"
                    className="w-10 h-10 rounded object-cover shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <p className="font-label text-xs text-light-on-surface">
                    {aiPoster ? 'AI Show Poster Ready' : 'Show Poster Artwork (Optional)'}
                  </p>
                  <p className="font-body text-[11px] text-light-on-surface-variant">
                    Generate a free AI poster or let Lungobay auto-create one.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAiPosterOpen(true)}
                className="inline-flex items-center gap-1 rounded bg-studio-black text-white px-3 py-1.5 font-label text-xs hover:bg-studio-red shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Free AI Poster</span>
              </button>
            </div>

            {createErr && <p className="font-body text-xs text-studio-red">{createErr}</p>}

            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-studio-red text-white py-3 font-label text-label-lg hover:bg-studio-red-hover disabled:opacity-60"
            >
              {creating && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{creating ? 'Publishing Show...' : 'Publish Live Show & Start Selling Tickets'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Promoter Gate Check-In Scanner Modal */}
      {scannerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setScannerOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-light-outline-variant p-6 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-studio-red" />
                <h3 className="font-headline text-title-lg">Promoter Gate Check-In</h3>
              </div>
              <button
                type="button"
                onClick={() => setScannerOpen(false)}
                className="w-8 h-8 rounded-md hover:bg-light-surface-container-low flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="font-body text-xs text-light-on-surface-variant">
              Enter or scan a fan&apos;s <code>LB-TIX-...</code> ticket pass code at the door to verify authenticity and prevent duplicate entry.
            </p>
            <form onSubmit={(e) => void handleScanSubmit(e)} className="flex gap-2">
              <input
                type="text"
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value.toUpperCase())}
                placeholder="LB-TIX-A1B2C3"
                className="flex-1 rounded-md border border-light-outline-variant px-3 py-2.5 font-mono text-sm uppercase tracking-wider"
              />
              <button
                type="submit"
                disabled={scanning}
                className="rounded-md bg-studio-black text-white px-4 py-2.5 font-label text-xs hover:bg-studio-red disabled:opacity-60"
              >
                {scanning ? '...' : 'Verify'}
              </button>
            </form>
            {scanResult && (
              <div
                className={`rounded-lg p-3.5 flex items-start gap-2.5 text-xs ${
                  scanResult.ok
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border border-red-200 text-studio-red'
                }`}
              >
                {scanResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{scanResult.text}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Optional Free AI Show Poster Modal */}
      <AiCoverStudioModal
        open={aiPosterOpen}
        defaultTitle={evTitle || 'Live Concert'}
        defaultArtist={evLineup || user?.name || 'Lungobay Live'}
        defaultGenre={evGenre || 'Live Concert'}
        defaultCity={evCity || 'Douala'}
        onClose={() => setAiPosterOpen(false)}
        onSelectCover={(res) => setAiPoster({ blobId: res.blobId, coverUrl: res.coverUrl })}
      />
    </main>
  );
}
