# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unvalidated Embed Parameter | `src/components/TrailerModal.tsx` | 29 | A YouTube `trailerKey` from API payloads or stored state was interpolated into an iframe `embed/` URL without format checks, allowing path or query parameter injection. | Medium | Fixed | Added `isValidYouTubeKey` (`/^[a-zA-Z0-9_-]{6,20}$/`) validation on both server (`server/tmdbClient.ts`) and client (`TrailerModal.tsx`) plus `encodeURIComponent`, falling back to a safe non-iframe placeholder if invalid. |
| Unsafe Image URLs & Corrupted Local Storage | `src/hooks/useWatchlist.ts` | 47 | Stored browser state (`localStorage`) for movies, profile actors/directors, and recommendation history was read without schema or URL protocol checks, allowing `javascript:` or `data:` image URLs or malformed entries to enter React state. | Medium | Fixed | Added `isSafeImageUrl` (`https://`, `http://`, or relative `/`) and schema sanitizers (`sanitizeMovieArray`, `sanitizeRecommendationHistory`, `normalizeProfilePreferences`) across `localStorage` hydration and poster/backdrop/avatar renderers (`MoviePoster.tsx`, `HeroSection.tsx`, `MovieDetails.tsx`, `Profile.tsx`). |
| Unbounded API Parameters & Raw Upstream Errors | `server.ts` | 94 | `/api/tmdb/category/:category` accepted arbitrary strings, `/api/tmdb/*` IDs and query bounds were loosely checked, and upstream TMDB error payloads could expose raw upstream response text or lack timeouts. | Medium | Fixed | Enforced strict `VALID_TMDB_CATEGORIES` allowlisting (`400`), positive-integer ID checks, bounded `page`/`minRating`/`year`/`language` parsing, HTTP security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), `x-powered-by` removal, 10s request timeouts, and sanitized JSON error extraction (`server/tmdbHttp.ts`). |
| Partial Preference Null Crash on AI Endpoints | `server/geminiClient.ts` | 254 | Partial `preferences` objects omitting `favoriteGenres`, `preferredLanguages`, or `preferredMovieTypes` caused `.join()` to throw a `500` `TypeError` on `/api/ai/recommend` and `/api/ai/analyze-preferences`. | Medium | Fixed | Added `safeStringList` runtime array normalization before formatting preference prompts in `generateAiRecommendations` and `analyzeUserPreferences`. |
| Unrequested OTT Filtering via Model Output | `server/geminiClient.ts` | 379 | Structured output generation could populate `requestedOtts` with all 9 canonical OTT IDs even when the prompt named no streaming platform, overly restricting verified results. | Low | Fixed | Clarified structured-output prompt instructions to return `[]` unless explicitly named, and gated model `requestedOtts` values against explicit OTT intent cues in the user prompt. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/tmdbHttp.ts`, `server/geminiClient.ts` | `TMDB_API_KEY`, `TMDB_READ_ACCESS_TOKEN`, and `GEMINI_API_KEY` are read strictly from server-side `process.env`, never exposed by `/api/health` (which returns booleans only), and never bundled into client code. |
| Outbound Redirects | `src/services/ottRedirectService.ts` | OTT watch links enforce `isTrustedHttpsUrl` allowlisting (only verified `https://` TMDB/JustWatch URLs), never guess or interpolate title URLs, and open external links with `noopener,noreferrer`. |
| AI Output Grounding | `src/utils/helpers.ts`, `server/geminiClient.ts` | `validateRecommendationsAgainstPool` drops any fabricated or unverified movie IDs from model responses and attaches only live TMDB Watch Provider records. |
| Dependencies | `package.json`, `bun.lock` | `bun audit` verified 0 known vulnerabilities across 261 resolved dependencies. |

---

## PoC Verification

### 1. YouTube Trailer Key Injection Defense

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Embed URL Parameter |
| Impact | Medium |
| Affected File | `src/components/TrailerModal.tsx:29` |
| Test Scenario | `trailerKey = "../../watch?v=x&autoplay=0#evil"` or `"dQw4w9WgXcQ&list=PLevil"` |

