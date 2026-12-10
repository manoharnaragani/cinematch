import type {
  CastMember,
  DiscoverFilters,
  FavoritePerson,
  MovieDetail,
  MovieSummary,
  OttPlatformId,
  PreferredEra,
  ProfileSuggestion,
  SupportedCountry,
  UserPreferences,
  VideoItem,
} from '../src/types/movie';
import {
  getStarterMovieDetail,
  getStarterMovieSummaries,
  STARTER_CATALOG,
} from '../src/data/starterCatalog';
import {
  filterAndSortMovies,
  GENRE_NAME_TO_ID,
  getEraDateRange,
  getYearFromDate,
  mapGenreIdsToNames,
  searchMoviesLocal,
} from '../src/utils/helpers';
import { buildLocalProfileRecommendations } from '../src/utils/profile';
import { isTmdbConfigured, tmdbFetch } from './tmdbHttp';
import {
  fetchWatchProvidersBatch,
  resolveTmdbProviderIdsForPlatforms,
} from './tmdbWatchProviders';

export { isTmdbConfigured };

const TMDB_POSTER_BASE = 'https://image.tmdb.org/t/p/w500';
const TMDB_BACKDROP_BASE = 'https://image.tmdb.org/t/p/original';
const TMDB_PROFILE_BASE = 'https://image.tmdb.org/t/p/w185';

interface TmdbRawMovie {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  genre_ids?: number[];
  genres?: Array<{ id: number; name: string }>;
  original_language?: string;
}

function normalizeTmdbMovie(raw: TmdbRawMovie): MovieSummary {
  const genreIds = Array.isArray(raw.genre_ids)
    ? raw.genre_ids
    : Array.isArray(raw.genres)
      ? raw.genres.map((g) => g.id)
      : [];
  const genres = Array.isArray(raw.genres)
    ? raw.genres.map((g) => g.name)
    : mapGenreIdsToNames(genreIds);

  const releaseDate = raw.release_date || '';
  return {
    id: raw.id,
    title: raw.title || raw.name || 'Untitled',
    overview: raw.overview || 'No overview available.',
    posterUrl: raw.poster_path ? `${TMDB_POSTER_BASE}${raw.poster_path}` : null,
    backdropUrl: raw.backdrop_path ? `${TMDB_BACKDROP_BASE}${raw.backdrop_path}` : null,
    releaseDate,
    releaseYear: getYearFromDate(releaseDate),
    voteAverage: typeof raw.vote_average === 'number' ? raw.vote_average : 0,
    voteCount: typeof raw.vote_count === 'number' ? raw.vote_count : 0,
    popularity: typeof raw.popularity === 'number' ? raw.popularity : 0,
    genreIds,
    genres,
    originalLanguage: raw.original_language || 'en',
    verifiedSource: 'tmdb',
  };
}

const CACHE_TTL_MS = 3 * 60 * 1000;
const responseCache = new Map<string, { data: unknown; expiresAt: number }>();

function getCachedValue<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCachedValue<T>(key: string, value: T, ttlMs = CACHE_TTL_MS): T {
  if (responseCache.size > 250) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { data: value, expiresAt: Date.now() + ttlMs });
  return value;
}

function clampPage(page: number): number {
  if (!Number.isFinite(page)) return 1;
  return Math.max(1, Math.min(500, Math.floor(page)));
}

function paginateLocal(items: MovieSummary[], page: number, pageSize = 20) {
  const safePage = clampPage(page);
  const totalResults = items.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));
  const start = (safePage - 1) * pageSize;
  return {
    movies: items.slice(start, start + pageSize),
    page: safePage,
    totalPages,
    totalResults,
  };
}

const GENRE_SEARCH_ALIASES: Record<string, number> = {
  ...GENRE_NAME_TO_ID,
  'sci-fi': 878,
  scifi: 878,
  'sci fi': 878,
  'rom-com': 10749,
  romcom: 10749,
  animated: 16,
  anime: 16,
  doc: 99,
  docs: 99,
  suspense: 53,
};

export type TmdbCategory =
  | 'trending_day'
  | 'trending_week'
  | 'popular'
  | 'top_rated'
  | 'now_playing'
  | 'upcoming';

