import { BadgeCheck, ShieldCheck, Sparkles, Upload, Wallet } from "lucide-react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { CampaignTile } from "@/components/discover/campaign-tile";
import type { DiscoverCampaign } from "@/components/discover/types";
import { PlatformIcon } from "@/components/ui/platform";
import { Card, LinkButton } from "@/components/ui/primitives";
import { PLATFORM_NAME } from "@/lib/labels";
import { db } from "@/server/db";
import { logger } from "@/server/logger";

export const dynamic = "force-dynamic";

async function liveCampaigns() {
  try {
    return await db.campaign.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      take: 6,
      select: { id: true, name: true, brandName: true, imageUrl: true, category: true, createdAt: true, cpm: true, totalBudget: true, usedBudget: true, allowedPlatforms: true },
    });
  } catch (e) {
    logger.warn("landing: could not load campaigns", { error: e });
    return [];
  }
}

const faqs = [
  ["Is ClipEarn free to join?", "Yes. Clippers never pay to join. A small platform fee (shown on your Earnings page) is deducted when you withdraw."],
  ["How are earnings calculated?", "Each campaign sets a CPM — dollars per 1,000 eligible views. A clip with 250,000 eligible views on a $2 CPM campaign earns $500. Rates are locked in when views become eligible."],
  ["What is an eligible view?", "Views counted on approved clips according to the campaign's rule — usually views gained after you submit — up to any per-clip cap. Pending or rejected clips never earn."],
  ["How often do views update?", "Approved clips are synced from the platform's official API roughly every 8 hours. Every reading is stored so your history is auditable."],
  ["Why do I need to verify my account?", "So nobody can claim your videos — or theirs. You add a one-time code to your bio; we confirm it through the platform's API and the code is then discarded."],
  ["When can I withdraw?", "Once you reach a campaign's minimum approved-views threshold, those earnings unlock. Request a payout from the Earnings page; staff process it and you get a transaction reference."],
];

function toTile(c: Awaited<ReturnType<typeof liveCampaigns>>[number]): DiscoverCampaign {
  const left = c.totalBudget.sub(c.usedBudget);
  return {
    id: c.id,
    name: c.name,
    brandName: c.brandName,
    imageUrl: c.imageUrl,
    category: c.category,
    createdAt: c.createdAt.toISOString(),
    allowedPlatforms: c.allowedPlatforms,
    payPerMillion: c.cpm.mul(1000).toFixed(2),
    remaining: (left.isNegative() ? left.mul(0) : left).toFixed(2),
    usedPct: c.totalBudget.gt(0) ? c.usedBudget.div(c.totalBudget).mul(100).toNumber() : 0,
    joined: false,
  };
}

const checks: [string, string, "ok" | "brand"][] = [
  ["Account ownership", "Verified", "ok"],
  ["Matches the brief", "Approved", "ok"],
  ["Views from platform API", "Synced", "ok"],
  ["Budget available", "Reserved", "ok"],
  ["Re-check", "Every 8h", "brand"],
];

