import { z } from "zod";
import { requireApiRole, STAFF } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody, serialize } from "@/server/http";
import { approveSubmission } from "@/server/services/submissions";

// The reviewer must explicitly confirm the clip meets the campaign requirements (spec §24).
const body = z.object({ confirmed: z.literal(true, { message: "Confirm the clip meets the campaign requirements before approving." }) });

export const POST = handler<{ id: string }>(async (req, { params }) => {
  const user = await requireApiRole(STAFF);
  await parseBody(req, body);
  return serialize(await approveSubmission(user.id, (await params).id, await clientIp()));
});
