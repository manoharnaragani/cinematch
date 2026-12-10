import type {
  DiscoverFilters,
  Genre,
  MoodOption,
  MovieSummary,
  PreferredEra,
  RecommendationItem,
  UserPreferences,
} from '../types/movie';

export const TMDB_GENRES: Genre[] = [
  { id: 28, name: 'Action' },
  { id: 12, name: 'Adventure' },
  { id: 16, name: 'Animation' },
  { id: 35, name: 'Comedy' },
  { id: 80, name: 'Crime' },
  { id: 99, name: 'Documentary' },
  { id: 18, name: 'Drama' },
  { id: 14, name: 'Fantasy' },
  { id: 27, name: 'Horror' },
  { id: 9648, name: 'Mystery' },
  { id: 10749, name: 'Romance' },
  { id: 878, name: 'Science Fiction' },
  { id: 53, name: 'Thriller' },
];

export const GENRE_NAME_TO_ID: Record<string, number> = Object.fromEntries(
  TMDB_GENRES.map((g) => [g.name.toLowerCase(), g.id])
);

export const GENRE_ID_TO_NAME: Record<number, string> = Object.fromEntries(
  TMDB_GENRES.map((g) => [g.id, g.name])
);

export const LANGUAGE_OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'kn', label: 'Kannada' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'ko', label: 'Korean' },
  { code: 'ja', label: 'Japanese' },
  { code: 'other', label: 'Other' },
];

export const MOVIE_TYPE_OPTIONS = [
  'Hollywood',
  'Bollywood',
  'South Indian Cinema',
  'International Cinema',
  'Independent Movies',
];

export const ERA_OPTIONS: Array<{ id: PreferredEra; label: string; sublabel: string }> = [
  { id: 'any', label: 'Any Era', sublabel: 'All release decades' },
  { id: 'classic', label: 'Classic', sublabel: 'Before 1990' },
  { id: '1990-2009', label: '1990–2009', sublabel: 'Modern classics' },
  { id: '2010-2019', label: '2010–2019', sublabel: 'Peak cinema decade' },
  { id: '2020-onwards', label: '2020 onwards', sublabel: 'Recent & new releases' },
];

export const MOOD_OPTIONS: MoodOption[] = [
  {
    id: 'happy',
    label: 'Happy',
    emoji: '😊',
    description: 'Uplifting stories, bright warmth, and joyful momentum',
    promptHint: 'uplifting, joyful, feel-good cinema with heartwarming momentum',
  },
  {
    id: 'sad',
    label: 'Sad',
    emoji: '😢',
    description: 'Cathartic, deeply moving emotional dramas',
    promptHint: 'deeply emotional, bittersweet, cathartic human drama',
  },
  {
    id: 'romantic',
    label: 'Romantic',
    emoji: '❤️',
    description: 'Intimate chemistry, longing, and unforgettable love',
    promptHint: 'passionate, tender, emotionally rich romantic cinema',
  },
  {
    id: 'excited',
    label: 'Excited',
    emoji: '⚡',
    description: 'High-stakes spectacle, kinetic action, and pulse-pounding pace',
    promptHint: 'high-energy, adrenaline-fueled action spectacle with gripping pacing',
  },
  {
    id: 'relaxed',
    label: 'Relaxed',
    emoji: '🌿',
    description: 'Gentle pacing, atmospheric beauty, and comforting calm',
    promptHint: 'calm, slice-of-life, visually soothing comfort cinema',
  },
  {
    id: 'scared',
    label: 'Scared',
    emoji: '👻',
    description: 'Atmospheric dread, psychological terror, and sharp tension',
    promptHint: 'unsettling, suspenseful horror and psychological tension',
  },
  {
    id: 'motivated',
    label: 'Motivated',
    emoji: '🔥',
    description: 'Grit, ambition, breakthroughs, and triumphant underdog spirit',
    promptHint: 'inspiring stories of resilience, ambition, and triumph',
  },
  {
    id: 'curious',
    label: 'Curious',
    emoji: '🧠',
    description: 'Mind-bending puzzles, sci-fi concepts, and layered mysteries',
    promptHint: 'mind-bending, intellectually intriguing mystery and sci-fi concepts',
  },
  {
    id: 'nostalgic',
    label: 'Nostalgic',
    emoji: '🌅',
    description: 'Timeless coming-of-age memories and golden-era warmth',
    promptHint: 'nostalgic, reflective coming-of-age and timeless memory-driven cinema',
  },
];

export const DEFAULT_PREFERENCES: UserPreferences = {
  displayName: '',
  bio: '',
  favoriteActors: [],
  favoriteDirectors: [],
  lovedMovies: [],
  favoriteMoods: [],
  favoriteGenres: ['Science Fiction', 'Drama', 'Thriller'],
  preferredLanguages: ['en'],
  preferredMovieTypes: ['Hollywood', 'International Cinema'],
  preferredRating: 7,
  preferredEra: 'any',
  preferredCountry: 'IN',
  subscribedOtts: [],
  onboardingCompleted: false,
};

export function getYearFromDate(releaseDate?: string): string {
  if (!releaseDate || releaseDate.length < 4) return 'TBA';
  return releaseDate.slice(0, 4);
}

