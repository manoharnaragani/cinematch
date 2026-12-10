import { useCallback, useEffect, useState } from 'react';
import type { ApiHealth, MovieSummary } from '../types/movie';
import { getApiHealth, getCategoryMovies } from '../services/tmdbService';

export interface HomeCatalogState {
  trending: MovieSummary[];
  popular: MovieSummary[];
  topRated: MovieSummary[];
  upcoming: MovieSummary[];
  nowPlaying: MovieSummary[];
  loading: boolean;
  error: string | null;
  tmdbConfigured: boolean;
  apiHealth: ApiHealth;
  reload: () => void;
}

export function useMovies(): HomeCatalogState {
  const [trending, setTrending] = useState<MovieSummary[]>([]);
  const [popular, setPopular] = useState<MovieSummary[]>([]);
  const [topRated, setTopRated] = useState<MovieSummary[]>([]);
  const [upcoming, setUpcoming] = useState<MovieSummary[]>([]);
  const [nowPlaying, setNowPlaying] = useState<MovieSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tmdbConfigured, setTmdbConfigured] = useState(false);
  const [apiHealth, setApiHealth] = useState<ApiHealth>({
    tmdbConfigured: false,
    geminiConfigured: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [health, tr, pop, top, up, now] = await Promise.all([
        getApiHealth().catch(() => ({ tmdbConfigured: false, geminiConfigured: false })),
        getCategoryMovies('trending_day'),
        getCategoryMovies('popular'),
        getCategoryMovies('top_rated'),
        getCategoryMovies('upcoming'),
        getCategoryMovies('now_playing'),
      ]);
      setApiHealth(health);
      setTrending(tr.movies);
      setPopular(pop.movies);
      setTopRated(top.movies);
      setUpcoming(up.movies);
      setNowPlaying(now.movies);
      setTmdbConfigured(tr.tmdbConfigured);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load movies');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return {
    trending,
    popular,
    topRated,
    upcoming,
    nowPlaying,
    loading,
    error,
    tmdbConfigured,
    apiHealth,
    reload: load,
  };
}
