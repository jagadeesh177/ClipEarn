/**
 * DEVELOPMENT SEED DATA — every row is marked isDevData=true.
 *   npm run db:seed
 * Refuses to run when NODE_ENV=production.
 *
 * Staff logins: demo-manager@clipearn.test / demo-admin@clipearn.test.
 * The password comes from SEED_STAFF_PASSWORD, or a random one is generated and
 * printed once. With DEV_LOGIN_ENABLED=true you can also use the one-click demo logins.
 */
import { PrismaClient, Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

const db = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed a production database.");

  const password = process.env.SEED_STAFF_PASSWORD || randomBytes(12).toString("base64url");
  const hash = await bcrypt.hash(password, 12);

  const admin = await db.user.upsert({
    where: { loginEmail: "demo-admin@clipearn.test" },
    update: {},
    create: { username: "Demo Admin", loginEmail: "demo-admin@clipearn.test", passwordHash: hash, role: "ADMIN", referralCode: "DEMOADM1", isDevData: true },
  });
  const manager = await db.user.upsert({
    where: { loginEmail: "demo-manager@clipearn.test" },
    update: {},
    create: { username: "Demo Manager", loginEmail: "demo-manager@clipearn.test", passwordHash: hash, role: "MANAGER", referralCode: "DEMOMGR1", isDevData: true },
  });
  const clipper = await db.user.upsert({
    where: { discordId: "dev-000000000000000001" },
    update: {},
    create: { discordId: "dev-000000000000000001", username: "Demo Clipper", role: "CLIPPER", referralCode: "DEMO4205", isDevData: true },
  });

  // A verified dev-mock account so the clipper can submit immediately in SOCIAL_PROVIDER_MODE=mock.
  await db.socialAccount.upsert({
    where: { userId_platform_platformUserId: { userId: clipper.id, platform: "TIKTOK", platformUserId: "mock_tiktok_democlipper" } },
    update: {},
    create: {
      userId: clipper.id,
      platform: "TIKTOK",
      platformUserId: "mock_tiktok_democlipper",
      username: "democlipper",
      profileUrl: "https://example.invalid/tiktok/democlipper",
      verificationStatus: "VERIFIED",
      verifiedAt: new Date(),
    },
  });

  const campaigns: Prisma.CampaignCreateInput[] = [
    {
      name: "Steve Wynn #2",
      brandName: "Steve Wynn (dev sample)",
      description: "DEVELOPMENT SAMPLE. Clip the strongest 15–60 second moments from the provided long-form interview. Hook in the first two seconds, burned-in captions, vertical 9:16.",
      cpm: new Prisma.Decimal("1"),
      totalBudget: new Prisma.Decimal("10000"),
      minimumViewsForPayout: 100_000,
      allowedPlatforms: ["INSTAGRAM", "TIKTOK", "YOUTUBE"],
      status: "ACTIVE",
      requirements: {
        requiredContent: ["Use footage from the provided interview only"],
        requiredSpeaker: "Steve Wynn must be on screen or audible",
        requiredHashtags: ["clipearn", "stevewynn"],
        requiredMentions: [],
        videoLength: "15–60 seconds",
        captionRequirements: "Burned-in captions on every clip",
        platformRequirements: "Vertical 9:16, posted publicly",
        qualityRequirements: "1080p, no letterboxing",
        watermarkRules: "No third-party editor watermarks",
        contentRules: ["Strong hook in the first 2 seconds"],
      },
      prohibitedContent: ["Misleading edits that change the meaning of a quote", "Copyrighted music"],
      createdBy: { connect: { id: manager.id } },
      isDevData: true,
    },
    {
      name: "Indie Game Launch Trailer Cuts",
      brandName: "Pixel Harbor (dev sample)",
      description: "DEVELOPMENT SAMPLE. Short gameplay clips from the launch trailer with a call-to-action to wishlist.",
      cpm: new Prisma.Decimal("2"),
      totalBudget: new Prisma.Decimal("5000"),
      minimumViewsForPayout: 50_000,
      maximumViewsPerClip: 1_000_000,
      allowedPlatforms: ["TIKTOK", "YOUTUBE"],
      viewEligibilityMode: "FROM_APPROVAL",
      status: "ACTIVE",
      requirements: { requiredHashtags: ["pixelharbor"], requiredMentions: ["pixelharbor"], videoLength: "10–45 seconds", contentRules: ["End with the wishlist call-to-action"] },
      prohibitedContent: ["Spoilers past chapter 1"],
      createdBy: { connect: { id: manager.id } },
      isDevData: true,
    },
    {
      name: "Fitness App Before/After",
      brandName: "LiftLog (dev sample)",
      description: "DEVELOPMENT SAMPLE. Motivational transformation clips featuring the app's workout tracker.",
      cpm: new Prisma.Decimal("0.5"),
      totalBudget: new Prisma.Decimal("2500"),
      minimumViewsForPayout: 0,
      allowedPlatforms: ["INSTAGRAM", "TIKTOK"],
      viewEligibilityMode: "LIFETIME",
      allowCrossCampaign: false,
      status: "ACTIVE",
      requirements: { requiredContent: ["Show the app on screen for at least 3 seconds"], requiredHashtags: ["liftlog"] },
      prohibitedContent: ["Medical claims", "Before/after photos of minors"],
      createdBy: { connect: { id: admin.id } },
      isDevData: true,
    },
    {
      name: "Podcast Highlights (Draft)",
      brandName: "Late Night Pod (dev sample)",
      description: "DEVELOPMENT SAMPLE draft campaign — not visible to clippers until published.",
      cpm: new Prisma.Decimal("1.25"),
      totalBudget: new Prisma.Decimal("3000"),
      minimumViewsForPayout: 25_000,
      allowedPlatforms: ["YOUTUBE", "INSTAGRAM"],
      status: "DRAFT",
      requirements: {},
      prohibitedContent: [],
      createdBy: { connect: { id: manager.id } },
      isDevData: true,
    },
  ];

  for (const data of campaigns) {
    const existing = await db.campaign.findFirst({ where: { name: data.name, isDevData: true } });
    if (existing) continue;
    const c = await db.campaign.create({ data });
    await db.campaignRateVersion.create({ data: { campaignId: c.id, cpm: c.cpm, createdById: c.createdById } });
  }

  const steve = await db.campaign.findFirstOrThrow({ where: { name: "Steve Wynn #2", isDevData: true } });
  await db.campaignMembership.upsert({
    where: { campaignId_userId: { campaignId: steve.id, userId: clipper.id } },
    update: {},
    create: { campaignId: steve.id, userId: clipper.id },
  });

  console.log("\nSeeded development data (isDevData = true).");
  console.log("Staff logins: demo-admin@clipearn.test, demo-manager@clipearn.test");
  if (!process.env.SEED_STAFF_PASSWORD) console.log(`Generated staff password (shown once): ${password}`);
  console.log("Demo clipper: use the dev login button on /login (DEV_LOGIN_ENABLED=true).\n");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
