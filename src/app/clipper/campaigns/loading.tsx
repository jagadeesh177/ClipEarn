import { PageHeaderSkeleton, StatGridSkeleton, FilterBarSkeleton, CardGridSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton />
      <div className="mb-6"><StatGridSkeleton count={2} /></div>
      <FilterBarSkeleton />
      <CardGridSkeleton />
    </div>
  );
}
