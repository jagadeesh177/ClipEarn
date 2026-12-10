import { redirect } from "next/navigation";

/** Completed campaigns now live under My Campaigns → Completed; keep old links working. */
export default function CompletedCampaigns() {
  redirect("/clipper/my-campaigns?tab=completed");
}
