import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  MovieDetail,
  MovieSummary,
  OttPlatformId,
  RecommendationItem,
  RecommendationResponse,
  SimilarityExplanation,
  SupportedCountry,
  UserPreferences,
} from '../src/types/movie';
import { getStarterMovieSummaries } from '../src/data/starterCatalog';
import {
  GENRE_NAME_TO_ID,
  getEraDateRange,
  validateRecommendationsAgainstPool,
} from '../src/utils/helpers';
import {
  extractRequestedOttsFromText,
  filterAndPrioritizeRecommendationsByOtt,
  getCountryName,
  getOttPlatformInfo,
  isOttPlatformId,
  isSupportedCountry,
} from '../src/utils/ott';
import {
  discoverMoviesTmdb,
  isTmdbConfigured,
  searchMovieExactTmdb,
} from './tmdbClient';
import { fetchWatchProvidersBatch } from './tmdbWatchProviders';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error(
      'AI movie recommendations are currently unavailable. Please try again later.'
    );
    (err as Error & { status?: number; code?: string }).status = 503;
    (err as Error & { status?: number; code?: string }).code = 'AI_UNAVAILABLE';
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function extractFriendlyGeminiError(err: unknown): { message: string; status: number; code: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const existingCode = (err as { code?: string })?.code;
  const existingStatus = (err as { status?: number })?.status;

  if (existingCode === 'AI_UNAVAILABLE' || existingCode === 'MISSING_GEMINI_KEY') {
    return {
      message: 'AI movie recommendations are currently unavailable. Please try again later.',
      status: 503,
      code: 'AI_UNAVAILABLE',
    };
  }

  let parsedMessage = rawMessage;
  let parsedStatus = existingStatus || 500;
  let parsedCode = existingCode || 'AI_ERROR';

  try {
    const jsonMatch = rawMessage.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const obj = JSON.parse(jsonMatch[0]) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (obj.error?.message) parsedMessage = obj.error.message;
      if (obj.error?.code) parsedStatus = obj.error.code;
      if (obj.error?.status) parsedCode = obj.error.status;
    }
  } catch {
    // Keep rawMessage
  }

  if (parsedStatus === 503 || parsedCode === 'UNAVAILABLE') {
    return {
      message: 'AI recommendations are temporarily busy right now. Please try again in a few seconds.',
      status: 503,
      code: 'AI_UNAVAILABLE',
    };
  }
  if (parsedStatus === 429 || parsedCode === 'RESOURCE_EXHAUSTED') {
    return {
      message: 'AI request rate limit reached. Please wait a moment and try again.',
      status: 429,
      code: 'RATE_LIMITED',
    };
  }
  if (parsedStatus === 400 || parsedStatus === 403 || parsedCode === 'PERMISSION_DENIED') {
    return {
      message: 'AI service authentication could not be verified right now. Please try again later.',
      status: 503,
      code: 'AI_UNAVAILABLE',
    };
  }

  const scrubbedMessage = parsedMessage
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/([?&](?:key|api_key)=)[^&\s]+/gi, '$1[redacted]')
    .replace(/\bGEMINI_API_KEY\b/g, 'service configuration')
    .slice(0, 220);

  return { message: scrubbedMessage, status: parsedStatus, code: parsedCode };
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const info = extractFriendlyGeminiError(err);
      const retryable = info.status === 503 || info.status === 429;
      if (!retryable || attempt === maxRetries) {
        const cleanErr = new Error(info.message) as Error & { status?: number; code?: string };
        cleanErr.status = info.status;
        cleanErr.code = info.code;
        throw cleanErr;
      }
      await new Promise((r) => setTimeout(r, 450 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const GEMINI_TIMEOUT_MS = 22000;

async function withTimeout<T>(promise: Promise<T>, ms = GEMINI_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const err = new Error('AI request timed out. Please try again.') as Error & {
            status?: number;
            code?: string;
          };
          err.status = 504;
          err.code = 'AI_TIMEOUT';
          reject(err);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function normalizeEraToFilter(era?: string): 'classic' | '1990-2009' | '2010-2019' | '2020-onwards' | 'any' {
  if (!era) return 'any';
  const lower = era.toLowerCase();
  if (lower.includes('classic') || /19[0-8]0|before\s*1990/i.test(lower)) return 'classic';
  if (lower.includes('1990') || lower.includes('2000') || /\b90s\b/.test(lower)) return '1990-2009';
  if (lower.includes('2010')) return '2010-2019';
  if (lower.includes('2020') || lower.includes('recent') || lower.includes('modern')) return '2020-onwards';
  return 'any';
}

function safeStringList(val: unknown): string[] {
  return Array.isArray(val) ? val.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : [];
}

async function generateWithModelFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  try {
    return await withGeminiRetry(
      () =>
        withTimeout(
          ai.models.generateContent({
            ...params,
            model: PRIMARY_GEMINI_MODEL,
            config: {
              ...params.config,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          })
        ),
      1
    );
  } catch (err) {
    const info = extractFriendlyGeminiError(err);
    if (info.status === 503 || info.status === 429 || info.status === 504) {
      return await withGeminiRetry(
        () =>
          withTimeout(
            ai.models.generateContent({
              ...params,
              model: FALLBACK_GEMINI_MODEL,
            })
          ),
        1
      );
    }
    throw err;
  }
}

interface RecommendRequestInput {
  prompt: string;
  mood?: string;
  country?: SupportedCountry;
  preferences?: UserPreferences;
  likedMovies?: MovieSummary[];
  dislikedIds?: number[];
}

export async function generateAiRecommendations(
  input: RecommendRequestInput
): Promise<RecommendationResponse> {
  const ai = getGeminiClient();
  const safePrompt = input.prompt.trim().slice(0, 600);
  const tmdbReady = isTmdbConfigured();
  const dislikedSet = new Set(
    Array.isArray(input.dislikedIds) ? input.dislikedIds.filter((id) => Number.isFinite(id)) : []
  );
  const countryCode: SupportedCountry = isSupportedCountry(input.country)
    ? input.country
    : isSupportedCountry(input.preferences?.preferredCountry)
      ? input.preferences!.preferredCountry
      : 'IN';
  const countryName = getCountryName(countryCode);
  const subscribedOtts: OttPlatformId[] = Array.isArray(input.preferences?.subscribedOtts)
    ? input.preferences!.subscribedOtts.filter(isOttPlatformId)
    : [];
  const subscribedOttNames = subscribedOtts.map((id) => getOttPlatformInfo(id).name);

  const likedContext = (input.likedMovies || [])
    .slice(0, 8)
    .map((m) => `${m.title} (${m.releaseYear})`)
    .join(', ');

  const lovedContext = (input.preferences?.lovedMovies || [])
    .slice(0, 8)
    .map((m) => `${m.title} (${m.releaseYear})`)
    .join(', ');

  const actorsContext = (input.preferences?.favoriteActors || [])
    .slice(0, 8)
    .map((a) => a.name)
    .join(', ');

  const directorsContext = (input.preferences?.favoriteDirectors || [])
    .slice(0, 6)
    .map((d) => d.name)
    .join(', ');

  const moodsContext = safeStringList(input.preferences?.favoriteMoods).join(', ');
  const favGenresList = safeStringList(input.preferences?.favoriteGenres);
  const prefLangList = safeStringList(input.preferences?.preferredLanguages);
  const prefTypeList = safeStringList(input.preferences?.preferredMovieTypes);

  const prefSummary = input.preferences
    ? `Genres: ${favGenresList.join(', ') || 'Any'}; Favorite Actors: ${actorsContext || 'None'}; Favorite Directors: ${directorsContext || 'None'}; Favorite Moods: ${moodsContext || 'Any'}; Languages: ${prefLangList.join(', ') || 'Any'}; Movie Types: ${prefTypeList.join(', ') || 'Any'}; Min Rating: ${input.preferences.preferredRating ?? 0}+; Era: ${input.preferences.preferredEra || 'any'}; Region: ${countryName} (${countryCode}); Subscribed OTT Platforms: ${subscribedOttNames.join(', ') || 'None selected'}`
    : `Region: ${countryName} (${countryCode}); No explicit onboarding preferences yet.`;

  const promptExplicitOtts = extractRequestedOttsFromText(safePrompt);
  const mentionsSubscribedOtts = /\b(my|subscribed)\s+(ott|otts|platforms|services|subscriptions)\b/i.test(
    safePrompt
  );
  const mentionsMultipleOtts = /\b(multiple|several|more than one)\s+(ott|otts|platforms|streaming)\b/i.test(
    safePrompt
  );

  if (tmdbReady) {
    // Pass 1: Extract structured criteria (including OTT intent) + candidate real movie titles
    const criteriaRes = await generateWithModelFallback(ai, {
        contents: `Analyze this movie discovery request and user context.
User Prompt: "${safePrompt}"
Selected Mood: "${input.mood || 'None'}"
Streaming Region: ${countryName} (${countryCode})
User Profile & Preferences: ${prefSummary}
All-Time Loved Movies: ${lovedContext || 'None'}
Previously Liked Movies: ${likedContext || 'None'}

Valid canonical OTT IDs (ONLY include in requestedOtts if User Prompt explicitly names them; otherwise return []): netflix, prime_video, jiohotstar, zee5, sonyliv, apple_tv, aha, sun_nxt, lionsgate_play.
Extract structured recommendation criteria (including requestedOtts = [] unless User Prompt names specific platforms, useSubscribedOtts = false unless User Prompt asks for subscribed platforms, requireMultipleOtts = false unless User Prompt asks for multiple platforms) and suggest 12 real movies that best match the user's taste, genre, language, and mood. Do NOT invent or assert streaming availability claims inside reasons because CineMatch verifies live TMDB streaming availability separately.`,
        config: {
          systemInstruction:
            'You are CineMatch AI, an expert film curator. Extract precise movie genres, mood, languages, era, keywords, OTT platform IDs (ONLY when explicitly requested in the prompt, otherwise []), and 12 candidate real movie titles with release year and a tailored 1-2 sentence film-focused explanation. Never fabricate or guarantee streaming platform availability in your text.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summaryExplanation: { type: Type.STRING },
              extractedCriteria: {
                type: Type.OBJECT,
                properties: {
                  genres: { type: Type.ARRAY, items: { type: Type.STRING } },
                  moodLabel: { type: Type.STRING },
                  languages: { type: Type.ARRAY, items: { type: Type.STRING } },
                  era: { type: Type.STRING },
                  keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['genres', 'moodLabel', 'languages', 'era', 'keywords'],
              },
              requestedOtts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  'ONLY canonical OTT IDs explicitly named in the User Prompt (empty array [] if none are named).',
              },
              useSubscribedOtts: { type: Type.BOOLEAN },
              requireMultipleOtts: { type: Type.BOOLEAN },
              primaryLanguageCode: {
                type: Type.STRING,
                description:
                  'ISO 639-1 language code like en, hi, ta, te, kn, ml, ko, ja, or empty string if any.',
              },
              minRating: { type: Type.NUMBER },
              candidateTitles: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    year: { type: Type.INTEGER },
                    reason: { type: Type.STRING },
                    matchHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['title', 'reason', 'matchHighlights'],
                },
              },
            },
            required: ['summaryExplanation', 'extractedCriteria', 'candidateTitles'],
          },
        },
      });

    const parsed = safeJsonParse<{
      summaryExplanation: string;
      extractedCriteria: {
        genres: string[];
        moodLabel: string;
        languages: string[];
        era: string;
        keywords: string[];
      };
      requestedOtts?: string[];
      useSubscribedOtts?: boolean;
      requireMultipleOtts?: boolean;
      primaryLanguageCode?: string;
      minRating?: number;
      candidateTitles: Array<{
        title: string;
        year?: number;
        reason: string;
        matchHighlights?: string[];
      }>;
    }>(criteriaRes.text, {
      summaryExplanation: 'Curated recommendations matched to your request.',
      extractedCriteria: {
        genres: [],
        moodLabel: input.mood || 'Curated',
        languages: [],
        era: 'Any',
        keywords: [],
      },
      candidateTitles: [],
    });

    const promptMentionsOtt =
      promptExplicitOtts.length > 0 ||
      /\b(netflix|prime|amazon|hotstar|jio|zee\s*5|sony\s*liv|apple\s*tv|aha|sun\s*nxt|lionsgate|ott|streaming|watch on|available on)\b/i.test(
        safePrompt
      );
    const rawAiOtts = (parsed.requestedOtts || []).filter(isOttPlatformId);
    const aiRequestedOtts =
      promptMentionsOtt && (promptExplicitOtts.length > 0 || rawAiOtts.length <= 4)
        ? rawAiOtts
        : [];
    const explicitOtts = Array.from(new Set([...promptExplicitOtts, ...aiRequestedOtts]));
    const useSubscribedOtts =
      mentionsSubscribedOtts ||
      Boolean(parsed.useSubscribedOtts && /\b(subscri|my\s+ott|my\s+platform)/i.test(safePrompt));
    const requireMultipleOtts =
      mentionsMultipleOtts ||
      Boolean(parsed.requireMultipleOtts && /\b(multiple|several|more than one|multi-platform)/i.test(safePrompt));

    let requiredOtts: OttPlatformId[] = explicitOtts;
    if (requiredOtts.length === 0 && useSubscribedOtts && subscribedOtts.length > 0) {
      requiredOtts = subscribedOtts;
    }

    // Verify each suggested title against live TMDB
    const searched = await Promise.all(
      (parsed.candidateTitles || []).slice(0, 12).map(async (c) => {
        const match = await searchMovieExactTmdb(c.title, c.year).catch(() => null);
        return match
          ? { movie: match, reason: c.reason, matchHighlights: c.matchHighlights || [] }
          : null;
      })
    );

    const verifiedPool: MovieSummary[] = [];
    const seenPoolIds = new Set<number>();
    const candidateEntries: Array<{ movieId: number; reason: string; matchHighlights?: string[] }> = [];

    for (const item of searched) {
      if (item && !dislikedSet.has(item.movie.id) && !seenPoolIds.has(item.movie.id)) {
        seenPoolIds.add(item.movie.id);
        verifiedPool.push(item.movie);
        candidateEntries.push({
          movieId: item.movie.id,
          reason: item.reason,
          matchHighlights: item.matchHighlights,
        });
      }
    }

    // Ground with TMDB Discover (using OTT Watch Providers filter when OTTs or subscriptions are relevant)
    const discoverOttIds =
      requiredOtts.length > 0
        ? requiredOtts
        : subscribedOtts.length > 0
          ? subscribedOtts
          : undefined;

    const genreId = parsed.extractedCriteria.genres
      .map((g) => GENRE_NAME_TO_ID[g.toLowerCase()])
      .find((id) => Boolean(id));

    if (requiredOtts.length > 0 || requireMultipleOtts || verifiedPool.length < 8) {
      const mappedEra = normalizeEraToFilter(parsed.extractedCriteria.era);
      const discoverRes = await discoverMoviesTmdb({
        genreId,
        language: parsed.primaryLanguageCode || undefined,
        era: mappedEra !== 'any' ? mappedEra : input.preferences?.preferredEra,
        minRating:
          parsed.minRating && parsed.minRating > 0
            ? parsed.minRating
            : input.preferences?.preferredRating || 6.5,
        watchRegion: countryCode,
        explicitOttIds: discoverOttIds,
        sortBy: 'vote_average.desc',
      }).catch(() => ({ movies: [] as MovieSummary[] }));

      for (const m of discoverRes.movies) {
        if (!seenPoolIds.has(m.id) && !dislikedSet.has(m.id) && verifiedPool.length < 22) {
          seenPoolIds.add(m.id);
          verifiedPool.push(m);
          candidateEntries.push({
            movieId: m.id,
            reason: `Selected via TMDB for ${parsed.extractedCriteria.genres.slice(0, 2).join(', ') || 'your criteria'} with a ${m.voteAverage.toFixed(1)}/10 audience rating.`,
            matchHighlights: m.genres.slice(0, 3),
          });
        }
      }
    }

    // Broad fallback discover if OTT + strict genre filter yielded too few titles
    if (requiredOtts.length > 0 && verifiedPool.length < 8) {
      const broadOttRes = await discoverMoviesTmdb({
        genreId,
        watchRegion: countryCode,
        explicitOttIds: requiredOtts,
        sortBy: 'popularity.desc',
      }).catch(() => ({ movies: [] as MovieSummary[] }));

      for (const m of broadOttRes.movies) {
        if (!seenPoolIds.has(m.id) && !dislikedSet.has(m.id) && verifiedPool.length < 22) {
          seenPoolIds.add(m.id);
          verifiedPool.push(m);
          candidateEntries.push({
            movieId: m.id,
            reason: `Popular ${m.genres.slice(0, 2).join(' / ') || 'cinema'} pick verified for streaming availability in ${countryName}.`,
            matchHighlights: m.genres.slice(0, 3),
          });
        }
      }
    }

    const baseItems = validateRecommendationsAgainstPool(candidateEntries, verifiedPool);

    // Fetch live, country-specific TMDB watch availability for every candidate
    const availabilityMap = await fetchWatchProvidersBatch(
      baseItems.map((item) => item.movie.id),
      countryCode
    );

    const itemsWithOtt: RecommendationItem[] = baseItems.map((item) => ({
      ...item,
      watchAvailability: availabilityMap.get(item.movie.id) ?? null,
    }));

    const processed = filterAndPrioritizeRecommendationsByOtt(itemsWithOtt, {
      requiredOtts,
      requireMultipleOtts,
      subscribedOtts,
    }).slice(0, 10);

    let summaryExplanation = parsed.summaryExplanation;
    if (useSubscribedOtts && subscribedOtts.length === 0) {
      summaryExplanation = `You haven't selected any OTT subscriptions in Preferences yet—showing verified matches in ${countryName} (${countryCode}). Add your subscriptions in Preferences to filter exclusively to your platforms.`;
    }

    return {
      id: `rec-${Date.now()}`,
      query: input.prompt,
      mood: input.mood,
      countryCode,
      summaryExplanation,
      extractedCriteria: {
        ...parsed.extractedCriteria,
        ottPlatforms: requiredOtts,
        countryCode,
      },
      recommendations: processed,
      tmdbConfigured: true,
      createdAt: new Date().toISOString(),
    };
  }

  // Starter Catalog Mode (when TMDB_API_KEY is not configured yet):
  // Gemini selects strictly from the verified STARTER_CATALOG IDs — never fabricating movies.
  const catalog = getStarterMovieSummaries().filter((m) => !dislikedSet.has(m.id));
  const catalogIndex = catalog
    .map(
      (m) =>
        `ID ${m.id}: "${m.title}" (${m.releaseYear}) | Lang: ${m.originalLanguage} | Genres: ${m.genres.join(', ')} | Rating: ${m.voteAverage} | Director: ${m.director || 'N/A'} | Overview: ${m.overview}`
    )
    .join('\n');

  const response = await generateWithModelFallback(ai, {
      contents: `Analyze this user request and select 5 to 8 movies STRICTLY from the verified catalog list below.
User Prompt: "${safePrompt}"
Selected Mood: "${input.mood || 'None'}"
User Preferences: ${prefSummary}
Previously Liked Movies: ${likedContext || 'None'}

Verified Catalog (ONLY choose movieId values from this list):
${catalogIndex}`,
    config: {
      systemInstruction:
        'You are CineMatch AI. Return structured JSON selecting 5-8 matching movieId values exclusively from the provided catalog, with personalized 1-2 sentence explanations referencing the user prompt, mood, or preferences.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summaryExplanation: { type: Type.STRING },
          extractedCriteria: {
            type: Type.OBJECT,
            properties: {
              genres: { type: Type.ARRAY, items: { type: Type.STRING } },
              moodLabel: { type: Type.STRING },
              languages: { type: Type.ARRAY, items: { type: Type.STRING } },
              era: { type: Type.STRING },
              keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['genres', 'moodLabel', 'languages', 'era', 'keywords'],
          },
          selections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                movieId: { type: Type.INTEGER },
                reason: { type: Type.STRING },
                matchHighlights: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['movieId', 'reason', 'matchHighlights'],
            },
          },
        },
        required: ['summaryExplanation', 'extractedCriteria', 'selections'],
      },
    },
    });

  const parsed = safeJsonParse<{
    summaryExplanation: string;
    extractedCriteria: {
      genres: string[];
      moodLabel: string;
      languages: string[];
      era: string;
      keywords: string[];
    };
    selections: Array<{ movieId: number; reason: string; matchHighlights?: string[] }>;
  }>(response.text, {
    summaryExplanation: 'Curated recommendations from the verified starter catalog.',
    extractedCriteria: {
      genres: [],
      moodLabel: input.mood || 'Curated',
      languages: [],
      era: getEraDateRange(input.preferences?.preferredEra || 'any').gte || 'Any',
      keywords: [],
    },
    selections: [],
  });

  const recommendations = validateRecommendationsAgainstPool(parsed.selections || [], catalog).slice(0, 8);

  return {
    id: `rec-${Date.now()}`,
    query: input.prompt,
    mood: input.mood,
    countryCode,
    summaryExplanation: parsed.summaryExplanation,
    extractedCriteria: {
      ...parsed.extractedCriteria,
      countryCode,
    },
    recommendations,
    tmdbConfigured: false,
    createdAt: new Date().toISOString(),
  };
}

