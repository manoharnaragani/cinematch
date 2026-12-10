import { useEffect, useState } from 'react';
import { Clapperboard } from 'lucide-react';
import { isSafeImageUrl } from '../utils/security';

interface MoviePosterProps {
  src: string | null;
  title: string;
  year?: string;
  genres?: string[];
  className?: string;
}

const GENRE_THEMES: Record<string, { bg: string; accent: string }> = {
  'Science Fiction': {
    bg: 'from-[#0d192b] via-[#0b101d] to-[#07070c]',
    accent: 'text-sky-300',
  },
  Action: {
    bg: 'from-[#281216] via-[#150c12] to-[#07070c]',
    accent: 'text-amber-300',
  },
  Drama: {
    bg: 'from-[#1f162a] via-[#120e1a] to-[#07070c]',
    accent: 'text-violet-300',
  },
  Thriller: {
    bg: 'from-[#171b24] via-[#0e1017] to-[#07070c]',
    accent: 'text-indigo-300',
  },
  Horror: {
    bg: 'from-[#241016] via-[#12090d] to-[#07070c]',
    accent: 'text-rose-300',
  },
  Animation: {
    bg: 'from-[#112420] via-[#0b1414] to-[#07070c]',
    accent: 'text-emerald-300',
  },
  Comedy: {
    bg: 'from-[#231b12] via-[#13100c] to-[#07070c]',
    accent: 'text-amber-200',
  },
  Mystery: {
    bg: 'from-[#18162b] via-[#0e0d1a] to-[#07070c]',
    accent: 'text-violet-300',
  },
};

export function MoviePoster({
  src,
  title,
  year,
  genres = [],
  className = '',
}: MoviePosterProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const safeSrc = isSafeImageUrl(src) ? src : null;

  if (safeSrc && !failed) {
    return (
      <img
        src={safeSrc}
        alt={`${title} movie poster`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] ${className}`}
      />
    );
  }

  const primaryGenre = genres[0] || 'Drama';
  const theme = GENRE_THEMES[primaryGenre] || GENRE_THEMES.Drama;

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between bg-gradient-to-br ${theme.bg} p-4 text-left ${className}`}
      aria-label={`${title} poster art`}
    >
      <div className="flex items-center justify-between text-zinc-400">
        <Clapperboard className={`h-4 w-4 ${theme.accent}`} aria-hidden="true" />
        {year && <span className="font-mono text-xs tabular-nums text-zinc-400">{year}</span>}
      </div>

      <div className="my-auto py-3">
        <p className={`text-[11px] font-medium tracking-wide ${theme.accent}`}>
          {primaryGenre}
        </p>
        <p className="mt-1.5 font-display text-lg font-bold leading-tight tracking-tight text-white line-clamp-3">
          {title}
        </p>
      </div>

      <div className="border-t border-white/10 pt-2.5">
        <p className="text-[11px] text-zinc-400 line-clamp-1">
          {genres.slice(0, 2).join(' · ') || 'Feature Film'}
        </p>
      </div>
    </div>
  );
}
