import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clapperboard,
  Film,
  Globe,
  Heart,
  Pencil,
  Plus,
  Search,
  Sparkles,
  ThumbsUp,
  Tv,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  AppPage,
  FavoritePerson,
  MovieSummary,
  OttPlatformId,
  OttPlatformInfo,
  PreferredEra,
  ProfileSuggestion,
  SupportedCountry,
  UserPreferences,
} from '../types/movie';
import {
  ERA_OPTIONS,
  LANGUAGE_OPTIONS,
  MOOD_OPTIONS,
  MOVIE_TYPE_OPTIONS,
} from '../utils/helpers';
import { OTT_PLATFORMS, SUPPORTED_COUNTRIES } from '../utils/ott';
import {
  CURATED_ACTOR_SUGGESTIONS,
  CURATED_DIRECTOR_SUGGESTIONS,
  getInitials,
  hasCustomProfileData,
  normalizeProfilePreferences,
} from '../utils/profile';
import {
  getOttProvidersDirectory,
  getProfileRecommendations,
  searchMovies,
  searchPeople,
} from '../services/tmdbService';
import { requestPreferenceAnalysis } from '../services/geminiService';
import { isSafeImageUrl } from '../utils/security';
import { MovieCard } from '../components/MovieCard';
import { MoviePoster } from '../components/MoviePoster';
import { OttLogo } from '../components/OttLogo';
import { ProfileStatsDashboard } from '../components/ProfileStatsDashboard';

const PROFILE_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Horror',
  'Romance',
  'Science Fiction',
  'Thriller',
  'Mystery',
  'Fantasy',
  'Animation',
  'Documentary',
];

type ProfileTab = 'home' | 'edit';
type SuggestionFilter = 'all' | 'people' | 'movies' | 'genres';

interface ProfileProps {
  preferences: UserPreferences;
  likedMovies: MovieSummary[];
  watchedMovies: MovieSummary[];
  watchlist: MovieSummary[];
  watchedCount: number;
  dislikedIds: number[];
  initialTab?: ProfileTab;
  isInWatchlist: (id: number) => boolean;
  onToggleWatchlist: (movie: MovieSummary) => void;
  onToggleLike: (movie: MovieSummary) => void;
  onSave: (next: UserPreferences) => void;
  onSelectMovie: (movie: MovieSummary) => void;
  onLaunchAiPrompt: (prompt: string) => void;
  onNavigate: (page: AppPage) => void;
}