export const VALID_TMDB_CATEGORIES: readonly TmdbCategory[] = [
  'trending_day',
  'trending_week',
  'popular',
  'top_rated',
  'now_playing',
  'upcoming',
];

const CATEGORY_TO_ENDPOINT: Record<TmdbCategory, string> = {
  trending_day: '/trending/movie/day',
  trending_week: '/trending/movie/week',
  popular: '/movie/popular',
  top_rated: '/movie/top_rated',
  now_playing: '/movie/now_playing',
  upcoming: '/movie/upcoming',
};

export async function fetchCategoryMovies(
  category: TmdbCategory,
  page = 1
): Promise<{
  movies: MovieSummary[];
  page: number;
  totalPages: number;
  totalResults: number;
  tmdbConfigured: boolean;
}> {
  const safePage = clampPage(page);
  if (!isTmdbConfigured()) {
    const all = getStarterMovieSummaries();
    const matched = all.filter((m) => m.categories?.includes(category));
    const pool = matched.length > 0 ? matched : all.slice(0, 10);
    return {
      ...paginateLocal(pool, safePage),
      tmdbConfigured: false,
    };
  }

  const cacheKey = `cat:${category}:${safePage}`;
  const cached = getCachedValue<{
    movies: MovieSummary[];
    page: number;
    totalPages: number;
    totalResults: number;
    tmdbConfigured: boolean;
  }>(cacheKey);
  if (cached) return cached;

  const endpoint = CATEGORY_TO_ENDPOINT[category] || '/movie/popular';
  const data = await tmdbFetch<{
    results?: TmdbRawMovie[];
    page?: number;
    total_pages?: number;
    total_results?: number;
  }>(endpoint, { page: safePage, language: 'en-US' });
  const movies = (data.results || []).map(normalizeTmdbMovie);
  return setCachedValue(cacheKey, {
    movies,
    page: data.page || safePage,
    totalPages: Math.min(data.total_pages || 1, 500),
    totalResults: data.total_results ?? movies.length,
    tmdbConfigured: true,
  });
}

export async function searchMoviesTmdb(
  query: string,
  page = 1
): Promise<{
  movies: MovieSummary[];
  page: number;
  totalPages: number;
  totalResults: number;
  tmdbConfigured: boolean;
}> {
  const safePage = clampPage(page);
  const trimmed = query.trim();
  if (!trimmed) {
    return {
      movies: [],
      page: safePage,
      totalPages: 1,
      totalResults: 0,
      tmdbConfigured: isTmdbConfigured(),
    };
  }

  if (!isTmdbConfigured()) {
    const matches = searchMoviesLocal(getStarterMovieSummaries(), trimmed);
    return { ...paginateLocal(matches, safePage), tmdbConfigured: false };
  }

  const cacheKey = `search:${trimmed.toLowerCase()}:${safePage}`;
  const cached = getCachedValue<{
    movies: MovieSummary[];
    page: number;
    totalPages: number;
    totalResults: number;
    tmdbConfigured: boolean;
  }>(cacheKey);
  if (cached) return cached;

  const lower = trimmed.toLowerCase();
  const matchedGenreId = GENRE_SEARCH_ALIASES[lower];
  const matchedYear = /^(19\d{2}|20[0-3]\d)$/.test(trimmed) ? trimmed : undefined;

  const [movieRes, personRes, discoverRes] = await Promise.all([
    tmdbFetch<{
      results?: TmdbRawMovie[];
      page?: number;
      total_pages?: number;
      total_results?: number;
    }>('/search/movie', {
      query: trimmed,
      page: safePage,
      include_adult: 'false',
      language: 'en-US',
    }),
    safePage === 1
      ? tmdbFetch<{
          results?: Array<{
            id: number;
            name: string;
            known_for?: TmdbRawMovie[];
          }>;
        }>('/search/person', {
          query: trimmed,
          page: 1,
          include_adult: 'false',
          language: 'en-US',
        }).catch(() => ({ results: [] }))
      : Promise.resolve({ results: [] }),
    matchedGenreId || matchedYear
      ? tmdbFetch<{
          results?: TmdbRawMovie[];
          total_pages?: number;
          total_results?: number;
        }>('/discover/movie', {
          page: safePage,
          include_adult: 'false',
          language: 'en-US',
          sort_by: 'popularity.desc',
          'vote_count.gte': 30,
          with_genres: matchedGenreId,
          primary_release_year: matchedYear,
        }).catch(() => ({ results: [], total_pages: 1, total_results: 0 }))
      : Promise.resolve(null),
  ]);

  const byId = new Map<number, MovieSummary>();

  // When searching directly by genre name or 4-digit year, lead with verified Discover matches
  if (discoverRes && (discoverRes.results || []).length > 0) {
    for (const raw of discoverRes.results || []) {
      if (raw?.id) byId.set(raw.id, normalizeTmdbMovie(raw));
    }
  }

  for (const raw of movieRes.results || []) {
    if (raw?.id && !byId.has(raw.id)) {
      byId.set(raw.id, normalizeTmdbMovie(raw));
    }
  }

  for (const person of (personRes.results || []).slice(0, 3)) {
    for (const kf of person.known_for || []) {
      if (kf && kf.id && !byId.has(kf.id) && (kf.title || kf.release_date)) {
        byId.set(kf.id, normalizeTmdbMovie(kf));
      }
    }
  }

  const movies = Array.from(byId.values());
  const totalPages = Math.min(
    Math.max(discoverRes?.total_pages || 1, movieRes.total_pages || 1),
    500
  );
  const totalResults = Math.max(
    discoverRes?.total_results || 0,
    movieRes.total_results || 0,
    movies.length
  );

  return setCachedValue(cacheKey, {
    movies,
    page: safePage,
    totalPages,
    totalResults,
    tmdbConfigured: true,
  });
}

