import type {
  FavoritePerson,
  MovieSummary,
  OttPlatformId,
  PreferredEra,
  ProfileSuggestion,
  UserPreferences,
} from '../types/movie';
import {
  getEraDateRange,
  getLanguageLabel,
  mapGenreIdsToNames,
  scoreMovieForPreferences,
} from './helpers';
import { isOttPlatformId, isSupportedCountry } from './ott';
import {
  sanitizeFavoritePersonArray,
  sanitizeMovieArray,
  sanitizeStringArray,
} from './security';

const VALID_ERAS = new Set<PreferredEra>([
  'any',
  'classic',
  '1990-2009',
  '2010-2019',
  '2020-onwards',
]);

export function normalizeProfilePreferences(
  prefs?: Partial<UserPreferences> | null
): Required<UserPreferences> {
  const safePrefs =
    prefs && typeof prefs === 'object' && !Array.isArray(prefs) ? prefs : {};
  const rawRating = safePrefs.preferredRating;
  const preferredRating =
    typeof rawRating === 'number' && Number.isFinite(rawRating) && rawRating >= 0 && rawRating <= 10
      ? rawRating
      : 7;

  return {
    displayName: typeof safePrefs.displayName === 'string' ? safePrefs.displayName.trim().slice(0, 50) : '',
    bio: typeof safePrefs.bio === 'string' ? safePrefs.bio.trim().slice(0, 140) : '',
    favoriteActors: sanitizeFavoritePersonArray(safePrefs.favoriteActors),
    favoriteDirectors: sanitizeFavoritePersonArray(safePrefs.favoriteDirectors),
    lovedMovies: sanitizeMovieArray(safePrefs.lovedMovies, 50),
    favoriteMoods: sanitizeStringArray(safePrefs.favoriteMoods, 15),
    favoriteGenres: sanitizeStringArray(safePrefs.favoriteGenres, 20),
    preferredLanguages: sanitizeStringArray(safePrefs.preferredLanguages, 15),
    preferredMovieTypes: sanitizeStringArray(safePrefs.preferredMovieTypes, 15),
    preferredRating,
    preferredEra: VALID_ERAS.has(safePrefs.preferredEra as PreferredEra)
      ? (safePrefs.preferredEra as PreferredEra)
      : 'any',
    preferredCountry: isSupportedCountry(safePrefs.preferredCountry)
      ? safePrefs.preferredCountry
      : 'IN',
    subscribedOtts: Array.isArray(safePrefs.subscribedOtts)
      ? Array.from(
          new Set(safePrefs.subscribedOtts.filter((id): id is OttPlatformId => isOttPlatformId(id)))
        )
      : [],
    onboardingCompleted: Boolean(safePrefs.onboardingCompleted),
  };
}

export function getInitials(name?: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed) return 'CM';
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export interface ProfileSummaryStats {
  moviesWatched: number;
  likedCount: number;
  uniqueTrackedCount: number;
  genresExplored: number;
  exploredGenreNames: string[];
  favoriteActorCount: number;
  favoriteActorNames: string[];
  recurringActorCount: number;
}

