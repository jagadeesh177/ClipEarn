import { CardGridSkeleton, PageHeaderSkeleton } from "@/components/skeletons";
import { Skeleton } from "@/components/ui/primitives";

/** Discover-shaped skeleton: tabs, filters, featured banner, then the grid. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton />
      <div className="mb-4 flex gap-6 border-b border-border pb-3">
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-4 w-14" />)}
      </div>
      <div className="mb-8 flex flex-wrap gap-3">
        <Skeleton className="h-11 w-48 rounded-xl" />
        <Skeleton className="h-11 w-72 rounded-xl" />
      </div>
      <Skeleton className="mb-3 h-5 w-24" />
      <div className="mb-10 flex gap-4 overflow-hidden">
        <Skeleton className="aspect-[16/10] w-[85%] shrink-0 rounded-3xl sm:w-[60%] xl:w-[46%]" />
        <Skeleton className="aspect-[16/10] w-[85%] shrink-0 rounded-3xl sm:w-[60%] xl:w-[46%]" />
      </div>
      <CardGridSkeleton />
    </div>
  );
}
