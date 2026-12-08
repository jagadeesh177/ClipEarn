import { db } from "@/server/db";

/** Counts a referral-link visit. Only increments for codes that exist. */
export async function recordReferralClick(code: string) {
  if (!/^[A-Z0-9]{4,16}$/i.test(code)) return;
  await db.user.updateMany({ where: { referralCode: code.toUpperCase() }, data: { referralClicks: { increment: 1 } } });
}

export async function getReferralSummary(userId: string) {
  const [user, referrals] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { referralCode: true, referralClicks: true } }),
    db.referral.findMany({
      where: { referrerId: userId },
      orderBy: { createdAt: "desc" },
      take: 200,
      // Only the referred user's public handle — never their email or Discord id.
      include: { referredUser: { select: { username: true, avatarUrl: true } } },
    }),
  ]);
  return {
    code: user.referralCode,
    clicks: user.referralClicks,
    signups: referrals.length,
    qualified: referrals.filter((r) => r.status === "QUALIFIED").length,
    referrals,
  };
}