export async function discoverMoviesTmdb(
  filters: DiscoverFilters & {
    explicitOttIds?: OttPlatformId[];
    era?: PreferredEra | string;
  },
  page = 1
): Promise<{
  movies: MovieSummary[];
  page: number;
  totalPages: number;
  totalResults: number;
  tmdbConfigured: boolean;
  watchRegion?: SupportedCountry;
}> {
  const safePage = clampPage(page);
  const watchRegion: SupportedCountry = filters.watchRegion || 'IN';

  if (!isTmdbConfigured()) {
    const filtered = filterAndSortMovies(getStarterMovieSummaries(), filters);
    return {
      ...paginateLocal(filtered, safePage),
      tmdbConfigured: false,
      watchRegion,
    };
  }

  let targetOtts: OttPlatformId[] = [];
  if (Array.isArray(filters.explicitOttIds) && filters.explicitOttIds.length > 0) {
    targetOtts = filters.explicitOttIds;
  } else if (filters.ottPlatform === 'my_subscriptions') {
    targetOtts = filters.subscribedOtts || [];
    if (targetOtts.length === 0) {
      return {
        movies: [],
        page: safePage,
        totalPages: 1,
        totalResults: 0,
        tmdbConfigured: true,
        watchRegion,
      };
    }
  } else if (filters.ottPlatform && filters.ottPlatform !== 'all') {
    targetOtts = [filters.ottPlatform];
  }

  const cacheKey = `disc:${safePage}:${watchRegion}:${JSON.stringify({
    genreId: filters.genreId || null,
    language: filters.language || 'all',
    year: filters.year || '',
    era: filters.era || 'any',
    minRating: filters.minRating || 0,
    minPopularity: filters.minPopularity || 0,
    category: filters.category || 'all',
    sortBy: filters.sortBy || 'popularity.desc',
    otts: targetOtts,
  })}`;
  const cached = getCachedValue<{
    movies: MovieSummary[];
    page: number;
    totalPages: number;
    totalResults: number;
    tmdbConfigured: boolean;
    watchRegion?: SupportedCountry;
  }>(cacheKey);
  if (cached) return cached;

  const hasOttFilter = targetOtts.length > 0;
  const params: Record<string, string | number | undefined> = {
    page: safePage,
    include_adult: 'false',
    language: 'en-US',
    sort_by: filters.sortBy || 'popularity.desc',
    'vote_count.gte': hasOttFilter
      ? filters.sortBy === 'vote_average.desc'
        ? 15
        : 3
      : filters.sortBy === 'vote_average.desc'
        ? 150
        : 25,
  };

  if (hasOttFilter) {
    const providerIds = await resolveTmdbProviderIdsForPlatforms(targetOtts, watchRegion);
    if (providerIds.length === 0) {
      return {
        movies: [],
        page: safePage,
        totalPages: 1,
        totalResults: 0,
        tmdbConfigured: true,
        watchRegion,
      };
    }
    params.watch_region = watchRegion;
    params.with_watch_providers = providerIds.join('|');
    params.with_watch_monetization_types = 'flatrate|free|ads|rent|buy';
  }

  if (filters.genreId) params.with_genres = filters.genreId;
  if (filters.language && filters.language !== 'all' && filters.language !== 'other') {
    params.with_original_language = filters.language;
  }
  if (filters.year && /^\d{4}$/.test(filters.year)) {
    params.primary_release_year = filters.year;
  } else if (filters.era && filters.era !== 'any') {
    const eraRange = getEraDateRange(filters.era);
    if (eraRange.gte) params['primary_release_date.gte'] = eraRange.gte;
    if (eraRange.lte) params['primary_release_date.lte'] = eraRange.lte;
  }
  if (typeof filters.minRating === 'number' && filters.minRating > 0) {
    params['vote_average.gte'] = filters.minRating;
  }

  if (filters.category && filters.category !== 'all') {
    if (filters.category === 'top_rated') {
      params.sort_by = 'vote_average.desc';
      params['vote_count.gte'] = Math.max(Number(params['vote_count.gte'] || 0), 300);
    } else if (filters.category === 'upcoming') {
      const today = new Date().toISOString().slice(0, 10);
      params['primary_release_date.gte'] = today;
      params['vote_count.gte'] = 0;
    } else if (filters.category === 'now_playing') {
      const now = new Date();
      const twoMonthsAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);
      params['primary_release_date.gte'] = twoMonthsAgo;
      params['primary_release_date.lte'] = now.toISOString().slice(0, 10);
    }
  }

  const data = await tmdbFetch<{
    results?: TmdbRawMovie[];
    page?: number;
    total_pages?: number;
    total_results?: number;
  }>('/discover/movie', params);
  let movies = (data.results || []).map(normalizeTmdbMovie);

  if (typeof filters.minPopularity === 'number' && filters.minPopularity > 0) {
    movies = movies.filter((m) => m.popularity >= filters.minPopularity!);
  }

  // Verify returned titles strictly against Watch Providers for the active region
  // so Discover results always match Movie Details "Where to Watch" availability.
  if (hasOttFilter && movies.length > 0) {
    const availabilityMap = await fetchWatchProvidersBatch(
      movies.map((m) => m.id),
      watchRegion
    );
    movies = movies.filter((m) => {
      const avail = availabilityMap.get(m.id);
      if (!avail) return false;
      return targetOtts.some((ottId) => avail.availableCanonicalIds.includes(ottId));
    });
  }

  return setCachedValue(cacheKey, {
    movies,
    page: data.page || safePage,
    totalPages: Math.min(data.total_pages || 1, 500),
    totalResults: data.total_results ?? movies.length,
    tmdbConfigured: true,
    watchRegion,
  });
}

