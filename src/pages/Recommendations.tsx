import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  Clock,
  ExternalLink,
  Send,
  Sliders,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  AppPage,
  MovieSummary,
  RecommendationResponse,
  UserPreferences,
} from '../types/movie';
import { formatRating, MOOD_OPTIONS } from '../utils/helpers';
import {
  AVAILABILITY_TYPE_LABELS,
  getCountryName,
  getOttPlatformInfo,
} from '../utils/ott';
import { MoviePoster } from '../components/MoviePoster';
import { OttLogo } from '../components/OttLogo';
import { isTrustedHttpsUrl } from '../services/ottRedirectService';

interface RecommendationsProps {
  preferences: UserPreferences;
  likedMovies: MovieSummary[];
  result: RecommendationResponse | null;
  loading: boolean;
  error: { message: string; code?: string } | null;
  history: RecommendationResponse[];
  initialMoodId?: string | null;
  onConsumeInitialMood?: () => void;
  onRunPrompt: (prompt: string, mood?: string) => Promise<RecommendationResponse | null>;
  onRunMood: (moodId: string) => Promise<RecommendationResponse | null>;
  onSelectHistory: (item: RecommendationResponse) => void;
  onClearHistory: () => void;
  isInWatchlist: (id: number) => boolean;
  onToggleWatchlist: (movie: MovieSummary) => void;
  onSelectMovie: (movie: MovieSummary) => void;
  onNavigate: (page: AppPage) => void;
}

const EXAMPLE_PROMPTS = [
  'Recommend sci-fi movies available on Netflix.',
  'Suggest thriller movies on Prime Video.',
  'Recommend highly rated Hindi movies on JioHotstar.',
  'Find comedy movies available on multiple OTT platforms.',
  'Recommend movies available on my subscribed OTT platforms.',
  'I want something similar to Interstellar.',
  'Suggest feel-good movies for tonight.',
];

