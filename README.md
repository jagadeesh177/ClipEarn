# ClipEarn

Creator-payout platform: brands fund clipping campaigns, clippers post short-form clips on TikTok / Instagram / YouTube, managers review them, and approved clips earn per 1,000 verified views.

**Stack:** Next.js 15 (App Router, TypeScript strict) · Tailwind · PostgreSQL + Prisma · Redis + BullMQ worker · Zod · Recharts · Vitest.

---

## Quick start (local development)

Prerequisites: Node 20+, PostgreSQL 14+, (optional) Redis 6+ for the background worker.

```bash
npm install
cp .env.example .env          # then edit DATABASE_URL and ENCRYPTION_KEY
npm run db:migrate            # applies prisma/migrations (schema + constraints/triggers)
npm run db:seed               # development data, all rows flagged isDevData
npm run dev                   # http://localhost:3000
```

To explore without any platform credentials, set in `.env`:

```
SOCIAL_PROVIDER_MODE=mock     # simulated social APIs + a visible "Development mode" banner
DEV_LOGIN_ENABLED=true        # one-click demo logins on /login and /manager/login
```

Both flags are **ignored when `NODE_ENV=production`**. Don't put `NODE_ENV` in `.env` — Next.js sets it (`next dev` → development, `next start` → production).

Background jobs:

```bash
npm run worker                              # BullMQ worker (needs REDIS_URL)
npm run jobs:run -- sync-approved-video-views   # run one job in-process, no Redis needed
```

Tests: `npm test` · Typecheck: `npm run typecheck` · Production build: `npm run build && npm start`.

### Production (Vercel)

Live at https://clipearn.vercel.app — Vercel project `clipearn`, deployed from this folder with `vercel deploy --prod`.

- Database: shared Neon DB, isolated in schema `clipearn_v2` (`?schema=clipearn_v2`).
- Scheduled jobs run via Vercel Cron → `/api/cron/<job>` (see `vercel.json`), authorised with `CRON_SECRET`. The Hobby plan only allows **daily** crons, so view sync is daily; upgrade to Pro (or call the endpoint from an external scheduler with `Authorization: Bearer $CRON_SECRET`) for every-8-hours.
- OAuth callbacks also answer at the legacy paths `/api/social-accounts/callback/{tiktok,instagram,youtube}`.
- First staff account: `$env:STAFF_PASSWORD="…"; npm run staff:create -- you@example.com "Your Name" ADMIN`

### Load testing

`src/server/loadtest/` seeds 100 clippers, 10 managers, 5 admins and 20 live campaigns, runs every workflow concurrently (joins, submissions + fraud cases, review races, view syncs, CPM change, budget exhaustion, payouts + races, all jobs), checks 13 data-integrity invariants, then load-tests every page/API over HTTP.

It runs as `POST /api/loadtest/{reset|seed|scenario|http}` and is **inert** unless `LOADTEST_SECRET` is set *and* `DATABASE_URL` uses `?schema=clipearn_loadtest` — never configure either on the live project. Deploy to a separate Vercel project in `sin1` with those two env vars, then call the phases with `Authorization: Bearer $LOADTEST_SECRET`.

---

## Architecture

```
src/
  app/                    Next.js routes (UI pages + /api/* REST handlers)
    clipper/*             Clipper area   (role CLIPPER)
    manager/(app)/*       Staff area     (MANAGER, ADMIN) — /manager/login is outside the guard
    admin/*               Admin-only pages
    api/*                 REST endpoints — thin: auth guard → zod validation → service
  server/                 Backend — framework-agnostic, could be lifted into NestJS
    domain/               Pure logic: earnings engine, money, URL parsing, requirements (unit-tested)
    services/             Use-cases: campaigns, submissions, social accounts, earnings, payouts…
    providers/social/     SocialProvider interface + YouTube / TikTok / Instagram / Mock
    providers/payments.ts PaymentProvider abstraction (manual settlement today)
    auth/                 DB-backed sessions, Discord OAuth, role guards
    jobs/                 Scheduled job functions + registry
  components/             UI (server components by default; client components marked "use client")
worker/index.ts           BullMQ worker: schedulers + per-submission view-sync queue
prisma/                   schema.prisma, migrations (incl. hand-written constraints), seed.ts
tests/                    Vitest unit tests
```

Every important number (views, eligible views, earnings, budgets, payout amounts, approval status, ownership) is computed on the server. API inputs are limited to identifiers and user intent — e.g. `POST /api/payouts` has **no body**; the amount is derived from the ledger.

### Money

- No floats. CPM is `Decimal(12,4)`, accruals `Decimal(18,6)`, budgets/payouts `Decimal(14,2)`; arithmetic uses `Prisma.Decimal`.
- `earnings_ledger` is **append-only** (a Postgres trigger rejects UPDATE/DELETE). Each row stores the views credited and the CPM in force, so CPM changes never rewrite history.
- Accrual locks the campaign row (`SELECT … FOR UPDATE`) and caps credits at the remaining budget — the budget can't be exceeded, and a CHECK constraint enforces `used_budget <= total_budget`.
- Payout requests take a per-user advisory lock; a payout's `gross = net + fee` is a CHECK constraint.
- The `check-campaign-budgets` job also verifies `used_budget == SUM(ledger)` and alerts admins on drift.

