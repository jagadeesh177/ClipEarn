import { PageHeaderSkeleton, StatGridSkeleton, FilterBarSkeleton, TableSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton />
      <div className="mb-6"><StatGridSkeleton count={2} /></div>
      <FilterBarSkeleton fields={1} />
      <TableSkeleton rows={8} cols={9} />
    </div>
  );
}
