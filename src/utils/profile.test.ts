import test from 'node:test';
import assert from 'node:assert/strict';
import type { MovieSummary, UserPreferences } from '../types/movie';
import { DEFAULT_PREFERENCES } from './helpers';
import {
  buildLocalProfileRecommendations,
  computeProfileSummaryStats,
  getInitials,
  getProfileMatchReasons,
  hasCustomProfileData,
  normalizeProfilePreferences,
  scoreMovieForProfile,
} from './profile';

function makeMovie(overrides: Partial<MovieSummary>): MovieSummary {
  return {
    id: 1,
    title: 'Sample Movie',
    overview: 'Sample overview',
    posterUrl: null,
    backdropUrl: null,
    releaseDate: '2022-05-01',
    releaseYear: '2022',
    voteAverage: 7.8,
    voteCount: 1000,
    popularity: 80,
    genreIds: [18],
    genres: ['Drama'],
    originalLanguage: 'en',
    verifiedSource: 'starter-catalog',
    ...overrides,
  };
}

test('normalizeProfilePreferences safely fills missing profile fields', () => {
  const normalized = normalizeProfilePreferences({
    favoriteGenres: ['Thriller'],
  });
  assert.equal(normalized.displayName, '');
  assert.deepEqual(normalized.favoriteActors, []);
  assert.deepEqual(normalized.favoriteDirectors, []);
  assert.deepEqual(normalized.lovedMovies, []);
  assert.deepEqual(normalized.favoriteMoods, []);
  assert.deepEqual(normalized.favoriteGenres, ['Thriller']);
  assert.equal(normalized.preferredCountry, 'IN');
});

test('getInitials generates clean initials from display names', () => {
  assert.equal(getInitials('Aarav Mehta'), 'AM');
  assert.equal(getInitials('Nolan'), 'NO');
  assert.equal(getInitials(''), 'CM');
});

test('scoreMovieForProfile prioritizes favorite actors, directors, and excludes disliked movies', () => {
  const prefs: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    displayName: 'Maya',
    favoriteActors: [{ id: 2037, name: 'Cillian Murphy', profileUrl: null }],
    favoriteDirectors: [{ id: 525, name: 'Christopher Nolan', profileUrl: null }],
    favoriteGenres: ['Drama'],
  };

  const actorMatch = makeMovie({
    id: 10,
    title: 'Oppenheimer',
    genres: ['Drama'],
    director: 'Christopher Nolan',
    castNames: ['Cillian Murphy', 'Emily Blunt'],
  });
  const genericMovie = makeMovie({
    id: 11,
    title: 'Other Drama',
    genres: ['Drama'],
    director: 'Someone Else',
    castNames: ['Other Actor'],
  });
  const dislikedMovie = makeMovie({
    id: 12,
    title: 'Skipped Film',
    genres: ['Drama'],
    castNames: ['Cillian Murphy'],
  });

  assert.ok(
    scoreMovieForProfile(actorMatch, prefs, [], [12]) >
      scoreMovieForProfile(genericMovie, prefs, [], [12])
  );
  assert.equal(scoreMovieForProfile(dislikedMovie, prefs, [], [12]), -1000);
});

test('getProfileMatchReasons merges server reasons and local attributions without duplicates', () => {
  const prefs: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    favoriteActors: [{ id: 2037, name: 'Cillian Murphy', profileUrl: null }],
    favoriteGenres: ['Science Fiction', 'Drama'],
    lovedMovies: [makeMovie({ id: 99, title: 'Interstellar', genres: ['Science Fiction', 'Drama'] })],
  };

  const movie = makeMovie({
    id: 200,
    title: 'Inception',
    genres: ['Science Fiction', 'Action'],
    castNames: ['Leonardo DiCaprio', 'Cillian Murphy'],
  });

  const reasons = getProfileMatchReasons(movie, prefs, [], ['Starring Cillian Murphy']);
  assert.equal(reasons[0], 'Starring Cillian Murphy');
  assert.equal(
    reasons.filter((r) => r.toLowerCase() === 'starring cillian murphy').length,
    1
  );
  assert.ok(reasons.some((r) => r.includes('Science Fiction')));
});

