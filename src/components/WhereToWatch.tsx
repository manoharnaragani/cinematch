import { useEffect, useState } from 'react';
import { ExternalLink, Globe, Info, Tv } from 'lucide-react';
import type {
  OttPlatformId,
  OttRedirectExecutionResult,
  SupportedCountry,
  WatchAvailability,
} from '../types/ott';
import { getCountryName, SUPPORTED_COUNTRIES } from '../utils/ott';
import { groupProvidersByCategory } from '../services/tmdbWatchProviderService';
import { isTrustedHttpsUrl } from '../services/ottRedirectService';
import { OTTProviderCard } from './OTTProviderCard';

interface WhereToWatchProps {
  movieTitle: string;
  country: SupportedCountry;
  availability: WatchAvailability | null;
  loading: boolean;
  error: string | null;
  subscribedOtts: OttPlatformId[];
  onChangeCountry: (country: SupportedCountry) => void;
  onRetry: () => void;
}

export function WhereToWatch({
  movieTitle,
  country,
  availability,
  loading,
  error,
  subscribedOtts,
  onChangeCountry,
  onRetry,
}: WhereToWatchProps) {
  const countryName = getCountryName(country);
  const subscribedSet = new Set(subscribedOtts);
  const categoryGroups = groupProvidersByCategory(availability);
  const trustedRegionalLink = isTrustedHttpsUrl(availability?.link)
    ? availability!.link!.trim()
    : null;

  const [redirectFeedback, setRedirectFeedback] = useState<{
    offerKey: string;
    result: OttRedirectExecutionResult;
  } | null>(null);

  useEffect(() => {
    setRedirectFeedback(null);
  }, [movieTitle, country, availability?.fetchedAt]);

  const handleRedirectResult = (offerKey: string, result: OttRedirectExecutionResult) => {
    setRedirectFeedback({ offerKey, result });
  };

  return (
    <section
      className="rounded-2xl border border-white/[0.08] bg-[#0E0E12] p-5 sm:p-6"
      aria-label="Where to Watch"
    >
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-editorial text-2xl font-normal text-[#F4F1EA] sm:text-3xl">
            Where to Watch
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-zinc-400">
            <Globe className="h-4 w-4 shrink-0 text-[#E5B869]" aria-hidden="true" />
            <span>
              Streaming, rent &amp; purchase options in{' '}
              <strong className="font-medium text-zinc-200">
                {countryName} ({country})
              </strong>
            </span>
          </p>
        </div>

        <div
          className="grid w-full max-w-full grid-cols-3 gap-1 self-start rounded-xl border border-white/[0.08] bg-[#08080B] p-1 sm:inline-flex sm:w-auto sm:items-center sm:self-auto"
          role="group"
          aria-label="Select country for streaming availability"
        >
          {SUPPORTED_COUNTRIES.map((c) => {
            const active = c.code === country;
            const mobileName =
              c.code === 'US' ? 'USA' : c.code === 'GB' ? 'UK' : c.name;
            return (
              <button
                key={c.code}
                type="button"
                aria-pressed={active}
                aria-label={`${c.name} (${c.code})`}
                onClick={() => onChangeCountry(c.code)}
                className={`rounded-lg px-2 py-1.5 text-center text-xs font-semibold transition-colors whitespace-nowrap sm:shrink-0 sm:px-3 ${
                  active
                    ? 'bg-[#E5B869] text-[#08080B]'
                    : 'text-zinc-400 hover:text-[#F4F1EA]'
                }`}
              >
                <span className="sm:hidden">
                  {mobileName} ({c.code})
                </span>
                <span className="hidden sm:inline">
                  {c.name} ({c.code})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {redirectFeedback && redirectFeedback.result.opened && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-xl border border-[#E5B869]/30 bg-[#E5B869]/[0.08] px-3.5 py-2.5 text-xs text-[#F4F1EA]"
        >
          <Info className="h-4 w-4 shrink-0 text-[#E5B869]" aria-hidden="true" />
          <span>{redirectFeedback.result.message}</span>
        </div>
      )}

      <div className="mt-5">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="flex animate-pulse items-center gap-3 rounded-xl border border-white/[0.08] bg-[#08080B] p-3.5"
              >
                <div className="h-12 w-12 shrink-0 rounded-xl bg-white/10" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-28 rounded bg-white/10" />
                  <div className="h-3 w-20 rounded bg-white/5" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-950/30 p-4 sm:flex-row sm:items-center">
            <p className="text-sm text-red-200">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg bg-red-500/20 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500/30 whitespace-nowrap"
            >
              Retry
            </button>
          </div>
        ) : categoryGroups.length === 0 ? (
          <div className="rounded-xl border border-white/[0.08] bg-[#08080B] p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#121218] text-zinc-400">
                  <Tv className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-display text-sm font-semibold text-[#F4F1EA]">
                    No streaming information available in {countryName} ({country})
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    {availability?.tmdbConfigured === false
                      ? `Live streaming provider details for ${movieTitle} in ${countryName} are temporarily unavailable.`
                      : `TMDB and JustWatch do not list active streaming, rent, or buy offers for ${movieTitle} in ${countryName} right now.`}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {SUPPORTED_COUNTRIES.filter((c) => c.code !== country).map((alt) => (
                  <button
                    key={alt.code}
                    type="button"
                    onClick={() => onChangeCountry(alt.code)}
                    className="rounded-lg border border-white/10 bg-[#121218] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-[#E5B869]/40 hover:text-[#F4F1EA] whitespace-nowrap"
                  >
                    Check {alt.name} ({alt.code})
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {categoryGroups.map((group) => (
              <div key={group.key} aria-label={`${group.heading} providers`}>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-zinc-300">
                    {group.heading}
                  </h3>
                  <span className="font-mono text-xs text-zinc-500">
                    {group.offers.length}{' '}
                    {group.offers.length === 1 ? 'provider' : 'providers'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {group.offers.map((offer) => {
                    const offerKey = `${offer.categoryKey}-${offer.providerId}`;
                    const isSubscribed =
                      offer.canonicalPlatformId !== null &&
                      subscribedSet.has(offer.canonicalPlatformId);

                    return (
                      <OTTProviderCard
                        key={offerKey}
                        offer={offer}
                        movieTitle={movieTitle}
                        country={country}
                        availability={availability!}
                        isSubscribed={isSubscribed}
                        activeFeedback={
                          redirectFeedback?.offerKey === offerKey
                            ? redirectFeedback.result
                            : null
                        }
                        onRedirectResult={handleRedirectResult}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-1 border-t border-white/[0.08] pt-3 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
        <span>
          Streaming availability data for {countryName} ({country}) provided by JustWatch via TMDB.
        </span>
        {trustedRegionalLink ? (
          <a
            href={trustedRegionalLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-zinc-400 underline-offset-2 hover:text-[#E5B869] hover:underline whitespace-nowrap"
          >
            View full {country} watch page on TMDB
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        ) : (
          categoryGroups.length > 0 && (
            <span className="text-zinc-500">
              No regional JustWatch URL provided for this title.
            </span>
          )
        )}
      </div>
    </section>
  );
}
