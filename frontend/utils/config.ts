/** Backend base URL. Overridden at build time via WXT_API_BASE. */
export const API_BASE =
  import.meta.env.WXT_API_BASE?.replace(/\/$/, "") || "http://127.0.0.1:8000";

/** Must match backend SHARED_SECRET when that env is set. Empty = no header. */
export const SHARED_SECRET = import.meta.env.WXT_SHARED_SECRET || "";

/** Optional Sentry DSN — leave empty to disable. */
export const SENTRY_DSN = import.meta.env.WXT_SENTRY_DSN || "";
