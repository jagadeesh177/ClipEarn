"use client";

import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";

/** Interactive half of the dev gallery: the same Button + toast used across the app. */
export function FeedbackGallery() {
  const [busy, setBusy] = useState<string | null>(null);
  const simulate = (id: string, ok: boolean) => async () => {
    setBusy(id);
    await new Promise((r) => setTimeout(r, 1500));
    setBusy(null);
    if (ok) toast.success("Campaign paused");
    else toast.error("This campaign is no longer accepting submissions.");
  };
  return (
    <section id="actions" className="space-y-4">
      <h2 className="text-lg font-semibold">Button spinner + toasts</h2>
      <div className="flex flex-wrap gap-3">
        <Button id="demo-success" loading={busy === "ok"} disabled={!!busy && busy !== "ok"} onClick={simulate("ok", true)}>
          Simulate success
        </Button>
        <Button id="demo-error" variant="danger" loading={busy === "err"} disabled={!!busy && busy !== "err"} onClick={simulate("err", false)}>
          Simulate failure
        </Button>
        <Button id="demo-info" variant="secondary" onClick={() => toast.info("Views sync about every 8 hours.")}>
          Info toast
        </Button>
        <Button variant="secondary" size="sm" loading>
          Always loading (sm)
        </Button>
      </div>
    </section>
  );
}
