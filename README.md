# LOOP — AI Customer-Feedback Intelligence Platform

A multi-tenant web app that ingests customer feedback, classifies and clusters it with AI, surfaces trends, and answers plain-English questions grounded in real feedback data.

Built for the Zidio Development internship (Project LOOP brief, Web Development Track).

## What it does

- Multi-tenant workspaces with 3 roles: **Admin**, **Analyst**, **Viewer**
- Feedback ingestion: manual entry, CSV bulk upload, simulated channel import
- Feedback inbox: search, filter (channel/sentiment/status/theme), pagination, status workflow (NEW → REVIEWED → ACTIONED)
- Analytics dashboard: volume over time, sentiment breakdown, top themes, stat cards
- **AI1 — Auto-classification**: every feedback item is sent to the AI model on ingest and tagged with sentiment, sentiment score, theme(s), and a feature area
- **AI2 — Theme clustering & trends**: feedback is grouped into themes with week-over-week spike detection
- **AI3 — Ask LOOP**: a grounded Q&A box — retrieves the most relevant feedback first, then asks the model to answer only from that data, with cited sources
- **AI4 — Voice-of-Customer report**: one click generates a narrative report (summary, top themes, sentiment shift, notable quotes, recommended actions) from real period data

## Tech stack

Next.js 14 (App Router) + TypeScript, Tailwind CSS, PostgreSQL + Prisma, NextAuth (Credentials), **Google Gemini API (`gemini-2.5-flash`)**, Recharts, Zod, Papaparse.

## Two documented deviations from the brief (read before grading)

**1. AI provider — Gemini instead of Claude.** The brief names the Anthropic Claude API in its suggested stack. This project uses Google's Gemini API (`gemini-2.5-flash`) instead, on a genuinely free, no-credit-card tier, which made a working AI pipeline achievable on this build's timeline and budget. All four required AI features (classification, theme clustering, grounded Q&A, and report generation) are implemented exactly per the brief's acceptance criteria — the API call itself is the only thing that changed, isolated entirely in `lib/ai.ts`. Swapping back to Claude would mean changing imports and one function body in that single file; nothing else in the app depends on the provider.

**2. Retrieval for Ask LOOP.** Rather than a hosted embeddings provider or pgvector, this project uses a lightweight **TF-IDF + cosine similarity** retrieval layer (`lib/similarity.ts`). It implements the same retrieve-then-answer (RAG) pattern — relevant feedback is found first and passed to the model as grounding context before it answers — without needing an extra API key or a vector database extension.

Both were deliberate, timeboxed trade-offs, documented here rather than hidden, so the underlying engineering (multi-tenancy, RBAC, structured AI output, grounding) can be judged on its own merits.

## Local setup

### Prerequisites
- Node.js 18+
- A free PostgreSQL database ([Neon](https://neon.tech) or [Supabase](https://supabase.com))
- A free [Gemini API key](https://aistudio.google.com/apikey) (no credit card required)

### Steps

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# then fill in DATABASE_URL, NEXTAUTH_SECRET (openssl rand -base64 32), GEMINI_API_KEY

# 3. Create database tables
npx prisma migrate dev --name init

# 4. Seed demo data (creates 1 workspace, 3 users, 120 classified feedback items)
# Takes ~13 minutes due to free-tier rate limiting (10 requests/min) — this is expected.
npm run seed

# 5. Run locally
npm run dev
# open http://localhost:3000
```

### Demo login credentials (seeded workspace: "Acme Analytics (Demo)")

| Role    | Email             | Password      |
|---------|-------------------|---------------|
| Admin   | admin@demo.loop   | Password123!  |
| Analyst | analyst@demo.loop | Password123!  |
| Viewer  | viewer@demo.loop  | Password123!  |

## Deployment (Vercel)

1. Push this repo to GitHub.
2. Import it into [Vercel](https://vercel.com).
3. Add the same 3 environment variables in Vercel's Project Settings → Environment Variables (set `NEXTAUTH_URL` to your production URL).
4. Deploy. Run `npx prisma migrate deploy` and `npm run seed` once against the production `DATABASE_URL` (can be run locally by temporarily pointing `.env` at the production database).

## Architecture

```
Browser (React Server/Client Components)
      │
      ▼
API route handlers (app/api/**)
  - session + role check (lib/session.ts, lib/auth.ts)
  - Zod validation on every input
  - every query scoped by workspaceId
      │
      ▼
Prisma ORM ──► PostgreSQL
      │
      ▼
lib/ai.ts ──► Google Gemini API (server-side only, key never sent to browser)
```

Every table that stores tenant data (`Feedback`, `Theme`, `Report`, `Embedding` via `Feedback`) carries a `workspaceId`, and every API route filters on the authenticated user's `workspaceId` — a user from one workspace can never read another workspace's rows.

## Data model

See `prisma/schema.prisma`. Core entities: `Workspace`, `User` (role: ADMIN/ANALYST/VIEWER), `Feedback`, `Theme`, `FeedbackTheme` (join table), `Embedding` (TF-IDF vector), `Report`.

## Project structure

```
app/
  (auth)/login, signup        — public auth pages
  (app)/dashboard, inbox,
        trends, ask, reports  — authenticated app pages
  api/                        — route handlers (feedback, themes, insights, reports, dashboard, auth)
components/                   — Sidebar, shared UI
lib/
  ai.ts                       — Gemini calls: classify, answer, report narrative
  similarity.ts                — TF-IDF vectorization + cosine similarity retrieval
  auth.ts, session.ts          — NextAuth config + role/workspace guards
  db.ts                        — Prisma client singleton
prisma/
  schema.prisma                — data model
  seed.ts                      — demo workspace + 120 classified feedback items
```

## Known limitations / honest notes

- AI provider is Gemini, not Claude — see deviation note above.
- Retrieval for Ask LOOP is TF-IDF based rather than true embeddings — see deviation note above.
- Gemini's free tier is rate-limited (10 requests/min), so the seed script runs with a built-in delay and bulk CSV imports of many rows will be slow.
- Report export is in-app only (no PDF export) given the time budget.
