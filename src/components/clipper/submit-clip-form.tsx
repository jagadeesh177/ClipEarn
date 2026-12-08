"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { PlatformIcon } from "@/components/ui/platform";
import { Button, Field, inputClass, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { PLATFORM_NAME, type PlatformKey } from "@/lib/labels";

interface Account {
  id: string;
  platform: PlatformKey;
  username: string;
  verificationStatus: string;
}

/** Client-side detection is only a hint; the server re-parses and validates everything. */
function detectPlatform(url: string): PlatformKey | null {
  try {
    const h = new URL(url).hostname.replace(/^www\.|^m\./, "");
    if (h.endsWith("tiktok.com")) return "TIKTOK";
    if (h === "instagram.com") return "INSTAGRAM";
    if (h === "youtube.com" || h === "youtu.be") return "YOUTUBE";
  } catch {}
  return null;
}

export function SubmitClipForm({ campaignId, accounts, allowed }: { campaignId: string; accounts: Account[]; allowed: PlatformKey[] }) {
  const router = useRouter();
  const verified = accounts.filter((a) => a.verificationStatus === "VERIFIED" && allowed.includes(a.platform));
  const [accountId, setAccountId] = useState(verified[0]?.id ?? "");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const detected = useMemo(() => detectPlatform(url), [url]);
  const selected = verified.find((a) => a.id === accountId);
  const mismatch = detected && selected && detected !== selected.platform;

  if (verified.length === 0) {
    return (
      <Notice tone="warn">
        You must verify your social account before submitting. Connect and verify a{" "}
        {allowed.map((p) => PLATFORM_NAME[p]).join(" / ")} account in{" "}
        <Link href="/clipper/profile" className="underline">Profile &amp; Accounts</Link>.
      </Notice>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/submissions", { body: { campaignId, socialAccountId: accountId, url } });
      setUrl("");
      setMsg({ tone: "ok", text: "Submitted! Your clip is pending review." });
      router.refresh();
    } catch (err) {
      setMsg({ tone: "bad", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Select verified account">
        <select className={inputClass} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {verified.map((a) => (
            <option key={a.id} value={a.id}>
              {PLATFORM_NAME[a.platform]} — @{a.username}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Paste video URL" hint="Full link to the published video, e.g. https://www.tiktok.com/@you/video/123…">
        <div className="relative">
          <input className={inputClass + " pr-10"} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" required inputMode="url" />
          {detected && <PlatformIcon platform={detected} className="absolute right-2 top-2" />}
        </div>
      </Field>
      {mismatch && <Notice tone="warn">That looks like a {PLATFORM_NAME[detected!]} link, but the selected account is on {PLATFORM_NAME[selected!.platform]}.</Notice>}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Button type="submit" disabled={busy || !url || !!mismatch} className="w-full sm:w-auto">
        {busy ? "Checking video…" : "Submit"}
      </Button>
    </form>
  );
}
