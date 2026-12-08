import { describe, expect, it } from "vitest";
import { parseVideoUrl, VideoUrlError } from "@/server/domain/video-url";

describe("parseVideoUrl — platform detection (spec §20, §22)", () => {
  it("TikTok", () => {
    const r = parseVideoUrl("https://www.tiktok.com/@clipper/video/7312345678901234567?is_from_webapp=1");
    expect(r).toMatchObject({ platform: "TIKTOK", platformPostId: "7312345678901234567", urlUsername: "clipper" });
  });
  it("Instagram reels and posts", () => {
    expect(parseVideoUrl("https://www.instagram.com/reel/C1a2B3c4D5e/").platformPostId).toBe("C1a2B3c4D5e");
    expect(parseVideoUrl("https://instagram.com/p/C1a2B3c4D5e").platform).toBe("INSTAGRAM");
    expect(parseVideoUrl("https://www.instagram.com/someone/reel/C1a2B3c4D5e/").platformPostId).toBe("C1a2B3c4D5e");
  });
  it("YouTube Shorts, watch and youtu.be", () => {
    expect(parseVideoUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ").platformPostId).toBe("dQw4w9WgXcQ");
    expect(parseVideoUrl("https://youtube.com/watch?v=dQw4w9WgXcQ&t=10").platformPostId).toBe("dQw4w9WgXcQ");
    expect(parseVideoUrl("https://youtu.be/dQw4w9WgXcQ").platform).toBe("YOUTUBE");
  });
  it("the same video via different URL forms yields the same id (duplicate detection)", () => {
    const a = parseVideoUrl("https://youtu.be/dQw4w9WgXcQ");
    const b = parseVideoUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ");
    expect(a.platformPostId).toBe(b.platformPostId);
    expect(a.canonicalUrl).toBe(b.canonicalUrl);
  });
  it.each([
    ["not a url", "valid video URL"],
    ["http://www.tiktok.com/@a/video/7312345678901234567", "https://"],
    ["https://evil.example.com/@a/video/7312345678901234567", "Only Instagram"],
    ["https://vm.tiktok.com/ZMabc123/", "Short links"],
    ["https://www.tiktok.com/@a", "TikTok video URL"],
    ["https://www.youtube.com/@channel", "YouTube"],
    ["javascript:alert(1)", "https://"],
  ])("rejects %s", (url, msg) => {
    expect(() => parseVideoUrl(url)).toThrow(VideoUrlError);
    expect(() => parseVideoUrl(url)).toThrow(msg);
  });
});
