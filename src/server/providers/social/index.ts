import type { Platform } from "@prisma/client";
import { InstagramProvider } from "./instagram";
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

export function getProvider(platform: Platform): SocialProvider {
  return isMockMode() ? mocks[platform] : live[platform];
}

export function providerStatus() {
  return (Object.keys(live) as Platform[]).map((p) => {
    const provider = getProvider(p);
    return { platform: p, configured: provider.isConfigured(), mock: provider.isMock, connectMode: provider.connectMode };
  });
}
