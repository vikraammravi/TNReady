# TNReady Privacy Policy

**Last updated:** 2026-07-18

TNReady helps Canadian tech professionals estimate TN visa eligibility for a job posting. This policy explains what data we process and what we do not.

## What TNReady accesses

When you click **Check TN Eligibility**, the extension reads:

1. **Resume text** you previously uploaded (extracted from your PDF in the browser; the PDF file itself never leaves your device).
2. **Job description text** from the active browser tab (the visible job posting page).

That text is sent to the TNReady analysis API so we can return an eligibility estimate.

## Where data is sent

- **TNReady backend** (hosted by us, e.g. on Render) receives resume text + job description for analysis.
- The backend calls **Groq** (LLM provider) to produce a structured analysis. Groq processes the prompt content under their own terms.

We do **not** sell your data. We do not use advertising trackers in the extension.

## What we store

| Data | Where | How long |
|------|--------|----------|
| Resume text | Your browser (`chrome.storage.local`) | Until you clear it or remove the extension |
| Recent analysis results | Your browser (`chrome.storage.local`) | Local cache (limited size); you can clear it |
| Analysis request (resume + JD) | Backend in-memory cache | About 1 hour, then discarded; not written to a database |

We do **not** create user accounts. We do **not** permanently store resumes or job descriptions on our servers.

## Permissions explained

- **storage** — save your resume text and recent results locally.
- **activeTab / scripting / host access** — read the job description from the page you are viewing when you run a check.
- **Network access to our API** — send resume + JD for analysis and receive results.

## Your choices

- Do not upload a resume you are uncomfortable sending for analysis.
- Remove the extension to delete local storage associated with it (or clear site/extension data in Chrome).
- You can stop using the product at any time.

## Contact

Questions about this policy: open an issue on the [TNReady GitHub repository](https://github.com/vikraammravi/TNReady).

## Changes

We may update this policy as the product evolves. The “Last updated” date at the top will change when we do.
