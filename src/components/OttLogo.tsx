import { useState } from 'react';
import { Tv } from 'lucide-react';
import type { OttPlatformId } from '../types/movie';
import { getOttPlatformInfo } from '../utils/ott';

interface OttLogoProps {
  logoUrl?: string | null;
  name: string;
  canonicalId?: OttPlatformId | null;
  size?: 'sm' | 'md' | 'lg';
}

export function OttLogo({ logoUrl, name, canonicalId, size = 'md' }: OttLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeClass =
    size === 'sm'
      ? 'h-6 w-6 rounded-md text-[10px]'
      : size === 'lg'
        ? 'h-12 w-12 rounded-xl text-sm'
        : 'h-9 w-9 rounded-lg text-xs';

  const platformInfo = canonicalId ? getOttPlatformInfo(canonicalId) : null;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (logoUrl && !imgFailed) {
    return (
      <img
        src={logoUrl}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 border border-white/10 bg-[#0A0A10] object-cover`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} flex shrink-0 items-center justify-center border border-white/15 bg-[#191926] font-display font-bold text-zinc-100`}
      style={
        platformInfo
          ? {
              backgroundColor: `${platformInfo.accentColor}22`,
              borderColor: `${platformInfo.accentColor}55`,
            }
          : undefined
      }
      aria-hidden="true"
    >
      {initials || <Tv className="h-4 w-4" />}
    </span>
  );
}
