export function CarouselSkeleton() {
  return (
    <div className="flex gap-4 overflow-hidden">
      {Array.from({ length: 7 }).map((_, idx) => (
        <div key={idx} className="w-[164px] sm:w-[184px] shrink-0 animate-pulse">
          <div className="aspect-[2/3] w-full rounded-xl bg-white/5" />
          <div className="mt-2.5 h-4 w-3/4 rounded bg-white/10" />
          <div className="mt-1.5 h-3 w-1/2 rounded bg-white/5" />
        </div>
      ))}
    </div>
  );
}

export function GridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="animate-pulse">
          <div className="aspect-[2/3] w-full rounded-xl bg-white/5" />
          <div className="mt-2.5 h-4 w-3/4 rounded bg-white/10" />
          <div className="mt-1.5 h-3 w-1/2 rounded bg-white/5" />
        </div>
      ))}
    </div>
  );
}
