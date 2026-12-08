import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { LinkButton } from "@/components/ui/primitives";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-bg/70 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Logo />
        <nav className="hidden items-center gap-7 text-sm text-muted md:flex">
          <Link href="/#how" className="hover:text-fg">How it works</Link>
          <Link href="/#earn" className="hover:text-fg">Payouts</Link>
          <Link href="/brands" className="hover:text-fg">For Brands</Link>
          <Link href="/guidelines" className="hover:text-fg">Guidelines</Link>
          <Link href="/#faq" className="hover:text-fg">FAQ</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/manager/login" className="hidden text-sm text-muted hover:text-fg sm:block">Manager Login</Link>
          <LinkButton href="/login" size="sm">Start Clipping</LinkButton>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm text-muted md:flex-row md:items-center md:justify-between">
        <Logo />
        <div className="flex flex-wrap gap-6">
          <Link href="/guidelines" className="hover:text-fg">Guidelines</Link>
          <Link href="/brands" className="hover:text-fg">For Brands</Link>
          <Link href="/login" className="hover:text-fg">Clipper Login</Link>
          <Link href="/manager/login" className="hover:text-fg">Manager Login</Link>
        </div>
        <p>© {new Date().getFullYear()} ClipEarn</p>
      </div>
    </footer>
  );
}
