import { notFound } from "next/navigation";
import { FeedbackGallery } from "@/components/dev/feedback-gallery";
import {
  CardGridSkeleton,
  ChartSkeleton,
  DetailSkeleton,
  FilterBarSkeleton,
  ListSkeleton,
  PageHeaderSkeleton,
  StatGridSkeleton,
  TableSkeleton,
} from "@/components/skeletons";

export const dynamic = "force-dynamic";

/**
 * DEVELOPMENT ONLY component gallery for the three feedback levels (button spinner,
 * skeletons, toasts). Needs no database. Returns 404 in production.
 */
export default function DevUiGallery() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main className="mx-auto max-w-6xl space-y-10 px-4 py-10">
      <h1 className="text-2xl font-semibold">Feedback components (dev only)</h1>
      <FeedbackGallery />
      <section id="skeletons" className="space-y-6">
        <h2 className="text-lg font-semibold">Skeletons</h2>
        <PageHeaderSkeleton action />
        <StatGridSkeleton />
        <FilterBarSkeleton />
        <TableSkeleton rows={4} cols={5} />
        <CardGridSkeleton count={3} />
        <ListSkeleton count={2} />
        <ChartSkeleton />
        <DetailSkeleton />
      </section>
    </main>
  );
}
