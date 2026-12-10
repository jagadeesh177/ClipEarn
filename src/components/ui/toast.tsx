"use client";

import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * App-wide toast notifications — the single way actions report success or failure.
 * Call `toast.success("Saved")` / `toast.error(message)` from any client component;
 * <Toaster /> is mounted once in the root layout.
 */
type Kind = "success" | "error" | "info";
interface Item {
  id: number;
  kind: Kind;
  message: string;
}

type Listener = (t: Item) => void;
const listeners = new Set<Listener>();
let seq = 0;

function emit(kind: Kind, message: string) {
  const item = { id: ++seq, kind, message };
  listeners.forEach((l) => l(item));
}

export const toast = {
  success: (message: string) => emit("success", message),
  error: (message: string) => emit("error", message),
  info: (message: string) => emit("info", message),
};

const DURATION: Record<Kind, number> = { success: 3500, info: 4000, error: 6500 };
const ICON = { success: CheckCircle2, error: XCircle, info: Info };
const TONE: Record<Kind, string> = {
  success: "border-ok/30 text-ok",
  error: "border-bad/40 text-bad",
  info: "border-info/30 text-info",
};

export function Toaster() {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    const onToast: Listener = (t) => {
      setItems((prev) => [...prev.slice(-3), t]); // keep at most 4 on screen
      setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== t.id)), DURATION[t.kind]);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
    };
  }, []);

  const dismiss = (id: number) => setItems((prev) => prev.filter((x) => x.id !== id));

  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:right-0 sm:items-end"
    >
      {items.map((t) => {
        const Icon = ICON[t.kind];
        return (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className={cn(
              "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-surface px-4 py-3 shadow-2xl shadow-black/40",
              "animate-[toast-in_160ms_ease-out]",
              TONE[t.kind],
            )}
          >
            <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
            <p className="flex-1 text-sm text-fg">{t.message}</p>
            <button onClick={() => dismiss(t.id)} className="rounded p-0.5 text-muted hover:text-fg" aria-label="Dismiss notification">
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
