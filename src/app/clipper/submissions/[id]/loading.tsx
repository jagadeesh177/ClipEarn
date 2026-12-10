import { PageHeaderSkeleton, ListSkeleton, TableSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton />
      <ListSkeleton count={1} />
      <div className="mt-6 grid gap-6 lg:grid-cols-2"><TableSkeleton rows={6} cols={3} /><TableSkeleton rows={6} cols={4} /></div>
    </div>
  );
}
