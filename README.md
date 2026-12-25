# Halal stock screener

Web app that screens **NSE** and **US** (NYSE / NASDAQ / AMEX) equities for long-horizon, Shariah-compliant ownership. A name must pass an AAOIFI-style Shariah gate and fundamental quality floors before it is a candidate; a weekly Minervini trend template is the tight entry filter.

On top of that rules engine is a **weekly AI research brief** workflow: it diffs the current default shortlist against the last snapshot, then writes structured qualitative notes. The model never recalculates or overrides a pass / fail / borderline.

This is a rules engine, not a fatwa, and not investment advice.

## Architecture

- **App:** Next.js (App Router) + TypeScript + Tailwind + shadcn/ui. No account, no database.
- **Gates:** Shariah (excluded businesses + debt / cash / receivables vs same-quarter average market value), business quality (good-business floors or “not a bad business”), Minervini on weekly bars. Each rule is independently togglable in the UI.
- **Data:** Public exchange directories + Yahoo Finance. First full scan is slow, then cached under `data/cache/` (gitignored, 12-hour TTL). If a live feed fails, bundled sample snapshots keep the UI usable.
- **Charts:** TradingView deep-links (`1W` / `1M` / `3M`) and `EXCHANGE:TICKER` watchlist export. No TradingView API.
- **Weekly research:** `npm run weekly-digest` loads the latest universe (or cache), computes **newly added / dropped / borderline** vs the previous compact snapshot, and refreshes structured briefs. Briefs are JSON (`qualitativeShariahCheck`, three thesis bullets, two–three key risks) cached under `data/cache/briefs/`.
- **LLM:** Provider-agnostic `fetch` client (`openai`, `anthropic`, `gemini`, `ollama`) in `src/lib/research/llm.ts`. No extra SDKs. If `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) is set and `LLM_PROVIDER` is unset, the default model is **`gemini-3.5-flash-lite`**. Override with `GEMINI_MODEL`. Invalid JSON or a missing key falls back to a deterministic structured note (`--no-llm`).
- **New names only:** Qualitative briefs (model or fallback) are generated **only for newly added shortlist names**. Dropped and borderline names still get **New / Dropped / Borderline** badges in the UI; open a New ticker for the slide-over brief.

## Local setup

```bash
cp .env.example .env
```

Edit `.env`. The only required-looking placeholder is `GEMINI_API_KEY=your_key_here`. Leave it as a dummy (or empty) if you only want the screener and deterministic digest notes. Next.js loads `.env` for `dev` / `start`.

Other names the app reads (all optional): `LLM_PROVIDER`, `GEMINI_MODEL`, `GEMINI_BASE_URL`, `GOOGLE_API_KEY`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_BASE_URL`, `OLLAMA_BASE_URL`, `OLLAMA_HOST`, `OLLAMA_MODEL`.

```bash
npm install
```

The CLI (`npm run weekly-digest`) reads `process.env`. Export the same variables in your shell, or:

```bash
set -a && source .env && set +a
```

## Run the app

```bash
npm run dev -- --port 4317
```

Open [http://localhost:4317](http://localhost:4317).

```bash
npm run build
npm run start -- --port 4317
```

`npm test` and `npm run lint` are available.

## Weekly digest

Needs a prior scan (or the bundled snapshot in `data/samples/weekly-snapshot-prior.json`) so the first diff is meaningful.

```bash
# Deterministic notes only (no API key, or skip the model)
npm run weekly-digest -- --no-llm

# Write Markdown somewhere (path is local; data/cache/ is gitignored)
npm run weekly-digest -- --no-llm --out data/cache/weekly-digest.md

# Use whatever LLM config is in the environment (Gemini 3.5 Flash-Lite when GEMINI_API_KEY is set)
npm run weekly-digest
```

Snapshots land in `data/cache/weekly-snapshots/`. Briefs land in `data/cache/briefs/`. Neither is tracked.

## TradingView watchlist

On the results header: **Copy TV list** or **Download .txt**. In TradingView: watchlist ⋯ → **Import list** (or **Upload list…** with a comma-separated `.txt`). Add-symbol is one ticker at a time.

## Out of scope

Auth, brokerage, alerts, portfolio tracking, crypto, same-day trading, automated orders.
