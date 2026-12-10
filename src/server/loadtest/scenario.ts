/**
 * Concurrent end-to-end workflow against the real services + database (mock social providers).
 * Exercises every write path with realistic concurrency and races, then checks invariants.
 */
import type { Platform, RejectionReason, User } from "@prisma/client";
import { db } from "@/server/db";
import type { SessionUser } from "@/server/auth/session";
import { JOBS, type JobName } from "@/server/jobs/registry";
import { joinCampaign, updateCampaign, type CampaignInput } from "@/server/services/campaigns";
import { getBalance, recordViewsAndAccrue } from "@/server/services/earnings";
import { processPayout, requestPayout, setPayoutMethod } from "@/server/services/payouts";
import { approveSubmission, createSubmission, rejectSubmission } from "@/server/services/submissions";
import { parseRequirements } from "@/server/domain/requirements";
import { assertLoadtestDb, errCode, pool, rng, Stats } from "./common";

let stats = new Stats();
let r = rng(7);
let findings: string[] = [];
const asSession = (u: User): SessionUser => ({ id: u.id, username: u.username, avatarUrl: u.avatarUrl, role: u.role, status: u.status, referralCode: u.referralCode, discordId: u.discordId });

let postSeq = 0;
function videoUrl(platform: Platform, username: string): string {
  const n = ++postSeq;
  if (platform === "TIKTOK") return `https://www.tiktok.com/@${username}/video/${7_300_000_000_000_000_000n + BigInt(n)}`;
  if (platform === "INSTAGRAM") return `https://www.instagram.com/reel/LT${String(n).padStart(9, "0")}/`;
  const id = `lt${String(n).padStart(9, "0")}`; // 11 chars
  return `https://www.youtube.com/shorts/${id}`;
}

async function expectFail(name: string, fn: () => Promise<unknown>, expected: string) {
  try {
    await fn();
    stats.count(name, "UNEXPECTED_SUCCESS");
    findings.push(`${name}: succeeded but should have failed (${expected})`);
  } catch (e) {
    const code = errCode(e);
    stats.count(name, code === expected ? `ok:${code}` : `wrong:${code}`);
    if (code !== expected) findings.push(`${name}: expected ${expected}, got ${code} — ${(e as Error).message}`);
  }
}

