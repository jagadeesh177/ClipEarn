import type { ParsedVideoUrl } from "@/server/domain/video-url";
import { instagramApp } from "@/server/integrations-config";
import { BaseProvider } from "./base";
import { fetchJson, ProviderRequestError, type AccountRef, type SocialProfile, type TokenSet, type VideoInfo } from "./types";

/**
 * Instagram via the official "Instagram API with Instagram Login" (professional accounts).
 * Scope: instagram_business_basic (+ instagram_business_manage_insights for view metrics).
 *  - Ownership of a reel: it must appear in /me/media for the connected account's token.
 *  - Views: /{media-id}/insights?metric=views.
 * NOTE: Requires a Meta app with Instagram product configured and approved. Untested without credentials.
 */
const GRAPH = "https://graph.instagram.com/v21.0";

interface ShortTokenResponse {
  access_token: string;
  user_id: string | number;
}
interface LongTokenResponse {
  access_token: string;
  expires_in: number;
}
interface MeResponse {
  user_id?: string;
  id: string;
  username: string;
  biography?: string;
}
interface MediaListResponse {
  data: { id: string; shortcode?: string; permalink?: string }[];
  paging?: { next?: string };
}
interface InsightsResponse {
  data?: { name: string; values?: { value: number }[] }[];
}

export class InstagramProvider extends BaseProvider {
  readonly platform = "INSTAGRAM" as const;
  readonly connectMode = "OAUTH" as const;

  isConfigured() {
    const a = instagramApp();
    return !!(a.appId && a.secret && a.redirectUri);
  }

  authorizeUrl(state: string) {
    this.ensureConfigured();
    const q = new URLSearchParams({
      client_id: instagramApp().appId!,
      redirect_uri: instagramApp().redirectUri,
      response_type: "code",
      scope: "instagram_business_basic,instagram_business_manage_insights",
      state,
    });
    return `https://www.instagram.com/oauth/authorize?${q.toString()}`;
  }

  async exchangeCode(code: string) {
    this.ensureConfigured();
    const short = await fetchJson<ShortTokenResponse>("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: instagramApp().appId!,
        client_secret: instagramApp().secret!,
        grant_type: "authorization_code",
        redirect_uri: instagramApp().redirectUri,
        code,
      }).toString(),
    });
    const long = await fetchJson<LongTokenResponse>(
      `https://graph.instagram.com/access_token?${new URLSearchParams({
        grant_type: "ig_exchange_token",
        client_secret: instagramApp().secret!,
        access_token: short.access_token,
      })}`,
    );
    const tokens: TokenSet = { accessToken: long.access_token, expiresAt: new Date(Date.now() + long.expires_in * 1000) };
    const profile = await this.getProfile({ platformUserId: String(short.user_id), username: "", accessToken: tokens.accessToken });
    return { tokens, profile };
  }

  /** Instagram long-lived tokens are refreshed with the token itself. */
  async refreshToken(currentAccessToken: string): Promise<TokenSet> {
    this.ensureConfigured();
    const res = await fetchJson<LongTokenResponse>(
      `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({
        grant_type: "ig_refresh_token",
        access_token: currentAccessToken,
      })}`,
    );
    return { accessToken: res.access_token, expiresAt: new Date(Date.now() + res.expires_in * 1000) };
  }

  async getProfile(account: AccountRef): Promise<SocialProfile> {
    this.ensureConfigured();
    if (!account.accessToken) throw new ProviderRequestError("Instagram account needs to be reconnected.", false);
    const me = await fetchJson<MeResponse>(
      `${GRAPH}/me?${new URLSearchParams({ fields: "user_id,username,biography", access_token: account.accessToken })}`,
    );
    return {
      platformUserId: me.user_id ?? me.id,
      username: me.username,
      bio: me.biography ?? "",
      profileUrl: `https://www.instagram.com/${me.username}/`,
    };
  }

  async getVideo(video: ParsedVideoUrl, account: AccountRef): Promise<VideoInfo> {
    this.ensureConfigured();
    if (!account.accessToken) throw new ProviderRequestError("Instagram account needs to be reconnected.", false);
    let next: string | undefined = `${GRAPH}/me/media?${new URLSearchParams({
      fields: "id,shortcode,permalink",
      limit: "100",
      access_token: account.accessToken,
    })}`;
    let mediaId: string | undefined;
    for (let page = 0; next && page < 10 && !mediaId; page++) {
      const res: MediaListResponse = await fetchJson<MediaListResponse>(next);
      mediaId = res.data.find(
        (m) => m.shortcode === video.platformPostId || m.permalink?.includes(`/${video.platformPostId}/`),
      )?.id;
      next = res.paging?.next;
    }
    if (!mediaId) {
      return { platformPostId: video.platformPostId, ownerPlatformUserId: null, views: null, availability: "UNAVAILABLE" };
    }
    const insights = await fetchJson<InsightsResponse>(
      `${GRAPH}/${mediaId}/insights?${new URLSearchParams({ metric: "views", access_token: account.accessToken })}`,
    );
    const views = insights.data?.find((d) => d.name === "views")?.values?.[0]?.value ?? null;
    return { platformPostId: video.platformPostId, ownerPlatformUserId: account.platformUserId, views, availability: "AVAILABLE" };
  }
}
