import { z } from "zod";
import { assertActive, requireApiUser } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody } from "@/server/http";
import { providerStatus } from "@/server/providers/social";
import { connectByHandle, listAccounts } from "@/server/services/social-accounts";

export const GET = handler(async () => {
  const user = await requireApiUser();
  return { accounts: await listAccounts(user.id), providers: providerStatus() };
});

const body = z.object({
  platform: z.enum(["INSTAGRAM", "TIKTOK", "YOUTUBE"]),
  handle: z.string().trim().min(1).max(100).regex(/^@?[A-Za-z0-9._-]+$/, "Enter your handle, e.g. @yourname"),
});

/** Connect by public handle (YouTube; all platforms in mock mode). OAuth platforms use /api/social/oauth/:platform/start. */
export const POST = handler(async (req) => {
  const user = await requireApiUser();
  assertActive(user);
  const { platform, handle } = await parseBody(req, body);
  return { account: await connectByHandle(user.id, platform, handle, await clientIp()) };
}, { rateLimit: 15 });
