import { z } from "zod";
import { db, type DbOrTx } from "@/server/db";
import { audit } from "./audit";

/**
 * Platform-wide settings stored in the database (never hard-coded in the UI).
 */
export const settingsSchema = z.object({
  platformFeePercent: z.number().min(0).max(50),
  minimumPayoutUsd: z.number().min(0).max(10_000),
  payoutMethods: z.array(z.string().min(2).max(40)).min(1).max(10),
  viewSpikeMultiplier: z.number().min(2).max(100),
  impossibleViewIncrease: z.number().int().min(100_000),
});
export type PlatformSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: PlatformSettings = {
  platformFeePercent: 3,
  minimumPayoutUsd: 10,
  payoutMethods: ["PAYPAL", "WISE", "USDC", "BANK_TRANSFER"],
  viewSpikeMultiplier: 10,
  impossibleViewIncrease: 50_000_000,
};

export async function getSettings(client: DbOrTx = db): Promise<PlatformSettings> {
  const rows = await client.platformSetting.findMany();
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) merged[r.key] = r.value;
  const parsed = settingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

export async function updateSettings(actorId: string, patch: Partial<PlatformSettings>, ip: string | null) {
  const current = await getSettings();
  const next = settingsSchema.parse({ ...current, ...patch });
  await db.$transaction(async (tx) => {
    for (const [key, value] of Object.entries(patch)) {
      await tx.platformSetting.upsert({
        where: { key },
        create: { key, value: value as never, updatedBy: actorId },
        update: { value: value as never, updatedBy: actorId },
      });
    }
    await audit(
      { actorId, action: "SETTING_CHANGED", targetType: "platform_settings", oldValue: current, newValue: next, ip },
      tx,
    );
  });
  return next;
}
