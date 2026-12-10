import type {
  MovieDetail,
  MovieSummary,
  RecommendationResponse,
  SimilarityExplanation,
  SupportedCountry,
  UserPreferences,
} from '../types/movie';

export class AiServiceError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = 'AI_ERROR', status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errPayload = data as { error?: string; code?: string };
    throw new AiServiceError(
      errPayload.error || `AI request failed (${res.status})`,
      errPayload.code || 'AI_ERROR',
      res.status
    );
  }
  return data as T;
}

export async function requestAiRecommendations(params: {
  prompt: string;
  mood?: string;
  country?: SupportedCountry;
  preferences?: UserPreferences;
  likedMovies?: MovieSummary[];
  dislikedIds?: number[];
}): Promise<RecommendationResponse> {
  return postJson<RecommendationResponse>('/api/ai/recommend', params);
}

export async function requestMoodRecommendations(params: {
  moodId: string;
  country?: SupportedCountry;
  preferences?: UserPreferences;
  likedMovies?: MovieSummary[];
  dislikedIds?: number[];
}): Promise<RecommendationResponse> {
  return postJson<RecommendationResponse>('/api/ai/mood', params);
}

export async function requestSimilarExplanations(params: {
  sourceMovie: MovieDetail;
  candidateMovies: MovieSummary[];
}): Promise<{ explanations: SimilarityExplanation[] }> {
  return postJson<{ explanations: SimilarityExplanation[] }>('/api/ai/similar-explain', params);
}

export async function requestPreferenceAnalysis(params: {
  preferences: UserPreferences;
  likedMovies: MovieSummary[];
  watchedCount: number;
}): Promise<{
  profileHeadline: string;
  tasteSummary: string;
  recommendedAngles: string[];
}> {
  return postJson('/api/ai/analyze-preferences', params);
}