### Earnings lifecycle

```
submit (PENDING, views_at_submission snapshot)
  → manager approves (confirms requirements; baseline set by campaign's eligibility mode)
  → worker syncs views every VIEW_SYNC_INTERVAL_HOURS (default 8) → view_snapshots row
  → eligible = min(current − baseline, max_views_per_clip), monotonic
  → credit (eligible − previous) × CPM / 1000, capped by remaining budget → ledger row
  → membership aggregates (leaderboard) + campaign used_budget updated in the same transaction
  → earnings unlock once the clipper passes the campaign's minimum approved views
  → clipper requests payout (fee applied) → staff: PROCESSING → PAID (txn id) / FAILED
```

Accrual happens only while the campaign is **ACTIVE** and the video is **AVAILABLE**. Deleted/private videos and disconnected accounts keep their history but stop accruing, and are flagged.

### Social platforms

| Platform  | Connect          | Ownership of account                 | Ownership of video                          | Views                     |
|-----------|------------------|--------------------------------------|---------------------------------------------|---------------------------|
| YouTube   | public handle    | bio code in channel description      | `videos.list → snippet.channelId`           | `statistics.viewCount`    |
| TikTok    | OAuth (Login Kit)| OAuth + bio code (`bio_description`) | `video/query` only returns the user's videos| `view_count`              |
| Instagram | OAuth (IG Login) | OAuth + bio code (`biography`)       | must appear in `/me/media`                  | insights `views`          |

If credentials for a platform are missing, the UI shows **"API connection required"** — it never shows invented numbers. Adding a platform = one class implementing `SocialProvider` + a registry entry.

### Security

HTTP-only SameSite=Lax session cookies (token hashed in DB) · OAuth `state` bound to a cookie (and to the user for social OAuth) · fixed internal redirect targets · same-origin check on every mutating API call · per-IP and per-account rate limits (Redis-backed when available) · Zod validation everywhere · AES-256-GCM for OAuth tokens and payout destinations · structured logs with secret redaction · role guards on every page and API route (`forbidden()` → real 403) · CSV formula-injection escaping · banned users are signed out everywhere.

### Background jobs (`src/server/jobs/registry.ts`)

`sync-approved-video-views` (fans out per-submission `process-earnings` jobs, 5 attempts, exponential backoff) · `refresh-social-tokens` · `update-leaderboards` (reconciles aggregates from source rows) · `check-campaign-budgets` · `expire-campaigns` · `send-notifications` (campaign-ending notices) · `detect-suspicious-activity` · `purge-expired-sessions`.

---

## Status — what's verified and what isn't

**Verified here:** TypeScript strict typecheck passes; `next build` succeeds; 42 unit tests pass (earnings formula incl. $100 / $500 cases, budget caps, historical rates, eligibility modes, fee split, URL parsing, encryption, CSV escaping, validation, schema-qualified raw SQL).

End-to-end against PostgreSQL (Neon, `?schema=clipearn_v2`, mock social providers): migrations + seed; clipper join (idempotent) → submit → PENDING; rejected duplicate / someone else's video / wrong platform; clipper blocked from manager pages and APIs (403); approve requires confirmation, reject requires a reason, no double approval; accrual 2,396,980 views × $0.50 = $1,198.49; 3% fee split; payout PENDING → PROCESSING → PAID with transaction ID; minimum-payout and one-payout-in-flight rules; budget cap (credits stop exactly at a $5 budget, new submissions refused); view-sync job writes a snapshot per approved clip; all scheduled jobs run; budget-vs-ledger drift check = 0; database rejects UPDATE/DELETE on the ledger.

**Sharing a database with another app:** set `?schema=<name>` in `DATABASE_URL`. Prisma's own queries use it automatically; raw SQL must use `tbl("…")` from `src/server/db.ts` (a test enforces this).

**Not yet verified:**

- Discord OAuth and the real (non-mock) social providers haven't been exercised end to end. Register the local redirect URIs from `.env` in each developer portal first.
- **TikTok and Instagram providers** are written against the official API docs but untested; both need approved developer apps. Instagram's `biography` field via Instagram Login should be confirmed for your app's permissions.
- No DB-backed integration tests yet (auth, duplicate join, unauthorized manager access, payout transitions are covered by code paths, not automated tests).
- `submissions.paid_views` exists but isn't populated — payouts settle a clipper's balance, not specific views.
- No ESLint config; brand portal intentionally not built (schema/analytics are ready for it). Chat was removed (Dec 2026).
- `npm audit` still reports advisories in dev tooling (Prisma CLI dependencies) and Next's bundled build-time PostCSS.
