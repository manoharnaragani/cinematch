import { useCallback, useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, Tv } from 'lucide-react';
import type {
  DiscoverFilters,
  MovieSummary,
  OttPlatformId,
  OttPlatformInfo,
  SupportedCountry,
} from '../types/movie';
import {
  discoverMovies,
  getOttProvidersDirectory,
} from '../services/tmdbService';
import {
  getCountryName,
  getOttPlatformInfo,
  OTT_PLATFORMS,
} from '../utils/ott';
import { MovieFilters } from '../components/MovieFilters';
import { MovieCard } from '../components/MovieCard';
import { GridSkeleton } from '../components/LoadingSkeleton';

interface DiscoverProps {
  country: SupportedCountry;
  subscribedOtts: OttPlatformId[];
  onChangeCountry: (country: SupportedCountry) => void;
  isInWatchlist: (id: number) => boolean;
  onToggleWatchlist: (movie: MovieSummary) => void;
  onSelectMovie: (movie: MovieSummary) => void;
}

function makeInitialFilters(
  country: SupportedCountry,
  subscribedOtts: OttPlatformId[]
): DiscoverFilters {
  return {
    genreId: undefined,
    language: 'all',
    year: '',
    minRating: 0,
    minPopularity: 0,
    category: 'all',
    watchRegion: country,
    ottPlatform: 'all',
    subscribedOtts,
    sortBy: 'popularity.desc',
  };
}

export function Discover({
  country,
  subscribedOtts,
  onChangeCountry,
  isInWatchlist,
  onToggleWatchlist,
  onSelectMovie,
}: DiscoverProps) {
  const [filters, setFilters] = useState<DiscoverFilters>(() =>
    makeInitialFilters(country, subscribedOtts)
  );
  const [platforms, setPlatforms] = useState<OttPlatformInfo[]>(OTT_PLATFORMS);
  const [movies, setMovies] = useState<MovieSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      watchRegion: country,
      subscribedOtts,
    }));
  }, [country, subscribedOtts]);

  useEffect(() => {
    let cancelled = false;
    getOttProvidersDirectory(country)
      .then((res) => {
        if (!cancelled && res.platforms.length > 0) {
          setPlatforms(res.platforms);
        }
      })
      .catch(() => {
        // Keep static platform metadata fallback
      });
    return () => {
      cancelled = true;
    };
  }, [country]);

  const loadDiscover = useCallback(async (activeFilters: DiscoverFilters, targetPage = 1) => {
    const seq = ++requestSeqRef.current;
    if (targetPage === 1) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError(null);
    try {
      const res = await discoverMovies(activeFilters, targetPage);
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
      setError(err instanceof Error ? err.message : 'Failed to load filtered movies');
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadDiscover(filters, 1);
  }, [filters, loadDiscover]);

  const activeRegion = filters.watchRegion || country;
  const activeOtt = filters.ottPlatform || 'all';
  const activePlatformLabel =
    activeOtt === 'my_subscriptions'
      ? 'My Subscribed OTTs'
      : activeOtt !== 'all'
        ? getOttPlatformInfo(activeOtt).name
        : null;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-normal tracking-tight text-[#F4F1EA] sm:text-4xl">
            Discover Movies
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Filter cinema by OTT streaming platform, region, genre, language, release year, and rating.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          <SlidersHorizontal className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
          <span className="font-mono tabular-nums">
            {loading ? 'Filtering...' : `${movies.length} movies`}
          </span>
        </div>
      </div>

      <MovieFilters
        filters={filters}
        platforms={platforms}
        subscribedOtts={subscribedOtts}
        onChange={setFilters}
        onChangeCountry={onChangeCountry}
        onReset={() => setFilters(makeInitialFilters(country, subscribedOtts))}
      />

      {activePlatformLabel && (
        <div className="mt-4 flex flex-col gap-1 rounded-xl border border-[#E5B869]/25 bg-[#E5B869]/[0.06] px-4 py-2.5 text-xs text-zinc-200 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Tv className="h-4 w-4 shrink-0 text-[#E5B869]" aria-hidden="true" />
            <span>
              Verified availability on <strong className="text-[#F4F1EA]">{activePlatformLabel}</strong> in{' '}
              <strong className="text-[#F4F1EA]">
                {getCountryName(activeRegion)} ({activeRegion})
              </strong>
            </span>
          </div>
          <span className="text-zinc-400">Streaming data by JustWatch via TMDB</span>
        </div>
      )}

      <div className="mt-8">
        {loading ? (
          <GridSkeleton count={10} />
        ) : error ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-950/30 p-6 text-center">
            <p className="text-sm text-red-200">{error}</p>
            <button
              type="button"
              onClick={() => void loadDiscover(filters, 1)}
              className="mt-3 rounded-lg bg-red-500/20 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500/30"
            >
              Retry
            </button>
          </div>
        ) : movies.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#0E0E12] px-6 py-14 text-center">
            <p className="font-editorial text-2xl font-normal text-[#F4F1EA]">
              No movies match these filters
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              {activePlatformLabel
                ? `No verified titles found on ${activePlatformLabel} in ${getCountryName(activeRegion)} (${activeRegion}) with your current filters.`
                : 'Try broadening your release year, language, or minimum rating filter.'}
            </p>
            <button
              type="button"
              onClick={() => setFilters(makeInitialFilters(country, subscribedOtts))}
              className="mt-5 rounded-xl bg-[#E5B869] px-5 py-2.5 text-sm font-semibold text-[#08080B] transition-colors hover:bg-[#F0C87D]"
            >
              Reset all filters
            </button>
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
                  onClick={() => void loadDiscover(filters, page + 1)}
                  className="rounded-xl border border-white/15 bg-[#0E0E12] px-6 py-2.5 text-sm font-semibold text-[#F4F1EA] transition-colors hover:border-[#E5B869]/50 hover:text-[#E5B869] disabled:opacity-50"
                >
                  {loadingMore ? 'Loading more...' : `Load More (Page ${page} of ${totalPages})`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
