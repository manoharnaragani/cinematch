import type {
  OttPlatformId,
  OttPlatformInfo,
  SupportedCountry,
  WatchAvailability,
} from '../src/types/movie';
import {
  createEmptyOffersByCategory,
  getCountryName,
  matchCanonicalOttPlatform,
  normalizeTmdbWatchProvidersResult,
  OTT_PLATFORMS,
  TMDB_PROVIDER_LOGO_BASE,
  type RawTmdbCountryWatchData,
} from '../src/utils/ott';
import { isTmdbConfigured, tmdbFetch } from './tmdbHttp';

interface TmdbProviderDirectoryEntry {
  provider_id: number;
  provider_name: string;
  logo_path?: string | null;
  display_priority?: number;
}

const DIRECTORY_TTL_MS = 6 * 60 * 60 * 1000;
const AVAILABILITY_TTL_MS = 30 * 60 * 1000;
const MAX_AVAILABILITY_CACHE = 600;

const directoryCache = new Map<
  SupportedCountry,
  { expiresAt: number; platforms: OttPlatformInfo[] }
>();

const availabilityCache = new Map<
  string,
  { expiresAt: number; data: WatchAvailability }
>();

function clonePlatforms(platforms: OttPlatformInfo[]): OttPlatformInfo[] {
  return platforms.map((p) => ({
    ...p,
    tmdbProviderIds: [...p.tmdbProviderIds],
  }));
}

/**
 * Fetches and caches the TMDB Watch Provider directory for a country so canonical
 * CineMatch OTT IDs map to live TMDB provider_ids and official platform logos.
 */
export async function getWatchProviderDirectory(
  country: SupportedCountry = 'IN'
): Promise<{ platforms: OttPlatformInfo[]; tmdbConfigured: boolean }> {
  const configured = isTmdbConfigured();
  const cached = directoryCache.get(country);
  if (cached && cached.expiresAt > Date.now()) {
    return { platforms: clonePlatforms(cached.platforms), tmdbConfigured: configured };
  }

  const basePlatforms = clonePlatforms(OTT_PLATFORMS);
  if (!configured) {
    return { platforms: basePlatforms, tmdbConfigured: false };
  }

  try {
    const [movieProviders, tvProviders] = await Promise.all([
      tmdbFetch<{ results?: TmdbProviderDirectoryEntry[] }>('/watch/providers/movie', {
        language: 'en-US',
        watch_region: country,
      }),
      tmdbFetch<{ results?: TmdbProviderDirectoryEntry[] }>('/watch/providers/tv', {
        language: 'en-US',
        watch_region: country,
      }).catch(() => ({ results: [] as TmdbProviderDirectoryEntry[] })),
    ]);

    const combinedEntries = [
      ...(movieProviders.results || []),
      ...(tvProviders.results || []),
    ];

    const idSets = new Map<OttPlatformId, Set<number>>(
      basePlatforms.map((p) => [p.id, new Set<number>(p.tmdbProviderIds)])
    );
    const logoByPlatform = new Map<OttPlatformId, { url: string; score: number }>();

    for (const entry of combinedEntries) {
      if (!entry?.provider_name) continue;
      const canonical = matchCanonicalOttPlatform(entry.provider_name, entry.provider_id);
      if (!canonical) continue;

      const platformMeta = basePlatforms.find((p) => p.id === canonical);
      const isPrimarySeedId = platformMeta?.tmdbProviderIds[0] === entry.provider_id;
      const isKnownSeedId = platformMeta?.tmdbProviderIds.includes(entry.provider_id) ?? false;
      const isSecondaryVariant = /\b(ads|channel|standard|kids|with ads)\b/i.test(
        entry.provider_name
      );

      idSets.get(canonical)?.add(entry.provider_id);

      if (entry.logo_path) {
        const nameLower = entry.provider_name.trim().toLowerCase();
        const isExactName =
          platformMeta &&
          (nameLower === platformMeta.name.toLowerCase() ||
            nameLower === platformMeta.shortName.toLowerCase());
        const priorityBonus =
          typeof entry.display_priority === 'number'
            ? Math.max(0, 100 - entry.display_priority)
            : 0;
        const score =
          (isPrimarySeedId ? 2000 : 0) +
          (isKnownSeedId ? 800 : 0) +
          (isExactName ? 500 : 0) +
          (isSecondaryVariant ? -1000 : 200) +
          priorityBonus;

        const existing = logoByPlatform.get(canonical);
        if (!existing || score > existing.score) {
          logoByPlatform.set(canonical, {
            url: `${TMDB_PROVIDER_LOGO_BASE}${entry.logo_path}`,
            score,
          });
        }
      }
    }

    const enriched = basePlatforms.map((p) => ({
      ...p,
      tmdbProviderIds: Array.from(idSets.get(p.id) || p.tmdbProviderIds),
      logoUrl: logoByPlatform.get(p.id)?.url || null,
    }));

    directoryCache.set(country, {
      expiresAt: Date.now() + DIRECTORY_TTL_MS,
      platforms: enriched,
    });

    return { platforms: clonePlatforms(enriched), tmdbConfigured: true };
  } catch {
    return { platforms: basePlatforms, tmdbConfigured: configured };
  }
}

