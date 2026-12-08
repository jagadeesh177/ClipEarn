import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody } from "@/server/http";
import { rejectSubmission } from "@/server/services/submissions";

const body = z.object({
  reason: z.enum([
    "REQUIREMENT_NOT_FOLLOWED",
    "WRONG_ACCOUNT",
    "WRONG_CONTENT",
    "DUPLICATE",
    "LOW_QUALITY",
    "PROHIBITED_CONTENT",
    "COPYRIGHT_ISSUE",
    "INCORRECT_PLATFORM",
    "OTHER",
  ], { message: "A rejection reason is required." }),
  note: z.string().trim().max(500).optional().nullable(),
});

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(STAFF);
  const { reason, note } = await parseBody(req, body);
  await rejectSubmission(user.id, (await params).id, reason, note ?? null, await clientIp());
  return { ok: true };
});
