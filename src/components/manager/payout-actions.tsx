"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, inputClass } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";

/** Staff-only payout transitions: PENDING → PROCESSING → PAID / FAILED (or CANCELLED). */
export function PayoutActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [txn, setTxn] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const go = async (action: string, extra: Record<string, string> = {}) => {
    setBusy(action);
    try {
      await api(`/api/manager/payouts/${id}/process`, { body: { action, ...extra } });
      toast.success(({ PROCESSING: "Marked as processing", PAID: "Payout marked as paid", FAILED: "Payout marked as failed", CANCELLED: "Payout cancelled" } as Record<string, string>)[action] ?? "Updated");
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const fail = () => {
    const reason = window.prompt("Failure reason (shown to the clipper):");
    if (reason?.trim()) go("FAILED", { failureReason: reason.trim() });
  };

  if (status !== "PENDING" && status !== "PROCESSING") return <span className="text-xs text-muted">—</span>;
  return (
    <div className="flex min-w-[220px] flex-col gap-2">
      {status === "PENDING" ? (
        <div className="flex flex-wrap gap-1">
          <Button size="sm" disabled={!!busy} loading={busy === "PROCESSING"} onClick={() => go("PROCESSING")}>Mark processing</Button>
          <Button size="sm" variant="ghost" disabled={!!busy} loading={busy === "CANCELLED"} onClick={() => window.confirm("Cancel this payout? The amount returns to the clipper's balance.") && go("CANCELLED")}>Cancel</Button>
        </div>
      ) : (
        <>
          <input className={inputClass + " h-8 text-xs"} placeholder="Transaction ID" value={txn} onChange={(e) => setTxn(e.target.value)} />
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="success" disabled={!!busy || !txn.trim()} loading={busy === "PAID"} onClick={() => go("PAID", { transactionId: txn.trim() })}>Mark paid</Button>
            <Button size="sm" variant="danger" disabled={!!busy} loading={busy === "FAILED"} onClick={fail}>Failed</Button>
          </div>
        </>
      )}
    </div>
  );
}
