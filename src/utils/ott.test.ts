import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractRequestedOttsFromText,
  filterAndPrioritizeRecommendationsByOtt,
  matchCanonicalOttPlatform,
  normalizeTmdbWatchProvidersResult,
} from './ott';
import type { RecommendationItem } from '../types/movie';
import { getStarterMovieSummaries } from '../data/starterCatalog';

const catalog = getStarterMovieSummaries();

test('matchCanonicalOttPlatform maps TMDB provider variants to canonical IDs', () => {
  assert.equal(matchCanonicalOttPlatform('Netflix'), 'netflix');
  assert.equal(matchCanonicalOttPlatform('Netflix Kids', 175), null);
  assert.equal(matchCanonicalOttPlatform('Netflix Standard with Ads', 1796), 'netflix');
  assert.equal(matchCanonicalOttPlatform('Amazon Prime Video'), 'prime_video');
  assert.equal(matchCanonicalOttPlatform('JioHotstar'), 'jiohotstar');
  assert.equal(matchCanonicalOttPlatform('Disney Plus Hotstar', 122), 'jiohotstar');
  assert.equal(matchCanonicalOttPlatform('ZEE5'), 'zee5');
  assert.equal(matchCanonicalOttPlatform('Sony Liv'), 'sonyliv');
  assert.equal(matchCanonicalOttPlatform('Apple TV+'), 'apple_tv');
  assert.equal(matchCanonicalOttPlatform('aha'), 'aha');
  assert.equal(matchCanonicalOttPlatform('Sun NXT'), 'sun_nxt');
  assert.equal(matchCanonicalOttPlatform('Lionsgate Play'), 'lionsgate_play');
  assert.equal(matchCanonicalOttPlatform('Unknown Indie Streamer', 99999), null);
});

test('normalizeTmdbWatchProvidersResult merges duplicate provider buckets and handles empty country data', () => {
  const empty = normalizeTmdbWatchProvidersResult(157336, 'movie', 'IN', null, true);
  assert.equal(empty.countryCode, 'IN');
  assert.equal(empty.countryName, 'India');
  assert.equal(empty.providers.length, 0);
  assert.equal(empty.link, null);

  const normalized = normalizeTmdbWatchProvidersResult(
    157336,
    'movie',
    'IN',
    {
      link: 'https://www.themoviedb.org/movie/157336/watch?locale=IN',
      flatrate: [
        { provider_id: 8, provider_name: 'Netflix', logo_path: '/netflix.jpg', display_priority: 1 },
        { provider_id: 122, provider_name: 'Hotstar', logo_path: '/hotstar.jpg', display_priority: 3 },
      ],
      rent: [
        { provider_id: 2, provider_name: 'Apple TV', logo_path: '/apple.jpg', display_priority: 5 },
      ],
      buy: [
        { provider_id: 2, provider_name: 'Apple TV', logo_path: '/apple.jpg', display_priority: 5 },
      ],
    },
    true
  );

  assert.equal(normalized.link, 'https://www.themoviedb.org/movie/157336/watch?locale=IN');
  assert.deepEqual(normalized.availableCanonicalIds, ['netflix', 'jiohotstar', 'apple_tv']);
  const apple = normalized.providers.find((p) => p.canonicalPlatformId === 'apple_tv');
  assert.ok(apple);
  assert.deepEqual(apple.availabilityTypes, ['rent', 'buy']);
  assert.equal(apple.logoUrl, 'https://image.tmdb.org/t/p/w154/apple.jpg');
});

test('extractRequestedOttsFromText detects platform mentions accurately', () => {
  assert.deepEqual(
    extractRequestedOttsFromText('Recommend sci-fi movies available on Netflix'),
    ['netflix']
  );
  assert.deepEqual(
    extractRequestedOttsFromText('Suggest thriller movies on Prime Video or JioHotstar'),
    ['prime_video', 'jiohotstar']
  );
  assert.deepEqual(
    extractRequestedOttsFromText('Highly rated Telugu films on aha and Sun NXT'),
    ['aha', 'sun_nxt']
  );
});

test('filterAndPrioritizeRecommendationsByOtt enforces required OTTs and prioritizes subscriptions', () => {
  const itemNetflix: RecommendationItem = {
    movie: catalog[0],
    aiReason: 'Sci-fi pick',
    matchHighlights: ['Sci-Fi'],
    watchAvailability: normalizeTmdbWatchProvidersResult(catalog[0].id, 'movie', 'IN', {
      flatrate: [{ provider_id: 8, provider_name: 'Netflix', display_priority: 1 }],
    }),
  };

  const itemPrimeAndZee: RecommendationItem = {
    movie: catalog[1],
    aiReason: 'Thriller pick',
    matchHighlights: ['Thriller'],
    watchAvailability: normalizeTmdbWatchProvidersResult(catalog[1].id, 'movie', 'IN', {
      flatrate: [
        { provider_id: 119, provider_name: 'Amazon Prime Video', display_priority: 2 },
        { provider_id: 232, provider_name: 'ZEE5', display_priority: 4 },
      ],
    }),
  };

  // Requiring Netflix drops the Prime+ZEE5 movie
  const netflixOnly = filterAndPrioritizeRecommendationsByOtt([itemPrimeAndZee, itemNetflix], {
    requiredOtts: ['netflix'],
  });
  assert.equal(netflixOnly.length, 1);
  assert.equal(netflixOnly[0].movie.id, catalog[0].id);

  // Requiring multiple OTTs keeps only the movie on 2+ services
  const multiOtt = filterAndPrioritizeRecommendationsByOtt([itemNetflix, itemPrimeAndZee], {
    requireMultipleOtts: true,
  });
  assert.equal(multiOtt.length, 1);
  assert.equal(multiOtt[0].movie.id, catalog[1].id);

  // Prioritizing subscribed OTTs bubbles Prime Video above Netflix
  const prioritized = filterAndPrioritizeRecommendationsByOtt([itemNetflix, itemPrimeAndZee], {
    subscribedOtts: ['prime_video'],
  });
  assert.equal(prioritized[0].movie.id, catalog[1].id);
  assert.equal(prioritized[0].matchedSubscribedOtt, true);
  assert.equal(prioritized[1].matchedSubscribedOtt, false);
});
