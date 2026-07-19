# TNReady

A Chrome extension + FastAPI backend that helps Canadian tech professionals check **TN visa eligibility** against any company job posting in real time.

## What it does

1. Upload your resume PDF once — text is extracted client-side and stored locally
2. Open any company job posting (careers page, LinkedIn, Greenhouse, Lever, etc.)
3. Click **"Check TN Eligibility"** in the extension popup
4. Get a detailed breakdown: eligibility status, TN category match, keyword overlap, sponsorship signals, duty alignment, risk flags, and actionable next steps

## Architecture

```
TNReady/
├── backend/          # FastAPI + LangChain/Groq (Llama) analysis API
│   └── app/
│       ├── main.py       # API routes (/health, /analyze)
│       ├── config.py     # pydantic-settings (env / secrets)
│       ├── chains.py     # LangChain LCEL + Groq primary/fallback
│       ├── prompts.py    # TN visa rules + USMCA profession list
│       ├── schemas.py    # Pydantic request/response models
│       ├── scoring.py    # Deterministic keyword matching (Python)
│       └── cache.py      # In-memory TTL cache
│
└── frontend/         # WXT Chrome MV3 extension (React)
    ├── entrypoints/
    │   ├── popup/        # React popup UI
    │   ├── background.ts # Service worker: API proxy
    │   └── content/      # Multi-site + generic JD scraper
    └── utils/
        ├── sites.ts      # Known ATS helpers + scrapable-tab check
        ├── types.ts      # Shared API contract
        ├── config.ts     # API base URL (WXT_API_BASE)
        └── helpers.ts    # Cache keys, score colors
```

## How it works

1. **Content script** extracts the job description (known ATS adapters when available, otherwise a generic career-page scraper)
2. **Popup** sends resume text + JD to the background service worker
3. **Background** proxies the request to the FastAPI backend
4. **Backend** checks cache → Groq Llama structured analysis → Python keyword score → JSON result
5. **Popup** renders the eligibility verdict

## Key design decisions

- **LLM judges eligibility; Python scores keywords**
- **State survives popup close** via `browser.storage.local`
- **Model fallback** — Groq Llama 3.3 70B → Llama 3.1 8B Instant on transient failures
- **Resume stays local** — PDF parsing via pdf.js in the browser

## Setup (development)

### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate        # Windows
pip install -r requirements.txt
```

Create `backend/.env` from `.env.example` (key at [console.groq.com](https://console.groq.com/keys)):

```
GROQ_API_KEY=your_groq_api_key
```

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Load unpacked from `frontend/.output/chrome-mv3-dev/` in Chrome (`chrome://extensions` → Developer mode → Load unpacked).

## Production

### Backend (Render)

1. Create a **Python Web Service** on [Render](https://render.com) with root/dir `backend`.
2. Build: `pip install -r requirements.txt`
3. Start: `gunicorn app.main:app --worker-class uvicorn.workers.UvicornWorker --bind 0.0.0.0:$PORT --workers 1 --timeout 90`
4. Set **GROQ_API_KEY** (and optional `CORS_ORIGINS`, `SHARED_SECRET`, etc.) in env vars.
5. Health check path: `/health`.
6. After Chrome Web Store publish, set:
   ```
   CORS_ORIGINS=chrome-extension://YOUR_EXTENSION_ID
   ```

### Frontend (Chrome Web Store)

1. Set production API URL in `frontend/.env.production`:
   ```
   WXT_API_BASE=https://YOUR-SERVICE.onrender.com
   ```
2. Build + zip:
   ```bash
   cd frontend
   npm run build
   npm run zip
   ```
3. Upload the zip from `.output/` to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
4. Privacy policy URL for the listing: host [`PRIVACY.md`](PRIVACY.md) (e.g. GitHub raw/Pages) and paste that URL in the CWS form.
5. After approval, put the extension ID into backend `CORS_ORIGINS`.

## CI / release

- **CI** (`.github/workflows/ci.yml`) — on PR/`main`: ruff + pytest for backend; typecheck + build + zip for frontend.
- **Release** (`.github/workflows/release.yml`) — push a tag like `v0.1.0` to attach a Chrome extension zip to a GitHub Release (upload that zip to the Chrome Web Store manually).

```bash
cd backend
pip install -r requirements-dev.txt
pytest -q
```

Optional production env: `REDIS_URL` (shared cache), `LANGSMITH_TRACING=true` + `LANGSMITH_API_KEY` (LLM traces).

## Privacy

See [PRIVACY.md](PRIVACY.md). Resume text and job descriptions are sent to the API for analysis only; resume PDFs never leave the browser; server-side cache is short-lived (in-memory, or Redis when configured).

## API

### `GET /health`

Server status and cache stats.

### `POST /analyze`

**Request:**
```json
{
  "resume_text": "...",
  "job_description": "..."
}
```

**Response:** eligibility status, TN category, keyword scores, sponsorship signals, duty matches, risk flags (see `backend/app/schemas.py` / `frontend/utils/types.ts`).

## Tech stack

| Layer | Technology |
|-------|-----------|
| Extension | WXT (Chrome MV3) + React |
| Backend | FastAPI + gunicorn/uvicorn |
| AI | LangChain LCEL + Groq (Llama 3.3 70B / 3.1 8B) |
| Caching | cachetools TTLCache + browser.storage.local |
| PDF | pdfjs-dist (client-side) |

## License

MIT — see [LICENSE](LICENSE).
