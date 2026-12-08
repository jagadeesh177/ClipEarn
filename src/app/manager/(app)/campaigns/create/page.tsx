import type { Metadata } from "next";
import { CampaignForm, emptyCampaign } from "@/components/manager/campaign-form";
import { PageHeader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Create campaign" };

export default function CreateCampaign() {
  return (
    <>
      <PageHeader title="Create campaign" description="Save as a draft, or publish to make it visible to clippers immediately." />
      <CampaignForm initial={emptyCampaign} />
    </>
  );
}
