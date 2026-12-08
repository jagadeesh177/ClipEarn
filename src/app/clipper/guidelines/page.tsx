import type { Metadata } from "next";
import { GuidelinesContent } from "@/components/guidelines-content";
import { PageHeader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Guidelines" };

export default function Page() {
  return (
    <>
      <PageHeader title="Guidelines" description="How ClipEarn works, how you're paid, and the rules that keep it fair." />
      <GuidelinesContent />
    </>
  );
}
