import { PageHeaderSkeleton, StatGridSkeleton, ListSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton />
      <StatGridSkeleton />
      <div className="mt-6"><ListSkeleton count={2} /></div>
    </div>
  );
}
