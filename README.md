# TradeBridge AI & MediBridge

Two working AI agents built by **GrowWWW** for the Create AI Agents Championship 2027.

| Agent | Category | What it does |
|---|---|---|
| **TradeBridge AI** | Business | From Indian factory to Dubai re-export, without losing a dirham: HS code and CEPA duty check, **Origin Optimizer**, UAE buyer search with fraud screening, export documents, and **DepositBack** (re-export deposit deadlines, missing proof of exit, refund claim packs). |
| **MediBridge · Bill-Shock Guardian** | Societal | Protects cross-border patients from surprise hospital bills: risk-adjusted estimate before travel, line-by-line bill audit against the agreed package, family approval for non-emergency extras, final reconciliation and a billing clarification letter. |

## How an agent run works

1. The user states a goal (or picks a sample task).
2. The browser sends the conversation to `/api/agent`, which runs **one model turn** with the agent's fixed system prompt and tools.
3. If the model asks for tools, the browser runs them (data lookups, calculations, PDFs) or calls `/api/search` for live web search, then sends the results back.
4. `ask_user` pauses the run for a missing detail; `request_human_approval` pauses before any outward action. Nothing is sent, submitted or paid by the agent.
5. Every step is shown on screen and saved to the audit log (`/api/log`, Netlify Blobs), downloadable as JSON.

```
Browser (agent loop, tools, PDFs, approvals)
   ├── /api/agent   Netlify Edge Function → LLM API (system prompt + tools held server-side)
   ├── /api/search  Netlify Edge Function → Tavily web search
   └── /api/log     Netlify Function     → Netlify Blobs (audit log)
```

## Safety and oversight

- Access code required for every API call (`ACCESS_CODES`).
- Human approval before sending messages, sharing documents or submitting claims.
- The agent asks the user when HS-code confidence is below 75% or inputs are missing.
- MediBridge never judges clinical need and never delays emergency care (emergency lines are "inform only").
- All sample data is labelled **SIMULATED / SYNTHETIC / VERIFY** in the interface.

## Data

- `public/data/tariffs.json` — prototype CEPA dataset (8 lines). **Verify** against official schedules.
- `public/data/deposits.json` — **simulated** Dubai import-for-re-export bills of entry; rules marked verify, with sources.
- `public/data/medibridge.json` — **synthetic** patient case, package, bills and add-on frequencies.

## Deploy on Netlify

1. Connect this repository to a Netlify site (no build command; publish directory `public`).
2. Set environment variables in **Site configuration → Environment variables**:

| Variable | Value |
|---|---|
| `ANTHROPIC_API_KEY` | LLM API key |
| `LLM_MODEL` | Model id to use |
| `TAVILY_API_KEY` | Tavily search key |
| `ACCESS_CODES` | Comma-separated access codes, e.g. `judge2027,team-anshu` |
| `PRICE_IN_PER_MTOK` | Input price per million tokens (USD), for the cost counter |
| `PRICE_OUT_PER_MTOK` | Output price per million tokens (USD) |
| `LLM_API_URL` | Optional; defaults to the provider's messages endpoint |

3. Deploy, open the site, enter an access code.

## Tests

```
npm test
```

Unit tests cover HS classification, CEPA lookup, the Origin Optimizer, buyer screening, DepositBack deadlines and claims, the MediBridge estimate and bill audit.

---
Built by GrowWWW · growwww.in · anshu@growwww.in
