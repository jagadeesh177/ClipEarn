import { isMockMode } from "@/server/providers/social";

/** Shown whenever mock social providers are active, so mock numbers can't be mistaken for real data. */
export function DevBanner() {
  if (!isMockMode()) return null;
  return (
    <div className="relative z-40 bg-warn px-4 py-1.5 text-center text-xs font-semibold text-brand-fg">
      Development mode — social APIs are mocked. Views and verification results are simulated, not real platform data.
    </div>
  );
}
