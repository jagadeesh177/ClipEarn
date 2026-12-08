/**
 * Seeds the load-test schema: 100 clippers, 10 managers, 5 admins, 20 ACTIVE campaigns.
 * Writes session tokens to loadtest-results/sessions.json for the HTTP test.
 *   (run via scripts/loadtest/run.sh — never directly against live data)
 */
import { Prisma, type Platform, type ViewEligibilityMode } from "@prisma/client";
import bcrypt from "bcryptjs";
import { db } from "@/server/db";
import { assertLoadtestDb, rng } from "./common";

const PLATFORMS: Platform[] = ["TIKTOK", "INSTAGRAM", "YOUTUBE"];

export async function seedLoadtest() {
  assertLoadtestDb();
  const r = rng(42);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!;
  const passwordHash = await bcrypt.hash("loadtest-not-a-real-password", 4);

  // ── Staff ────────────────────────────────────────────────────────────
  const staff = [
    ...Array.from({ length: 5 }, (_, i) => ({ username: `LT Admin ${i + 1}`, loginEmail: `lt-admin-${i + 1}@clipearn.test`, role: "ADMIN" as const })),
    ...Array.from({ length: 10 }, (_, i) => ({ username: `LT Manager ${i + 1}`, loginEmail: `lt-manager-${i + 1}@clipearn.test`, role: "MANAGER" as const })),
  ];
  await db.user.createMany({
    data: staff.map((s, i) => ({ ...s, passwordHash, referralCode: `LTSTAFF${String(i).padStart(3, "0")}`, isDevData: true })),
  });
  const staffRows = await db.user.findMany({ where: { role: { in: ["ADMIN", "MANAGER"] } }, orderBy: { loginEmail: "asc" } });

  // ── Clippers ─────────────────────────────────────────────────────────
  await db.user.createMany({
    data: Array.from({ length: 100 }, (_, i) => ({
      discordId: `lt-${String(i).padStart(18, "0")}`,
      username: `clipper${String(i + 1).padStart(3, "0")}`,
      role: "CLIPPER" as const,
      // A few restricted accounts to verify they can't act.
      status: i >= 95 ? ("SUSPENDED" as const) : i >= 93 ? ("BANNED" as const) : ("ACTIVE" as const),
      referralCode: `LTCLIP${String(i).padStart(4, "0")}`,
      isDevData: true,
    })),
  });
  const clippers = await db.user.findMany({ where: { role: "CLIPPER" }, orderBy: { discordId: "asc" } });

  // Referrals: clipper i+50 was referred by clipper i (for i < 20).
  await db.referral.createMany({
    data: Array.from({ length: 20 }, (_, i) => ({ referrerId: clippers[i]!.id, referredUserId: clippers[i + 50]!.id, referralCode: clippers[i]!.referralCode })),
  });

  // Verified mock social accounts (1–3 platforms each) + some unverified ones for negative tests.
  const accounts: Prisma.SocialAccountCreateManyInput[] = [];
  clippers.forEach((c, i) => {
    const n = 1 + Math.floor(r() * 3);
    const plats = [...PLATFORMS].sort(() => r() - 0.5).slice(0, n);
    for (const p of plats) {
      accounts.push({
        userId: c.id,
        platform: p,
        platformUserId: `mock_${p.toLowerCase()}_${c.username}`,
        username: c.username,
        profileUrl: `https://example.invalid/${p.toLowerCase()}/${c.username}`,
        verificationStatus: "VERIFIED",
        verifiedAt: new Date(),
      });
    }
    if (i % 10 === 0) {
      accounts.push({
        userId: c.id,
        platform: "YOUTUBE",
        platformUserId: `mock_youtube_${c.username}_unverified`,
        username: `${c.username}_unverified`,
        verificationStatus: "PENDING",
        verificationCode: `clipearn-lt${String(i).padStart(4, "0")}`,
      });
    }
  });
  await db.socialAccount.createMany({ data: accounts, skipDuplicates: true });

  // ── Campaigns ────────────────────────────────────────────────────────
  const modes: ViewEligibilityMode[] = ["FROM_SUBMISSION", "FROM_APPROVAL", "LIFETIME"];
  const campaigns: Prisma.CampaignCreateManyInput[] = Array.from({ length: 20 }, (_, i) => {
    const tight = i < 3; // deliberately tiny budgets to stress the budget lock
    return {
      name: `LT Campaign ${String(i + 1).padStart(2, "0")}${tight ? " (tight budget)" : ""}`,
      brandName: `LoadTest Brand ${(i % 7) + 1}`,
      description: "Load-test campaign. Synthetic data, not a real brand.",
      status: "ACTIVE",
      cpm: new Prisma.Decimal(pick(["0.5", "1", "1.25", "2", "3"])),
      totalBudget: new Prisma.Decimal(tight ? pick(["20", "50", "75"]) : pick(["2000", "5000", "10000", "20000"])),
      minimumViewsForPayout: pick([0, 0, 10_000, 100_000]),
      maximumViewsPerClip: i % 4 === 0 ? 500_000 : null,
      maxSubmissionsPerUser: i % 5 === 0 ? 2 : null,
      allowedPlatforms: i % 3 === 0 ? PLATFORMS : PLATFORMS.filter((_, k) => k !== i % 3),
      viewEligibilityMode: tight ? "LIFETIME" : pick(modes),
      allowCrossCampaign: i % 6 !== 0,
      requirements: { requiredHashtags: ["clipearn", `lt${i + 1}`], videoLength: "15–60 seconds" },
      prohibitedContent: ["Copyrighted music"],
      createdById: staffRows[i % staffRows.length]!.id,
      isDevData: true,
    };
  });
  await db.campaign.createMany({ data: campaigns });
  const campRows = await db.campaign.findMany({ orderBy: { name: "asc" } });
  await db.campaignRateVersion.createMany({ data: campRows.map((c) => ({ campaignId: c.id, cpm: c.cpm, createdById: c.createdById })) });

  return { admins: 5, managers: 10, clippers: clippers.length, socialAccounts: accounts.length, campaigns: campRows.length };
}
