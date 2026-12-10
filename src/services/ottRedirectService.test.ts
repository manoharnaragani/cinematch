import test from 'node:test';
import assert from 'node:assert/strict';
import {
  executeOttRedirect,
  isTrustedHttpsUrl,
  resolveOttRedirectDestination,
} from './ottRedirectService';
import {
  fetchMovieWatchProviders,
  groupProvidersByCategory,
  clearWatchProviderCache,
} from './tmdbWatchProviderService';
import { normalizeTmdbWatchProvidersResult } from '../utils/ott';

test('isTrustedHttpsUrl allows verified HTTPS watch/OTT hosts and blocks unsafe URLs', () => {
  assert.equal(
    isTrustedHttpsUrl('https://www.themoviedb.org/movie/157336-interstellar/watch?locale=IN'),
    true
  );
  assert.equal(isTrustedHttpsUrl('https://www.justwatch.com/in/movie/interstellar'), true);
  assert.equal(isTrustedHttpsUrl('https://www.netflix.com/title/70305903'), true);
  assert.equal(isTrustedHttpsUrl('https://www.primevideo.com/detail/xyz'), true);

  // Reject non-HTTPS, XSS, credentialed, private/local, and unknown destinations
  assert.equal(isTrustedHttpsUrl('http://www.themoviedb.org/movie/157336/watch'), false);
  assert.equal(isTrustedHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isTrustedHttpsUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isTrustedHttpsUrl('https://user:pass@www.netflix.com/title/1'), false);
  assert.equal(isTrustedHttpsUrl('https://127.0.0.1/watch'), false);
  assert.equal(isTrustedHttpsUrl('https://localhost/watch'), false);
  assert.equal(isTrustedHttpsUrl('https://untrusted-phishing.example/watch'), false);
  assert.equal(isTrustedHttpsUrl(''), false);
});

test('Verified regional TMDB/JustWatch link opens in new tab with noopener,noreferrer', () => {
  const avail = normalizeTmdbWatchProvidersResult(157336, 'movie', 'IN', {
    link: 'https://www.themoviedb.org/movie/157336-interstellar/watch?locale=IN',
    flatrate: [{ provider_id: 119, provider_name: 'Amazon Prime Video', display_priority: 2 }],
  });

  const offer = avail.offersByCategory.flatrate[0];
  let openedUrl = '';
  let openedTarget = '';
  let openedFeatures = '';
  const result = executeOttRedirect(offer, avail, 'IN', 'Interstellar', (url, target, feat) => {
    openedUrl = url;
    openedTarget = target;
    openedFeatures = feat;
  });

  assert.equal(result.opened, true);
  assert.equal(result.source, 'tmdb_regional_link');
  assert.equal(openedUrl, 'https://www.themoviedb.org/movie/157336-interstellar/watch?locale=IN');
  assert.equal(openedTarget, '_blank');
  assert.equal(openedFeatures, 'noopener,noreferrer');
});

test('Priority 3: movie with no provider link never guesses URLs and returns safe fallback message', () => {
  const avail = normalizeTmdbWatchProvidersResult(999001, 'movie', 'IN', {
    // link missing intentionally
    rent: [{ provider_id: 2, provider_name: 'Apple TV', display_priority: 5 }],
  });

  const offer = avail.offersByCategory.rent[0];
  let windowOpened = false;
  const result = executeOttRedirect(offer, avail, 'IN', 'Example Film', () => {
    windowOpened = true;
  });

  assert.equal(windowOpened, false);
  assert.equal(result.opened, false);
  assert.equal(result.canRedirect, false);
  assert.equal(result.source, 'unavailable');
  assert.equal(result.url, null);
  assert.equal(result.officialWebsiteUrl, 'https://tv.apple.com/');
  assert.match(result.message, /No verified direct title link/i);
});

