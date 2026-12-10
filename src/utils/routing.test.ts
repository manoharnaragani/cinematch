import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAppPath, parseAppRoute } from './routing';

test('parseAppRoute resolves all known routes cleanly', () => {
  assert.deepEqual(parseAppRoute('/'), { page: 'home', movieId: null });
  assert.deepEqual(parseAppRoute('/discover'), { page: 'discover', movieId: null });
  assert.deepEqual(parseAppRoute('/discover/'), { page: 'discover', movieId: null });
  assert.deepEqual(parseAppRoute('/recommendations'), { page: 'recommendations', movieId: null });
  assert.deepEqual(parseAppRoute('/trending'), { page: 'trending', movieId: null });
  assert.deepEqual(parseAppRoute('/watchlist'), { page: 'watchlist', movieId: null });
  assert.deepEqual(parseAppRoute('/profile'), { page: 'profile', movieId: null });
  assert.deepEqual(parseAppRoute('/preferences'), { page: 'preferences', movieId: null });
  assert.deepEqual(parseAppRoute('/movie/157336'), { page: 'movie', movieId: 157336 });
  assert.deepEqual(parseAppRoute('/movie/157336?country=IN'), { page: 'movie', movieId: 157336 });
});

test('parseAppRoute falls back to home on invalid movie IDs or unknown routes', () => {
  assert.deepEqual(parseAppRoute('/movie/0'), { page: 'home', movieId: null });
  assert.deepEqual(parseAppRoute('/movie/abc'), { page: 'home', movieId: null });
  assert.deepEqual(parseAppRoute('/nonexistent-route'), { page: 'home', movieId: null });
});

test('buildAppPath builds canonical History API paths', () => {
  assert.equal(buildAppPath('home'), '/');
  assert.equal(buildAppPath('discover'), '/discover');
  assert.equal(buildAppPath('movie', 157336), '/movie/157336');
  assert.equal(buildAppPath('movie', null), '/');
});
