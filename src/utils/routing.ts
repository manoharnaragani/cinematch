import type { AppPage } from '../types/movie';

export interface ParsedRoute {
  page: AppPage;
  movieId: number | null;
}

const STATIC_ROUTES: Record<string, AppPage> = {
  '': 'home',
  '/': 'home',
  '/discover': 'discover',
  '/recommendations': 'recommendations',
  '/trending': 'trending',
  '/watchlist': 'watchlist',
  '/profile': 'profile',
  '/preferences': 'preferences',
};

export function parseAppRoute(pathname: string): ParsedRoute {
  const cleanPath = (pathname || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  const staticMatch = STATIC_ROUTES[cleanPath];
  if (staticMatch) {
    return { page: staticMatch, movieId: null };
  }

  const movieMatch = cleanPath.match(/^\/movie\/(\d+)$/);
  if (movieMatch) {
    const id = Number(movieMatch[1]);
    if (Number.isInteger(id) && id > 0) {
      return { page: 'movie', movieId: id };
    }
  }

  return { page: 'home', movieId: null };
}

export function buildAppPath(page: AppPage, movieId?: number | null): string {
  switch (page) {
    case 'home':
      return '/';
    case 'discover':
      return '/discover';
    case 'recommendations':
      return '/recommendations';
    case 'trending':
      return '/trending';
    case 'watchlist':
      return '/watchlist';
    case 'profile':
      return '/profile';
    case 'preferences':
      return '/preferences';
    case 'movie':
      return movieId && Number.isInteger(movieId) && movieId > 0 ? `/movie/${movieId}` : '/';
    default:
      return '/';
  }
}
