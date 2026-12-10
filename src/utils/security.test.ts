import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafeImageUrl,
  isValidYouTubeKey,
  sanitizeMovieArray,
  sanitizeNumberArray,
  sanitizeRecommendationHistory,
  sanitizeStringArray,
} from './security';
import { normalizeProfilePreferences } from './profile';

test('isValidYouTubeKey strictly accepts valid video IDs and rejects injection strings', () => {
  assert.equal(isValidYouTubeKey('zSWdZVtXT7E'), true);
  assert.equal(isValidYouTubeKey('abc_def-123'), true);

  assert.equal(isValidYouTubeKey(''), false);
  assert.equal(isValidYouTubeKey(null), false);
  assert.equal(isValidYouTubeKey('zSWdZVtXT7E?autoplay=1&evil=1'), false);
  assert.equal(isValidYouTubeKey('../embed/malicious'), false);
  assert.equal(isValidYouTubeKey('javascript:alert(1)'), false);
});

test('isSafeImageUrl accepts local assets and HTTPS images while blocking XSS schemes', () => {
  assert.equal(isSafeImageUrl('/src/assets/images/hero_interstellar_odyssey_1796712789941.jpg'), true);
  assert.equal(isSafeImageUrl('https://image.tmdb.org/t/p/w500/abc.jpg'), true);

  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeImageUrl('http://image.tmdb.org/t/p/w500/abc.jpg'), false);
  assert.equal(isSafeImageUrl('/src/assets/../secrets.txt'), false);
  assert.equal(isSafeImageUrl('https://user:pass@image.tmdb.org/a.jpg'), false);
});

test('sanitizeMovieArray drops malformed items, strips unsafe URLs, and deduplicates by ID', () => {
  const clean = sanitizeMovieArray([
    null,
    'not-an-object',
    { id: -1, title: 'Bad ID' },
    { id: 100, title: '' },
    {
      id: 157336,
      title: 'Interstellar',
      posterUrl: 'https://image.tmdb.org/t/p/w500/poster.jpg',
      backdropUrl: 'javascript:alert(1)',
      trailerKey: 'zSWdZVtXT7E?evil=1',
      genres: ['Science Fiction', 123, 'Drama'],
      genreIds: [878, 'bad', 18],
      voteAverage: 8.4,
    },
    {
      id: 157336,
      title: 'Duplicate Interstellar',
    },
  ]);

  assert.equal(clean.length, 1);
  assert.equal(clean[0].id, 157336);
  assert.equal(clean[0].posterUrl, 'https://image.tmdb.org/t/p/w500/poster.jpg');
  assert.equal(clean[0].backdropUrl, null);
  assert.equal(clean[0].trailerKey, null);
  assert.deepEqual(clean[0].genres, ['Science Fiction', 'Drama']);
  assert.deepEqual(clean[0].genreIds, [878, 18]);
});

test('sanitizeNumberArray and sanitizeStringArray safely handle corrupted storage inputs', () => {
  assert.deepEqual(sanitizeNumberArray(['bad', null, -5, 0, 42, 42, 99]), [42, 99]);
  assert.deepEqual(sanitizeStringArray([123, null, '', '  Sci-Fi ', 'sci-fi', 'Drama']), [
    'Sci-Fi',
    'Drama',
  ]);
});

test('sanitizeRecommendationHistory ignores corrupted entries and keeps valid sessions', () => {
  const clean = sanitizeRecommendationHistory([
    null,
    { id: 'bad' },
    {
      id: 'rec-1',
      query: 'Sci-fi on Netflix',
      countryCode: 'IN',
      summaryExplanation: 'Top matches.',
      extractedCriteria: {
        genres: ['Science Fiction', 99],
        moodLabel: 'Curious',
        languages: ['en'],
        era: '2010-2019',
        keywords: ['space'],
        ottPlatforms: ['netflix', 'invalid-ott'],
        countryCode: 'IN',
      },
      recommendations: [
        null,
        {
          movie: { id: 157336, title: 'Interstellar', genres: ['Science Fiction'] },
          aiReason: 'Great space epic.',
          matchHighlights: ['Space', 1],
        },
      ],
      tmdbConfigured: true,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ]);

  assert.equal(clean.length, 1);
  assert.equal(clean[0].recommendations.length, 1);
  assert.deepEqual(clean[0].extractedCriteria.ottPlatforms, ['netflix']);
});

test('normalizeProfilePreferences sanitizes corrupted profile fields safely', () => {
  const prefs = normalizeProfilePreferences({
    preferredCountry: 'INVALID' as never,
    preferredEra: 'bad-era' as never,
    preferredRating: 99,
    subscribedOtts: ['netflix', 'fake-ott' as never, 'netflix'],
    favoriteActors: [null as never, { id: 5, name: 'Cillian Murphy', profileUrl: 'javascript:alert(1)' }],
    lovedMovies: ['corrupt' as never, { id: 157336, title: 'Interstellar' } as never],
  });

  assert.equal(prefs.preferredCountry, 'IN');
  assert.equal(prefs.preferredEra, 'any');
  assert.equal(prefs.preferredRating, 7);
  assert.deepEqual(prefs.subscribedOtts, ['netflix']);
  assert.equal(prefs.favoriteActors.length, 1);
  assert.equal(prefs.favoriteActors[0].profileUrl, null);
  assert.equal(prefs.lovedMovies.length, 1);
});
