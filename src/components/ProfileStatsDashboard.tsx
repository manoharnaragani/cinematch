import { useMemo } from 'react';
import { CheckCircle2, Compass, Users } from 'lucide-react';
import type { FavoritePerson, MovieSummary } from '../types/movie';
import { computeProfileSummaryStats } from '../utils/profile';

interface ProfileStatsDashboardProps {
  watchedMovies: MovieSummary[];
  likedMovies: MovieSummary[];
  favoriteActors: FavoritePerson[];
}

export function ProfileStatsDashboard({
  watchedMovies,
  likedMovies,
  favoriteActors,
}: ProfileStatsDashboardProps) {
  const stats = useMemo(
    () =>
      computeProfileSummaryStats({
        watchedMovies,
        likedMovies,
        favoriteActors,
      }),
    [watchedMovies, likedMovies, favoriteActors]
  );

  const genrePreview =
    stats.exploredGenreNames.length > 0
      ? stats.exploredGenreNames.slice(0, 3).join(', ') +
        (stats.exploredGenreNames.length > 3
          ? ` +${stats.exploredGenreNames.length - 3} more`
          : '')
      : 'Watch or like movies to track genres';

  const actorPreview =
    stats.favoriteActorNames.length > 0
      ? stats.favoriteActorNames.slice(0, 2).join(', ') +
        (stats.favoriteActorNames.length > 2
          ? ` +${stats.favoriteActorNames.length - 2} more`
          : '')
      : 'Add actors or watch/like recurring cast';

  return (
    <section
      data-testid="profile-stats-dashboard"
      className="mt-6 grid grid-cols-1 divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E0E12] sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      aria-label="Profile summary stats"
    >
      {/* Movies Watched */}
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-zinc-400">
              Movies Watched
            </p>
            <p
              data-testid="stat-movies-watched"
              className="mt-2 font-editorial text-4xl font-normal tracking-tight tabular-nums text-[#F4F1EA]"
            >
              {stats.moviesWatched}
            </p>
          </div>
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400/90" aria-hidden="true" />
        </div>
        <p className="mt-3 text-xs text-zinc-400 line-clamp-1">
          {stats.uniqueTrackedCount > 0
            ? `${stats.likedCount} liked · ${stats.uniqueTrackedCount} total watched & liked`
            : 'Mark films as watched on Movie Details'}
        </p>
      </div>

      {/* Genres Explored */}
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-zinc-400">
              Genres Explored
            </p>
            <p
              data-testid="stat-genres-explored"
              className="mt-2 font-editorial text-4xl font-normal tracking-tight tabular-nums text-[#F4F1EA]"
            >
              {stats.genresExplored}
            </p>
          </div>
          <Compass className="h-5 w-5 shrink-0 text-[#E5B869]" aria-hidden="true" />
        </div>
        <p
          className="mt-3 text-xs text-zinc-400 line-clamp-1"
          title={stats.exploredGenreNames.join(', ')}
        >
          {genrePreview}
        </p>
      </div>

      {/* Favorite Actor Count */}
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-zinc-400">
              Favorite Actor Count
            </p>
            <p
              data-testid="stat-favorite-actor-count"
              className="mt-2 font-editorial text-4xl font-normal tracking-tight tabular-nums text-[#F4F1EA]"
            >
              {stats.favoriteActorCount}
            </p>
          </div>
          <Users className="h-5 w-5 shrink-0 text-[#E5B869]" aria-hidden="true" />
        </div>
        <p
          className="mt-3 text-xs text-zinc-400 line-clamp-1"
          title={stats.favoriteActorNames.join(', ')}
        >
          {actorPreview}
        </p>
      </div>
    </section>
  );
}
