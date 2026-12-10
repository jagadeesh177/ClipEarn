import { PageHeaderSkeleton, FilterBarSkeleton, TableSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton />
      <FilterBarSkeleton fields={1} />
      <TableSkeleton rows={12} cols={6} />
    </div>
  );
}
