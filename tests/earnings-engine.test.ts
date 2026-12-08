import { describe, expect, it } from "vitest";
import { baselineFor, computeAccrual, eligibleViewsFor, payoutProgress } from "@/server/domain/earnings-engine";
import { applyFee, D, earningsFor, formatUsd, maxPayableViews, toCentsFloor } from "@/server/domain/money";

const base = {
  status: "APPROVED" as const,
  baselineViews: 0,
  previousEligibleViews: 0,
  maxViewsPerClip: null,
  campaignRemainingBudget: "10000",
};

describe("earnings formula (spec §30, §63)", () => {
  it("100,000 views at $1 CPM = $100", () => {
    expect(earningsFor(100_000, "1").toFixed(2)).toBe("100.00");
  });
  it("250,000 views at $2 CPM = $500", () => {
    expect(earningsFor(250_000, "2").toFixed(2)).toBe("500.00");
  });
  it("50,000 additional eligible views at $1 = $50", () => {
    const r = computeAccrual({ ...base, cpm: "1", currentViews: 150_000, previousEligibleViews: 100_000 });
    expect(r.creditedViews).toBe(50_000);
    expect(r.amount.toFixed(2)).toBe("50.00");
  });
  it("never uses floating point: $1.25 CPM stays exact", () => {
    expect(earningsFor(3, "1.25").toString()).toBe("0.00375");
    expect(earningsFor(1000, "1.25").toString()).toBe("1.25");
    expect(D("0.1").add("0.2").toString()).toBe("0.3");
  });
});

describe("only approved clips earn (spec §25)", () => {
  for (const status of ["PENDING", "REJECTED", "PAUSED", "REMOVED"] as const) {
    it(`${status} → $0`, () => {
      const r = computeAccrual({ ...base, status, cpm: "1", currentViews: 1_000_000 });
      expect(r.creditedViews).toBe(0);
      expect(r.amount.toString()).toBe("0");
    });
  }
});

describe("eligibility", () => {
  it("subtracts the baseline and applies the per-clip cap", () => {
    expect(eligibleViewsFor(125_420, 5_420, null)).toBe(120_000);
    expect(eligibleViewsFor(2_000_000, 0, 1_000_000)).toBe(1_000_000);
    expect(eligibleViewsFor(10, 50, null)).toBe(0);
  });
  it("baseline depends on the campaign mode (spec §29)", () => {
    expect(baselineFor("FROM_SUBMISSION", 20_000, 25_000)).toBe(20_000);
    expect(baselineFor("FROM_APPROVAL", 20_000, 25_000)).toBe(25_000);
    expect(baselineFor("LIFETIME", 20_000, 25_000)).toBe(0);
  });
  it("never pays pre-submission views when the submission count is unknown (staff-recorded platforms)", () => {
    expect(baselineFor("FROM_SUBMISSION", null, 25_000)).toBe(25_000);
    expect(baselineFor("FROM_SUBMISSION", null, null)).toBe(0);
  });
  it("is monotonic — a view-count drop never claws back earnings", () => {
    const r = computeAccrual({ ...base, cpm: "1", currentViews: 90_000, previousEligibleViews: 100_000 });
    expect(r.creditedViews).toBe(0);
    expect(r.eligibleViews).toBe(100_000);
  });
});

describe("budget protection (spec §32–§33)", () => {
  it("max payable views = budget / CPM × 1000", () => {
    expect(maxPayableViews("10000", "1")).toBe(10_000_000);
    expect(maxPayableViews("10", "3")).toBe(3_333);
  });
  it("caps an accrual at the remaining budget and reports exhaustion", () => {
    const r = computeAccrual({ ...base, cpm: "2", currentViews: 500_000, campaignRemainingBudget: "100" });
    expect(r.creditedViews).toBe(50_000);
    expect(r.amount.toFixed(2)).toBe("100.00");
    expect(r.budgetExhausted).toBe(true);
  });
  it("credits nothing when the budget is empty", () => {
    const r = computeAccrual({ ...base, cpm: "1", currentViews: 500_000, campaignRemainingBudget: "0" });
    expect(r.creditedViews).toBe(0);
    expect(r.budgetExhausted).toBe(true);
  });
  it("never exceeds the budget even with awkward rates", () => {
    const r = computeAccrual({ ...base, cpm: "3", currentViews: 10_000_000, campaignRemainingBudget: "10" });
    expect(r.amount.lte(10)).toBe(true);
  });
});

describe("historical rates (spec §49)", () => {
  it("a later CPM only applies to the new delta", () => {
    const first = computeAccrual({ ...base, cpm: "1", currentViews: 100_000 });
    const second = computeAccrual({ ...base, cpm: "2", currentViews: 150_000, previousEligibleViews: first.eligibleViews });
    expect(first.amount.toFixed(2)).toBe("100.00");
    expect(second.amount.toFixed(2)).toBe("100.00"); // 50k × $2, the first 100k stay at $1
    expect(first.amount.add(second.amount).toFixed(2)).toBe("200.00");
  });
});

describe("payout maths", () => {
  it("progress toward the minimum payout threshold", () => {
    expect(payoutProgress(42_300, 100_000)).toMatchObject({ remaining: 57_700, reached: false, percent: 42 });
    expect(payoutProgress(0, 0).reached).toBe(true);
  });
  it("fee split always sums back to gross", () => {
    const { gross, fee, net } = applyFee("123.457", 3);
    expect(gross.toString()).toBe("123.45");
    expect(fee.toString()).toBe("3.7");
    expect(net.add(fee).eq(gross)).toBe(true);
  });
  it("truncates (never rounds up) when converting to cents and formatting", () => {
    expect(toCentsFloor("1.999").toString()).toBe("1.99");
    expect(formatUsd("122.0299")).toBe("$122.02");
    expect(formatUsd("9877.98")).toBe("$9,877.98");
  });
});
