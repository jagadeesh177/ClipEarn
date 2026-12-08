import type { SubmissionStatus, ViewEligibilityMode } from "@prisma/client";
import { D, earningsFor, maxPayableViews, type MoneyInput } from "./money";

/**
 * Pure earnings calculation — no I/O, fully unit-tested.
 *
 * Rules (spec §25–§33, §49):
 *  - Only APPROVED submissions accrue. PENDING / REJECTED / PAUSED / REMOVED → nothing.
 *  - eligible = min(current − baseline, maxViewsPerClip), never negative.
 *  - Eligible views are monotonic: if the platform count drops we never claw back,
 *    we simply credit nothing until the count exceeds the previous high-water mark.
 *  - Only the *delta* since the last accrual is credited, at the CPM in force now.
 *    Old ledger rows keep the rate they were written at, so CPM changes never
 *    rewrite history.
 *  - Credits are capped so the campaign's used budget can never exceed its total.
 */
export interface AccrualInput {
  status: SubmissionStatus;
  currentViews: number;
  baselineViews: number;
  previousEligibleViews: number;
  maxViewsPerClip: number | null;
  cpm: MoneyInput;
  campaignRemainingBudget: MoneyInput;
}

export interface AccrualResult {
  /** New high-water eligible view count for the submission. */
  eligibleViews: number;
  /** Views newly credited in this accrual (may be < uncapped delta when budget runs out). */
  creditedViews: number;
  /** Exact amount credited. */
  amount: ReturnType<typeof D>;
  /** True when the budget cap truncated this accrual (or the budget was already empty). */
  budgetExhausted: boolean;
}

export function eligibleViewsFor(currentViews: number, baselineViews: number, maxViewsPerClip: number | null): number {
  const raw = Math.max(0, currentViews - baselineViews);
  return maxViewsPerClip != null ? Math.min(raw, maxViewsPerClip) : raw;
}

export function baselineFor(
  mode: ViewEligibilityMode,
  viewsAtSubmission: number | null | undefined,
  viewsAtApproval: number | null | undefined,
): number {
  switch (mode) {
    case "LIFETIME":
      return 0;
    case "FROM_APPROVAL":
      return viewsAtApproval ?? viewsAtSubmission ?? 0;
    case "FROM_SUBMISSION":
    default:
      // If the count at submission is unknown (e.g. staff-recorded platforms), fall back to the
      // count at approval so views from before the clip was submitted are never paid.
      return viewsAtSubmission ?? viewsAtApproval ?? 0;
  }
}

export function computeAccrual(input: AccrualInput): AccrualResult {
  const none = (exhausted = false): AccrualResult => ({
    eligibleViews: input.previousEligibleViews,
    creditedViews: 0,
    amount: D(0),
    budgetExhausted: exhausted,
  });

  if (input.status !== "APPROVED") return none();

  const target = eligibleViewsFor(input.currentViews, input.baselineViews, input.maxViewsPerClip);
  const delta = target - input.previousEligibleViews;
  if (delta <= 0) return none();

  const remaining = D(input.campaignRemainingBudget);
  if (remaining.lte(0)) return none(true);

  const affordable = maxPayableViews(remaining, input.cpm);
  const credited = Math.min(delta, affordable);
  if (credited <= 0) return none(true);

  return {
    eligibleViews: input.previousEligibleViews + credited,
    creditedViews: credited,
    amount: earningsFor(credited, input.cpm),
    budgetExhausted: credited < delta,
  };
}

/** Minimum-payout progress for a clipper inside one campaign (spec §34). */
export function payoutProgress(eligibleViews: number, minimumViewsForPayout: number) {
  const required = Math.max(0, minimumViewsForPayout);
  const reached = eligibleViews >= required;
  return {
    current: eligibleViews,
    required,
    remaining: Math.max(0, required - eligibleViews),
    reached,
    percent: required === 0 ? 100 : Math.min(100, Math.floor((eligibleViews / required) * 100)),
  };
}