export async function fetchMovieDetailTmdb(
  movieId: number
): Promise<{ movie: MovieDetail | null; tmdbConfigured: boolean }> {
  if (!isTmdbConfigured()) {
    return {
      movie: getStarterMovieDetail(movieId),
      tmdbConfigured: false,
    };
  }

  const cacheKey = `detail:${movieId}`;
  const cached = getCachedValue<{ movie: MovieDetail | null; tmdbConfigured: boolean }>(cacheKey);
  if (cached) return cached;

  const [detail, credits, videos, similar, recommendations] = await Promise.all([
    tmdbFetch<
      TmdbRawMovie & {
        runtime?: number | null;
        tagline?: string;
        status?: string;
        budget?: number;
        revenue?: number;
        production_companies?: Array<{ id: number; name: string; origin_country?: string }>;
        spoken_languages?: Array<{ english_name?: string; name?: string }>;
      }
    >(`/movie/${movieId}`, { language: 'en-US' }),
    tmdbFetch<{
      cast?: Array<{
        id: number;
        name: string;
        character?: string;
        profile_path?: string | null;
      }>;
      crew?: Array<{
        id: number;
        name: string;
        job?: string;
      }>;
    }>(`/movie/${movieId}/credits`, { language: 'en-US' }).catch(() => ({ cast: [], crew: [] })),
    tmdbFetch<{
      results?: Array<{
        id: string;
        key: string;
        name: string;
        site: string;
        type: string;
        official?: boolean;
      }>;
    }>(`/movie/${movieId}/videos`, { language: 'en-US' }).catch(() => ({ results: [] })),
    tmdbFetch<{ results?: TmdbRawMovie[] }>(`/movie/${movieId}/similar`, {
      language: 'en-US',
      page: 1,
    }).catch(() => ({ results: [] })),
    tmdbFetch<{ results?: TmdbRawMovie[] }>(`/movie/${movieId}/recommendations`, {
      language: 'en-US',
      page: 1,
    }).catch(() => ({ results: [] })),
  ]);

  const base = normalizeTmdbMovie(detail);
  const directorCrew = (credits.crew || []).find((c) => c.job === 'Director');
  const castList: CastMember[] = (credits.cast || []).slice(0, 12).map((c) => ({
    id: c.id,
    name: c.name,
    character: c.character || '',
    profileUrl: c.profile_path ? `${TMDB_PROFILE_BASE}${c.profile_path}` : null,
  }));

  const trailerVideos: VideoItem[] = (videos.results || [])
    .filter((v) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser'))
    .sort((a, b) => Number(Boolean(b.official)) - Number(Boolean(a.official)))
    .map((v) => ({
      id: v.id,
      key: v.key,
      name: v.name,
      site: v.site,
      type: v.type,
      official: Boolean(v.official),
    }));

  const safeVideos = trailerVideos.filter((v) => /^[a-zA-Z0-9_-]{6,20}$/.test(v.key));

  const movieDetail: MovieDetail = {
    ...base,
    runtime: detail.runtime ?? null,
    tagline: detail.tagline || '',
    status: detail.status || 'Released',
    budget: detail.budget || 0,
    revenue: detail.revenue || 0,
    productionCompanies: (detail.production_companies || []).map((pc) => ({
      id: pc.id,
      name: pc.name,
      originCountry: pc.origin_country || '',
    })),
    spokenLanguages: (detail.spoken_languages || [])
      .map((l) => l.english_name || l.name || '')
      .filter(Boolean),
    cast: castList,
    castNames: castList.map((c) => c.name),
    director: directorCrew?.name || 'Unknown Director',
    trailers: safeVideos,
    trailerKey: safeVideos[0]?.key || null,
    similar: (similar.results || []).slice(0, 12).map(normalizeTmdbMovie),
    recommendations: (recommendations.results || []).slice(0, 12).map(normalizeTmdbMovie),
  };

  return setCachedValue(cacheKey, { movie: movieDetail, tmdbConfigured: true });
}

export async function searchMovieExactTmdb(
  title: string,
  year?: number
): Promise<MovieSummary | null> {
  if (!isTmdbConfigured()) return null;
  const data = await tmdbFetch<{ results?: TmdbRawMovie[] }>('/search/movie', {
    query: title,
    year: year && year > 1900 ? year : undefined,
    include_adult: 'false',
    language: 'en-US',
    page: 1,
  });

  const first = data.results?.[0];
  if (!first) return null;
  return normalizeTmdbMovie(first);
}

interface TmdbRawPerson {
  id: number;
  name: string;
  profile_path?: string | null;
  known_for_department?: string;
  known_for?: Array<{ title?: string; name?: string }>;
}

export async function searchPeopleTmdb(
  query: string,
  role: 'actor' | 'director' | 'all' = 'all'
): Promise<{ people: FavoritePerson[]; tmdbConfigured: boolean }> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { people: [], tmdbConfigured: isTmdbConfigured() };
  }

  if (!isTmdbConfigured()) {
    const q = trimmed.toLowerCase();
    const byId = new Map<number, FavoritePerson>();
    for (const movie of STARTER_CATALOG) {
      if (role !== 'director') {
        for (const c of movie.cast) {
          if (c.name.toLowerCase().includes(q) && !byId.has(c.id)) {
            byId.set(c.id, {
              id: c.id,
              name: c.name,
              profileUrl: c.profileUrl,
              knownForDepartment: 'Acting',
              knownForTitles: [movie.title],
            });
          }
        }
      }
      if (role !== 'actor' && movie.director.toLowerCase().includes(q)) {
        const dirId = 900000 + Math.abs(movie.director.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0));
        if (!byId.has(dirId)) {
          byId.set(dirId, {
            id: dirId,
            name: movie.director,
            profileUrl: null,
            knownForDepartment: 'Directing',
            knownForTitles: [movie.title],
          });
        }
      }
    }
    return { people: Array.from(byId.values()).slice(0, 12), tmdbConfigured: false };
  }

  const data = await tmdbFetch<{ results?: TmdbRawPerson[] }>('/search/person', {
    query: trimmed,
    page: 1,
    include_adult: 'false',
    language: 'en-US',
  });

  const mapped: FavoritePerson[] = (data.results || []).map((p) => ({
    id: p.id,
    name: p.name,
    profileUrl: p.profile_path ? `${TMDB_PROFILE_BASE}${p.profile_path}` : null,
    knownForDepartment: p.known_for_department || 'Acting',
    knownForTitles: (p.known_for || [])
      .map((kf) => kf.title || kf.name || '')
      .filter(Boolean)
      .slice(0, 3),
  }));

  const sorted =
    role === 'director'
      ? [
          ...mapped.filter((p) => p.knownForDepartment === 'Directing'),
          ...mapped.filter((p) => p.knownForDepartment !== 'Directing'),
        ]
      : role === 'actor'
        ? [
            ...mapped.filter((p) => p.knownForDepartment === 'Acting'),
            ...mapped.filter((p) => p.knownForDepartment !== 'Acting'),
          ]
        : mapped;

  return { people: sorted.slice(0, 12), tmdbConfigured: true };
}

