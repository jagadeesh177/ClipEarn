import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * The official ClipEarn logo artwork (public/brand/clipearn-logo.png), used as supplied.
 * `Wordmark` is the same image trimmed to the lettering; `LogoMark` is the full square.
 * Size them with a height class (e.g. "h-7"); width follows the artwork's aspect ratio.
 */
export function Wordmark({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src="/brand/clipearn-wordmark.png"
      alt="ClipEarn"
      width={1121}
      height={288}
      priority={priority}
      className={cn("h-8 w-auto select-none rounded-md", className)}
    />
  );
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <Image
      src="/brand/clipearn-logo.png"
      alt="ClipEarn"
      width={1254}
      height={1254}
      className={cn("h-8 w-8 select-none rounded-lg", className)}
    />
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center", className)}>
      <Wordmark priority />
    </Link>
  );
}
