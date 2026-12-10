import type { FavoritePerson, MovieSummary, OttPlatformId, RecommendationResponse } from '../types/movie';
import { isOttPlatformId, isSupportedCountry } from './ott';

const YOUTUBE_KEY_PATTERN = /^[a-zA-Z0-9_-]{6,20}$/;

export function isValidYouTubeKey(key: unknown): key is string {
  return typeof key === 'string' && YOUTUBE_KEY_PATTERN.test(key.trim());
}

export function isSafeImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function sanitizeFavoritePersonArray(raw: unknown, maxItems = 30): FavoritePerson[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const clean: FavoritePerson[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = Number(obj.id);
    if (!Number.isInteger(id) || id <= 0 || seen.has(id)) continue;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    seen.add(id);
    clean.push({
      id,
      name: obj.name.trim().slice(0, 120),
      profileUrl: isSafeImageUrl(obj.profileUrl) ? obj.profileUrl : null,
      knownForDepartment:
        typeof obj.knownForDepartment === 'string' ? obj.knownForDepartment.slice(0, 40) : undefined,
      knownForTitles: Array.isArray(obj.knownForTitles)
        ? obj.knownForTitles.filter((t): t is string => typeof t === 'string').slice(0, 5)
        : undefined,
    });
    if (clean.length >= maxItems) break;
  }
  return clean;
}

export function sanitizeMovieSummary(raw: unknown): MovieSummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = Number(obj.id);
  if (!Number.isInteger(id) || id <= 0) return null;
  if (typeof obj.title !== 'string' || !obj.title.trim()) return null;

  const genres = Array.isArray(obj.genres)
    ? obj.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0).slice(0, 8)
    : [];
  const genreIds = Array.isArray(obj.genreIds)
    ? obj.genreIds.filter((gid): gid is number => typeof gid === 'number' && Number.isInteger(gid))
    : [];

  return {
    id,
    title: obj.title.trim().slice(0, 200),
    overview: typeof obj.overview === 'string' ? obj.overview.slice(0, 1500) : '',
    posterUrl: isSafeImageUrl(obj.posterUrl) ? obj.posterUrl : null,
    backdropUrl: isSafeImageUrl(obj.backdropUrl) ? obj.backdropUrl : null,
    releaseDate: typeof obj.releaseDate === 'string' ? obj.releaseDate.slice(0, 20) : '',
    releaseYear: typeof obj.releaseYear === 'string' ? obj.releaseYear.slice(0, 10) : 'TBA',
    voteAverage: typeof obj.voteAverage === 'number' && Number.isFinite(obj.voteAverage) ? obj.voteAverage : 0,
    voteCount: typeof obj.voteCount === 'number' && Number.isFinite(obj.voteCount) ? obj.voteCount : 0,
    popularity: typeof obj.popularity === 'number' && Number.isFinite(obj.popularity) ? obj.popularity : 0,
    genreIds,
    genres,
    originalLanguage: typeof obj.originalLanguage === 'string' ? obj.originalLanguage.slice(0, 10) : 'en',
    director: typeof obj.director === 'string' ? obj.director.slice(0, 120) : undefined,
    castNames: Array.isArray(obj.castNames)
      ? obj.castNames.filter((c): c is string => typeof c === 'string').slice(0, 15)
      : undefined,
    trailerKey: isValidYouTubeKey(obj.trailerKey) ? obj.trailerKey.trim() : null,
    verifiedSource: obj.verifiedSource === 'tmdb' ? 'tmdb' : 'starter-catalog',
  };
}

export function sanitizeMovieArray(raw: unknown, maxItems = 200): MovieSummary[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const clean: MovieSummary[] = [];
  for (const item of raw) {
    const sanitized = sanitizeMovieSummary(item);
    if (!sanitized || seen.has(sanitized.id)) continue;
    seen.add(sanitized.id);
    clean.push(sanitized);
    if (clean.length >= maxItems) break;
  }
  return clean;
}

export function sanitizeNumberArray(raw: unknown, maxItems = 500): number[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const clean: number[] = [];
  for (const val of raw) {
    if (typeof val === 'number' && Number.isInteger(val) && val > 0 && !seen.has(val)) {
      seen.add(val);
      clean.push(val);
      if (clean.length >= maxItems) break;
    }
  }
  return clean;
}

export function sanitizeStringArray(raw: unknown, maxItems = 20): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const val of raw) {
    if (typeof val === 'string') {
      const trimmed = val.trim().slice(0, 100);
      if (trimmed && !seen.has(trimmed.toLowerCase())) {
        seen.add(trimmed.toLowerCase());
        clean.push(trimmed);
        if (clean.length >= maxItems) break;
      }
    }
  }
  return clean;
}

export function sanitizeRecommendationHistory(raw: unknown): RecommendationResponse[] {
  if (!Array.isArray(raw)) return [];
  const clean: RecommendationResponse[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    if (typeof obj.id !== 'string' || typeof obj.query !== 'string') continue;
    if (!Array.isArray(obj.recommendations)) continue;

    const validRecs = obj.recommendations
      .map((rec) => {
        if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
        const r = rec as Record<string, unknown>;
        const movie = sanitizeMovieSummary(r.movie);
        if (!movie) return null;
        return {
          movie,
          aiReason: typeof r.aiReason === 'string' ? r.aiReason.slice(0, 600) : '',
          matchHighlights: sanitizeStringArray(r.matchHighlights, 5),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const rawCriteria =
      obj.extractedCriteria && typeof obj.extractedCriteria === 'object'
        ? (obj.extractedCriteria as Record<string, unknown>)
        : null;

    const ottPlatforms: OttPlatformId[] | undefined =
      rawCriteria && Array.isArray(rawCriteria.ottPlatforms)
        ? rawCriteria.ottPlatforms.filter((id): id is OttPlatformId => isOttPlatformId(id))
        : undefined;

    const criteriaCountry =
      rawCriteria && isSupportedCountry(rawCriteria.countryCode)
        ? rawCriteria.countryCode
        : undefined;

    clean.push({
      id: obj.id,
      query: obj.query.slice(0, 600),
      mood: typeof obj.mood === 'string' ? obj.mood.slice(0, 60) : undefined,
      countryCode: isSupportedCountry(obj.countryCode) ? obj.countryCode : undefined,
      summaryExplanation:
        typeof obj.summaryExplanation === 'string' ? obj.summaryExplanation.slice(0, 1000) : '',
      extractedCriteria: rawCriteria
        ? {
            genres: sanitizeStringArray(rawCriteria.genres, 8),
            moodLabel:
              typeof rawCriteria.moodLabel === 'string'
                ? rawCriteria.moodLabel.slice(0, 60)
                : '',
            languages: sanitizeStringArray(rawCriteria.languages, 8),
            era:
              typeof rawCriteria.era === 'string' ? rawCriteria.era.slice(0, 40) : 'Any',
            keywords: sanitizeStringArray(rawCriteria.keywords, 10),
            ottPlatforms,
            countryCode: criteriaCountry,
          }
        : {
            genres: [],
            moodLabel: '',
            languages: [],
            era: 'Any',
            keywords: [],
          },
      recommendations: validRecs,
      tmdbConfigured: Boolean(obj.tmdbConfigured),
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
    });

    if (clean.length >= 12) break;
  }
  return clean;
}
