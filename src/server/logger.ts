type Level = "debug" | "info" | "warn" | "error";

const REDACT = /(token|secret|password|authorization|cookie|code_verifier|destination)/i;

function scrub(meta: unknown, depth = 0): unknown {
  if (depth > 4 || meta === null || typeof meta !== "object") return meta;
  if (meta instanceof Error) return { name: meta.name, message: meta.message };
  if (Array.isArray(meta)) return meta.map((m) => scrub(m, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta as Record<string, unknown>)) {
    out[k] = REDACT.test(k) ? "[redacted]" : scrub(v, depth + 1);
  }
  return out;
}

function log(level: Level, msg: string, meta?: Record<string, unknown>) {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...(meta ? (scrub(meta) as object) : {}) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else if (level !== "debug" || process.env.NODE_ENV !== "production") console.log(line);
}

/** Structured JSON logger that redacts secret-looking keys. */
export const logger = {
  debug: (m: string, meta?: Record<string, unknown>) => log("debug", m, meta),
  info: (m: string, meta?: Record<string, unknown>) => log("info", m, meta),
  warn: (m: string, meta?: Record<string, unknown>) => log("warn", m, meta),
  error: (m: string, meta?: Record<string, unknown>) => log("error", m, meta),
};
