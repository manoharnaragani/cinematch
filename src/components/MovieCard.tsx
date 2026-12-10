import { Bookmark, Check, Star } from 'lucide-react';
import type { MovieSummary } from '../types/movie';
import { formatRating } from '../utils/helpers';
import { MoviePoster } from './MoviePoster';

interface MovieCardProps {
  movie: MovieSummary;
  inWatchlist: boolean;
  onToggleWatchlist: (movie: MovieSummary) => void;
  onSelect: (movie: MovieSummary) => void;
  compact?: boolean;
}

export function MovieCard({
  movie,
  inWatchlist,
  onToggleWatchlist,
  onSelect,
  compact = false,
}: MovieCardProps) {
  const genreLine = movie.genres.slice(0, 2).join(', ');

  return (
    <article
      className={`group relative flex flex-col ${
        compact ? 'w-[164px] sm:w-[184px] shrink-0' : 'w-full'
      }`}
    >
      <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-[#0E0E12] aspect-[2/3]">
        <button
          type="button"
          onClick={() => onSelect(movie)}
          aria-label={`View details for ${movie.title}`}
          className="block h-full w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B869]"
        >
          <MoviePoster
            src={movie.posterUrl}
            title={movie.title}
            year={movie.releaseYear}
            genres={movie.genres}
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08080B]/85 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={() => onToggleWatchlist(movie)}
          aria-label={
            inWatchlist
              ? `Remove ${movie.title} from watchlist`
              : `Add ${movie.title} to watchlist`
          }
          aria-pressed={inWatchlist}
          className={`absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-lg border backdrop-blur-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B869] ${
            inWatchlist
              ? 'border-[#E5B869] bg-[#E5B869] text-[#08080B]'
              : 'border-white/15 bg-black/65 text-zinc-200 hover:border-[#E5B869]/60 hover:bg-black/85'
          }`}
        >
          {inWatchlist ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Bookmark className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <div className="mt-2.5 px-0.5">
        <button
          type="button"
          onClick={() => onSelect(movie)}
          className="block w-full text-left font-display text-sm font-semibold text-[#F4F1EA] transition-colors hover:text-[#E5B869] line-clamp-1 focus-visible:outline-2 focus-visible:outline-[#E5B869]"
        >
          {movie.title}
        </button>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400 truncate">
          <span className="font-mono tabular-nums">{movie.releaseYear}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E5B869]">
            <Star className="h-3 w-3 fill-[#E5B869] text-[#E5B869]" aria-hidden="true" />
            {formatRating(movie.voteAverage)}
          </span>
          {genreLine && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{genreLine}</span>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
