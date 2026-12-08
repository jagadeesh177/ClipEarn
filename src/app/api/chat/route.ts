import { z } from "zod";
import { requireApiUser } from "@/server/auth/guards";
import { handler, parseBody, parseQuery, serialize } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { CHANNELS, listMessages, postMessage } from "@/server/services/chat";

const channel = z.enum(CHANNELS).default("general");

export const GET = handler(async (req) => {
  await requireApiUser();
  const q = parseQuery(req, z.object({ channel, after: z.string().max(40).optional() }));
  return serialize({ messages: await listMessages(q.channel, q.after) });
}, { rateLimit: 240 });

export const POST = handler(async (req) => {
  const user = await requireApiUser();
  await rateLimit(`chat:${user.id}`, 10, 60);
  const b = await parseBody(req, z.object({ channel, body: z.string().min(1).max(1000) }));
  return serialize({ message: await postMessage(user, b.channel, b.body) });
});
