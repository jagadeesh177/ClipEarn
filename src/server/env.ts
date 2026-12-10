import { z } from "zod";

/**
 * Server-side configuration. Only `src/server/**`, `worker/**` and `scripts/**`
 * may import this. Client components never read secrets — none of these keys
 * are prefixed with NEXT_PUBLIC_, so Next.js never inlines them into bundles.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().optional(),
  SESSION_SECRET: z.string().optional(),
  ENCRYPTION_KEY: z.string().optional(),

  DISCORD_CLIENT_ID: z.string().optional(),
  DISCORD_CLIENT_SECRET: z.string().optional(),
  DISCORD_REDIRECT_URI: z.string().optional(),

  GOOGLE_API_KEY: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().optional(),
  TIKTOK_CLIENT_KEY: z.string().optional(),
  TIKTOK_CLIENT_SECRET: z.string().optional(),
  TIKTOK_REDIRECT_URI: z.string().optional(),
  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  META_REDIRECT_URI: z.string().optional(),

  VIEW_SYNC_INTERVAL_HOURS: z.coerce.number().positive().default(8),
  SOCIAL_PROVIDER_MODE: z.enum(["live", "mock"]).default("live"),
  DEV_LOGIN_ENABLED: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  BRAND_CONTACT_EMAIL: z.string().default("clipearnbusiness@gmail.com"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    // Log only the failing keys — never values.
    const keys = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid environment configuration: ${keys}`);
  }
  if (parsed.data.NODE_ENV === "production") {
    for (const key of ["ENCRYPTION_KEY"] as const) {
      if (!parsed.data[key]) throw new Error(`${key} must be set in production`);
    }
  }
  cached = parsed.data;
  return cached;
}

export const isProduction = () => env().NODE_ENV === "production";

/** Mock social providers are only ever available outside production. */
export const mockProvidersEnabled = () => !isProduction() && env().SOCIAL_PROVIDER_MODE === "mock";

/** One-click demo logins are only ever available outside production. */
export const devLoginEnabled = () => !isProduction() && env().DEV_LOGIN_ENABLED === true;