export function formatRuntime(minutes?: number | null): string {
  if (!minutes || minutes <= 0) return 'N/A';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

export function formatRating(rating?: number): string {
  if (typeof rating !== 'number' || Number.isNaN(rating) || rating <= 0) return 'NR';
  return rating.toFixed(1);
}

export function getLanguageLabel(code: string): string {
  const found = LANGUAGE_OPTIONS.find((l) => l.code === code.toLowerCase());
  return found ? found.label : code.toUpperCase();
}

export function getEraDateRange(era: PreferredEra | string): { gte?: string; lte?: string } {
  switch (era) {
    case 'classic':
      return { lte: '1989-12-31' };
    case '1990-2009':
      return { gte: '1990-01-01', lte: '2009-12-31' };
    case '2010-2019':
      return { gte: '2010-01-01', lte: '2019-12-31' };
    case '2020-onwards':
      return { gte: '2020-01-01' };
    default:
      return {};
  }
}

export function mapGenreIdsToNames(genreIds: number[]): string[] {
  return genreIds
    .map((id) => GENRE_ID_TO_NAME[id])
    .filter((name): name is string => Boolean(name));
}

export function filterAndSortMovies(
  movies: MovieSummary[],
  filters: DiscoverFilters
): MovieSummary[] {
  const filtered = movies.filter((movie) => {
    if (filters.genreId && !movie.genreIds.includes(filters.genreId)) {
      return false;
    }
    if (filters.language && filters.language !== 'all') {
      if (filters.language === 'other') {
        const majorCodes = new Set(['en', 'hi', 'ta', 'te', 'kn', 'ml', 'ko', 'ja']);
        if (majorCodes.has(movie.originalLanguage.toLowerCase())) return false;
      } else if (movie.originalLanguage.toLowerCase() !== filters.language.toLowerCase()) {
        return false;
      }
    }
    if (filters.year && filters.year.trim().length === 4) {
      if (movie.releaseYear !== filters.year.trim()) return false;
    }
    if (typeof filters.minRating === 'number' && filters.minRating > 0) {
      if (movie.voteAverage < filters.minRating) return false;
    }
    if (typeof filters.minPopularity === 'number' && filters.minPopularity > 0) {
      if (movie.popularity < filters.minPopularity) return false;
    }
    if (filters.category && filters.category !== 'all') {
      if (!movie.categories?.includes(filters.category)) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (filters.sortBy === 'vote_average.desc') {
      return b.voteAverage - a.voteAverage || b.voteCount - a.voteCount;
    }
    if (filters.sortBy === 'primary_release_date.desc') {
      return b.releaseDate.localeCompare(a.releaseDate);
    }
    return b.popularity - a.popularity;
  });

  return sorted;
}

export function searchMoviesLocal(movies: MovieSummary[], query: string): MovieSummary[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  return movies.filter((movie) => {
    const inTitle = movie.title.toLowerCase().includes(q);
    const inGenre = movie.genres.some((g) => g.toLowerCase().includes(q));
    const inYear = movie.releaseYear.includes(q);
    const inDirector = movie.director?.toLowerCase().includes(q) ?? false;
    const inCast = movie.castNames?.some((c) => c.toLowerCase().includes(q)) ?? false;
    const inOverview = movie.overview.toLowerCase().includes(q);
    return inTitle || inGenre || inYear || inDirector || inCast || inOverview;
  });
}

export function scoreMovieForPreferences(
  movie: MovieSummary,
  prefs: UserPreferences,
  likedIds: number[],
  dislikedIds: number[]
): number {
  if (dislikedIds.includes(movie.id)) return -1000;

  let score = movie.voteAverage * 2 + Math.min(movie.popularity / 50, 10);

  if (likedIds.includes(movie.id)) {
    score += 12;
  }

  for (const genre of movie.genres) {
    if (prefs.favoriteGenres.some((fg) => fg.toLowerCase() === genre.toLowerCase())) {
      score += 14;
    }
  }

  if (
    prefs.preferredLanguages.length > 0 &&
    prefs.preferredLanguages.some((l) => l.toLowerCase() === movie.originalLanguage.toLowerCase())
  ) {
    score += 12;
  }

  if (prefs.preferredRating > 0 && movie.voteAverage >= prefs.preferredRating) {
    score += 8;
  } else if (prefs.preferredRating > 0 && movie.voteAverage < prefs.preferredRating) {
    score -= 10;
  }

  const eraRange = getEraDateRange(prefs.preferredEra);
  if (eraRange.gte && movie.releaseDate >= eraRange.gte && (!eraRange.lte || movie.releaseDate <= eraRange.lte)) {
    score += 6;
  } else if (!eraRange.gte && eraRange.lte && movie.releaseDate <= eraRange.lte) {
    score += 6;
  }

  return score;
}

export function getPersonalizedMovies(
  movies: MovieSummary[],
  prefs: UserPreferences,
  likedIds: number[],
  dislikedIds: number[]
): MovieSummary[] {
  return [...movies]
    .filter((m) => !dislikedIds.includes(m.id))
    .sort(
      (a, b) =>
        scoreMovieForPreferences(b, prefs, likedIds, dislikedIds) -
        scoreMovieForPreferences(a, prefs, likedIds, dislikedIds)
    );
}

export function validateRecommendationsAgainstPool(
  candidates: Array<{ movieId: number; reason: string; matchHighlights?: string[] }>,
  pool: MovieSummary[]
): RecommendationItem[] {
  const byId = new Map<number, MovieSummary>();
  for (const movie of pool) {
    byId.set(movie.id, movie);
  }

  const seen = new Set<number>();
  const results: RecommendationItem[] = [];

  for (const candidate of candidates) {
    if (seen.has(candidate.movieId)) continue;
    const verifiedMovie = byId.get(candidate.movieId);
    if (!verifiedMovie) continue;
    seen.add(candidate.movieId);
    results.push({
      movie: verifiedMovie,
      aiReason: candidate.reason.trim() || `Matches your taste in ${verifiedMovie.genres.slice(0, 2).join(' and ')}.`,
      matchHighlights: Array.isArray(candidate.matchHighlights)
        ? candidate.matchHighlights.filter(Boolean).slice(0, 3)
        : verifiedMovie.genres.slice(0, 2),
    });
  }

  return results;
}
