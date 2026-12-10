import express from 'express';
import {
  discoverMoviesTmdb,
  fetchCategoryMovies,
  fetchMovieDetailTmdb,
  fetchProfileRecommendationsTmdb,
  isTmdbConfigured,
  searchMoviesTmdb,
  searchPeopleTmdb,
  VALID_TMDB_CATEGORIES,
  type TmdbCategory,
} from './tmdbClient';
import {
  fetchWatchProvidersForTitle,
  getWatchProviderDirectory,
} from './tmdbWatchProviders';
import {
  analyzeUserPreferences,
  explainSimilarMovies,
  generateAiRecommendations,
  isGeminiConfigured,
} from './geminiClient';
import { MOOD_OPTIONS, TMDB_GENRES } from '../src/utils/helpers';
import { isOttPlatformId, isSupportedCountry } from '../src/utils/ott';
import type { OttPlatformId, SupportedCountry } from '../src/types/movie';

function parseBoundedInt(raw: unknown, fallback: number, min: number, max: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

function parsePositiveFloat(raw: unknown, min: number, max: number): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) return undefined;
  return num;
}

function isValidPositiveIntId(raw: unknown): number | null {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Health & integration status (boolean flags only, never secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      tmdbConfigured: isTmdbConfigured(),
      geminiConfigured: isGeminiConfigured(),
    });
  });

  app.get('/api/tmdb/genres', (_req, res) => {
    res.json({ genres: TMDB_GENRES });
  });

  app.get('/api/tmdb/providers', async (req, res) => {
    try {
      const regionParam = String(req.query.region || 'IN').toUpperCase();
      const region: SupportedCountry = isSupportedCountry(regionParam) ? regionParam : 'IN';
      const result = await getWatchProviderDirectory(region);
      res.json({ ...result, region });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load watch providers';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/tmdb/category/:category', async (req, res) => {
    try {
      const rawCat = String(req.params.category || '');
      if (!VALID_TMDB_CATEGORIES.includes(rawCat as TmdbCategory)) {
        res.status(400).json({ error: 'Invalid movie category.' });
        return;
      }
      const category = rawCat as TmdbCategory;
      const page = parseBoundedInt(req.query.page, 1, 1, 500);
      const result = await fetchCategoryMovies(category, page);
      res.json(result);
    } catch (error) {
      const errObj = error as Error & { status?: number };
      res.status(errObj.status === 504 ? 504 : 502).json({
        error: errObj.message || 'Failed to load category movies',
      });
    }
  });

  app.get('/api/tmdb/search', async (req, res) => {
    try {
      const query = String(req.query.query || '').trim().slice(0, 100);
      const page = parseBoundedInt(req.query.page, 1, 1, 500);
      const result = await searchMoviesTmdb(query, page);
      res.json(result);
    } catch (error) {
      const errObj = error as Error & { status?: number };
      res.status(errObj.status === 504 ? 504 : 502).json({
        error: errObj.message || 'Search failed',
      });
    }
  });

  app.get('/api/tmdb/people/search', async (req, res) => {
    try {
      const query = String(req.query.query || '').trim().slice(0, 80);
      const roleParam = String(req.query.role || 'all');
      const role =
        roleParam === 'actor' || roleParam === 'director' ? roleParam : 'all';
      const result = await searchPeopleTmdb(query, role);
      res.json(result);
    } catch (error) {
      const errObj = error as Error & { status?: number };
      res.status(errObj.status === 504 ? 504 : 502).json({
        error: errObj.message || 'People search failed',
      });
    }
  });

  app.post('/api/tmdb/profile-recommendations', async (req, res) => {
    try {
      const { preferences, likedMovies, dislikedIds } = req.body || {};
      if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
        res.status(400).json({ error: 'Profile preferences payload is required.' });
        return;
      }
      const result = await fetchProfileRecommendationsTmdb({
        preferences,
        likedMovies: Array.isArray(likedMovies) ? likedMovies.slice(0, 40) : [],
        dislikedIds: Array.isArray(dislikedIds)
          ? dislikedIds.filter((id: unknown) => typeof id === 'number' && Number.isFinite(id)).slice(0, 200)
          : [],
      });
      res.json(result);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to build profile recommendations';
      res.status(502).json({ error: message });
    }
  });

  app.get('/api/tmdb/discover', async (req, res) => {
    try {
      const page = parseBoundedInt(req.query.page, 1, 1, 500);
      const sortByParam = String(req.query.sortBy || 'popularity.desc');
      const sortBy =
        sortByParam === 'vote_average.desc' || sortByParam === 'primary_release_date.desc'
          ? sortByParam
          : 'popularity.desc';

      const regionParam = String(req.query.watchRegion || 'IN').toUpperCase();
      const watchRegion: SupportedCountry = isSupportedCountry(regionParam) ? regionParam : 'IN';
      const ottParam = req.query.ottPlatform ? String(req.query.ottPlatform) : 'all';
      const ottPlatform =
        ottParam === 'my_subscriptions' || isOttPlatformId(ottParam) ? ottParam : 'all';
      const subscribedOtts: OttPlatformId[] = req.query.subscribedOtts
        ? String(req.query.subscribedOtts)
            .split(',')
            .map((s) => s.trim())
            .filter(isOttPlatformId)
        : [];

      const rawGenreId = req.query.genreId ? isValidPositiveIntId(req.query.genreId) : null;
      const rawYear = req.query.year ? String(req.query.year).trim() : '';
      const year = /^(19|20)\d{2}$/.test(rawYear) ? rawYear : undefined;
      const rawLang = req.query.language ? String(req.query.language).trim() : undefined;
      const language =
        rawLang && /^[a-zA-Z]{2,10}$/.test(rawLang) ? rawLang.toLowerCase() : undefined;
      const minRating = parsePositiveFloat(req.query.minRating, 0, 10);
      const minPopularity = parsePositiveFloat(req.query.minPopularity, 0, 100000);
      const rawCat = req.query.category ? String(req.query.category).trim() : undefined;
      const category =
        rawCat && ['popular', 'top_rated', 'now_playing', 'upcoming'].includes(rawCat)
          ? rawCat
          : undefined;

      const result = await discoverMoviesTmdb(
        {
          genreId: rawGenreId ?? undefined,
          language,
          year,
          minRating,
          minPopularity,
          category,
          watchRegion,
          ottPlatform,
          subscribedOtts,
          sortBy,
        },
        page
      );
      res.json(result);
    } catch (error) {
      const errObj = error as Error & { status?: number };
      res.status(errObj.status === 504 ? 504 : 502).json({
        error: errObj.message || 'Discover failed',
      });
    }
  });

  app.get('/api/tmdb/movie/:id/watch-providers', async (req, res) => {
    try {
      const id = isValidPositiveIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid movie ID' });
        return;
      }
      const countryParam = String(req.query.country || 'IN').toUpperCase();
      const country: SupportedCountry = isSupportedCountry(countryParam) ? countryParam : 'IN';
      const availability = await fetchWatchProvidersForTitle('movie', id, country, {
        throwOnError: true,
      });
      res.json(availability);
    } catch (error) {
      const errObj = error as Error & { status?: number };
      const status = errObj.status === 429 ? 429 : errObj.status === 404 ? 404 : 502;
      res.status(status).json({ error: errObj.message || 'Failed to fetch watch providers' });
    }
  });

  app.get('/api/tmdb/tv/:id/watch-providers', async (req, res) => {
    try {
      const id = isValidPositiveIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid TV show ID' });
        return;
      }
      const countryParam = String(req.query.country || 'IN').toUpperCase();
      const country: SupportedCountry = isSupportedCountry(countryParam) ? countryParam : 'IN';
      const availability = await fetchWatchProvidersForTitle('tv', id, country, {
        throwOnError: true,
      });
      res.json(availability);
    } catch (error) {
      const errObj = error as Error & { status?: number };
      const status = errObj.status === 429 ? 429 : errObj.status === 404 ? 404 : 502;
      res.status(status).json({ error: errObj.message || 'Failed to fetch TV watch providers' });
    }
  });

  app.get('/api/tmdb/movie/:id', async (req, res) => {
    try {
      const id = isValidPositiveIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid movie ID' });
        return;
      }
      const countryParam = String(req.query.country || 'IN').toUpperCase();
      const country: SupportedCountry = isSupportedCountry(countryParam) ? countryParam : 'IN';
      const [result, watchAvailability] = await Promise.all([
        fetchMovieDetailTmdb(id),
        fetchWatchProvidersForTitle('movie', id, country),
      ]);
      if (!result.movie) {
        res.status(404).json({ error: 'Movie not found' });
        return;
      }
      res.json({ ...result, watchAvailability });
    } catch (error) {
      const errObj = error as Error & { status?: number };
      const status = errObj.status === 404 ? 404 : errObj.status === 504 ? 504 : 502;
      res.status(status).json({ error: errObj.message || 'Failed to fetch movie details' });
    }
  });

  app.post('/api/ai/recommend', async (req, res) => {
    try {
      const { prompt, mood, country, preferences, likedMovies, dislikedIds } = req.body || {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Please describe what kind of movie you are looking for.' });
        return;
      }
      const countryParam = typeof country === 'string' ? country.toUpperCase() : undefined;
      const result = await generateAiRecommendations({
        prompt: prompt.trim().slice(0, 600),
        mood: typeof mood === 'string' ? mood.slice(0, 60) : undefined,
        country: isSupportedCountry(countryParam) ? countryParam : undefined,
        preferences:
          preferences && typeof preferences === 'object' && !Array.isArray(preferences)
            ? preferences
            : undefined,
        likedMovies: Array.isArray(likedMovies) ? likedMovies.slice(0, 20) : [],
        dislikedIds: Array.isArray(dislikedIds)
          ? dislikedIds.filter((id: unknown) => typeof id === 'number' && Number.isFinite(id)).slice(0, 200)
          : [],
      });
      res.json(result);
    } catch (error) {
      const errObj = error as Error & { status?: number; code?: string };
      res.status(errObj.status || 500).json({
        error: errObj.message || 'AI recommendation failed.',
        code: errObj.code || 'AI_ERROR',
      });
    }
  });

  app.post('/api/ai/mood', async (req, res) => {
    try {
      const { moodId, country, preferences, likedMovies, dislikedIds } = req.body || {};
      const moodOption = MOOD_OPTIONS.find((m) => m.id === moodId);
      if (!moodOption) {
        res.status(400).json({ error: 'Invalid mood selection.' });
        return;
      }
      const countryParam = typeof country === 'string' ? country.toUpperCase() : undefined;
      const prompt = `Recommend movies that fit a "${moodOption.label}" mood (${moodOption.promptHint}).`;
      const result = await generateAiRecommendations({
        prompt,
        mood: moodOption.label,
        country: isSupportedCountry(countryParam) ? countryParam : undefined,
        preferences:
          preferences && typeof preferences === 'object' && !Array.isArray(preferences)
            ? preferences
            : undefined,
        likedMovies: Array.isArray(likedMovies) ? likedMovies.slice(0, 20) : [],
        dislikedIds: Array.isArray(dislikedIds)
          ? dislikedIds.filter((id: unknown) => typeof id === 'number' && Number.isFinite(id)).slice(0, 200)
          : [],
      });
      res.json(result);
    } catch (error) {
      const errObj = error as Error & { status?: number; code?: string };
      res.status(errObj.status || 500).json({
        error: errObj.message || 'Mood recommendation failed.',
        code: errObj.code || 'AI_ERROR',
      });
    }
  });

  app.post('/api/ai/similar-explain', async (req, res) => {
    try {
      const { sourceMovie, candidateMovies } = req.body || {};
      if (
        !sourceMovie ||
        typeof sourceMovie !== 'object' ||
        typeof sourceMovie.id !== 'number' ||
        typeof sourceMovie.title !== 'string' ||
        !Array.isArray(candidateMovies)
      ) {
        res.status(400).json({ error: 'Source movie and candidate movies are required.' });
        return;
      }
      const explanations = await explainSimilarMovies(sourceMovie, candidateMovies.slice(0, 6));
      res.json({ explanations });
    } catch (error) {
      const errObj = error as Error & { status?: number; code?: string };
      res.status(errObj.status || 500).json({
        error: errObj.message || 'Similarity analysis failed.',
        code: errObj.code || 'AI_ERROR',
      });
    }
  });

  app.post('/api/ai/analyze-preferences', async (req, res) => {
    try {
      const { preferences, likedMovies, watchedCount } = req.body || {};
      if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
        res.status(400).json({ error: 'User preferences are required.' });
        return;
      }
      const analysis = await analyzeUserPreferences({
        preferences,
        likedMovies: Array.isArray(likedMovies) ? likedMovies.slice(0, 20) : [],
        watchedCount: parseBoundedInt(watchedCount, 0, 0, 100000),
      });
      res.json(analysis);
    } catch (error) {
      const errObj = error as Error & { status?: number; code?: string };
      res.status(errObj.status || 500).json({
        error: errObj.message || 'Preference analysis failed.',
        code: errObj.code || 'AI_ERROR',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(
    (
      err: Error & { status?: number },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      res.status(status).json({ error: status === 400 ? 'Invalid request payload.' : 'Internal server error.' });
    }
  );

  return app;
}
