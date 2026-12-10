"use client";

import { Check, Copy } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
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
  success = "Done",
  className,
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
  /** Toast shown on success; may depend on the server's response. */
  success?: string | ((result: unknown) => string);
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (confirm && !window.confirm(confirm)) return;
    let payload = body;
    if (promptReason) {
      const reason = window.prompt(promptReason);
      if (!reason?.trim()) return;
      payload = { ...body, [reasonKey]: reason.trim() };
    }
    setBusy(true);
    try {
      const r = await api(endpoint, { method, body: payload });
      toast.success(typeof success === "function" ? success(r) : success);
      onDone?.(r);
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant={variant} size={size} onClick={run} loading={busy} className={className}>
      {children}
    </Button>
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
