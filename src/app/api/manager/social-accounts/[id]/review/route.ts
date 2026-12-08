import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody, serialize } from "@/server/http";
import { staffReviewAccount } from "@/server/services/social-accounts";

const body = z.object({ approve: z.boolean(), reason: z.string().trim().max(300).optional().nullable() });

/** Staff verdict on a manager-verified social account (bio code checked by a human). */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(STAFF);
  const { approve, reason } = await parseBody(req, body);
  return serialize({ account: await staffReviewAccount(user.id, (await params).id, approve, reason ?? null, await clientIp()) });
});
