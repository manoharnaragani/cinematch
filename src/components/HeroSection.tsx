import { Play, Sparkles, Star } from 'lucide-react';
import type { MovieSummary } from '../types/movie';
import { formatRating } from '../utils/helpers';
import { isSafeImageUrl } from '../utils/security';

interface HeroSectionProps {
  movie: MovieSummary | null;
  onExploreRecommendations: () => void;
  onWatchTrailer: (movie: MovieSummary) => void;
  onSelectMovie: (movie: MovieSummary) => void;
}

export function HeroSection({
  movie,
  onExploreRecommendations,
  onWatchTrailer,
  onSelectMovie,
}: HeroSectionProps) {
  const heroTitle = movie?.title || 'Interstellar';
  const heroYear = movie?.releaseYear || '2014';
  const heroGenres = movie?.genres.slice(0, 3).join(' / ') || 'Adventure / Drama / Science Fiction';
  const heroRating = movie ? formatRating(movie.voteAverage) : '8.4';
  const heroOverview =
    movie?.overview ||
    'Discover films shaped around your mood, favorite genres, preferred languages, and cinematic taste.';
  const backdrop = isSafeImageUrl(movie?.backdropUrl)
    ? movie!.backdropUrl!
    : '/src/assets/images/hero_interstellar_odyssey_1796712789941.jpg';

  return (
    <section
      className="relative overflow-hidden border-b border-white/[0.08] bg-[#08080B]"
      aria-label="Featured Movie"
    >
      <div className="relative mx-auto min-h-[460px] lg:min-h-[540px] max-w-[1440px]">
        <img
          src={backdrop}
          alt={`${heroTitle} cinematic backdrop`}
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-70"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#08080B] via-[#08080B]/82 to-[#08080B]/20"
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#08080B] via-transparent to-[#08080B]/35"
          aria-hidden="true"
        />

        <div className="relative z-10 flex min-h-[460px] lg:min-h-[540px] flex-col justify-end px-4 pb-12 pt-20 sm:px-8 lg:px-12">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#E5B869]">
              Featured Selection · Discover Your Next Favorite Movie
            </p>

            <h1 className="mt-3 font-editorial text-5xl font-normal tracking-tight text-[#F4F1EA] sm:text-6xl lg:text-7xl [text-wrap:balance]">
              {heroTitle}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-2.5 text-sm text-zinc-300">
              <span className="font-mono tabular-nums">{heroYear}</span>
              <span aria-hidden="true" className="text-zinc-500">·</span>
              <span>{heroGenres}</span>
              <span aria-hidden="true" className="text-zinc-500">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E5B869]">
                <Star className="h-3.5 w-3.5 fill-[#E5B869] text-[#E5B869]" aria-hidden="true" />
                {heroRating}
              </span>
            </div>

            <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-300 line-clamp-2 sm:line-clamp-3">
              {heroOverview}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onExploreRecommendations}
                className="inline-flex items-center gap-2 rounded-xl bg-[#E5B869] px-5 py-3 text-sm font-semibold text-[#08080B] transition-colors duration-150 hover:bg-[#F0C87D] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B869]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Explore Recommendations
              </button>

              {movie && (
                <button
                  type="button"
                  onClick={() => onWatchTrailer(movie)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-5 py-3 text-sm font-medium text-[#F4F1EA] backdrop-blur-md transition-colors duration-150 hover:bg-white/[0.12] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Watch Trailer
                </button>
              )}

              {movie && (
                <button
                  type="button"
                  onClick={() => onSelectMovie(movie)}
                  className="px-3 py-3 text-sm font-medium text-zinc-300 transition-colors hover:text-[#E5B869] whitespace-nowrap"
                >
                  View Details
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
