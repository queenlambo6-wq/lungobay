import { Crown, Sparkles } from 'lucide-react';
import type { AccountTier } from '../types';

export function TierBadge({
  tier,
  showFree = false,
}: {
  tier?: AccountTier;
  showFree?: boolean;
}) {
  if (tier === 'gold') {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/40 text-amber-700 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide shrink-0">
        <Crown className="w-3 h-3 text-amber-600" />
        <span>Gold</span>
      </span>
    );
  }
  if (tier === 'featured') {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-studio-red/10 border border-studio-red/30 text-studio-red px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide shrink-0">
        <Sparkles className="w-3 h-3" />
        <span>Featured</span>
      </span>
    );
  }
  if (!showFree) return null;
  return (
    <span className="inline-flex items-center rounded bg-light-surface-container border border-light-outline-variant text-light-on-surface-variant px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide shrink-0">
      Free
    </span>
  );
}
