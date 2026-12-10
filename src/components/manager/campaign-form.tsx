"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, CardHeader, Field, inputClass } from "@/components/ui/primitives";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { ELIGIBILITY_LABEL, PLATFORM_NAME, PLATFORMS, type PlatformKey } from "@/lib/labels";

export type CampaignCategoryKey = "CLIPPING" | "MUSIC" | "LOGO" | "UGC";
const CATEGORY_OPTIONS: [CampaignCategoryKey, string][] = [["CLIPPING", "Clipping"], ["MUSIC", "Music"], ["LOGO", "Logo"], ["UGC", "UGC"]];

export interface CampaignFormValues {
  name: string;
  brandName: string;
  description: string;
  imageUrl: string;
  category: CampaignCategoryKey;
  isFeatured: boolean;
  startDate: string;
  endDate: string;
  cpm: string;
  totalBudget: string;
  minimumViewsForPayout: string;
  maximumViewsPerClip: string;
  maxSubmissionsPerUser: string;
  allowedPlatforms: PlatformKey[];
  viewEligibilityMode: "FROM_SUBMISSION" | "FROM_APPROVAL" | "LIFETIME";
  allowCrossCampaign: boolean;
  payoutProgressCopy: string;
  requiredContent: string;
  requiredSpeaker: string;
  requiredHashtags: string;
  requiredMentions: string;
  videoLength: string;
  captionRequirements: string;
  platformRequirements: string;
  qualityRequirements: string;
  watermarkRules: string;
  contentRules: string;
  prohibitedContent: string;
}

export const emptyCampaign: CampaignFormValues = {
  name: "", brandName: "", description: "", imageUrl: "", category: "CLIPPING", isFeatured: false, startDate: "", endDate: "", cpm: "1.00", totalBudget: "", minimumViewsForPayout: "0",
  maximumViewsPerClip: "", maxSubmissionsPerUser: "", allowedPlatforms: ["TIKTOK", "INSTAGRAM", "YOUTUBE"], viewEligibilityMode: "FROM_SUBMISSION",
  allowCrossCampaign: true, payoutProgressCopy: "", requiredContent: "", requiredSpeaker: "", requiredHashtags: "", requiredMentions: "", videoLength: "",
  captionRequirements: "", platformRequirements: "", qualityRequirements: "", watermarkRules: "", contentRules: "", prohibitedContent: "",
};

