import { useState } from 'react';
import { Bookmark, CheckCircle2, Heart, Info, Trash2 } from 'lucide-react';
import type { AppPage, MovieSummary } from '../types/movie';
import { MovieCard } from '../components/MovieCard';

interface WatchlistProps {
  watchlist: MovieSummary[];
  watched: MovieSummary[];
  liked: MovieSummary[];
  isInWatchlist: (id: number) => boolean;
  onToggleWatchlist: (movie: MovieSummary) => void;
  onRemoveFromWatchlist: (id: number) => void;
  onToggleWatched: (movie: MovieSummary) => void;
  onToggleLike: (movie: MovieSummary) => void;
  onSelectMovie: (movie: MovieSummary) => void;
  onNavigate: (page: AppPage) => void;
}

type LibraryTab = 'watchlist' | 'watched' | 'liked';

export function Watchlist({
  watchlist,
  watched,
  liked,
  isInWatchlist,
  onToggleWatchlist,
  onRemoveFromWatchlist,
  onToggleWatched,
  onToggleLike,
  onSelectMovie,
  onNavigate,
}: WatchlistProps) {
  const [tab, setTab] = useState<LibraryTab>('watchlist');

  const activeList =
    tab === 'watchlist' ? watchlist : tab === 'watched' ? watched : liked;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-normal tracking-tight text-[#F4F1EA] sm:text-4xl">
            Your Library
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Track movies saved to watch next, films you have finished, and favorites shaping your recommendations.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 text-xs text-zinc-400">
          <Info className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
          <span>Saved locally in this browser</span>
        </div>
      </div>

      <div
        className="mb-8 flex flex-wrap gap-6 border-b border-white/[0.08]"
        role="tablist"
        aria-label="Library sections"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'watchlist'}
          onClick={() => setTab('watchlist')}
          className={`relative inline-flex items-center gap-2 pb-3 text-sm font-medium transition-colors whitespace-nowrap ${
            tab === 'watchlist' ? 'text-[#E5B869]' : 'text-zinc-400 hover:text-[#F4F1EA]'
          }`}
        >
          <Bookmark className="h-4 w-4" aria-hidden="true" />
          Watchlist ({watchlist.length})
          {tab === 'watchlist' && (
            <span className="absolute inset-x-0 -bottom-px h-[2px] bg-[#E5B869]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'watched'}
          onClick={() => setTab('watched')}
          className={`relative inline-flex items-center gap-2 pb-3 text-sm font-medium transition-colors whitespace-nowrap ${
            tab === 'watched' ? 'text-[#E5B869]' : 'text-zinc-400 hover:text-[#F4F1EA]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          Watched ({watched.length})
          {tab === 'watched' && (
            <span className="absolute inset-x-0 -bottom-px h-[2px] bg-[#E5B869]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'liked'}
          onClick={() => setTab('liked')}
          className={`relative inline-flex items-center gap-2 pb-3 text-sm font-medium transition-colors whitespace-nowrap ${
            tab === 'liked' ? 'text-[#E5B869]' : 'text-zinc-400 hover:text-[#F4F1EA]'
          }`}
        >
          <Heart className="h-4 w-4" aria-hidden="true" />
          Liked ({liked.length})
          {tab === 'liked' && (
            <span className="absolute inset-x-0 -bottom-px h-[2px] bg-[#E5B869]" aria-hidden="true" />
          )}
        </button>
      </div>

      {activeList.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E0E12] px-6 py-16 text-center">
          <p className="font-editorial text-2xl font-normal text-[#F4F1EA]">
            No movies in your {tab} list yet
          </p>
          <p className="mt-1.5 text-sm text-zinc-400">
            Explore trending releases or ask the AI engine for tailored recommendations.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="rounded-xl bg-[#E5B869] px-5 py-2.5 text-sm font-semibold text-[#08080B] hover:bg-[#F0C87D]"
            >
              Browse Discover
            </button>
            <button
              type="button"
              onClick={() => onNavigate('recommendations')}
              className="rounded-xl border border-white/15 bg-[#08080B] px-5 py-2.5 text-sm font-semibold text-zinc-200 hover:text-[#F4F1EA]"
            >
              Get AI Picks
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {activeList.map((movie) => (
            <div key={movie.id} className="flex flex-col">
              <MovieCard
                movie={movie}
                inWatchlist={isInWatchlist(movie.id)}
                onToggleWatchlist={onToggleWatchlist}
                onSelect={onSelectMovie}
              />
              <div className="mt-2 flex items-center justify-between gap-2 px-0.5">
                {tab === 'watchlist' && (
                  <button
                    type="button"
                    onClick={() => onRemoveFromWatchlist(movie.id)}
                    className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                )}
                {tab === 'watched' && (
                  <button
                    type="button"
                    onClick={() => onToggleWatched(movie)}
                    className="text-xs text-zinc-400 hover:text-red-300"
                  >
                    Unmark watched
                  </button>
                )}
                {tab === 'liked' && (
                  <button
                    type="button"
                    onClick={() => onToggleLike(movie)}
                    className="text-xs text-zinc-400 hover:text-red-300"
                  >
                    Unlike
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
