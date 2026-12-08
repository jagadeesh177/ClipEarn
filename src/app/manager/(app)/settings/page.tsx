import type { Metadata } from "next";
import { OwnCredentialsForm, SettingsForm } from "@/components/manager/settings-form";
import { db } from "@/server/db";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui/primitives";
import { CopyButton } from "@/components/actions";
import type { Tone } from "@/lib/labels";
import { requirePageUser } from "@/server/auth/guards";
import { checkIntegrations, type CheckStatus } from "@/server/services/integration-check";
import { integrationSettingsView } from "@/server/integrations-config";
import { PlatformAppsForm } from "@/components/manager/platform-apps-form";
import { getSettings } from "@/server/services/settings";

export const metadata: Metadata = { title: "Settings" };

const TONE: Record<CheckStatus, Tone> = { ok: "ok", action_needed: "bad", not_configured: "warn", unknown: "info" };
const LABEL: Record<CheckStatus, string> = { ok: "working", action_needed: "action needed", not_configured: "not configured", unknown: "check manually" };

export default async function SettingsPage() {
  const user = await requirePageUser("/manager/login");
  const [settings, me] = await Promise.all([
    getSettings(),
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { loginEmail: true, passwordHash: true } }),
  ]);
  const integrations = await checkIntegrations();
  const apps = user.role === "ADMIN" ? integrationSettingsView() : null;
  return (
    <>
      <PageHeader title="Settings" description="Platform configuration lives in the database — nothing here is hard-coded." />
      <Card className="mb-6">
        <CardHeader
          title="Your login"
          description={me.passwordHash ? `Email login is set up for ${me.loginEmail}.` : "Set an email and password to sign in at /manager/login without Discord."}
        />
        <div className="p-5"><OwnCredentialsForm currentEmail={me.loginEmail} hasPassword={!!me.passwordHash} /></div>
      </Card>
      <Card>
        <CardHeader title="Platform settings" />
        <div className="p-5"><SettingsForm initial={settings} editable={user.role === "ADMIN"} /></div>
      </Card>
      {apps && (
        <Card className="mt-6">
          <CardHeader
            title="Platform apps"
            description="Your own Instagram and TikTok developer apps. Secrets are encrypted and never shown again. Switch a platform to Automatic once its app is approved for your testers."
          />
          <div className="p-5"><PlatformAppsForm initial={apps} /></div>
        </Card>
      )}
      <Card className="mt-6">
        <CardHeader
          title="Integrations"
          description="Checked live from the server each time this page loads. Copy each redirect URI exactly into that platform’s developer portal."
        />
        <div className="divide-y divide-border">
          {integrations.map((i) => (
            <div key={i.name} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{i.name}</p>
                <Badge tone={TONE[i.status]}>{LABEL[i.status]}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">{i.detail}</p>
              {i.redirectUri && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-subtle">Redirect URI</span>
                  <code className="break-all rounded-lg border border-border bg-bg-2 px-2 py-1 text-xs">{i.redirectUri}</code>
                  <CopyButton value={i.redirectUri} />
                </div>
              )}
              {i.status !== "ok" && i.steps && (
                <div className="mt-3 rounded-xl border border-border bg-bg-2 p-3 text-xs text-muted">
                  {i.portal && <p className="mb-2 text-fg">{i.portal}</p>}
                  <ol className="list-decimal space-y-1 pl-4">{i.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
