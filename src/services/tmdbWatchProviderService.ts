import type {
  AvailabilityCategoryKey,
  CategorizedProviderOffer,
  OttPlatformInfo,
  SupportedCountry,
  WatchAvailability,
} from '../types/ott';
import {
  AVAILABILITY_CATEGORY_META,
  createEmptyOffersByCategory,
  isSupportedCountry,
} from '../utils/ott';

const TITLE_CACHE_TTL_MS = 30 * 60 * 1000;
const DIRECTORY_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_TITLE_CACHE_SIZE = 200;

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const titleCache = new Map<string, CacheEntry<WatchAvailability>>();
const directoryCache = new Map<
  SupportedCountry,
  CacheEntry<{ platforms: OttPlatformInfo[]; tmdbConfigured: boolean; region: SupportedCountry }>
>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export class WatchProviderServiceError extends Error {
  status?: number;
  code: 'INVALID_ID' | 'RATE_LIMITED' | 'NETWORK_ERROR' | 'API_ERROR';

  constructor(
    message: string,
    code: 'INVALID_ID' | 'RATE_LIMITED' | 'NETWORK_ERROR' | 'API_ERROR',
    status?: number
  ) {
    super(message);
    this.name = 'WatchProviderServiceError';
    this.code = code;
    this.status = status;
  }
}

