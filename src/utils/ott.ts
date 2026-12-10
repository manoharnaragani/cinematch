import type {
  AvailabilityCategoryKey,
  AvailabilityType,
  CategorizedProviderOffer,
  OffersByCategory,
  OttPlatformId,
  OttPlatformInfo,
  SupportedCountry,
  WatchAvailability,
  WatchProviderOffer,
} from '../types/ott';
import type { RecommendationItem } from '../types/movie';

export const TMDB_PROVIDER_LOGO_BASE = 'https://image.tmdb.org/t/p/w154';

export const SUPPORTED_COUNTRIES: Array<{
  code: SupportedCountry;
  name: string;
  shortLabel: string;
}> = [
  { code: 'IN', name: 'India', shortLabel: 'IN' },
  { code: 'US', name: 'United States', shortLabel: 'US' },
  { code: 'GB', name: 'United Kingdom', shortLabel: 'GB' },
];

export function isSupportedCountry(value: unknown): value is SupportedCountry {
  return value === 'IN' || value === 'US' || value === 'GB';
}

export function getCountryName(code: SupportedCountry): string {
  return SUPPORTED_COUNTRIES.find((c) => c.code === code)?.name ?? 'India';
}

export const OTT_PLATFORMS: OttPlatformInfo[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    shortName: 'Netflix',
    accentColor: '#E50914',
    tmdbProviderIds: [8, 1796],
  },
  {
    id: 'prime_video',
    name: 'Amazon Prime Video',
    shortName: 'Prime Video',
    accentColor: '#00A8E1',
    tmdbProviderIds: [119, 9, 10, 2100, 613],
  },
  {
    id: 'jiohotstar',
    name: 'JioHotstar',
    shortName: 'JioHotstar',
    accentColor: '#1F80E0',
    tmdbProviderIds: [2336, 122, 220, 1904],
  },
  {
    id: 'zee5',
    name: 'ZEE5',
    shortName: 'ZEE5',
    accentColor: '#8B5CF6',
    tmdbProviderIds: [232],
  },
  {
    id: 'sonyliv',
    name: 'Sony LIV',
    shortName: 'Sony LIV',
    accentColor: '#6366F1',
    tmdbProviderIds: [237, 2792],
  },
  {
    id: 'apple_tv',
    name: 'Apple TV',
    shortName: 'Apple TV',
    accentColor: '#A1A1AA',
    tmdbProviderIds: [350, 2, 2243],
  },
  {
    id: 'aha',
    name: 'aha',
    shortName: 'aha',
    accentColor: '#F97316',
    tmdbProviderIds: [532],
  },
  {
    id: 'sun_nxt',
    name: 'Sun NXT',
    shortName: 'Sun NXT',
    accentColor: '#F59E0B',
    tmdbProviderIds: [309],
  },
  {
    id: 'lionsgate_play',
    name: 'Lionsgate Play',
    shortName: 'Lionsgate Play',
    accentColor: '#EC4899',
    tmdbProviderIds: [561, 2053, 2074],
  },
];

const OTT_PLATFORM_MAP = new Map<OttPlatformId, OttPlatformInfo>(
  OTT_PLATFORMS.map((p) => [p.id, p])
);

const PROVIDER_ID_TO_CANONICAL = new Map<number, OttPlatformId>();
for (const platform of OTT_PLATFORMS) {
  for (const pid of platform.tmdbProviderIds) {
    PROVIDER_ID_TO_CANONICAL.set(pid, platform.id);
  }
}

export function getOttPlatformInfo(id: OttPlatformId): OttPlatformInfo {
  return OTT_PLATFORM_MAP.get(id) ?? OTT_PLATFORMS[0];
}

export function isOttPlatformId(value: unknown): value is OttPlatformId {
  return typeof value === 'string' && OTT_PLATFORM_MAP.has(value as OttPlatformId);
}

/**
 * Matches TMDB providers by verified TMDB provider_id first, then falls back
 * to normalized provider metadata/name (explicitly isolating Kids sub-channels).
 */
