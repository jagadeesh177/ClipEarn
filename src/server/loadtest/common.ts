/**
 * Shared helpers for the load-test harness. The harness ONLY ever runs against the
 * `clipearn_loadtest` schema — it refuses any other schema so it can never touch live data.
 */
import { performance } from "node:perf_hooks";
export { assertLoadtestDb, LOADTEST_SCHEMA } from "./guard";

/** Deterministic PRNG so "before" and "after" runs do identical work. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function pool<T, R>(items: T[], concurrency: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!, i);
      }
    }),
  );
  return out;
}

export class Stats {
  private samples = new Map<string, number[]>();
  private outcomes = new Map<string, Map<string, number>>();
  async time<T>(label: string, fn: () => Promise<T>): Promise<T> {
    const t0 = performance.now();
    try {
      return await fn();
    } finally {
      const arr = this.samples.get(label) ?? [];
      arr.push(performance.now() - t0);
      this.samples.set(label, arr);
    }
  }
  count(label: string, outcome: string) {
    const m = this.outcomes.get(label) ?? new Map<string, number>();
    m.set(outcome, (m.get(outcome) ?? 0) + 1);
    this.outcomes.set(label, m);
  }
  summary() {
    const pct = (a: number[], p: number) => a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))]!;
    const timings: Record<string, { n: number; p50: number; p95: number; max: number }> = {};
    for (const [k, v] of this.samples) {
      const a = [...v].sort((x, y) => x - y);
      timings[k] = { n: a.length, p50: Math.round(pct(a, 50)), p95: Math.round(pct(a, 95)), max: Math.round(a[a.length - 1]!) };
    }
    const outcomes: Record<string, Record<string, number>> = {};
    for (const [k, m] of this.outcomes) outcomes[k] = Object.fromEntries(m);
    return { timings, outcomes };
  }
}

export const errCode = (e: unknown) =>
  (e as { code?: string }).code ?? (e as Error).constructor?.name ?? "Error";
