import { Prisma, type CampaignCategory, type CampaignStatus, type Platform, type Role } from "@prisma/client";
import { z } from "zod";
import { D } from "@/server/domain/money";
import { requirementsSchema } from "@/server/domain/requirements";
import { db, tbl } from "@/server/db";
import { Errors } from "@/server/errors";
import { audit } from "./audit";
import { notify } from "./notifications";

const PLATFORMS = ["INSTAGRAM", "TIKTOK", "YOUTUBE"] as const;
export const CATEGORIES = ["CLIPPING", "MUSIC", "LOGO", "UGC"] as const;
const money = (max: number) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^\d+(\.\d{1,4})?$/.test(v), "must be a positive amount")
    .refine((v) => Number(v) > 0 && Number(v) <= max, `must be between 0 and ${max}`);

export const campaignInputSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    brandName: z.string().trim().min(1).max(120),
    description: z.string().trim().min(10).max(5000),
    imageUrl: z.string().trim().url().max(500).startsWith("https://").optional().or(z.literal("")),
    category: z.enum(CATEGORIES).default("CLIPPING"),
    isFeatured: z.boolean().default(false),
    startDate: z.coerce.date().optional().nullable(),
    endDate: z.coerce.date().optional().nullable(),
    cpm: money(1000),
    totalBudget: money(10_000_000),
    minimumViewsForPayout: z.coerce.number().int().min(0).max(1_000_000_000),
    maximumViewsPerClip: z.coerce.number().int().min(1).max(2_000_000_000).optional().nullable(),
    maxSubmissionsPerUser: z.coerce.number().int().min(1).max(10_000).optional().nullable(),
    allowedPlatforms: z.array(z.enum(PLATFORMS)).min(1),
    requirements: requirementsSchema,
    prohibitedContent: z.array(z.string().trim().min(1).max(300)).max(30).default([]),
    viewEligibilityMode: z.enum(["FROM_SUBMISSION", "FROM_APPROVAL", "LIFETIME"]).default("FROM_SUBMISSION"),
    allowCrossCampaign: z.boolean().default(true),
    payoutProgressCopy: z.string().trim().max(200).optional().nullable(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate > v.startDate, { message: "End date must be after start date", path: ["endDate"] });

export type CampaignInput = z.infer<typeof campaignInputSchema>;

function toData(input: CampaignInput) {
  return {
    name: input.name,
    brandName: input.brandName,
    description: input.description,
    imageUrl: input.imageUrl || null,
    category: input.category,
    isFeatured: input.isFeatured,
    startDate: input.startDate ?? null,
    endDate: input.endDate ?? null,
    cpm: D(input.cpm),
    totalBudget: D(input.totalBudget),
    minimumViewsForPayout: input.minimumViewsForPayout,
    maximumViewsPerClip: input.maximumViewsPerClip ?? null,
    maxSubmissionsPerUser: input.maxSubmissionsPerUser ?? null,
    allowedPlatforms: input.allowedPlatforms as Platform[],
    requirements: input.requirements as Prisma.InputJsonValue,
    prohibitedContent: input.prohibitedContent,
    viewEligibilityMode: input.viewEligibilityMode,
    allowCrossCampaign: input.allowCrossCampaign,
    payoutProgressCopy: input.payoutProgressCopy || null,
  };
}

export async function createCampaign(actorId: string, input: CampaignInput, publish: boolean, ip: string | null) {
  return db.$transaction(async (tx) => {
    const c = await tx.campaign.create({
      data: { ...toData(input), status: publish ? "ACTIVE" : "DRAFT", createdById: actorId },
    });
    await tx.campaignRateVersion.create({ data: { campaignId: c.id, cpm: c.cpm, createdById: actorId } });
    await audit({ actorId, action: "CAMPAIGN_CREATED", targetType: "campaign", targetId: c.id, newValue: { ...input, status: c.status }, ip }, tx);
    return c;
  });
}

/**
 * Edits never rewrite history: a CPM change creates a new rate version and only
 * applies to views that become eligible afterwards (ledger rows keep their rate).
 */
