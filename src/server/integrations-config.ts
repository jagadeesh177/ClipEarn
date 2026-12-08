import type { Platform } from "@prisma/client";
import { decrypt, encrypt } from "@/server/crypto";
import { db } from "@/server/db";

/**
 * Social-platform app credentials, editable by admins in Manager → Settings.
 * Stored in platform_settings["integrations"]; secrets are AES-256-GCM encrypted and are
 * never sent back to the browser. Values saved here override the environment variables.
 */
const KEY = "integrations";

export type PlatformMode = "auto" | "manual";

interface StoredApp {
  appId?: string;
  secretEnc?: string;
  mode?: PlatformMode;
}
interface Stored {
  instagram?: StoredApp;
  tiktok?: StoredApp & { verifyFileName?: string; verifyFileContent?: string };
}

interface Runtime {
  instagram: { appId?: string; secret?: string; mode?: PlatformMode };
  tiktok: { appId?: string; secret?: string; mode?: PlatformMode; verifyFileName?: string; verifyFileContent?: string };
}

let cache: { at: number; value: Runtime } | null = null;
const TTL_MS = 30_000;

function fromStored(s: Stored): Runtime {
  const dec = (v?: string) => {
    if (!v) return undefined;
    try {
      return decrypt(v);
    } catch {
      return undefined;
    }
  };
  return {
    instagram: { appId: s.instagram?.appId, secret: dec(s.instagram?.secretEnc), mode: s.instagram?.mode },
    tiktok: {
      appId: s.tiktok?.appId,
      secret: dec(s.tiktok?.secretEnc),
      mode: s.tiktok?.mode,
      verifyFileName: s.tiktok?.verifyFileName,
      verifyFileContent: s.tiktok?.verifyFileContent,
    },
  };
}

/** Loads (and caches for 30s) admin-saved integration settings. Call before using providers. */
export async function loadIntegrationConfig(force = false): Promise<void> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return;
  try {
    const row = await db.platformSetting.findUnique({ where: { key: KEY } });
    cache = { at: Date.now(), value: fromStored((row?.value as Stored) ?? {}) };
  } catch {
    // If the DB is momentarily unreachable, keep the previous values (or env defaults).
    cache ??= { at: Date.now(), value: fromStored({}) };
  }
}

const rt = (): Runtime => cache?.value ?? fromStored({});
const appUrl = () => (process.env.APP_URL ?? "https://clipearn.vercel.app").replace(/\/$/, "");

/** Instagram ("Instagram API with Instagram Login") app credentials. */
export function instagramApp() {
  const r = rt().instagram;
  return {
    appId: r.appId || process.env.META_APP_ID,
    secret: r.secret || process.env.META_APP_SECRET,
    redirectUri: process.env.META_REDIRECT_URI || `${appUrl()}/api/social-accounts/callback/instagram`,
    fromSettings: !!(r.appId && r.secret),
  };
}

/** TikTok (Login Kit + Display API) app credentials. */
export function tiktokApp() {
  const r = rt().tiktok;
  return {
    clientKey: r.appId || process.env.TIKTOK_CLIENT_KEY,
    secret: r.secret || process.env.TIKTOK_CLIENT_SECRET,
    redirectUri: process.env.TIKTOK_REDIRECT_URI || `${appUrl()}/api/social-accounts/callback/tiktok`,
    fromSettings: !!(r.appId && r.secret),
  };
}

export function tiktokVerificationFile() {
  const r = rt().tiktok;
  return r.verifyFileName && r.verifyFileContent ? { name: r.verifyFileName, content: r.verifyFileContent } : null;
}

/**
 * "auto" = official OAuth + automatic bio check; "manual" = manager-verified.
 * An explicit admin choice wins; otherwise SOCIAL_MANUAL_PLATFORMS (default INSTAGRAM,TIKTOK).
 */
export function platformMode(platform: Platform): PlatformMode {
  if (platform === "YOUTUBE") return "auto";
  const chosen = platform === "INSTAGRAM" ? rt().instagram.mode : rt().tiktok.mode;
  if (chosen) return chosen;
  const raw = process.env.SOCIAL_MANUAL_PLATFORMS ?? "INSTAGRAM,TIKTOK";
  return raw.split(",").map((s) => s.trim().toUpperCase()).includes(platform) ? "manual" : "auto";
}

/** Safe view for the admin form — never includes secrets. */
export function integrationSettingsView() {
  const ig = instagramApp();
  const tt = tiktokApp();
  const file = tiktokVerificationFile();
  return {
    instagram: { appId: ig.appId ?? "", hasSecret: !!ig.secret, mode: platformMode("INSTAGRAM"), redirectUri: ig.redirectUri, fromSettings: ig.fromSettings },
    tiktok: {
      clientKey: tt.clientKey ?? "",
      hasSecret: !!tt.secret,
      mode: platformMode("TIKTOK"),
      redirectUri: tt.redirectUri,
      fromSettings: tt.fromSettings,
      verifyFileName: file?.name ?? "",
      hasVerifyFile: !!file,
    },
  };
}

export interface IntegrationUpdate {
  instagram?: { appId?: string; secret?: string; mode?: PlatformMode };
  tiktok?: { clientKey?: string; secret?: string; mode?: PlatformMode; verifyFileName?: string; verifyFileContent?: string };
}

/** Saves admin changes. Blank secrets keep the existing value. Returns a secret-free summary for the audit log. */
export async function saveIntegrationSettings(update: IntegrationUpdate, actorId: string) {
  const row = await db.platformSetting.findUnique({ where: { key: KEY } });
  const cur: Stored = (row?.value as Stored) ?? {};
  const next: Stored = { instagram: { ...cur.instagram }, tiktok: { ...cur.tiktok } };
  if (update.instagram) {
    if (update.instagram.appId !== undefined) next.instagram!.appId = update.instagram.appId.trim() || undefined;
    if (update.instagram.secret) next.instagram!.secretEnc = encrypt(update.instagram.secret.trim());
    if (update.instagram.mode) next.instagram!.mode = update.instagram.mode;
  }
  if (update.tiktok) {
    if (update.tiktok.clientKey !== undefined) next.tiktok!.appId = update.tiktok.clientKey.trim() || undefined;
    if (update.tiktok.secret) next.tiktok!.secretEnc = encrypt(update.tiktok.secret.trim());
    if (update.tiktok.mode) next.tiktok!.mode = update.tiktok.mode;
    if (update.tiktok.verifyFileName !== undefined) next.tiktok!.verifyFileName = update.tiktok.verifyFileName.trim() || undefined;
    if (update.tiktok.verifyFileContent !== undefined) next.tiktok!.verifyFileContent = update.tiktok.verifyFileContent.trim() || undefined;
  }
  await db.platformSetting.upsert({
    where: { key: KEY },
    create: { key: KEY, value: next as never, updatedBy: actorId },
    update: { value: next as never, updatedBy: actorId },
  });
  await loadIntegrationConfig(true);
  return {
    instagram: { appId: next.instagram?.appId, secretChanged: !!update.instagram?.secret, mode: next.instagram?.mode },
    tiktok: { clientKey: next.tiktok?.appId, secretChanged: !!update.tiktok?.secret, mode: next.tiktok?.mode, verifyFileName: next.tiktok?.verifyFileName },
  };
}
