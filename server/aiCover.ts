import crypto from 'node:crypto';
import dns from 'node:dns';

dns.setDefaultResultOrder('ipv4first');

export type AiCoverStyleId =
  | 'afro_luxury'
  | 'douala_neon'
  | 'makossa_vinyl'
  | 'bamenda_trap'
  | 'minimal_apple'
  | 'abstract_wave';

export interface AiCoverRequest {
  title: string;
  artist: string;
  genre: string;
  city?: string;
  style?: AiCoverStyleId;
  customPrompt?: string;
  mode?: 'auto' | 'instant';
  includeText?: boolean;
  explicitBadge?: boolean;
  seed?: number;
}

export interface AiCoverResult {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  provider: 'openai' | 'pollinations-ai' | 'lungobay-studio-ai';
  promptUsed: string;
  style: AiCoverStyleId;
}

interface StylePalette {
  label: string;
  promptHint: string;
  bg1: string;
  bg2: string;
  bg3: string;
  accent: string;
  accent2: string;
  text: string;
  motif: 'vinyl' | 'neon_grid' | 'sun_rings' | 'trap_shards' | 'swiss_minimal' | 'soundwave';
}

export const AI_COVER_STYLES: Record<AiCoverStyleId, StylePalette> = {
  afro_luxury: {
    label: 'Afro-Luxury Editorial',
    promptHint: 'luxury afrobeats editorial album cover, dramatic golden rim lighting, obsidian black velvet shadows, rich warm gold accents, ultra-crisp studio photography',
    bg1: '#09090b',
    bg2: '#1f140a',
    bg3: '#7c2d12',
    accent: '#f59e0b',
    accent2: '#c8102e',
    text: '#ffffff',
    motif: 'sun_rings',
  },
  douala_neon: {
    label: 'Douala Neon Night',
    promptHint: 'cyberpunk neon night Douala cityscape reflection, electric magenta and crimson neon rain, futuristic afropop album cover artwork, high contrast cinematic glow',
    bg1: '#070615',
    bg2: '#1e1038',
    bg3: '#581c87',
    accent: '#ec4899',
    accent2: '#22d3ee',
    text: '#ffffff',
    motif: 'neon_grid',
  },
  makossa_vinyl: {
    label: 'Vintage Makossa Vinyl',
    promptHint: 'classic 1970s Cameroonian Makossa vinyl record sleeve art, warm terracotta sunset, retro analog grain, iconic West African modern graphic illustration',
    bg1: '#1c120c',
    bg2: '#7c2d12',
    bg3: '#b45309',
    accent: '#fbbf24',
    accent2: '#f97316',
    text: '#fffbeb',
    motif: 'vinyl',
  },
  bamenda_trap: {
    label: 'Bamenda Street Trap',
    promptHint: 'dark gritty hip-hop trap album cover, misty volcanic mountain night in Bamenda, dramatic crimson spotlight, liquid chrome metallic accents, bold moody aesthetic',
    bg1: '#09090b',
    bg2: '#18181b',
    bg3: '#450a0a',
    accent: '#c8102e',
    accent2: '#e4e4e7',
    text: '#ffffff',
    motif: 'trap_shards',
  },
  minimal_apple: {
    label: 'Minimalist Apple Music',
    promptHint: 'minimalist contemporary art gallery album cover, refined geometric sculpture, crisp studio shadows, Apple Music editorial aesthetic, ultra clean composition',
    bg1: '#111114',
    bg2: '#27272a',
    bg3: '#18181b',
    accent: '#c8102e',
    accent2: '#ffffff',
    text: '#ffffff',
    motif: 'swiss_minimal',
  },
  abstract_wave: {
    label: 'Abstract 3D Wave',
    promptHint: 'abstract 3D iridescent glass soundwave sculpture floating in dark obsidian space, studio audio wave ripples, vibrant crimson and emerald light refraction',
    bg1: '#05080f',
    bg2: '#0f172a',
    bg3: '#164e63',
    accent: '#10b981',
    accent2: '#c8102e',
    text: '#ffffff',
    motif: 'soundwave',
  },
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function wrapTitleLines(title: string, maxChars = 16): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['UNTITLED'];
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
    if (lines.length === 2) break;
  }
  if (current && lines.length < 3) lines.push(current);
  return lines.slice(0, 3);
}