export async function explainSimilarMovies(
  sourceMovie: MovieDetail,
  candidateMovies: MovieSummary[]
): Promise<SimilarityExplanation[]> {
  const ai = getGeminiClient();
  const candidates = candidateMovies.slice(0, 6);
  if (candidates.length === 0) return [];

  const validIds = new Set(candidates.map((c) => c.id));
  const candidateText = candidates
    .map(
      (c) =>
        `ID ${c.id}: "${c.title}" (${c.releaseYear}) | Genres: ${c.genres.join(', ')} | Overview: ${c.overview}`
    )
    .join('\n');

  const response = await generateWithModelFallback(ai, {
      contents: `Source Movie: "${sourceMovie.title}" (${sourceMovie.releaseYear})
Director: ${sourceMovie.director}
Genres: ${sourceMovie.genres.join(', ')}
Overview: ${sourceMovie.overview}

Explain why each candidate movie below resonates with fans of "${sourceMovie.title}" (shared themes, pacing, tone, visual style, or storytelling structure):
${candidateText}`,
    config: {
      systemInstruction:
        'You are CineMatch AI film analyst. Only reference the exact candidate movieId values provided. Keep each similarity explanation crisp and insightful (1-2 sentences).',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          explanations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                movieId: { type: Type.INTEGER },
                sharedThemes: { type: Type.ARRAY, items: { type: Type.STRING } },
                reason: { type: Type.STRING },
              },
              required: ['movieId', 'sharedThemes', 'reason'],
            },
          },
        },
        required: ['explanations'],
      },
    },
    });

  const parsed = safeJsonParse<{ explanations: SimilarityExplanation[] }>(response.text, {
    explanations: [],
  });

  return (parsed.explanations || []).filter((e) => validIds.has(e.movieId));
}

