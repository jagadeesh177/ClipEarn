import { z } from "zod";

/**
 * Data-driven campaign requirements (spec §13, §71). Every campaign is described
 * by this structure — there is never campaign-specific code.
 */
export const requirementsSchema = z.object({
  requiredContent: z.array(z.string().max(300)).max(20).default([]),
  requiredSpeaker: z.string().max(200).optional().default(""),
  requiredHashtags: z.array(z.string().max(60)).max(20).default([]),
  requiredMentions: z.array(z.string().max(60)).max(20).default([]),
  videoLength: z.string().max(120).optional().default(""),
  captionRequirements: z.string().max(500).optional().default(""),
  platformRequirements: z.string().max(500).optional().default(""),
  qualityRequirements: z.string().max(500).optional().default(""),
  watermarkRules: z.string().max(500).optional().default(""),
  contentRules: z.array(z.string().max(300)).max(30).default([]),
});

export type CampaignRequirements = z.infer<typeof requirementsSchema>;

export function parseRequirements(json: unknown): CampaignRequirements {
  const r = requirementsSchema.safeParse(json ?? {});
  return r.success ? r.data : requirementsSchema.parse({});
}

/** Flattens requirements into labelled rows for display. Empty sections are omitted. */
export function requirementRows(req: CampaignRequirements): { label: string; items: string[] }[] {
  const rows: { label: string; items: string[] }[] = [
    { label: "Required content", items: req.requiredContent },
    { label: "Required speaker", items: req.requiredSpeaker ? [req.requiredSpeaker] : [] },
    { label: "Required hashtags", items: req.requiredHashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)) },
    { label: "Required mentions", items: req.requiredMentions.map((m) => (m.startsWith("@") ? m : `@${m}`)) },
    { label: "Video length", items: req.videoLength ? [req.videoLength] : [] },
    { label: "Caption", items: req.captionRequirements ? [req.captionRequirements] : [] },
    { label: "Platform", items: req.platformRequirements ? [req.platformRequirements] : [] },
    { label: "Quality", items: req.qualityRequirements ? [req.qualityRequirements] : [] },
    { label: "Watermarks", items: req.watermarkRules ? [req.watermarkRules] : [] },
    { label: "Content rules", items: req.contentRules },
  ];
  return rows.filter((r) => r.items.length > 0);
}