export function Recommendations({
  preferences,
  likedMovies,
  result,
  loading,
  error,
  history,
  initialMoodId,
  onConsumeInitialMood,
  onRunPrompt,
  onRunMood,
  onSelectHistory,
  onClearHistory,
  isInWatchlist,
  onToggleWatchlist,
  onSelectMovie,
  onNavigate,
}: RecommendationsProps) {
  const [prompt, setPrompt] = useState('');
  const [selectedMood, setSelectedMood] = useState<string>('');

  useEffect(() => {
    if (initialMoodId) {
      const found = MOOD_OPTIONS.find((m) => m.id === initialMoodId);
      onConsumeInitialMood?.();
      if (found) {
        setSelectedMood(found.label);
        void onRunMood(found.id);
      }
    }
  }, [initialMoodId, onConsumeInitialMood, onRunMood]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onRunPrompt(prompt, selectedMood || undefined);
  };

  const handleQuickPrompt = async (example: string) => {
    setPrompt(example);
    await onRunPrompt(example, selectedMood || undefined);
  };

  const handleMoodClick = async (moodId: string, moodLabel: string) => {
    setSelectedMood(moodLabel);
    await onRunMood(moodId);
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8">
      {/* Header + Preference Context */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-editorial text-3xl font-normal tracking-tight text-[#F4F1EA] sm:text-4xl">
            AI Movie Recommendations
          </h1>
          <p className="mt-2 text-sm text-zinc-400 sm:text-base">
            Describe the mood, plot style, pacing, or favorite film you want to match. Every pick is verified against real movie records and streaming availability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-xs text-zinc-400">
            <span>Profile: </span>
            <span className="font-medium text-[#F4F1EA]">
              {preferences.favoriteGenres.slice(0, 3).join(', ') || 'All Genres'}
            </span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono">{preferences.preferredRating}+ Rating</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono">{preferences.preferredCountry || 'IN'}</span>
            {preferences.subscribedOtts && preferences.subscribedOtts.length > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-[#E5B869]">
                  {preferences.subscribedOtts.length} OTT{preferences.subscribedOtts.length === 1 ? '' : 's'}
                </span>
              </>
            )}
            {likedMovies.length > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-mono">{likedMovies.length} liked</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#0E0E12] px-3.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#E5B869]/50 hover:text-[#F4F1EA] whitespace-nowrap"
          >
            <Sliders className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
            Edit Profile
          </button>
        </div>
      </div>

      {/* Natural Language Prompt Box */}
      <section
        className="mt-8 rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-5 sm:p-6"
        aria-label="Natural language movie prompt"
      >
        <form onSubmit={handleSubmit}>
          <label htmlFor="ai-prompt-input" className="block text-sm font-medium text-zinc-200">
            What kind of movie are you in the mood for?
          </label>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <input
              id="ai-prompt-input"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. Recommend mind-bending sci-fi movies like Interstellar with emotional depth..."
              className="h-12 flex-1 rounded-xl border border-white/10 bg-[#08080B] px-4 text-sm text-[#F4F1EA] placeholder:text-zinc-500 focus:border-[#E5B869]/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#E5B869] px-6 text-sm font-semibold text-[#08080B] transition-colors hover:bg-[#F0C87D] disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {loading ? 'Finding Matches...' : 'Get AI Picks'}
            </button>
          </div>
        </form>

        <div className="mt-4">
          <p className="text-xs font-medium text-zinc-400">Try an example prompt:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLE_PROMPTS.map((ex) => (
              <button
                key={ex}
                type="button"
                disabled={loading}
                onClick={() => void handleQuickPrompt(ex)}
                className="rounded-lg border border-white/[0.08] bg-[#08080B] px-3 py-1.5 text-xs text-zinc-300 transition-colors hover:border-[#E5B869]/50 hover:text-[#F4F1EA] disabled:opacity-50"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Mood-Based Recommendations */}
      <section className="mt-8" aria-label="Mood-based discovery">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA]">
            Or Discover by Mood
          </h2>
          {selectedMood && (
            <span className="text-xs text-[#E5B869]">Active mood: {selectedMood}</span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MOOD_OPTIONS.map((mood) => {
            const active = selectedMood === mood.label;
            return (
              <button
                key={mood.id}
                type="button"
                disabled={loading}
                onClick={() => void handleMoodClick(mood.id, mood.label)}
                className={`flex items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-[#E5B869] bg-[#E5B869]/12 text-[#F4F1EA]'
                    : 'border-white/[0.08] bg-[#0E0E12] text-zinc-200 hover:border-[#E5B869]/40 hover:bg-[#13131A]'
                }`}
              >
                <span className="text-2xl leading-none" aria-hidden="true">
                  {mood.emoji}
                </span>
                <div>
                  <span className="block font-display text-sm font-semibold">{mood.label}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-zinc-400">
                    {mood.description}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="mt-8 flex items-start gap-3 rounded-2xl border border-red-500/35 bg-red-950/30 p-5 text-sm text-red-100"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" aria-hidden="true" />
          <div>
            <p className="font-semibold text-white">Unable to generate AI recommendations</p>
            <p className="mt-1 text-red-200">{error.message}</p>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="mt-8 space-y-4">
          <div className="flex items-center gap-2.5 text-sm text-[#E5B869]">
            <Sparkles className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Analyzing intent with Gemini and verifying real movie records...</span>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex animate-pulse gap-4 rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-4">
                <div className="h-40 w-28 shrink-0 rounded-xl bg-white/10" />
                <div className="flex-1 space-y-3 py-1">
                  <div className="h-5 w-1/2 rounded bg-white/10" />
                  <div className="h-3 w-1/3 rounded bg-white/5" />
                  <div className="h-14 w-full rounded bg-white/5" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results Display */}
      {!loading && result && (
        <section className="mt-8" aria-label="AI Recommendation Results">
          <div className="border-b border-white/[0.08] pb-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA] sm:text-3xl">
                Curated Matches
              </h2>
              <span className="font-mono text-xs text-zinc-400">
                {result.recommendations.length} verified titles ·{' '}
                {result.countryCode || preferences.preferredCountry || 'IN'} ·{' '}
                {result.tmdbConfigured ? 'Live TMDB' : 'Starter Catalog'}
              </span>
            </div>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-300">
              {result.summaryExplanation}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
              {result.extractedCriteria.genres.length > 0 && (
                <span>Genres: {result.extractedCriteria.genres.join(', ')}</span>
              )}
              {result.extractedCriteria.moodLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Mood: {result.extractedCriteria.moodLabel}</span>
                </>
              )}
              {result.extractedCriteria.languages.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Languages: {result.extractedCriteria.languages.join(', ')}</span>
                </>
              )}
              {result.extractedCriteria.era && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Era: {result.extractedCriteria.era}</span>
                </>
              )}
              {result.extractedCriteria.ottPlatforms &&
                result.extractedCriteria.ottPlatforms.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#E5B869]">
                      OTT Filter:{' '}
                      {result.extractedCriteria.ottPlatforms
                        .map((id) => getOttPlatformInfo(id).shortName)
                        .join(', ')}
                    </span>
                  </>
                )}
            </div>
          </div>

          {result.recommendations.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-8 text-center text-sm text-zinc-400">
              No matching verified titles were found for that query in{' '}
              {getCountryName(result.countryCode || preferences.preferredCountry || 'IN')}. Try broadening your prompt or switching region.
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
              {result.recommendations.map(
                ({ movie, aiReason, matchHighlights, watchAvailability, matchedSubscribedOtt }) => {
                  const saved = isInWatchlist(movie.id);
                  const activeCountry =
                    watchAvailability?.countryCode ||
                    result.countryCode ||
                    preferences.preferredCountry ||
                    'IN';
                  const providers = watchAvailability?.providers || [];

                  return (
                    <article
                      key={movie.id}
                      className="flex flex-col gap-4 rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-4 sm:flex-row"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectMovie(movie)}
                        aria-label={`View details for ${movie.title}`}
                        className="h-56 w-full shrink-0 overflow-hidden rounded-xl border border-white/[0.08] sm:h-52 sm:w-36"
                      >
                        <MoviePoster
                          src={movie.posterUrl}
                          title={movie.title}
                          year={movie.releaseYear}
                          genres={movie.genres}
                        />
                      </button>

                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => onSelectMovie(movie)}
                              className="text-left font-display text-lg font-semibold text-[#F4F1EA] transition-colors hover:text-[#E5B869]"
                            >
                              {movie.title}
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleWatchlist(movie)}
                              aria-label={
                                saved
                                  ? `Remove ${movie.title} from watchlist`
                                  : `Add ${movie.title} to watchlist`
                              }
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                saved
                                  ? 'border-[#E5B869] bg-[#E5B869] text-[#08080B]'
                                  : 'border-white/10 bg-[#08080B] text-zinc-300 hover:border-[#E5B869]/50 hover:text-[#F4F1EA]'
                              }`}
                            >
                              {saved ? (
                                <Check className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Bookmark className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                            <span className="font-mono tabular-nums">{movie.releaseYear}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E5B869]">
                              <Star className="h-3 w-3 fill-[#E5B869] text-[#E5B869]" aria-hidden="true" />
                              {formatRating(movie.voteAverage)}
                            </span>
                            {movie.genres.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{movie.genres.join(', ')}</span>
                              </>
                            )}
                          </div>

                          <p className="mt-2.5 text-xs leading-relaxed text-zinc-400 line-clamp-2">
                            {movie.overview}
                          </p>

                          <div className="mt-3 border-l-2 border-[#E5B869]/60 pl-3">
                            <p className="text-xs font-medium text-[#E5B869]">Why CineMatch recommends it</p>
                            <p className="mt-1 text-sm leading-relaxed text-zinc-200">{aiReason}</p>
                            {matchHighlights.length > 0 && (
                              <p className="mt-1 text-xs text-zinc-400">
                                Match traits: {matchHighlights.join(' · ')}
                              </p>
                            )}
                          </div>

                          {/* Verified OTT Availability */}
                          <div className="mt-3 border-t border-white/[0.08] pt-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-zinc-300">
                                Where to watch ({activeCountry})
                                {matchedSubscribedOtt && (
                                  <span className="text-[#E5B869]"> · On your subscription</span>
                                )}
                              </span>
                              {isTrustedHttpsUrl(watchAvailability?.link) && (
                                <a
                                  href={watchAvailability!.link!}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-zinc-400 hover:text-[#E5B869]"
                                >
                                  Watch options
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </a>
                              )}
                            </div>

                            {providers.length > 0 ? (
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                {providers.slice(0, 4).map((p) => (
                                  <div
                                    key={`${movie.id}-${p.providerId}`}
                                    className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#08080B] px-2.5 py-1.5 text-xs"
                                  >
                                    <OttLogo
                                      logoUrl={p.logoUrl}
                                      name={p.providerName}
                                      canonicalId={p.canonicalPlatformId}
                                      size="sm"
                                    />
                                    <span className="font-medium text-zinc-100">
                                      {p.providerName}
                                    </span>
                                    <span className="text-zinc-400">
                                      {AVAILABILITY_TYPE_LABELS[p.availabilityTypes[0]]}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="mt-1 text-xs text-zinc-500">
                                No verified streaming offers listed in {getCountryName(activeCountry)} right now.
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => onSelectMovie(movie)}
                            className="text-xs font-semibold text-[#E5B869] hover:text-[#F0C87D]"
                          >
                            Open Movie Details →
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                }
              )}
            </div>
          )}

          {result.recommendations.length > 0 && (
            <p className="mt-4 text-xs text-zinc-500">
              Verified streaming availability for {getCountryName(result.countryCode || preferences.preferredCountry || 'IN')} provided by JustWatch via TMDB.
            </p>
          )}
        </section>
      )}

      {/* Recommendation History */}
      {history.length > 0 && (
        <section className="mt-12 border-t border-white/[0.08] pt-8" aria-label="Recommendation History">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA]">
              Recent Recommendation Sessions
            </h2>
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-[#F4F1EA]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear history
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectHistory(item)}
                className="rounded-xl border border-white/[0.08] bg-[#0E0E12] p-4 text-left transition-colors hover:border-[#E5B869]/40"
              >
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <Clock className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
                  <span>
                    {Number.isNaN(Date.parse(item.createdAt))
                      ? 'Recent'
                      : new Date(item.createdAt).toLocaleDateString()}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{item.recommendations.length} picks</span>
                </div>
                <p className="mt-1.5 font-display text-sm font-semibold text-[#F4F1EA] line-clamp-1">
                  {item.query}
                </p>
                <p className="mt-1 text-xs text-zinc-400 line-clamp-2">
                  {item.summaryExplanation}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