const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const tags = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);
function isoToLocal(iso: string): string {
  if (!iso || !iso.endsWith("Z")) return iso;
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toPayload(v: CampaignFormValues) {
  return {
    name: v.name,
    brandName: v.brandName,
    description: v.description,
    imageUrl: v.imageUrl,
    category: v.category,
    isFeatured: v.isFeatured,
    startDate: toIso(v.startDate),
    endDate: toIso(v.endDate),
    cpm: v.cpm,
    totalBudget: v.totalBudget,
    minimumViewsForPayout: Number(v.minimumViewsForPayout || 0),
    maximumViewsPerClip: v.maximumViewsPerClip ? Number(v.maximumViewsPerClip) : null,
    maxSubmissionsPerUser: v.maxSubmissionsPerUser ? Number(v.maxSubmissionsPerUser) : null,
    allowedPlatforms: v.allowedPlatforms,
    viewEligibilityMode: v.viewEligibilityMode,
    allowCrossCampaign: v.allowCrossCampaign,
    payoutProgressCopy: v.payoutProgressCopy || null,
    prohibitedContent: lines(v.prohibitedContent),
    requirements: {
      requiredContent: lines(v.requiredContent),
      requiredSpeaker: v.requiredSpeaker,
      requiredHashtags: tags(v.requiredHashtags),
      requiredMentions: tags(v.requiredMentions),
      videoLength: v.videoLength,
      captionRequirements: v.captionRequirements,
      platformRequirements: v.platformRequirements,
      qualityRequirements: v.qualityRequirements,
      watermarkRules: v.watermarkRules,
      contentRules: lines(v.contentRules),
    },
  };
}

export function CampaignForm({ initial, campaignId, status }: { initial: CampaignFormValues; campaignId?: string; status?: string }) {
  const router = useRouter();
  // Dates arrive as UTC ISO strings and are edited in the manager's local timezone.
  const [v, setV] = useState(() => ({ ...initial, startDate: isoToLocal(initial.startDate), endDate: isoToLocal(initial.endDate) }));
  const [busy, setBusy] = useState<string | null>(null);
  const set = <K extends keyof CampaignFormValues>(k: K, val: CampaignFormValues[K]) => setV((p) => ({ ...p, [k]: val }));
  const text = (k: keyof CampaignFormValues) => ({ value: v[k] as string, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value as never) });

  const save = async (publish: boolean) => {
    setBusy(publish ? "publish" : "save");
    try {
      if (campaignId) {
        await api(`/api/manager/campaigns/${campaignId}`, { method: "PUT", body: { campaign: toPayload(v) } });
        if (publish && status === "DRAFT") await api(`/api/manager/campaigns/${campaignId}/status`, { body: { action: "publish" } });
        router.push(`/manager/campaigns/${campaignId}`);
      } else {
        const r = await api<{ id: string }>("/api/manager/campaigns", { body: { publish, campaign: toPayload(v) } });
        router.push(`/manager/campaigns/${r.id}`);
      }
      toast.success(publish ? "Campaign published" : campaignId ? "Changes saved" : "Draft saved");
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(null);
    }
  };

  const max = Number(v.cpm) > 0 && Number(v.totalBudget) > 0 ? Math.floor((Number(v.totalBudget) * 1000) / Number(v.cpm)) : null;
  const ta = cn(inputClass, "h-auto min-h-[84px] py-2");

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(false); }} className="space-y-6">
      <Card>
        <CardHeader title="Basics" />
        <div className="grid gap-4 p-5 md:grid-cols-2">
          <Field label="Campaign name"><input className={inputClass} required {...text("name")} /></Field>
          <Field label="Brand name"><input className={inputClass} required {...text("brandName")} /></Field>
          <div className="md:col-span-2"><Field label="Description"><textarea className={ta} required minLength={10} {...text("description")} /></Field></div>
          <Field label="Campaign image / logo URL" hint="https:// image URL (optional)"><input className={inputClass} type="url" {...text("imageUrl")} /></Field>
          <Field label="Category" hint="Clippers filter Discover by this.">
            <select className={inputClass} value={v.category} onChange={(e) => set("category", e.target.value as CampaignCategoryKey)}>
              {CATEGORY_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          <label className="flex items-center gap-2 self-end rounded-xl border border-border px-3 py-2.5 text-sm">
            <input type="checkbox" checked={v.isFeatured} onChange={(e) => set("isFeatured", e.target.checked)} />
            Feature at the top of Discover
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date"><input className={inputClass} type="datetime-local" {...text("startDate")} /></Field>
            <Field label="End date"><input className={inputClass} type="datetime-local" {...text("endDate")} /></Field>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Economics" description={campaignId ? "Changing the CPM only affects views that become eligible after the change." : undefined} />
        <div className="grid gap-4 p-5 md:grid-cols-3">
          <Field label="CPM (USD per 1,000 eligible views)"><input className={inputClass} inputMode="decimal" required pattern="\d+(\.\d{1,4})?" {...text("cpm")} /></Field>
          <Field label="Total budget (USD)" hint={max ? `Max payable views: ${max.toLocaleString("en-US")}` : undefined}><input className={inputClass} inputMode="decimal" required pattern="\d+(\.\d{1,2})?" {...text("totalBudget")} /></Field>
          <Field label="Minimum views for payout"><input className={inputClass} type="number" min={0} {...text("minimumViewsForPayout")} /></Field>
          <Field label="Maximum views per clip" hint="Blank = no cap"><input className={inputClass} type="number" min={1} {...text("maximumViewsPerClip")} /></Field>
          <Field label="Max clips per clipper" hint="Blank = unlimited"><input className={inputClass} type="number" min={1} {...text("maxSubmissionsPerUser")} /></Field>
          <Field label="View eligibility mode">
            <select className={inputClass} value={v.viewEligibilityMode} onChange={(e) => set("viewEligibilityMode", e.target.value as CampaignFormValues["viewEligibilityMode"])}>
              {Object.entries(ELIGIBILITY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </Field>
          <div className="md:col-span-3"><Field label="Payout progress copy (optional)" hint="Placeholders: {remaining} {required} {current}. Default: “{current} / {required} approved views required for payout”."><input className={inputClass} {...text("payoutProgressCopy")} /></Field></div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Platforms" />
        <div className="flex flex-wrap gap-3 p-5">
          {PLATFORMS.map((p) => (
            <label key={p} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm">
              <input type="checkbox" checked={v.allowedPlatforms.includes(p)} onChange={(e) => set("allowedPlatforms", e.target.checked ? [...v.allowedPlatforms, p] : v.allowedPlatforms.filter((x) => x !== p))} />
              {PLATFORM_NAME[p]}
            </label>
          ))}
          <label className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm">
            <input type="checkbox" checked={v.allowCrossCampaign} onChange={(e) => set("allowCrossCampaign", e.target.checked)} />
            Allow the same video in other campaigns
          </label>
        </div>
      </Card>

      <Card>
        <CardHeader title="Campaign requirements" description="Shown to clippers and to reviewers. One item per line." />
        <div className="grid gap-4 p-5 md:grid-cols-2">
          <Field label="Required content"><textarea className={ta} {...text("requiredContent")} /></Field>
          <Field label="Content rules"><textarea className={ta} {...text("contentRules")} /></Field>
          <Field label="Required speaker"><input className={inputClass} {...text("requiredSpeaker")} /></Field>
          <Field label="Video length"><input className={inputClass} placeholder="e.g. 15–60 seconds" {...text("videoLength")} /></Field>
          <Field label="Required hashtags" hint="Space or comma separated"><input className={inputClass} {...text("requiredHashtags")} /></Field>
          <Field label="Required mentions" hint="Space or comma separated"><input className={inputClass} {...text("requiredMentions")} /></Field>
          <Field label="Caption requirements"><input className={inputClass} {...text("captionRequirements")} /></Field>
          <Field label="Platform requirements"><input className={inputClass} {...text("platformRequirements")} /></Field>
          <Field label="Quality requirements"><input className={inputClass} {...text("qualityRequirements")} /></Field>
          <Field label="Watermark rules"><input className={inputClass} {...text("watermarkRules")} /></Field>
          <div className="md:col-span-2"><Field label="Prohibited content"><textarea className={ta} {...text("prohibitedContent")} /></Field></div>
        </div>
      </Card>

      <div className="flex flex-wrap gap-3">
        {(!campaignId || status === "DRAFT") && (
          <>
            <Button type="submit" variant="secondary" disabled={!!busy && busy !== "save"} loading={busy === "save"}>Save Draft</Button>
            <Button type="button" disabled={!!busy && busy !== "publish"} loading={busy === "publish"} onClick={() => save(true)}>Publish Campaign</Button>
          </>
        )}
        {campaignId && status !== "DRAFT" && <Button type="submit" loading={!!busy}>Save changes</Button>}
      </div>
    </form>
  );
}
