import { BarChart3, ClipboardCheck, Coins, FileSpreadsheet, ShieldCheck, Target } from "lucide-react";
import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { Card } from "@/components/ui/primitives";
import { buttonClass } from "@/components/ui/primitives";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "For Brands" };
export const dynamic = "force-dynamic";

const points = [
  { icon: Target, t: "You set the brief", b: "Required content, hashtags, mentions, length, prohibited content — every clip is reviewed against it." },
  { icon: Coins, t: "Pay per verified view", b: "Set a CPM and a budget. Earnings are only generated from approved clips, from platform-reported views." },
  { icon: ShieldCheck, t: "Budget can't be exceeded", b: "Spend is capped transactionally at your budget. When it's reached, earning stops automatically." },
  { icon: ClipboardCheck, t: "Fraud controls", b: "Account ownership verification, duplicate detection, view-spike flags and human review." },
  { icon: BarChart3, t: "Performance over time", b: "Views, spend, cost per view and top clippers by platform." },
  { icon: FileSpreadsheet, t: "Exportable reporting", b: "Per-clip CSV exports for your records." },
];

export default function BrandsPage() {
  const email = env().BRAND_CONTACT_EMAIL;
  return (
    <div className="bg-grid">
      <SiteHeader />
      <section className="mx-auto max-w-4xl px-4 py-20 text-center">
        <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">Promote your content with ClipEarn</h1>
        <p className="mx-auto mt-4 max-w-2xl text-muted">
          We run clipping campaigns for brands: a network of short-form creators turns your long-form content, launches and moments into clips on
          TikTok, Instagram and YouTube — and you only pay for verified views.
        </p>
        <a href={`mailto:${email}?subject=${encodeURIComponent("Campaign enquiry")}`} className={buttonClass({ size: "lg" }) + " mt-8"}>
          Talk to our team
        </a>
        <p className="mt-3 text-xs text-muted">{email}</p>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-24 md:grid-cols-3">
        {points.map(({ icon: Icon, t, b }) => (
          <Card key={t} className="p-6">
            <Icon className="text-brand" size={22} />
            <h3 className="mt-4 font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-muted">{b}</p>
          </Card>
        ))}
      </section>
      <SiteFooter />
    </div>
  );
}
