// Client-safe enum labels (mirrors Prisma enums without importing server code).

export type PlatformKey = "INSTAGRAM" | "TIKTOK" | "YOUTUBE";
export const PLATFORMS: PlatformKey[] = ["INSTAGRAM", "TIKTOK", "YOUTUBE"];
export const PLATFORM_NAME: Record<PlatformKey, string> = { INSTAGRAM: "Instagram", TIKTOK: "TikTok", YOUTUBE: "YouTube" };

export const REJECTION_REASONS = [
  ["REQUIREMENT_NOT_FOLLOWED", "Campaign requirement not followed"],
  ["WRONG_ACCOUNT", "Wrong account"],
  ["WRONG_CONTENT", "Wrong content"],
  ["DUPLICATE", "Duplicate"],
  ["LOW_QUALITY", "Low quality"],
  ["PROHIBITED_CONTENT", "Prohibited content"],
  ["COPYRIGHT_ISSUE", "Copyright issue"],
  ["INCORRECT_PLATFORM", "Incorrect platform"],
  ["OTHER", "Other"],
] as const;
export const REJECTION_LABEL = Object.fromEntries(REJECTION_REASONS) as Record<string, string>;

export type Tone = "ok" | "warn" | "bad" | "info" | "neutral" | "brand";

export const STATUS_TONE: Record<string, Tone> = {
  APPROVED: "ok",
  VERIFIED: "ok",
  ACTIVE: "ok",
  PAID: "ok",
  QUALIFIED: "ok",
  RESOLVED: "ok",
  PENDING: "warn",
  PROCESSING: "info",
  PAUSED: "warn",
  DRAFT: "neutral",
  SIGNED_UP: "info",
  REJECTED: "bad",
  FAILED: "bad",
  BANNED: "bad",
  SUSPENDED: "warn",
  REVOKED: "bad",
  DISCONNECTED: "neutral",
  ENDED: "neutral",
  CANCELLED: "neutral",
  REMOVED: "neutral",
  OPEN: "warn",
  DISMISSED: "neutral",
  LOW: "info",
  MEDIUM: "warn",
  HIGH: "bad",
  CRITICAL: "bad",
};

export const ELIGIBILITY_LABEL: Record<string, string> = {
  FROM_SUBMISSION: "Views after submission",
  FROM_APPROVAL: "Views after approval",
  LIFETIME: "All lifetime views",
};

export const AVAILABILITY_LABEL: Record<string, string> = {
  AVAILABLE: "Available",
  DELETED: "Video deleted",
  PRIVATE: "Video private",
  UNAVAILABLE: "Video unavailable",
  ACCOUNT_DISCONNECTED: "Account disconnected",
};
