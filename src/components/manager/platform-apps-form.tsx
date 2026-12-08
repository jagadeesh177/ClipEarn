"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyButton } from "@/components/actions";
import { Button, Field, inputClass, Notice } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";

type Mode = "auto" | "manual";
export interface PlatformAppsView {
  instagram: { appId: string; hasSecret: boolean; mode: Mode; redirectUri: string };
  tiktok: { clientKey: string; hasSecret: boolean; mode: Mode; redirectUri: string; verifyFileName: string; hasVerifyFile: boolean };
}

function ModeToggle({ value, onChange, ready }: { value: Mode; onChange: (m: Mode) => void; ready: boolean }) {
  const opt = (m: Mode, label: string, hint: string) => (
    <button
      type="button"
      onClick={() => onChange(m)}
      disabled={m === "auto" && !ready}
      className={cn(
        "flex-1 rounded-xl border px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        value === m ? "border-brand bg-brand/10" : "border-border hover:bg-surface-2",
      )}
    >
      <span className="block font-medium">{label}</span>
      <span className="block text-xs text-muted">{hint}</span>
    </button>
  );
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      {opt("auto", "Automatic", "Clicking Verify checks the bio instantly; views sync automatically.")}
      {opt("manual", "Manager check", "A manager confirms the bio code; staff record views.")}
    </div>
  );
}

export function PlatformAppsForm({ initial }: { initial: PlatformAppsView }) {
  const router = useRouter();
  const [ig, setIg] = useState({ appId: initial.instagram.appId, secret: "", mode: initial.instagram.mode });
  const [tt, setTt] = useState({
    clientKey: initial.tiktok.clientKey,
    secret: "",
    mode: initial.tiktok.mode,
    verifyFileName: initial.tiktok.verifyFileName,
    verifyFileContent: "",
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  const igReady = !!ig.appId && (initial.instagram.hasSecret || !!ig.secret);
  const ttReady = !!tt.clientKey && (initial.tiktok.hasSecret || !!tt.secret);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api("/api/admin/integrations", {
        method: "PUT",
        body: {
          instagram: { appId: ig.appId, secret: ig.secret || undefined, mode: ig.mode },
          tiktok: {
            clientKey: tt.clientKey,
            secret: tt.secret || undefined,
            mode: tt.mode,
            verifyFileName: tt.verifyFileName,
            ...(tt.verifyFileContent ? { verifyFileContent: tt.verifyFileContent } : {}),
          },
        },
      });
      setIg((v) => ({ ...v, secret: "" }));
      setTt((v) => ({ ...v, secret: "", verifyFileContent: "" }));
      setMsg({ tone: "ok", text: "Saved. Changes apply within 30 seconds. The Integrations check below shows the result." });
      router.refresh();
    } catch (x) {
      setMsg({ tone: "bad", text: (x as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const Redirect = ({ uri }: { uri: string }) => (
    <div className="flex flex-wrap items-center gap-2">
      <code className="break-all rounded-lg border border-border bg-bg-2 px-2 py-1 text-xs">{uri}</code>
      <CopyButton value={uri} />
    </div>
  );

  return (
    <form onSubmit={save} className="space-y-8">
      <section className="space-y-4">
        <h3 className="font-semibold">Instagram</h3>
        <Field label="Redirect URI — paste into Meta: Instagram → API setup with Instagram login → Business login settings → OAuth redirect URIs">
          <Redirect uri={initial.instagram.redirectUri} />
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Instagram app ID" hint="Meta app → Instagram → API setup with Instagram login (the Instagram app ID, not the Facebook app ID)">
            <input className={inputClass} value={ig.appId} onChange={(e) => setIg({ ...ig, appId: e.target.value.trim() })} autoComplete="off" />
          </Field>
          <Field label="Instagram app secret" hint={initial.instagram.hasSecret ? "Saved. Leave blank to keep it." : "Shown next to the Instagram app ID."}>
            <input className={inputClass} type="password" value={ig.secret} onChange={(e) => setIg({ ...ig, secret: e.target.value })} placeholder={initial.instagram.hasSecret ? "•••••••• (saved)" : ""} autoComplete="new-password" />
          </Field>
        </div>
        <ModeToggle value={ig.mode} onChange={(mode) => setIg({ ...ig, mode })} ready={igReady} />
      </section>

      <section className="space-y-4 border-t border-border pt-6">
        <h3 className="font-semibold">TikTok</h3>
        <Field label="Redirect URI — paste into TikTok: your app → Login Kit → Redirect URI">
          <Redirect uri={initial.tiktok.redirectUri} />
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="TikTok client key" hint="TikTok developer portal → your app → App details">
            <input className={inputClass} value={tt.clientKey} onChange={(e) => setTt({ ...tt, clientKey: e.target.value.trim() })} autoComplete="off" />
          </Field>
          <Field label="TikTok client secret" hint={initial.tiktok.hasSecret ? "Saved. Leave blank to keep it." : "Shown next to the client key."}>
            <input className={inputClass} type="password" value={tt.secret} onChange={(e) => setTt({ ...tt, secret: e.target.value })} placeholder={initial.tiktok.hasSecret ? "•••••••• (saved)" : ""} autoComplete="new-password" />
          </Field>
          <Field label="URL verification file name" hint="TikTok → Verify URL properties → download the file, e.g. tiktokAbC123.txt">
            <input className={inputClass} value={tt.verifyFileName} onChange={(e) => setTt({ ...tt, verifyFileName: e.target.value.trim() })} placeholder="tiktokXXXXXXXX.txt" />
          </Field>
          <Field label="URL verification file contents" hint={initial.tiktok.hasVerifyFile ? "Saved and served. Paste again only to replace it." : "Open the downloaded file and paste everything inside it."}>
            <textarea className={inputClass + " h-20 py-2"} value={tt.verifyFileContent} onChange={(e) => setTt({ ...tt, verifyFileContent: e.target.value })} />
          </Field>
        </div>
        {initial.tiktok.hasVerifyFile && initial.tiktok.verifyFileName && (
          <p className="text-xs text-muted">
            Served at{" "}
            <a className="text-brand hover:underline" href={`/${initial.tiktok.verifyFileName}`} target="_blank" rel="noreferrer">
              /{initial.tiktok.verifyFileName}
            </a>
          </p>
        )}
        <ModeToggle value={tt.mode} onChange={(mode) => setTt({ ...tt, mode })} ready={ttReady} />
      </section>

      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save platform apps"}</Button>
    </form>
  );
}
