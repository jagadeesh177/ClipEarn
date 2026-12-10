import { PageHeaderSkeleton, TableSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton />
      <TableSkeleton rows={3} cols={2} />
      <div className="mt-6"><TableSkeleton rows={4} cols={2} /></div>
    </div>
  );
}