export async function runScenario(label: string) {
  assertLoadtestDb();
  stats = new Stats();
  r = rng(7);
  findings = [];
  postSeq = 0;
  const t0 = Date.now();
  const clippers = await db.user.findMany({ where: { role: "CLIPPER" }, orderBy: { discordId: "asc" } });
  const active = clippers.filter((c) => c.status === "ACTIVE");
  const restricted = clippers.filter((c) => c.status !== "ACTIVE");
  const staff = await db.user.findMany({ where: { role: { in: ["MANAGER", "ADMIN"] } } });
  const campaigns = await db.campaign.findMany({ orderBy: { name: "asc" } });
  const accounts = await db.socialAccount.findMany();
  const accountsByUser = new Map<string, typeof accounts>();
  for (const a of accounts) accountsByUser.set(a.userId, [...(accountsByUser.get(a.userId) ?? []), a]);

  // ── 1. Joins (incl. duplicate-join races) ─────────────────────────────
  const joins: { user: User; campaignId: string }[] = [];
  for (const u of active) {
    const n = 4 + Math.floor(r() * 5);
    for (const c of [...campaigns].sort(() => r() - 0.5).slice(0, n)) joins.push({ user: u, campaignId: c.id });
  }
  await pool(joins, 25, async (j) => {
    try {
      const res = await stats.time("join", () => joinCampaign(j.user.id, j.campaignId, null));
      stats.count("join", res.alreadyJoined ? "already" : "joined");
    } catch (e) {
      stats.count("join", `error:${errCode(e)}`);
      findings.push(`join failed: ${(e as Error).message}`);
    }
  });
  // Same user + campaign joined twice at the same instant.
  await pool(joins.slice(0, 30), 30, async (j) => {
    const res = await Promise.allSettled([joinCampaign(j.user.id, j.campaignId, null), joinCampaign(j.user.id, j.campaignId, null)]);
    stats.count("joinRace", res.every((x) => x.status === "fulfilled") ? "ok" : "rejected");
  });

  // ── 2. Submissions ────────────────────────────────────────────────────
  const memberships = await db.campaignMembership.findMany({ include: { campaign: true, user: true } });
  const subJobs: { user: User; campaignId: string; accountId: string; url: string }[] = [];
  for (const m of memberships) {
    const usable = (accountsByUser.get(m.userId) ?? []).filter((a) => a.verificationStatus === "VERIFIED" && m.campaign.allowedPlatforms.includes(a.platform));
    if (usable.length === 0) continue;
    const n = 1 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const a = usable[Math.floor(r() * usable.length)]!;
      subJobs.push({ user: m.user, campaignId: m.campaignId, accountId: a.id, url: videoUrl(a.platform, a.username) });
    }
  }
  await pool(subJobs, 25, async (s) => {
    try {
      await stats.time("submit", () => createSubmission(asSession(s.user), { campaignId: s.campaignId, socialAccountId: s.accountId, url: s.url }, null));
      stats.count("submit", "created");
    } catch (e) {
      const code = errCode(e);
      stats.count("submit", code === "VALIDATION_ERROR" && /limit of/.test((e as Error).message) ? "limit-reached" : `error:${code}`);
      if (!/limit of/.test((e as Error).message)) findings.push(`submit failed unexpectedly: ${(e as Error).message}`);
    }
  });

  // Negative paths.
  const created = await db.submission.findMany({ include: { socialAccount: true, user: true } });
  const sample = created.slice(0, 15);
  for (const s of sample) {
    await expectFail("neg:duplicate", () => createSubmission(asSession(s.user), { campaignId: s.campaignId, socialAccountId: s.socialAccountId, url: s.postUrl }, null), "DUPLICATE_VIDEO");
  }
  const tiktokSubs = created.filter((s) => s.platform === "TIKTOK").slice(0, 10);
  for (const s of tiktokSubs) {
    const other = active.find((u) => u.id !== s.userId && (accountsByUser.get(u.id) ?? []).some((a) => a.platform === "TIKTOK" && a.verificationStatus === "VERIFIED"));
    if (!other) continue;
    const otherAcc = accountsByUser.get(other.id)!.find((a) => a.platform === "TIKTOK" && a.verificationStatus === "VERIFIED")!;
    await db.campaignMembership.upsert({ where: { campaignId_userId: { campaignId: s.campaignId, userId: other.id } }, update: {}, create: { campaignId: s.campaignId, userId: other.id } });
    const foreign = s.postUrl.replace(/video\/\d+/, `video/${7_400_000_000_000_000_000n + BigInt(++postSeq)}`);
    await expectFail("neg:notYourVideo", () => createSubmission(asSession(other), { campaignId: s.campaignId, socialAccountId: otherAcc.id, url: foreign }, null), "VALIDATION_ERROR");
  }
  for (const u of active.filter((u) => accountsByUser.get(u.id)?.some((a) => a.verificationStatus === "PENDING")).slice(0, 5)) {
    const acc = accountsByUser.get(u.id)!.find((a) => a.verificationStatus === "PENDING")!;
    const m = memberships.find((m) => m.userId === u.id && m.campaign.allowedPlatforms.includes("YOUTUBE"));
    if (!m) continue;
    await expectFail("neg:unverifiedAccount", () => createSubmission(asSession(u), { campaignId: m.campaignId, socialAccountId: acc.id, url: videoUrl("YOUTUBE", acc.username) }, null), "VALIDATION_ERROR");
  }
  for (const u of restricted) {
    const acc = accountsByUser.get(u.id)![0]!;
    await expectFail("neg:restrictedUser", () => createSubmission(asSession(u), { campaignId: campaigns[5]!.id, socialAccountId: acc.id, url: videoUrl(acc.platform, acc.username) }, null), "ACCOUNT_RESTRICTED");
  }
  {
    const u = active[0]!;
    const joinedNow = new Set((await db.campaignMembership.findMany({ where: { userId: u.id }, select: { campaignId: true } })).map((m) => m.campaignId));
    const notJoined = campaigns.find((c) => !joinedNow.has(c.id))!;
    const acc = accountsByUser.get(u.id)!.find((a) => a.verificationStatus === "VERIFIED")!;
    await expectFail("neg:notJoined", () => createSubmission(asSession(u), { campaignId: notJoined.id, socialAccountId: acc.id, url: videoUrl(acc.platform, acc.username) }, null), "FORBIDDEN");
    const m = memberships.find((m) => m.userId === u.id)!;
    const wrong = accountsByUser.get(u.id)!.find((a) => a.verificationStatus === "VERIFIED")!;
    const otherPlatform: Platform = wrong.platform === "TIKTOK" ? "YOUTUBE" : "TIKTOK";
    await expectFail("neg:wrongPlatform", () => createSubmission(asSession(u), { campaignId: m.campaignId, socialAccountId: wrong.id, url: videoUrl(otherPlatform, wrong.username) }, null), "VALIDATION_ERROR");
  }
  // Identical submission fired twice concurrently → exactly one may succeed.
  {
    const races = memberships.filter((m) => m.user.status === "ACTIVE").slice(0, 20);
    for (const m of races) {
      const acc = (accountsByUser.get(m.userId) ?? []).find((a) => a.verificationStatus === "VERIFIED" && m.campaign.allowedPlatforms.includes(a.platform));
      if (!acc) continue;
      const url = videoUrl(acc.platform, acc.username);
      const res = await Promise.allSettled([1, 2].map(() => createSubmission(asSession(m.user), { campaignId: m.campaignId, socialAccountId: acc.id, url }, null)));
      const ok = res.filter((x) => x.status === "fulfilled").length;
      stats.count("submitRace", ok === 1 ? "exactly-one" : ok === 0 ? "both-failed(limit?)" : "DOUBLE-CREATED");
      if (ok > 1) findings.push(`submit race created ${ok} rows for ${url}`);
    }
  }

  // Clip-limit race: a user one clip below a max-2 campaign fires two submissions at once.
  {
    const limited = campaigns.filter((c) => c.maxSubmissionsPerUser === 2);
    let tested = 0;
    for (const c of limited) {
      for (const m of memberships.filter((m) => m.campaignId === c.id && m.user.status === "ACTIVE")) {
        if (tested >= 10) break;
        const have = await db.submission.count({ where: { campaignId: c.id, userId: m.userId, status: { not: "REJECTED" } } });
        if (have !== 1) continue;
        const acc = (accountsByUser.get(m.userId) ?? []).find((a) => a.verificationStatus === "VERIFIED" && c.allowedPlatforms.includes(a.platform));
        if (!acc) continue;
        tested++;
        await Promise.allSettled([1, 2].map(() => createSubmission(asSession(m.user), { campaignId: c.id, socialAccountId: acc.id, url: videoUrl(acc.platform, acc.username) }, null)));
        const after = await db.submission.count({ where: { campaignId: c.id, userId: m.userId, status: { not: "REJECTED" } } });
        stats.count("limitRace", after <= 2 ? "limit-held" : "LIMIT-EXCEEDED");
        if (after > 2) findings.push(`clip limit exceeded: user has ${after} clips in a max-2 campaign`);
      }
    }
  }

  // ── 3. Reviews (15 staff, incl. approval races) ───────────────────────
  const pending = await db.submission.findMany({ where: { status: "PENDING" }, orderBy: { submittedAt: "asc" } });
  const reasons: RejectionReason[] = ["REQUIREMENT_NOT_FOLLOWED", "LOW_QUALITY", "WRONG_CONTENT", "OTHER"];
  const racePart = pending.slice(0, 20);
  await pool(racePart, 10, async (s, i) => {
    const a = staff[i % staff.length]!;
    const b = staff[(i + 1) % staff.length]!;
    const res = await Promise.allSettled([
      approveSubmission(a.id, s.id, null),
      i % 2 === 0 ? approveSubmission(b.id, s.id, null) : rejectSubmission(b.id, s.id, "LOW_QUALITY", null, null),
    ]);
    const ok = res.filter((x) => x.status === "fulfilled").length;
    stats.count("reviewRace", ok === 1 ? "exactly-one" : `BAD:${ok}`);
    if (ok !== 1) findings.push(`review race on ${s.id}: ${ok} reviewers succeeded`);
  });
  await pool(pending.slice(20), 15, async (s, i) => {
    const reviewer = staff[i % staff.length]!;
    try {
      if (r() < 0.8) {
        await stats.time("approve", () => approveSubmission(reviewer.id, s.id, null));
        stats.count("review", "approved");
      } else {
        const reason = reasons[i % reasons.length]!;
        await stats.time("reject", () => rejectSubmission(reviewer.id, s.id, reason, reason === "OTHER" ? "Load-test rejection" : null, null));
        stats.count("review", "rejected");
      }
    } catch (e) {
      stats.count("review", `error:${errCode(e)}`);
      findings.push(`review failed: ${(e as Error).message}`);
    }
  });
  await expectFail("neg:rejectOtherWithoutNote", () => rejectSubmission(staff[0]!.id, pending[pending.length - 1]!.id, "OTHER", null, null), "VALIDATION_ERROR");

  // ── 4. CPM change mid-run (history must not be rewritten) ─────────────
  const cpmCampaign = campaigns[10]!;
  const ledgerBefore = await db.earningsLedger.findMany({ where: { campaignId: cpmCampaign.id }, select: { id: true, ratePer1000: true, amount: true } });
  {
    const c = await db.campaign.findUniqueOrThrow({ where: { id: cpmCampaign.id } });
    const input: CampaignInput = {
      name: c.name,
      brandName: c.brandName,
      description: c.description,
      imageUrl: "",
      category: c.category,
      isFeatured: c.isFeatured,
      startDate: c.startDate,
      endDate: c.endDate,
      cpm: c.cpm.mul(2).toString(),
      totalBudget: c.totalBudget.toString(),
      minimumViewsForPayout: c.minimumViewsForPayout,
      maximumViewsPerClip: c.maximumViewsPerClip,
      maxSubmissionsPerUser: c.maxSubmissionsPerUser,
      allowedPlatforms: c.allowedPlatforms,
      requirements: parseRequirements(c.requirements),
      prohibitedContent: c.prohibitedContent,
      viewEligibilityMode: c.viewEligibilityMode,
      allowCrossCampaign: c.allowCrossCampaign,
      payoutProgressCopy: c.payoutProgressCopy,
    };
    await stats.time("cpmChange", () => updateCampaign(staff[0]!.id, c.id, input, null));
  }

  // ── 5. View syncs: 3 rounds of growth, accrued concurrently ───────────
  for (let round = 1; round <= 3; round++) {
    const approved = await db.submission.findMany({ where: { status: "APPROVED" }, select: { id: true, currentViews: true } });
    await pool(approved, 20, async (s) => {
      const growth = Math.floor(r() * 60_000) + 1_000;
      try {
        await stats.time("accrue", () => db.$transaction((tx) => recordViewsAndAccrue(tx, s.id, s.currentViews + growth, "MOCK_PROVIDER")));
      } catch (e) {
        stats.count("accrue", `error:${errCode(e)}`);
        findings.push(`accrual failed: ${(e as Error).message}`);
      }
    });
  }
  const ledgerAfter = await db.earningsLedger.findMany({ where: { id: { in: ledgerBefore.map((l) => l.id) } }, select: { id: true, ratePer1000: true, amount: true } });
  const rewritten = ledgerAfter.filter((a) => {
    const b = ledgerBefore.find((x) => x.id === a.id)!;
    return !a.ratePer1000.eq(b.ratePer1000) || !a.amount.eq(b.amount);
  });
  stats.count("cpmHistory", rewritten.length === 0 ? "preserved" : "REWRITTEN");
  if (rewritten.length) findings.push(`${rewritten.length} ledger rows changed after CPM change`);

  // ── 6. Invariants BEFORE the reconcile job (proves transactional maintenance) ──
  const invariantsPreJobs = await checkInvariants();

  // ── 7. All scheduled jobs ─────────────────────────────────────────────
  for (const name of Object.keys(JOBS) as JobName[]) {
    if (name === "sync-approved-video-views" || name === "refresh-social-tokens") continue; // provider-bound; covered above
    try {
      await stats.time<unknown>(`job:${name}`, () => JOBS[name].run());
      stats.count("jobs", `ok:${name}`);
    } catch (e) {
      stats.count("jobs", `FAIL:${name}`);
      findings.push(`job ${name} failed: ${(e as Error).message}`);
    }
  }

  // ── 8. Payouts (incl. double-request races) ───────────────────────────
  const earners = await db.campaignMembership.groupBy({ by: ["userId"], _sum: { grossEarnings: true } });
  const payers = earners.filter((e) => e._sum.grossEarnings?.gt(0)).map((e) => clippers.find((c) => c.id === e.userId)!).filter((u) => u.status === "ACTIVE");
  await pool(payers, 20, async (u) => setPayoutMethod(u.id, "PAYPAL", `${u.username}@example.com`, null));
  const created2: string[] = [];
  await pool(payers, 20, async (u, i) => {
    const attempts = i < 15 ? 2 : 1; // first 15 users fire two requests at once
    const res = await Promise.allSettled(Array.from({ length: attempts }, () => stats.time("payoutRequest", () => requestPayout(asSession(u), null))));
    const ok = res.filter((x) => x.status === "fulfilled");
    for (const o of ok) created2.push((o as PromiseFulfilledResult<{ id: string }>).value.id);
    if (attempts === 2) stats.count("payoutRace", ok.length <= 1 ? "at-most-one" : "DOUBLE-PAYOUT");
    if (ok.length > 1) findings.push(`user ${u.username} got ${ok.length} concurrent payouts`);
    for (const f of res.filter((x) => x.status === "rejected")) stats.count("payoutRequest", `rejected:${errCode((f as PromiseRejectedResult).reason)}`);
  });
  await pool(created2, 10, async (id, i) => {
    const actor = staff[i % staff.length]!.id;
    try {
      if (i % 5 === 4) {
        await processPayout(actor, id, { action: "CANCELLED" }, null);
        return stats.count("payoutProcess", "cancelled");
      }
      await processPayout(actor, id, { action: "PROCESSING" }, null);
      if (i % 5 === 3) {
        await processPayout(actor, id, { action: "FAILED", failureReason: "Load-test failure" }, null);
        return stats.count("payoutProcess", "failed");
      }
      await processPayout(actor, id, { action: "PAID", transactionId: `LT-TXN-${label}-${i}` }, null);
      stats.count("payoutProcess", "paid");
    } catch (e) {
      stats.count("payoutProcess", `error:${errCode(e)}`);
      findings.push(`payout processing failed: ${(e as Error).message}`);
    }
  });
  // Mark-paid race on one payout.
  const raceP = await db.payout.findFirst({ where: { status: "PENDING" } });
  if (raceP) {
    await processPayout(staff[0]!.id, raceP.id, { action: "PROCESSING" }, null);
    const res = await Promise.allSettled([
      processPayout(staff[1]!.id, raceP.id, { action: "PAID", transactionId: `LT-RACE-A-${label}` }, null),
      processPayout(staff[2]!.id, raceP.id, { action: "PAID", transactionId: `LT-RACE-B-${label}` }, null),
    ]);
    stats.count("payoutPaidRace", res.filter((x) => x.status === "fulfilled").length === 1 ? "exactly-one" : "BAD");
  }

  const invariantsFinal = await checkInvariants();
  const counts = {
    memberships: await db.campaignMembership.count(),
    submissions: await db.submission.groupBy({ by: ["status"], _count: { _all: true } }),
    ledgerRows: await db.earningsLedger.count(),
    payouts: await db.payout.groupBy({ by: ["status"], _count: { _all: true } }),
    notifications: await db.notification.count(),
    auditLogs: await db.auditLog.count(),
    fraudFlags: await db.fraudFlag.groupBy({ by: ["type"], _count: { _all: true } }),
    exhaustedCampaigns: await db.campaign.count({ where: { budgetExhaustedAt: { not: null } } }),
    referralsQualified: await db.referral.count({ where: { status: "QUALIFIED" } }),
  };
  const out = { label, seconds: Math.round((Date.now() - t0) / 1000), ...stats.summary(), invariantsPreJobs, invariantsFinal, counts, findings };
  return out;
}

