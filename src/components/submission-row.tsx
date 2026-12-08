import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { PlatformIcon } from "@/components/ui/platform";
import { StatusBadge } from "@/components/ui/primitives";
import { date, num, timeAgo, usd } from "@/lib/format";
import { AVAILABILITY_LABEL, REJECTION_LABEL, type PlatformKey } from "@/lib/labels";

export interface SubmissionView {
  id: string;
  platform: PlatformKey;
  postUrl: string;
  status: string;
  currentViews: number;
  eligibleViews: number;
  currentEarnings: string;
  submittedAt: Date | string;
  lastViewUpdate: Date | string | null;
  rejectionReason: string | null;
  rejectionNote: string | null;
  availability: string;
  lastSyncStatus: string;
  account?: string;
  campaignName?: string;
}

/** Per-submission statistics card (spec §21, §36): different detail for pending / approved / rejected. */
export function SubmissionCard({ s }: { s: SubmissionView }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-3">
        <PlatformIcon platform={s.platform} />
        <div className="min-w-0 flex-1">
          <Link href={`/clipper/submissions/${s.id}`} className="block truncate text-sm font-medium hover:text-brand">
            {s.campaignName ?? s.postUrl}
          </Link>
          <a href={s.postUrl} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-1 truncate text-xs text-muted hover:text-fg">
            {s.postUrl} <ExternalLink size={11} />
          </a>
        </div>
        <StatusBadge status={s.status} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {s.status === "APPROVED" ? (
          <>
            <Stat label="Current views" value={num(s.currentViews)} />
            <Stat label="Eligible views" value={num(s.eligibleViews)} />
            <Stat label="Earnings" value={usd(s.currentEarnings)} accent />
            <Stat label="Last updated" value={timeAgo(s.lastViewUpdate)} />
          </>
        ) : s.status === "PENDING" ? (
          <>
            <Stat label="Views" value="Pending approval" />
            <Stat label="Earnings" value="—" />
            <Stat label="Account" value={s.account ? `@${s.account}` : "—"} />
            <Stat label="Submitted" value={date(s.submittedAt)} />
          </>
        ) : (
          <>
            <Stat label="Views" value="—" />
            <Stat label="Earnings" value="$0" />
            <Stat label="Submitted" value={date(s.submittedAt)} />
            <Stat label="Account" value={s.account ? `@${s.account}` : "—"} />
          </>
        )}
      </dl>
      {s.status === "REJECTED" && s.rejectionReason && (
        <p className="mt-3 rounded-lg bg-bad/10 px-3 py-2 text-xs text-bad">
          Reason: {REJECTION_LABEL[s.rejectionReason]}
          {s.rejectionNote ? ` — ${s.rejectionNote}` : ""}
        </p>
      )}
      {s.status === "APPROVED" && s.availability !== "AVAILABLE" && (
        <p className="mt-3 rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">
          {AVAILABILITY_LABEL[s.availability]} — earnings to date are kept, but no new earnings accrue.
        </p>
      )}
      {s.status === "APPROVED" && s.lastSyncStatus === "FAILED" && (
        <p className="mt-3 text-xs text-muted">We could not retrieve the video&apos;s current views. We&apos;ll try again later.</p>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wider text-muted">{label}</dt>
      <dd className={`tabular mt-0.5 font-medium ${accent ? "text-brand" : ""}`}>{value}</dd>
    </div>
  );
}

export function toSubmissionView(s: {
  id: string;
  platform: PlatformKey;
  postUrl: string;
  status: string;
  currentViews: number;
  eligibleViews: number;
  currentEarnings: { toString(): string };
  submittedAt: Date;
  lastViewUpdate: Date | null;
  rejectionReason: string | null;
  rejectionNote: string | null;
  availability: string;
  lastSyncStatus: string;
  socialAccount?: { username: string };
  campaign?: { name: string };
}): SubmissionView {
  return {
    ...s,
    currentEarnings: s.currentEarnings.toString(),
    account: s.socialAccount?.username,
    campaignName: s.campaign?.name,
  };
}
