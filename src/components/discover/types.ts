import type { PlatformKey } from "@/lib/labels";

/** Serialisable campaign shape used by every Discover card (Decimals pre-formatted as strings). */
export interface DiscoverCampaign {
  id: string;
  name: string;
  brandName: string;
  imageUrl: string | null;
  category: "CLIPPING" | "MUSIC" | "LOGO" | "UGC";
  createdAt: string;
  allowedPlatforms: PlatformKey[];
  /** USD paid per 1,000,000 eligible views (CPM × 1000). */
  payPerMillion: string;
  remaining: string;
  usedPct: number;
  joined: boolean;
}

export const CATEGORY_LABEL: Record<DiscoverCampaign["category"], string> = {
  CLIPPING: "Clipping",
  MUSIC: "Music",
  LOGO: "Logo",
  UGC: "UGC",
};

/** "$1,000.00" → "$1,000"; keeps cents when they matter. */
export const money = (s: string) => {
  const [i, f = ""] = s.split(".");
  const int = (i || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const cents = (f + "00").slice(0, 2);
  return `$${int}${cents === "00" ? "" : `.${cents}`}`;
};

/** Short relative age: "10h ago", "5d ago". */
export function age(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${Math.max(1, m)}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}
