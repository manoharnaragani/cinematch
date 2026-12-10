import { useEffect, useMemo, useState } from 'react';
import { Info, Sparkles, User } from 'lucide-react';
import type { AppPage, MovieSummary, UserPreferences } from '../types/movie';
import { MOOD_OPTIONS } from '../utils/helpers';
import {
  buildLocalProfileRecommendations,
  hasCustomProfileData,
  normalizeProfilePreferences,
} from '../utils/profile';
import { getProfileRecommendations } from '../services/tmdbService';
import { HeroSection } from '../components/HeroSection';
import { MovieCarousel } from '../components/MovieCarousel';

interface HomeProps {
  trending: MovieSummary[];
  popular: MovieSummary[];
  topRated: MovieSummary[];
  upcoming: MovieSummary[];
  nowPlaying: MovieSummary[];
  loading: boolean;
  error: string | null;
  tmdbConfigured: boolean;
  preferences: UserPreferences;
  likedMovies: MovieSummary[];
  dislikedIds: number[];
  isInWatchlist: (id: number) => boolean;
  onToggleWatchlist: (movie: MovieSummary) => void;
  onSelectMovie: (movie: MovieSummary) => void;
  onWatchTrailer: (movie: MovieSummary) => void;
  onNavigate: (page: AppPage) => void;
  onPickMood: (moodId: string) => void;
  onRetry: () => void;
}

type HomeChartTab = 'popular' | 'top_rated' | 'now_playing' | 'upcoming';

const HOME_CHART_TABS: Array<{ id: HomeChartTab; label: string; subtitle: string }> = [
  { id: 'popular', label: 'Popular', subtitle: 'Widely acclaimed crowd favorites' },
  { id: 'top_rated', label: 'Top Rated', subtitle: 'Highest-scoring cinema classics and modern masterpieces' },
  { id: 'now_playing', label: 'Recently Released', subtitle: 'Now playing in theaters and recent premieres' },
  { id: 'upcoming', label: 'Upcoming', subtitle: 'Anticipated releases arriving soon' },
];

