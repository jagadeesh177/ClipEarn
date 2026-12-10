import { PageHeaderSkeleton, TableSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton />
      <TableSkeleton rows={10} cols={5} />
    </div>
  );
}
