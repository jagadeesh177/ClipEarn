import { Errors } from "@/server/errors";

/**
 * Discord OAuth2 (authorization code grant, scopes: identify email).
 * Secrets are only ever used server-side.
 */
const AUTHORIZE = "https://discord.com/oauth2/authorize";
const TOKEN = "https://discord.com/api/oauth2/token";
const ME = "https://discord.com/api/users/@me";

export interface DiscordIdentity {
  id: string;
  username: string;
  globalName: string | null;
  email: string | null;
  avatarUrl: string | null;
}

export function discordConfigured() {
  return !!(process.env.DISCORD_CLIENT_ID && process.env.DISCORD_CLIENT_SECRET && process.env.DISCORD_REDIRECT_URI);
}

export function discordAuthorizeUrl(state: string): string {
  if (!discordConfigured()) throw Errors.providerUnavailable("Discord login is not configured on this server.");
  const q = new URLSearchParams({
    client_id: process.env.DISCORD_CLIENT_ID!,
    redirect_uri: process.env.DISCORD_REDIRECT_URI!,
    response_type: "code",
    scope: "identify email",
    state,
    prompt: "none",
  });
  return `${AUTHORIZE}?${q.toString()}`;
}

export async function exchangeDiscordCode(code: string): Promise<DiscordIdentity> {
  const tokenRes = await fetch(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.DISCORD_CLIENT_ID!,
      client_secret: process.env.DISCORD_CLIENT_SECRET!,
      grant_type: "authorization_code",
      code,
      redirect_uri: process.env.DISCORD_REDIRECT_URI!,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!tokenRes.ok) throw Errors.validation("Discord login failed. Please try again.");
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const meRes = await fetch(ME, { headers: { Authorization: `Bearer ${access_token}` }, signal: AbortSignal.timeout(10_000) });
  if (!meRes.ok) throw Errors.validation("Could not read your Discord profile.");
  const me = (await meRes.json()) as {
    id: string;
    username: string;
    global_name?: string | null;
    email?: string | null;
    verified?: boolean;
    avatar?: string | null;
  };
  return {
    id: me.id,
    username: me.username,
    globalName: me.global_name ?? null,
    // Only keep emails Discord has verified.
    email: me.verified ? (me.email ?? null) : null,
    avatarUrl: me.avatar ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png?size=128` : null,
  };
}
