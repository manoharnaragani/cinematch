const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

export function getTmdbApiKey(): string | undefined {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key || key === 'MY_TMDB_API_KEY') return undefined;
  return key;
}

export function getTmdbReadToken(): string | undefined {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  if (!token) return undefined;
  return token;
}

export function isTmdbConfigured(): boolean {
  return Boolean(getTmdbApiKey() || getTmdbReadToken());
}

export async function tmdbFetch<T>(
  endpoint: string,
  params: Record<string, string | number | undefined> = {},
  attempt = 0
): Promise<T> {
  const apiKey = getTmdbApiKey();
  const readToken = getTmdbReadToken();

  if (!apiKey && !readToken) {
    throw new Error('TMDB_NOT_CONFIGURED');
  }

  const url = new URL(`${TMDB_BASE_URL}${endpoint}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      url.searchParams.set(k, String(v));
    }
  }
  if (apiKey && !readToken) {
    url.searchParams.set('api_key', apiKey);
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (readToken) {
    headers.Authorization = `Bearer ${readToken}`;
  }

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers,
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError');
    const err = new Error(
      isTimeout
        ? 'TMDB request timed out. Please try again.'
        : 'Unable to reach TMDB service. Please try again.'
    );
    (err as Error & { status?: number }).status = isTimeout ? 504 : 502;
    throw err;
  }

  if (response.status === 429 && attempt < 2) {
    const retryAfter = Number(response.headers.get('retry-after') || '1');
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(Math.max(retryAfter, 0.5) * 1000, 2500))
    );
    return tmdbFetch<T>(endpoint, params, attempt + 1);
  }

  if (!response.ok) {
    const bodyText = await response.text().catch(() => '');
    let upstreamMessage = response.statusText || 'Request failed';
    try {
      const parsed = JSON.parse(bodyText) as { status_message?: string };
      if (parsed?.status_message) {
        upstreamMessage = parsed.status_message;
      }
    } catch {
      // Never reflect raw HTML or unparsed upstream bodies
    }
    const sanitized = String(upstreamMessage)
      .replace(/([?&]api_key=)[^&\s]+/gi, '$1[redacted]')
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
      .replace(/[\r\n]+/g, ' ')
      .slice(0, 180);
    const err = new Error(`TMDB request failed (${response.status}): ${sanitized}`);
    (err as Error & { status?: number }).status = response.status;
    throw err;
  }

  return (await response.json()) as T;
}
