"use client";

import { ExternalLink, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PlatformIcon } from "@/components/ui/platform";
import { Button, Field, inputClass, Notice, StatusBadge } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { dateTime, num } from "@/lib/format";
import { REJECTION_LABEL, REJECTION_REASONS, type PlatformKey } from "@/lib/labels";

export interface ReviewItem {
  id: string;
  status: string;
  platform: PlatformKey;
  postUrl: string;
  currentViews: number;
  submittedAt: string;
  clipper: string;
  account: string;
  accountUrl: string | null;
  campaign: string;
  requirements: { label: string; items: string[] }[];
  prohibited: string[];
  openFlags: number;
  rejectionReason: string | null;
  rejectionNote: string | null;
  /** Manager-verified platform: staff enter the view count (no API access). */
  manualViews: boolean;
}

export function ReviewDialog({ item }: { item: ReviewItem }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [views, setViews] = useState("");
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);

  const act = async (kind: "approve" | "reject") => {
    setBusy(kind);
    try {
      if (kind === "approve") await api(`/api/manager/submissions/${item.id}/approve`, { body: { confirmed, views: item.manualViews && views !== "" ? Number(views) : null } });
      else await api(`/api/manager/submissions/${item.id}/reject`, { body: { reason, note: note || null } });
      toast.success(kind === "approve" ? "Clip approved — the clipper was notified" : "Clip rejected — the clipper was notified");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Button size="sm" variant={item.status === "PENDING" ? "primary" : "secondary"} onClick={() => setOpen(true)}>
        {item.status === "PENDING" ? "Review" : "Details"}
      </Button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-border bg-surface sm:rounded-3xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-border bg-surface px-5 py-4">
              <div className="flex items-center gap-3">
                <PlatformIcon platform={item.platform} />
                <div>
                  <p className="font-semibold">{item.campaign}</p>
                  <p className="text-xs text-muted">by {item.clipper} · {dateTime(item.submittedAt)}</p>
                </div>
              </div>
              <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-muted hover:bg-surface-2" aria-label="Close"><X size={18} /></button>
            </div>
            <div className="space-y-5 p-5">
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted">Video</p>
                  <a href={item.postUrl} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-1 break-all text-brand hover:underline">{item.postUrl} <ExternalLink size={12} /></a>
                </div>
                <div>
                  <p className="text-xs text-muted">Social account (verified)</p>
                  {item.accountUrl ? <a href={item.accountUrl} target="_blank" rel="noopener noreferrer nofollow" className="hover:underline">@{item.account}</a> : <span>@{item.account}</span>}
                </div>
                <div><p className="text-xs text-muted">Current views</p><p className="tabular">{num(item.currentViews)}</p></div>
                <div><p className="text-xs text-muted">Status</p><StatusBadge status={item.status} /></div>
              </div>
              {item.openFlags > 0 && <Notice tone="warn">{item.openFlags} open fraud flag(s) on this submission — check Fraud Flags before approving.</Notice>}

              <div className="rounded-2xl border border-border p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Campaign requirements</p>
                {item.requirements.length === 0 && item.prohibited.length === 0 && <p className="text-sm text-muted">No structured requirements — see campaign description.</p>}
                <dl className="space-y-2 text-sm">
                  {item.requirements.map((r) => (
                    <div key={r.label}><dt className="text-xs text-muted">{r.label}</dt><dd>{r.items.join(" · ")}</dd></div>
                  ))}
                  {item.prohibited.length > 0 && <div><dt className="text-xs text-bad">Prohibited</dt><dd>{item.prohibited.join(" · ")}</dd></div>}
                </dl>
              </div>

              {item.status === "REJECTED" && item.rejectionReason && (
                <Notice tone="bad">Rejected: {REJECTION_LABEL[item.rejectionReason]}{item.rejectionNote ? ` — ${item.rejectionNote}` : ""}</Notice>
              )}

              {item.status === "PENDING" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-ok/30 p-4">
                    <label className="flex items-start gap-2 text-sm">
                      <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                      I watched this clip and confirm it meets every campaign requirement and belongs to the verified account.
                    </label>
                    {item.manualViews && (
                      <Field label="Current views (from the creator's insights)" hint="This platform isn't connected to an API — staff record views. Earnings use this number.">
                        <input className={inputClass + " mt-1"} inputMode="numeric" value={views} onChange={(e) => setViews(e.target.value.replace(/[^0-9]/g, ""))} placeholder="e.g. 12500" />
                      </Field>
                    )}
                    <Button variant="success" className="mt-3 w-full" disabled={!confirmed || busy === "reject" || (item.manualViews && views === "")} loading={busy === "approve"} onClick={() => act("approve")}>
                      APPROVE
                    </Button>
                  </div>
                  <div className="rounded-2xl border border-bad/30 p-4">
                    <Field label="Rejection reason (required)">
                      <select className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)}>
                        <option value="">Select a reason…</option>
                        {REJECTION_REASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>
                    </Field>
                    <textarea className={inputClass + " mt-2 h-16 py-2"} placeholder={reason === "OTHER" ? "Describe the reason (required)" : "Note for the clipper (optional)"} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
                    <Button variant="danger" className="mt-3 w-full" disabled={!reason || (reason === "OTHER" && !note.trim()) || busy === "approve"} loading={busy === "reject"} onClick={() => act("reject")}>
                      REJECT
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
