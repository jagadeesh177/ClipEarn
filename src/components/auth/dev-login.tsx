"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";

/** Rendered only when the server reports DEV_LOGIN_ENABLED in a non-production build. */
export function DevLogin({ roles }: { roles: ("CLIPPER" | "MANAGER" | "ADMIN")[] }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const go = async (role: (typeof roles)[number]) => {
    setBusy(role);
    setErr(null);
    try {
      const r = await api<{ redirect: string }>("/api/auth/dev-login", { body: { role } });
      router.push(r.redirect);
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(null);
    }
  };
  return (
    <div className="mt-6 rounded-xl border border-dashed border-warn/40 bg-warn/5 p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-warn">Development mode</p>
      <p className="mt-1 text-xs text-muted">Log in as a seeded demo user. Disabled in production.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {roles.map((r) => (
          <Button key={r} variant="secondary" size="sm" disabled={!!busy} onClick={() => go(r)}>
            {busy === r ? "Signing in…" : `Demo ${r.toLowerCase()}`}
          </Button>
        ))}
      </div>
      {err && <p className="mt-2 text-xs text-bad">{err}</p>}
    </div>
  );
}
