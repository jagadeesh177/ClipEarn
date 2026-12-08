/**
 * Typed application errors. Route handlers map these to HTTP responses with a
 * user-safe message; anything else becomes a generic 500 so raw database
 * errors never reach users.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const Errors = {
  unauthenticated: () => new AppError(401, "UNAUTHENTICATED", "Please log in to continue."),
  forbidden: (msg = "You do not have permission to do that.") => new AppError(403, "FORBIDDEN", msg),
  notFound: (what = "Resource") => new AppError(404, "NOT_FOUND", `${what} not found.`),
  validation: (msg: string, details?: Record<string, unknown>) =>
    new AppError(400, "VALIDATION_ERROR", msg, details),
  conflict: (code: string, msg: string) => new AppError(409, code, msg),
  rateLimited: () => new AppError(429, "RATE_LIMITED", "Too many requests. Please slow down and try again."),
  accountRestricted: () =>
    new AppError(403, "ACCOUNT_RESTRICTED", "Your account is suspended or banned and cannot perform this action."),
  providerUnavailable: (msg = "API connection required for this platform.") =>
    new AppError(503, "PROVIDER_UNAVAILABLE", msg),
};

/** Canonical user-facing messages (spec §58). */
export const Messages = {
  socialAlreadyClaimed: "This social account is already connected to another ClipEarn account.",
  campaignNotAccepting: "This campaign is no longer accepting submissions.",
  mustVerify: "You must verify your social account before submitting.",
  notYourVideo: "This video does not appear to belong to the connected account.",
  duplicateVideo: "This video has already been submitted.",
  budgetExhausted: "The campaign budget has been exhausted.",
  viewsUnavailable: "We could not retrieve the video's current views. We'll try again later.",
} as const;
