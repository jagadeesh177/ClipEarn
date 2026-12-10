import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z, ZodError, type ZodType } from "zod";
import { AppError } from "./errors";
import { logger } from "./logger";
import { rateLimit } from "./rate-limit";

type Ctx<P> = { params: Promise<P> };

interface Options {
  /** Requests allowed per minute per client IP for this route. */
  rateLimit?: number;
}

/**
 * Wraps every API route handler:
 *  - CSRF: mutating requests must come from our own Origin (cookies are SameSite=Lax too).
 *  - Rate limiting per IP + route.
 *  - Maps AppError → JSON with status; Zod errors → 400; Prisma unique violations → 409;
 *    anything else → generic 500 (raw DB errors are never shown to users).
 */
export function handler<P = Record<string, string>>(
  fn: (req: NextRequest, ctx: Ctx<P>) => Promise<Response | unknown>,
  opts: Options = {},
) {
  return async (req: NextRequest, ctx: Ctx<P>): Promise<Response> => {
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) assertSameOrigin(req);
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
      await rateLimit(`${ip}:${req.method}:${req.nextUrl.pathname}`, opts.rateLimit ?? 120, 60);
      const result = await fn(req, ctx);
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true });
    } catch (e) {
      return errorResponse(e, req);
    }
  };
}

export function errorResponse(e: unknown, req?: NextRequest): Response {
  if (e instanceof AppError) {
    return NextResponse.json({ error: { code: e.code, message: e.message, details: e.details } }, { status: e.status });
  }
  if (e instanceof ZodError) {
    const first = e.issues[0];
    const msg = first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid input.";
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: msg } }, { status: 400 });
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    return NextResponse.json(
      { error: { code: "CONFLICT", message: "That record already exists." } },
      { status: 409 },
    );
  }
  // Database unreachable / waking up (serverless Postgres cold start, pool exhausted):
  // tell the user it's temporary instead of a generic failure.
  if (
    e instanceof Prisma.PrismaClientInitializationError ||
    (e instanceof Prisma.PrismaClientKnownRequestError && ["P1001", "P1002", "P1017", "P2024"].includes(e.code))
  ) {
    logger.warn("database temporarily unavailable", { path: req?.nextUrl.pathname, error: e });
    return NextResponse.json(
      { error: { code: "DB_UNAVAILABLE", message: "Our database is waking up — please try again in a few seconds." } },
      { status: 503, headers: { "Retry-After": "5" } },
    );
  }
  logger.error("unhandled api error", { path: req?.nextUrl.pathname, error: e });
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Something went wrong on our side. Please try again." } },
    { status: 500 },
  );
}

function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) throw new AppError(403, "CSRF", "Cross-site request blocked.");
  try {
    if (new URL(origin).host !== host) throw new Error();
  } catch {
    throw new AppError(403, "CSRF", "Cross-site request blocked.");
  }
}

export async function parseBody<T extends ZodType>(req: NextRequest, schema: T): Promise<z.infer<T>> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    json = {};
  }
  return schema.parse(json);
}

export function parseQuery<T extends ZodType>(req: NextRequest, schema: T): z.infer<T> {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams.entries()));
}

/** JSON-safe serialisation: Prisma Decimals become strings, Dates ISO strings. */
export function serialize<T>(value: T): unknown {
  return JSON.parse(
    JSON.stringify(value, (_k, v) => (v instanceof Prisma.Decimal ? v.toString() : typeof v === "bigint" ? v.toString() : v)),
  );
}
