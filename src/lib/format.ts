/**
 * Presentation-only formatting, safe for client components. Inputs are strings
 * (serialised Decimals) or integers — no money arithmetic happens here.
 */
export function usd(v: string | number | { toString(): string } | null | undefined): string {
  const s = v == null ? "0" : String(v);
  const neg = s.startsWith("-");
  const [intRaw = "0", fracRaw = ""] = s.replace("-", "").split(".");
  const frac = (fracRaw + "00").slice(0, 2); // truncate, never round up
  const int = intRaw.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}$${int}.${frac}`;
}

export const num = (n: number | null | undefined) => (n ?? 0).toLocaleString("en-US");

export function compact(n: number): string {
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function timeAgo(d: Date | string | null | undefined): string {
  if (!d) return "never";
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const days = Math.round(h / 24);
  return `${days} days ago`;
}

/** Dates are stored in UTC and rendered in the viewer's locale/timezone. */
export function dateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function date(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export function hours(h: number | null | undefined): string {
  if (h == null) return "—";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} days`;
}
