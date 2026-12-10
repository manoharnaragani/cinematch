import { AlertCircle, CheckCircle2, ExternalLink, Play } from 'lucide-react';
import type {
  CategorizedProviderOffer,
  OttRedirectExecutionResult,
  SupportedCountry,
  WatchAvailability,
} from '../types/ott';
import {
  executeOttRedirect,
  openTrustedExternalUrl,
  resolveOttRedirectDestination,
} from '../services/ottRedirectService';
import { OttLogo } from './OttLogo';

interface OTTProviderCardProps {
  offer: CategorizedProviderOffer;
  movieTitle: string;
  country: SupportedCountry;
  availability: WatchAvailability;
  isSubscribed: boolean;
  activeFeedback?: OttRedirectExecutionResult | null;
  onRedirectResult: (offerKey: string, result: OttRedirectExecutionResult) => void;
}

export function OTTProviderCard({
  offer,
  movieTitle,
  country,
  availability,
  isSubscribed,
  activeFeedback,
  onRedirectResult,
}: OTTProviderCardProps) {
  const offerKey = `${offer.categoryKey}-${offer.providerId}`;
  const previewResolution = resolveOttRedirectDestination(
    offer,
    availability,
    country,
    movieTitle
  );

  const handleWatchNow = () => {
    const res = executeOttRedirect(offer, availability, country, movieTitle);
    onRedirectResult(offerKey, res);
  };

  const handleOpenOfficialSite = (officialUrl: string) => {
    openTrustedExternalUrl(officialUrl);
  };

  return (
    <div
      data-testid={`ott-card-${offerKey}`}
      className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
        isSubscribed
          ? 'border-[#E5B869]/45 bg-[#E5B869]/[0.07]'
          : 'border-white/[0.08] bg-[#08080B] hover:border-white/20'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <OttLogo
            logoUrl={offer.logoUrl}
            name={offer.providerName}
            canonicalId={offer.canonicalPlatformId}
            size="lg"
          />
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-[#F4F1EA] truncate">
              {offer.providerName}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-zinc-300">
              <span>{offer.availabilityLabel}</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-400/90">
                <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                Verified ({country})
              </span>
            </p>
            {isSubscribed && (
              <p className="mt-0.5 text-[11px] font-medium text-[#E5B869]">
                In My OTT Subscriptions
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleWatchNow}
          aria-label={`Watch Now: ${movieTitle} on ${offer.providerName} (${offer.availabilityLabel}, ${country})`}
          title={
            previewResolution.canRedirect
              ? `Open verified ${country} watch page`
              : `No verified direct link available for ${movieTitle}`
          }
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
            previewResolution.canRedirect
              ? 'bg-[#E5B869] text-[#08080B] hover:bg-[#F0C87D]'
              : 'border border-white/15 bg-[#121218] text-zinc-300 hover:border-white/30 hover:text-[#F4F1EA]'
          }`}
        >
          {previewResolution.canRedirect ? (
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>Watch Now</span>
        </button>
      </div>

      {activeFeedback && !activeFeedback.opened && (
        <div
          role="status"
          className="rounded-lg border border-amber-500/30 bg-amber-950/25 px-3 py-2 text-xs text-amber-100"
        >
          <p className="leading-relaxed">{activeFeedback.message}</p>
          {activeFeedback.officialWebsiteUrl && (
            <button
              type="button"
              onClick={() => handleOpenOfficialSite(activeFeedback.officialWebsiteUrl!)}
              className="mt-1.5 inline-flex items-center gap-1 font-semibold text-[#E5B869] underline-offset-2 hover:text-[#F0C87D] hover:underline whitespace-nowrap"
            >
              Visit {offer.providerName} Official Site
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
