import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { db } from "@/server/db";
import { Errors } from "@/server/errors";
import { handler } from "@/server/http";
import { audit } from "@/server/services/audit";
import { campaignCsv } from "@/server/services/export";

/** Streams the campaign's submissions as CSV (spec §74). */
export const GET = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireApiRole(STAFF);
  const { id } = await params;
  const c = await db.campaign.findUnique({ where: { id }, select: { name: true } });
  if (!c) throw Errors.notFound("Campaign");
  await audit({ actorId: user.id, action: "CAMPAIGN_EXPORTED", targetType: "campaign", targetId: id, ip: await clientIp() });
  const gen = campaignCsv(id);
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async pull(controller) {
      const { value, done } = await gen.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
  });
  const filename = `${c.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-submissions.csv`;
  return new Response(stream, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" },
  });
}, { rateLimit: 10 });
