import { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  Loader2,
  RefreshCw,
  Check,
  Wand2,
  Zap,
  Image as ImageIcon,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import { useI18n } from '../i18n';

export type AiStyleOptionId =
  | 'afro_luxury'
  | 'douala_neon'
  | 'makossa_vinyl'
  | 'bamenda_trap'
  | 'minimal_apple'
  | 'abstract_wave';

interface AiCoverStudioModalProps {
  open: boolean;
  defaultTitle: string;
  defaultArtist: string;
  defaultGenre: string;
  defaultCity: string;
  onClose: () => void;
  onSelectCover: (result: { blobId: string; coverUrl: string; provider: string }) => void;
}

const STYLE_CARDS: Array<{
  id: AiStyleOptionId;
  label: string;
  desc: string;
  gradient: string;
}> = [
  {
    id: 'afro_luxury',
    label: 'Afro-Luxury',
    desc: 'Gold & Obsidian',
    gradient: 'linear-gradient(135deg, #09090b 0%, #7c2d12 65%, #f59e0b 100%)',
  },
  {
    id: 'douala_neon',
    label: 'Douala Neon',
    desc: 'Cyberpunk Night',
    gradient: 'linear-gradient(135deg, #070615 0%, #581c87 60%, #ec4899 100%)',
  },
  {
    id: 'makossa_vinyl',
    label: 'Makossa Vinyl',
    desc: 'Retro 70s Sleeve',
    gradient: 'linear-gradient(135deg, #1c120c 0%, #b45309 65%, #fbbf24 100%)',
  },
  {
    id: 'bamenda_trap',
    label: 'Bamenda Trap',
    desc: 'Crimson & Chrome',
    gradient: 'linear-gradient(135deg, #09090b 0%, #450a0a 60%, #c8102e 100%)',
  },
  {
    id: 'minimal_apple',
    label: 'Minimal Editorial',
    desc: 'Apple Music Clean',
    gradient: 'linear-gradient(135deg, #111114 0%, #27272a 65%, #c8102e 100%)',
  },
  {
    id: 'abstract_wave',
    label: '3D Soundwave',
    desc: 'Iridescent Audio',
    gradient: 'linear-gradient(135deg, #05080f 0%, #164e63 60%, #10b981 100%)',
  },
];

const QUICK_PROMPTS = [
  'Golden sunset over Mount Cameroon & Buea hills, Afrobeats luxury vibe',
  'Neon rain streets in Douala at midnight, cinematic cyberpunk album art',
  'Misty Bamenda mountain skyline with crimson spotlight, bold hip-hop cover',
  'Minimalist studio vinyl sculpture with warm analog grain and gold leaf',
];

export function AiCoverStudioModal({
  open,
  defaultTitle,
  defaultArtist,
  defaultGenre,
  defaultCity,
  onClose,
  onSelectCover,
}: AiCoverStudioModalProps) {
  const { lang } = useI18n();
  const [title, setTitle] = useState(defaultTitle || 'New Release');
  const [artist, setArtist] = useState(defaultArtist || '');
  const [style, setStyle] = useState<AiStyleOptionId>('afro_luxury');
  const [customPrompt, setCustomPrompt] = useState('');
  const [mode, setMode] = useState<'auto' | 'instant'>('auto');
  const [includeText, setIncludeText] = useState(true);
  const [explicitBadge, setExplicitBadge] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{
    blobId: string;
    coverUrl: string;
    provider: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(defaultTitle || 'New Release');
      setArtist(defaultArtist || '');
      setError('');
    }
  }, [open, defaultTitle, defaultArtist]);

  if (!open) return null;

  const handleGenerate = async () => {
    setGenerating(true);
    setError('');
    try {
      const res = await api.generateAiCover({
        title: title.trim() || defaultTitle || 'Untitled Release',
        artist: artist.trim() || defaultArtist,
        genre: defaultGenre || 'Afropop',
        city: defaultCity || 'Cameroon',
        style,
        prompt: customPrompt.trim() || undefined,
        mode,
        includeText,
        explicitBadge,
      });
      setPreview({
        blobId: res.blobId,
        coverUrl: res.coverUrl,
        provider: res.provider,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not generate AI cover art.');
    } finally {
      setGenerating(false);
    }
  };

  const activeStyleCard = STYLE_CARDS.find((s) => s.id === style) || STYLE_CARDS[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Free AI Cover Art Generator"
      onClick={(e) => {
        if (e.target === e.currentTarget && !generating) onClose();
      }}
    >
      <div className="w-full max-w-3xl rounded-xl bg-white border border-light-outline-variant shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-studio-black text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-studio-border">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-studio-red text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-headline text-title-lg text-white truncate">
                  {lang === 'fr' ? 'Studio Pochette IA Gratuit' : 'Free AI Cover Art Studio'}
                </h2>
                <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 px-2 py-0.5 font-mono text-[10px] uppercase shrink-0">
                  FREE · OPTIONAL
                </span>
              </div>
              <p className="font-body text-xs text-studio-muted truncate">
                {lang === 'fr'
                  ? 'Comme DistroKid : créez une pochette 1000×1000 gratuite ou utilisez la vôtre.'
                  : 'Just like DistroKid — generate free 1000×1000 release artwork or upload your own anytime.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            aria-label="Close AI Cover Studio"
            className="w-8 h-8 rounded-md hover:bg-studio-elevated flex items-center justify-center text-studio-muted hover:text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-[0.95fr_1.05fr] gap-5 items-start">
          {/* Left: Square Live Preview */}
          <div className="flex flex-col gap-3">
            <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-light-outline-variant bg-studio-black shadow-lg">
              {preview ? (
                <img
                  src={preview.coverUrl}
                  alt={`${title} AI Cover Art`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white relative"
                  style={{ background: activeStyleCard.gradient }}
                >
                  <Wand2 className="w-10 h-10 mb-3 opacity-85" />
                  <p className="font-headline text-xl leading-tight">
                    {title || 'Your Release Title'}
                  </p>
                  <p className="font-label text-xs text-white/75 mt-1">{artist || 'Artist Name'}</p>
                  <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-black/45 border border-white/20 px-3 py-1 font-mono text-[11px]">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>1000 × 1000 · {activeStyleCard.label}</span>
                  </span>
                </div>
              )}

              {generating && (
                <div className="absolute inset-0 bg-black/70 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-white">
                  <Loader2 className="w-8 h-8 animate-spin text-studio-red" />
                  <p className="font-label text-xs">
                    {mode === 'instant' ? 'Rendering Studio Artwork...' : 'Creating Free AI Cover Art...'}
                  </p>
                </div>
              )}
            </div>

            {preview && (
              <div className="flex items-center justify-between text-[11px] font-mono text-light-on-surface-variant bg-light-surface-container-low border border-light-outline-variant rounded-md px-3 py-2">
                <span>Engine: {preview.provider}</span>
                <span className="text-emerald-700 font-semibold">0 XAF · Saved in Vault</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerate()}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-studio-black text-white px-4 py-2.5 font-label text-label-sm hover:bg-studio-red transition-colors disabled:opacity-60"
              >
                {preview ? <RefreshCw className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                <span>{preview ? 'Regenerate (Free)' : 'Generate Free AI Cover'}</span>
              </button>

              {preview && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => {
                    onSelectCover(preview);
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 text-white px-4 py-2.5 font-label text-label-sm hover:bg-emerald-700 transition-colors"
                >
                  <Check className="w-4 h-4" />
                  <span>Use Cover</span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Controls */}
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">
                  Cover Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Song / Beat Title"
                  className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-body text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="font-label text-xs text-light-on-surface-variant">
                  Artist Name
                </label>
                <input
                  type="text"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  placeholder="Artist / Producer"
                  className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-body text-sm"
                />
              </div>
            </div>

            {/* 6 Curated Styles */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-xs text-light-on-surface-variant">
                Art Direction Style
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {STYLE_CARDS.map((card) => {
                  const active = style === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setStyle(card.id)}
                      className={`rounded-lg p-2 text-left border transition-all ${
                        active
                          ? 'border-studio-red ring-2 ring-studio-red/25 bg-light-surface-container-low'
                          : 'border-light-outline-variant bg-white hover:border-studio-black'
                      }`}
                    >
                      <div
                        className="h-7 w-full rounded mb-1.5"
                        style={{ background: card.gradient }}
                      />
                      <p className="font-label text-xs text-light-on-surface leading-tight">
                        {card.label}
                      </p>
                      <p className="font-body text-[10px] text-light-on-surface-variant">
                        {card.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Custom Prompt */}
            <div className="flex flex-col gap-1.5">
              <label className="font-label text-xs text-light-on-surface-variant">
                Describe Your Vision (Optional)
              </label>
              <textarea
                rows={2}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="e.g. Moody neon Douala rooftop at midnight with golden microphone silhouette..."
                className="rounded-md border border-light-outline-variant bg-white px-3 py-2 font-body text-xs resize-none focus:border-studio-black outline-none"
              />
              <div className="flex flex-wrap gap-1">
                {QUICK_PROMPTS.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCustomPrompt(p)}
                    className="rounded-full bg-light-surface-container-low border border-light-outline-variant px-2.5 py-0.5 font-body text-[10px] text-light-on-surface-variant hover:border-studio-black hover:text-light-on-surface truncate max-w-[210px]"
                  >
                    + {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Mode + DistroKid Options */}
            <div className="grid grid-cols-2 gap-2 bg-light-surface-container-low border border-light-outline-variant p-1 rounded-md">
              <button
                type="button"
                onClick={() => setMode('auto')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded font-label text-xs transition-colors ${
                  mode === 'auto' ? 'bg-studio-black text-white' : 'text-light-on-surface-variant'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Generative (Auto)</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('instant')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded font-label text-xs transition-colors ${
                  mode === 'instant' ? 'bg-studio-black text-white' : 'text-light-on-surface-variant'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Instant Studio Art</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeText}
                  onChange={(e) => setIncludeText(e.target.checked)}
                  className="accent-studio-red w-4 h-4"
                />
                <span className="font-body text-light-on-surface">Include Title &amp; Artist Text</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={explicitBadge}
                  onChange={(e) => setExplicitBadge(e.target.checked)}
                  className="accent-studio-red w-4 h-4"
                />
                <span className="font-body text-light-on-surface">Parental Advisory Label</span>
              </label>
            </div>

            {error && <p className="font-body text-xs text-studio-red">{error}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