export async function fetchProfileRecommendationsTmdb(input: {
  preferences: UserPreferences;
  likedMovies: MovieSummary[];
  dislikedIds: number[];
}): Promise<{ suggestions: ProfileSuggestion[]; tmdbConfigured: boolean }> {
  const prefs = input.preferences;
  const likedMovies = Array.isArray(input.likedMovies) ? input.likedMovies : [];
  const dislikedIds = Array.isArray(input.dislikedIds) ? input.dislikedIds : [];
  const lovedMovies = Array.isArray(prefs.lovedMovies) ? prefs.lovedMovies : [];
  const favoriteActors = Array.isArray(prefs.favoriteActors) ? prefs.favoriteActors : [];
  const favoriteDirectors = Array.isArray(prefs.favoriteDirectors) ? prefs.favoriteDirectors : [];

  if (!isTmdbConfigured()) {
    const starter = getStarterMovieSummaries();
    const suggestions = buildLocalProfileRecommendations(
      starter,
      prefs,
      likedMovies,
      dislikedIds
    ).slice(0, 18);
    return { suggestions, tmdbConfigured: false };
  }

  const poolById = new Map<number, MovieSummary>();
  const reasonsByMovieId = new Map<number, string[]>();

  const addCandidate = (movie: MovieSummary, reason?: string) => {
    if (!poolById.has(movie.id)) {
      poolById.set(movie.id, movie);
    }
    if (reason) {
      const current = reasonsByMovieId.get(movie.id) || [];
      if (!current.includes(reason)) {
        current.push(reason);
        reasonsByMovieId.set(movie.id, current);
      }
    }
  };

  const tasks: Array<Promise<void>> = [];

  // 1. Discover movies featuring favorite actors (up to 3 actors)
  for (const actor of favoriteActors.slice(0, 3)) {
    if (!actor.id || actor.id <= 0) continue;
    tasks.push(
      tmdbFetch<{ results?: TmdbRawMovie[] }>('/discover/movie', {
        with_cast: actor.id,
        sort_by: 'popularity.desc',
        include_adult: 'false',
        language: 'en-US',
        'vote_count.gte': 15,
        page: 1,
      })
        .then((res) => {
          for (const raw of (res.results || []).slice(0, 8)) {
            addCandidate(normalizeTmdbMovie(raw), `Starring ${actor.name}`);
          }
        })
        .catch(() => {})
    );
  }

  // 2. Discover movies directed by favorite directors (up to 2 directors)
  for (const director of favoriteDirectors.slice(0, 2)) {
    if (!director.id || director.id <= 0) continue;
    tasks.push(
      tmdbFetch<{
        crew?: Array<TmdbRawMovie & { job?: string }>;
      }>(`/person/${director.id}/movie_credits`, { language: 'en-US' })
        .then((res) => {
          const directed = (res.crew || [])
            .filter((c) => c.job === 'Director')
            .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
            .slice(0, 8);
          for (const raw of directed) {
            addCandidate(normalizeTmdbMovie(raw), `Directed by ${director.name}`);
          }
        })
        .catch(() => {})
    );
  }

  // 3. Recommendations similar to Loved & Liked movies (up to 3 seeds)
  const seedQueue: Array<{ movie: MovieSummary; verb: 'loved' | 'liked' }> = [
    ...lovedMovies.slice(0, 2).map((movie) => ({ movie, verb: 'loved' as const })),
    ...likedMovies
      .filter((m) => !lovedMovies.some((lm) => lm.id === m.id))
      .slice(0, 2)
      .map((movie) => ({ movie, verb: 'liked' as const })),
  ].slice(0, 3);

  for (const seed of seedQueue) {
    tasks.push(
      tmdbFetch<{ results?: TmdbRawMovie[] }>(`/movie/${seed.movie.id}/recommendations`, {
        language: 'en-US',
        page: 1,
      })
        .then((res) => {
          for (const raw of (res.results || []).slice(0, 8)) {
            addCandidate(
              normalizeTmdbMovie(raw),
              `Because you ${seed.verb} ${seed.movie.title}`
            );
          }
        })
        .catch(() => {})
    );
  }

  // 4. Genre / Language / Era / Rating discover query
  const genreIds = (prefs.favoriteGenres || [])
    .map((g) => GENRE_NAME_TO_ID[g.toLowerCase()])
    .filter((id): id is number => Boolean(id));
  const eraRange = getEraDateRange((prefs.preferredEra || 'any') as PreferredEra);
  const langFilter = (prefs.preferredLanguages || []).find((l) => l !== 'other');

  const discoverParams: Record<string, string | number | undefined> = {
    page: 1,
    include_adult: 'false',
    language: 'en-US',
    sort_by: 'popularity.desc',
    'vote_count.gte': 40,
  };
  if (genreIds.length > 0) {
    discoverParams.with_genres = genreIds.slice(0, 3).join('|');
  }
  if (langFilter) {
    discoverParams.with_original_language = langFilter;
  }
  if (typeof prefs.preferredRating === 'number' && prefs.preferredRating > 0) {
    discoverParams['vote_average.gte'] = prefs.preferredRating;
  }
  if (eraRange.gte) discoverParams['primary_release_date.gte'] = eraRange.gte;
  if (eraRange.lte) discoverParams['primary_release_date.lte'] = eraRange.lte;

  tasks.push(
    tmdbFetch<{ results?: TmdbRawMovie[] }>('/discover/movie', discoverParams)
      .then((res) => {
        for (const raw of (res.results || []).slice(0, 14)) {
          addCandidate(normalizeTmdbMovie(raw));
        }
      })
      .catch(() => {})
  );

  await Promise.all(tasks);

  const suggestions = buildLocalProfileRecommendations(
    Array.from(poolById.values()),
    prefs,
    likedMovies,
    dislikedIds,
    reasonsByMovieId
  ).slice(0, 18);

  return { suggestions, tmdbConfigured: true };
}