export function matchCanonicalOttPlatform(
  providerName: string,
  providerId?: number
): OttPlatformId | null {
  const normalized = providerName.trim().toLowerCase();

  // Keep Netflix Kids separate from primary Netflix branding/filtering
  if (providerId === 175 || (normalized.includes('netflix') && normalized.includes('kids'))) {
    return null;
  }

  // 1. Primary lookup by verified TMDB provider_id
  if (typeof providerId === 'number') {
    const byId = PROVIDER_ID_TO_CANONICAL.get(providerId);
    if (byId) return byId;
  }

  // 2. Fallback lookup by provider metadata/name
  if (normalized.includes('netflix')) return 'netflix';
  if (
    normalized === 'amazon prime video' ||
    normalized === 'amazon video' ||
    normalized.includes('prime video') ||
    normalized.includes('amazon prime')
  ) {
    return 'prime_video';
  }
  if (
    normalized.includes('jiohotstar') ||
    normalized.includes('jio hotstar') ||
    normalized.includes('hotstar') ||
    normalized === 'jiocinema' ||
    normalized === 'jio cinema'
  ) {
    return 'jiohotstar';
  }
  if (normalized === 'zee5' || normalized.includes('zee5') || normalized.includes('zee 5')) {
    return 'zee5';
  }
  if (normalized.includes('sonyliv') || normalized.includes('sony liv')) {
    return 'sonyliv';
  }
  if (
    normalized === 'apple tv' ||
    normalized === 'apple tv+' ||
    normalized.startsWith('apple tv')
  ) {
    return 'apple_tv';
  }
  if (normalized === 'aha' || normalized === 'aha video') {
    return 'aha';
  }
  if (normalized.includes('sun nxt') || normalized === 'sunnxt') {
    return 'sun_nxt';
  }
  if (normalized.includes('lionsgate play')) {
    return 'lionsgate_play';
  }

  return null;
}

export interface RawTmdbWatchProviderEntry {
  provider_id: number;
  provider_name: string;
  logo_path?: string | null;
  display_priority?: number;
}

export interface RawTmdbCountryWatchData {
  link?: string;
  flatrate?: RawTmdbWatchProviderEntry[];
  free?: RawTmdbWatchProviderEntry[];
  ads?: RawTmdbWatchProviderEntry[];
  rent?: RawTmdbWatchProviderEntry[];
  buy?: RawTmdbWatchProviderEntry[];
}

export const AVAILABILITY_TYPE_LABELS: Record<AvailabilityType, string> = {
  stream: 'Streaming',
  free: 'Free',
  ads: 'With Ads',
  rent: 'Rent',
  buy: 'Buy',
};

export const AVAILABILITY_CATEGORY_META: Array<{
  key: AvailabilityCategoryKey;
  type: AvailabilityType;
  heading: string;
  cardLabel: string;
}> = [
  { key: 'flatrate', type: 'stream', heading: 'Stream', cardLabel: 'Stream' },
  { key: 'free', type: 'free', heading: 'Free', cardLabel: 'Free' },
  { key: 'ads', type: 'ads', heading: 'With Ads', cardLabel: 'With Ads' },
  { key: 'rent', type: 'rent', heading: 'Rent', cardLabel: 'Rent' },
  { key: 'buy', type: 'buy', heading: 'Buy', cardLabel: 'Buy' },
];

const AVAILABILITY_ORDER: AvailabilityType[] = ['stream', 'free', 'ads', 'rent', 'buy'];

export function createEmptyOffersByCategory(): OffersByCategory {
  return {
    flatrate: [],
    free: [],
    ads: [],
    rent: [],
    buy: [],
  };
}

