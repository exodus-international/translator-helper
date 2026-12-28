import { Skeleton } from '@/components/ui/skeleton';
import { QueueSkeleton } from './queue-skeleton';

export default function DashboardLoading() {
  return (
    <div className="@container mx-auto flex w-full max-w-[90rem] flex-col gap-4 px-4 py-6 lg:px-6 motion-reduce:**:animate-none">
      <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-center @2xl:justify-between">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-11 w-full max-w-72" />
      </div>
      <QueueSkeleton />
      <Skeleton className="mt-3 h-7 w-32" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-4">
        {[1, 2, 3, 4].map((id) => (
          <Skeleton key={id} className="h-44" />
        ))}
      </div>
    </div>
  );
}
