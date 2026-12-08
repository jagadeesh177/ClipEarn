import type { Platform } from "@prisma/client";
import { InstagramProvider } from "./instagram";
import { ManualProvider } from "./manual";
import { MockProvider } from "./mock";
import { TikTokProvider } from "./tiktok";
import type { SocialProvider } from "./types";
import { YouTubeProvider } from "./youtube";

export * from "./types";

const live: Record<Platform, SocialProvider> = {
  YOUTUBE: new YouTubeProvider(),
  TIKTOK: new TikTokProvider(),
  INSTAGRAM: new InstagramProvider(),
};

const manual: Record<Platform, SocialProvider> = {
  YOUTUBE: new ManualProvider("YOUTUBE"),
  TIKTOK: new ManualProvider("TIKTOK"),
  INSTAGRAM: new ManualProvider("INSTAGRAM"),
};

const mocks: Record<Platform, SocialProvider> = {
  YOUTUBE: new MockProvider("YOUTUBE"),
  TIKTOK: new MockProvider("TIKTOK"),
  INSTAGRAM: new MockProvider("INSTAGRAM"),
};

/**
 * Load-test override. Only `src/server/loadtest/*` calls this, and only after verifying
 * LOADTEST_SECRET and that DATABASE_URL points at the clipearn_loadtest schema.
 */
let loadtestOverride = false;
export function enableMockProvidersForLoadtest() {
  loadtestOverride = true;
}

/** Mock providers are never used in production, except inside a verified load-test run. */
export function isMockMode(): boolean {
  return loadtestOverride || (process.env.NODE_ENV !== "production" && process.env.SOCIAL_PROVIDER_MODE === "mock");
}

/**
 * Platforms running in manager-verified mode. Controlled by SOCIAL_MANUAL_PLATFORMS
 * (comma-separated). Defaults to Instagram + TikTok until their OAuth apps are set up;
 * set it to "" to switch both to fully automatic OAuth.
 */
export function manualPlatforms(): Platform[] {
  const raw = process.env.SOCIAL_MANUAL_PLATFORMS ?? "INSTAGRAM,TIKTOK";
  return raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s): s is Platform => s === "INSTAGRAM" || s === "TIKTOK" || s === "YOUTUBE");
}

export function isManualPlatform(platform: Platform): boolean {
  return !isMockMode() && manualPlatforms().includes(platform);
}

export function getProvider(platform: Platform): SocialProvider {
  if (isMockMode()) return mocks[platform];
  return isManualPlatform(platform) ? manual[platform] : live[platform];
}

export function providerStatus() {
  return (Object.keys(live) as Platform[]).map((p) => {
    const provider = getProvider(p);
    return {
      platform: p,
      configured: provider.isConfigured(),
      mock: provider.isMock,
      manual: isManualPlatform(p),
      connectMode: provider.connectMode,
    };
  });
}
