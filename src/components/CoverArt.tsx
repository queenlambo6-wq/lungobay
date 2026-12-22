import { useState } from 'react';
import { Disc3 } from 'lucide-react';

interface CoverArtProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  fallbackFrom?: string;
  fallbackTo?: string;
}

export function CoverArt({
  src,
  alt,
  className = '',
  fallbackLabel,
  fallbackFrom = '#0b0b0d',
  fallbackTo = '#c8102e',
}: CoverArtProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center text-white select-none overflow-hidden relative ${className}`}
        style={{
          background: `linear-gradient(135deg, ${fallbackFrom} 0%, ${fallbackTo} 100%)`,
        }}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="absolute inset-0 w-full h-full opacity-20"
        >
          <circle cx="60" cy="60" r="46" fill="none" stroke="white" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="32" fill="none" stroke="white" strokeWidth="1" />
          <circle cx="60" cy="60" r="18" fill="none" stroke="white" strokeWidth="1" />
        </svg>
        {fallbackLabel ? (
          <span className="font-display font-bold tracking-tight text-lg relative z-10">
            {fallbackLabel}
          </span>
        ) : (
          <Disc3 className="w-6 h-6 relative z-10 opacity-90" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
