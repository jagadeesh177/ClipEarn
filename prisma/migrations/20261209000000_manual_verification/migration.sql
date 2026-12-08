-- Manager-verified mode for platforms without API access (Instagram / TikTok until OAuth is set up).
ALTER TYPE "SnapshotSource" ADD VALUE IF NOT EXISTS 'MANUAL_ENTRY';
ALTER TABLE "social_accounts" ADD COLUMN "verification_requested_at" TIMESTAMP(3);
