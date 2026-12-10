import { useCallback, useEffect, useState } from 'react';
import type {
  FavoritePerson,
  MovieSummary,
  RecommendationResponse,
  UserPreferences,
} from '../types/movie';
import { DEFAULT_PREFERENCES } from '../utils/helpers';
import { normalizeProfilePreferences } from '../utils/profile';
import {
  sanitizeMovieArray,
  sanitizeNumberArray,
  sanitizeRecommendationHistory,
  sanitizeStringArray,
} from '../utils/security';

const STORAGE_KEYS = {
  watchlist: 'cinematch_watchlist_v1',
  watched: 'cinematch_watched_v1',
  liked: 'cinematch_liked_v1',
  disliked: 'cinematch_disliked_v1',
  preferences: 'cinematch_preferences_v1',
  searchHistory: 'cinematch_search_history_v1',
  recHistory: 'cinematch_rec_history_v1',
};

function readStorage<T>(key: string, fallback: T, sanitizer?: (raw: unknown) => T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    return sanitizer ? sanitizer(parsed) : (parsed as T);
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function useWatchlist() {
  const [watchlist, setWatchlist] = useState<MovieSummary[]>(() =>
    readStorage<MovieSummary[]>(STORAGE_KEYS.watchlist, [], (raw) => sanitizeMovieArray(raw, 300))
  );
  const [watched, setWatched] = useState<MovieSummary[]>(() =>
    readStorage<MovieSummary[]>(STORAGE_KEYS.watched, [], (raw) => sanitizeMovieArray(raw, 500))
  );
  const [liked, setLiked] = useState<MovieSummary[]>(() =>
    readStorage<MovieSummary[]>(STORAGE_KEYS.liked, [], (raw) => sanitizeMovieArray(raw, 300))
  );
  const [dislikedIds, setDislikedIds] = useState<number[]>(() =>
    readStorage<number[]>(STORAGE_KEYS.disliked, [], (raw) => sanitizeNumberArray(raw, 500))
  );
  const [preferences, setPreferences] = useState<UserPreferences>(() => {
    const stored = readStorage<Partial<UserPreferences>>(STORAGE_KEYS.preferences, {});
    const safeStored =
      stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
    return normalizeProfilePreferences({
      ...DEFAULT_PREFERENCES,
      ...safeStored,
    });
  });
  const [searchHistory, setSearchHistory] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.searchHistory, [], (raw) => sanitizeStringArray(raw, 8))
  );
  const [recommendationHistory, setRecommendationHistory] = useState<RecommendationResponse[]>(() =>
    readStorage<RecommendationResponse[]>(
      STORAGE_KEYS.recHistory,
      [],
      sanitizeRecommendationHistory
    )
  );

  useEffect(() => writeStorage(STORAGE_KEYS.watchlist, watchlist), [watchlist]);
  useEffect(() => writeStorage(STORAGE_KEYS.watched, watched), [watched]);
  useEffect(() => writeStorage(STORAGE_KEYS.liked, liked), [liked]);
  useEffect(() => writeStorage(STORAGE_KEYS.disliked, dislikedIds), [dislikedIds]);
  useEffect(() => writeStorage(STORAGE_KEYS.preferences, preferences), [preferences]);
  useEffect(() => writeStorage(STORAGE_KEYS.searchHistory, searchHistory), [searchHistory]);
  useEffect(() => writeStorage(STORAGE_KEYS.recHistory, recommendationHistory), [recommendationHistory]);

  const toggleWatchlist = useCallback((movie: MovieSummary) => {
    setWatchlist((prev) => {
      const exists = prev.some((m) => m.id === movie.id);
      return exists ? prev.filter((m) => m.id !== movie.id) : [movie, ...prev];
    });
  }, []);

  const removeFromWatchlist = useCallback((movieId: number) => {
    setWatchlist((prev) => prev.filter((m) => m.id !== movieId));
  }, []);

  const toggleWatched = useCallback((movie: MovieSummary) => {
    setWatched((prev) => {
      const exists = prev.some((m) => m.id === movie.id);
      return exists ? prev.filter((m) => m.id !== movie.id) : [movie, ...prev];
    });
  }, []);

  const toggleLike = useCallback(
    (movie: MovieSummary) => {
      const currentlyLiked = liked.some((m) => m.id === movie.id);
      setLiked((prev) => {
        const exists = prev.some((m) => m.id === movie.id);
        return exists ? prev.filter((m) => m.id !== movie.id) : [movie, ...prev];
      });
      if (!currentlyLiked) {
        setDislikedIds((d) => d.filter((id) => id !== movie.id));
      }
    },
    [liked]
  );

  const toggleDislike = useCallback(
    (movieId: number) => {
      const currentlyDisliked = dislikedIds.includes(movieId);
      setDislikedIds((prev) => {
        const exists = prev.includes(movieId);
        return exists ? prev.filter((id) => id !== movieId) : [movieId, ...prev];
      });
      if (!currentlyDisliked) {
        setLiked((l) => l.filter((m) => m.id !== movieId));
        setPreferences((p) => ({
          ...p,
          lovedMovies: (p.lovedMovies || []).filter((m) => m.id !== movieId),
        }));
      }
    },
    [dislikedIds]
  );

  const toggleLovedMovie = useCallback(
    (movie: MovieSummary) => {
      const currentlyLoved = (preferences.lovedMovies || []).some((m) => m.id === movie.id);
      setPreferences((prev) => {
        const current = prev.lovedMovies || [];
        const exists = current.some((m) => m.id === movie.id);
        return {
          ...prev,
          lovedMovies: exists
            ? current.filter((m) => m.id !== movie.id)
            : [movie, ...current],
        };
      });
      if (!currentlyLoved) {
        setDislikedIds((d) => d.filter((id) => id !== movie.id));
      }
    },
    [preferences.lovedMovies]
  );

  const toggleFavoriteActor = useCallback((person: FavoritePerson) => {
    setPreferences((prev) => {
      const current = prev.favoriteActors || [];
      const exists = current.some((p) => p.id === person.id);
      return {
        ...prev,
        favoriteActors: exists
          ? current.filter((p) => p.id !== person.id)
          : [person, ...current],
      };
    });
  }, []);

  const toggleFavoriteDirector = useCallback((person: FavoritePerson) => {
    setPreferences((prev) => {
      const current = prev.favoriteDirectors || [];
      const exists = current.some((p) => p.id === person.id);
      return {
        ...prev,
        favoriteDirectors: exists
          ? current.filter((p) => p.id !== person.id)
          : [person, ...current],
      };
    });
  }, []);

  const savePreferences = useCallback((next: UserPreferences) => {
    setPreferences(normalizeProfilePreferences({ ...next, onboardingCompleted: true }));
  }, []);

  const setPreferredCountry = useCallback((country: UserPreferences['preferredCountry']) => {
    setPreferences((prev) => ({
      ...prev,
      preferredCountry: country,
    }));
  }, []);

  const addSearchQuery = useCallback((query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchHistory((prev) => {
      const deduped = prev.filter((q) => q.toLowerCase() !== trimmed.toLowerCase());
      return [trimmed, ...deduped].slice(0, 8);
    });
  }, []);

  const removeSearchQuery = useCallback((query: string) => {
    setSearchHistory((prev) => prev.filter((q) => q !== query));
  }, []);

  const clearSearchHistory = useCallback(() => {
    setSearchHistory([]);
  }, []);

  const addRecommendationHistory = useCallback((item: RecommendationResponse) => {
    setRecommendationHistory((prev) => [item, ...prev].slice(0, 12));
  }, []);

  const clearRecommendationHistory = useCallback(() => {
    setRecommendationHistory([]);
  }, []);

  const isInWatchlist = useCallback(
    (movieId: number) => watchlist.some((m) => m.id === movieId),
    [watchlist]
  );
  const isWatched = useCallback(
    (movieId: number) => watched.some((m) => m.id === movieId),
    [watched]
  );
  const isLiked = useCallback(
    (movieId: number) => liked.some((m) => m.id === movieId),
    [liked]
  );
  const isLoved = useCallback(
    (movieId: number) => (preferences.lovedMovies || []).some((m) => m.id === movieId),
    [preferences.lovedMovies]
  );
  const isDisliked = useCallback(
    (movieId: number) => dislikedIds.includes(movieId),
    [dislikedIds]
  );

  return {
    watchlist,
    watched,
    liked,
    dislikedIds,
    preferences,
    searchHistory,
    recommendationHistory,
    toggleWatchlist,
    removeFromWatchlist,
    toggleWatched,
    toggleLike,
    toggleLovedMovie,
    toggleDislike,
    toggleFavoriteActor,
    toggleFavoriteDirector,
    savePreferences,
    setPreferredCountry,
    addSearchQuery,
    removeSearchQuery,
    clearSearchHistory,
    addRecommendationHistory,
    clearRecommendationHistory,
    isInWatchlist,
    isWatched,
    isLiked,
    isLoved,
    isDisliked,
  };
}