/**
 * Generates a crisp, unique 1000x1000 DistroKid-compliant Studio Cover Art SVG
 * immediately with zero external dependencies (guaranteed fallback + Instant mode).
 */
export function buildStudioCoverSvg(req: AiCoverRequest, style: AiCoverStyleId, seed: number): Buffer {
  const palette = AI_COVER_STYLES[style];
  const rand = seededRand(seed);
  const title = (req.title || 'New Release').trim();
  const artist = (req.artist || 'Lungobay Artist').trim();
  const city = (req.city || 'Cameroon').trim();
  const genre = (req.genre || 'Afropop').trim().toUpperCase();
  const includeText = req.includeText !== false;

  const orb1X = Math.round(180 + rand() * 640);
  const orb1Y = Math.round(160 + rand() * 440);
  const orb2X = Math.round(140 + rand() * 720);
  const orb2Y = Math.round(350 + rand() * 520);
  const angle = Math.round(rand() * 360);

  let motifSvg = '';
  if (palette.motif === 'vinyl') {
    motifSvg = `
      <g opacity="0.9">
        <circle cx="500" cy="430" r="290" fill="#09090b" stroke="${palette.accent}" stroke-width="4" opacity="0.88" />
        <circle cx="500" cy="430" r="245" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2" />
        <circle cx="500" cy="430" r="205" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="1.5" />
        <circle cx="500" cy="430" r="165" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2" />
        <circle cx="500" cy="430" r="125" fill="none" stroke="${palette.accent2}" stroke-width="1.5" opacity="0.5" />
        <circle cx="500" cy="430" r="88" fill="url(#accentGrad)" />
        <circle cx="500" cy="430" r="22" fill="${palette.bg1}" />
      </g>
    `;
  } else if (palette.motif === 'neon_grid') {
    const lines: string[] = [];
    for (let i = 0; i < 12; i++) {
      const y = 520 + i * 42;
      lines.push(`<line x1="0" y1="${y}" x2="1000" y2="${y}" stroke="${palette.accent2}" stroke-opacity="${(0.12 + i * 0.03).toFixed(2)}" stroke-width="1.5" />`);
    }
    for (let i = -6; i <= 6; i++) {
      const xBottom = 500 + i * 165;
      lines.push(`<line x1="500" y1="510" x2="${xBottom}" y2="1000" stroke="${palette.accent}" stroke-opacity="0.28" stroke-width="1.5" />`);
    }
    motifSvg = `
      <circle cx="500" cy="390" r="220" fill="url(#accentGrad)" opacity="0.85" />
      <rect x="260" y="340" width="480" height="16" fill="${palette.bg1}" opacity="0.65" />
      <rect x="260" y="378" width="480" height="22" fill="${palette.bg1}" opacity="0.72" />
      <rect x="260" y="422" width="480" height="28" fill="${palette.bg1}" opacity="0.8" />
      <g>${lines.join('')}</g>
    `;
  } else if (palette.motif === 'trap_shards') {
    const polys: string[] = [];
    for (let i = 0; i < 8; i++) {
      const x1 = Math.round(rand() * 1000);
      const y1 = Math.round(rand() * 750);
      const x2 = x1 + Math.round(-220 + rand() * 440);
      const y2 = y1 + Math.round(80 + rand() * 280);
      const x3 = x1 + Math.round(-240 + rand() * 480);
      const y3 = y1 + Math.round(-120 + rand() * 240);
      const fill = i % 2 === 0 ? palette.accent : palette.accent2;
      polys.push(`<polygon points="${x1},${y1} ${x2},${y2} ${x3},${y3}" fill="${fill}" fill-opacity="${(0.08 + rand() * 0.16).toFixed(2)}" />`);
    }
    motifSvg = `
      <g>${polys.join('')}</g>
      <circle cx="500" cy="400" r="215" fill="none" stroke="${palette.accent}" stroke-width="3" stroke-dasharray="14 10" opacity="0.7" />
      <circle cx="500" cy="400" r="150" fill="url(#accentGrad)" opacity="0.22" />
      <line x1="80" y1="400" x2="920" y2="400" stroke="rgba(255,255,255,0.16)" stroke-width="1" />
    `;
  } else if (palette.motif === 'swiss_minimal') {
    motifSvg = `
      <rect x="90" y="90" width="820" height="820" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="2" />
      <circle cx="500" cy="430" r="210" fill="url(#accentGrad)" opacity="0.92" />
      <circle cx="585" cy="365" r="145" fill="${palette.bg1}" opacity="0.72" />
      <line x1="90" y1="670" x2="910" y2="670" stroke="rgba(255,255,255,0.22)" stroke-width="1.5" />
    `;
  } else if (palette.motif === 'soundwave') {
    const bars: string[] = [];
    const barCount = 34;
    for (let i = 0; i < barCount; i++) {
      const t = i / (barCount - 1);
      const env = Math.sin(t * Math.PI);
      const h = Math.round(45 + env * (180 + rand() * 220));
      const x = 110 + i * 23;
      const y = 430 - Math.round(h / 2);
      const color = i % 3 === 0 ? palette.accent : i % 3 === 1 ? palette.accent2 : '#ffffff';
      bars.push(`<rect x="${x}" y="${y}" width="11" height="${h}" rx="5.5" fill="${color}" fill-opacity="${(0.45 + env * 0.5).toFixed(2)}" />`);
    }
    motifSvg = `<g>${bars.join('')}</g>`;
  } else {
    // sun_rings (Afro-Luxury Editorial)
    motifSvg = `
      <circle cx="500" cy="420" r="275" fill="none" stroke="${palette.accent}" stroke-width="2" stroke-opacity="0.35" />
      <circle cx="500" cy="420" r="215" fill="url(#accentGrad)" opacity="0.88" />
      <circle cx="500" cy="420" r="165" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.5" />
      <path d="M 140 540 Q 500 320 860 540" fill="none" stroke="${palette.accent}" stroke-width="3" stroke-opacity="0.55" />
      <path d="M 100 585 Q 500 390 900 585" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="1.5" />
    `;
  }

  const titleLines = wrapTitleLines(title.toUpperCase(), 15);
  const titleFontSize = titleLines.some((l) => l.length > 13) ? 64 : 78;
  const startY = 820 - (titleLines.length - 1) * (titleFontSize + 8);

  const textLayer = includeText
    ? `
      <rect x="0" y="610" width="1000" height="390" fill="url(#bottomFade)" />
      <text x="72" y="106" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="24" font-weight="700" letter-spacing="6" fill="${palette.accent}">${escapeXml(genre)} · ${escapeXml(city.toUpperCase())}</text>
      <text x="928" y="106" text-anchor="end" font-family="monospace" font-size="20" font-weight="600" letter-spacing="3" fill="rgba(255,255,255,0.55)">LUNGOBAY HD</text>
      ${titleLines
        .map(
          (line, idx) =>
            `<text x="72" y="${startY + idx * (titleFontSize + 8)}" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="${titleFontSize}" font-weight="900" letter-spacing="-1.5" fill="${palette.text}">${escapeXml(line)}</text>`
        )
        .join('\n')}
      <text x="72" y="924" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="34" font-weight="600" letter-spacing="3" fill="rgba(255,255,255,0.82)">${escapeXml(artist.toUpperCase())}</text>
    `
    : '';

  const explicitLayer = req.explicitBadge
    ? `
      <g transform="translate(760, 868)">
        <rect width="168" height="66" rx="4" fill="#09090b" stroke="#ffffff" stroke-width="3" />
        <text x="84" y="25" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" letter-spacing="2" fill="#ffffff">PARENTAL</text>
        <text x="84" y="45" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" font-weight="900" letter-spacing="1.5" fill="#ffffff">ADVISORY</text>
        <text x="84" y="59" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="700" letter-spacing="1.5" fill="rgba(255,255,255,0.85)">EXPLICIT CONTENT</text>
      </g>
    `
    : '';

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%" gradientTransform="rotate(${angle % 90} 0.5 0.5)">
      <stop offset="0%" stop-color="${palette.bg1}" />
      <stop offset="55%" stop-color="${palette.bg2}" />
      <stop offset="100%" stop-color="${palette.bg3}" />
    </linearGradient>
    <radialGradient id="orb1" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.55" />
      <stop offset="100%" stop-color="${palette.accent}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="orb2" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${palette.accent2}" stop-opacity="0.45" />
      <stop offset="100%" stop-color="${palette.accent2}" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.accent}" />
      <stop offset="100%" stop-color="${palette.accent2}" />
    </linearGradient>
    <linearGradient id="bottomFade" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="rgba(9,9,11,0)" />
      <stop offset="55%" stop-color="rgba(9,9,11,0.68)" />
      <stop offset="100%" stop-color="rgba(9,9,11,0.94)" />
    </linearGradient>
    <filter id="grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" stitchTiles="stitch" />
      <feColorMatrix type="saturate" values="0" />
      <feComponentTransfer>
        <feFuncA type="linear" slope="0.07" />
      </feComponentTransfer>
    </filter>
  </defs>

  <rect width="1000" height="1000" fill="url(#bgGrad)" />
  <circle cx="${orb1X}" cy="${orb1Y}" r="420" fill="url(#orb1)" />
  <circle cx="${orb2X}" cy="${orb2Y}" r="390" fill="url(#orb2)" />

  ${motifSvg}
  ${textLayer}
  ${explicitLayer}

  <rect width="1000" height="1000" filter="url(#grain)" opacity="0.85" pointer-events="none" />
