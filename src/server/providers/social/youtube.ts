import type { ParsedVideoUrl } from "@/server/domain/video-url";
import { BaseProvider } from "./base";
import { fetchJson, ProviderRequestError, type AccountRef, type SocialProfile, type VideoInfo } from "./types";

/**
 * YouTube via the official YouTube Data API v3 (public data, API key auth).
 *  - Ownership of a channel: verification code in the channel description.
 *  - Ownership of a video: videos.list → snippet.channelId must equal the verified channel id.
 *  - Views: statistics.viewCount.
 */
const API = "https://www.googleapis.com/youtube/v3";

interface ChannelsResponse {
  items?: { id: string; snippet: { title: string; description: string; customUrl?: string } }[];
}
interface VideosResponse {
  items?: { id: string; snippet: { channelId: string }; statistics?: { viewCount?: string }; status?: { privacyStatus?: string } }[];
}

export class YouTubeProvider extends BaseProvider {
  readonly platform = "YOUTUBE" as const;
  readonly connectMode = "HANDLE" as const;

  isConfigured() {
    return !!process.env.GOOGLE_API_KEY;
  }

  private url(path: string, params: Record<string, string>) {
    const q = new URLSearchParams({ ...params, key: process.env.GOOGLE_API_KEY! });
    return `${API}/${path}?${q.toString()}`;
  }

  private toProfile(item: NonNullable<ChannelsResponse["items"]>[number]): SocialProfile {
    const handle = item.snippet.customUrl?.replace(/^@/, "") ?? item.snippet.title;
    return {
      platformUserId: item.id,
      username: handle,
      bio: item.snippet.description ?? "",
      profileUrl: `https://www.youtube.com/channel/${item.id}`,
    };
  }

  async connect(handle: string): Promise<SocialProfile> {
    this.ensureConfigured();
    const h = handle.trim().replace(/^@/, "");
    const params: Record<string, string> = /^UC[A-Za-z0-9_-]{22}$/.test(h)
      ? { part: "snippet", id: h }
      : { part: "snippet", forHandle: `@${h}` };
    const data = await fetchJson<ChannelsResponse>(this.url("channels", params));
    const item = data.items?.[0];
    if (!item) throw new ProviderRequestError(`No YouTube channel found for @${h}.`, false);
    return this.toProfile(item);
  }

  async getProfile(account: AccountRef): Promise<SocialProfile> {
    this.ensureConfigured();
    const data = await fetchJson<ChannelsResponse>(this.url("channels", { part: "snippet", id: account.platformUserId }));
    const item = data.items?.[0];
    if (!item) throw new ProviderRequestError("YouTube channel no longer exists.", false);
    return this.toProfile(item);
  }

  async getVideo(video: ParsedVideoUrl): Promise<VideoInfo> {
    this.ensureConfigured();
    const data = await fetchJson<VideosResponse>(
      this.url("videos", { part: "snippet,statistics,status", id: video.platformPostId }),
    );
    const item = data.items?.[0];
    if (!item) {
      return { platformPostId: video.platformPostId, ownerPlatformUserId: null, views: null, availability: "DELETED" };
    }
    const priv = item.status?.privacyStatus === "private";
    const raw = item.statistics?.viewCount;
    return {
      platformPostId: item.id,
      ownerPlatformUserId: item.snippet.channelId,
      views: raw != null ? Math.min(Number.parseInt(raw, 10), 2_000_000_000) : null,
      availability: priv ? "PRIVATE" : "AVAILABLE",
    };
  }
}