export function computeProfileSummaryStats(input: {
  watchedMovies: MovieSummary[];
  likedMovies: MovieSummary[];
  favoriteActors?: FavoritePerson[];
}): ProfileSummaryStats {
  const watchedById = new Map<number, MovieSummary>();
  for (const movie of input.watchedMovies || []) {
    if (movie && typeof movie.id === 'number' && !watchedById.has(movie.id)) {
      watchedById.set(movie.id, movie);
    }
  }

  const likedById = new Map<number, MovieSummary>();
  for (const movie of input.likedMovies || []) {
    if (movie && typeof movie.id === 'number' && !likedById.has(movie.id)) {
      likedById.set(movie.id, movie);
    }
  }

  const combinedById = new Map<number, MovieSummary>();
  for (const [id, movie] of watchedById) {
    combinedById.set(id, movie);
  }
  for (const [id, movie] of likedById) {
    if (!combinedById.has(id)) {
      combinedById.set(id, movie);
    }
  }

  // Count unique genres explored across watched and liked movies, ordered by frequency
  const genreCounts = new Map<string, { name: string; count: number }>();
  for (const movie of combinedById.values()) {
    const genreList =
      Array.isArray(movie.genres) && movie.genres.length > 0
        ? movie.genres
        : Array.isArray(movie.genreIds)
          ? mapGenreIdsToNames(movie.genreIds)
          : [];

    const seenInMovie = new Set<string>();
    for (const rawGenre of genreList) {
      const clean = rawGenre.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seenInMovie.has(key)) continue;
      seenInMovie.add(key);

      const existing = genreCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        genreCounts.set(key, { name: clean, count: 1 });
      }
    }
  }

  const exploredGenreNames = Array.from(genreCounts.values())
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .map((entry) => entry.name);

  // Favorite Actor Count: explicit favoriteActors + recurring actors (2+ watched/liked films)
  const actorMap = new Map<string, string>();
  for (const actor of input.favoriteActors || []) {
    const clean = actor?.name?.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!actorMap.has(key)) {
      actorMap.set(key, clean);
    }
  }

  const explicitActorKeys = new Set(actorMap.keys());
  const castAppearances = new Map<string, { name: string; count: number }>();
  for (const movie of combinedById.values()) {
    const seenCast = new Set<string>();
    for (const rawActor of movie.castNames || []) {
      const clean = rawActor.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seenCast.has(key)) continue;
      seenCast.add(key);
      const existing = castAppearances.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        castAppearances.set(key, { name: clean, count: 1 });
      }
    }
  }

  let recurringActorCount = 0;
  for (const [key, entry] of castAppearances) {
    if (entry.count >= 2 && !explicitActorKeys.has(key)) {
      actorMap.set(key, entry.name);
      recurringActorCount += 1;
    }
  }

  return {
    moviesWatched: watchedById.size,
    likedCount: likedById.size,
    uniqueTrackedCount: combinedById.size,
    genresExplored: exploredGenreNames.length,
    exploredGenreNames,
    favoriteActorCount: actorMap.size,
    favoriteActorNames: Array.from(actorMap.values()),
    recurringActorCount,
  };
}

export function hasCustomProfileData(
  prefs: UserPreferences,
  likedMovies: MovieSummary[]
): boolean {
  const normalized = normalizeProfilePreferences(prefs);
  return (
    normalized.displayName.length > 0 ||
    normalized.favoriteActors.length > 0 ||
    normalized.favoriteDirectors.length > 0 ||
    normalized.lovedMovies.length > 0 ||
    normalized.favoriteMoods.length > 0 ||
    likedMovies.length > 0
  );
}

const MOOD_GENRE_AFFINITY: Record<string, string[]> = {
  happy: ['Comedy', 'Adventure', 'Animation'],
  sad: ['Drama', 'Romance'],
  romantic: ['Romance', 'Drama'],
  excited: ['Action', 'Adventure', 'Thriller'],
  relaxed: ['Animation', 'Comedy', 'Documentary', 'Drama'],
  scared: ['Horror', 'Thriller', 'Mystery'],
  motivated: ['Drama', 'Documentary', 'Action'],
  curious: ['Science Fiction', 'Mystery', 'Documentary'],
  nostalgic: ['Drama', 'Adventure', 'Romance'],
};

export function scoreMovieForProfile(
  movie: MovieSummary,
  prefs: UserPreferences,
  likedMovies: MovieSummary[],
  dislikedIds: number[]
): number {
  if (dislikedIds.includes(movie.id)) return -1000;

  const profile = normalizeProfilePreferences(prefs);
  const lovedIds = profile.lovedMovies.map((m) => m.id);
  const likedIds = likedMovies.map((m) => m.id);

  let score = scoreMovieForPreferences(movie, profile, likedIds, dislikedIds);

  // Boost if cast matches any favorite actor
  const castLower = (movie.castNames || []).map((c) => c.toLowerCase());
  for (const actor of profile.favoriteActors) {
    if (castLower.some((c) => c === actor.name.toLowerCase() || c.includes(actor.name.toLowerCase()))) {
      score += 36;
    }
  }

  // Boost if director matches any favorite director
  const directorLower = (movie.director || '').toLowerCase();
  for (const dir of profile.favoriteDirectors) {
    if (directorLower && directorLower.includes(dir.name.toLowerCase())) {
      score += 32;
    }
  }

  // Boost movies sharing genres, director, or cast with loved & liked movies
  const seedMovies = [...profile.lovedMovies, ...likedMovies];
  const seedGenreWeights = new Map<string, number>();
  for (const seed of profile.lovedMovies) {
    for (const g of seed.genres) {
      seedGenreWeights.set(g.toLowerCase(), (seedGenreWeights.get(g.toLowerCase()) || 0) + 2);
    }
  }
  for (const seed of likedMovies) {
    for (const g of seed.genres) {
      seedGenreWeights.set(g.toLowerCase(), (seedGenreWeights.get(g.toLowerCase()) || 0) + 1);
    }
  }

  for (const g of movie.genres) {
    const w = seedGenreWeights.get(g.toLowerCase()) || 0;
    if (w > 0) score += Math.min(w * 4, 16);
  }

  for (const seed of seedMovies) {
    if (seed.id === movie.id) continue;
    if (seed.director && movie.director && seed.director.toLowerCase() === movie.director.toLowerCase()) {
      score += 14;
    }
  }

  // Boost favorite moods
  for (const moodId of profile.favoriteMoods) {
    const mappedGenres = MOOD_GENRE_AFFINITY[moodId.toLowerCase()] || [];
    if (movie.genres.some((g) => mappedGenres.includes(g))) {
      score += 7;
    }
  }

  // Slightly deprioritize movies already inside lovedMovies if discovering new titles
  if (lovedIds.includes(movie.id)) {
    score -= 25;
  }

  return score;
}

