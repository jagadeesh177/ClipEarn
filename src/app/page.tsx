import {
  BadgeCheck,
  BarChart3,
  CircleDollarSign,
  Eye,
  Link2,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { PlatformChip } from "@/components/ui/platform";
import { Card, LinkButton, Progress } from "@/components/ui/primitives";
import { num, usd } from "@/lib/format";
import { db } from "@/server/db";
import { logger } from "@/server/logger";

export const dynamic = "force-dynamic";

async function liveCampaigns() {
  try {
    return await db.campaign.findMany({
      where: { status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, name: true, brandName: true, cpm: true, totalBudget: true, usedBudget: true, allowedPlatforms: true },
    });
  } catch (e) {
    logger.warn("landing: could not load campaigns", { error: e });
    return [];
  }
}

const steps = [
  { icon: Users, title: "Log in with Discord", body: "Your ClipEarn profile is created automatically — no forms." },
  { icon: Link2, title: "Verify your socials", body: "Connect TikTok, Instagram or YouTube and prove ownership with a one-time bio code." },
  { icon: Megaphone, title: "Join a campaign", body: "Pick a brand campaign, read the requirements and the CPM rate." },
  { icon: Upload, title: "Post & submit", body: "Publish your clip on your own account and paste the link." },
  { icon: BadgeCheck, title: "Get approved", body: "A campaign manager reviews it against the brief. Only approved clips earn." },
  { icon: Wallet, title: "Earn per view", body: "Views sync about every 8 hours. Earnings = eligible views ÷ 1,000 × CPM." },
];

const faqs = [
  ["Is ClipEarn free to join?", "Yes. Clippers never pay to join. A small platform fee (shown on your Earnings page) is deducted when you withdraw."],
  ["How are earnings calculated?", "Each campaign sets a CPM — dollars per 1,000 eligible views. A clip with 250,000 eligible views on a $2 CPM campaign earns $500. Rates are locked in when views become eligible."],
  ["What is an eligible view?", "Views counted on approved clips according to the campaign's rule — usually views gained after you submit — up to any per-clip cap. Pending or rejected clips never earn."],
  ["How often do views update?", "Approved clips are synced from the platform's official API roughly every 8 hours. Every reading is stored so your history is auditable."],
  ["Why do I need to verify my account?", "So nobody can claim your videos — or theirs. You add a one-time code to your bio; we confirm it through the platform's API and the code is then discarded."],
  ["When can I withdraw?", "Once you reach a campaign's minimum approved-views threshold, those earnings unlock. Request a payout from the Earnings page; staff process it and you get a transaction reference."],
];

export default async function Landing() {
  const campaigns = await liveCampaigns();
  return (
    <div className="bg-grid">
      <SiteHeader />

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-20 pt-16 md:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-medium text-brand">
            <Sparkles size={14} /> Creator payouts, done transparently
          </span>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight md:text-6xl">
            Get Paid to Post <span className="text-gradient-brand">Short-Form Clips</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-muted md:text-lg">
            ClipEarn connects brands that want reach with clippers who know how to get it. Join a campaign, post on your own TikTok, Instagram or
            YouTube, and earn for every 1,000 verified views.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <LinkButton href="/login" size="lg">Start Clipping</LinkButton>
            <LinkButton href="/brands" size="lg" variant="secondary">For Brands</LinkButton>
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            <PlatformChip platform="TIKTOK" />
            <PlatformChip platform="INSTAGRAM" />
            <PlatformChip platform="YOUTUBE" />
          </div>
        </div>
      </section>

      {/* What it is */}
      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-20 md:grid-cols-3">
        {[
          { icon: Megaphone, t: "Brands fund campaigns", b: "Each campaign has a budget, a CPM rate and a clear brief." },
          { icon: Eye, t: "Clippers drive views", b: "You create and post clips that follow the brief on your own accounts." },
          { icon: CircleDollarSign, t: "Everyone sees the math", b: "Views, rates and payouts are tracked in an auditable ledger." },
        ].map(({ icon: Icon, t, b }) => (
          <Card key={t} className="p-6">
            <Icon className="text-brand" size={22} />
            <h3 className="mt-4 font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-muted">{b}</p>
          </Card>
        ))}
      </section>

      {/* How it works */}
      <section id="how" className="border-y border-border/60 bg-bg-2 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center text-3xl font-semibold tracking-tight">How clipping works</h2>
          <p className="mx-auto mt-2 max-w-xl text-center text-muted">From sign-up to payout in six steps.</p>
          <ol className="mt-12 grid gap-4 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, body }, i) => (
              <li key={title}>
                <Card className="h-full p-6">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/15 text-sm font-semibold text-brand">{i + 1}</span>
                    <Icon size={18} className="text-muted" />
                  </div>
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-muted">{body}</p>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Earnings explainer */}
      <section id="earn" className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 md:grid-cols-2">
        <div>
          <h2 className="text-3xl font-semibold tracking-tight">How clippers get paid</h2>
          <p className="mt-3 text-muted">
            Every campaign publishes its CPM up front. Your earnings are calculated on our servers from platform-reported views — never from numbers
            typed into a form — and every credit is written to a permanent ledger with the rate that applied.
          </p>
          <ul className="mt-6 space-y-3 text-sm">
            {[
              "Only approved clips earn — pending and rejected clips are $0.",
              "Rates are locked when views become eligible; later CPM changes never rewrite history.",
              "Campaign budgets are enforced, so earnings you see are earnings that are funded.",
              "Withdraw once you pass a campaign's minimum approved-views threshold.",
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
        <Card className="p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Worked example</p>
          <div className="mt-4 space-y-3 font-mono text-sm">
            <div className="flex justify-between"><span className="text-muted">Eligible views</span><span>250,000</span></div>
            <div className="flex justify-between"><span className="text-muted">Campaign CPM</span><span>$2.00</span></div>
            <div className="flex justify-between border-t border-border pt-3"><span className="text-muted">250,000 ÷ 1,000 × $2</span><span className="text-brand">$500.00</span></div>
          </div>
          <p className="mt-4 text-xs text-muted">Illustrative calculation. Actual rates are set per campaign.</p>
        </Card>
      </section>

      {/* Campaigns (live from the database) */}
      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">Campaigns</h2>
            <p className="mt-1 text-muted">Live campaigns currently accepting clips.</p>
          </div>
          <Link href="/login" className="text-sm text-brand hover:underline">Browse all →</Link>
        </div>
        {campaigns.length === 0 ? (
          <Card className="mt-6 p-8 text-center text-muted">No active campaigns available right now. Check back soon.</Card>
        ) : (
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {campaigns.map((c) => {
              const pct = c.totalBudget.gt(0) ? c.usedBudget.div(c.totalBudget).mul(100).toNumber() : 0;
              return (
                <Card key={c.id} className="p-6">
                  <p className="text-xs text-muted">{c.brandName}</p>
                  <h3 className="mt-1 font-semibold">{c.name}</h3>
                  <p className="mt-3 text-2xl font-semibold text-brand">{usd(c.cpm.toString())} <span className="text-sm font-normal text-muted">CPM</span></p>
                  <div className="mt-3 flex flex-wrap gap-1.5">{c.allowedPlatforms.map((p) => <PlatformChip key={p} platform={p} />)}</div>
                  <Progress className="mt-4" value={pct} />
                  <p className="mt-1.5 text-xs text-muted">{usd(c.usedBudget.toFixed(2))} / {usd(c.totalBudget.toFixed(2))} budget used</p>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Why */}
      <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-20 md:grid-cols-2">
        <Card className="p-8">
          <BarChart3 className="text-accent" />
          <h3 className="mt-4 text-xl font-semibold">Why brands use ClipEarn</h3>
          <ul className="mt-4 space-y-2 text-sm text-muted">
            <li>• Pay only for verified views on approved clips.</li>
            <li>• Hard budget caps — spend can never exceed what you fund.</li>
            <li>• Every clip reviewed against your brief before it earns.</li>
            <li>• Exportable, per-clip reporting.</li>
          </ul>
          <LinkButton href="/brands" variant="secondary" className="mt-6">Promote with ClipEarn</LinkButton>
        </Card>
        <Card className="p-8">
          <Wallet className="text-brand" />
          <h3 className="mt-4 text-xl font-semibold">Why clippers join</h3>
          <ul className="mt-4 space-y-2 text-sm text-muted">
            <li>• Clear rates and requirements before you create anything.</li>
            <li>• Transparent view history and earnings ledger.</li>
            <li>• Leaderboards, referrals and a growing roster of brands.</li>
            <li>• No follower minimums — your views do the talking.</li>
          </ul>
          <LinkButton href="/login" className="mt-6">Start Clipping</LinkButton>
        </Card>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-4 pb-24">
        <h2 className="text-center text-3xl font-semibold tracking-tight">FAQ</h2>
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
        <div className="mt-12 text-center">
          <LinkButton href="/login" size="lg">Login / Register with Discord</LinkButton>
          <p className="mt-3 text-xs text-muted">Live stats: {num(campaigns.length)} featured campaign{campaigns.length === 1 ? "" : "s"} open now.</p>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