function normalizeSafeHttpsLink(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function normalizeTmdbWatchProvidersResult(
  mediaId: number,
  mediaType: 'movie' | 'tv',
  countryCode: SupportedCountry,
  rawCountryData?: RawTmdbCountryWatchData | null,
  tmdbConfigured = true
): WatchAvailability {
  const countryName = getCountryName(countryCode);
  const fetchedAt = new Date().toISOString();
  const emptyCategories = createEmptyOffersByCategory();

  if (!rawCountryData) {
    return {
      mediaId,
      mediaType,
      countryCode,
      countryName,
      link: null,
      providers: [],
      offersByCategory: emptyCategories,
      availableCanonicalIds: [],
      fetchedAt,
      tmdbConfigured,
    };
  }

  const canonicalRank = new Map<OttPlatformId, number>(
    OTT_PLATFORMS.map((p, idx) => [p.id, idx])
  );

  // Build separate categorized lists (Stream, Free, With Ads, Rent, Buy)
  // while deduplicating canonical channel variants inside the same category.
  const offersByCategory = createEmptyOffersByCategory();

  // Also build merged offer summaries for compact displays (AI cards, filters)
  const byMergedKey = new Map<string, WatchProviderOffer>();

  for (const meta of AVAILABILITY_CATEGORY_META) {
    const entries = rawCountryData[meta.key] || [];
    const byCatKey = new Map<string, CategorizedProviderOffer>();

    for (const entry of entries) {
      if (!entry || !entry.provider_name) continue;
      const canonicalId = matchCanonicalOttPlatform(entry.provider_name, entry.provider_id);
      const dedupeKey = canonicalId ? `canonical:${canonicalId}` : `raw:${entry.provider_id}`;
      const displayName = canonicalId
        ? getOttPlatformInfo(canonicalId).name
        : entry.provider_name;
      const logoUrl = entry.logo_path ? `${TMDB_PROVIDER_LOGO_BASE}${entry.logo_path}` : null;
      const priority = typeof entry.display_priority === 'number' ? entry.display_priority : 999;

      const existingCat = byCatKey.get(dedupeKey);
      if (existingCat) {
        if (!existingCat.logoUrl && logoUrl) existingCat.logoUrl = logoUrl;
        if (priority < existingCat.displayPriority) {
          existingCat.displayPriority = priority;
        }
      } else {
        byCatKey.set(dedupeKey, {
          providerId: entry.provider_id,
          providerName: displayName,
          canonicalPlatformId: canonicalId,
          logoUrl,
          categoryKey: meta.key,
          availabilityType: meta.type,
          availabilityLabel: meta.cardLabel,
          displayPriority: priority,
          verifiedAvailability: true,
        });
      }

      const existingMerged = byMergedKey.get(dedupeKey);
      if (existingMerged) {
        if (!existingMerged.availabilityTypes.includes(meta.type)) {
          existingMerged.availabilityTypes.push(meta.type);
        }
        if (!existingMerged.logoUrl && logoUrl) {
          existingMerged.logoUrl = logoUrl;
        }
        if (priority < existingMerged.displayPriority) {
          existingMerged.displayPriority = priority;
        }
      } else {
        byMergedKey.set(dedupeKey, {
          providerId: entry.provider_id,
          providerName: displayName,
          canonicalPlatformId: canonicalId,
          logoUrl,
          availabilityTypes: [meta.type],
          displayPriority: priority,
          verifiedAvailability: true,
        });
      }
    }

    offersByCategory[meta.key] = Array.from(byCatKey.values()).sort((a, b) => {
      const aSupported = a.canonicalPlatformId ? 0 : 1;
      const bSupported = b.canonicalPlatformId ? 0 : 1;
      if (aSupported !== bSupported) return aSupported - bSupported;
      if (a.canonicalPlatformId && b.canonicalPlatformId) {
        const rankDiff =
          (canonicalRank.get(a.canonicalPlatformId) ?? 99) -
          (canonicalRank.get(b.canonicalPlatformId) ?? 99);
        if (rankDiff !== 0) return rankDiff;
      }
      return a.displayPriority - b.displayPriority;
    });
  }

  const providers = Array.from(byMergedKey.values())
    .map((p) => ({
      ...p,
      availabilityTypes: [...p.availabilityTypes].sort(
        (a, b) => AVAILABILITY_ORDER.indexOf(a) - AVAILABILITY_ORDER.indexOf(b)
      ),
    }))
    .sort((a, b) => {
      const aSupported = a.canonicalPlatformId ? 0 : 1;
      const bSupported = b.canonicalPlatformId ? 0 : 1;
      if (aSupported !== bSupported) return aSupported - bSupported;

      const aStream = a.availabilityTypes.includes('stream') ? 0 : 1;
      const bStream = b.availabilityTypes.includes('stream') ? 0 : 1;
      if (aStream !== bStream) return aStream - bStream;

      if (a.canonicalPlatformId && b.canonicalPlatformId) {
        const rankDiff =
          (canonicalRank.get(a.canonicalPlatformId) ?? 99) -
          (canonicalRank.get(b.canonicalPlatformId) ?? 99);
        if (rankDiff !== 0) return rankDiff;
      }

      return a.displayPriority - b.displayPriority;
    });

  const availableCanonicalIds = Array.from(
    new Set(
      providers
        .map((p) => p.canonicalPlatformId)
        .filter((id): id is OttPlatformId => id !== null)
    )
  );

  return {
    mediaId,
    mediaType,
    countryCode,
    countryName,
    link: normalizeSafeHttpsLink(rawCountryData.link),
    providers,
    offersByCategory,
    availableCanonicalIds,
    fetchedAt,
    tmdbConfigured,
  };
}

export function extractRequestedOttsFromText(text: string): OttPlatformId[] {
  const q = text.toLowerCase();
  const matched: OttPlatformId[] = [];

  if (/\bnetflix\b/.test(q)) matched.push('netflix');
  if (/\b(amazon\s*prime|prime\s*video|amazon\s*video)\b/.test(q)) matched.push('prime_video');
  if (/\b(jio\s*hotstar|hotstar|jiocinema|jio\s*cinema)\b/.test(q)) matched.push('jiohotstar');
  if (/\bzee\s*5\b/.test(q)) matched.push('zee5');
  if (/\bsony\s*liv\b/.test(q)) matched.push('sonyliv');
  if (/\bapple\s*tv\+?\b/.test(q)) matched.push('apple_tv');
  if (/\baha\b/.test(q)) matched.push('aha');
  if (/\bsun\s*nxt\b/.test(q)) matched.push('sun_nxt');
  if (/\blionsgate\s*play\b/.test(q)) matched.push('lionsgate_play');

  return matched;
}

export function filterAndPrioritizeRecommendationsByOtt(
  items: RecommendationItem[],
  options: {
    requiredOtts?: OttPlatformId[];
    requireMultipleOtts?: boolean;
    subscribedOtts?: OttPlatformId[];
  }
): RecommendationItem[] {
  const required = options.requiredOtts ?? [];
  const subscribedSet = new Set(options.subscribedOtts ?? []);

  const enriched = items.map((item) => {
    const avail = item.watchAvailability;
    const matchedSub = Boolean(
      avail && avail.availableCanonicalIds.some((id) => subscribedSet.has(id))
    );
    return {
      ...item,
      matchedSubscribedOtt: matchedSub,
    };
  });

  const filtered = enriched.filter((item) => {
    const avail = item.watchAvailability;
    if (!avail) return required.length === 0 && !options.requireMultipleOtts;

    if (options.requireMultipleOtts) {
      const distinctCount = avail.providers.length;
      if (distinctCount < 2) return false;
    }

    if (required.length > 0) {
      const hasMatch = required.some((reqId) => avail.availableCanonicalIds.includes(reqId));
      if (!hasMatch) return false;
    }

    return true;
  });

  // Sort subscribed OTT matches higher while preserving relative ranking
  return filtered.sort((a, b) => {
    const aSub = a.matchedSubscribedOtt ? 1 : 0;
    const bSub = b.matchedSubscribedOtt ? 1 : 0;
    if (aSub !== bSub) return bSub - aSub;

    const aHasAny = (a.watchAvailability?.providers.length ?? 0) > 0 ? 1 : 0;
    const bHasAny = (b.watchAvailability?.providers.length ?? 0) > 0 ? 1 : 0;
    return bHasAny - aHasAny;
  });
}
