import { PageHeaderSkeleton, StatGridSkeleton, TableSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton />
      <StatGridSkeleton count={8} />
      <div className="mt-6"><TableSkeleton rows={6} cols={4} /></div>
    </div>
  );
}