</svg>`;

  return Buffer.from(svg, 'utf-8');
}

/**
 * Generates free 1000x1000 / 1024x1024 AI Cover Art for any Lungobay artist.
 * - Uses OpenAI Images if OPENAI_API_KEY is set.
 * - Else attempts free Pollinations AI Flux synthesis (when mode !== 'instant').
 * - Always seamlessly falls back to Lungobay's Instant Studio Cover Engine so artists
 *   NEVER hit a dead end or paywall.
 */
export async function generateAiCoverArt(req: AiCoverRequest): Promise<AiCoverResult> {
  const style: AiCoverStyleId =
    req.style && req.style in AI_COVER_STYLES ? req.style : 'afro_luxury';
  const palette = AI_COVER_STYLES[style];
  const seed =
    typeof req.seed === 'number' && Number.isFinite(req.seed)
      ? Math.abs(Math.floor(req.seed))
      : crypto.randomInt(100000, 9999999);

  const safeSlug = (req.title || 'cover')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 32);

  const custom = (req.customPrompt || '').trim();
  const promptUsed = [
    'Square music album cover art, no watermarks, streaming platform release quality.',
    custom || `${req.genre || 'Cameroonian Afrobeats'} music vibe inspired by "${req.title}" in ${req.city || 'Cameroon'}.`,
    palette.promptHint,
    req.includeText ? `Subtle clean album typography featuring "${req.title}"` : 'Pure visual artwork with no text or letters.',
  ].join(' ');

  // 1. Optional OpenAI Image Generation if user configured OPENAI_API_KEY
  if (req.mode !== 'instant' && process.env.OPENAI_API_KEY) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15_000);
      const res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-image-1',
          prompt: promptUsed,
          size: '1024x1024',
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
        const item = data.data?.[0];
        if (item?.b64_json) {
          return {
            buffer: Buffer.from(item.b64_json, 'base64'),
            mimeType: 'image/png',
            filename: `ai-cover-${safeSlug}-${seed}.png`,
            provider: 'openai',
            promptUsed,
            style,
          };
        }
      }
    } catch {
      // Fall through to free AI / instant studio generator
    }
  }

  // 2. Free online AI image generation (Pollinations Flux) when mode === 'auto'
  if (req.mode !== 'instant') {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 11_000);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(promptUsed)}?width=1024&height=1024&nologo=true&seed=${seed}&model=flux`;
      const res = await fetch(url, {
        headers: { Accept: 'image/*' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.startsWith('image/')) {
        const arr = await res.arrayBuffer();
        const buf = Buffer.from(arr);
        if (buf.length > 8_000) {
          return {
            buffer: buf,
            mimeType: contentType.split(';')[0] || 'image/jpeg',
            filename: `ai-cover-${safeSlug}-${seed}.jpg`,
            provider: 'pollinations-ai',
            promptUsed,
            style,
          };
        }
      }
    } catch {
      // Fall back smoothly to Instant Studio Cover Engine
    }
  }

  // 3. Guaranteed 1000x1000 Instant Studio Cover Art (0.05s, works 100% offline/online)
  const svgBuf = buildStudioCoverSvg(req, style, seed);
  return {
    buffer: svgBuf,
    mimeType: 'image/svg+xml',
    filename: `ai-cover-${safeSlug}-${seed}.svg`,
    provider: 'lungobay-studio-ai',
    promptUsed,
    style,
  };
}
