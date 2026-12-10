import { ClipboardList, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { FilterBar, Pagination, SearchFilter, SelectFilter } from "@/components/filter-bar";
import { ActionButton } from "@/components/actions";
import { ReviewDialog } from "@/components/manager/review-dialog";
import { isManualPlatform } from "@/server/providers/social";
import { PlatformIcon } from "@/components/ui/platform";
import { Card, EmptyState, inputClass, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui/primitives";
import { date, num } from "@/lib/format";
import { PLATFORM_NAME, PLATFORMS, type PlatformKey } from "@/lib/labels";
import { db } from "@/server/db";
import { parseRequirements, requirementRows } from "@/server/domain/requirements";
import { listForReview } from "@/server/services/submissions";

export const metadata: Metadata = { title: "Submissions" };
const STATUSES = ["PENDING", "APPROVED", "REJECTED", "PAUSED", "REMOVED"] as const;
const PAGE = 25;

export default async function ManagerSubmissions({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = sp.status === "ALL" ? undefined : (STATUSES.find((s) => s === sp.status) ?? (sp.status === undefined ? "PENDING" : undefined));
  const platform = PLATFORMS.find((p) => p === sp.platform) as PlatformKey | undefined;
  const campaignId = sp.campaignId || undefined;
  const search = sp.search?.slice(0, 200) || undefined;
  const clipper = sp.clipper?.slice(0, 100) || undefined;
  const from = sp.from ? new Date(sp.from) : undefined;
  const to = sp.to ? new Date(`${sp.to}T23:59:59Z`) : undefined;

  const [data, campaigns] = await Promise.all([
    listForReview({ campaignId, platform, status, search, clipper, from: from && !isNaN(+from) ? from : undefined, to: to && !isNaN(+to) ? to : undefined, skip: (page - 1) * PAGE, take: PAGE }),
    db.campaign.findMany({ select: { id: true, name: true }, orderBy: { createdAt: "desc" }, take: 200 }),
  ]);

  return (
    <>
      <PageHeader title="Submissions" description="Review clips against campaign requirements. Only approved clips earn." />
      <FilterBar>
        <SearchFilter value={search} placeholder="Search clipper / URL" />
        <SelectFilter name="campaignId" label="Campaign" value={campaignId} options={campaigns.map((c) => [c.id, c.name])} />
        <SelectFilter name="platform" label="Platform" value={platform} options={PLATFORMS.map((p) => [p, PLATFORM_NAME[p]])} />
        <label className="block min-w-[140px]">
          <span className="mb-1 block text-xs text-muted">Status</span>
          <select name="status" defaultValue={sp.status ?? "PENDING"} className={inputClass}>
            <option value="ALL">All</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="block"><span className="mb-1 block text-xs text-muted">Clipper</span><input name="clipper" defaultValue={clipper} className={inputClass} /></label>
        <label className="block"><span className="mb-1 block text-xs text-muted">From</span><input type="date" name="from" defaultValue={sp.from} className={inputClass} /></label>
        <label className="block"><span className="mb-1 block text-xs text-muted">To</span><input type="date" name="to" defaultValue={sp.to} className={inputClass} /></label>
      </FilterBar>
      <Card>
        {data.items.length === 0 ? (
          <EmptyState icon={<ClipboardList size={22} />} title="No submissions match these filters" />
        ) : (
          <Table>
            <thead><tr><Th>Clipper</Th><Th>Campaign</Th><Th>Platform</Th><Th>Video</Th><Th className="text-right">Views</Th><Th>Submitted</Th><Th>Status</Th><Th>Actions</Th></tr></thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id}>
                  <Td>
                    <span className="flex items-center gap-1.5">{s.user.username}{s._count.fraudFlags > 0 && <ShieldAlert size={14} className="text-warn" aria-label="Open fraud flags" />}</span>
                    <p className="text-xs text-muted">@{s.socialAccount.username}</p>
                  </Td>
                  <Td className="max-w-[180px] truncate">{s.campaign.name}</Td>
                  <Td><PlatformIcon platform={s.platform} /></Td>
                  <Td className="max-w-[220px]"><a href={s.postUrl} target="_blank" rel="noopener noreferrer nofollow" className="block truncate text-xs text-brand hover:underline">{s.postUrl}</a></Td>
                  <Td className="tabular text-right">{num(s.currentViews)}</Td>
                  <Td className="whitespace-nowrap text-xs">{date(s.submittedAt)}</Td>
                  <Td><StatusBadge status={s.status} /></Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                    {s.status === "APPROVED" && isManualPlatform(s.platform) && (
                      <ActionButton endpoint={`/api/manager/submissions/${s.id}/views`} success="Views recorded — earnings updated" promptReason={`Current views for this clip (last recorded: ${s.currentViews.toLocaleString("en-US")}):`} reasonKey="views">
                        Record views
                      </ActionButton>
                    )}
                    <ReviewDialog
                      item={{
                        id: s.id,
                        status: s.status,
                        platform: s.platform,
                        postUrl: s.postUrl,
                        currentViews: s.currentViews,
                        submittedAt: s.submittedAt.toISOString(),
                        clipper: s.user.username,
                        account: s.socialAccount.username,
                        accountUrl: s.socialAccount.profileUrl,
                        campaign: s.campaign.name,
                        requirements: requirementRows(parseRequirements(s.campaign.requirements)),
                        prohibited: s.campaign.prohibitedContent,
                        openFlags: s._count.fraudFlags,
                        rejectionReason: s.rejectionReason,
                        rejectionNote: s.rejectionNote,
                        manualViews: isManualPlatform(s.platform),
                      }}
                    />
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE} total={data.total} params={{ status: sp.status, platform, campaignId, search, clipper, from: sp.from, to: sp.to }} />
      </Card>
    </>
  );
}
