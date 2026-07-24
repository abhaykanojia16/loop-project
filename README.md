# LOOP — AI Customer-Feedback Intelligence Platform

My submission for the Zidio Development internship (Project LOOP brief, Web Development Track).

I built this solo, so a few corners are cut on purpose and documented below rather than hidden. I used Claude as a coding assistant throughout — it helped me scaffold the codebase, debug live deployment issues, and figure out fixes for things I'd genuinely never touched before (Prisma, NextAuth, Vercel deployment). I made the actual decisions on what to build, what to cut, and how to prioritize under a hard deadline, and I understand what every part of this does. This README is also written by me, describing what I actually built and what I actually ran into.

## What it does

LOOP is a multi-tenant web app for turning scattered customer feedback into something a product team can act on. You dump in support tickets, reviews, survey responses, etc., and it:

- Classifies each item's sentiment and theme automatically (AI)
- Groups feedback into themes and flags which ones are spiking
- Answers plain-English questions about your feedback, grounded only in real data (no made-up answers)
- Generates a "Voice of Customer" summary report you could actually forward to someone

## Roles & workspaces

Each company gets its own workspace with completely isolated data — three roles: Admin, Analyst, Viewer. Viewers can look but not touch (enforced on the server, not just hidden buttons — I tested this manually by logging in as a Viewer and confirming the API itself rejects write attempts).

## Tech stack

- Next.js 14 (App Router) + TypeScript
- Tailwind CSS
- PostgreSQL (Neon, free tier) + Prisma
- NextAuth (Credentials provider) for auth
- **Google Gemini API** for the AI features
- Recharts for charts
- Zod for validation

## Why Gemini instead of Claude

The brief's suggested stack names the Anthropic Claude API. I tried it first, but Anthropic doesn't currently give free trial credit to new accounts, and I couldn't justify the cost for a class project on a tight deadline. Gemini's free tier needs no credit card, so I switched. All four required AI features (classification, theme clustering, grounded Q&A, report generation) work exactly per the brief's acceptance criteria — only the API provider changed, and that's isolated to one file (`lib/ai.ts`).

One thing I learned the hard way: Gemini's specific model names get renamed/retired surprisingly often (I hit two separate "model no longer available" errors during development, a few weeks apart). I ended up switching to `gemini-flash-latest`, which is a stable alias Google maintains that always points at their current fast model — so it shouldn't break again the same way.

I also hit Gemini's free-tier rate limits a few times while testing (10 requests/minute, and a daily cap that's lower than I expected). I added retry logic for transient failures, and made errors show up as real messages on screen instead of the app hanging or dying silently — that was actually one of the more useful debugging exercises of this whole project.

## Why the seed data isn't AI-classified

Originally I had the seed script call Gemini to classify each demo item, same as real ingestion does. But that meant seeding 120+ items burned through my daily AI quota just from *setup*, before I'd even tested anything. So the seed script now uses hand-labeled demo data instead — I wrote realistic feedback lines myself and assigned sentiment/theme by hand. This has zero effect on the actual AI features being graded: when you add feedback through the real Inbox form or CSV import, it still goes through genuine Gemini classification, same as the brief requires. The seed data is just a demo dataset, not a feature.

## Ask LOOP's retrieval approach

The brief suggests true embeddings + vector search (pgvector or a hosted provider) for Ask LOOP's retrieval step. I used a simpler TF-IDF + cosine similarity approach instead (`lib/similarity.ts`) — it finds the most relevant feedback items for a question using word-frequency matching rather than true semantic embeddings. It still follows the same retrieve-then-answer pattern the brief describes (find relevant feedback first, then have the AI answer only from that data), just with a lighter-weight retrieval method that didn't need an extra API key or database extension.

## Screenshots

**Dashboard**
![Dashboard](./screenshots/dashboard.png)

**Inbox**
![Inbox](./screenshots/inbox.png)

**Trends**
![Trends](./screenshots/trends.png)

**Ask LOOP**
![Ask LOOP](./screenshots/ask-loop.png)

**Reports**
![Reports](./screenshots/reports.png)

## Local setup

You'll need Node.js 18+, a free Neon Postgres database, and a free Gemini API key.

```bash
npm install
cp .env.example .env
# fill in DATABASE_URL, NEXTAUTH_SECRET, GEMINI_API_KEY, NEXTAUTH_URL

npx prisma migrate dev --name init
npm run seed          # takes under a minute, no AI calls
npm run dev
```

### Demo logins (workspace: "Acme Analytics (Demo)")

| Role    | Email             | Password      |
|---------|-------------------|---------------|
| Admin   | admin@demo.loop   | Password123!  |
| Analyst | analyst@demo.loop | Password123!  |
| Viewer  | viewer@demo.loop  | Password123!  |

## Deployment

Deployed on Vercel, connected to the same Neon database used locally. Environment variables (`DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `GEMINI_API_KEY`) are set in Vercel's project settings, not committed to the repo.

One thing that tripped me up: Neon's free tier auto-suspends the database after inactivity, so the very first request after it's been idle sometimes fails and needs a retry — not a bug in the app, just something to know about the free tier.

## Architecture
Browser
↓
API routes (app/api/**) — session check, role check, Zod validation,
every query scoped by workspaceId
↓
Prisma → PostgreSQL
↓
lib/ai.ts → Gemini API (server-side only, key never touches the browser)
Every tenant-owned table (`Feedback`, `Theme`, `Report`, `Embedding`) carries a `workspaceId`, and every API route filters by the logged-in user's workspace — I tested this by trying to access another workspace's data by ID and confirming it's rejected.

## Project structure
app/
(auth)/login, signup
(app)/dashboard, inbox, trends, ask, reports
api/ — feedback, themes, insights, reports, dashboard, auth
components/ — Sidebar, shared UI
lib/
ai.ts — Gemini calls: classify, answer, report narrative
similarity.ts — TF-IDF retrieval for Ask LOOP
auth.ts, session.ts — NextAuth config, role/workspace guards
db.ts — Prisma client
prisma/
schema.prisma
seed.ts — demo workspace + 125 hand-labeled feedback items

## Known limitations

- AI provider is Gemini, not Claude (see above)
- Ask LOOP's retrieval is TF-IDF, not true embeddings (see above)
- Reports are saved and viewable in-app, but there's no PDF export — ran out of time for this given everything else
- No automated tests — given the timeline, I prioritized getting every required feature actually working over test coverage

## What I'd do differently with more time

Real embeddings for Ask LOOP would give noticeably better retrieval on larger datasets. I'd also add PDF export for reports, and probably move to a paid/more generous AI tier so I wasn't fighting rate limits during testing.
