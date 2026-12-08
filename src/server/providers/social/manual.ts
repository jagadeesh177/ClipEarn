import type { Platform } from "@prisma/client";
import type { ParsedVideoUrl } from "@/server/domain/video-url";
import { BaseProvider } from "./base";
import { ProviderRequestError, type AccountRef, type SocialProfile, type VideoInfo } from "./types";

/**
 * Manager-verified mode, for platforms whose official OAuth app isn't set up yet.
 *
 * Uses no scraping and no unofficial endpoints:
 *  - Account ownership: a ClipEarn manager checks the bio for the verification code.
 *  - TikTok video ownership: TikTok's official public oEmbed endpoint reports the author.
 *  - Instagram video ownership: confirmed by the manager when approving the clip.
 *  - Views: recorded by staff (stored as MANUAL_ENTRY snapshots, audit-logged).
 *
 * The platform user id is derived from the handle ("handle:<platform>:<name>"), so the
 * same handle can still only be verified by one ClipEarn user (DB partial unique index).
 */
/** Author handle from a TikTok oEmbed response (author_unique_id, else parsed from author_url). */
export function tiktokAuthor(data: { author_unique_id?: string; author_url?: string }): string | null {
  if (data.author_unique_id) return data.author_unique_id;
  const m = data.author_url?.match(/tiktok\.com\/@([A-Za-z0-9._]+)/);
  return m ? m[1]! : null;
}

export class ManualProvider extends BaseProvider {
  readonly connectMode = "HANDLE" as const;
  readonly isManual = true;
  constructor(readonly platform: Platform) {
    super();
  }

  isConfigured() {
    return true;
  }

  static idFor(platform: Platform, handle: string) {
    return `handle:${platform.toLowerCase()}:${handle.trim().replace(/^@/, "").toLowerCase()}`;
  }

  async connect(handle: string): Promise<SocialProfile> {
    const username = handle.trim().replace(/^@/, "").toLowerCase();
    if (!/^[a-z0-9._]{2,30}$/.test(username)) throw new ProviderRequestError("Enter a valid handle, e.g. @yourname", false);
    const profileUrl = this.platform === "TIKTOK" ? `https://www.tiktok.com/@${username}` : `https://www.instagram.com/${username}/`;
    return { platformUserId: ManualProvider.idFor(this.platform, username), username, bio: "", profileUrl };
  }

  async getProfile(account: AccountRef): Promise<SocialProfile> {
    return this.connect(account.username);
  }

  /** Bio checks are done by a manager — never automatically "verified" here. */
  async verifyAccount() {
    return { verified: false, reason: "MANUAL_REVIEW" };
  }

  async getVideo(video: ParsedVideoUrl, account: AccountRef): Promise<VideoInfo> {
    if (this.platform === "TIKTOK") {
      // Official, documented, public endpoint: https://developers.tiktok.com/doc/embed-videos
      let res: Response;
      try {
        res = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(video.canonicalUrl)}`, {
          signal: AbortSignal.timeout(10_000),
          cache: "no-store",
        });
      } catch {
        throw new ProviderRequestError("Could not reach TikTok to confirm the video. Please try again.", true);
      }
      if (res.status === 400 || res.status === 404) {
        return { platformPostId: video.platformPostId, ownerPlatformUserId: null, views: null, availability: "DELETED" };
      }
      if (!res.ok) throw new ProviderRequestError("TikTok didn't respond. Please try again.", res.status >= 500 || res.status === 429);
      const data = (await res.json().catch(() => ({}))) as { author_unique_id?: string; author_url?: string };
      // Prefer the author TikTok reports. From some server regions oEmbed confirms the video
      // but omits the author; then fall back to the @handle in the URL (must match the
      // verified handle) — and the reviewing manager confirms ownership before approval.
      const handle = tiktokAuthor(data) ?? video.urlUsername ?? null;
      const owner = handle ? ManualProvider.idFor("TIKTOK", handle) : null;
      return { platformPostId: video.platformPostId, ownerPlatformUserId: owner, views: null, availability: "AVAILABLE" };
    }
    // Instagram: no login-free official source; the reviewing manager confirms ownership.
    return { platformPostId: video.platformPostId, ownerPlatformUserId: account.platformUserId, views: null, availability: "AVAILABLE" };
  }

  async getVideoViews(): Promise<number | null> {
    return null; // recorded by staff
  }
}
