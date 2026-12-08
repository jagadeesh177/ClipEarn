-- Global leaderboard filters the ledger and approved submissions by time window.
CREATE INDEX "earnings_ledger_created_at_idx" ON "earnings_ledger"("created_at");
CREATE INDEX "submissions_status_reviewed_at_idx" ON "submissions"("status", "reviewed_at");