async function checkInvariants() {
  const q = async (sql: string) => Number(((await db.$queryRawUnsafe(sql)) as { n: bigint | number }[])[0]!.n);
  const S = '"clipearn_loadtest"';
  const checks: Record<string, number> = {
    budgetOverspent: await q(`select count(*) n from ${S}.campaigns where used_budget > total_budget`),
    budgetVsLedgerDrift: await q(`select count(*) n from (select c.id from ${S}.campaigns c left join ${S}.earnings_ledger l on l.campaign_id=c.id group by c.id having c.used_budget <> coalesce(sum(l.amount),0)) x`),
    submissionEarningsDrift: await q(`select count(*) n from (select s.id from ${S}.submissions s left join ${S}.earnings_ledger l on l.submission_id=s.id group by s.id having s.current_earnings <> coalesce(sum(l.amount),0) or s.eligible_views <> coalesce(sum(l.views),0)) x`),
    membershipAggregateDrift: await q(`select count(*) n from ${S}.campaign_memberships m left join (select campaign_id,user_id,sum(amount) a,sum(views) v from ${S}.earnings_ledger group by 1,2) l on l.campaign_id=m.campaign_id and l.user_id=m.user_id where m.gross_earnings <> coalesce(l.a,0) or m.eligible_views <> coalesce(l.v,0)`),
    membershipCountDrift: await q(`select count(*) n from ${S}.campaign_memberships m left join (select campaign_id,user_id,count(*) sub,count(*) filter (where status='APPROVED') ap from ${S}.submissions group by 1,2) s on s.campaign_id=m.campaign_id and s.user_id=m.user_id where m.submitted_clips <> coalesce(s.sub,0) or m.approved_clips <> coalesce(s.ap,0)`),
    ledgerOnNonApproved: await q(`select count(*) n from ${S}.earnings_ledger l join ${S}.submissions s on s.id=l.submission_id where s.status <> 'APPROVED'`),
    duplicateVideosPerCampaign: await q(`select count(*) n from (select 1 from ${S}.submissions group by campaign_id, platform, platform_post_id having count(*)>1) x`),
    duplicateMemberships: await q(`select count(*) n from (select 1 from ${S}.campaign_memberships group by campaign_id,user_id having count(*)>1) x`),
    submissionsByRestrictedUsers: await q(`select count(*) n from ${S}.submissions s join ${S}.users u on u.id=s.user_id where u.status <> 'ACTIVE'`),
    multipleOpenPayoutsPerUser: await q(`select count(*) n from (select user_id from ${S}.payouts where status in ('PENDING','PROCESSING') group by 1 having count(*)>1) x`),
    paidWithoutTxn: await q(`select count(*) n from ${S}.payouts where status='PAID' and transaction_id is null`),
    reviewedWithoutAudit: await q(`select count(*) n from ${S}.submissions s where s.status in ('APPROVED','REJECTED') and not exists (select 1 from ${S}.audit_logs a where a.target_id=s.id and a.action in ('SUBMISSION_APPROVED','SUBMISSION_REJECTED'))`),
  };
  // Payout reservations never exceed unlocked earnings.
  let overReserved = 0;
  const users = await db.payout.findMany({ distinct: ["userId"], select: { userId: true } });
  for (const { userId } of users) {
    const b = await getBalance(userId);
    const reserved = (await db.payout.aggregate({ where: { userId, status: { in: ["PENDING", "PROCESSING", "PAID"] } }, _sum: { grossAmount: true } }))._sum.grossAmount;
    if (reserved && reserved.gt(b.released)) overReserved++;
  }
  checks.payoutsExceedingReleasedEarnings = overReserved;
  return checks;
}