export function Home({
  trending,
  popular,
  topRated,
  upcoming,
  nowPlaying,
  loading,
  error,
  tmdbConfigured,
  preferences,
  likedMovies,
  dislikedIds,
  isInWatchlist,
  onToggleWatchlist,
  onSelectMovie,
  onWatchTrailer,
  onNavigate,
  onPickMood,
  onRetry,
}: HomeProps) {
  const heroMovie = trending[0] || popular[0] || null;
  const normalizedPrefs = useMemo(
    () => normalizeProfilePreferences(preferences),
    [preferences]
  );
  const [profileMovies, setProfileMovies] = useState<MovieSummary[]>([]);
  const [chartTab, setChartTab] = useState<HomeChartTab>('popular');

  const profileKey = useMemo(
    () =>
      JSON.stringify({
        actors: normalizedPrefs.favoriteActors.map((a) => a.id),
        directors: normalizedPrefs.favoriteDirectors.map((d) => d.id),
        loved: normalizedPrefs.lovedMovies.map((m) => m.id),
        liked: likedMovies.map((m) => m.id),
        genres: normalizedPrefs.favoriteGenres,
        langs: normalizedPrefs.preferredLanguages,
        rating: normalizedPrefs.preferredRating,
        era: normalizedPrefs.preferredEra,
        disliked: dislikedIds,
      }),
    [normalizedPrefs, likedMovies, dislikedIds]
  );

  useEffect(() => {
    if (!hasCustomProfileData(normalizedPrefs, likedMovies)) {
      setProfileMovies([]);
      return;
    }
    let cancelled = false;
    getProfileRecommendations({
      preferences: normalizedPrefs,
      likedMovies,
      dislikedIds,
    })
      .then((res) => {
        if (!cancelled) {
          setProfileMovies(res.suggestions.map((s) => s.movie));
        }
      })
      .catch(() => {
        if (!cancelled) setProfileMovies([]);
      });
    return () => {
      cancelled = true;
    };
  }, [profileKey]);

  const personalizedMovies = useMemo(() => {
    const combined = new Map<number, MovieSummary>();
    for (const m of profileMovies) {
      if (!combined.has(m.id)) combined.set(m.id, m);
    }
    for (const list of [trending, popular, topRated, nowPlaying, upcoming]) {
      for (const m of list) {
        if (!combined.has(m.id)) combined.set(m.id, m);
      }
    }
    const localSuggestions = buildLocalProfileRecommendations(
      Array.from(combined.values()),
      normalizedPrefs,
      likedMovies,
      dislikedIds
    );

    if (profileMovies.length > 0) {
      const topLive = profileMovies.filter((m) => !dislikedIds.includes(m.id));
      const topIds = new Set(topLive.map((m) => m.id));
      const remainder = localSuggestions
        .map((s) => s.movie)
        .filter((m) => !topIds.has(m.id));
      return [...topLive, ...remainder].slice(0, 14);
    }

    return localSuggestions.map((s) => s.movie).slice(0, 14);
  }, [
    profileMovies,
    trending,
    popular,
    topRated,
    nowPlaying,
    upcoming,
    normalizedPrefs,
    likedMovies,
    dislikedIds,
  ]);

  const recommendationSubtitle = useMemo(() => {
    const hints: string[] = [];
    if (normalizedPrefs.favoriteActors.length > 0) {
      hints.push(normalizedPrefs.favoriteActors[0].name);
    }
    if (normalizedPrefs.lovedMovies.length > 0) {
      hints.push(normalizedPrefs.lovedMovies[0].title);
    }
    if (normalizedPrefs.favoriteGenres.length > 0) {
      hints.push(...normalizedPrefs.favoriteGenres.slice(0, 2));
    }
    return hints.length > 0
      ? `Curated from your profile (${hints.join(', ')})`
      : 'Curated around your selected taste preferences';
  }, [normalizedPrefs]);

  const activeChartMeta = HOME_CHART_TABS.find((t) => t.id === chartTab)!;
  const activeChartMovies =
    chartTab === 'popular'
      ? popular
      : chartTab === 'top_rated'
        ? topRated
        : chartTab === 'now_playing'
          ? nowPlaying
          : upcoming;

  return (
    <div>
      <HeroSection
        movie={heroMovie}
        onExploreRecommendations={() => onNavigate('recommendations')}
        onWatchTrailer={onWatchTrailer}
        onSelectMovie={onSelectMovie}
      />

      <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8">
        {!tmdbConfigured && !loading && (
          <div className="mb-6 flex flex-col gap-2 rounded-xl border border-[#E5B869]/25 bg-[#E5B869]/[0.06] px-4 py-3 text-sm text-zinc-200 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 sm:items-center">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#E5B869] sm:mt-0" aria-hidden="true" />
              <span>
                Showing CineMatch curated starter catalog while live catalog streaming is unavailable.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="self-start text-xs font-semibold text-[#E5B869] hover:text-[#F0C87D] whitespace-nowrap sm:self-auto"
            >
              Customize Taste Profile
            </button>
          </div>
        )}

        {error && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-sm text-red-200">
            <span>{error}</span>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500/30"
            >
              Retry
            </button>
          </div>
        )}

        {/* Borderless Mood Ribbon */}
        <section
          className="mb-3 flex flex-col gap-4 border-b border-white/[0.08] pb-6"
          aria-label="Quick Mood Discovery"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA]">
                Tonight&apos;s mood
              </h2>
              <span className="hidden text-sm text-zinc-400 sm:inline">
                Pick a vibe for instant AI picks
              </span>
            </div>

            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 transition-colors hover:text-[#E5B869] whitespace-nowrap sm:text-sm"
              >
                <User className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
                My Profile Picks
              </button>
              <button
                type="button"
                onClick={() => onNavigate('recommendations')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5B869] transition-colors hover:text-[#F0C87D] whitespace-nowrap sm:text-sm"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Open AI Engine
              </button>
            </div>
          </div>

          <div className="scrollbar-cinematic flex items-center gap-2 overflow-x-auto pb-1">
            {MOOD_OPTIONS.map((mood) => (
              <button
                key={mood.id}
                type="button"
                onClick={() => onPickMood(mood.id)}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/[0.08] bg-[#0E0E12] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-[#E5B869]/50 hover:text-[#F4F1EA] whitespace-nowrap sm:text-sm"
              >
                <span aria-hidden="true">{mood.emoji}</span>
                <span>{mood.label}</span>
              </button>
            ))}
          </div>
        </section>

        <MovieCarousel
          title={
            normalizedPrefs.displayName
              ? `Recommended For ${normalizedPrefs.displayName}`
              : 'Recommended For You'
          }
          subtitle={recommendationSubtitle}
          movies={personalizedMovies}
          loading={loading}
          isInWatchlist={isInWatchlist}
          onToggleWatchlist={onToggleWatchlist}
          onSelectMovie={onSelectMovie}
          onSeeAll={() => onNavigate('profile')}
        />

        <MovieCarousel
          title="Trending Now"
          subtitle="What audiences are watching right now"
          movies={trending}
          loading={loading}
          isInWatchlist={isInWatchlist}
          onToggleWatchlist={onToggleWatchlist}
          onSelectMovie={onSelectMovie}
          onSeeAll={() => onNavigate('trending')}
        />

        <MovieCarousel
          title="Cinema Charts"
          subtitle={activeChartMeta.subtitle}
          movies={activeChartMovies}
          loading={loading}
          tabs={HOME_CHART_TABS.map((t) => ({ id: t.id, label: t.label }))}
          activeTabId={chartTab}
          onChangeTab={(id) => setChartTab(id as HomeChartTab)}
          isInWatchlist={isInWatchlist}
          onToggleWatchlist={onToggleWatchlist}
          onSelectMovie={onSelectMovie}
          onSeeAll={() =>
            onNavigate(
              chartTab === 'now_playing' || chartTab === 'upcoming'
                ? 'trending'
                : 'discover'
            )
          }
        />
      </div>
    </div>
  );
}
