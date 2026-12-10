export type SupportedCountry = 'IN' | 'US' | 'GB';

export type OttPlatformId =
  | 'netflix'
  | 'prime_video'
  | 'jiohotstar'
  | 'zee5'
  | 'sonyliv'
  | 'apple_tv'
  | 'aha'
  | 'sun_nxt'
  | 'lionsgate_play';

export type AvailabilityType = 'stream' | 'free' | 'ads' | 'rent' | 'buy';

export type AvailabilityCategoryKey = 'flatrate' | 'free' | 'ads' | 'rent' | 'buy';

export interface OttPlatformInfo {
  id: OttPlatformId;
  name: string;
  shortName: string;
  accentColor: string;
  tmdbProviderIds: number[];
  logoUrl?: string | null;
}

export interface WatchProviderOffer {
  providerId: number;
  providerName: string;
  canonicalPlatformId: OttPlatformId | null;
  logoUrl: string | null;
  availabilityTypes: AvailabilityType[];
  displayPriority: number;
  verifiedAvailability?: boolean;
}

export interface CategorizedProviderOffer {
  providerId: number;
  providerName: string;
  canonicalPlatformId: OttPlatformId | null;
  logoUrl: string | null;
  categoryKey: AvailabilityCategoryKey;
  availabilityType: AvailabilityType;
  availabilityLabel: string;
  displayPriority: number;
  verifiedAvailability: boolean;
}

export type OffersByCategory = Record<AvailabilityCategoryKey, CategorizedProviderOffer[]>;

export interface WatchAvailability {
  mediaId: number;
  mediaType: 'movie' | 'tv';
  countryCode: SupportedCountry;
  countryName: string;
  link: string | null;
  providers: WatchProviderOffer[];
  offersByCategory: OffersByCategory;
  availableCanonicalIds: OttPlatformId[];
  fetchedAt: string;
  tmdbConfigured: boolean;
}

export type RedirectDestinationSource = 'tmdb_regional_link' | 'unavailable';

export interface OttRedirectResolution {
  canRedirect: boolean;
  source: RedirectDestinationSource;
  url: string | null;
  officialWebsiteUrl: string | null;
  message: string;
}

export interface OttRedirectExecutionResult extends OttRedirectResolution {
  opened: boolean;
  providerName: string;
}
