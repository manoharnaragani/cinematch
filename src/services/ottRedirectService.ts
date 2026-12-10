import type {
  OttPlatformId,
  OttRedirectExecutionResult,
  OttRedirectResolution,
  SupportedCountry,
  WatchAvailability,
} from '../types/ott';
import { getCountryName } from '../utils/ott';

/**
 * Explicit allowlist of trusted HTTPS hostnames for verified watch pages
 * and official streaming platform domains.
 */
const TRUSTED_HOSTNAMES = new Set([
  'themoviedb.org',
  'justwatch.com',
  'netflix.com',
  'primevideo.com',
  'amazon.in',
  'amazon.com',
  'amazon.co.uk',
  'hotstar.com',
  'jiohotstar.com',
  'jiocinema.com',
  'zee5.com',
  'sonyliv.com',
  'tv.apple.com',
  'apple.com',
  'aha.video',
  'sunnxt.com',
  'lionsgateplay.com',
  'youtube.com',
  'youtu.be',
  'play.google.com',
  'tv.google',
  'mubi.com',
  'hoichoi.tv',
  'erosnow.com',
  'hungama.com',
  'shemaroome.com',
  'discoveryplus.in',
  'discoveryplus.com',
  'paramountplus.com',
  'peacocktv.com',
  'max.com',
  'hbomax.com',
  'hulu.com',
  'disneyplus.com',
  'bbc.co.uk',
  'channel4.com',
  'itv.com',
  'rakuten.tv',
  'plex.tv',
  'tubitv.com',
  'pluto.tv',
  'crackle.com',
  'crunchyroll.com',
  'kanopy.com',
]);

const OFFICIAL_PROVIDER_WEBSITES: Partial<Record<OttPlatformId, string>> = {
  netflix: 'https://www.netflix.com/',
  prime_video: 'https://www.primevideo.com/',
  jiohotstar: 'https://www.hotstar.com/',
  zee5: 'https://www.zee5.com/',
  sonyliv: 'https://www.sonyliv.com/',
  apple_tv: 'https://tv.apple.com/',
  aha: 'https://www.aha.video/',
  sun_nxt: 'https://www.sunnxt.com/',
  lionsgate_play: 'https://lionsgateplay.com/',
};

const EXTRA_PROVIDER_WEBSITES: Array<{ match: RegExp; url: string }> = [
  { match: /\byoutube\b/i, url: 'https://www.youtube.com/' },
  { match: /\bgoogle play\b/i, url: 'https://play.google.com/store/movies' },
  { match: /\bmubi\b/i, url: 'https://mubi.com/' },
  { match: /\bparamount\b/i, url: 'https://www.paramountplus.com/' },
  { match: /\bdisney\b/i, url: 'https://www.disneyplus.com/' },
  { match: /\bhulu\b/i, url: 'https://www.hulu.com/' },
  { match: /\bmax\b/i, url: 'https://www.max.com/' },
  { match: /\bpeacock\b/i, url: 'https://www.peacocktv.com/' },
];

function isPrivateOrLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '[::1]' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower)) {
    const parts = lower.split('.').map(Number);
    if (
      parts[0] === 10 ||
      parts[0] === 127 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Validates that a destination URL uses HTTPS, carries no embedded credentials,
 * is non-local, and belongs to an explicitly trusted watch/OTT domain.
 */
export function isTrustedHttpsUrl(
  rawUrl: string | null | undefined,
  extraAllowedHosts: string[] = []
): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || isPrivateOrLocalHostname(host)) return false;

    for (const trusted of TRUSTED_HOSTNAMES) {
      if (host === trusted || host.endsWith(`.${trusted}`)) {
        return true;
      }
    }
    for (const extra of extraAllowedHosts) {
      const normalized = extra.trim().toLowerCase();
      if (normalized && (host === normalized || host.endsWith(`.${normalized}`))) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function getOfficialProviderWebsite(
  canonicalPlatformId: OttPlatformId | null,
  providerName: string
): string | null {
  if (canonicalPlatformId && OFFICIAL_PROVIDER_WEBSITES[canonicalPlatformId]) {
    return OFFICIAL_PROVIDER_WEBSITES[canonicalPlatformId]!;
  }
  for (const entry of EXTRA_PROVIDER_WEBSITES) {
    if (entry.match.test(providerName)) {
      return entry.url;
    }
  }
  return null;
}

export interface RedirectProviderInput {
  providerName: string;
  canonicalPlatformId: OttPlatformId | null;
}

/**
 * Resolves the safest verified OTT destination strictly following:
 * 1. Verified regional JustWatch/TMDB watch page from response.results[country].link.
 * 2. Safe fallback message + optional official provider homepage (never a guessed title URL).
 */
export function resolveOttRedirectDestination(
  provider: RedirectProviderInput,
  availability: Pick<WatchAvailability, 'link' | 'countryCode' | 'countryName'> | null | undefined,
  country: SupportedCountry,
  movieTitle: string
): OttRedirectResolution {
  const countryName = availability?.countryName || getCountryName(country);
  const officialWebsiteUrl = getOfficialProviderWebsite(
    provider.canonicalPlatformId,
    provider.providerName
  );

  // Verified regional TMDB / JustWatch movie watch page (results[country].link)
  if (isTrustedHttpsUrl(availability?.link)) {
    return {
      canRedirect: true,
      source: 'tmdb_regional_link',
      url: availability!.link!.trim(),
      officialWebsiteUrl,
      message: `Opening verified ${countryName} watch page for ${movieTitle} (${provider.providerName}).`,
    };
  }

  // Fallback: never construct fake URLs or assume a homepage is the movie's title page
  return {
    canRedirect: false,
    source: 'unavailable',
    url: null,
    officialWebsiteUrl,
    message: `No verified direct title link or regional watch page is available for "${movieTitle}" on ${provider.providerName} in ${countryName} (${country}).`,
  };
}

export type ExternalWindowOpener = (
  url: string,
  target: string,
  features: string
) => unknown;

/**
 * Opens only validated HTTPS trusted URLs in a new tab with noopener,noreferrer.
 */
export function openTrustedExternalUrl(
  url: string,
  opener?: ExternalWindowOpener
): boolean {
  if (!isTrustedHttpsUrl(url)) {
    return false;
  }
  const openFn: ExternalWindowOpener | undefined =
    opener ?? (typeof window !== 'undefined' ? window.open.bind(window) : undefined);
  if (!openFn) return false;
  openFn(url, '_blank', 'noopener,noreferrer');
  return true;
}

export function executeOttRedirect(
  provider: RedirectProviderInput,
  availability: Pick<WatchAvailability, 'link' | 'countryCode' | 'countryName'> | null | undefined,
  country: SupportedCountry,
  movieTitle: string,
  opener?: ExternalWindowOpener
): OttRedirectExecutionResult {
  const resolution = resolveOttRedirectDestination(
    provider,
    availability,
    country,
    movieTitle
  );

  if (!resolution.canRedirect || !resolution.url) {
    return {
      ...resolution,
      opened: false,
      providerName: provider.providerName,
    };
  }

  const opened = openTrustedExternalUrl(resolution.url, opener);
  if (!opened) {
    return {
      canRedirect: false,
      source: 'unavailable',
      url: null,
      officialWebsiteUrl: resolution.officialWebsiteUrl,
      message: `Blocked unverified destination URL for "${movieTitle}" on ${provider.providerName}.`,
      opened: false,
      providerName: provider.providerName,
    };
  }

  return {
    ...resolution,
    opened: true,
    providerName: provider.providerName,
  };
}
