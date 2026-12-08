import { reconcileMembershipAggregates } from "@/server/services/leaderboard";
import { refreshExpiringTokens } from "@/server/services/social-accounts";
import { syncAllDue } from "@/server/services/view-sync";
import { checkIntegrations } from "@/server/services/integration-check";
import {
  campaignEndingNotices,
  checkCampaignBudgets,
  detectSuspiciousActivity,
  expireCampaigns,
  purgeExpiredSessions,
} from "./maintenance";

export const syncIntervalHours = () => Number(process.env.VIEW_SYNC_INTERVAL_HOURS ?? 8) || 8;

/**
 * Scheduled jobs (spec §62). The worker schedules these with BullMQ; each can also be
 * run once from the CLI: `npm run jobs:run -- <name>`.
 * `sync-approved-video-views` fans out to per-submission `process-earnings` jobs in the
 * worker (retried with exponential backoff); `syncAllDue` is the in-process equivalent.
 */
export const JOBS = {
  "sync-approved-video-views": { every: () => syncIntervalHours() * 3_600_000, run: () => syncAllDue(syncIntervalHours()) },
  "refresh-social-tokens": { every: () => 6 * 3_600_000, run: () => refreshExpiringTokens() },
  "update-leaderboards": { every: () => 60 * 60_000, run: async () => ({ rows: await reconcileMembershipAggregates() }) },
  "check-campaign-budgets": { every: () => 15 * 60_000, run: () => checkCampaignBudgets() },
  "expire-campaigns": { every: () => 10 * 60_000, run: () => expireCampaigns() },
  "send-notifications": { every: () => 60 * 60_000, run: () => campaignEndingNotices() },
  "detect-suspicious-activity": { every: () => 6 * 3_600_000, run: () => detectSuspiciousActivity() },
  "check-integrations": { every: () => 24 * 3_600_000, run: () => checkIntegrations() },
  "purge-expired-sessions": { every: () => 24 * 3_600_000, run: () => purgeExpiredSessions() },
} as const;

export type JobName = keyof typeof JOBS;