export default async function Landing() {
  const campaigns = (await liveCampaigns()).map(toTile);
  return (
    <div className="bg-grid">
      <SiteHeader />

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 md:pt-24">
        <div className="mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted">
            <Sparkles size={14} className="text-brand" /> TikTok · Instagram · YouTube
          </span>
          <h1 className="mt-6 text-5xl font-extrabold leading-[1.05] tracking-tight md:text-7xl">
            Get paid for <br className="hidden sm:block" />
            <span className="text-brand-ink">every view.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base text-muted md:text-lg">
            Pick a brand campaign, post clips on your own accounts, and earn for every verified view. No follower minimums — your views do the talking.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <LinkButton href="/login" size="lg">Start clipping</LinkButton>
            <LinkButton href="/brands" size="lg" variant="secondary">Launch a campaign</LinkButton>
          </div>
        </div>
      </section>

      {/* Live campaigns */}
      <section id="campaigns" className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-20">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">Live campaigns</h2>
            <p className="mt-1 text-sm text-muted">Pay per 1M views and budget left, updated live.</p>
          </div>
          <Link href="/login" className="text-sm font-medium text-brand-ink hover:underline">See all →</Link>
        </div>
        {campaigns.length === 0 ? (
          <Card className="p-10 text-center text-muted">New campaigns are on the way — sign up to get notified first.</Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {campaigns.map((c) => <CampaignTile key={c.id} c={c} />)}
          </div>
        )}
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-24 border-y border-border/60 bg-bg-2 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-3xl font-bold tracking-tight md:text-4xl">How it works</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-muted">From sign-up to payout in three steps.</p>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            <Card className="flex flex-col p-6">
              <div className="rounded-2xl border border-border bg-bg p-4">
                <p className="text-[11px] text-muted">Music · 2h ago</p>
                <p className="mt-1 text-sm font-semibold">Summer single — fan edits</p>
                <div className="mt-3 flex items-end justify-between">
                  <div className="flex gap-1"><PlatformIcon platform="TIKTOK" className="h-5 w-5 text-[8px]" /><PlatformIcon platform="INSTAGRAM" className="h-5 w-5 text-[8px]" /></div>
                  <p className="text-right"><span className="text-lg font-bold">$1,000</span><span className="block text-[10px] text-muted">per 1M views</span></p>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-surface-2"><div className="h-full w-1/3 rounded-full bg-brand" /></div>
              </div>
              <h3 className="mt-6 text-lg font-semibold">1. Pick a campaign</h3>
              <p className="mt-1 text-sm text-muted">See the pay rate, budget left and the brief before you create anything.</p>
            </Card>
            <Card className="flex flex-col p-6">
              <div className="space-y-2 rounded-2xl border border-border bg-bg p-4 text-sm">
                {[["@your.clips", "Approved", "text-ok"], ["@your.clips", "In review", "text-warn"], ["@your.clips", "Approved", "text-ok"]].map(([h, st, cls], i) => (
                  <div key={i} className="flex items-center justify-between rounded-xl bg-surface px-3 py-2">
                    <span className="flex items-center gap-2"><Upload size={14} className="text-muted" />{h}</span>
                    <span className={`text-xs font-semibold ${cls}`}>{st}</span>
                  </div>
                ))}
              </div>
              <h3 className="mt-6 text-lg font-semibold">2. Post and submit</h3>
              <p className="mt-1 text-sm text-muted">Post on your own verified account, paste the link, and a manager reviews it against the brief.</p>
            </Card>
            <Card className="flex flex-col p-6">
              <div className="rounded-2xl border border-border bg-bg p-4">
                <p className="text-xs text-muted">Available balance</p>
                <p className="mt-1 text-3xl font-bold text-brand-ink">$500.00</p>
                <p className="mt-2 font-mono text-xs text-muted">250,000 views ÷ 1,000 × $2 CPM</p>
              </div>
              <h3 className="mt-6 text-lg font-semibold">3. Get paid per view</h3>
              <p className="mt-1 text-sm text-muted">Views sync from the platform about every 8 hours. Withdraw once you pass the campaign threshold.</p>
            </Card>
          </div>
        </div>
      </section>

      {/* Every view is checked */}
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 md:grid-cols-2">
        <div>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Every view is checked. <span className="text-brand-ink">Only real ones get paid.</span>
          </h2>
          <p className="mt-4 text-muted">
            Clippers prove they own their accounts, every clip is reviewed against the brief, and views come straight from the platforms — never from
            screenshots or numbers typed into a form.
          </p>
          <ol className="mt-6 space-y-4 text-sm">
            {[
              ["Submitted", "A clipper posts to your campaign and submits the link."],
              ["Checked", "Ownership, the brief and duplicate clips are checked; suspicious activity is flagged."],
              ["Decided", "A manager approves or rejects with a reason. Only approved clips earn."],
            ].map(([t, b], i) => (
              <li key={t} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand/15 text-xs font-bold text-brand-ink">{i + 1}</span>
                <span><span className="font-semibold">{t}.</span> <span className="text-muted">{b}</span></span>
              </li>
            ))}
          </ol>
        </div>
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Clip check</p>
            <span className="rounded-full bg-ok/15 px-2.5 py-1 text-xs font-semibold text-ok">Live</span>
          </div>
          <ul className="mt-4 divide-y divide-border text-sm">
            {checks.map(([k, v, tone]) => (
              <li key={k} className="flex items-center justify-between py-3">
                <span className="flex items-center gap-2 text-muted"><ShieldCheck size={15} className="text-brand-ink" />{k}</span>
                <span className={tone === "ok" ? "font-semibold text-ok" : "font-semibold text-brand-ink"}>{v}</span>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      {/* Connect accounts */}
      <section className="border-y border-border/60 bg-bg-2 py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 md:grid-cols-2">
          <Card className="order-2 p-6 md:order-1">
            <p className="text-sm font-semibold">Connected accounts</p>
            <ul className="mt-4 space-y-2">
              {(["TIKTOK", "INSTAGRAM", "YOUTUBE"] as const).map((p, i) => (
                <li key={p} className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2.5">
                  <span className="flex items-center gap-2.5 text-sm"><PlatformIcon platform={p} />{PLATFORM_NAME[p]}</span>
                  {i < 2 ? (
                    <span className="flex items-center gap-1 text-xs font-semibold text-ok"><BadgeCheck size={14} /> Verified</span>
                  ) : (
                    <span className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted">Connect</span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          <div className="order-1 md:order-2">
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Connect once. We verify the rest.</h2>
            <p className="mt-4 text-muted">
              Add a one-time code to your bio and click Verify — ClipEarn confirms it automatically. After that, your clips are linked to you and nobody
              else can claim them.
            </p>
            <LinkButton href="/login" className="mt-6">Connect your accounts</LinkButton>
          </div>
        </div>
      </section>

      {/* Earnings explainer */}
      <section id="earn" className="mx-auto grid max-w-6xl scroll-mt-24 items-center gap-10 px-4 py-20 md:grid-cols-2">
        <div>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Clear math. Funded earnings.</h2>
          <ul className="mt-6 space-y-3 text-sm">
            {[
              "Only approved clips earn — pending and rejected clips are $0.",
              "Rates are locked when views become eligible; later rate changes never rewrite history.",
              "Campaign budgets are enforced, so earnings you see are earnings that are funded.",
              "Withdraw once you pass a campaign's minimum approved-views threshold.",
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <Wallet size={18} className="mt-0.5 shrink-0 text-brand-ink" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
        <Card className="p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Worked example</p>
          <div className="mt-4 space-y-3 font-mono text-sm">
            <div className="flex justify-between"><span className="text-muted">Eligible views</span><span>250,000</span></div>
            <div className="flex justify-between"><span className="text-muted">Pay per 1M views</span><span>$2,000</span></div>
            <div className="flex justify-between border-t border-border pt-3"><span className="text-muted">You earn</span><span className="font-bold text-brand-ink">$500.00</span></div>
          </div>
          <p className="mt-4 text-xs text-muted">Illustrative calculation. Actual rates are set per campaign.</p>
        </Card>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-24">
        <h2 className="text-center text-3xl font-bold tracking-tight md:text-4xl">FAQ</h2>
        <div className="mt-8 space-y-3">
          {faqs.map(([q, a]) => (
            <details key={q} className="group rounded-2xl border border-border bg-surface px-5 py-4">
              <summary className="cursor-pointer list-none font-medium marker:hidden">
                <span className="flex items-center justify-between gap-4">
                  {q}
                  <span className="text-muted transition group-open:rotate-45">+</span>
                </span>
              </summary>
              <p className="mt-3 text-sm text-muted">{a}</p>
            </details>
          ))}
        </div>
        <div className="mt-12 rounded-3xl border border-border bg-surface p-8 text-center">
          <h3 className="text-2xl font-bold">Ready to get paid for your views?</h3>
          <p className="mt-2 text-sm text-muted">Log in with Discord — your profile is created automatically.</p>
          <LinkButton href="/login" size="lg" className="mt-6">Start clipping</LinkButton>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