async function fetchJsonSafe<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    throw new WatchProviderServiceError(
      'Unable to reach CineMatch streaming availability service. Please check your connection and retry.',
      'NETWORK_ERROR'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const serverMessage =
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Streaming lookup failed (${res.status})`;
    if (res.status === 429) {
      throw new WatchProviderServiceError(
        'TMDB Watch Providers rate limit reached temporarily. Please wait a moment and try again.',
        'RATE_LIMITED',
        429
      );
    }
    throw new WatchProviderServiceError(serverMessage, 'API_ERROR', res.status);
  }

  return data as T;
}

function normalizeClientAvailability(raw: WatchAvailability): WatchAvailability {
  const offersByCategory = raw.offersByCategory || createEmptyOffersByCategory();
  return {
    ...raw,
    offersByCategory: {
      flatrate: Array.isArray(offersByCategory.flatrate) ? offersByCategory.flatrate : [],
      free: Array.isArray(offersByCategory.free) ? offersByCategory.free : [],
      ads: Array.isArray(offersByCategory.ads) ? offersByCategory.ads : [],
      rent: Array.isArray(offersByCategory.rent) ? offersByCategory.rent : [],
      buy: Array.isArray(offersByCategory.buy) ? offersByCategory.buy : [],
    },
    providers: Array.isArray(raw.providers) ? raw.providers : [],
    availableCanonicalIds: Array.isArray(raw.availableCanonicalIds)
      ? raw.availableCanonicalIds
      : [],
  };
}

export async function fetchWatchProvidersDirectory(
  region: SupportedCountry = 'IN'
): Promise<{ platforms: OttPlatformInfo[]; tmdbConfigured: boolean; region: SupportedCountry }> {
  const safeRegion: SupportedCountry = isSupportedCountry(region) ? region : 'IN';
  const cached = directoryCache.get(safeRegion);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const inflightKey = `directory:${safeRegion}`;
  const existing = inFlightRequests.get(inflightKey);
  if (existing) {
    return existing as Promise<{
      platforms: OttPlatformInfo[];
      tmdbConfigured: boolean;
      region: SupportedCountry;
    }>;
  }

  const promise = fetchJsonSafe<{
    platforms: OttPlatformInfo[];
    tmdbConfigured: boolean;
    region: SupportedCountry;
  }>(`/api/tmdb/providers?region=${encodeURIComponent(safeRegion)}`)
    .then((data) => {
      directoryCache.set(safeRegion, {
        expiresAt: Date.now() + DIRECTORY_CACHE_TTL_MS,
        data,
      });
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(inflightKey);
    });

  inFlightRequests.set(inflightKey, promise);
  return promise;
}

export async function fetchTitleWatchProviders(
  mediaType: 'movie' | 'tv',
  mediaId: number,
  country: SupportedCountry = 'IN',
  options: { bypassCache?: boolean } = {}
): Promise<WatchAvailability> {
  if (!Number.isFinite(mediaId) || mediaId <= 0) {
    throw new WatchProviderServiceError('Invalid title ID for Watch Providers lookup.', 'INVALID_ID');
  }

  const safeCountry: SupportedCountry = isSupportedCountry(country) ? country : 'IN';
  const cacheKey = `${mediaType}:${mediaId}:${safeCountry}`;

  if (!options.bypassCache) {
    const cached = titleCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  const inflightKey = `title:${cacheKey}`;
  const existing = inFlightRequests.get(inflightKey);
  if (existing) {
    return existing as Promise<WatchAvailability>;
  }

  const endpoint =
    mediaType === 'tv'
      ? `/api/tmdb/tv/${mediaId}/watch-providers?country=${encodeURIComponent(safeCountry)}`
      : `/api/tmdb/movie/${mediaId}/watch-providers?country=${encodeURIComponent(safeCountry)}`;

  const promise = fetchJsonSafe<WatchAvailability>(endpoint)
    .then((raw) => {
      const normalized = normalizeClientAvailability(raw);
      if (titleCache.size >= MAX_TITLE_CACHE_SIZE) {
        const oldest = titleCache.keys().next().value;
        if (oldest) titleCache.delete(oldest);
      }
      titleCache.set(cacheKey, {
        expiresAt: Date.now() + TITLE_CACHE_TTL_MS,
        data: normalized,
      });
      return normalized;
    })
    .finally(() => {
      inFlightRequests.delete(inflightKey);
    });

  inFlightRequests.set(inflightKey, promise);
  return promise;
}

export function fetchMovieWatchProviders(
  movieId: number,
  country: SupportedCountry = 'IN',
  options?: { bypassCache?: boolean }
): Promise<WatchAvailability> {
  return fetchTitleWatchProviders('movie', movieId, country, options);
}

export function fetchTvWatchProviders(
  tvId: number,
  country: SupportedCountry = 'IN',
  options?: { bypassCache?: boolean }
): Promise<WatchAvailability> {
  return fetchTitleWatchProviders('tv', tvId, country, options);
}

export interface WatchProviderCategoryGroup {
  key: AvailabilityCategoryKey;
  heading: string;
  offers: CategorizedProviderOffer[];
}

export function groupProvidersByCategory(
  availability: WatchAvailability | null | undefined
): WatchProviderCategoryGroup[] {
  if (!availability) return [];

  const groups: WatchProviderCategoryGroup[] = [];
  for (const meta of AVAILABILITY_CATEGORY_META) {
    const directList = availability.offersByCategory?.[meta.key];
    if (Array.isArray(directList) && directList.length > 0) {
      groups.push({
        key: meta.key,
        heading: meta.heading,
        offers: directList,
      });
      continue;
    }

    // Backwards-compatible fallback if an older cached WatchAvailability object lacks offersByCategory
    const derived = (availability.providers || [])
      .filter((p) => p.availabilityTypes.includes(meta.type))
      .map(
        (p): CategorizedProviderOffer => ({
          providerId: p.providerId,
          providerName: p.providerName,
          canonicalPlatformId: p.canonicalPlatformId,
          logoUrl: p.logoUrl,
          categoryKey: meta.key,
          availabilityType: meta.type,
          availabilityLabel: meta.cardLabel,
          displayPriority: p.displayPriority,
          verifiedAvailability: p.verifiedAvailability ?? true,
        })
      );

    if (derived.length > 0) {
      groups.push({
        key: meta.key,
        heading: meta.heading,
        offers: derived,
      });
    }
  }

  return groups;
}

export function seedWatchProviderCache(availability: WatchAvailability | undefined | null): void {
  if (!availability || !availability.mediaId) return;
  const normalized = normalizeClientAvailability(availability);
  const cacheKey = `${normalized.mediaType}:${normalized.mediaId}:${normalized.countryCode}`;
  titleCache.set(cacheKey, {
    expiresAt: Date.now() + TITLE_CACHE_TTL_MS,
    data: normalized,
  });
}

export function clearWatchProviderCache(): void {
  titleCache.clear();
  directoryCache.clear();
}