test('buildLocalProfileRecommendations excludes loved and disliked movies and boosts API reasons', () => {
  const lovedMovie = makeMovie({ id: 100, title: 'Interstellar', genres: ['Science Fiction'] });
  const dislikedMovie = makeMovie({ id: 101, title: 'Bad Movie', genres: ['Science Fiction'] });
  const boostedMovie = makeMovie({ id: 102, title: 'Arrival', genres: ['Science Fiction'] });
  const plainMovie = makeMovie({ id: 103, title: 'Comedy Film', genres: ['Comedy'], voteAverage: 6.5 });

  const prefs: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    lovedMovies: [lovedMovie],
    favoriteGenres: ['Science Fiction'],
  };

  const reasonMap = new Map<number, string[]>([[102, ['Because you loved Interstellar']]]);
  const suggestions = buildLocalProfileRecommendations(
    [lovedMovie, dislikedMovie, boostedMovie, plainMovie],
    prefs,
    [],
    [101],
    reasonMap
  );

  assert.equal(suggestions.some((s) => s.movie.id === 100), false);
  assert.equal(suggestions.some((s) => s.movie.id === 101), false);
  assert.equal(suggestions[0].movie.id, 102);
  assert.ok(suggestions[0].reasons.includes('Because you loved Interstellar'));
});

test('hasCustomProfileData reflects whether user filled profile fields or liked movies', () => {
  assert.equal(hasCustomProfileData(DEFAULT_PREFERENCES, []), false);
  assert.equal(
    hasCustomProfileData({ ...DEFAULT_PREFERENCES, displayName: 'Sam' }, []),
    true
  );
  assert.equal(hasCustomProfileData(DEFAULT_PREFERENCES, [makeMovie({ id: 5 })]), true);
});

test('computeProfileSummaryStats dynamically calculates watched, genres explored, and favorite actor counts', () => {
  const inception = makeMovie({
    id: 27205,
    title: 'Inception',
    genres: ['Action', 'Science Fiction', 'Adventure'],
    castNames: ['Leonardo DiCaprio', 'Cillian Murphy', 'Tom Hardy'],
  });
  const interstellar = makeMovie({
    id: 157336,
    title: 'Interstellar',
    genres: ['Adventure', 'Drama', 'Science Fiction'],
    castNames: ['Matthew McConaughey', 'Anne Hathaway'],
  });
  const oppenheimer = makeMovie({
    id: 872585,
    title: 'Oppenheimer',
    genres: ['Drama', 'History'],
    castNames: ['Cillian Murphy', 'Emily Blunt'],
  });

  const stats = computeProfileSummaryStats({
    watchedMovies: [inception, interstellar],
    likedMovies: [interstellar, oppenheimer],
    favoriteActors: [
      { id: 6193, name: 'Leonardo DiCaprio', profileUrl: null },
    ],
  });

  // 2 watched movies (interstellar is in both watched & liked, uniqueTrackedCount = 3)
  assert.equal(stats.moviesWatched, 2);
  assert.equal(stats.likedCount, 2);
  assert.equal(stats.uniqueTrackedCount, 3);

  // Unique genres across watched + liked: Action, Science Fiction, Adventure, Drama, History = 5
  assert.equal(stats.genresExplored, 5);
  assert.ok(stats.exploredGenreNames.includes('Science Fiction'));
  assert.ok(stats.exploredGenreNames.includes('History'));

  // Favorite Actor Count: Leonardo DiCaprio (explicit) + Cillian Murphy (recurring across Inception & Oppenheimer) = 2
  assert.equal(stats.favoriteActorCount, 2);
  assert.equal(stats.recurringActorCount, 1);
  assert.deepEqual(stats.favoriteActorNames, ['Leonardo DiCaprio', 'Cillian Murphy']);
});

test('computeProfileSummaryStats handles empty watched and liked lists cleanly', () => {
  const stats = computeProfileSummaryStats({
    watchedMovies: [],
    likedMovies: [],
    favoriteActors: [],
  });
  assert.equal(stats.moviesWatched, 0);
  assert.equal(stats.genresExplored, 0);
  assert.equal(stats.favoriteActorCount, 0);
  assert.deepEqual(stats.exploredGenreNames, []);
});
