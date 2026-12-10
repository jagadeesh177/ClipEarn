"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton } from "@/components/actions";
import { Button, Field, inputClass } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";

const METHOD_LABEL: Record<string, string> = { PAYPAL: "PayPal (email)", WISE: "Wise (email)", USDC: "USDC (wallet address)", BANK_TRANSFER: "Bank transfer (IBAN / account)" };

export function PayoutMethodForm({ methods, current, masked }: { methods: string[]; current: string | null; masked: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(!current);
  const [method, setMethod] = useState(current ?? methods[0] ?? "");
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(false);

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium">{METHOD_LABEL[current!] ?? current}</p>
          <p className="font-mono text-xs text-muted">{masked}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>Change</Button>
      </div>
    );
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/users/me/payout-method", { method: "PUT", body: { method, destination } });
      setEditing(false);
      setDestination("");
      toast.success("Payout method saved");
      router.refresh();
    } catch (x) {
      toast.error((x as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-3">
      <Field label="Method">
        <select className={inputClass} value={method} onChange={(e) => setMethod(e.target.value)}>
          {methods.map((m) => <option key={m} value={m}>{METHOD_LABEL[m] ?? m}</option>)}
        </select>
      </Field>
      <Field label="Destination" hint="Stored encrypted. Only payout staff can see it in full.">
        <input className={inputClass} value={destination} onChange={(e) => setDestination(e.target.value)} required minLength={3} maxLength={200} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" loading={busy}>Save payout method</Button>
        {current && <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
      </div>
    </form>
  );
}

export function RequestPayoutButton({ disabled, label }: { disabled: boolean; label: string }) {
  if (disabled) return <Button disabled>{label}</Button>;
  return (
    <ActionButton endpoint="/api/payouts" success="Payout requested — you'll be notified when it's sent" variant="primary" size="md" confirm={`${label}? The amount is calculated by ClipEarn from your available balance.`}>
      {label}
    </ActionButton>
  );
}
