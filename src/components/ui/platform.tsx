import { cn } from "@/lib/cn";
import { PLATFORM_NAME, type PlatformKey } from "@/lib/labels";

const STYLE: Record<PlatformKey, string> = {
  INSTAGRAM: "bg-gradient-to-br from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white",
  TIKTOK: "bg-[#111] text-white ring-1 ring-white/15",
  YOUTUBE: "bg-[#ff0033] text-white",
};

/** Original glyphs (not the platforms' trademarks): a simple lettermark per platform. */
const GLYPH: Record<PlatformKey, string> = { INSTAGRAM: "IG", TIKTOK: "TT", YOUTUBE: "YT" };

export function PlatformIcon({ platform, className }: { platform: PlatformKey; className?: string }) {
  return (
    <span
      title={PLATFORM_NAME[platform]}
      className={cn("inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[9px] font-bold", STYLE[platform], className)}
    >
      {GLYPH[platform]}
    </span>
  );
}

export function PlatformChip({ platform }: { platform: PlatformKey }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2 py-1 text-xs">
      <PlatformIcon platform={platform} className="h-4 w-4 text-[7px]" />
      {PLATFORM_NAME[platform]}
    </span>
  );
}
