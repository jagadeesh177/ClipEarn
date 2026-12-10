"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton, CopyButton } from "@/components/actions";
import { PlatformIcon } from "@/components/ui/platform";
import { Button, Field, inputClass, Notice, StatusBadge } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { date } from "@/lib/format";
import { PLATFORM_NAME, PLATFORMS, type PlatformKey } from "@/lib/labels";

export interface AccountView {
  id: string;
  platform: PlatformKey;
  username: string;
  profileUrl: string | null;
  verificationStatus: string;
  verificationCode: string | null;
  lastVerificationError: string | null;
  verifiedAt: string | null;
  verificationRequestedAt?: string | null;
  /** Manager-verified platform (no API access): a staff member checks the bio. */
  manual?: boolean;
}

export interface ProviderInfo {
  platform: PlatformKey;
  configured: boolean;
  mock: boolean;
  connectMode: "HANDLE" | "OAUTH";
  manual?: boolean;
}

export function AccountRow({ a, canEdit }: { a: AccountView; canEdit: boolean }) {
  return (
    <div className="rounded-2xl border border-border bg-surface-2/40 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <PlatformIcon platform={a.platform} className="h-9 w-9 text-xs" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">@{a.username}</p>
          <p className="text-xs text-muted">
            {PLATFORM_NAME[a.platform]}
            {a.verifiedAt && ` · Verified ${date(a.verifiedAt)}`}
          </p>
        </div>
        <StatusBadge status={a.verificationStatus} />
        {canEdit && (
          <ActionButton endpoint={`/api/social-accounts/${a.id}/disconnect`} success="Account disconnected" variant="ghost" confirm={`Disconnect @${a.username}? Approved clips from it will stop earning until you reconnect.`}>
            Disconnect
          </ActionButton>
        )}
      </div>
      {a.verificationStatus === "PENDING" && a.verificationCode && (
        <div className="mt-4 rounded-xl border border-border bg-surface p-4">
          <p className="text-sm">Copy this verification code and add it to your social profile bio.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="rounded-lg border border-brand/30 bg-brand/10 px-3 py-1.5 font-mono text-sm text-brand">{a.verificationCode}</code>
            <CopyButton value={a.verificationCode} />
          </div>
          <ol className="mt-3 list-decimal space-y-0.5 pl-5 text-xs text-muted">
            <li>Copy the code.</li>
            <li>Add it to your {PLATFORM_NAME[a.platform]} bio and save.</li>
            {a.manual ? <li>Click “Request verification” — a ClipEarn manager checks your bio, usually within 24 hours.</li> : <><li>Wait approximately 20 seconds.</li><li>Click Verify.</li></>}
          </ol>
          {a.lastVerificationError && <div className="mt-3"><Notice tone="bad">{a.lastVerificationError}</Notice></div>}
          {a.manual && a.verificationRequestedAt && (
            <div className="mt-3"><Notice tone="info">Waiting for a ClipEarn manager to check your bio. Keep the code in your bio until you're verified.</Notice></div>
          )}
          {canEdit && !(a.manual && a.verificationRequestedAt) && (
            <div className="mt-3">
              <ActionButton endpoint={`/api/social-accounts/${a.id}/verify`} success={(r) => ((r as { account?: { verificationStatus?: string } }).account?.verificationStatus === "VERIFIED" ? "Account verified — you can submit clips now" : "Verification requested — a manager will check your bio")} variant="primary">{a.manual ? "Request verification" : "Verify"}</ActionButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AddAccount({ providers }: { providers: ProviderInfo[] }) {
  const router = useRouter();
  const [platform, setPlatform] = useState<PlatformKey | null>(null);
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const info = providers.find((p) => p.platform === platform);

  const connect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!platform) return;
    setBusy(true);
    try {
      await api("/api/social-accounts", { body: { platform, handle } });
      setHandle("");
      setPlatform(null);
      toast.success("Account connected — add the code to your bio, then verify.");
      router.refresh();
    } catch (x) {
      toast.error((x as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="mb-3 text-sm font-medium">Add New Account</p>
      <div className="flex flex-wrap gap-2">
        {PLATFORMS.map((p) => (
          <Button key={p} variant={platform === p ? "primary" : "secondary"} size="sm" onClick={() => setPlatform(p)}>
            <Plus size={14} /> {PLATFORM_NAME[p]}
          </Button>
        ))}
      </div>
      {platform && info && (
        <div className="mt-4 rounded-2xl border border-border p-4">
          {!info.configured ? (
            <Notice tone="warn">API connection required — {PLATFORM_NAME[platform]} isn&apos;t configured on this server yet.</Notice>
          ) : info.connectMode === "OAUTH" ? (
            <div className="space-y-3">
              <p className="text-sm text-muted">
                Sign in with {PLATFORM_NAME[platform]} to link your account. We only request read access to your profile and video statistics.
              </p>
              <a href={`/api/social/oauth/${platform.toLowerCase()}/start`} className="inline-flex h-10 items-center rounded-xl bg-brand px-4 text-sm font-medium text-brand-fg">
                Continue with {PLATFORM_NAME[platform]}
              </a>
            </div>
          ) : (
            <form onSubmit={connect} className="space-y-3">
              <Field label={`${PLATFORM_NAME[platform]} handle`} hint={info.mock ? "Development mode: any handle works; handles starting with “nocode” simulate a failed verification." : info.manual ? "Your public handle, e.g. @yourname. You'll add a code to your bio and a ClipEarn manager verifies it." : "Your public handle, e.g. @yourchannel"}>
                <input className={inputClass} value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@yourname" required />
              </Field>
              <Button type="submit" loading={busy}>Connect</Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