#### How It Was Fixed
Trailer keys are validated on both backend extraction (`server/tmdbClient.ts`) and frontend rendering (`src/components/TrailerModal.tsx`) using `isValidYouTubeKey`, which requires an exact 6-to-20 character `[a-zA-Z0-9_-]` token. Only validated keys are encoded into the `https://www.youtube.com/embed/` URL.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malformed key `"dQw4w9WgXcQ&list=PLevil"` is passed to `TrailerModal` | Enters component render at `src/components/TrailerModal.tsx:29` |
| 2 | `isValidYouTubeKey(trailerKey)` evaluates `/^[a-zA-Z0-9_-]{6,20}$/` | Returns `false` because `&` and `=` are rejected |
| 3 | `safeTrailerKey` resolves to `null`; conditional branch at line 57 skips `<iframe>` and renders fallback message | **Handled Safely** |

#### Conclusion
**Fix Verified** - Only strict alphanumeric/underscore/hyphen YouTube video IDs can reach the iframe `src` attribute, verified in unit tests (`src/utils/security.test.ts`) and live browser playback (`https://www.youtube.com/embed/PG5c2GgkA2w?autoplay=1&rel=0`).

---

### 2. Unsafe URL & Corrupted `localStorage` Sanitization

#### Summary
| Field | Value |
|---|---|
| Issue Type | Client Storage Integrity & Unsafe URL Scheme Handling |
| Impact | Medium |
| Affected File | `src/hooks/useWatchlist.ts:47`, `src/components/MoviePoster.tsx:61` |
| Test Scenario | Injecting `{ posterUrl: "javascript:alert(1)", backdropUrl: "data:text/html,xss" }` and `{ favoriteActors: [{ id: 123, name: "Cillian Murphy", profileUrl: "javascript:alert(2)" }, null], preferredRating: 999, preferredCountry: "XX" }` into `localStorage` and reloading `/profile` |

#### How It Was Fixed
Every `localStorage` bucket passes through typed schema sanitizers (`sanitizeMovieArray`, `sanitizeNumberArray`, `sanitizeStringArray`, `sanitizeRecommendationHistory`, `normalizeProfilePreferences`) on initialization, and image renderers re-check `isSafeImageUrl` so non-HTTP(S)/non-relative URLs never bind to `<img src>`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Browser reloads `/profile` with tampered JSON in `localStorage` | `readStorage` parses JSON at `src/hooks/useWatchlist.ts:31` |
| 2 | `sanitizeMovieArray` and `normalizeProfilePreferences` invoke `isSafeImageUrl` and bounded range checks | `javascript:` / `data:` URLs are nulled, `null` records are dropped, `preferredRating` clamps to `0..10`, `preferredCountry` falls back to `'IN'` |
| 3 | `MoviePoster.tsx:61` and `Profile.tsx:622` check `isSafeImageUrl` before rendering `<img>` | `img[src^="javascript:"], img[src^="data:"]` count in DOM is `0` with zero console/page errors (**Handled Safely**) |

#### Conclusion
**Fix Verified** - Corrupted or maliciously crafted `localStorage` payloads are stripped at hydration and render boundaries without crashing React or rendering unsafe image schemes.

---

### 3. API Category Allowlisting & Partial Preferences Safety

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Route Parameter & Unhandled TypeError Crash |
| Impact | Medium |
| Affected File | `server.ts:94`, `server/geminiClient.ts:254` |
| Test Scenario | `GET /api/tmdb/category/invalid` and `POST /api/ai/recommend` with `{ prompt: "...", preferences: { preferredCountry: "IN", preferredRating: 7 } }` |

#### How It Was Fixed
Category routes validate against `VALID_TMDB_CATEGORIES` before reaching `fetchCategoryMovies`, and `server/geminiClient.ts` normalizes optional array fields with `safeStringList` before calling `.join()`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request `GET /api/tmdb/category/invalid` hits Express handler at `server.ts:91` | Checked at `server.ts:94` against `VALID_TMDB_CATEGORIES` -> immediately returns HTTP `400` |
| 2 | Request `POST /api/ai/recommend` with partial preferences enters `generateAiRecommendations` | `safeStringList` at `server/geminiClient.ts:255-257` converts missing arrays to `[]` |
| 3 | Prompt builds cleanly and returns verified movie recommendations | HTTP `200 OK` with zero unhandled exceptions (**Handled Safely**) |

#### Conclusion
**Fix Verified** - Invalid category strings fail fast with HTTP `400`, and partial preference payloads succeed cleanly with HTTP `200`.
