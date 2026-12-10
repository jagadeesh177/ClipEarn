import { PageHeaderSkeleton, StatGridSkeleton, ChartSkeleton, TableSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton action />
      <StatGridSkeleton count={8} />
      <ChartSkeleton />
      <div className="mt-6 grid gap-6 lg:grid-cols-2"><TableSkeleton rows={6} cols={5} /><TableSkeleton rows={4} cols={3} /></div>
    </div>
  );
}
