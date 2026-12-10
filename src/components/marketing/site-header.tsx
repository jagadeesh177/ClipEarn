import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { LinkButton } from "@/components/ui/primitives";

/** Floating pill header used on public pages. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4 sm:pt-4">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 rounded-2xl border border-border bg-surface/80 px-3 shadow-lg shadow-black/20 backdrop-blur-md sm:px-4">
        <Logo />
        <nav className="hidden items-center gap-6 text-sm text-muted md:flex">
          <Link href="/#how" className="hover:text-fg">How it works</Link>
          <Link href="/#campaigns" className="hover:text-fg">Campaigns</Link>
          <Link href="/#earn" className="hover:text-fg">Payouts</Link>
          <Link href="/#faq" className="hover:text-fg">FAQ</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/brands" className="hidden h-9 items-center rounded-xl border border-border px-3.5 text-sm text-muted transition hover:border-brand/50 hover:text-fg sm:inline-flex">
            Launch a campaign
          </Link>
          <LinkButton href="/login" size="sm">Start clipping</LinkButton>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 text-sm text-muted md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs">Get paid for every verified view. Brands fund campaigns, clippers post, everyone sees the math.</p>
        </div>
        <div className="space-y-2">
          <p className="font-semibold text-fg">Creators</p>
          <Link href="/login" className="block hover:text-fg">Start clipping</Link>
          <Link href="/guidelines" className="block hover:text-fg">Guidelines</Link>
          <Link href="/#faq" className="block hover:text-fg">FAQ</Link>
        </div>
        <div className="space-y-2">
          <p className="font-semibold text-fg">Brands</p>
          <Link href="/brands" className="block hover:text-fg">Launch a campaign</Link>
          <Link href="/manager/login" className="block hover:text-fg">Manager login</Link>
          <a href="mailto:clipearnbusiness@gmail.com" className="block hover:text-fg">clipearnbusiness@gmail.com</a>
        </div>
      </div>
      <p className="mx-auto max-w-6xl px-4 pb-8 text-xs text-subtle">© {new Date().getFullYear()} ClipEarn</p>
    </footer>
  );
}
