import type { Platform } from "@prisma/client";
import type { ParsedVideoUrl } from "@/server/domain/video-url";
import {
  bioContainsCode,
  ProviderNotConfiguredError,
  type AccountRef,
  type SocialProfile,
  type SocialProvider,
  type TokenSet,
  type VideoInfo,
} from "./types";

export abstract class BaseProvider implements SocialProvider {
  abstract readonly platform: Platform;
  readonly isMock: boolean = false;
  abstract readonly connectMode: "HANDLE" | "OAUTH";
  abstract isConfigured(): boolean;
  abstract getProfile(account: AccountRef): Promise<SocialProfile>;
  abstract getVideo(video: ParsedVideoUrl, account: AccountRef): Promise<VideoInfo>;

  protected ensureConfigured() {
    if (!this.isConfigured()) throw new ProviderNotConfiguredError(this.platform);
  }

  async connect(_handle: string): Promise<SocialProfile> {
    throw new Error(`${this.platform} accounts are connected via OAuth, not by handle.`);
  }

  async verifyAccount(account: AccountRef, code: string) {
    const profile = await this.getProfile(account);
    if (profile.platformUserId !== account.platformUserId) {
      return { verified: false, reason: "The platform returned a different account than the one you connected." };
    }
    return bioContainsCode(profile.bio, code)
      ? { verified: true }
      : {
          verified: false,
          reason: `We couldn't find ${code} in the bio of @${profile.username}. Platforms can take a little while to update — wait ~20 seconds and try again.`,
        };
  }

  async getVideoViews(video: ParsedVideoUrl, account: AccountRef): Promise<number | null> {
    return (await this.getVideo(video, account)).views;
  }

  async refreshToken(_refreshToken: string): Promise<TokenSet> {
    throw new Error(`${this.platform} does not use refresh tokens in this integration.`);
  }
}