test('Rental-only, multi-provider, unavailable, and cross-country Watch Providers categorization', () => {
  // Rental-only scenario
  const rentOnly = normalizeTmdbWatchProvidersResult(4001, 'movie', 'IN', {
    link: 'https://www.themoviedb.org/movie/4001/watch?locale=IN',
    rent: [{ provider_id: 2, provider_name: 'Apple TV', display_priority: 2 }],
  });
  const rentGroups = groupProvidersByCategory(rentOnly);
  assert.deepEqual(
    rentGroups.map((g) => g.key),
    ['rent']
  );

  // Multiple providers + all 5 categories scenario
  const multi = normalizeTmdbWatchProvidersResult(157336, 'movie', 'IN', {
    link: 'https://www.themoviedb.org/movie/157336/watch?locale=IN',
    flatrate: [
      { provider_id: 8, provider_name: 'Netflix', display_priority: 1 },
      { provider_id: 119, provider_name: 'Amazon Prime Video', display_priority: 2 },
    ],
    free: [{ provider_id: 532, provider_name: 'aha', display_priority: 6 }],
    ads: [{ provider_id: 192, provider_name: 'YouTube', display_priority: 12 }],
    rent: [{ provider_id: 2, provider_name: 'Apple TV', display_priority: 5 }],
    buy: [{ provider_id: 3, provider_name: 'Google Play Movies', display_priority: 8 }],
  });
  const multiGroups = groupProvidersByCategory(multi);
  assert.deepEqual(
    multiGroups.map((g) => g.heading),
    ['Stream', 'Free', 'With Ads', 'Rent', 'Buy']
  );

  // Unavailable streaming scenario
  const unavailable = normalizeTmdbWatchProvidersResult(8001, 'movie', 'IN', null, true);
  assert.equal(groupProvidersByCategory(unavailable).length, 0);

  // Untrusted regional URL stripped during normalization
  const badLink = normalizeTmdbWatchProvidersResult(8002, 'movie', 'US', {
    link: 'http://insecure.example/watch',
    flatrate: [{ provider_id: 8, provider_name: 'Netflix', display_priority: 1 }],
  });
  const res = resolveOttRedirectDestination(
    badLink.offersByCategory.flatrate[0],
    badLink,
    'US',
    'Test'
  );
  assert.equal(res.canRedirect, false);
  assert.equal(res.source, 'unavailable');
});

test('fetchMovieWatchProviders caches by country and isolates IN vs US results', async () => {
  clearWatchProviderCache();
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetchCalls += 1;
    const urlStr = String(input);
    const country = urlStr.includes('country=US') ? 'US' : 'IN';
    return new Response(
      JSON.stringify({
        mediaId: 157336,
        mediaType: 'movie',
        countryCode: country,
        countryName: country === 'US' ? 'United States' : 'India',
        link: `https://www.themoviedb.org/movie/157336/watch?locale=${country}`,
        providers: [],
        offersByCategory: {
          flatrate:
            country === 'IN'
              ? [
                  {
                    providerId: 8,
                    providerName: 'Netflix',
                    canonicalPlatformId: 'netflix',
                    logoUrl: null,
                    categoryKey: 'flatrate',
                    availabilityType: 'stream',
                    availabilityLabel: 'Stream',
                    displayPriority: 1,
                    verifiedAvailability: true,
                  },
                ]
              : [],
          free: [],
          ads: [],
          rent: [],
          buy: [],
        },
        availableCanonicalIds: country === 'IN' ? ['netflix'] : [],
        fetchedAt: new Date().toISOString(),
        tmdbConfigured: true,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const inFirst = await fetchMovieWatchProviders(157336, 'IN');
    const inSecond = await fetchMovieWatchProviders(157336, 'IN');
    const usFirst = await fetchMovieWatchProviders(157336, 'US');

    assert.equal(inFirst.countryCode, 'IN');
    assert.equal(inSecond.offersByCategory.flatrate.length, 1);
    assert.equal(usFirst.countryCode, 'US');
    assert.equal(usFirst.offersByCategory.flatrate.length, 0);
    assert.equal(fetchCalls, 2); // IN cached cleanly, US fetched separately
  } finally {
    globalThis.fetch = originalFetch;
    clearWatchProviderCache();
  }
});
