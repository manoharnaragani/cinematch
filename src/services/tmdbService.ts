import type {
  ApiHealth,
  DiscoverFilters,
  FavoritePerson,
  MovieDetail,
  MovieSummary,
  OttPlatformInfo,
  ProfileSuggestion,
  SupportedCountry,
  UserPreferences,
  WatchAvailability,
} from '../types/movie';
import {
  fetchMovieWatchProviders,
  fetchTvWatchProviders,
  fetchWatchProvidersDirectory,
  seedWatchProviderCache,
} from './tmdbWatchProviderService';

export type MovieCategoryKey =
  | 'trending_day'
  | 'trending_week'
  | 'popular'
  | 'top_rated'
  | 'now_playing'
  | 'upcoming';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function getApiHealth(): Promise<ApiHealth> {
  return fetchJson<ApiHealth>('/api/health');
}

export async function getOttProvidersDirectory(
  region: SupportedCountry = 'IN'
): Promise<{ platforms: OttPlatformInfo[]; tmdbConfigured: boolean; region: SupportedCountry }> {
  return fetchWatchProvidersDirectory(region);
}

export async function getCategoryMovies(
  category: MovieCategoryKey,
  page = 1
): Promise<{
  movies: MovieSummary[];
  page?: number;
  totalPages?: number;
  totalResults?: number;
  tmdbConfigured: boolean;
}> {
  return fetchJson(`/api/tmdb/category/${category}?page=${page}`);
}

export async function searchMovies(
  query: string,
  page = 1
): Promise<{
  movies: MovieSummary[];
  page?: number;
  totalPages?: number;
  totalResults?: number;
  tmdbConfigured: boolean;
}> {
  const params = new URLSearchParams({ query, page: String(page) });
  return fetchJson(`/api/tmdb/search?${params.toString()}`);
}

export async function searchPeople(
  query: string,
  role: 'actor' | 'director' | 'all' = 'all'
): Promise<{ people: FavoritePerson[]; tmdbConfigured: boolean }> {
  const params = new URLSearchParams({ query, role });
  return fetchJson(`/api/tmdb/people/search?${params.toString()}`);
}

export async function getProfileRecommendations(params: {
  preferences: UserPreferences;
  likedMovies: MovieSummary[];
  dislikedIds: number[];
}): Promise<{ suggestions: ProfileSuggestion[]; tmdbConfigured: boolean }> {
  return fetchJson('/api/tmdb/profile-recommendations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
}

export async function discoverMovies(
  filters: DiscoverFilters,
  page = 1
): Promise<{
  movies: MovieSummary[];
  page?: number;
  totalPages?: number;
  totalResults?: number;
  tmdbConfigured: boolean;
  watchRegion?: SupportedCountry;
}> {
  const params = new URLSearchParams({ page: String(page), sortBy: filters.sortBy });
  if (filters.genreId) params.set('genreId', String(filters.genreId));
  if (filters.language && filters.language !== 'all') params.set('language', filters.language);
  if (filters.year) params.set('year', filters.year);
  if (filters.minRating && filters.minRating > 0) params.set('minRating', String(filters.minRating));
  if (filters.minPopularity && filters.minPopularity > 0) {
    params.set('minPopularity', String(filters.minPopularity));
  }
  if (filters.category && filters.category !== 'all') params.set('category', filters.category);
  if (filters.watchRegion) params.set('watchRegion', filters.watchRegion);
  if (filters.ottPlatform && filters.ottPlatform !== 'all') {
    params.set('ottPlatform', filters.ottPlatform);
  }
  if (filters.subscribedOtts && filters.subscribedOtts.length > 0) {
    params.set('subscribedOtts', filters.subscribedOtts.join(','));
  }

  return fetchJson(`/api/tmdb/discover?${params.toString()}`);
}

export async function getMovieDetails(
  movieId: number,
  country: SupportedCountry = 'IN'
): Promise<{
  movie: MovieDetail;
  tmdbConfigured: boolean;
  watchAvailability?: WatchAvailability;
}> {
  const res = await fetchJson<{
    movie: MovieDetail;
    tmdbConfigured: boolean;
    watchAvailability?: WatchAvailability;
  }>(`/api/tmdb/movie/${movieId}?country=${encodeURIComponent(country)}`);
  if (res.watchAvailability) {
    seedWatchProviderCache(res.watchAvailability);
  }
  return res;
}

export async function getMovieWatchProviders(
  movieId: number,
  country: SupportedCountry = 'IN'
): Promise<WatchAvailability> {
  return fetchMovieWatchProviders(movieId, country);
}

export async function getTvWatchProviders(
  tvId: number,
  country: SupportedCountry = 'IN'
): Promise<WatchAvailability> {
  return fetchTvWatchProviders(tvId, country);
}
