import { Skeleton } from '@/components/ui/skeleton';

export function QueueSkeleton() {
  return (
    <div role="status" className="flex flex-col gap-4 motion-reduce:**:animate-none">
      <span className="sr-only">Loading work…</span>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 @2xl:grid-cols-4 @2xl:gap-x-4">
        {[1, 2, 3, 4].map((id) => (
          <Skeleton key={id} className="h-11 @3xl:h-13" />
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-xl border p-4">
        <Skeleton className="h-9 w-full max-w-72" />
        {[1, 2, 3, 4, 5, 6].map((id) => (
          <Skeleton key={id} className="h-11" />
        ))}
      </div>
    </div>
  );
}
