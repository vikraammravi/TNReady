import type { SiteAdapter } from "../types";
import {
  findHeading,
  hasJDSignal,
  scrapeGeneric,
  tryContainer,
  trySelectors,
} from "../generic";

function scrapeLinkedIn() {
  {
    const el = document.querySelector<HTMLElement>(
      '[componentkey^="JobDetails_AboutTheJob"]',
    );
    const t = tryContainer(el);
    if (t) return { text: t, layer: "L1:componentkey" };
  }

  {
    const el = document.querySelector<HTMLElement>(
      '[data-sdui-component*="aboutTheJob"]',
    );
    const t = tryContainer(el);
    if (t) return { text: t, layer: "L2:sdui" };
  }

  {
    const boxes = document.querySelectorAll<HTMLElement>(
      '[data-testid="expandable-text-box"]',
    );
    let bestSignal: HTMLElement | null = null;
    let bestSignalLen = 0;
    let bestAny: HTMLElement | null = null;
    let bestAnyLen = 0;
    for (const b of boxes) {
      const text = b.textContent ?? "";
      const len = text.length;
      if (len > bestAnyLen) {
        bestAny = b;
        bestAnyLen = len;
      }
      if (len > bestSignalLen && hasJDSignal(text)) {
        bestSignal = b;
        bestSignalLen = len;
      }
    }
    const t = tryContainer(bestSignal) || tryContainer(bestAny);
    if (t) return { text: t, layer: "L3:testid" };
  }

  {
    const heading = findHeading(
      /^\s*about (the|this) (job|role|position)\s*$/i,
    );
    if (heading) {
      const container = heading.closest("section, article, div");
      const t = tryContainer(container as HTMLElement | null);
      if (t) return { text: t, layer: "L4:heading" };
    }
  }

  const legacy = trySelectors(
    [
      ".jobs-description__content",
      ".jobs-description-content__text",
      ".jobs-description__container",
      ".jobs-box__html-content",
      ".jobs-description",
      ".jobs-details__main-content",
      "#job-details",
      "article.jobs-description__container",
      "[class*='jobs-description']",
      "[class*='job-details']",
    ],
    "L5",
  );
  if (legacy) return legacy;

  return scrapeGeneric();
}

export const linkedinAdapter: SiteAdapter = {
  id: "linkedin",
  scrape: scrapeLinkedIn,
};
