import { Archivo } from "next/font/google";
import Link from "next/link";
import { cn } from "@/lib/cn";

/** Heavy italic face used only for the ClipEarn wordmark. */
const logoFont = Archivo({ subsets: ["latin"], weight: "900", style: "italic", display: "swap" });

/**
 * ClipEarn wordmark: "CLIP" in the foreground colour (white on dark), "EARN" in brand cyan.
 * Pure text, so it stays crisp at any size and adapts to light mode.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn(logoFont.className, "inline-block select-none whitespace-nowrap uppercase leading-none tracking-[-0.03em]", className)} aria-label="ClipEarn">
      <span className="text-fg">Clip</span>
      <span className="text-brand-ink">Earn</span>
    </span>
  );
}

/** Compact square mark for tight spots (collapsed sidebar, app icon). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(logoFont.className, "inline-flex h-8 w-8 shrink-0 select-none items-center justify-center rounded-lg bg-black text-[13px] uppercase leading-none tracking-[-0.04em] ring-1 ring-white/10", className)}
      aria-label="ClipEarn"
    >
      <span className="text-white">C</span>
      <span className="text-[#1CF7FD]">E</span>
    </span>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center", className)}>
      <Wordmark className="text-2xl" />
    </Link>
  );
}
