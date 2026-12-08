import type { Platform, VideoAvailability } from "@prisma/client";
import type { ParsedVideoUrl } from "@/server/domain/video-url";

export interface SocialProfile {
  /** Immutable platform account id (YouTube channel id, TikTok open_id, Instagram user id). */
  platformUserId: string;
  username: string;
  bio: string;
  profileUrl: string;
}

export interface VideoInfo {
  platformPostId: string;
  /** Platform account id that owns the video, as reported by the platform — or null if unknown. */
  ownerPlatformUserId: string | null;
  views: number | null;
  availability: VideoAvailability;
}

export interface TokenSet {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
}

/** Credentials for an already-connected account (decrypted only inside the server). */
export interface AccountRef {
  platformUserId: string;
  username: string;
  accessToken?: string | null;
}

export class ProviderNotConfiguredError extends Error {
  constructor(platform: Platform) {
    super(`API connection required: ${platform} credentials are not configured on this server.`);
  }
}

export class ProviderRequestError extends Error {
  constructor(
    message: string,
    public readonly retryable: boolean,
  ) {
    super(message);
  }
}

/**
 * Every platform implements this interface. The earnings system only ever talks
 * to SocialProvider, so new platforms (Facebook, X, Snapchat…) can be added by
 * writing one class and registering it — nothing else changes (spec §18, §61).
 */
export interface SocialProvider {
  readonly platform: Platform;
  readonly isMock: boolean;
  /** Whether the account must be linked via OAuth (vs. looked up by public handle). */
  readonly connectMode: "HANDLE" | "OAUTH";
  isConfigured(): boolean;

  /** HANDLE mode: resolve a public handle to a profile. */
  connect(handle: string): Promise<SocialProfile>;
  /** OAUTH mode: URL to send the user to. */
  authorizeUrl?(state: string): string;
  /** OAUTH mode: exchange the callback code for tokens + the authenticated profile. */
  exchangeCode?(code: string): Promise<{ tokens: TokenSet; profile: SocialProfile }>;

  getProfile(account: AccountRef): Promise<SocialProfile>;
  /** Default implementation: profile bio contains the verification code. */
  verifyAccount(account: AccountRef, code: string): Promise<{ verified: boolean; reason?: string }>;
  getVideo(video: ParsedVideoUrl, account: AccountRef): Promise<VideoInfo>;
  getVideoViews(video: ParsedVideoUrl, account: AccountRef): Promise<number | null>;
  refreshToken(refreshToken: string): Promise<TokenSet>;
}

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000), cache: "no-store" });
  } catch {
    throw new ProviderRequestError("Network error contacting platform API", true);
  }
  if (!res.ok) {
    const retryable = res.status === 429 || res.status >= 500;
    throw new ProviderRequestError(`Platform API responded ${res.status}`, retryable);
  }
  return (await res.json()) as T;
}

export function bioContainsCode(bio: string, code: string): boolean {
  return bio.toLowerCase().includes(code.toLowerCase());
}
