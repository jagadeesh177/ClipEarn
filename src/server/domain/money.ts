import { Prisma } from "@prisma/client";

/**
 * Money helpers. All arithmetic goes through Prisma.Decimal (decimal.js) —
 * never JavaScript floats. $1.25 stays exactly 1.25.
 */
export const Decimal = Prisma.Decimal;
export type Decimal = Prisma.Decimal;

export type MoneyInput = Prisma.Decimal | string | number;

export const D = (v: MoneyInput | null | undefined): Prisma.Decimal => new Prisma.Decimal(v ?? 0);
export const ZERO = new Prisma.Decimal(0);

/** Earnings for `views` at `cpm` dollars per 1,000 views — exact, unrounded. */
export function earningsFor(views: number, cpm: MoneyInput): Prisma.Decimal {
  if (!Number.isInteger(views) || views < 0) throw new Error("views must be a non-negative integer");
  return D(cpm).mul(views).div(1000);
}

/** Largest whole number of views payable from `budget` at `cpm`. */
export function maxPayableViews(budget: MoneyInput, cpm: MoneyInput): number {
  const rate = D(cpm);
  if (rate.lte(0)) return 0;
  return D(budget).mul(1000).div(rate).floor().toNumber();
}

/** Round down to whole cents (used when converting accrued earnings into a payout). */
export const toCentsFloor = (v: MoneyInput) => D(v).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN);

/** Display formatting — only for presentation, never for calculation. */
export function formatUsd(v: MoneyInput | null | undefined): string {
  const d = D(v).toDecimalPlaces(2, Prisma.Decimal.ROUND_DOWN);
  const [int, frac] = d.abs().toFixed(2).split(".");
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const s = `$${grouped}.${frac}`;
  return d.isNegative() ? `-${s}` : s;
}

/** Platform fee split. Fee is rounded half-up to the cent; net is the remainder so gross = net + fee exactly. */
export function applyFee(gross: MoneyInput, feePercent: MoneyInput) {
  const g = toCentsFloor(gross);
  const fee = g.mul(D(feePercent)).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  return { gross: g, fee, net: g.sub(fee) };
}
