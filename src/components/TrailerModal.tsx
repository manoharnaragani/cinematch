import { useEffect } from 'react';
import { Film, X } from 'lucide-react';
import { isValidYouTubeKey } from '../utils/security';

interface TrailerModalProps {
  isOpen: boolean;
  movieTitle: string;
  trailerKey: string | null | undefined;
  onClose: () => void;
}

export function TrailerModal({
  isOpen,
  movieTitle,
  trailerKey,
  onClose,
}: TrailerModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const safeTrailerKey = isValidYouTubeKey(trailerKey) ? trailerKey.trim() : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${movieTitle} Trailer`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#0E0E15] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <h2 className="font-display text-base font-semibold text-white truncate">
            {movieTitle} — Official Trailer
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close trailer"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {safeTrailerKey ? (
          <div className="aspect-video w-full bg-black">
            <iframe
              src={`https://www.youtube.com/embed/${encodeURIComponent(safeTrailerKey)}?autoplay=1&rel=0`}
              title={`${movieTitle} official trailer`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-3 p-8 text-center">
            <Film className="h-10 w-10 text-zinc-500" aria-hidden="true" />
            <p className="text-base font-medium text-zinc-200">
              No official YouTube trailer is available for this title.
            </p>
            <p className="text-sm text-zinc-400">
              Explore cast, overview, streaming availability, and similar films on the details page.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
