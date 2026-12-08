import { z } from "zod";
import { CLIPPER, requireApiRole } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody, serialize } from "@/server/http";
import { createSubmission } from "@/server/services/submissions";

// Only identifiers + URL are accepted. Status, views, earnings, platform and owner are server-derived.
const body = z.object({
  campaignId: z.string().min(1).max(40),
  socialAccountId: z.string().min(1).max(40),
  url: z.string().trim().min(10).max(500),
});

export const POST = handler(async (req) => {
  const user = await requireApiRole(CLIPPER);
  const input = await parseBody(req, body);
  const s = await createSubmission(user, input, await clientIp());
  return serialize({ submission: { id: s.id, status: s.status } });
}, { rateLimit: 20 });
