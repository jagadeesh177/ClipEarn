import type { Platform } from "@prisma/client";
import { createHash } from "node:crypto";
import type { ParsedVideoUrl } from "@/server/domain/video-url";
import { BaseProvider } from "./base";
import type { AccountRef, SocialProfile, VideoInfo } from "./types";

/**
 * DEVELOPMENT-ONLY mock provider. Enabled only when NODE_ENV !== "production"
 * AND SOCIAL_PROVIDER_MODE=mock. Every snapshot it produces is stored with
 * source=MOCK_PROVIDER and the UI shows a "Development mode" banner, so mock
 * numbers can never be mistaken for real platform data (spec §84).
 *
 * Deterministic behaviour so flows are testable:
 *  - Handles starting with "nocode" never contain the verification code in their bio.
 *  - Handles starting with "private" return PRIVATE videos; post ids containing "deleted" are DELETED.
 *  - TikTok URLs embedding a different @username are reported as owned by someone else.
 *  - Views grow steadily over time from a hash-derived base.
 */
const hash = (s: string) => Number.parseInt(createHash("sha256").update(s).digest("hex").slice(0, 8), 16);

export class MockProvider extends BaseProvider {
  readonly isMock = true;
  readonly connectMode = "HANDLE" as const;
  constructor(readonly platform: Platform) {
    super();
  }

  isConfigured() {
    return true;
  }

  async connect(handle: string): Promise<SocialProfile> {
    const username = handle.trim().replace(/^@/, "").toLowerCase();
    return {
      platformUserId: `mock_${this.platform.toLowerCase()}_${username}`,
      username,
      bio: "",
      profileUrl: `https://example.invalid/${this.platform.toLowerCase()}/${username}`,
    };
  }

  async getProfile(account: AccountRef): Promise<SocialProfile> {
    return { ...(await this.connect(account.username)), bio: "<<mock bio — see verifyAccount>>" };
  }

  async verifyAccount(account: AccountRef, _code: string) {
    if (account.username.startsWith("nocode")) {
      return { verified: false, reason: "Development mode: handles starting with “nocode” simulate a missing bio code." };
    }
    return { verified: true };
  }

  async getVideo(video: ParsedVideoUrl, account: AccountRef): Promise<VideoInfo> {
    const owner =
      video.urlUsername && video.urlUsername.toLowerCase() !== account.username.toLowerCase()
        ? `mock_${this.platform.toLowerCase()}_${video.urlUsername.toLowerCase()}`
        : account.platformUserId;
    if (video.platformPostId.toLowerCase().includes("deleted")) {
      return { platformPostId: video.platformPostId, ownerPlatformUserId: owner, views: null, availability: "DELETED" };
    }
    if (account.username.startsWith("private")) {
      return { platformPostId: video.platformPostId, ownerPlatformUserId: owner, views: null, availability: "PRIVATE" };
    }
    const h = hash(video.platformPostId);
    const base = h % 20_000;
    const perHour = 200 + (h % 1_800);
    const hours = Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 3_600_000) % 2_000;
    return {
      platformPostId: video.platformPostId,
      ownerPlatformUserId: owner,
      views: base + perHour * hours,
      availability: "AVAILABLE",
    };
  }
}
