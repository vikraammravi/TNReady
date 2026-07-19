import { SENTRY_DSN } from "./config";

let initialized = false;

/** Init once when a DSN is configured; no-op otherwise. */
export async function initSentry(context: "popup" | "background"): Promise<void> {
  if (initialized || !SENTRY_DSN) return;
  try {
    const Sentry = await import("@sentry/browser");
    Sentry.init({
      dsn: SENTRY_DSN,
      environment: import.meta.env.MODE,
      tracesSampleRate: 0,
      initialScope: { tags: { context } },
    });
    initialized = true;
  } catch {
    // Optional dependency / offline — ignore
  }
}

export function captureException(error: unknown): void {
  if (!SENTRY_DSN) return;
  void import("@sentry/browser").then((Sentry) => {
    Sentry.captureException(error);
  });
}
