import Link from "next/link";
import { cn } from "@/lib/cn";

/** ClipEarn mark: a play-shaped clip rising into an upward stroke. Original artwork. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} aria-hidden>
      <defs>
        <linearGradient id="ce-g" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="rgb(var(--brand))" />
          <stop offset="1" stopColor="rgb(var(--accent))" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#ce-g)" />
      <path d="M11 9.5v13l9-6.5-9-6.5Z" fill="rgb(var(--bg))" opacity="0.92" />
      <path d="M19.5 21.5 25 14m0 0h-4m4 0v4" stroke="rgb(var(--bg))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2.5 font-semibold tracking-tight", className)}>
      <LogoMark />
      <span className="text-lg">
        Clip<span className="text-brand">Earn</span>
      </span>
    </Link>
  );
}
