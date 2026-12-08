import { z } from "zod";
import { ADMIN, requireApiRole } from "@/server/auth/guards";
import { clientIp } from "@/server/auth/session";
import { handler, parseBody } from "@/server/http";
import { integrationSettingsView, loadIntegrationConfig, saveIntegrationSettings } from "@/server/integrations-config";
import { audit } from "@/server/services/audit";

const id = z.string().trim().max(200).regex(/^[A-Za-z0-9_-]*$/, "Only letters, numbers, - and _");
const secret = z.string().trim().max(500).optional();
const mode = z.enum(["auto", "manual"]).optional();

const body = z.object({
  instagram: z.object({ appId: id.optional(), secret, mode }).optional(),
  tiktok: z
    .object({
      clientKey: id.optional(),
      secret,
      mode,
      verifyFileName: z.string().trim().max(120).regex(/^(tiktok[A-Za-z0-9]+\.txt)?$/, "File name must look like tiktokXXXX.txt").optional(),
      verifyFileContent: z.string().max(4000).optional(),
    })
    .optional(),
});

/** Admin-only. Secrets are write-only: GET never returns them. */
export const GET = handler(async () => {
  await requireApiRole(ADMIN);
  await loadIntegrationConfig(true);
  return integrationSettingsView();
});

export const PUT = handler(async (req) => {
  const user = await requireApiRole(ADMIN);
  const update = await parseBody(req, body);
  const summary = await saveIntegrationSettings(update, user.id);
  await audit({ actorId: user.id, action: "SETTING_CHANGED", targetType: "integrations", newValue: summary, ip: await clientIp() });
  return integrationSettingsView();
}, { rateLimit: 20 });
