import { PageHeaderSkeleton, StatGridSkeleton, TableSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton />
      <StatGridSkeleton />
      <div className="mt-6 grid gap-6 lg:grid-cols-3"><div className="lg:col-span-2"><TableSkeleton rows={4} cols={3} /></div><TableSkeleton rows={4} cols={1} /></div>
      <div className="mt-6"><TableSkeleton rows={5} cols={5} /></div>
    </div>
  );
}
