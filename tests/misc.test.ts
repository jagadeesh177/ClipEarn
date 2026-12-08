import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "@/server/crypto";
import { parseRequirements, requirementRows } from "@/server/domain/requirements";
import { campaignInputSchema } from "@/server/services/campaigns";
import { csvCell } from "@/server/services/export";
import { MockProvider } from "@/server/providers/social/mock";
import { bioContainsCode } from "@/server/providers/social/types";
import { parseVideoUrl } from "@/server/domain/video-url";

describe("token encryption", () => {
  it("round-trips and never stores plaintext", () => {
    const enc = encrypt("secret-access-token");
    expect(enc).not.toContain("secret");
    expect(decrypt(enc)).toBe("secret-access-token");
  });
  it("detects tampering", () => {
    const enc = encrypt("x");
    const parts = enc.split(":");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(() => decrypt(parts.join(":"))).toThrow();
  });
});

describe("CSV export", () => {
  it("escapes quotes/commas and neutralises formula injection", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell(42)).toBe("42");
  });
});

describe("data-driven requirements", () => {
  it("parses partial JSON with defaults and hides empty sections", () => {
    const r = parseRequirements({ requiredHashtags: ["clipearn"], videoLength: "15–60s" });
    const rows = requirementRows(r);
    expect(rows.map((x) => x.label)).toEqual(["Required hashtags", "Video length"]);
    expect(rows[0]!.items).toEqual(["#clipearn"]);
  });
  it("falls back to empty for garbage", () => {
    expect(requirementRows(parseRequirements("nope"))).toEqual([]);
  });
});

describe("campaign validation", () => {
  const valid = {
    name: "Test",
    brandName: "Brand",
    description: "A long enough description",
    cpm: "1.25",
    totalBudget: "1000",
    minimumViewsForPayout: 0,
    allowedPlatforms: ["TIKTOK"],
    requirements: {},
  };
  it("accepts a valid campaign", () => {
    expect(campaignInputSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects zero/negative/garbage money and empty platforms", () => {
    expect(campaignInputSchema.safeParse({ ...valid, cpm: "0" }).success).toBe(false);
    expect(campaignInputSchema.safeParse({ ...valid, totalBudget: "-5" }).success).toBe(false);
    expect(campaignInputSchema.safeParse({ ...valid, cpm: "1e3" }).success).toBe(false);
    expect(campaignInputSchema.safeParse({ ...valid, allowedPlatforms: [] }).success).toBe(false);
  });
  it("rejects an end date before the start date", () => {
    expect(campaignInputSchema.safeParse({ ...valid, startDate: "2026-02-01", endDate: "2026-01-01" }).success).toBe(false);
  });
});

describe("verification code matching", () => {
  it("is case-insensitive and substring-based", () => {
    expect(bioContainsCode("Clips daily 🎬 CLIPEARN-81FA2B", "clipearn-81fa2b")).toBe(true);
    expect(bioContainsCode("no code here", "clipearn-81fa2b")).toBe(false);
  });
});

describe("mock provider (development only)", () => {
  const p = new MockProvider("TIKTOK");
  it("reports a different owner when the URL embeds another username", async () => {
    const v = await p.getVideo(parseVideoUrl("https://www.tiktok.com/@someoneelse/video/7312345678901234567"), {
      platformUserId: "mock_tiktok_me",
      username: "me",
    });
    expect(v.ownerPlatformUserId).not.toBe("mock_tiktok_me");
  });
  it("simulates a failed bio verification for nocode* handles", async () => {
    expect((await p.verifyAccount({ platformUserId: "x", username: "nocode_user" }, "clipearn-000000")).verified).toBe(false);
    expect((await p.verifyAccount({ platformUserId: "x", username: "ok_user" }, "clipearn-000000")).verified).toBe(true);
  });
});

describe("manager-verified provider", () => {
  it("derives a stable, case-insensitive identity from the handle", async () => {
    const { ManualProvider } = await import("@/server/providers/social/manual");
    expect(ManualProvider.idFor("INSTAGRAM", "@Some.Creator")).toBe("handle:instagram:some.creator");
    const p = new ManualProvider("TIKTOK");
    const prof = await p.connect("@MyHandle");
    expect(prof.platformUserId).toBe("handle:tiktok:myhandle");
    expect(prof.profileUrl).toBe("https://www.tiktok.com/@myhandle");
    await expect(p.connect("bad handle!")).rejects.toThrow();
  });
  it("never auto-verifies — a manager must check the bio", async () => {
    const { ManualProvider } = await import("@/server/providers/social/manual");
    expect((await new ManualProvider("INSTAGRAM").verifyAccount()).verified).toBe(false);
  });
});

describe("manager-verified TikTok ownership", () => {
  it("uses oEmbed's author when present, else the URL @handle; never trusts a mismatched handle", async () => {
    const { vi } = await import("vitest");
    const { ManualProvider } = await import("@/server/providers/social/manual");
    const p = new ManualProvider("TIKTOK");
    const acct = { platformUserId: ManualProvider.idFor("TIKTOK", "me"), username: "me" };
    const mine = parseVideoUrl("https://www.tiktok.com/@me/video/7312345678901234567");
    const theirs = parseVideoUrl("https://www.tiktok.com/@someoneelse/video/7312345678901234567");

    // oEmbed without author fields (seen from some server regions) → URL handle.
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ html: "<blockquote/>", provider_name: "TikTok" }), { status: 200 })));
    expect((await p.getVideo(mine, acct)).ownerPlatformUserId).toBe(acct.platformUserId);
    expect((await p.getVideo(theirs, acct)).ownerPlatformUserId).not.toBe(acct.platformUserId);

    // oEmbed with an author that differs from the URL → the reported author wins.
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ author_url: "https://www.tiktok.com/@realowner" }), { status: 200 })));
    expect((await p.getVideo(mine, acct)).ownerPlatformUserId).toBe(ManualProvider.idFor("TIKTOK", "realowner"));

    // Deleted video → DELETED.
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    expect((await p.getVideo(mine, acct)).availability).toBe("DELETED");
    vi.unstubAllGlobals();
  });
});

describe("platform mode", () => {
  it("defaults Instagram/TikTok to manager check and YouTube to automatic until an admin switches", async () => {
    const { platformMode } = await import("@/server/integrations-config");
    delete process.env.SOCIAL_MANUAL_PLATFORMS;
    expect(platformMode("INSTAGRAM")).toBe("manual");
    expect(platformMode("TIKTOK")).toBe("manual");
    expect(platformMode("YOUTUBE")).toBe("auto");
    process.env.SOCIAL_MANUAL_PLATFORMS = "TIKTOK";
    expect(platformMode("INSTAGRAM")).toBe("auto");
    delete process.env.SOCIAL_MANUAL_PLATFORMS;
  });
});
