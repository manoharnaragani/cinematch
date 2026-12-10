import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  CheckCircle2,
  Heart,
  Play,
  Sparkles,
  Star,
  ThumbsDown,
} from 'lucide-react';
import type {
  MovieDetail,
  MovieSummary,
  OttPlatformId,
  SimilarityExplanation,
  SupportedCountry,
  WatchAvailability,
} from '../types/movie';
import { getMovieDetails, getMovieWatchProviders } from '../services/tmdbService';
import { requestSimilarExplanations } from '../services/geminiService';
import { formatRating, formatRuntime, getLanguageLabel } from '../utils/helpers';
import { isSafeImageUrl } from '../utils/security';
import { MoviePoster } from '../components/MoviePoster';
import { MovieCard } from '../components/MovieCard';
import { WhereToWatch } from '../components/WhereToWatch';

interface MovieDetailsProps {
  movieId: number;
  country: SupportedCountry;
  subscribedOtts: OttPlatformId[];
  onChangeCountry: (country: SupportedCountry) => void;
  isInWatchlist: (id: number) => boolean;
  isWatched: (id: number) => boolean;
  isLiked: (id: number) => boolean;
  isLoved: (id: number) => boolean;
  isDisliked: (id: number) => boolean;
  onToggleWatchlist: (movie: MovieSummary) => void;
  onToggleWatched: (movie: MovieSummary) => void;
  onToggleLike: (movie: MovieSummary) => void;
  onToggleLoved: (movie: MovieSummary) => void;
  onToggleDislike: (id: number) => void;
  onSelectMovie: (movie: MovieSummary) => void;
  onOpenTrailer: (title: string, trailerKey: string | null | undefined) => void;
  onBack: () => void;
}

