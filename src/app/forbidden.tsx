import { ShieldX } from "lucide-react";
import { LinkButton } from "@/components/ui/primitives";

/** Rendered with HTTP 403 when forbidden() is called (e.g. a clipper opening /manager/*). */
export default function Forbidden() {
  return (
    <div className="bg-grid flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <ShieldX size={40} className="text-bad" />
      <h1 className="mt-4 text-2xl font-semibold">403 — Not authorised</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">Your account doesn&apos;t have access to this area.</p>
      <div className="mt-6 flex gap-3">
        <LinkButton href="/clipper/dashboard">Clipper dashboard</LinkButton>
        <LinkButton href="/manager/login" variant="secondary">Manager login</LinkButton>
      </div>
    </div>
  );
}
