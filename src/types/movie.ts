export interface Genre {
  id: number;
  name: string;
}

export type VerifiedSource = 'tmdb' | 'starter-catalog';

export interface MovieSummary {
  id: number;
  title: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  releaseDate: string;
  releaseYear: string;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  genreIds: number[];
  genres: string[];
  originalLanguage: string;
  director?: string;
  castNames?: string[];
  trailerKey?: string | null;
  categories?: string[];
  verifiedSource: VerifiedSource;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profileUrl: string | null;
}

export interface VideoItem {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
}

export interface ProductionCompany {
  id: number;
  name: string;
  originCountry: string;
}

export interface MovieDetail extends MovieSummary {
  runtime: number | null;
  tagline: string;
  status: string;
  budget: number;
  revenue: number;
  productionCompanies: ProductionCompany[];
  spokenLanguages: string[];
  cast: CastMember[];
  director: string;
  trailers: VideoItem[];
  similar: MovieSummary[];
  recommendations: MovieSummary[];
}

export type PreferredEra = 'any' | 'classic' | '1990-2009' | '2010-2019' | '2020-onwards';

export type {
  AvailabilityCategoryKey,
  AvailabilityType,
  CategorizedProviderOffer,
  OffersByCategory,
  OttPlatformId,
  OttPlatformInfo,
  OttRedirectExecutionResult,
  OttRedirectResolution,
  RedirectDestinationSource,
  SupportedCountry,
  WatchAvailability,
  WatchProviderOffer,
} from './ott';

import type {
  OttPlatformId,
  SupportedCountry,
  WatchAvailability,
} from './ott';

export interface FavoritePerson {
  id: number;
  name: string;
  profileUrl: string | null;
  knownForDepartment?: string;
  knownForTitles?: string[];
}

export interface ProfileSuggestion {
  movie: MovieSummary;
  reasons: string[];
  score?: number;
}

export interface UserPreferences {
  displayName?: string;
  bio?: string;
  favoriteActors?: FavoritePerson[];
  favoriteDirectors?: FavoritePerson[];
  lovedMovies?: MovieSummary[];
  favoriteMoods?: string[];
  favoriteGenres: string[];
  preferredLanguages: string[];
  preferredMovieTypes: string[];
  preferredRating: number;
  preferredEra: PreferredEra;
  preferredCountry: SupportedCountry;
  subscribedOtts: OttPlatformId[];
  onboardingCompleted: boolean;
}

export interface DiscoverFilters {
  genreId?: number;
  language?: string;
  year?: string;
  minRating?: number;
  minPopularity?: number;
  category?: string;
  watchRegion?: SupportedCountry;
  ottPlatform?: OttPlatformId | 'all' | 'my_subscriptions';
  subscribedOtts?: OttPlatformId[];
  sortBy: 'popularity.desc' | 'vote_average.desc' | 'primary_release_date.desc';
}

export interface RecommendationItem {
  movie: MovieSummary;
  aiReason: string;
  matchHighlights: string[];
  watchAvailability?: WatchAvailability | null;
  matchedSubscribedOtt?: boolean;
}

export interface ExtractedCriteria {
  genres: string[];
  moodLabel: string;
  languages: string[];
  era: string;
  keywords: string[];
  ottPlatforms?: OttPlatformId[];
  countryCode?: SupportedCountry;
}

export interface RecommendationResponse {
  id: string;
  query: string;
  mood?: string;
  countryCode?: SupportedCountry;
  summaryExplanation: string;
  extractedCriteria: ExtractedCriteria;
  recommendations: RecommendationItem[];
  tmdbConfigured: boolean;
  createdAt: string;
}

export interface SimilarityExplanation {
  movieId: number;
  sharedThemes: string[];
  reason: string;
}

export interface MoodOption {
  id: string;
  label: string;
  emoji: string;
  description: string;
  promptHint: string;
}

export interface ApiHealth {
  tmdbConfigured: boolean;
  geminiConfigured: boolean;
}

export type AppPage =
  | 'home'
  | 'discover'
  | 'recommendations'
  | 'trending'
  | 'watchlist'
  | 'profile'
  | 'preferences'
  | 'movie';