export function MovieDetails({
  movieId,
  country,
  subscribedOtts,
  onChangeCountry,
  isInWatchlist,
  isWatched,
  isLiked,
  isLoved,
  isDisliked,
  onToggleWatchlist,
  onToggleWatched,
  onToggleLike,
  onToggleLoved,
  onToggleDislike,
  onSelectMovie,
  onOpenTrailer,
  onBack,
}: MovieDetailsProps) {
  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [watchAvailability, setWatchAvailability] = useState<WatchAvailability | null>(null);
  const [watchLoading, setWatchLoading] = useState(true);
  const [watchError, setWatchError] = useState<string | null>(null);
  const [aiExplanations, setAiExplanations] = useState<SimilarityExplanation[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const similarSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setWatchLoading(true);
    setWatchError(null);
    setAiExplanations([]);
    setAiError(null);

    getMovieDetails(movieId, country)
      .then((res) => {
        if (!cancelled) {
          setMovie(res.movie);
          setWatchAvailability(res.watchAvailability ?? null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load movie details');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setWatchLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [movieId]);

  const reloadWatchProviders = (targetCountry: SupportedCountry) => {
    setWatchLoading(true);
    setWatchError(null);
    getMovieWatchProviders(movieId, targetCountry)
      .then((avail) => {
        setWatchAvailability(avail);
      })
      .catch((err) => {
        setWatchError(err instanceof Error ? err.message : 'Failed to load streaming availability');
      })
      .finally(() => {
        setWatchLoading(false);
      });
  };

  useEffect(() => {
    if (!movie) return;
    if (watchAvailability && watchAvailability.countryCode === country) return;
    let cancelled = false;
    setWatchLoading(true);
    setWatchError(null);
    getMovieWatchProviders(movieId, country)
      .then((avail) => {
        if (!cancelled) setWatchAvailability(avail);
      })
      .catch((err) => {
        if (!cancelled) {
          setWatchError(err instanceof Error ? err.message : 'Failed to load streaming availability');
        }
      })
      .finally(() => {
        if (!cancelled) setWatchLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [country, movie, movieId]);

  const handleGetSimilarAi = async () => {
    if (!movie) return;
    const candidates =
      movie.recommendations.length > 0 ? movie.recommendations : movie.similar;
    similarSectionRef.current?.scrollIntoView({ behavior: 'smooth' });

    if (candidates.length === 0) return;

    setAiLoading(true);
    setAiError(null);
    try {
      const res = await requestSimilarExplanations({
        sourceMovie: movie,
        candidateMovies: candidates.slice(0, 6),
      });
      setAiExplanations(res.explanations);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Failed to analyze movie similarities'
      );
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8">
        <div className="animate-pulse space-y-6">
          <div className="h-80 w-full rounded-2xl bg-white/5" />
          <div className="h-8 w-1/3 rounded bg-white/10" />
          <div className="h-24 w-2/3 rounded bg-white/5" />
        </div>
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-base text-red-200">{error || 'Movie not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 rounded-xl bg-[#E5B869] px-5 py-2.5 text-sm font-semibold text-[#08080B]"
        >
          Go Back
        </button>
      </div>
    );
  }

  const inWatchlist = isInWatchlist(movie.id);
  const watched = isWatched(movie.id);
  const liked = isLiked(movie.id);
  const loved = isLoved(movie.id);
  const disliked = isDisliked(movie.id);
  const trailerKey = movie.trailers[0]?.key || movie.trailerKey || null;
  const explanationMap = new Map(aiExplanations.map((e) => [e.movieId, e]));

  return (
    <div>
      {/* Backdrop Banner */}
      <div className="relative overflow-hidden border-b border-white/[0.08] bg-[#08080B]">
        {isSafeImageUrl(movie.backdropUrl) && (
          <img
            src={movie.backdropUrl!}
            alt={`${movie.title} backdrop`}
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#08080B] via-[#08080B]/82 to-[#08080B]/55"
          aria-hidden="true"
        />

        <div className="relative z-10 mx-auto max-w-[1440px] px-4 py-8 sm:px-8 lg:py-12">
          <button
            type="button"
            onClick={onBack}
            className="mb-6 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-black/50 px-3.5 py-2 text-xs font-medium text-zinc-200 backdrop-blur-md transition-colors hover:border-[#E5B869]/50 hover:text-[#F4F1EA]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>

          <div className="flex flex-col gap-8 md:flex-row">
            <div className="w-52 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-[#0E0E12] shadow-2xl aspect-[2/3] sm:w-64">
              <MoviePoster
                src={movie.posterUrl}
                title={movie.title}
                year={movie.releaseYear}
                genres={movie.genres}
              />
            </div>

            <div className="flex-1">
              <h1 className="font-editorial text-4xl font-normal tracking-tight text-[#F4F1EA] sm:text-5xl lg:text-6xl [text-wrap:balance]">
                {movie.title}
              </h1>
              {movie.tagline && (
                <p className="mt-2 font-editorial text-lg italic text-[#E5B869]">{movie.tagline}</p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2.5 text-sm text-zinc-300">
                <span className="font-mono tabular-nums">{movie.releaseDate || movie.releaseYear}</span>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span className="font-mono tabular-nums">{formatRuntime(movie.runtime)}</span>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#E5B869]">
                  <Star className="h-4 w-4 fill-[#E5B869] text-[#E5B869]" aria-hidden="true" />
                  {formatRating(movie.voteAverage)}
                </span>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span>{getLanguageLabel(movie.originalLanguage)}</span>
                {movie.genres.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-zinc-500">·</span>
                    <span>{movie.genres.join(', ')}</span>
                  </>
                )}
              </div>

              <p className="mt-5 max-w-3xl text-base leading-relaxed text-zinc-200">
                {movie.overview}
              </p>

              <div className="mt-6 grid grid-cols-1 gap-4 border-t border-white/[0.08] pt-5 text-sm sm:grid-cols-3">
                <div>
                  <span className="block text-xs text-zinc-400">Director</span>
                  <span className="mt-0.5 block font-medium text-[#F4F1EA]">{movie.director}</span>
                </div>
                <div>
                  <span className="block text-xs text-zinc-400">Production</span>
                  <span className="mt-0.5 block font-medium text-[#F4F1EA]">
                    {movie.productionCompanies.map((c) => c.name).slice(0, 2).join(', ') || 'Independent'}
                  </span>
                </div>
                <div>
                  <span className="block text-xs text-zinc-400">Languages</span>
                  <span className="mt-0.5 block font-medium text-[#F4F1EA]">
                    {movie.spokenLanguages.slice(0, 3).join(', ') || getLanguageLabel(movie.originalLanguage)}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-7 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenTrailer(movie.title, trailerKey)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#E5B869] px-5 py-2.5 text-sm font-semibold text-[#08080B] transition-colors hover:bg-[#F0C87D] whitespace-nowrap"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  Watch Trailer
                </button>

                <button
                  type="button"
                  onClick={() => onToggleWatchlist(movie)}
                  aria-pressed={inWatchlist}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    inWatchlist
                      ? 'border-[#E5B869] bg-[#E5B869]/15 text-[#F4F1EA]'
                      : 'border-white/15 bg-[#0E0E12] text-zinc-200 hover:border-[#E5B869]/40'
                  }`}
                >
                  {inWatchlist ? (
                    <Check className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
                  ) : (
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                  )}
                  {inWatchlist ? 'In Watchlist' : 'Add to Watchlist'}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleWatched(movie)}
                  aria-pressed={watched}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    watched
                      ? 'border-emerald-500/60 bg-emerald-600/20 text-emerald-200'
                      : 'border-white/15 bg-[#0E0E12] text-zinc-200 hover:border-white/30'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {watched ? 'Watched' : 'Mark as Watched'}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleLike(movie)}
                  aria-pressed={liked}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    liked
                      ? 'border-[#E5B869]/60 bg-[#E5B869]/15 text-[#E5B869]'
                      : 'border-white/15 bg-[#0E0E12] text-zinc-200 hover:border-white/30'
                  }`}
                >
                  <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} aria-hidden="true" />
                  {liked ? 'Liked' : 'Like Movie'}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleLoved(movie)}
                  aria-pressed={loved}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    loved
                      ? 'border-rose-500/60 bg-rose-600/25 text-rose-100'
                      : 'border-white/15 bg-[#0E0E12] text-zinc-200 hover:border-rose-500/40'
                  }`}
                >
                  <Sparkles className={`h-4 w-4 ${loved ? 'text-rose-300' : ''}`} aria-hidden="true" />
                  {loved ? 'Loved' : 'Love'}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleDislike(movie.id)}
                  aria-pressed={disliked}
                  aria-label="Dislike movie"
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    disliked
                      ? 'border-red-500/60 bg-red-900/30 text-red-200'
                      : 'border-white/15 bg-[#0E0E12] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <ThumbsDown className="h-4 w-4" aria-hidden="true" />
                  {disliked ? 'Disliked' : 'Dislike'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleGetSimilarAi()}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E5B869]/40 bg-[#E5B869]/10 px-4 py-2.5 text-sm font-semibold text-[#E5B869] transition-colors hover:bg-[#E5B869]/20 whitespace-nowrap"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Get Similar Recommendations
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Details Content */}
      <div className="mx-auto max-w-[1440px] space-y-12 px-4 py-10 sm:px-8">
        {/* Where to Watch */}
        <WhereToWatch
          movieTitle={movie.title}
          country={country}
          availability={watchAvailability}
          loading={watchLoading}
          error={watchError}
          subscribedOtts={subscribedOtts}
          onChangeCountry={onChangeCountry}
          onRetry={() => reloadWatchProviders(country)}
        />

        {/* Cast */}
        {movie.cast.length > 0 && (
          <section aria-label="Cast members">
            <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA] sm:text-3xl">
              Top Cast
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {movie.cast.slice(0, 6).map((actor) => (
                <div
                  key={actor.id}
                  className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0E0E12] p-3"
                >
                  <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-[#E5B869]/10 font-editorial text-base font-normal text-[#E5B869]">
                    {isSafeImageUrl(actor.profileUrl) ? (
                      <img
                        src={actor.profileUrl}
                        alt={actor.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      actor.name
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')
                    )}
                  </div>
                  <p className="mt-3 font-display text-sm font-semibold text-[#F4F1EA] line-clamp-1">
                    {actor.name}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400 line-clamp-1">
                    {actor.character || 'Cast'}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* AI Similarity Explanations + Recommended Movies */}
        <section ref={similarSectionRef} aria-label="Recommended and Similar Movies">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA] sm:text-3xl">
                Similar &amp; Recommended Movies
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Films sharing themes, atmosphere, cast lineage, or storytelling style with {movie.title}.
              </p>
            </div>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void handleGetSimilarAi()}
              className="inline-flex items-center gap-2 self-start rounded-xl border border-[#E5B869]/40 bg-[#E5B869]/10 px-4 py-2 text-xs font-semibold text-[#E5B869] hover:bg-[#E5B869]/20 disabled:opacity-50 sm:self-auto"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {aiLoading ? 'Analyzing Similarities...' : 'Explain Similarities with AI'}
            </button>
          </div>

          {aiError && (
            <div className="mb-5 rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200">
              {aiError}
            </div>
          )}

          {movie.recommendations.length > 0 && (
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {movie.recommendations.slice(0, 6).map((rec) => {
                const exp = explanationMap.get(rec.id);
                return (
                  <div key={rec.id} className="flex flex-col">
                    <MovieCard
                      movie={rec}
                      inWatchlist={isInWatchlist(rec.id)}
                      onToggleWatchlist={onToggleWatchlist}
                      onSelect={onSelectMovie}
                    />
                    {exp && (
                      <div className="mt-2 border-l-2 border-[#E5B869]/50 pl-2.5 text-xs text-zinc-200">
                        <p className="font-semibold text-[#E5B869]">
                          {exp.sharedThemes.slice(0, 2).join(' · ')}
                        </p>
                        <p className="mt-1 leading-relaxed text-zinc-300">{exp.reason}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {movie.similar.length > 0 && (
            <div className="mt-10">
              <h3 className="mb-4 font-editorial text-2xl font-normal text-[#F4F1EA]">
                More Like This
              </h3>
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {movie.similar.slice(0, 6).map((sim) => (
                  <MovieCard
                    key={sim.id}
                    movie={sim}
                    inWatchlist={isInWatchlist(sim.id)}
                    onToggleWatchlist={onToggleWatchlist}
                    onSelect={onSelectMovie}
                  />
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
