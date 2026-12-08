import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody, serialize } from "@/server/http";
import { recordManualViews } from "@/server/services/submissions";

const body = z.object({ views: z.coerce.number().int().min(0).max(2_000_000_000) });

/** Staff-recorded view count (manager-verified platforms). Audit-logged; earnings computed server-side. */
export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(STAFF);
  const { views } = await parseBody(req, body);
  return serialize(await recordManualViews(user.id, (await params).id, views, await clientIp()));
}, { rateLimit: 60 });
