import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PREFERENCES,
  filterAndSortMovies,
  formatRating,
  formatRuntime,
  getEraDateRange,
  getPersonalizedMovies,
  searchMoviesLocal,
  validateRecommendationsAgainstPool,
} from './helpers';
import { getStarterMovieSummaries } from '../data/starterCatalog';

const catalog = getStarterMovieSummaries();

test('formatRuntime formats minutes into hours and minutes', () => {
  assert.equal(formatRuntime(169), '2h 49m');
  assert.equal(formatRuntime(120), '2h');
  assert.equal(formatRuntime(45), '45m');
  assert.equal(formatRuntime(null), 'N/A');
});

test('formatRating returns 1 decimal or NR', () => {
  assert.equal(formatRating(8.46), '8.5');
  assert.equal(formatRating(0), 'NR');
});

test('getEraDateRange returns correct boundaries', () => {
  assert.deepEqual(getEraDateRange('classic'), { lte: '1989-12-31' });
  assert.deepEqual(getEraDateRange('1990-2009'), { gte: '1990-01-01', lte: '2009-12-31' });
  assert.deepEqual(getEraDateRange('2020-onwards'), { gte: '2020-01-01' });
});

test('filterAndSortMovies filters by genre, language, rating, and sorts properly', () => {
  const sciFi = filterAndSortMovies(catalog, {
    genreId: 878,
    minRating: 8,
    sortBy: 'vote_average.desc',
  });
  assert.ok(sciFi.length >= 3);
  for (const m of sciFi) {
    assert.ok(m.genreIds.includes(878));
    assert.ok(m.voteAverage >= 8);
  }
  assert.ok(sciFi[0].voteAverage >= sciFi[1].voteAverage);

  const telugu = filterAndSortMovies(catalog, {
    language: 'te',
    sortBy: 'popularity.desc',
  });
  assert.equal(telugu.length, 1);
  assert.equal(telugu[0].title, 'RRR');
});

test('searchMoviesLocal matches title, director, actor, and year', () => {
  assert.ok(searchMoviesLocal(catalog, 'Interstellar').some((m) => m.title === 'Interstellar'));
  assert.ok(searchMoviesLocal(catalog, 'Villeneuve').some((m) => m.title === 'Arrival'));
  assert.ok(searchMoviesLocal(catalog, 'Kamal Haasan').some((m) => m.title === 'Vikram'));
  assert.ok(searchMoviesLocal(catalog, '2019').some((m) => m.title === 'Parasite'));
});

test('getPersonalizedMovies prioritizes favorite genres and excludes disliked IDs', () => {
  const disliked = [157336];
  const ranked = getPersonalizedMovies(
    catalog,
    {
      ...DEFAULT_PREFERENCES,
      favoriteGenres: ['Animation'],
      preferredLanguages: ['ja'],
      preferredRating: 8,
    },
    [],
    disliked
  );
  assert.ok(!ranked.some((m) => m.id === 157336));
  assert.equal(ranked[0].title, 'Spirited Away');
});

test('validateRecommendationsAgainstPool strips fabricated IDs and deduplicates verified matches', () => {
  const validated = validateRecommendationsAgainstPool(
    [
      { movieId: 157336, reason: 'Epic space-time drama.' },
      { movieId: 99999999, reason: 'Hallucinated movie.' },
      { movieId: 157336, reason: 'Duplicate entry.' },
    ],
    catalog
  );
  assert.equal(validated.length, 1);
  assert.equal(validated[0].movie.title, 'Interstellar');
  assert.equal(validated[0].aiReason, 'Epic space-time drama.');
});