export function getProfileMatchReasons(
  movie: MovieSummary,
  prefs: UserPreferences,
  likedMovies: MovieSummary[],
  apiReasons: string[] = []
): string[] {
  const profile = normalizeProfilePreferences(prefs);
  const reasons: string[] = [...apiReasons];

  const pushUnique = (reason: string) => {
    const clean = reason.trim();
    if (!clean) return;
    if (!reasons.some((r) => r.toLowerCase() === clean.toLowerCase())) {
      reasons.push(clean);
    }
  };

  // Match favorite actors locally if castNames are known
  const castLower = (movie.castNames || []).map((c) => c.toLowerCase());
  for (const actor of profile.favoriteActors) {
    if (castLower.some((c) => c.includes(actor.name.toLowerCase()))) {
      pushUnique(`Starring ${actor.name}`);
    }
  }

  // Match favorite directors locally
  const directorLower = (movie.director || '').toLowerCase();
  for (const dir of profile.favoriteDirectors) {
    if (directorLower && directorLower.includes(dir.name.toLowerCase())) {
      pushUnique(`Directed by ${dir.name}`);
    }
  }

  // Match genres from preferences
  const matchedGenres = movie.genres.filter((g) =>
    profile.favoriteGenres.some((fg) => fg.toLowerCase() === g.toLowerCase())
  );
  if (matchedGenres.length > 0) {
    pushUnique(`Matches ${matchedGenres.slice(0, 2).join(' & ')}`);
  }

  // Match loved/liked taste overlap
  const lovedMatch = profile.lovedMovies.find(
    (lm) =>
      lm.id !== movie.id &&
      lm.genres.some((g) => movie.genres.includes(g))
  );
  if (lovedMatch) {
    pushUnique(`Similar vibe to ${lovedMatch.title}`);
  } else {
    const likedMatch = likedMovies.find(
      (lm) =>
        lm.id !== movie.id &&
        lm.genres.some((g) => movie.genres.includes(g))
    );
    if (likedMatch) {
      pushUnique(`Pairs with your like: ${likedMatch.title}`);
    }
  }

  // Language match
  if (
    profile.preferredLanguages.some(
      (code) => code.toLowerCase() === movie.originalLanguage.toLowerCase()
    )
  ) {
    pushUnique(`${getLanguageLabel(movie.originalLanguage)} cinema`);
  }

  // Rating / Era match if needed
  if (reasons.length === 0) {
    const eraRange = getEraDateRange(profile.preferredEra);
    if (eraRange.gte && movie.releaseDate >= eraRange.gte) {
      pushUnique(`Top ${movie.genres[0] || 'cinema'} pick (${movie.releaseYear})`);
    } else if (movie.voteAverage >= Math.max(7, profile.preferredRating)) {
      pushUnique(`Acclaimed ${movie.voteAverage.toFixed(1)}/10 pick`);
    } else if (movie.genres.length > 0) {
      pushUnique(`Recommended ${movie.genres[0]} film`);
    }
  }

  return reasons.slice(0, 3);
}

export function buildLocalProfileRecommendations(
  pool: MovieSummary[],
  prefs: UserPreferences,
  likedMovies: MovieSummary[],
  dislikedIds: number[],
  existingReasonsByMovieId?: Map<number, string[]>
): ProfileSuggestion[] {
  const profile = normalizeProfilePreferences(prefs);
  const dislikedSet = new Set(dislikedIds);
  const lovedSet = new Set(profile.lovedMovies.map((m) => m.id));

  const deduped = new Map<number, MovieSummary>();
  for (const movie of pool) {
    if (!dislikedSet.has(movie.id) && !lovedSet.has(movie.id) && !deduped.has(movie.id)) {
      deduped.set(movie.id, movie);
    }
  }

  const scored: ProfileSuggestion[] = Array.from(deduped.values()).map((movie) => {
    const apiReasons = existingReasonsByMovieId?.get(movie.id) || [];
    const baseScore = scoreMovieForProfile(movie, profile, likedMovies, dislikedIds);
    // Boost movies returned specifically by TMDB actor/director/loved-movie endpoints
    const apiBoost = apiReasons.length * 28;
    const score = baseScore + apiBoost;
    const reasons = getProfileMatchReasons(movie, profile, likedMovies, apiReasons);
    return { movie, reasons, score };
  });

  return scored.sort((a, b) => (b.score || 0) - (a.score || 0));
}

