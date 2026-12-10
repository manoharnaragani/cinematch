import { useCallback, useEffect, useState } from 'react';
import type { AppPage, MovieSummary } from './types/movie';
import { useMovies } from './hooks/useMovies';
import { useWatchlist } from './hooks/useWatchlist';
import { useRecommendations } from './hooks/useRecommendations';
import { buildAppPath, parseAppRoute } from './utils/routing';
import { Navbar } from './components/Navbar';
import { SearchBar } from './components/SearchBar';
import { TrailerModal } from './components/TrailerModal';
import { Home } from './pages/Home';
import { Discover } from './pages/Discover';
import { Recommendations } from './pages/Recommendations';
import { Trending } from './pages/Trending';
import { Watchlist } from './pages/Watchlist';
import { Profile } from './pages/Profile';
import { MovieDetails } from './pages/MovieDetails';

export default function App() {
  const [initialRoute] = useState(() => parseAppRoute(window.location.pathname));
  const [page, setPage] = useState<AppPage>(initialRoute.page);
  const [previousPage, setPreviousPage] = useState<AppPage>('home');
  const [selectedMovieId, setSelectedMovieId] = useState<number | null>(initialRoute.movieId);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pendingMoodId, setPendingMoodId] = useState<string | null>(null);
  const [trailerState, setTrailerState] = useState<{
    open: boolean;
    title: string;
    key: string | null | undefined;
  }>({ open: false, title: '', key: null });

  const catalog = useMovies();
  const library = useWatchlist();

  const ai = useRecommendations({
    preferences: library.preferences,
    likedMovies: library.liked,
    dislikedIds: library.dislikedIds,
    onSuccess: library.addRecommendationHistory,
  });

  useEffect(() => {
    const handlePopState = () => {
      const next = parseAppRoute(window.location.pathname);
      setPage(next.page);
      setSelectedMovieId(next.movieId);
      if (next.page !== 'recommendations') {
        setPendingMoodId(null);
      }
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const syncHistory = useCallback((nextPage: AppPage, nextMovieId?: number | null) => {
    const targetPath = buildAppPath(nextPage, nextMovieId);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ page: nextPage, movieId: nextMovieId ?? null }, '', targetPath);
    }
  }, []);

  const navigate = useCallback(
    (nextPage: AppPage) => {
      if (nextPage !== 'recommendations') {
        setPendingMoodId(null);
      }
      if (page !== 'movie') {
        setPreviousPage(page);
      }
      setPage(nextPage);
      syncHistory(nextPage);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [page, syncHistory]
  );

  const handleSelectMovie = useCallback(
    (movie: MovieSummary) => {
      if (page !== 'movie') {
        setPreviousPage(page);
      }
      setSelectedMovieId(movie.id);
      setPage('movie');
      syncHistory('movie', movie.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [page, syncHistory]
  );

  const handlePickMoodFromHome = useCallback(
    (moodId: string) => {
      setPendingMoodId(moodId);
      setPreviousPage('home');
      setPage('recommendations');
      syncHistory('recommendations');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [syncHistory]
  );

  const handleWatchTrailer = useCallback((movie: MovieSummary) => {
    setTrailerState({
      open: true,
      title: movie.title,
      key: movie.trailerKey || null,
    });
  }, []);

  const consumeInitialMood = useCallback(() => {
    setPendingMoodId(null);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#08080B] text-[#F4F1EA]">
      <Navbar
        currentPage={page}
        watchlistCount={library.watchlist.length}
        country={library.preferences.preferredCountry}
        displayName={library.preferences.displayName}
        onChangeCountry={library.setPreferredCountry}
        onNavigate={navigate}
        onOpenSearch={() => setSearchOpen(true)}
      />

      <main className="flex-1">
        {page === 'home' && (
          <Home
            trending={catalog.trending}
            popular={catalog.popular}
            topRated={catalog.topRated}
            upcoming={catalog.upcoming}
            nowPlaying={catalog.nowPlaying}
            loading={catalog.loading}
            error={catalog.error}
            tmdbConfigured={catalog.tmdbConfigured}
            preferences={library.preferences}
            likedMovies={library.liked}
            dislikedIds={library.dislikedIds}
            isInWatchlist={library.isInWatchlist}
            onToggleWatchlist={library.toggleWatchlist}
            onSelectMovie={handleSelectMovie}
            onWatchTrailer={handleWatchTrailer}
            onNavigate={navigate}
            onPickMood={handlePickMoodFromHome}
            onRetry={catalog.reload}
          />
        )}

        {page === 'discover' && (
          <Discover
            country={library.preferences.preferredCountry}
            subscribedOtts={library.preferences.subscribedOtts}
            onChangeCountry={library.setPreferredCountry}
            isInWatchlist={library.isInWatchlist}
            onToggleWatchlist={library.toggleWatchlist}
            onSelectMovie={handleSelectMovie}
          />
        )}

        {page === 'recommendations' && (
          <Recommendations
            preferences={library.preferences}
            likedMovies={library.liked}
            result={ai.result}
            loading={ai.loading}
            error={ai.error}
            history={library.recommendationHistory}
            initialMoodId={pendingMoodId}
            onConsumeInitialMood={consumeInitialMood}
            onRunPrompt={ai.runPrompt}
            onRunMood={ai.runMood}
            onSelectHistory={(item) => ai.setResult(item)}
            onClearHistory={library.clearRecommendationHistory}
            isInWatchlist={library.isInWatchlist}
            onToggleWatchlist={library.toggleWatchlist}
            onSelectMovie={handleSelectMovie}
            onNavigate={navigate}
          />
        )}

        {page === 'trending' && (
          <Trending
            isInWatchlist={library.isInWatchlist}
            onToggleWatchlist={library.toggleWatchlist}
            onSelectMovie={handleSelectMovie}
          />
        )}

        {page === 'watchlist' && (
          <Watchlist
            watchlist={library.watchlist}
            watched={library.watched}
            liked={library.liked}
            isInWatchlist={library.isInWatchlist}
            onToggleWatchlist={library.toggleWatchlist}
            onRemoveFromWatchlist={library.removeFromWatchlist}
            onToggleWatched={library.toggleWatched}
            onToggleLike={library.toggleLike}
            onSelectMovie={handleSelectMovie}
            onNavigate={navigate}
          />
        )}

        {(page === 'profile' || page === 'preferences') && (
          <Profile
            preferences={library.preferences}
            likedMovies={library.liked}
            watchedMovies={library.watched}
            watchlist={library.watchlist}
            watchedCount={library.watched.length}
            dislikedIds={library.dislikedIds}
            initialTab={page === 'preferences' ? 'edit' : 'home'}
            isInWatchlist={library.isInWatchlist}
            onToggleWatchlist={library.toggleWatchlist}
            onToggleLike={library.toggleLike}
            onSave={library.savePreferences}
            onSelectMovie={handleSelectMovie}
            onLaunchAiPrompt={(prompt) => {
              void ai.runPrompt(prompt);
            }}
            onNavigate={navigate}
          />
        )}

        {page === 'movie' && selectedMovieId !== null && (
          <MovieDetails
            movieId={selectedMovieId}
            country={library.preferences.preferredCountry}
            subscribedOtts={library.preferences.subscribedOtts}
            onChangeCountry={library.setPreferredCountry}
            isInWatchlist={library.isInWatchlist}
            isWatched={library.isWatched}
            isLiked={library.isLiked}
            isLoved={library.isLoved}
            isDisliked={library.isDisliked}
            onToggleWatchlist={library.toggleWatchlist}
            onToggleWatched={library.toggleWatched}
            onToggleLike={library.toggleLike}
            onToggleLoved={library.toggleLovedMovie}
            onToggleDislike={library.toggleDislike}
            onSelectMovie={handleSelectMovie}
            onOpenTrailer={(title, key) =>
              setTrailerState({ open: true, title, key })
            }
            onBack={() => navigate(previousPage)}
          />
        )}
      </main>

      <footer className="border-t border-white/[0.08] bg-[#08080B] py-8">
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-4 px-4 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-8">
          <div className="space-y-1">
            <p className="text-zinc-400">
              CineMatch — Discover Your Next Favorite Movie.
            </p>
            <p className="text-[11px] text-zinc-500">
              Movie metadata via TMDB · Streaming availability powered by JustWatch.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => navigate('discover')}
              className="hover:text-[#E5B869]"
            >
              Discover
            </button>
            <button
              type="button"
              onClick={() => navigate('recommendations')}
              className="hover:text-[#E5B869]"
            >
              AI Recommendations
            </button>
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="hover:text-[#E5B869]"
            >
              User Profile &amp; OTT Preferences
            </button>
          </div>
        </div>
      </footer>

      <SearchBar
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectMovie={handleSelectMovie}
        searchHistory={library.searchHistory}
        onAddHistory={library.addSearchQuery}
        onRemoveHistory={library.removeSearchQuery}
        onClearHistory={library.clearSearchHistory}
      />

      <TrailerModal
        isOpen={trailerState.open}
        movieTitle={trailerState.title}
        trailerKey={trailerState.key}
        onClose={() => setTrailerState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
