import { db } from "@/server/db";

/** Escapes a CSV cell and neutralises spreadsheet formula injection. */
export function csvCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Campaign submissions as CSV for brand reporting (spec §74). Streams in batches. */
export async function* campaignCsv(campaignId: string): AsyncGenerator<string> {
  yield ["Clipper", "Platform", "Video URL", "Views", "Eligible Views", "Earnings (USD)", "Status", "Submission Date", "Approval Date"].join(",") + "\n";
  let cursor: string | undefined;
  for (;;) {
    const rows = await db.submission.findMany({
      where: { campaignId },
      orderBy: { id: "asc" },
      take: 1000,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: { user: { select: { username: true } } },
    });
    if (rows.length === 0) return;
    for (const r of rows) {
      yield [
        r.user.username,
        r.platform,
        r.postUrl,
        r.currentViews,
        r.eligibleViews,
        r.currentEarnings.toFixed(2),
        r.status,
        r.submittedAt.toISOString(),
        r.status === "APPROVED" && r.reviewedAt ? r.reviewedAt.toISOString() : "",
      ]
        .map(csvCell)
        .join(",") + "\n";
    }
    cursor = rows[rows.length - 1]!.id;
  }
}
