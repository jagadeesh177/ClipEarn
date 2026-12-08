"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Field, inputClass, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";

export interface SettingsValues {
  platformFeePercent: number;
  minimumPayoutUsd: number;
  payoutMethods: string[];
  viewSpikeMultiplier: number;
  impossibleViewIncrease: number;
}

export function SettingsForm({ initial, editable }: { initial: SettingsValues; editable: boolean }) {
  const router = useRouter();
  const [v, setV] = useState({ ...initial, payoutMethods: initial.payoutMethods.join(", ") });
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/admin/settings", {
        method: "PUT",
        body: {
          platformFeePercent: Number(v.platformFeePercent),
          minimumPayoutUsd: Number(v.minimumPayoutUsd),
          payoutMethods: v.payoutMethods.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
          viewSpikeMultiplier: Number(v.viewSpikeMultiplier),
          impossibleViewIncrease: Number(v.impossibleViewIncrease),
        },
      });
      setMsg({ tone: "ok", text: "Settings saved. The change is in the audit log." });
      router.refresh();
    } catch (x) {
      setMsg({ tone: "bad", text: (x as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const num = (k: keyof typeof v) => ({
    value: String(v[k]),
    disabled: !editable,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV((p) => ({ ...p, [k]: e.target.value })),
  });

  return (
    <form onSubmit={save} className="grid gap-4 md:grid-cols-2">
      <Field label="Platform fee (%)" hint="Deducted when clippers withdraw. Applies to future payouts only."><input type="number" step="0.01" min={0} max={50} className={inputClass} {...num("platformFeePercent")} /></Field>
      <Field label="Minimum payout (USD)"><input type="number" step="0.01" min={0} className={inputClass} {...num("minimumPayoutUsd")} /></Field>
      <Field label="Payout methods" hint="Comma separated, e.g. PAYPAL, WISE, USDC, BANK_TRANSFER"><input className={inputClass} {...num("payoutMethods")} /></Field>
      <Field label="View spike multiplier" hint="Flag when views grow this many times in one sync"><input type="number" min={2} className={inputClass} {...num("viewSpikeMultiplier")} /></Field>
      <Field label="Impossible view increase" hint="Hold accrual and flag above this jump per sync"><input type="number" min={100000} className={inputClass} {...num("impossibleViewIncrease")} /></Field>
      <div className="md:col-span-2">
        {msg && <div className="mb-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
        {editable ? <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save settings"}</Button> : <p className="text-xs text-muted">Only admins can change platform settings.</p>}
      </div>
    </form>
  );
}

/** Signed-in staff set their own email + password for /manager/login. */
export function OwnCredentialsForm({ currentEmail, hasPassword }: { currentEmail: string | null; hasPassword: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (fd.get("password") !== fd.get("confirm")) {
      setMsg({ tone: "bad", text: "The new passwords don't match." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/manager/me/credentials", {
        body: { loginEmail: fd.get("loginEmail"), password: fd.get("password"), currentPassword: fd.get("currentPassword") || undefined },
      });
      form.reset();
      setMsg({ tone: "ok", text: "Saved. You can now sign in at /manager/login with this email and password." });
      router.refresh();
    } catch (x) {
      setMsg({ tone: "bad", text: (x as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
      <Field label="Login email"><input name="loginEmail" type="email" required defaultValue={currentEmail ?? ""} autoComplete="username" className={inputClass} /></Field>
      {hasPassword ? (
        <Field label="Current password"><input name="currentPassword" type="password" required autoComplete="current-password" className={inputClass} /></Field>
      ) : (
        <div />
      )}
      <Field label="New password" hint="At least 12 characters"><input name="password" type="password" required minLength={12} autoComplete="new-password" className={inputClass} /></Field>
      <Field label="Confirm new password"><input name="confirm" type="password" required minLength={12} autoComplete="new-password" className={inputClass} /></Field>
      <div className="md:col-span-2">
        {msg && <div className="mb-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : hasPassword ? "Update login" : "Set email & password"}</Button>
      </div>
    </form>
  );
}

export function CreateStaffForm() {
  const router = useRouter();
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/admin/managers", { body: Object.fromEntries(fd.entries()) });
      form.reset();
      setMsg({ tone: "ok", text: "Staff account created. Share the password through a secure channel." });
      router.refresh();
    } catch (x) {
      setMsg({ tone: "bad", text: (x as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
      <Field label="Display name"><input name="username" required minLength={2} className={inputClass} /></Field>
      <Field label="Login email"><input name="loginEmail" type="email" required className={inputClass} /></Field>
      <Field label="Initial password" hint="At least 12 characters"><input name="password" type="password" required minLength={12} autoComplete="new-password" className={inputClass} /></Field>
      <Field label="Role">
        <select name="role" className={inputClass} defaultValue="MANAGER"><option value="MANAGER">Manager</option><option value="ADMIN">Admin</option></select>
      </Field>
      <div className="md:col-span-2">
        {msg && <div className="mb-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
        <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create staff account"}</Button>
      </div>
    </form>
  );
}