export async function resolveTmdbProviderIdsForPlatforms(
  platformIds: OttPlatformId[],
  country: SupportedCountry
): Promise<number[]> {
  if (platformIds.length === 0) return [];
  const { platforms } = await getWatchProviderDirectory(country);
  const byId = new Map<OttPlatformId, OttPlatformInfo>(platforms.map((p) => [p.id, p]));
  const resolved = new Set<number>();

  for (const id of platformIds) {
    const info = byId.get(id);
    if (info) {
      for (const pid of info.tmdbProviderIds) {
        resolved.add(pid);
      }
    }
  }
  return Array.from(resolved);
}

/**
 * Reusable watch-provider lookup for both movies and TV shows with TTL caching
 * and graceful fallback when TMDB has no data or isn't configured.
 */
export async function fetchWatchProvidersForTitle(
  mediaType: 'movie' | 'tv',
  mediaId: number,
  country: SupportedCountry = 'IN',
  options: { throwOnError?: boolean } = {}
): Promise<WatchAvailability> {
  const configured = isTmdbConfigured();
  const cacheKey = `${mediaType}:${mediaId}:${country}`;
  const cached = availabilityCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  if (!configured) {
    return normalizeTmdbWatchProvidersResult(mediaId, mediaType, country, null, false);
  }

  try {
    const endpoint =
      mediaType === 'tv'
        ? `/tv/${mediaId}/watch/providers`
        : `/movie/${mediaId}/watch/providers`;

    const response = await tmdbFetch<{
      id?: number;
      results?: Record<string, RawTmdbCountryWatchData | undefined>;
    }>(endpoint);

    const countryData = response.results?.[country] ?? null;
    const normalized = normalizeTmdbWatchProvidersResult(
      mediaId,
      mediaType,
      country,
      countryData,
      true
    );

    if (availabilityCache.size >= MAX_AVAILABILITY_CACHE) {
      const oldestKey = availabilityCache.keys().next().value;
      if (oldestKey) availabilityCache.delete(oldestKey);
    }
    availabilityCache.set(cacheKey, {
      expiresAt: Date.now() + AVAILABILITY_TTL_MS,
      data: normalized,
    });

    return normalized;
  } catch (err) {
    if (options.throwOnError) {
      throw err;
    }
    return {
      mediaId,
      mediaType,
      countryCode: country,
      countryName: getCountryName(country),
      link: null,
      providers: [],
      offersByCategory: createEmptyOffersByCategory(),
      availableCanonicalIds: [],
      fetchedAt: new Date().toISOString(),
      tmdbConfigured: true,
    };
  }
}

export async function fetchWatchProvidersBatch(
  movieIds: number[],
  country: SupportedCountry = 'IN',
  concurrency = 5
): Promise<Map<number, WatchAvailability>> {
  const results = new Map<number, WatchAvailability>();
  const uniqueIds = Array.from(new Set(movieIds));

  for (let i = 0; i < uniqueIds.length; i += concurrency) {
    const chunk = uniqueIds.slice(i, i + concurrency);
    const batch = await Promise.all(
      chunk.map((id) => fetchWatchProvidersForTitle('movie', id, country))
    );
    for (let j = 0; j < chunk.length; j++) {
      results.set(chunk[j], batch[j]);
    }
  }

  return results;
}
