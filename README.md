# TNReady

A Chrome extension + FastAPI backend that helps Canadian tech professionals check **TN visa eligibility** against LinkedIn job postings in real time.

## What it does

1. Upload your resume PDF once — text is extracted client-side and stored locally
2. Open any LinkedIn job posting
3. Click **"Check TN Eligibility"** in the extension popup
4. Get a detailed breakdown: eligibility status, TN category match, keyword overlap, sponsorship signals, duty alignment, risk flags, and actionable next steps

## Architecture

```
TNReady/
├── backend/          # FastAPI + LangChain/Gemini analysis API
│   └── app/
│       ├── main.py       # API routes (/health, /analyze)
│       ├── chains.py     # LangChain LCEL pipeline with Gemini 2.5 Flash
│       ├── prompts.py    # TN visa rules + USMCA profession list
│       ├── schemas.py    # Pydantic request/response models
│       ├── scoring.py    # Deterministic keyword matching (Python, not LLM)
│       └── cache.py      # In-memory TTL cache
│
└── frontend/         # WXT Chrome MV3 extension (React)
    ├── entrypoints/
    │   ├── popup/        # React popup UI
    │   │   ├── App.tsx           # State orchestrator
    │   │   ├── storage.ts        # browser.storage helpers
    │   │   ├── pdf.ts            # Client-side PDF text extraction
    │   │   └── components/
    │   │       ├── Screens.tsx       # Upload, Ready, Analyzing, Error screens
    │   │       ├── ResultScreen.tsx  # Full result view with subcomponents
    │   │       └── HistoryScreen.tsx # Past analyses list
    │   ├── background.ts    # Service worker: API proxy
    │   └── content.ts       # LinkedIn JD scraper (6-layer fallback)
    └── utils/
        ├── types.ts      # Shared API contract (mirrors backend schemas)
        ├── config.ts     # API base URL
        └── helpers.ts    # LinkedIn URL parsing, cache keys, score colors
```

## How it works

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Popup UI    │────>│  Background  │────>│  FastAPI      │
│  (React)     │     │  (Service    │     │  /analyze     │
│              │<────│   Worker)    │<────│              │
└──────────────┘     └──────────────┘     └──────────────┘
       │                                         │
       v                                         v
┌──────────────┐                          ┌──────────────┐
│  Content     │                          │  Gemini 2.5  │
│  Script      │                          │  Flash (LLM) │
│  (LinkedIn   │                          │      +       │
│   Scraper)   │                          │  Python      │
└──────────────┘                          │  Scoring     │
                                          └──────────────┘
```

1. **Content script** scrapes the job description from LinkedIn using a 6-layer fallback strategy (componentkey → SDUI → testid → heading → legacy classes → density scoring)
2. **Popup** sends resume text + JD to the background service worker
3. **Background** proxies the request to the FastAPI backend with a 30s timeout
4. **Backend** checks cache → calls Gemini for structured analysis → Python computes keyword match score → returns combined result
5. **Popup** renders the eligibility verdict with detailed breakdowns

## Key design decisions

- **LLM judges eligibility; Python scores keywords** — Gemini determines TN category fit, duty alignment, and risk flags. Keyword matching is done deterministically in Python with synonym normalization and regex, not eyeballed by the LLM.
- **State survives popup close** — Analysis results are persisted to `browser.storage.local` so closing the popup mid-analysis doesn't lose progress.
- **Model fallback** — Primary model is Gemini 2.5 Flash. On 503/timeout/rate-limit, transparently retries on Gemini 2.5 Flash Lite.
- **Resume stays local** — PDF text extraction happens entirely client-side via pdf.js. The raw PDF never leaves the browser.

## Setup

### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # macOS/Linux
pip install -r requirements.txt
```

Create `backend/.env`:
```
GOOGLE_API_KEY=your_gemini_api_key
```

Start the server:
```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Load the unpacked extension from `frontend/.output/chrome-mv3-dev/` in Chrome:
1. Go to `chrome://extensions`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select the `.output/chrome-mv3-dev/` folder

## API

### `GET /health`
Returns server status and cache stats.

### `POST /analyze`
**Request:**
```json
{
  "resume_text": "...",
  "job_description": "..."
}
```

**Response:**
```json
{
  "status": "eligible | needs_work | not_eligible",
  "tn_category": "Computer Systems Analyst",
  "confidence_label": "high | medium | low",
  "degree_match": true,
  "duty_matches": [{ "text": "...", "matched": true }],
  "risk_flags": ["..."],
  "keyword_match_score": 82,
  "matched_keywords": ["Python", "AWS", ...],
  "missing_keywords": ["Terraform", ...],
  "sponsorship_status": "sponsors | does_not_sponsor | unstated",
  "visa_types_mentioned": ["H-1B", "TN"],
  "sponsorship_evidence": "We sponsor work visas..."
}
```

## Tech stack

| Layer | Technology |
|-------|-----------|
| Extension framework | WXT (Chrome MV3) |
| Popup UI | React |
| Content script | Vanilla TS |
| Backend | FastAPI + Python 3.11+ |
| AI pipeline | LangChain LCEL + Gemini 2.5 Flash |
| Caching | cachetools TTLCache (backend), browser.storage.local (frontend) |
| PDF parsing | pdfjs-dist (client-side) |

## License

MIT
