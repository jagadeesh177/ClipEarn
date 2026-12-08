"use client";

import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "success";

/**
 * Calls a JSON endpoint, then refreshes server components so the UI shows
 * the server's truth. Optional confirm dialog / required reason prompt.
 */
export function ActionButton({
  endpoint,
  body = {},
  method = "POST",
  children,
  variant = "secondary",
  size = "sm",
  confirm,
  promptReason,
  reasonKey = "reason",
  onDone,
  redirectTo,
}: {
  endpoint: string;
  body?: Record<string, unknown>;
  method?: "POST" | "PUT";
  children: ReactNode;
  variant?: Variant;
  size?: "sm" | "md" | "lg";
  confirm?: string;
  promptReason?: string;
  reasonKey?: string;
  onDone?: (result: unknown) => void;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (confirm && !window.confirm(confirm)) return;
    let payload = body;
    if (promptReason) {
      const reason = window.prompt(promptReason);
      if (!reason?.trim()) return;
      payload = { ...body, [reasonKey]: reason.trim() };
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api(endpoint, { method, body: payload });
      onDone?.(r);
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-start">
      <Button variant={variant} size={size} onClick={run} disabled={busy}>
        {busy ? "Working…" : children}
      </Button>
      {error && <span className="mt-1 max-w-xs text-xs text-bad">{error}</span>}
    </span>
  );
}

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {}
      }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />} {done ? "Copied" : label}
    </Button>
  );
}
