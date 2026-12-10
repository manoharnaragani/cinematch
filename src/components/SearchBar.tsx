import { useEffect, useRef, useState } from 'react';
import { Clock, Search, Star, Trash2, X } from 'lucide-react';
import type { MovieSummary } from '../types/movie';
import { searchMovies } from '../services/tmdbService';
import { formatRating } from '../utils/helpers';
import { MoviePoster } from './MoviePoster';

interface SearchBarProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectMovie: (movie: MovieSummary) => void;
  searchHistory: string[];
  onAddHistory: (query: string) => void;
  onRemoveHistory: (query: string) => void;
  onClearHistory: () => void;
}

const SUGGESTION_CHIPS = [
  'Interstellar',
  'Christopher Nolan',
  'Science Fiction',
  'Parasite',
  '2024',
  'RRR',
];

export function SearchBar({
  isOpen,
  onClose,
  onSelectMovie,
  searchHistory,
  onAddHistory,
  onRemoveHistory,
  onClearHistory,
}: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MovieSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const debounce = setTimeout(async () => {
      try {
        const res = await searchMovies(trimmed);
        if (!cancelled) {
          setResults(res.movies);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Search failed');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(debounce);
    };
  }, [query]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      onAddHistory(query.trim());
    }
  };

  const handlePickMovie = (movie: MovieSummary) => {
    if (query.trim()) onAddHistory(query.trim());
    onSelectMovie(movie);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 px-4 pt-16 backdrop-blur-sm sm:pt-20"
      role="dialog"
      aria-modal="true"
      aria-label="Search Movies"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-2xl border border-white/15 bg-[#0E0E12] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={handleSubmit} className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3.5">
          <Search className="h-5 w-5 shrink-0 text-[#E5B869]" aria-hidden="true" />
          <label htmlFor="cinematch-search-input" className="sr-only">
            Search movies by title, genre, actor, director, or year
          </label>
          <input
            ref={inputRef}
            id="cinematch-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, actor, director, or year..."
            className="w-full bg-transparent text-base text-[#F4F1EA] placeholder:text-zinc-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-zinc-400 hover:bg-white/10 hover:text-[#F4F1EA] whitespace-nowrap"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-[#F4F1EA]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </form>

        <div className="max-h-[68vh] overflow-y-auto p-5">
          {!query.trim() ? (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-medium text-zinc-400">Suggested Searches</h3>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {SUGGESTION_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setQuery(chip)}
                      className="rounded-lg border border-white/[0.08] bg-[#08080B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#E5B869]/50 hover:text-[#F4F1EA]"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {searchHistory.length > 0 && (
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-medium text-zinc-400">Recent Searches</h3>
                    <button
                      type="button"
                      onClick={onClearHistory}
                      className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-[#F4F1EA]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Clear history
                    </button>
                  </div>
                  <div className="mt-2.5 space-y-1">
                    {searchHistory.map((item) => (
                      <div
                        key={item}
                        className="flex items-center justify-between rounded-lg px-2.5 py-2 hover:bg-white/5"
                      >
                        <button
                          type="button"
                          onClick={() => setQuery(item)}
                          className="flex flex-1 items-center gap-2.5 text-left text-sm text-zinc-200 hover:text-[#F4F1EA]"
                        >
                          <Clock className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                          {item}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveHistory(item)}
                          aria-label={`Remove "${item}" from search history`}
                          className="rounded p-1 text-zinc-500 hover:text-zinc-200"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex animate-pulse items-center gap-4 rounded-xl bg-white/5 p-3">
                  <div className="h-16 w-12 rounded-lg bg-white/10" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-1/3 rounded bg-white/10" />
                    <div className="h-3 w-2/3 rounded bg-white/5" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200">
              {error}
            </div>
          ) : results.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-base font-medium text-zinc-200">
                No movies matched &ldquo;{query}&rdquo;
              </p>
              <p className="mt-1 text-sm text-zinc-400">
                Try another movie title, director, actor name, genre, or release year.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {results.slice(0, 12).map((movie) => (
                <button
                  key={movie.id}
                  type="button"
                  onClick={() => handlePickMovie(movie)}
                  className="group flex w-full items-center gap-4 rounded-xl border border-transparent p-2.5 text-left transition-colors hover:border-white/[0.08] hover:bg-white/5"
                >
                  <div className="h-16 w-11 shrink-0 overflow-hidden rounded-lg border border-white/10">
                    <MoviePoster
                      src={movie.posterUrl}
                      title={movie.title}
                      year={movie.releaseYear}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-semibold text-[#F4F1EA] group-hover:text-[#E5B869] truncate">
                      {movie.title}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
                      <span className="font-mono tabular-nums">{movie.releaseYear}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E5B869]">
                        <Star className="h-3 w-3 fill-[#E5B869] text-[#E5B869]" aria-hidden="true" />
                        {formatRating(movie.voteAverage)}
                      </span>
                      {movie.genres.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{movie.genres.slice(0, 2).join(', ')}</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
