import { useCallback, useRef, useState } from 'react';
import type {
  MovieSummary,
  RecommendationResponse,
  UserPreferences,
} from '../types/movie';
import {
  AiServiceError,
  requestAiRecommendations,
  requestMoodRecommendations,
} from '../services/geminiService';

export function useRecommendations(options: {
  preferences: UserPreferences;
  likedMovies: MovieSummary[];
  dislikedIds: number[];
  onSuccess?: (result: RecommendationResponse) => void;
}) {
  const [result, setResult] = useState<RecommendationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const requestSeqRef = useRef(0);

  const runPrompt = useCallback(async (prompt: string, mood?: string) => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError({ message: 'Please describe the kind of movie you want to watch.' });
      return null;
    }
    const seq = ++requestSeqRef.current;
    const { preferences, likedMovies, dislikedIds, onSuccess } = optionsRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await requestAiRecommendations({
        prompt: trimmed,
        mood,
        country: preferences.preferredCountry,
        preferences,
        likedMovies,
        dislikedIds,
      });
      if (seq !== requestSeqRef.current) return null;
      setResult(res);
      onSuccess?.(res);
      return res;
    } catch (err) {
      if (seq !== requestSeqRef.current) return null;
      if (err instanceof AiServiceError) {
        setError({ message: err.message, code: err.code });
      } else {
        setError({
          message: err instanceof Error ? err.message : 'Failed to generate recommendations.',
        });
      }
      return null;
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const runMood = useCallback(async (moodId: string) => {
    const seq = ++requestSeqRef.current;
    const { preferences, likedMovies, dislikedIds, onSuccess } = optionsRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await requestMoodRecommendations({
        moodId,
        country: preferences.preferredCountry,
        preferences,
        likedMovies,
        dislikedIds,
      });
      if (seq !== requestSeqRef.current) return null;
      setResult(res);
      onSuccess?.(res);
      return res;
    } catch (err) {
      if (seq !== requestSeqRef.current) return null;
      if (err instanceof AiServiceError) {
        setError({ message: err.message, code: err.code });
      } else {
        setError({
          message: err instanceof Error ? err.message : 'Failed to load mood recommendations.',
        });
      }
      return null;
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  return {
    result,
    setResult,
    loading,
    error,
    setError,
    runPrompt,
    runMood,
  };
}
