import type { Platform } from "@prisma/client";

export interface ParsedVideoUrl {
  platform: Platform;
  platformPostId: string;
  /** Username embedded in the URL, if any. Informational only — never trusted for ownership. */
  urlUsername?: string;
  canonicalUrl: string;
}

export class VideoUrlError extends Error {}

const HOSTS: Record<string, Platform> = {
  "tiktok.com": "TIKTOK",
  "www.tiktok.com": "TIKTOK",
  "m.tiktok.com": "TIKTOK",
  "instagram.com": "INSTAGRAM",
  "www.instagram.com": "INSTAGRAM",
  "youtube.com": "YOUTUBE",
  "www.youtube.com": "YOUTUBE",
  "m.youtube.com": "YOUTUBE",
  "youtu.be": "YOUTUBE",
};

const SHORTLINK_HOSTS = new Set(["vm.tiktok.com", "vt.tiktok.com"]);

/**
 * Detects the platform and the platform's post id from a public video URL.
 * Only https URLs on known hosts are accepted (spec §20, §22, §52 URL validation).
 */
export function parseVideoUrl(input: string): ParsedVideoUrl {
  const raw = input.trim();
  if (raw.length > 500) throw new VideoUrlError("That URL is too long.");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new VideoUrlError("Please paste a valid video URL.");
  }
  if (url.protocol !== "https:") throw new VideoUrlError("Video URLs must start with https://");
  const host = url.hostname.toLowerCase();
  if (SHORTLINK_HOSTS.has(host)) {
    throw new VideoUrlError("Short links aren't supported. Open the video and copy its full tiktok.com/@user/video/… URL.");
  }
  const platform = HOSTS[host];
  if (!platform) throw new VideoUrlError("Only Instagram, TikTok and YouTube URLs are supported.");
  const parts = url.pathname.split("/").filter(Boolean);

  if (platform === "TIKTOK") {
    // /@username/video/1234567890123456789
    const vi = parts.indexOf("video");
    const id = vi >= 0 ? parts[vi + 1] : undefined;
    if (!id || !/^\d{8,25}$/.test(id)) throw new VideoUrlError("That doesn't look like a TikTok video URL.");
    const user = parts[0]?.startsWith("@") ? parts[0].slice(1) : undefined;
    return {
      platform,
      platformPostId: id,
      urlUsername: user,
      canonicalUrl: `https://www.tiktok.com/${user ? `@${user}` : "@"}/video/${id}`,
    };
  }

  if (platform === "INSTAGRAM") {
    // /reel/{code}/ , /reels/{code}/ , /p/{code}/ , /{user}/reel/{code}/
    const idx = parts.findIndex((p) => p === "reel" || p === "reels" || p === "p");
    const code = idx >= 0 ? parts[idx + 1] : undefined;
    if (!code || !/^[A-Za-z0-9_-]{5,64}$/.test(code)) {
      throw new VideoUrlError("That doesn't look like an Instagram reel or post URL.");
    }
    return { platform, platformPostId: code, canonicalUrl: `https://www.instagram.com/reel/${code}/` };
  }

  // YouTube
  let id: string | undefined;
  if (host === "youtu.be") id = parts[0];
  else if (parts[0] === "shorts" || parts[0] === "live" || parts[0] === "embed") id = parts[1];
  else if (parts[0] === "watch") id = url.searchParams.get("v") ?? undefined;
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw new VideoUrlError("That doesn't look like a YouTube video or Shorts URL.");
  return { platform, platformPostId: id, canonicalUrl: `https://www.youtube.com/shorts/${id}` };
}

export const PLATFORM_LABEL: Record<Platform, string> = {
  INSTAGRAM: "Instagram",
  TIKTOK: "TikTok",
  YOUTUBE: "YouTube",
};
