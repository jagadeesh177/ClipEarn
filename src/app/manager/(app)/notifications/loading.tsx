import { PageHeaderSkeleton, ListSkeleton } from "@/components/skeletons";

/** Page-shaped skeleton shown while this page's data loads. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <PageHeaderSkeleton action />
      <ListSkeleton count={6} />
    </div>
  );
}
