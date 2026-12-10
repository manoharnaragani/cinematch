import { Globe, RotateCcw } from 'lucide-react';
import type {
  DiscoverFilters,
  OttPlatformId,
  OttPlatformInfo,
  SupportedCountry,
} from '../types/movie';
import { LANGUAGE_OPTIONS, TMDB_GENRES } from '../utils/helpers';
import { OTT_PLATFORMS, SUPPORTED_COUNTRIES } from '../utils/ott';
import { OttLogo } from './OttLogo';

interface MovieFiltersProps {
  filters: DiscoverFilters;
  platforms?: OttPlatformInfo[];
  subscribedOtts?: OttPlatformId[];
  onChange: (next: DiscoverFilters) => void;
  onChangeCountry: (country: SupportedCountry) => void;
  onReset: () => void;
}

export function MovieFilters({
  filters,
  platforms = OTT_PLATFORMS,
  subscribedOtts = [],
  onChange,
  onChangeCountry,
  onReset,
}: MovieFiltersProps) {
  const activeRegion: SupportedCountry = filters.watchRegion || 'IN';
  const activeOtt = filters.ottPlatform || 'all';

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <div>
          <label htmlFor="filter-genre" className="block text-xs font-medium text-zinc-400">
            Genre
          </label>
          <select
            id="filter-genre"
            value={filters.genreId ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                genreId: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.08] bg-[#08080B] px-3 text-sm text-[#F4F1EA] focus:border-[#E5B869]/60 focus:outline-none"
          >
            <option value="">All Genres</option>
            {TMDB_GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-language" className="block text-xs font-medium text-zinc-400">
            Language
          </label>
          <select
            id="filter-language"
            value={filters.language ?? 'all'}
            onChange={(e) => onChange({ ...filters, language: e.target.value })}
            className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.08] bg-[#08080B] px-3 text-sm text-[#F4F1EA] focus:border-[#E5B869]/60 focus:outline-none"
          >
            <option value="all">All Languages</option>
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-year" className="block text-xs font-medium text-zinc-400">
            Release Year
          </label>
          <input
            id="filter-year"
            type="text"
            inputMode="numeric"
            maxLength={4}
            placeholder="e.g. 2024"
            value={filters.year ?? ''}
            onChange={(e) =>
              onChange({ ...filters, year: e.target.value.replace(/[^0-9]/g, '') })
            }
            className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.08] bg-[#08080B] px-3 font-mono text-sm text-[#F4F1EA] placeholder:text-zinc-600 focus:border-[#E5B869]/60 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="filter-rating" className="block text-xs font-medium text-zinc-400">
            Min Rating
          </label>
          <select
            id="filter-rating"
            value={filters.minRating ?? 0}
            onChange={(e) => onChange({ ...filters, minRating: Number(e.target.value) })}
            className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.08] bg-[#08080B] px-3 text-sm text-[#F4F1EA] focus:border-[#E5B869]/60 focus:outline-none"
          >
            <option value={0}>Any Rating</option>
            <option value={6}>6.0+</option>
            <option value={7}>7.0+</option>
            <option value={8}>8.0+</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-popularity" className="block text-xs font-medium text-zinc-400">
            Popularity
          </label>
          <select
            id="filter-popularity"
            value={filters.minPopularity ?? 0}
            onChange={(e) =>
              onChange({ ...filters, minPopularity: Number(e.target.value) })
            }
            className="mt-1.5 h-10 w-full rounded-lg border border-white/[0.08] bg-[#08080B] px-3 text-sm text-[#F4F1EA] focus:border-[#E5B869]/60 focus:outline-none"
          >
            <option value={0}>All Levels</option>
            <option value={100}>High (100+)</option>
            <option value={180}>Blockbuster (180+)</option>
          </select>
        </div>

        <div>
          <label htmlFor="filter-region" className="block text-xs font-medium text-zinc-400">
            Streaming Region
          </label>
          <div className="relative mt-1.5">
            <Globe
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#E5B869]"
              aria-hidden="true"
            />
            <select
              id="filter-region"
              value={activeRegion}
              onChange={(e) => onChangeCountry(e.target.value as SupportedCountry)}
              className="h-10 w-full rounded-lg border border-white/[0.08] bg-[#08080B] pl-8 pr-3 text-sm text-[#F4F1EA] focus:border-[#E5B869]/60 focus:outline-none"
            >
              {SUPPORTED_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="filter-sort" className="block text-xs font-medium text-zinc-400">
            Sort By
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <select
              id="filter-sort"
              value={filters.sortBy}
              onChange={(e) =>
                onChange({
                  ...filters,
                  sortBy: e.target.value as DiscoverFilters['sortBy'],
                })
              }
              className="h-10 w-full rounded-lg border border-white/[0.08] bg-[#08080B] px-3 text-sm text-[#F4F1EA] focus:border-[#E5B869]/60 focus:outline-none"
            >
              <option value="popularity.desc">Popularity</option>
              <option value="vote_average.desc">Highest Rated</option>
              <option value="primary_release_date.desc">Release Date</option>
            </select>
            <button
              type="button"
              onClick={onReset}
              aria-label="Reset filters"
              title="Reset filters"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#08080B] text-zinc-400 transition-colors hover:border-[#E5B869]/50 hover:text-[#F4F1EA]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* OTT Streaming Platform Filter Bar */}
      <div className="mt-4 border-t border-white/[0.08] pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-400">
            Filter by OTT Platform ({activeRegion})
          </span>
          {activeOtt !== 'all' && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, ottPlatform: 'all' })}
              className="text-xs font-medium text-[#E5B869] hover:text-[#F0C87D]"
            >
              Clear OTT filter
            </button>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="Filter by OTT streaming platform">
          <button
            type="button"
            aria-pressed={activeOtt === 'all'}
            onClick={() => onChange({ ...filters, ottPlatform: 'all' })}
            className={`inline-flex h-9 items-center rounded-lg border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeOtt === 'all'
                ? 'border-[#E5B869] bg-[#E5B869]/15 text-[#F4F1EA]'
                : 'border-white/[0.08] bg-[#08080B] text-zinc-300 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]'
            }`}
          >
            All Platforms
          </button>

          {subscribedOtts.length > 0 && (
            <button
              type="button"
              aria-pressed={activeOtt === 'my_subscriptions'}
              onClick={() =>
                onChange({
                  ...filters,
                  ottPlatform:
                    activeOtt === 'my_subscriptions' ? 'all' : 'my_subscriptions',
                  subscribedOtts,
                })
              }
              className={`inline-flex h-9 items-center rounded-lg border px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeOtt === 'my_subscriptions'
                  ? 'border-[#E5B869] bg-[#E5B869]/15 text-[#F4F1EA]'
                  : 'border-[#E5B869]/30 bg-[#E5B869]/[0.06] text-[#E5B869] hover:border-[#E5B869]/60'
              }`}
            >
              My Subscriptions ({subscribedOtts.length})
            </button>
          )}

          {platforms.map((platform) => {
            const active = activeOtt === platform.id;
            return (
              <button
                key={platform.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onChange({
                    ...filters,
                    ottPlatform: active ? 'all' : platform.id,
                  })
                }
                className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#E5B869] bg-[#E5B869]/15 text-[#F4F1EA]'
                    : 'border-white/[0.08] bg-[#08080B] text-zinc-300 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]'
                }`}
              >
                <OttLogo
                  logoUrl={platform.logoUrl}
                  name={platform.shortName}
                  canonicalId={platform.id}
                  size="sm"
                />
                <span>{platform.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
