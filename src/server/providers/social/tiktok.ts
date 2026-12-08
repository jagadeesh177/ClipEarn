import type { ParsedVideoUrl } from "@/server/domain/video-url";
import { BaseProvider } from "./base";
import { fetchJson, ProviderRequestError, type AccountRef, type SocialProfile, type TokenSet, type VideoInfo } from "./types";

/**
 * TikTok via Login Kit + Display API (official, OAuth).
 * Scopes: user.info.basic, user.info.profile (bio_description), video.list.
 *  - Ownership of the account is proven by OAuth *and* the bio verification code.
 *  - Ownership of a video: /v2/video/query only returns videos owned by the token's user,
 *    so a video returned by that call belongs to the connected account.
 * NOTE: Requires an approved TikTok developer app. Untested without credentials.
 */
const AUTH = "https://www.tiktok.com/v2/auth/authorize/";
const API = "https://open.tiktokapis.com/v2";

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  open_id: string;
}
interface UserInfoResponse {
  data?: { user?: { open_id: string; username?: string; display_name?: string; bio_description?: string; profile_deep_link?: string } };
}
interface VideoQueryResponse {
  data?: { videos?: { id: string; view_count?: number }[] };
}

export class TikTokProvider extends BaseProvider {
  readonly platform = "TIKTOK" as const;
  readonly connectMode = "OAUTH" as const;

  isConfigured() {
    return !!(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET && process.env.TIKTOK_REDIRECT_URI);
  }

  authorizeUrl(state: string) {
    this.ensureConfigured();
    const q = new URLSearchParams({
      client_key: process.env.TIKTOK_CLIENT_KEY!,
      scope: "user.info.basic,user.info.profile,video.list",
      response_type: "code",
      redirect_uri: process.env.TIKTOK_REDIRECT_URI!,
      state,
    });
    return `${AUTH}?${q.toString()}`;
  }

  private async token(body: Record<string, string>): Promise<TokenSet & { openId: string }> {
    const res = await fetchJson<TokenResponse>(`${API}/oauth/token/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: process.env.TIKTOK_CLIENT_KEY!,
        client_secret: process.env.TIKTOK_CLIENT_SECRET!,
        ...body,
      }).toString(),
    });
    return {
      accessToken: res.access_token,
      refreshToken: res.refresh_token,
      expiresAt: new Date(Date.now() + res.expires_in * 1000),
      openId: res.open_id,
    };
  }

  async exchangeCode(code: string) {
    this.ensureConfigured();
    const tokens = await this.token({
      code,
      grant_type: "authorization_code",
      redirect_uri: process.env.TIKTOK_REDIRECT_URI!,
    });
    const profile = await this.getProfile({ platformUserId: tokens.openId, username: "", accessToken: tokens.accessToken });
    return { tokens, profile };
  }

  async refreshToken(refreshToken: string) {
    this.ensureConfigured();
    return this.token({ grant_type: "refresh_token", refresh_token: refreshToken });
  }

  async getProfile(account: AccountRef): Promise<SocialProfile> {
    this.ensureConfigured();
    if (!account.accessToken) throw new ProviderRequestError("TikTok account needs to be reconnected.", false);
    const res = await fetchJson<UserInfoResponse>(
      `${API}/user/info/?fields=open_id,username,display_name,bio_description,profile_deep_link`,
      { headers: { Authorization: `Bearer ${account.accessToken}` } },
    );
    const u = res.data?.user;
    if (!u) throw new ProviderRequestError("TikTok did not return a profile.", true);
    const username = u.username ?? u.display_name ?? account.username;
    return {
      platformUserId: u.open_id,
      username,
      bio: u.bio_description ?? "",
      profileUrl: u.profile_deep_link ?? `https://www.tiktok.com/@${username}`,
    };
  }

  async getVideo(video: ParsedVideoUrl, account: AccountRef): Promise<VideoInfo> {
    this.ensureConfigured();
    if (!account.accessToken) throw new ProviderRequestError("TikTok account needs to be reconnected.", false);
    const res = await fetchJson<VideoQueryResponse>(`${API}/video/query/?fields=id,view_count`, {
      method: "POST",
      headers: { Authorization: `Bearer ${account.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ filters: { video_ids: [video.platformPostId] } }),
    });
    const v = res.data?.videos?.[0];
    if (!v) {
      // Not returned for this user's token: either not theirs, deleted, or private.
      return { platformPostId: video.platformPostId, ownerPlatformUserId: null, views: null, availability: "UNAVAILABLE" };
    }
    return {
      platformPostId: v.id,
      ownerPlatformUserId: account.platformUserId,
      views: v.view_count ?? null,
      availability: "AVAILABLE",
    };
  }
}