export function Profile({
  preferences,
  likedMovies,
  watchedMovies,
  watchlist,
  watchedCount,
  dislikedIds,
  initialTab = 'home',
  isInWatchlist,
  onToggleWatchlist,
  onToggleLike,
  onSave,
  onSelectMovie,
  onLaunchAiPrompt,
  onNavigate,
}: ProfileProps) {
  const normalizedPrefs = useMemo(
    () => normalizeProfilePreferences(preferences),
    [preferences]
  );

  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const [draft, setDraft] = useState<Required<UserPreferences>>(normalizedPrefs);
  const [platforms, setPlatforms] = useState<OttPlatformInfo[]>(OTT_PLATFORMS);
  const [savedNotice, setSavedNotice] = useState(false);

  // Profile Home suggestions state
  const [suggestions, setSuggestions] = useState<ProfileSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [suggestionFilter, setSuggestionFilter] = useState<SuggestionFilter>('all');

  // Search inputs inside editor
  const [lovedQuery, setLovedQuery] = useState('');
  const [lovedResults, setLovedResults] = useState<MovieSummary[]>([]);
  const [lovedSearching, setLovedSearching] = useState(false);

  const [likedQuery, setLikedQuery] = useState('');
  const [likedResults, setLikedResults] = useState<MovieSummary[]>([]);
  const [likedSearching, setLikedSearching] = useState(false);

  const [actorQuery, setActorQuery] = useState('');
  const [actorResults, setActorResults] = useState<FavoritePerson[]>([]);
  const [actorSearching, setActorSearching] = useState(false);

  const [directorQuery, setDirectorQuery] = useState('');
  const [directorResults, setDirectorResults] = useState<FavoritePerson[]>([]);
  const [directorSearching, setDirectorSearching] = useState(false);

  // AI Taste analysis
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<{
    profileHeadline: string;
    tasteSummary: string;
    recommendedAngles: string[];
  } | null>(null);

  useEffect(() => {
    setDraft(normalizedPrefs);
  }, [normalizedPrefs]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Load OTT provider logos
  useEffect(() => {
    let cancelled = false;
    getOttProvidersDirectory(draft.preferredCountry)
      .then((res) => {
        if (!cancelled && res.platforms.length > 0) {
          setPlatforms(res.platforms);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [draft.preferredCountry]);

  // Fetch personalized movie suggestions for Profile Home whenever saved profile changes
  const profileFingerprint = useMemo(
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
        moods: normalizedPrefs.favoriteMoods,
        disliked: dislikedIds,
      }),
    [normalizedPrefs, likedMovies, dislikedIds]
  );

  useEffect(() => {
    let cancelled = false;
    setSuggestionsLoading(true);
    setSuggestionsError(null);

    getProfileRecommendations({
      preferences: normalizedPrefs,
      likedMovies,
      dislikedIds,
    })
      .then((res) => {
        if (!cancelled) {
          setSuggestions(res.suggestions);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSuggestionsError(
            err instanceof Error ? err.message : 'Unable to load profile suggestions.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setSuggestionsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [profileFingerprint]);

  // Debounced search for Loved Movies
  useEffect(() => {
    const q = lovedQuery.trim();
    if (!q) {
      setLovedResults([]);
      return;
    }
    let cancelled = false;
    setLovedSearching(true);
    const timer = setTimeout(() => {
      searchMovies(q)
        .then((res) => {
          if (!cancelled) setLovedResults(res.movies.slice(0, 6));
        })
        .catch(() => {
          if (!cancelled) setLovedResults([]);
        })
        .finally(() => {
          if (!cancelled) setLovedSearching(false);
        });
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [lovedQuery]);

  // Debounced search for Liked Movies
  useEffect(() => {
    const q = likedQuery.trim();
    if (!q) {
      setLikedResults([]);
      return;
    }
    let cancelled = false;
    setLikedSearching(true);
    const timer = setTimeout(() => {
      searchMovies(q)
        .then((res) => {
          if (!cancelled) setLikedResults(res.movies.slice(0, 6));
        })
        .catch(() => {
          if (!cancelled) setLikedResults([]);
        })
        .finally(() => {
          if (!cancelled) setLikedSearching(false);
        });
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [likedQuery]);

  // Debounced search for Favorite Actors
  useEffect(() => {
    const q = actorQuery.trim();
    if (!q) {
      setActorResults([]);
      return;
    }
    let cancelled = false;
    setActorSearching(true);
    const timer = setTimeout(() => {
      searchPeople(q, 'actor')
        .then((res) => {
          if (!cancelled) setActorResults(res.people.slice(0, 6));
        })
        .catch(() => {
          if (!cancelled) setActorResults([]);
        })
        .finally(() => {
          if (!cancelled) setActorSearching(false);
        });
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [actorQuery]);

  // Debounced search for Favorite Directors
  useEffect(() => {
    const q = directorQuery.trim();
    if (!q) {
      setDirectorResults([]);
      return;
    }
    let cancelled = false;
    setDirectorSearching(true);
    const timer = setTimeout(() => {
      searchPeople(q, 'director')
        .then((res) => {
          if (!cancelled) setDirectorResults(res.people.slice(0, 6));
        })
        .catch(() => {
          if (!cancelled) setDirectorResults([]);
        })
        .finally(() => {
          if (!cancelled) setDirectorSearching(false);
        });
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [directorQuery]);

  const toggleItem = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  const toggleOtt = (ottId: OttPlatformId) => {
    setDraft((d) => {
      const current = d.subscribedOtts || [];
      const exists = current.includes(ottId);
      return {
        ...d,
        subscribedOtts: exists ? current.filter((id) => id !== ottId) : [...current, ottId],
      };
    });
  };

  const addLovedMovie = (movie: MovieSummary) => {
    setDraft((d) => {
      if (d.lovedMovies.some((m) => m.id === movie.id)) return d;
      return { ...d, lovedMovies: [movie, ...d.lovedMovies] };
    });
    setLovedQuery('');
    setLovedResults([]);
  };

  const removeLovedMovie = (movieId: number) => {
    setDraft((d) => ({
      ...d,
      lovedMovies: d.lovedMovies.filter((m) => m.id !== movieId),
    }));
  };

  const addActor = (person: FavoritePerson) => {
    setDraft((d) => {
      if (d.favoriteActors.some((a) => a.id === person.id)) return d;
      return { ...d, favoriteActors: [person, ...d.favoriteActors] };
    });
    setActorQuery('');
    setActorResults([]);
  };

  const removeActor = (personId: number) => {
    setDraft((d) => ({
      ...d,
      favoriteActors: d.favoriteActors.filter((a) => a.id !== personId),
    }));
  };

  const addDirector = (person: FavoritePerson) => {
    setDraft((d) => {
      if (d.favoriteDirectors.some((dir) => dir.id === person.id)) return d;
      return { ...d, favoriteDirectors: [person, ...d.favoriteDirectors] };
    });
    setDirectorQuery('');
    setDirectorResults([]);
  };

  const removeDirector = (personId: number) => {
    setDraft((d) => ({
      ...d,
      favoriteDirectors: d.favoriteDirectors.filter((dir) => dir.id !== personId),
    }));
  };

  const handleSaveProfile = (e: React.FormEvent, goToHome = true) => {
    e.preventDefault();
    onSave(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3500);
    if (goToHome) {
      setTab('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAnalyzeTaste = async () => {
    setAnalysisLoading(true);
    setAnalysisError(null);
    try {
      const res = await requestPreferenceAnalysis({
        preferences: draft,
        likedMovies,
        watchedCount,
      });
      setAnalysis(res);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Unable to analyze preferences right now.'
      );
    } finally {
      setAnalysisLoading(false);
    }
  };

  const filteredSuggestions = useMemo(() => {
    if (suggestionFilter === 'all') return suggestions;
    if (suggestionFilter === 'people') {
      return suggestions.filter((s) =>
        s.reasons.some((r) => r.startsWith('Starring') || r.startsWith('Directed by'))
      );
    }
    if (suggestionFilter === 'movies') {
      return suggestions.filter((s) =>
        s.reasons.some(
          (r) =>
            r.startsWith('Because you') ||
            r.startsWith('Similar vibe') ||
            r.startsWith('Pairs with')
        )
      );
    }
    return suggestions.filter((s) =>
      s.reasons.some((r) => r.startsWith('Matches') || r.includes('cinema'))
    );
  }, [suggestions, suggestionFilter]);

  const profilePopulated = hasCustomProfileData(normalizedPrefs, likedMovies);
  const quickLovedPool = useMemo(() => {
    const combined = [...likedMovies, ...watchlist];
    const seen = new Set<number>();
    return combined.filter((m) => {
      if (seen.has(m.id) || draft.lovedMovies.some((lm) => lm.id === m.id)) return false;
      seen.add(m.id);
      return true;
    });
  }, [likedMovies, watchlist, draft.lovedMovies]);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-8">
      {/* Editorial Profile Header */}
      <section className="border-b border-white/[0.08] pb-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#E5B869]/40 bg-[#E5B869]/10 font-editorial text-2xl font-normal text-[#E5B869]">
              {getInitials(normalizedPrefs.displayName)}
            </div>
            <div>
              <h1 className="font-editorial text-3xl font-normal tracking-tight text-[#F4F1EA] sm:text-4xl">
                {normalizedPrefs.displayName || 'Your CineMatch Profile'}
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-zinc-400">
                {normalizedPrefs.bio ||
                  'Add your loved and liked movies, favorite actors, directors, and genres to unlock tailored picks on your profile home.'}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                <span>
                  <strong className="font-mono text-[#F4F1EA]">
                    {normalizedPrefs.lovedMovies.length}
                  </strong>{' '}
                  Loved
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>
                  <strong className="font-mono text-[#F4F1EA]">{likedMovies.length}</strong> Liked
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>
                  <strong className="font-mono text-[#F4F1EA]">
                    {normalizedPrefs.favoriteActors.length}
                  </strong>{' '}
                  Actors
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>
                  <strong className="font-mono text-[#F4F1EA]">
                    {normalizedPrefs.favoriteDirectors.length}
                  </strong>{' '}
                  Directors
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>
                  <strong className="font-mono text-[#F4F1EA]">
                    {normalizedPrefs.favoriteGenres.length}
                  </strong>{' '}
                  Genres
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>
                  <strong className="font-mono text-[#F4F1EA]">{watchlist.length}</strong> Watchlist
                </span>
              </div>
            </div>
          </div>

          <div
            className="grid w-full grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#0E0E12] p-1 sm:inline-flex sm:w-auto sm:items-center"
            role="tablist"
            aria-label="Profile views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'home'}
              onClick={() => setTab('home')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:px-4 sm:text-sm ${
                tab === 'home'
                  ? 'bg-[#E5B869] text-[#08080B]'
                  : 'text-zinc-400 hover:text-[#F4F1EA]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              Profile Home
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'edit'}
              onClick={() => setTab('edit')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:px-4 sm:text-sm ${
                tab === 'edit'
                  ? 'bg-[#E5B869] text-[#08080B]'
                  : 'text-zinc-400 hover:text-[#F4F1EA]'
              }`}
            >
              <Pencil className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              Edit Profile
            </button>
          </div>
        </div>
      </section>

      {savedNotice && (
        <div className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">
          <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>
            Profile saved! Your Profile Home suggestions and Home feed have been updated.
          </span>
        </div>
      )}

      {/* Dynamic Summary Stats Dashboard */}
      <ProfileStatsDashboard
        watchedMovies={watchedMovies}
        likedMovies={likedMovies}
        favoriteActors={tab === 'edit' ? draft.favoriteActors : normalizedPrefs.favoriteActors}
      />

      {/* TAB 1: PROFILE HOME */}
      {tab === 'home' && (
        <div className="mt-8 space-y-10">
          {!profilePopulated && (
            <div className="flex flex-col gap-4 rounded-2xl border border-[#E5B869]/30 bg-[#E5B869]/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-editorial text-xl font-normal text-[#F4F1EA]">
                  Tell CineMatch what you love
                </h2>
                <p className="mt-1 text-sm text-zinc-300">
                  Add your favorite actors, loved movies, liked films, and genres so your Profile Home can curate tailored picks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('edit')}
                className="inline-flex items-center gap-2 self-start rounded-xl bg-[#E5B869] px-5 py-2.5 text-sm font-semibold text-[#08080B] transition-colors hover:bg-[#F0C87D] whitespace-nowrap sm:self-auto"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Fill Your Profile
              </button>
            </div>
          )}

          {/* Unified Hairline-Divided Taste Strip */}
          <section
            className="grid grid-cols-1 divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0E0E12] lg:grid-cols-3 lg:divide-x lg:divide-y-0"
            aria-label="Profile taste snapshot"
          >
            {/* Favorite Cast & Directors */}
            <div className="p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-zinc-400">
                  <Users className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
                  Cast &amp; Directors
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('edit')}
                  className="text-xs font-medium text-[#E5B869] hover:text-[#F0C87D]"
                >
                  Edit
                </button>
              </div>

              {normalizedPrefs.favoriteActors.length === 0 &&
              normalizedPrefs.favoriteDirectors.length === 0 ? (
                <p className="mt-3 text-xs leading-relaxed text-zinc-400">
                  Add actors like Cillian Murphy or directors like Christopher Nolan to see their films prioritized.
                </p>
              ) : (
                <div className="mt-3.5 flex flex-wrap gap-2">
                  {normalizedPrefs.favoriteActors.map((actor) => (
                    <div
                      key={actor.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#08080B] px-2.5 py-1 text-xs text-zinc-200"
                    >
                      {isSafeImageUrl(actor.profileUrl) ? (
                        <img
                          src={actor.profileUrl}
                          alt={actor.name}
                          referrerPolicy="no-referrer"
                          className="h-4 w-4 rounded-full object-cover"
                        />
                      ) : (
                        <User className="h-3 w-3 text-[#E5B869]" aria-hidden="true" />
                      )}
                      <span>{actor.name}</span>
                    </div>
                  ))}
                  {normalizedPrefs.favoriteDirectors.map((dir) => (
                    <div
                      key={dir.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#08080B] px-2.5 py-1 text-xs text-zinc-200"
                    >
                      <Clapperboard className="h-3 w-3 text-[#E5B869]" aria-hidden="true" />
                      <span>{dir.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Loved & Liked Movies */}
            <div className="p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-zinc-400">
                  <Heart className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                  Loved &amp; Liked
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('edit')}
                  className="text-xs font-medium text-[#E5B869] hover:text-[#F0C87D]"
                >
                  Manage
                </button>
              </div>

              {normalizedPrefs.lovedMovies.length === 0 && likedMovies.length === 0 ? (
                <p className="mt-3 text-xs leading-relaxed text-zinc-400">
                  Add your all-time loved movies or like films as you browse to get closer recommendations.
                </p>
              ) : (
                <div className="mt-3.5 space-y-2.5">
                  {normalizedPrefs.lovedMovies.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {normalizedPrefs.lovedMovies.slice(0, 6).map((m) => (
                        <button
                          key={`loved-${m.id}`}
                          type="button"
                          onClick={() => onSelectMovie(m)}
                          title={m.title}
                          className="relative h-16 w-11 shrink-0 overflow-hidden rounded-lg border border-rose-500/35 bg-[#08080B]"
                        >
                          <MoviePoster
                            src={m.posterUrl}
                            title={m.title}
                            year={m.releaseYear}
                            genres={m.genres}
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  {likedMovies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {likedMovies.slice(0, 5).map((m) => (
                        <button
                          key={`liked-${m.id}`}
                          type="button"
                          onClick={() => onSelectMovie(m)}
                          className="rounded-lg border border-white/[0.08] bg-[#08080B] px-2.5 py-1 text-xs text-zinc-200 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]"
                        >
                          {m.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Genres, Vibe & OTTs */}
            <div className="p-5">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.14em] text-zinc-400">
                  <Film className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
                  Genres, Vibe &amp; OTTs
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('edit')}
                  className="text-xs font-medium text-[#E5B869] hover:text-[#F0C87D]"
                >
                  Edit
                </button>
              </div>

              <div className="mt-3.5 space-y-1.5 text-xs">
                <div>
                  <span className="text-zinc-500">Genres: </span>
                  <span className="text-zinc-200">
                    {normalizedPrefs.favoriteGenres.join(', ') || 'Any'}
                  </span>
                </div>
                {normalizedPrefs.favoriteMoods.length > 0 && (
                  <div>
                    <span className="text-zinc-500">Moods: </span>
                    <span className="text-zinc-200">
                      {normalizedPrefs.favoriteMoods
                        .map((id) => MOOD_OPTIONS.find((m) => m.id === id)?.label || id)
                        .join(', ')}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-zinc-500">Languages: </span>
                  <span className="text-zinc-200">
                    {normalizedPrefs.preferredLanguages
                      .map(
                        (code) =>
                          LANGUAGE_OPTIONS.find((l) => l.code === code)?.label ||
                          code.toUpperCase()
                      )
                      .join(', ') || 'Any'}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500">Quality &amp; Region: </span>
                  <span className="font-mono text-zinc-200">
                    {normalizedPrefs.preferredRating}+ ·{' '}
                    {ERA_OPTIONS.find((e) => e.id === normalizedPrefs.preferredEra)?.label ||
                      'Any Era'}{' '}
                    · {normalizedPrefs.preferredCountry}
                    {normalizedPrefs.subscribedOtts.length > 0
                      ? ` (${normalizedPrefs.subscribedOtts.length} OTTs)`
                      : ''}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Profile Home Personalized Movie Suggestions */}
          <section aria-label="Suggested movies on your profile home">
            <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-editorial text-2xl font-normal tracking-tight text-[#F4F1EA] sm:text-3xl">
                  {normalizedPrefs.displayName
                    ? `Suggested for ${normalizedPrefs.displayName}`
                    : 'Suggested Movies on Your Profile'}
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Personalized picks matched from your loved &amp; liked movies, favorite actors, directors, and genres.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  const actorNames = normalizedPrefs.favoriteActors
                    .map((a) => a.name)
                    .slice(0, 2)
                    .join(' or ');
                  const lovedTitles = normalizedPrefs.lovedMovies
                    .map((m) => m.title)
                    .slice(0, 2)
                    .join(' and ');
                  const prompt = [
                    'Recommend movies tailored to my CineMatch profile',
                    actorNames ? `featuring ${actorNames}` : '',
                    lovedTitles ? `similar in spirit to ${lovedTitles}` : '',
                    normalizedPrefs.favoriteGenres.length > 0
                      ? `in ${normalizedPrefs.favoriteGenres.slice(0, 3).join(', ')}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  onLaunchAiPrompt(`${prompt}.`);
                  onNavigate('recommendations');
                }}
                className="inline-flex items-center gap-2 self-start rounded-xl border border-[#E5B869]/40 bg-[#E5B869]/10 px-4 py-2 text-xs font-semibold text-[#E5B869] transition-colors hover:bg-[#E5B869]/20 whitespace-nowrap sm:self-auto"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Ask AI From My Profile
              </button>
            </div>

            {/* Underline Filter Tabs */}
            <div className="mb-6 flex flex-wrap gap-5 border-b border-white/[0.08]">
              {[
                { id: 'all', label: 'All Profile Picks' },
                { id: 'people', label: 'Favorite Actors & Directors' },
                { id: 'movies', label: 'Similar to Loved & Liked' },
                { id: 'genres', label: 'Genre & Language Matches' },
              ].map((chip) => {
                const active = suggestionFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setSuggestionFilter(chip.id as SuggestionFilter)}
                    className={`relative pb-2.5 text-xs font-medium transition-colors whitespace-nowrap sm:text-sm ${
                      active ? 'text-[#E5B869]' : 'text-zinc-400 hover:text-[#F4F1EA]'
                    }`}
                  >
                    {chip.label}
                    {active && (
                      <span
                        className="absolute inset-x-0 -bottom-px h-[2px] bg-[#E5B869]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {suggestionsError && (
              <div className="mb-6 rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200">
                {suggestionsError}
              </div>
            )}

            {suggestionsLoading ? (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="animate-pulse">
                    <div className="aspect-[2/3] w-full rounded-xl bg-white/5" />
                    <div className="mt-2.5 h-4 w-3/4 rounded bg-white/10" />
                    <div className="mt-1.5 h-3 w-1/2 rounded bg-white/5" />
                  </div>
                ))}
              </div>
            ) : filteredSuggestions.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-8 text-center">
                <p className="font-editorial text-xl font-normal text-[#F4F1EA]">
                  No matches in this filter yet
                </p>
                <p className="mt-1 text-sm text-zinc-400">
                  {suggestionFilter === 'people'
                    ? 'Add favorite actors or directors in Edit Profile to unlock cast and director recommendations.'
                    : suggestionFilter === 'movies'
                      ? 'Add loved or liked movies in Edit Profile to see similar movie recommendations.'
                      : 'Switch filter or adjust your profile preferences.'}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    suggestionFilter === 'all' ? setTab('edit') : setSuggestionFilter('all')
                  }
                  className="mt-4 rounded-xl bg-[#E5B869] px-4 py-2 text-xs font-semibold text-[#08080B] hover:bg-[#F0C87D]"
                >
                  {suggestionFilter === 'all' ? 'Edit Profile' : 'Show All Picks'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {filteredSuggestions.map(({ movie, reasons }) => (
                  <div key={movie.id} className="flex flex-col">
                    <MovieCard
                      movie={movie}
                      inWatchlist={isInWatchlist(movie.id)}
                      onToggleWatchlist={onToggleWatchlist}
                      onSelect={onSelectMovie}
                    />
                    {reasons.length > 0 && (
                      <p className="mt-1.5 px-0.5 text-[11px] leading-snug text-[#E5B869]/90 line-clamp-2">
                        {reasons[0]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: STREAMLINED EDIT PROFILE */}
      {tab === 'edit' && (
        <form onSubmit={(e) => handleSaveProfile(e, true)} className="mt-8 max-w-5xl space-y-10">
          {/* Identity & Moods */}
          <section className="border-b border-white/[0.08] pb-8">
            <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA]">
              Profile Identity &amp; Moods
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Personalize your display name, cinema bio, and favorite viewing moods.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-display-name"
                  className="block text-xs font-medium text-zinc-300"
                >
                  Display Name
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  maxLength={50}
                  value={draft.displayName}
                  onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))}
                  placeholder="e.g. Aarav, Maya, Cinema Buff"
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-[#0E0E12] px-3.5 text-sm text-[#F4F1EA] placeholder:text-zinc-500 focus:border-[#E5B869]/60 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="profile-bio" className="block text-xs font-medium text-zinc-300">
                  Cinema Bio / Taste Note
                </label>
                <input
                  id="profile-bio"
                  type="text"
                  maxLength={140}
                  value={draft.bio}
                  onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                  placeholder="e.g. Big fan of slow-burn sci-fi, neo-noir & Tamil thrillers"
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-[#0E0E12] px-3.5 text-sm text-[#F4F1EA] placeholder:text-zinc-500 focus:border-[#E5B869]/60 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-5">
              <p className="text-xs font-medium text-zinc-300">Favorite Moods</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {MOOD_OPTIONS.map((mood) => {
                  const selected = draft.favoriteMoods.includes(mood.id);
                  return (
                    <button
                      key={mood.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          favoriteMoods: toggleItem(d.favoriteMoods, mood.id),
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-[#E5B869] bg-[#E5B869]/15 text-[#F4F1EA]'
                          : 'border-white/[0.08] bg-[#0E0E12] text-zinc-300 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]'
                      }`}
                    >
                      <span aria-hidden="true">{mood.emoji}</span>
                      <span>{mood.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Loved Movies & Liked Movies */}
          <div className="grid grid-cols-1 gap-8 border-b border-white/[0.08] pb-8 lg:grid-cols-2">
            {/* Loved Movies */}
            <section>
              <h2 className="flex items-center gap-2 font-editorial text-2xl font-normal text-[#F4F1EA]">
                <Heart className="h-4 w-4 text-rose-400" aria-hidden="true" />
                Loved Movies
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                All-time favorites that anchor your taste suggestions.
              </p>

              <div className="relative mt-4">
                <Search
                  className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Search movies to add to loved movies"
                  value={lovedQuery}
                  onChange={(e) => setLovedQuery(e.target.value)}
                  placeholder="Search a movie you love (e.g. Interstellar, RRR)..."
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#0E0E12] pl-10 pr-4 text-sm text-[#F4F1EA] placeholder:text-zinc-500 focus:border-[#E5B869]/60 focus:outline-none"
                />
                {lovedSearching && (
                  <span className="mt-1.5 block text-xs text-zinc-400">Searching movies...</span>
                )}

                {lovedResults.length > 0 && (
                  <div className="mt-2 max-h-60 overflow-y-auto rounded-xl border border-white/15 bg-[#0B0B10] p-1.5">
                    {lovedResults.map((movie) => {
                      const already = draft.lovedMovies.some((m) => m.id === movie.id);
                      return (
                        <button
                          key={movie.id}
                          type="button"
                          disabled={already}
                          onClick={() => addLovedMovie(movie)}
                          className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-white/5 disabled:opacity-50"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[#F4F1EA] truncate">{movie.title}</p>
                            <p className="text-xs text-zinc-400">
                              {movie.releaseYear} · {movie.genres.slice(0, 2).join(', ')}
                            </p>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#E5B869]">
                            {already ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Added
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                Love
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {quickLovedPool.length > 0 && (
                <div className="mt-3">
                  <p className="text-[11px] font-medium text-zinc-400">
                    Quick add from Watchlist &amp; Liked:
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {quickLovedPool.slice(0, 5).map((m) => (
                      <button
                        key={`quick-love-${m.id}`}
                        type="button"
                        onClick={() => addLovedMovie(m)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0E0E12] px-2.5 py-1 text-xs text-zinc-300 hover:border-rose-500/40 hover:text-[#F4F1EA]"
                      >
                        <Plus className="h-3 w-3 text-rose-400" aria-hidden="true" />
                        {m.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                {draft.lovedMovies.length === 0 ? (
                  <p className="text-xs text-zinc-500">No loved movies selected yet.</p>
                ) : (
                  draft.lovedMovies.map((movie) => (
                    <span
                      key={movie.id}
                      className="inline-flex items-center gap-2 rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-1.5 text-xs font-medium text-rose-100"
                    >
                      <span>
                        {movie.title} ({movie.releaseYear})
                      </span>
                      <button
                        type="button"
                        onClick={() => removeLovedMovie(movie.id)}
                        aria-label={`Remove ${movie.title} from loved movies`}
                        className="text-rose-300 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </section>

            {/* Liked Movies */}
            <section>
              <h2 className="flex items-center gap-2 font-editorial text-2xl font-normal text-[#F4F1EA]">
                <ThumbsUp className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
                Liked Movies
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Films you enjoyed recently that shape your Profile Home and stats.
              </p>

              <div className="relative mt-4">
                <Search
                  className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Search movies to add to liked movies"
                  value={likedQuery}
                  onChange={(e) => setLikedQuery(e.target.value)}
                  placeholder="Search a movie you liked..."
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#0E0E12] pl-10 pr-4 text-sm text-[#F4F1EA] placeholder:text-zinc-500 focus:border-[#E5B869]/60 focus:outline-none"
                />
                {likedSearching && (
                  <span className="mt-1.5 block text-xs text-zinc-400">Searching movies...</span>
                )}

                {likedResults.length > 0 && (
                  <div className="mt-2 max-h-60 overflow-y-auto rounded-xl border border-white/15 bg-[#0B0B10] p-1.5">
                    {likedResults.map((movie) => {
                      const already = likedMovies.some((m) => m.id === movie.id);
                      return (
                        <button
                          key={movie.id}
                          type="button"
                          onClick={() => {
                            if (!already) onToggleLike(movie);
                            setLikedQuery('');
                            setLikedResults([]);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-white/5"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[#F4F1EA] truncate">{movie.title}</p>
                            <p className="text-xs text-zinc-400">
                              {movie.releaseYear} · {movie.genres.slice(0, 2).join(', ')}
                            </p>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#E5B869]">
                            {already ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Liked
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                Like
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {likedMovies.length === 0 ? (
                  <p className="text-xs text-zinc-500">No liked movies added yet.</p>
                ) : (
                  likedMovies.map((movie) => (
                    <span
                      key={movie.id}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#E5B869]/35 bg-[#E5B869]/10 px-3 py-1.5 text-xs font-medium text-[#F4F1EA]"
                    >
                      <span>
                        {movie.title} ({movie.releaseYear})
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleLike(movie)}
                        aria-label={`Remove ${movie.title} from liked movies`}
                        className="text-[#E5B869] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Favorite Actors & Favorite Directors */}
          <div className="grid grid-cols-1 gap-8 border-b border-white/[0.08] pb-8 lg:grid-cols-2">
            {/* Favorite Actors */}
            <section>
              <h2 className="flex items-center gap-2 font-editorial text-2xl font-normal text-[#F4F1EA]">
                <Users className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
                Favorite Actors
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Search actors or pick quick favorites.
              </p>

              <div className="relative mt-4">
                <Search
                  className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Search favorite actors"
                  value={actorQuery}
                  onChange={(e) => setActorQuery(e.target.value)}
                  placeholder="Search actor (e.g. Leonardo DiCaprio, Cillian Murphy)..."
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#0E0E12] pl-10 pr-4 text-sm text-[#F4F1EA] placeholder:text-zinc-500 focus:border-[#E5B869]/60 focus:outline-none"
                />
                {actorSearching && (
                  <span className="mt-1.5 block text-xs text-zinc-400">Searching actors...</span>
                )}

                {actorResults.length > 0 && (
                  <div className="mt-2 max-h-60 overflow-y-auto rounded-xl border border-white/15 bg-[#0B0B10] p-1.5">
                    {actorResults.map((person) => {
                      const already = draft.favoriteActors.some((a) => a.id === person.id);
                      return (
                        <button
                          key={person.id}
                          type="button"
                          disabled={already}
                          onClick={() => addActor(person)}
                          className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-white/5 disabled:opacity-50"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {isSafeImageUrl(person.profileUrl) ? (
                              <img
                                src={person.profileUrl}
                                alt={person.name}
                                referrerPolicy="no-referrer"
                                className="h-8 w-8 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E5B869]/15 text-xs font-semibold text-[#E5B869]">
                                {getInitials(person.name)}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="font-medium text-[#F4F1EA] truncate">{person.name}</p>
                              {person.knownForTitles && person.knownForTitles.length > 0 && (
                                <p className="text-xs text-zinc-400 truncate">
                                  Known for: {person.knownForTitles.join(', ')}
                                </p>
                              )}
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#E5B869]">
                            {already ? 'Added' : 'Add'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-3">
                <p className="text-[11px] font-medium text-zinc-400">Popular actors:</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CURATED_ACTOR_SUGGESTIONS.filter(
                    (a) => !draft.favoriteActors.some((sel) => sel.id === a.id)
                  )
                    .slice(0, 6)
                    .map((actor) => (
                      <button
                        key={actor.id}
                        type="button"
                        onClick={() => addActor(actor)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0E0E12] px-2.5 py-1 text-xs text-zinc-300 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]"
                      >
                        <Plus className="h-3 w-3 text-[#E5B869]" aria-hidden="true" />
                        {actor.name}
                      </button>
                    ))}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {draft.favoriteActors.length === 0 ? (
                  <p className="text-xs text-zinc-500">No favorite actors selected yet.</p>
                ) : (
                  draft.favoriteActors.map((actor) => (
                    <span
                      key={actor.id}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#E5B869]/35 bg-[#E5B869]/10 px-3 py-1.5 text-xs font-medium text-[#F4F1EA]"
                    >
                      <span>{actor.name}</span>
                      <button
                        type="button"
                        onClick={() => removeActor(actor.id)}
                        aria-label={`Remove ${actor.name}`}
                        className="text-[#E5B869] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </section>

            {/* Favorite Directors */}
            <section>
              <h2 className="flex items-center gap-2 font-editorial text-2xl font-normal text-[#F4F1EA]">
                <Clapperboard className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
                Favorite Directors
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Follow filmmakers whose style resonates with you.
              </p>

              <div className="relative mt-4">
                <Search
                  className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-zinc-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Search favorite directors"
                  value={directorQuery}
                  onChange={(e) => setDirectorQuery(e.target.value)}
                  placeholder="Search director (e.g. Christopher Nolan, Denis Villeneuve)..."
                  className="h-11 w-full rounded-xl border border-white/10 bg-[#0E0E12] pl-10 pr-4 text-sm text-[#F4F1EA] placeholder:text-zinc-500 focus:border-[#E5B869]/60 focus:outline-none"
                />
                {directorSearching && (
                  <span className="mt-1.5 block text-xs text-zinc-400">Searching directors...</span>
                )}

                {directorResults.length > 0 && (
                  <div className="mt-2 max-h-60 overflow-y-auto rounded-xl border border-white/15 bg-[#0B0B10] p-1.5">
                    {directorResults.map((person) => {
                      const already = draft.favoriteDirectors.some((d) => d.id === person.id);
                      return (
                        <button
                          key={person.id}
                          type="button"
                          disabled={already}
                          onClick={() => addDirector(person)}
                          className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-white/5 disabled:opacity-50"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[#F4F1EA] truncate">{person.name}</p>
                            {person.knownForTitles && person.knownForTitles.length > 0 && (
                              <p className="text-xs text-zinc-400 truncate">
                                Known for: {person.knownForTitles.join(', ')}
                              </p>
                            )}
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#E5B869]">
                            {already ? 'Added' : 'Add'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-3">
                <p className="text-[11px] font-medium text-zinc-400">Featured directors:</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CURATED_DIRECTOR_SUGGESTIONS.filter(
                    (d) => !draft.favoriteDirectors.some((sel) => sel.id === d.id)
                  )
                    .slice(0, 6)
                    .map((dir) => (
                      <button
                        key={dir.id}
                        type="button"
                        onClick={() => addDirector(dir)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0E0E12] px-2.5 py-1 text-xs text-zinc-300 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]"
                      >
                        <Plus className="h-3 w-3 text-[#E5B869]" aria-hidden="true" />
                        {dir.name}
                      </button>
                    ))}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {draft.favoriteDirectors.length === 0 ? (
                  <p className="text-xs text-zinc-500">No favorite directors selected yet.</p>
                ) : (
                  draft.favoriteDirectors.map((dir) => (
                    <span
                      key={dir.id}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#E5B869]/35 bg-[#E5B869]/10 px-3 py-1.5 text-xs font-medium text-[#F4F1EA]"
                    >
                      <span>{dir.name}</span>
                      <button
                        type="button"
                        onClick={() => removeDirector(dir.id)}
                        aria-label={`Remove ${dir.name}`}
                        className="text-[#E5B869] hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Genres, Languages & Formats */}
          <div className="space-y-7 border-b border-white/[0.08] pb-8">
            <section>
              <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA]">
                Favorite Genres
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {PROFILE_GENRES.map((genre) => {
                  const selected = draft.favoriteGenres.includes(genre);
                  return (
                    <button
                      key={genre}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          favoriteGenres: toggleItem(d.favoriteGenres, genre),
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm ${
                        selected
                          ? 'border-[#E5B869] bg-[#E5B869]/15 text-[#F4F1EA]'
                          : 'border-white/[0.08] bg-[#0E0E12] text-zinc-300 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />}
                      {genre}
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA]">
                Preferred Languages
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {LANGUAGE_OPTIONS.map((lang) => {
                  const selected = draft.preferredLanguages.includes(lang.code);
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          preferredLanguages: toggleItem(d.preferredLanguages, lang.code),
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm ${
                        selected
                          ? 'border-[#E5B869] bg-[#E5B869]/15 text-[#F4F1EA]'
                          : 'border-white/[0.08] bg-[#0E0E12] text-zinc-300 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />}
                      {lang.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA]">
                Preferred Movie Types
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {MOVIE_TYPE_OPTIONS.map((type) => {
                  const selected = draft.preferredMovieTypes.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          preferredMovieTypes: toggleItem(d.preferredMovieTypes, type),
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm ${
                        selected
                          ? 'border-[#E5B869] bg-[#E5B869]/15 text-[#F4F1EA]'
                          : 'border-white/[0.08] bg-[#0E0E12] text-zinc-300 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />}
                      {type}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Preferred Rating & Era */}
          <div className="grid grid-cols-1 gap-8 border-b border-white/[0.08] pb-8 md:grid-cols-2">
            <section>
              <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA]">
                Preferred Rating
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {[
                  { value: 0, label: 'Any rating' },
                  { value: 6, label: '6+ Good' },
                  { value: 7, label: '7+ Acclaimed' },
                  { value: 8, label: '8+ Masterpieces' },
                ].map((opt) => {
                  const selected = draft.preferredRating === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setDraft((d) => ({ ...d, preferredRating: opt.value }))}
                      className={`rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                        selected
                          ? 'border-[#E5B869] bg-[#E5B869]/15 text-[#F4F1EA]'
                          : 'border-white/[0.08] bg-[#0E0E12] text-zinc-300 hover:border-[#E5B869]/40'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA]">
                Preferred Movie Era
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {ERA_OPTIONS.map((era) => {
                  const selected = draft.preferredEra === era.id;
                  return (
                    <button
                      key={era.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setDraft((d) => ({ ...d, preferredEra: era.id as PreferredEra }))
                      }
                      className={`rounded-xl border px-4 py-2.5 text-left transition-colors ${
                        selected
                          ? 'border-[#E5B869] bg-[#E5B869]/15 text-[#F4F1EA]'
                          : 'border-white/[0.08] bg-[#0E0E12] text-zinc-300 hover:border-[#E5B869]/40'
                      }`}
                    >
                      <span className="block text-sm font-semibold">{era.label}</span>
                      <span className="block text-xs text-zinc-400">{era.sublabel}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Streaming Region & My OTT Subscriptions */}
          <section>
            <div className="flex flex-col gap-4 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 font-editorial text-2xl font-normal text-[#F4F1EA]">
                  <Tv className="h-5 w-5 text-[#E5B869]" aria-hidden="true" />
                  My OTT Subscriptions
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Select your active streaming platforms and region to prioritize verified availability.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
                <label
                  htmlFor="profile-country-select"
                  className="text-xs font-medium text-zinc-300 whitespace-nowrap"
                >
                  Region
                </label>
                <select
                  id="profile-country-select"
                  value={draft.preferredCountry}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      preferredCountry: e.target.value as SupportedCountry,
                    }))
                  }
                  className="h-10 rounded-lg border border-white/10 bg-[#0E0E12] px-3 text-sm text-[#F4F1EA] focus:border-[#E5B869]/60 focus:outline-none"
                >
                  {SUPPORTED_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-1 flex items-center justify-between text-xs text-zinc-400">
              <span>
                {draft.subscribedOtts.length === 0
                  ? 'No OTT subscriptions selected yet'
                  : `${draft.subscribedOtts.length} platform${
                      draft.subscribedOtts.length === 1 ? '' : 's'
                    } selected`}
              </span>
              {draft.subscribedOtts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, subscribedOtts: [] }))}
                  className="text-[#E5B869] hover:text-[#F0C87D]"
                >
                  Clear selections
                </button>
              )}
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {platforms.map((platform) => {
                const selected = draft.subscribedOtts.includes(platform.id);
                return (
                  <button
                    key={platform.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleOtt(platform.id)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-[#E5B869] bg-[#E5B869]/12 text-[#F4F1EA]'
                        : 'border-white/[0.08] bg-[#0E0E12] text-zinc-300 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <OttLogo
                        logoUrl={platform.logoUrl}
                        name={platform.name}
                        canonicalId={platform.id}
                        size="md"
                      />
                      <span className="font-display text-sm font-semibold truncate">
                        {platform.name}
                      </span>
                    </div>
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                        selected
                          ? 'border-[#E5B869] bg-[#E5B869] text-[#08080B]'
                          : 'border-white/15 bg-transparent text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Save Actions */}
          <div className="flex flex-wrap items-center gap-3 border-t border-white/[0.08] pt-6">
            <button
              type="submit"
              className="rounded-xl bg-[#E5B869] px-6 py-3 text-sm font-semibold text-[#08080B] transition-colors hover:bg-[#F0C87D] whitespace-nowrap"
            >
              Save Profile &amp; View Suggestions
            </button>

            {draft.subscribedOtts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSave(draft);
                  onLaunchAiPrompt('Recommend movies available on my subscribed OTT platforms.');
                  onNavigate('recommendations');
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-[#E5B869]/40 bg-[#E5B869]/10 px-5 py-3 text-sm font-semibold text-[#E5B869] transition-colors hover:bg-[#E5B869]/20 whitespace-nowrap"
              >
                <Tv className="h-4 w-4" aria-hidden="true" />
                Find Movies on My OTTs
              </button>
            )}

            <button
              type="button"
              disabled={analysisLoading}
              onClick={() => void handleAnalyzeTaste()}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#0E0E12] px-5 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:border-[#E5B869]/50 hover:text-[#F4F1EA] disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
              {analysisLoading ? 'Analyzing Taste...' : 'Analyze My Taste with AI'}
            </button>
          </div>
        </form>
      )}

      {analysisError && (
        <div className="mt-6 rounded-xl border border-red-500/30 bg-red-950/30 p-4 text-sm text-red-200">
          {analysisError}
        </div>
      )}

      {analysis && (
        <section
          className="mt-8 rounded-2xl border border-[#E5B869]/30 bg-[#0E0E12] p-6"
          aria-label="AI Taste Analysis"
        >
          <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA]">
            {analysis.profileHeadline}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">{analysis.tasteSummary}</p>
          <div className="mt-4">
            <p className="text-xs font-medium text-zinc-400">Explore these tailored directions:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {analysis.recommendedAngles.map((angle) => (
                <button
                  key={angle}
                  type="button"
                  onClick={() => {
                    onLaunchAiPrompt(angle);
                    onNavigate('recommendations');
                  }}
                  className="rounded-lg border border-[#E5B869]/30 bg-[#E5B869]/10 px-3.5 py-2 text-xs font-medium text-[#E5B869] transition-colors hover:bg-[#E5B869]/20"
                >
                  {angle} →
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
