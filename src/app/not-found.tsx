import { LinkButton } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <div className="bg-grid flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <p className="font-mono text-sm text-brand">404</p>
      <h1 className="mt-2 text-2xl font-semibold">We couldn&apos;t find that page</h1>
      <LinkButton href="/" className="mt-6">Back home</LinkButton>
    </div>
  );
}
