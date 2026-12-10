import { useCallback, useEffect, useRef, useState } from 'react';
import type { MovieSummary } from '../types/movie';
import { getCategoryMovies, type MovieCategoryKey } from '../services/tmdbService';
import { MovieCard } from '../components/MovieCard';
import { GridSkeleton } from '../components/LoadingSkeleton';

interface TrendingProps {
  isInWatchlist: (id: number) => boolean;
  onToggleWatchlist: (movie: MovieSummary) => void;
  onSelectMovie: (movie: MovieSummary) => void;
}

const TRENDING_TABS: Array<{ id: MovieCategoryKey; label: string; description: string }> = [
  { id: 'trending_day', label: 'Trending Today', description: 'Movies surging in global conversation today' },
  { id: 'trending_week', label: 'Trending This Week', description: 'Most talked-about releases of the past seven days' },
  { id: 'popular', label: 'Popular Movies', description: 'Current audience favorites across all genres' },
  { id: 'top_rated', label: 'Top Rated', description: 'Critically acclaimed cinema with highest viewer scores' },
  { id: 'upcoming', label: 'Upcoming Releases', description: 'Anticipated titles slated for upcoming theatrical runs' },
];

export function Trending({
  isInWatchlist,
  onToggleWatchlist,
  onSelectMovie,
}: TrendingProps) {
  const [activeTab, setActiveTab] = useState<MovieCategoryKey>('trending_day');
  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const loadTab = useCallback(async (tab: MovieCategoryKey, targetPage = 1) => {
    const seq = ++requestSeqRef.current;
    if (targetPage === 1) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError(null);
    try {
      const res = await getCategoryMovies(tab, targetPage);
      if (seq !== requestSeqRef.current) return;
      setPage(res.page || targetPage);
      setTotalPages(res.totalPages || 1);
      if (targetPage === 1) {
        setMovies(res.movies);
      } else {
        setMovies((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...res.movies.filter((m) => !seen.has(m.id))];
        });
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err instanceof Error ? err.message : 'Unable to load trending titles');
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadTab(activeTab, 1);
  }, [activeTab, loadTab]);

  const activeMeta = TRENDING_TABS.find((t) => t.id === activeTab)!;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8">
      <div className="mb-6">
        <h1 className="font-editorial text-3xl font-normal tracking-tight text-[#F4F1EA] sm:text-4xl">
          Trending &amp; Charts
        </h1>
        <p className="mt-1 text-sm text-zinc-400">{activeMeta.description}</p>
      </div>

      <div
        className="mb-8 flex flex-wrap gap-6 border-b border-white/[0.08]"
        role="tablist"
        aria-label="Trending categories"
      >
        {TRENDING_TABS.map((tab) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`relative pb-3 text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'text-[#E5B869]'
                  : 'text-zinc-400 hover:text-[#F4F1EA]'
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

      {loading ? (
        <GridSkeleton count={10} />
      ) : error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-950/30 p-6 text-center">
          <p className="text-sm text-red-200">{error}</p>
          <button
            type="button"
            onClick={() => void loadTab(activeTab, 1)}
            className="mt-3 rounded-lg bg-red-500/20 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500/30"
          >
            Retry
          </button>
        </div>
      ) : movies.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-10 text-center text-sm text-zinc-400">
          No titles returned for this chart right now.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {movies.map((movie) => (
              <MovieCard
                key={movie.id}
                movie={movie}
                inWatchlist={isInWatchlist(movie.id)}
                onToggleWatchlist={onToggleWatchlist}
                onSelect={onSelectMovie}
              />
            ))}
          </div>

          {page < totalPages && (
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadTab(activeTab, page + 1)}
                className="rounded-xl border border-white/15 bg-[#0E0E12] px-6 py-2.5 text-sm font-semibold text-[#F4F1EA] transition-colors hover:border-[#E5B869]/50 hover:text-[#E5B869] disabled:opacity-50"
              >
                {loadingMore ? 'Loading more...' : `Load More (Page ${page} of ${totalPages})`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