export function formatProfileContextForAi(
  prefs: UserPreferences,
  likedMovies: MovieSummary[]
): string {
  const profile = normalizeProfilePreferences(prefs);
  const actors = profile.favoriteActors.map((a) => a.name).join(', ');
  const directors = profile.favoriteDirectors.map((d) => d.name).join(', ');
  const loved = profile.lovedMovies.map((m) => `${m.title} (${m.releaseYear})`).join(', ');
  const liked = likedMovies
    .slice(0, 8)
    .map((m) => `${m.title} (${m.releaseYear})`)
    .join(', ');

  return [
    profile.displayName ? `Viewer Name: ${profile.displayName}` : '',
    `Favorite Genres: ${profile.favoriteGenres.join(', ') || 'Any'}`,
    actors ? `Favorite Actors: ${actors}` : '',
    directors ? `Favorite Directors: ${directors}` : '',
    loved ? `All-Time Loved Movies: ${loved}` : '',
    liked ? `Recently Liked Movies: ${liked}` : '',
    profile.favoriteMoods.length > 0
      ? `Favorite Moods: ${profile.favoriteMoods.join(', ')}`
      : '',
    `Preferred Languages: ${profile.preferredLanguages.join(', ') || 'Any'}`,
    `Min Rating: ${profile.preferredRating}+`,
    `Preferred Era: ${profile.preferredEra}`,
  ]
    .filter(Boolean)
    .join('; ');
}

export const CURATED_ACTOR_SUGGESTIONS: FavoritePerson[] = [
  { id: 6193, name: 'Leonardo DiCaprio', profileUrl: null, knownForDepartment: 'Acting', knownForTitles: ['Inception', 'Shutter Island'] },
  { id: 2037, name: 'Cillian Murphy', profileUrl: null, knownForDepartment: 'Acting', knownForTitles: ['Oppenheimer', 'Inception'] },
  { id: 10297, name: 'Matthew McConaughey', profileUrl: null, knownForDepartment: 'Acting', knownForTitles: ['Interstellar', 'Dallas Buyers Club'] },
  { id: 30614, name: 'Ryan Gosling', profileUrl: null, knownForDepartment: 'Acting', knownForTitles: ['Blade Runner 2049', 'La La Land'] },
  { id: 54693, name: 'Emma Stone', profileUrl: null, knownForDepartment: 'Acting', knownForTitles: ['La La Land', 'Poor Things'] },
  { id: 1108120, name: 'Alia Bhatt', profileUrl: null, knownForDepartment: 'Acting', knownForTitles: ['RRR', 'Gangubai Kathiawadi'] },
  { id: 147023, name: 'Ram Charan', profileUrl: null, knownForDepartment: 'Acting', knownForTitles: ['RRR', 'Rangasthalam'] },
  { id: 31, name: 'Tom Hanks', profileUrl: null, knownForDepartment: 'Acting', knownForTitles: ['Forrest Gump', 'Cast Away'] },
];

export const CURATED_DIRECTOR_SUGGESTIONS: FavoritePerson[] = [
  { id: 525, name: 'Christopher Nolan', profileUrl: null, knownForDepartment: 'Directing', knownForTitles: ['Interstellar', 'Oppenheimer'] },
  { id: 137427, name: 'Denis Villeneuve', profileUrl: null, knownForDepartment: 'Directing', knownForTitles: ['Dune', 'Blade Runner 2049'] },
  { id: 147021, name: 'S. S. Rajamouli', profileUrl: null, knownForDepartment: 'Directing', knownForTitles: ['RRR', 'Baahubali'] },
  { id: 21684, name: 'Bong Joon-ho', profileUrl: null, knownForDepartment: 'Directing', knownForTitles: ['Parasite', 'Memories of Murder'] },
  { id: 45400, name: 'Greta Gerwig', profileUrl: null, knownForDepartment: 'Directing', knownForTitles: ['Little Women', 'Lady Bird'] },
  { id: 92917, name: 'Mani Ratnam', profileUrl: null, knownForDepartment: 'Directing', knownForTitles: ['Ponniyin Selvan', 'Roja'] },
];
