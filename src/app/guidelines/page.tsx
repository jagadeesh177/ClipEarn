import type { Metadata } from "next";
import { GuidelinesContent } from "@/components/guidelines-content";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";

export const metadata: Metadata = { title: "Guidelines" };

export default function PublicGuidelines() {
  return (
    <div>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-12">
        <h1 className="mb-8 text-3xl font-semibold tracking-tight">Clipper guidelines</h1>
        <GuidelinesContent />
      </main>
      <SiteFooter />
    </div>
  );
}
