# TNReady — Agent Instructions

TNReady is a Chrome extension + FastAPI backend that helps Canadian tech professionals check **TN visa eligibility** against LinkedIn job postings.

## Monorepo layout

```
TNReady/
├── backend/     # FastAPI + LangChain/Gemini analysis API
├── frontend/    # WXT Chrome MV3 extension (React popup)
└── .cursor/
    ├── skills/          # Detailed agent skills (read when working in each area)
    └── rules/           # Auto-applied file-specific conventions
```

## Skills (read before making changes)

| Skill | Path | When to use |
|-------|------|-------------|
| Backend | `.cursor/skills/tnready-backend/SKILL.md` | Python, FastAPI, LangChain, prompts, scoring, `/analyze` |
| Frontend | `.cursor/skills/tnready-frontend/SKILL.md` | WXT, React popup, content scripts, extension messaging |

## Quick start

**Backend** (requires `GOOGLE_API_KEY` in `backend/.env`):

```bash
cd backend
python -m venv venv && venv\Scripts\activate   # Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Frontend**:

```bash
cd frontend
npm install
npm run dev
```

Load unpacked extension from `frontend/.output/chrome-mv3-dev/` in Chrome.

## End-to-end flow

1. User uploads PDF resume in popup → text extracted client-side, stored locally
2. User opens a LinkedIn job posting → clicks "Check TN Eligibility"
3. Content script scrapes job description (6-layer fallback)
4. Background worker POSTs resume + JD to `http://127.0.0.1:8000/analyze`
5. Backend: cache check → Gemini structured output → Python keyword scoring → JSON
6. Popup renders eligibility status, sponsorship, keyword match, duties, risk flags

## AI stack note

The backend uses **LangChain LCEL** with Gemini structured output (`chains.py`). It does **not** use LangGraph in application code today. LangGraph is available as a transitive dependency if multi-step agent workflows are added later.

## Cross-cutting rules

1. **Schema sync**: `backend/app/schemas.py` ↔ `frontend/utils/types.ts` — always update both
2. **LLM vs Python**: LLM judges eligibility and extracts keywords; Python computes keyword scores in `scoring.py`
3. **Minimal diffs**: This is a small codebase (~6 Python files, ~8 TS files). Match existing patterns; avoid over-abstraction
4. **No tests yet**: Add pytest for `scoring.py` and integration tests for `/analyze` when testing is requested
5. **Production**: Update `API_BASE`, `host_permissions`, and CORS together before deploying

## Key files

| Area | File | Purpose |
|------|------|---------|
| API | `backend/app/main.py` | FastAPI routes |
| AI | `backend/app/chains.py` | LangChain pipeline |
| Rules | `backend/app/prompts.py` | TN visa prompt engineering |
| Score | `backend/app/scoring.py` | Deterministic keyword matching |
| UI | `frontend/entrypoints/popup/App.tsx` | All popup screens |
| Scrape | `frontend/entrypoints/content.ts` | LinkedIn JD scraper |
| Proxy | `frontend/entrypoints/background.ts` | API fetch from service worker |
| Types | `frontend/utils/types.ts` | Shared API contract |
