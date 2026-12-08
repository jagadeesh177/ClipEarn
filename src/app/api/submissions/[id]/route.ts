import { requireApiUser } from "@/server/auth/guards";
import { handler, serialize } from "@/server/http";
import { getMySubmission } from "@/server/services/submissions";

export const GET = handler<{ id: string }>(async (_req, { params }) => {
  const user = await requireApiUser();
  return serialize(await getMySubmission(user.id, (await params).id));
});