export async function updateCampaign(actorId: string, id: string, input: CampaignInput, ip: string | null) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM ${tbl("campaigns")} WHERE id = ${id} FOR UPDATE`;
    const before = await tx.campaign.findUnique({ where: { id } });
    if (!before) throw Errors.notFound("Campaign");
    if (before.status === "ENDED" || before.status === "CANCELLED") {
      throw Errors.validation("Ended or cancelled campaigns can no longer be edited.");
    }
    const data = toData(input);
    if (data.totalBudget.lt(before.usedBudget)) {
      throw Errors.validation(`Budget cannot be lower than the amount already earned ($${before.usedBudget.toFixed(2)}).`);
    }
    const updated = await tx.campaign.update({
      where: { id },
      data: {
        ...data,
        // Raising the budget re-opens earning if it had been exhausted.
        ...(data.totalBudget.gt(before.usedBudget) ? { budgetExhaustedAt: null, budgetWarningSentAt: null } : {}),
      },
    });
    if (!before.cpm.eq(updated.cpm)) {
      await tx.campaignRateVersion.create({ data: { campaignId: id, cpm: updated.cpm, createdById: actorId } });
      await audit({ actorId, action: "CAMPAIGN_CPM_CHANGED", targetType: "campaign", targetId: id, oldValue: { cpm: before.cpm }, newValue: { cpm: updated.cpm }, ip }, tx);
    }
    if (!before.totalBudget.eq(updated.totalBudget)) {
      await audit({ actorId, action: "CAMPAIGN_BUDGET_CHANGED", targetType: "campaign", targetId: id, oldValue: { totalBudget: before.totalBudget }, newValue: { totalBudget: updated.totalBudget }, ip }, tx);
    }
    await audit({ actorId, action: "CAMPAIGN_EDITED", targetType: "campaign", targetId: id, oldValue: before, newValue: updated, ip }, tx);
    return updated;
  });
}

export type CampaignAction = "publish" | "pause" | "resume" | "end" | "cancel";

const TRANSITIONS: Record<CampaignAction, { from: CampaignStatus[]; to: CampaignStatus }> = {
  publish: { from: ["DRAFT"], to: "ACTIVE" },
  pause: { from: ["ACTIVE"], to: "PAUSED" },
  resume: { from: ["PAUSED"], to: "ACTIVE" },
  end: { from: ["ACTIVE", "PAUSED"], to: "ENDED" },
  cancel: { from: ["DRAFT", "ACTIVE", "PAUSED"], to: "CANCELLED" },
};

/** Campaign state machine. Admins may override (any state → any target) — always audited. */
export async function changeCampaignStatus(actor: { id: string; role: Role }, id: string, action: CampaignAction, ip: string | null) {
  const t = TRANSITIONS[action];
  return db.$transaction(async (tx) => {
    const c = await tx.campaign.findUnique({ where: { id } });
    if (!c) throw Errors.notFound("Campaign");
    if (!t.from.includes(c.status) && actor.role !== "ADMIN") {
      throw Errors.validation(`Cannot ${action} a campaign that is ${c.status.toLowerCase()}.`);
    }
    if (action === "publish" || action === "resume") {
      if (c.endDate && c.endDate < new Date()) throw Errors.validation("The campaign end date has passed — extend it first.");
    }
    const updated = await tx.campaign.update({ where: { id }, data: { status: t.to } });
    await audit({ actorId: actor.id, action: "CAMPAIGN_STATUS_CHANGED", targetType: "campaign", targetId: id, oldValue: { status: c.status }, newValue: { status: t.to, override: !t.from.includes(c.status) }, ip }, tx);
    return updated;
  });
}

/* ── Read models ─────────────────────────────────────────────────────── */

export const CAMPAIGN_SORTS = ["popular", "newest", "highest_pay", "ending_soon"] as const;
export type CampaignSort = (typeof CAMPAIGN_SORTS)[number];

const SORT_ORDER: Record<CampaignSort, Prisma.CampaignOrderByWithRelationInput[]> = {
  popular: [{ memberships: { _count: "desc" } }, { createdAt: "desc" }],
  newest: [{ createdAt: "desc" }],
  highest_pay: [{ cpm: "desc" }, { createdAt: "desc" }],
  ending_soon: [{ endDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
};

export interface CampaignListFilters {
  search?: string;
  platform?: Platform;
  status?: CampaignStatus;
  category?: CampaignCategory;
  sort?: CampaignSort;
  skip: number;
  take: number;
}

/** Views / review-time aggregates for a set of campaigns, computed in SQL. */
async function campaignAggregates(ids: string[]) {
  if (ids.length === 0) return new Map<string, { views: number; avgReviewHours: number | null; clippers: number }>();
  const rows = await db.$queryRaw<{ campaign_id: string; views: bigint | null; avg_review_hours: number | null }[]>`
    SELECT campaign_id,
           SUM(CASE WHEN status = 'APPROVED' THEN eligible_views ELSE 0 END)::bigint AS views,
           AVG(EXTRACT(EPOCH FROM (reviewed_at - submitted_at)) / 3600.0)
             FILTER (WHERE reviewed_at IS NOT NULL)::float8 AS avg_review_hours
      FROM ${tbl("submissions")}
     WHERE campaign_id IN (${Prisma.join(ids)})
     GROUP BY campaign_id`;
  const members = await db.campaignMembership.groupBy({ by: ["campaignId"], where: { campaignId: { in: ids } }, _count: { _all: true } });
  const memberMap = new Map(members.map((m) => [m.campaignId, m._count._all]));
  const map = new Map<string, { views: number; avgReviewHours: number | null; clippers: number }>();
  for (const id of ids) map.set(id, { views: 0, avgReviewHours: null, clippers: memberMap.get(id) ?? 0 });
  for (const r of rows) {
    map.set(r.campaign_id, { views: Number(r.views ?? 0), avgReviewHours: r.avg_review_hours, clippers: memberMap.get(r.campaign_id) ?? 0 });
  }
  return map;
}

export async function listCampaigns(filters: CampaignListFilters, opts: { forClipperId?: string; staff?: boolean } = {}) {
  // Clippers only ever see published campaigns (ACTIVE by default; PAUSED/ENDED when filtered).
  const clipperVisible: CampaignStatus[] = ["ACTIVE", "PAUSED", "ENDED"];
  const statusWhere: Prisma.CampaignWhereInput = opts.staff
    ? filters.status
      ? { status: filters.status }
      : {}
    : { status: filters.status && clipperVisible.includes(filters.status) ? filters.status : "ACTIVE" };
  const where: Prisma.CampaignWhereInput = {
    ...statusWhere,
    ...(filters.platform ? { allowedPlatforms: { has: filters.platform } } : {}),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.search
      ? { OR: [{ name: { contains: filters.search, mode: "insensitive" } }, { brandName: { contains: filters.search, mode: "insensitive" } }] }
      : {}),
  };
  const [rows, total, budgetAgg] = await Promise.all([
    db.campaign.findMany({ where, orderBy: [{ status: "asc" }, ...SORT_ORDER[filters.sort ?? "newest"]], skip: filters.skip, take: filters.take }),
    db.campaign.count({ where }),
    db.campaign.aggregate({ where: { status: "ACTIVE" }, _sum: { totalBudget: true, usedBudget: true }, _count: { _all: true } }),
  ]);
  const aggs = await campaignAggregates(rows.map((r) => r.id));
  const joined = opts.forClipperId
    ? new Set(
        (await db.campaignMembership.findMany({ where: { userId: opts.forClipperId, campaignId: { in: rows.map((r) => r.id) } }, select: { campaignId: true } })).map((m) => m.campaignId),
      )
    : new Set<string>();
  return {
    total,
    activeCount: budgetAgg._count._all,
    availableBudget: D(budgetAgg._sum.totalBudget).sub(D(budgetAgg._sum.usedBudget)),
    items: rows.map((c) => ({
      ...c,
      ...aggs.get(c.id)!,
      remainingBudget: c.totalBudget.sub(c.usedBudget),
      maxPayableViews: c.cpm.gt(0) ? c.totalBudget.mul(1000).div(c.cpm).floor().toNumber() : 0,
      joined: joined.has(c.id),
    })),
  };
}

/**
 * Discover rails for a clipper: Featured (manager-picked, else best-paying with budget
 * left) and For You (live campaigns on platforms the clipper has a verified account for,
 * not yet joined).
 */
export async function discoverRails(userId: string) {
  const live: Prisma.CampaignWhereInput = { status: "ACTIVE", budgetExhaustedAt: null };
  const [picked, accounts, joined] = await Promise.all([
    db.campaign.findMany({ where: { ...live, isFeatured: true }, orderBy: { createdAt: "desc" }, take: 8 }),
    db.socialAccount.findMany({ where: { userId, verificationStatus: "VERIFIED" }, select: { platform: true } }),
    db.campaignMembership.findMany({ where: { userId }, select: { campaignId: true } }),
  ]);
  const featured = picked.length
    ? picked
    : await db.campaign.findMany({ where: live, orderBy: [{ cpm: "desc" }, { createdAt: "desc" }], take: 5 });
  const platforms = [...new Set(accounts.map((a) => a.platform))];
  const joinedIds = joined.map((m) => m.campaignId);
  const forYou = await db.campaign.findMany({
    where: {
      ...live,
      id: { notIn: joinedIds },
      ...(platforms.length ? { allowedPlatforms: { hasSome: platforms } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 12,
  });
  const joinedSet = new Set(joinedIds);
  const shape = (c: (typeof featured)[number]) => ({ ...c, remainingBudget: c.totalBudget.sub(c.usedBudget), joined: joinedSet.has(c.id) });
  return { featured: featured.map(shape), forYou: forYou.map(shape) };
}

export async function getCampaign(id: string, opts: { staff?: boolean } = {}) {
  const c = await db.campaign.findUnique({ where: { id } });
  // Clippers can only see published campaigns.
  if (!c || (!opts.staff && c.status === "DRAFT")) throw Errors.notFound("Campaign");
  const aggs = (await campaignAggregates([id])).get(id)!;
  return {
    ...c,
    ...aggs,
    remainingBudget: c.totalBudget.sub(c.usedBudget),
    maxPayableViews: c.cpm.gt(0) ? c.totalBudget.mul(1000).div(c.cpm).floor().toNumber() : 0,
  };
}

/* ── Membership ──────────────────────────────────────────────────────── */

/** Idempotent join: a duplicate join returns the existing membership (spec §14). */
export async function joinCampaign(userId: string, campaignId: string, ip: string | null) {
  const c = await db.campaign.findUnique({ where: { id: campaignId }, select: { id: true, name: true, status: true, endDate: true } });
  if (!c || c.status === "DRAFT") throw Errors.notFound("Campaign");
  const existing = await db.campaignMembership.findUnique({ where: { campaignId_userId: { campaignId, userId } } });
  if (existing) return { membership: existing, alreadyJoined: true };
  if (c.status !== "ACTIVE" || (c.endDate && c.endDate < new Date())) {
    throw Errors.validation("This campaign is not accepting new clippers right now.");
  }
  try {
    const membership = await db.$transaction(async (tx) => {
      const m = await tx.campaignMembership.create({ data: { campaignId, userId } });
      await audit({ actorId: userId, action: "CAMPAIGN_JOINED", targetType: "campaign", targetId: campaignId, ip }, tx);
      await notify(userId, { type: "CAMPAIGN_JOINED", title: `Joined ${c.name}`, message: "Read the requirements, then submit your first clip.", link: `/clipper/campaigns/${campaignId}` }, tx);
      return m;
    });
    return { membership, alreadyJoined: false };
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const m = await db.campaignMembership.findUniqueOrThrow({ where: { campaignId_userId: { campaignId, userId } } });
      return { membership: m, alreadyJoined: true };
    }
    throw e;
  }
}

export const getMembership = (userId: string, campaignId: string) =>
  db.campaignMembership.findUnique({ where: { campaignId_userId: { campaignId, userId } } });
