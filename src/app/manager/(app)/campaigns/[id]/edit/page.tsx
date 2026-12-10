import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CampaignForm, type CampaignFormValues } from "@/components/manager/campaign-form";
import { Notice, PageHeader } from "@/components/ui/primitives";
import { parseRequirements } from "@/server/domain/requirements";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Edit campaign" };

export default async function EditCampaign({ params }: { params: Promise<{ id: string }> }) {
  const c = await db.campaign.findUnique({ where: { id: (await params).id } });
  if (!c) notFound();
  if (c.status === "ENDED" || c.status === "CANCELLED") {
    return (
      <>
        <PageHeader title={`Edit ${c.name}`} />
        <Notice tone="warn">Ended or cancelled campaigns can no longer be edited.</Notice>
      </>
    );
  }
  const r = parseRequirements(c.requirements);
  const initial: CampaignFormValues = {
    name: c.name,
    brandName: c.brandName,
    description: c.description,
    imageUrl: c.imageUrl ?? "",
    category: c.category,
    isFeatured: c.isFeatured,
    startDate: c.startDate?.toISOString() ?? "",
    endDate: c.endDate?.toISOString() ?? "",
    cpm: c.cpm.toString(),
    totalBudget: c.totalBudget.toFixed(2),
    minimumViewsForPayout: String(c.minimumViewsForPayout),
    maximumViewsPerClip: c.maximumViewsPerClip ? String(c.maximumViewsPerClip) : "",
    maxSubmissionsPerUser: c.maxSubmissionsPerUser ? String(c.maxSubmissionsPerUser) : "",
    allowedPlatforms: c.allowedPlatforms,
    viewEligibilityMode: c.viewEligibilityMode,
    allowCrossCampaign: c.allowCrossCampaign,
    payoutProgressCopy: c.payoutProgressCopy ?? "",
    requiredContent: r.requiredContent.join("\n"),
    requiredSpeaker: r.requiredSpeaker,
    requiredHashtags: r.requiredHashtags.join(" "),
    requiredMentions: r.requiredMentions.join(" "),
    videoLength: r.videoLength,
    captionRequirements: r.captionRequirements,
    platformRequirements: r.platformRequirements,
    qualityRequirements: r.qualityRequirements,
    watermarkRules: r.watermarkRules,
    contentRules: r.contentRules.join("\n"),
    prohibitedContent: c.prohibitedContent.join("\n"),
  };
  return (
    <>
      <PageHeader title={`Edit ${c.name}`} description="All edits are audit-logged. CPM changes apply only to views that become eligible afterwards." />
      <CampaignForm initial={initial} campaignId={c.id} status={c.status} />
    </>
  );
}
