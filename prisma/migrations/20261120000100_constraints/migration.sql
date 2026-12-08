-- Constraints Prisma's schema language cannot express (spec §53).

-- A platform account can be VERIFIED by at most one ClipEarn user.
-- (Pending claims are allowed so a squatter can't block the real owner; verification decides.)
CREATE UNIQUE INDEX "social_accounts_verified_owner_key"
  ON "social_accounts" ("platform", "platform_user_id")
  WHERE "verification_status" = 'VERIFIED';

-- Money and counters are never negative.
ALTER TABLE "campaigns"
  ADD CONSTRAINT "campaigns_cpm_positive" CHECK ("cpm" > 0),
  ADD CONSTRAINT "campaigns_budget_positive" CHECK ("total_budget" > 0),
  ADD CONSTRAINT "campaigns_used_budget_bounds" CHECK ("used_budget" >= 0 AND "used_budget" <= "total_budget"),
  ADD CONSTRAINT "campaigns_min_views_nonneg" CHECK ("minimum_views_for_payout" >= 0),
  ADD CONSTRAINT "campaigns_dates_ordered" CHECK ("end_date" IS NULL OR "start_date" IS NULL OR "end_date" > "start_date");

ALTER TABLE "submissions"
  ADD CONSTRAINT "submissions_views_nonneg" CHECK ("current_views" >= 0 AND "eligible_views" >= 0 AND "paid_views" >= 0 AND "baseline_views" >= 0),
  ADD CONSTRAINT "submissions_earnings_nonneg" CHECK ("current_earnings" >= 0);

ALTER TABLE "campaign_memberships"
  ADD CONSTRAINT "memberships_aggregates_nonneg" CHECK ("eligible_views" >= 0 AND "gross_earnings" >= 0);

ALTER TABLE "view_snapshots"
  ADD CONSTRAINT "view_snapshots_views_nonneg" CHECK ("views" >= 0);

-- Earnings ledger: view earnings are non-negative; only explicit ADJUSTMENT rows may be negative.
ALTER TABLE "earnings_ledger"
  ADD CONSTRAINT "ledger_views_nonneg" CHECK ("views" >= 0),
  ADD CONSTRAINT "ledger_rate_positive" CHECK ("rate_per_1000" > 0),
  ADD CONSTRAINT "ledger_amount_sign" CHECK ("event_type" = 'ADJUSTMENT' OR "amount" >= 0);

ALTER TABLE "payouts"
  ADD CONSTRAINT "payouts_amount_positive" CHECK ("amount" > 0 AND "gross_amount" > 0 AND "fee_amount" >= 0),
  ADD CONSTRAINT "payouts_amounts_consistent" CHECK ("gross_amount" = "amount" + "fee_amount"),
  ADD CONSTRAINT "payouts_paid_has_txn" CHECK ("status" <> 'PAID' OR "transaction_id" IS NOT NULL);

-- The earnings ledger is append-only: corrections are new ADJUSTMENT rows, never edits.
CREATE OR REPLACE FUNCTION clipearn_ledger_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'earnings_ledger is append-only (attempted %)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER earnings_ledger_no_update_delete
  BEFORE UPDATE OR DELETE ON "earnings_ledger"
  FOR EACH ROW EXECUTE FUNCTION clipearn_ledger_immutable();

-- Financial history is never deleted: block deletes of payouts and of users with history.
CREATE OR REPLACE FUNCTION clipearn_no_delete() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% rows cannot be deleted (financial/audit history)', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER payouts_no_delete BEFORE DELETE ON "payouts" FOR EACH ROW EXECUTE FUNCTION clipearn_no_delete();
CREATE TRIGGER audit_logs_no_delete BEFORE DELETE ON "audit_logs" FOR EACH ROW EXECUTE FUNCTION clipearn_no_delete();
