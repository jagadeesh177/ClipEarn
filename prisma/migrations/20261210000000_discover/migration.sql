-- Discover page: campaign category + featured flag (additive, defaults keep existing rows valid).
CREATE TYPE "CampaignCategory" AS ENUM ('CLIPPING', 'MUSIC', 'LOGO', 'UGC');

ALTER TABLE "campaigns"
  ADD COLUMN "category" "CampaignCategory" NOT NULL DEFAULT 'CLIPPING',
  ADD COLUMN "is_featured" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "campaigns_status_is_featured_idx" ON "campaigns"("status", "is_featured");
