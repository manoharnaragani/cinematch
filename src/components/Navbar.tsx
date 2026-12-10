import { useState } from 'react';
import { Clapperboard, Globe, Menu, Search, User, X } from 'lucide-react';
import type { AppPage, SupportedCountry } from '../types/movie';
import { SUPPORTED_COUNTRIES } from '../utils/ott';

interface NavbarProps {
  currentPage: AppPage;
  watchlistCount: number;
  country: SupportedCountry;
  displayName?: string;
  onChangeCountry: (country: SupportedCountry) => void;
  onNavigate: (page: AppPage) => void;
  onOpenSearch: () => void;
}

const NAV_ITEMS: Array<{ id: AppPage; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'discover', label: 'Discover' },
  { id: 'recommendations', label: 'AI Picks' },
  { id: 'trending', label: 'Trending' },
  { id: 'watchlist', label: 'Watchlist' },
];

export function Navbar({
  currentPage,
  watchlistCount,
  country,
  displayName,
  onChangeCountry,
  onNavigate,
  onOpenSearch,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (page: AppPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#08080B]/92 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#E5B869]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5B869]/35 bg-[#E5B869]/10 text-[#E5B869]">
            <Clapperboard className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-editorial text-2xl tracking-tight text-[#F4F1EA]">
            CineMatch
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[#F4F1EA]' : 'text-zinc-400 hover:text-[#F4F1EA]'
                }`}
              >
                {item.label}
                {item.id === 'watchlist' && watchlistCount > 0 ? ` (${watchlistCount})` : ''}
                {active && (
                  <span
                    className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#E5B869]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Region, Search & User Profile */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative hidden sm:flex items-center">
            <Globe
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#E5B869]"
              aria-hidden="true"
            />
            <select
              aria-label="Streaming region"
              value={country}
              onChange={(e) => onChangeCountry(e.target.value as SupportedCountry)}
              className="h-9 rounded-lg border border-transparent bg-transparent pl-7 pr-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/[0.05] hover:text-[#F4F1EA] focus:border-[#E5B869]/50 focus:bg-[#0E0E12] focus:outline-none"
            >
              {SUPPORTED_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code} className="bg-[#0E0E12] text-[#F4F1EA]">
                  {c.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search movies"
            className="inline-flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm text-zinc-300 transition-colors hover:bg-white/[0.05] hover:text-[#F4F1EA] whitespace-nowrap shrink-0"
          >
            <Search className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
          </button>

          <button
            type="button"
            onClick={() => handleNav('profile')}
            aria-label="User profile and personalized suggestions"
            className={`inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              currentPage === 'profile' || currentPage === 'preferences'
                ? 'border-[#E5B869]/60 bg-[#E5B869]/15 text-[#F4F1EA]'
                : 'border-white/[0.1] bg-white/[0.03] text-zinc-300 hover:border-[#E5B869]/40 hover:text-[#F4F1EA]'
            }`}
          >
            <User className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
            <span className="hidden lg:inline max-w-[110px] truncate">
              {displayName?.trim() || 'Profile'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.1] bg-[#0E0E12] text-zinc-200 md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          className="border-t border-white/[0.08] bg-[#0B0B0F] px-4 py-3 md:hidden"
          aria-label="Mobile navigation"
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex h-11 items-center justify-between rounded-lg px-3 text-sm font-medium ${
                    active
                      ? 'bg-[#E5B869]/15 text-[#F4F1EA]'
                      : 'text-zinc-300 hover:bg-white/5 hover:text-[#F4F1EA]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'watchlist' && watchlistCount > 0 && (
                    <span className="font-mono text-xs text-[#E5B869]">{watchlistCount}</span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className={`flex h-11 items-center justify-between rounded-lg px-3 text-sm font-medium ${
                currentPage === 'profile' || currentPage === 'preferences'
                  ? 'bg-[#E5B869]/15 text-[#F4F1EA]'
                  : 'text-zinc-300 hover:bg-white/5 hover:text-[#F4F1EA]'
              }`}
            >
              <span>{displayName?.trim() ? `${displayName.trim()} (Profile)` : 'My Profile'}</span>
            </button>

            <div className="mt-2 flex items-center justify-between border-t border-white/[0.08] pt-3">
              <label htmlFor="mobile-region-select" className="text-xs font-medium text-zinc-400">
                Streaming Region
              </label>
              <select
                id="mobile-region-select"
                value={country}
                onChange={(e) => onChangeCountry(e.target.value as SupportedCountry)}
                className="h-9 rounded-lg border border-white/10 bg-[#0E0E12] px-3 text-xs font-semibold text-[#F4F1EA]"
              >
                {SUPPORTED_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
