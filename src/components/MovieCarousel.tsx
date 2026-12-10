import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { MovieSummary } from '../types/movie';
import { MovieCard } from './MovieCard';
import { CarouselSkeleton } from './LoadingSkeleton';

export interface CarouselTabOption {
  id: string;
  label: string;
}

interface MovieCarouselProps {
  title: string;
  subtitle?: string;
  movies: MovieSummary[];
  loading?: boolean;
  tabs?: CarouselTabOption[];
  activeTabId?: string;
  onChangeTab?: (tabId: string) => void;
  isInWatchlist: (id: number) => boolean;
  onToggleWatchlist: (movie: MovieSummary) => void;
  onSelectMovie: (movie: MovieSummary) => void;
  onSeeAll?: () => void;
}

export function MovieCarousel({
  title,
  subtitle,
  movies,
  loading = false,
  tabs,
  activeTabId,
  onChangeTab,
  isInWatchlist,
  onToggleWatchlist,
  onSelectMovie,
  onSeeAll,
}: MovieCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);

  const scrollTrack = (direction: 'left' | 'right') => {
    const el = trackRef.current;
    if (!el) return;
    const distance = Math.max(el.clientWidth * 0.75, 360);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <section className="py-7" aria-label={title}>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-editorial text-2xl font-normal tracking-tight text-[#F4F1EA] sm:text-3xl">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end shrink-0">
          {tabs && tabs.length > 0 && onChangeTab && (
            <div
              className="flex flex-wrap items-center gap-4 border-b border-white/[0.08]"
              role="tablist"
              aria-label={`${title} categories`}
            >
              {tabs.map((tab) => {
                const active = tab.id === activeTabId;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeTab(tab.id)}
                    className={`relative pb-2 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm ${
                      active ? 'text-[#E5B869]' : 'text-zinc-400 hover:text-[#F4F1EA]'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span
                        className="absolute inset-x-0 -bottom-px h-[2px] bg-[#E5B869]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2">
            {onSeeAll && (
              <button
                type="button"
                onClick={onSeeAll}
                className="mr-1 text-sm font-medium text-[#E5B869] transition-colors hover:text-[#F0C87D] whitespace-nowrap"
              >
                View all
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollTrack('left')}
              aria-label={`Scroll ${title} left`}
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0E0E12] text-zinc-300 transition-colors hover:border-[#E5B869]/40 hover:text-[#F4F1EA]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollTrack('right')}
              aria-label={`Scroll ${title} right`}
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0E0E12] text-zinc-300 transition-colors hover:border-[#E5B869]/40 hover:text-[#F4F1EA]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <CarouselSkeleton />
      ) : movies.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#0E0E12] px-6 py-8 text-sm text-zinc-400">
          No titles available in this category right now.
        </div>
      ) : (
        <div
          ref={trackRef}
          className="scrollbar-cinematic flex gap-4 overflow-x-auto pb-3 scroll-smooth"
        >
          {movies.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              compact
              inWatchlist={isInWatchlist(movie.id)}
              onToggleWatchlist={onToggleWatchlist}
              onSelect={onSelectMovie}
            />
          ))}
        </div>
      )}
    </section>
  );
}
