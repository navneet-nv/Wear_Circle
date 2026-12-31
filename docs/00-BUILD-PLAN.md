# WearCircle — Build Pack

An AI wardrobe assistant. You photograph the clothes, shoes and accessories you buy. Later you describe where you are going (“my friend’s brother’s wedding, evening, outdoor”), and the app picks complete outfits **only from clothes you actually own**, and explains why.

This folder is the complete plan to design, build, test and launch the website in **13 days**, in **5 stages**. It is split into small tasks that are built **one at a time**, and it gives the reason for every decision.

The app was called WearWise until 30 December 2026. Check that the domain and the trademark “WearCircle” are free before launch. The databases and the photo folder keep the first name, see section 13 of `02-ARCHITECTURE.md`.

## 1. What is in this pack

| File | What it is |
| --- | --- |
| `docs/01-PRODUCT-SPEC.md` | What we are building, for whom, MVP scope, user flows, non-goals |
| `docs/02-ARCHITECTURE.md` | Tech stack (with reasons), system diagram, repo layout, data models, API contract, AI pipeline, security, scaling, cost |
| `docs/STAGE-1-FOUNDATION.md` | Days 1–2: repo, tooling, auth, database, CI, first deploy |
| `docs/STAGE-2-WARDROBE.md` | Days 3–5: photo upload, AI tagging of each item, wardrobe UI |
| `docs/STAGE-3-RECOMMENDER.md` | Days 6–9: occasion understanding, outfit engine, explanations, feedback, evals |
| `docs/STAGE-4-POLISH-TRUST.md` | Days 10–11: UX polish, onboarding, PWA, privacy, account deletion, legal |
| `docs/STAGE-5-HARDEN-LAUNCH.md` | Days 12–13: security review, load test, monitoring, backups, domain, launch |

## 2. The 13-day timeline

| Day | Stage | Outcome at end of day |
| --- | --- | --- |
| 0 (before) | Setup | All accounts created (checklist in §4). Node 26 LTS + pnpm installed. |
| 1 | S1 Foundation | Monorepo, TypeScript, lint, tests, CI green. API + web run locally. |
| 2 | S1 Foundation | Sign-in works (Clerk). MongoDB connected. **Skeleton deployed to the internet.** |
| 3 | S2 Wardrobe | Direct photo upload to Cloudinary, item created in DB. |
| 4 | S2 Wardrobe | Background worker tags each item with AI (category, colours, formality…). |
| 5 | S2 Wardrobe | Wardrobe grid, filters, item detail, edit tags, delete. |
| 6 | S3 Recommender | Occasion parser (free text → structured occasion). |
| 7 | S3 Recommender | Candidate retrieval + outfit assembly + scoring (no LLM yet). |
| 8 | S3 Recommender | LLM re-rank + explanations, fallbacks, recommendation UI. |
| 9 | S3 Recommender | Feedback, “I wore this”, history, evaluation suite. |
| 10 | S4 Polish | Onboarding, empty states, mobile-first UI, accessibility, PWA. |
| 11 | S4 Trust | Privacy policy, terms, data export, account deletion, usage limits. |
| 12 | S5 Harden | Security review, load test, monitoring + alerts, backups. |
| 13 | S5 Launch | Custom domain, production config, smoke tests, beta users. |

**Buffer rule:** if a day slips, cut from the “stretch” list at the end of each stage file. Never cut tests, auth, data isolation, or account deletion.

## 3. How to work with this plan (read this first)

1. Work **one task at a time**. Tasks are numbered `S1.1`, `S1.2`, …
2. Start each task by reading `02-ARCHITECTURE.md` and its stage file, and write a short plan: the files to create or change, and the tests.
3. Build in small steps, with tests next to the code. A task is done when `pnpm verify` passes.
4. Read the whole diff, test by hand, then commit. Small commits = easy rollback.
5. At the end of each stage, run the **Stage exit checklist** in that stage file. Do not start the next stage until it passes.
6. Real secrets go in `.env` files (git-ignored) and in the hosting dashboards, nowhere else.
7. Each stage ends with **“Check yourself” questions**. Answer them without notes before moving on.

## 4. Day-0 checklist (accounts and tools — do this yourself)

- [ ] Node.js **26 LTS** (use `nvm` / `fnm`), `pnpm` (via `corepack enable`), Git, VS Code, Docker Desktop (optional, for local MongoDB/Redis)
- [ ] GitHub account + new **private** repo `wearcircle`
- [ ] **MongoDB Atlas** — free cluster in the **same region as the API** (Singapore `ap-southeast-1`, because Render’s nearest region to India is Singapore — DB and API must sit together or every query pays cross-region latency), database user, IP access list
- [ ] **Clerk** — new application, enable Email + Google sign-in
- [ ] **Cloudinary** — free account; note cloud name, API key, API secret
- [ ] **OpenAI platform** — API key with prepaid credit (separate from a ChatGPT plan). Set a monthly spending limit. API data is not used for training by default.
- [ ] **Render** — account (API, worker, Redis/Key Value)
- [ ] **Vercel** — account (frontend)
- [ ] **Sentry** — account, two projects: `wearcircle-web` (React) and `wearcircle-api` (Node)
- [ ] **Better Stack** or **UptimeRobot** — uptime monitor (free)
- [ ] Domain name (Cloudflare Registrar, Namecheap, or GoDaddy) — buy on Day 12 at the latest

Approximate running cost at launch: free tiers for most services, plus small paid plans for an always-on API, worker and Redis (roughly USD 15–25 per month), plus AI usage (a few cents per active user per month at the start). Check current prices on each provider’s pricing page — they change.

## 5. An honest note on “reliable like Google”

Google-level reliability is the result of thousands of engineers and many years. What you **can** have in 13 days is a product built on the same principles: managed infrastructure with replication (Atlas, Cloudinary CDN, Vercel edge), stateless servers that scale horizontally, a job queue with retries, strict validation, per-user data isolation, automated tests and CI, error tracking, uptime alerts, backups, and graceful fallbacks when the AI is slow or down. That is what this plan builds. Every stage file has a “reliability” and “scale” section.