export async function analyzeUserPreferences(input: {
  preferences: UserPreferences;
  likedMovies: MovieSummary[];
  watchedCount: number;
}): Promise<{ profileHeadline: string; tasteSummary: string; recommendedAngles: string[] }> {
  const ai = getGeminiClient();

  const likedText = input.likedMovies
    .slice(0, 10)
    .map((m) => `${m.title} (${m.releaseYear}, ${m.genres.join('/')})`)
    .join('; ');

  const lovedText = (input.preferences.lovedMovies || [])
    .slice(0, 10)
    .map((m) => `${m.title} (${m.releaseYear}, ${m.genres.join('/')})`)
    .join('; ');

  const actorsText = (input.preferences.favoriteActors || [])
    .map((a) => a.name)
    .join(', ');
  const directorsText = (input.preferences.favoriteDirectors || [])
    .map((d) => d.name)
    .join(', ');
  const moodsText = (input.preferences.favoriteMoods || []).join(', ');

  const ottNames = (input.preferences.subscribedOtts || [])
    .filter(isOttPlatformId)
    .map((id) => getOttPlatformInfo(id).name);
  const regionCode = isSupportedCountry(input.preferences.preferredCountry)
    ? input.preferences.preferredCountry
    : 'IN';

  const favGenres = safeStringList(input.preferences.favoriteGenres);
  const prefLangs = safeStringList(input.preferences.preferredLanguages);
  const prefTypes = safeStringList(input.preferences.preferredMovieTypes);

  const response = await generateWithModelFallback(ai, {
      contents: `Analyze this viewer's cinema taste profile:
Viewer Name: ${input.preferences.displayName || 'Film Fan'}
Favorite Genres: ${favGenres.join(', ') || 'Open'}
Favorite Actors: ${actorsText || 'None specified'}
Favorite Directors: ${directorsText || 'None specified'}
Favorite Moods: ${moodsText || 'Any'}
Preferred Languages: ${prefLangs.join(', ') || 'Any'}
Preferred Movie Types: ${prefTypes.join(', ') || 'Any'}
Minimum Rating: ${input.preferences.preferredRating ?? 0}+
Preferred Era: ${input.preferences.preferredEra || 'any'}
Streaming Region: ${getCountryName(regionCode)} (${regionCode})
Subscribed OTT Platforms: ${ottNames.join(', ') || 'None specified'}
All-Time Loved Movies: ${lovedText || 'None yet'}
Liked Movies: ${likedText || 'None yet'}
Watched Count: ${input.watchedCount}`,
    config: {
      systemInstruction:
        'You are CineMatch AI taste profiler. Write a concise, insightful cinema profile headline, 2-sentence taste summary, and 3 concrete discovery prompt suggestions tailored to this user.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          profileHeadline: { type: Type.STRING },
          tasteSummary: { type: Type.STRING },
          recommendedAngles: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['profileHeadline', 'tasteSummary', 'recommendedAngles'],
      },
    },
    });

  return safeJsonParse(response.text, {
    profileHeadline: 'Eclectic Cinema Explorer',
    tasteSummary: 'Your profile blends atmospheric storytelling with strong genre craftsmanship.',
    recommendedAngles: [
      'Slow-burn mystery thrillers with moral complexity',
      'Visually ambitious sci-fi dramas with emotional core',
      'Acclaimed international cinema outside your usual languages',
    ],
  });
}
