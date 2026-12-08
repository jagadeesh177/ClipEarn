import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody, serialize } from "@/server/http";
import { approveSubmission } from "@/server/services/submissions";

// The reviewer must explicitly confirm the clip meets the campaign requirements (spec §24).
// `views` is the staff-entered current count for manager-verified platforms (Instagram/TikTok).
const body = z.object({
  confirmed: z.literal(true, { message: "Confirm the clip meets the campaign requirements before approving." }),
  views: z.coerce.number().int().min(0).max(2_000_000_000).optional().nullable(),
});

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(STAFF);
  const { views } = await parseBody(req, body);
  return serialize(await approveSubmission(user.id, (await params).id, await clientIp(), { views: views ?? null }));
});
