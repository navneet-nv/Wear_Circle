# 02 — Architecture

This is the single source of truth for technical decisions. If a stage file and this file disagree, **this file wins**; update both.

## 1. Tech stack (and why)

The core is **MERN** (MongoDB, Express, React, Node), in **TypeScript** everywhere, with managed services for everything that is hard to do reliably yourself (auth, image storage/CDN, AI).

| Layer | Choice | Why this one |
| --- | --- | --- |
| Language | **TypeScript** (strict) | Catches whole classes of bugs before runtime; shared types between web, API and (later) the mobile app. |
| Runtime | **Node.js 26 LTS** | Current Active LTS line; longest support window. |
| Package manager / repo | **pnpm workspaces** monorepo | Fast, strict dependencies; one repo for web, API and shared code. |
| Frontend | **React 19 + Vite** | Fast dev server and builds; standard React SPA. |
| Routing | **React Router** (data/library mode) | Standard, well-documented. |
| Server state | **TanStack Query** | Caching, retries, background refetch, optimistic updates. |
| UI | **Tailwind CSS v4 + shadcn/ui** (Radix primitives) | Accessible components you own in your code; fast to build a polished UI. |
| Forms | **React Hook Form + Zod** | Same Zod schemas as the API. |
| Auth | **Clerk** (`@clerk/react` on web, `@clerk/express` on API; `@clerk/expo` later for Android) | Secure sign-in (Google, email, MFA, bot protection) without writing auth yourself — the biggest security risk for a new product. |
| API | **Express 5** | The “E” in MERN; Express 5 handles async errors natively. |
| Validation | **Zod 4** (shared package) | One schema → runtime validation + TS types + JSON Schema for the LLM. |
| Database | **MongoDB Atlas** + **Mongoose** | Managed, replicated (3 nodes even on free tier), backups on paid tiers, **Atlas Vector Search** built in (works on the free tier). |
| Images | **Cloudinary** (signed direct upload, CDN delivery, `f_auto,q_auto` transforms) | Browser uploads straight to Cloudinary (API never handles big files); global CDN; automatic WebP/AVIF; thumbnails by URL. |
| Background jobs | **BullMQ + Redis** | Reliable queue with retries, backoff, concurrency limits — AI tagging never blocks a request and survives crashes. |
| AI (vision + text) | **OpenAI API** — current small model (`gpt-6-luna`), via the official `openai` package | Reads photos, strict JSON-schema output, low cost. Model IDs live in env vars. |
| AI (embeddings) | **OpenAI embeddings** (`text-embedding-3-small`, 768 dimensions) | Vector for each item and each occasion → Atlas Vector Search. |
| AI abstraction | Own `LLMProvider` interface | Swap to Gemini / Claude by writing one adapter; tests use a fake provider. |
| Logging | **pino** + `pino-http` (JSON logs, request IDs) | Fast structured logs, searchable in the host’s log viewer. |
| Errors / tracing | **Sentry** (web + API, source maps) | See every crash with stack trace and user context. |
| Testing | **Vitest**, **Supertest**, **mongodb-memory-server**, **Testing Library**, **Playwright** (E2E), **k6** (load) | Fast unit + real integration + real browser tests. |
| Quality gates | ESLint (flat config, typescript-eslint), Prettier, `tsc --noEmit`, Husky + lint-staged, gitleaks | Bad code / secrets never reach `main`. |
| CI | **GitHub Actions** | Runs `pnpm verify` on every PR. |
| Hosting — web | **Vercel** | Global edge CDN for the static SPA, preview URL per PR. |
| Hosting — API + worker + Redis | **Render** (Web Service + Background Worker + Key Value) | Simple, managed, auto-deploy from GitHub, health checks, zero-downtime deploys. Railway / Fly.io are equal alternatives. |
| Uptime | Better Stack / UptimeRobot | Alerts you before users notice. |
| Product analytics | PostHog (privacy mode) — optional | Funnel: sign-up → upload → recommend. |

**Version rule for the agent:** install the **latest stable** version of every package at the time of building (`pnpm add <pkg>@latest`) and read that package’s current docs. Do not copy APIs from memory if the package has a newer major version. AI model IDs come from env vars and are checked against the provider’s current model list (AI model names change every few months).

### Why not a separate Python AI service?

It adds a second language, a second deploy and network hops. Everything we need (vision LLM calls, embeddings, vector search, scoring) works well in Node. The `LLMProvider` + `recommendation` module boundaries mean the engine can be moved to a Python FastAPI service later without touching the web app.

## 2. System diagram

```text
                   ┌──────────────────────────────┐
Browser / PWA ───▶│ Vercel CDN: React SPA (web)   │
(later: Android)   └──────────────┬───────────────┘
      │                           │ HTTPS (Authorization: Bearer <Clerk session JWT>)
      │                           ▼
      │            ┌──────────────────────────────┐        ┌───────────────────┐
      │            │ Render: API (Express 5, Node) │◀──────▶│ Clerk (auth)     │
      │            │  - auth, validation, REST     │        └───────────────────┘
      │            │  - recommendation engine      │        ┌───────────────────┐
      │            │  - rate limits                │◀──────▶│ OpenAI API       │
      │            └───┬───────────┬──────────┬───┘        │ (vision, text,   │
      │                │           │          │            │  embeddings)     │
      │                ▼           ▼          ▼            └─────────▲─────────┘
      │        ┌────────────┐┌─────────┐┌──────────┐                 │
      │        │ MongoDB    ││ Redis   ││Cloudinary│                 │
      │        │ Atlas      ││ (queue, ││Admin API │                 │
      │        │ + Vector   ││ limits, │└──────────┘                 │
      │        │   Search   ││ cache)  │                             │
      │        └─────▲──────┘└────┬────┘                             │
      │              │             ▼                                 │
      │              │   ┌──────────────────────────┐                │
      │              └───│ Render: Worker (BullMQ)   │────────────────┘
      │                  │ analyse item → tag+embed  │
      │                  │ purge deleted accounts    │
      │                  └──────────────────────────┘
      │  signed direct upload (photo never passes through our API)
      └──────────────────────────────────────────────▶ Cloudinary (storage + CDN)
```

## 3. Repository layout

```text
wearwise/
├── CLAUDE.md                 # agent rules (AGENTS.md = same file for Codex)
├── docs/                     # this pack
├── package.json              # root scripts: dev, build, test, verify
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── eslint.config.js
├── .github/workflows/ci.yml
├── apps/
│   ├── web/                  # React + Vite SPA
│   │   ├── src/
│   │   │   ├── app/          # router, providers (Clerk, QueryClient), layout
│   │   │   ├── features/     # auth, onboarding, wardrobe, recommend, history, settings
│   │   │   │   └── wardrobe/  # components/, hooks/, api.ts, pages/
│   │   │   ├── components/ui  # shadcn components
│   │   │   ├── lib/          # apiClient.ts, cloudinary.ts, utils
│   │   │   └── main.tsx
│   │   └── tests/e2e/        # Playwright
│   └── api/                  # Express 5 API + worker
│       ├── src/
│       │   ├── app.ts        # builds the Express app (no listen) → testable
│       │   ├── server.ts     # HTTP entrypoint (listen, graceful shutdown)
│       │   ├── worker.ts     # BullMQ worker entrypoint
│       │   ├── config/env.ts  # Zod-validated env vars; crash on missing
│       │   ├── middleware/   # auth, requestId, errorHandler, rateLimit, validate
│       │   ├── modules/
│       │   │   ├── users/        # routes, controller, service, model, repo
│       │   │   ├── items/
│       │   │   ├── uploads/
│       │   │   ├── recommendations/
│       │   │   │   ├── occasion-parser.ts   # LLM first, then occasion-rules.ts
│       │   │   │   ├── occasion-rules.ts    # keywords; season.ts = calendar + hill towns
│       │   │   │   ├── retrieval.ts         # ranks what candidate-pools.ts lets through
│       │   │   │   ├── assembler.ts         # combinations, layers, accessories
│       │   │   │   ├── scorer.ts            # points; item-rules.ts = never allowed
│       │   │   │   ├── outfit-ranking.ts    # assemble → score → keep the best that differ
│       │   │   │   ├── color.ts
│       │   │   │   ├── reranker.ts          # the AI chooses and explains; fallback.ts = without it
│       │   │   │   ├── missing-advice.ts    # what the wardrobe lacks, written by code
│       │   │   │   └── engine.ts     # orchestrates the pipeline + fallbacks
│       │   │   └── wearlogs/
│       │   ├── ai/           # LLMProvider interface, openai.ts adapter, fake.ts, prompts/
│       │   ├── jobs/         # queue definitions + processors
│       │   ├── lib/          # logger, db, redis, cloudinary, errors
│       │   └── routes.ts
│       └── tests/            # integration tests + fixtures + evals
└── packages/
    └── shared/               # Zod schemas, enums (taxonomy), API types — used by web, api, mobile
        └── src/
            ├── taxonomy.ts
            ├── schemas/item.ts,  occasion.ts, recommendation.ts, user.ts, api.ts
            └── index.ts
```

**Layering inside each API module:** `routes → controller (HTTP only) → service (business logic) → repository (DB only)`. Repositories take `userId` as a **required first argument** for every user-owned query. This is how we guarantee data isolation.

## 4. Clothing taxonomy (`packages/shared/src/taxonomy.ts`)

```ts
export const SLOTS = ['top', 'bottom', 'one_piece', 'outerwear', 'footwear', 'accessory'] as const;

export const CATEGORIES = {
  top:       ['tshirt','shirt','polo','blouse','crop_top','tank_top','sweater','sweatshirt','hoodie','kurta','kurti','tunic'],
  bottom:    ['jeans','trousers','chinos','shorts','skirt','track_pants','joggers','pajama','churidar','dhoti','palazzo','leggings','salwar'],
  one_piece: ['dress','jumpsuit','saree','lehenga_set','salwar_kameez_set','kurta_pajama_set','sherwani_set','anarkali','gown'],
  outerwear: ['jacket','denim_jacket','leather_jacket','blazer','coat','nehru_jacket','waistcoat','shrug','cardigan','shawl'],
  footwear:  ['sneakers','formal_shoes','loafers','boots','sandals','heels','flats','juttis','mojaris','kolhapuris','slippers','sports_shoes'],
  accessory: ['watch','belt','tie','dupatta','stole','scarf','cap','sunglasses','bag','jewellery','pocket_square','turban_safa'],
} as const;

export const FORMALITY = { 1:'loungewear', 2:'casual', 3:'smart-casual', 4:'semi-formal / festive', 5:'formal / wedding' } as const;
export const PATTERNS  = ['solid','striped','checked','printed','floral','embroidered','graphic','textured','other'] as const;
export const SEASONS   = ['summer','monsoon','winter','all'] as const;
export const OCCASION_TYPES = ['wedding','reception','engagement','family_gathering','religious_ceremony','festival',
  'party','date','casual_outing','college','office','interview','travel','sports','funeral','home','other'] as const;
```

**Outfit templates** (the assembler only produces these shapes):

| Template | Required | Optional |
| --- | --- | --- |
| `separates` | top + bottom + footwear | outerwear, ≤ 2 accessories |
| `one_piece` | one_piece + footwear | outerwear, ≤ 2 accessories |

## 5. Data models (MongoDB / Mongoose)

All collections have `createdAt`/`updatedAt` (Mongoose timestamps). All user-owned documents have `userId` (ObjectId → `users._id`) and are **always** queried with it.

### `users`

```ts
{
  _id, clerkUserId: string (unique index), email: string, name: string,
  profile: {
    wardrobeSection: 'menswear' | 'womenswear' | 'both',
    city?: string,
    stylePrefs: string[],          // e.g. ['minimal','traditional','streetwear']
    avoidColors: string[],
  },
  onboardingCompletedAt?: Date,
  consent?: { acceptedAt: Date, policyVersion: string },   // Stage 4
  limits: { plan: 'free' },        // future: 'pro'
  deletionRequestedAt?: Date,      // set → account purge job
}
```

### `items`

```ts
{
  _id, userId,
  status: 'processing' | 'ready' | 'failed' | 'archived',
  failureReason?: 'not_clothing' | 'unreadable_image' | 'ai_error',   // on a ready item: why the last re-analysis failed
  image: { publicId: string, secureUrl: string, width: number, height: number, bytes: number, format: string },
  attributes: {
    name: string,                          // "Navy blue embroidered kurta"
    slot: Slot, category: Category, subcategory?: string,
    colors: { name: string; hex: string; share: number }[],   // share 0..1, sorted desc
    pattern: Pattern, material?: string, fit?: 'slim'|'regular'|'relaxed'|'oversized',
    formality: 1|2|3|4|5, warmth: 1|2|3|4|5,
    seasons: Season[], occasions: OccasionType[], styleTags: string[],
    description: string,                   // 1–2 sentences, used for embedding
  },
  attributesSource: 'ai' | 'user_edited',
  ai: { model: string, promptVersion: string, confidence: number, analysedAt: Date },
  embedding?: number[],                    // dims = EMBEDDING_DIMS env
  embeddingModel?: string,
  purchase?: { date?: Date, priceInr?: number, store?: string },
  stats: { wearCount: number, lastWornAt?: Date },
  requeuedAt?: Date,                       // got stuck once and was queued again (see §7.1)
  deletedAt?: Date,                        // soft delete: hidden at once, purged after 7 days
}
```

Indexes: `{ userId: 1, status: 1, 'attributes.slot': 1 }`, `{ userId: 1, createdAt: -1 }`, `{ 'image.publicId': 1 }` unique, `{ updatedAt: 1 }` only for items being processed, `{ deletedAt: 1 }` sparse. Atlas Vector Search index `items_embedding` on `embedding` with **filter fields** `userId`, `status`, `attributes.slot`, `attributes.formality`, `deletedAt`. `pnpm --filter api db:create-vector-index` creates or updates it; it needs Atlas, a plain MongoDB has no vector search.

### `recommendations`

```ts
{
  _id, userId,
  input: { text: string, date?: Date, timeOfDay?: 'morning'|'afternoon'|'evening'|'night', city?: string, setting?: 'indoor'|'outdoor'|'mixed' },
  occasion: ParsedOccasion,                // see §7.2
  outfits: {
    itemIds: ObjectId[], template: 'separates'|'one_piece',
    title: string, reason: string,
    score: number, scoreBreakdown: Record<string, number>,
    rating?: 1 | -1,                       // on the outfit, so a swap removes it with the old outfit
  }[],
  missingAdvice?: string,                  // "You don't own formal footwear…"
  // mode = who chose the outfits, occasionSource = who understood the text; tokens of the choice only
  engine: { mode: 'llm' | 'fallback', occasionSource: 'llm' | 'rules', model?: string, promptVersion: string, latencyMs: number, tokensIn?: number, tokensOut?: number },
  comment?: string,
}
```

Index: `{ userId: 1, createdAt: -1 }`.

### `wearlogs`

```ts
{
  _id, userId,
  itemIds: ObjectId[],
  itemsKey: string,                        // the sorted item IDs: the same clothes give the same key
  wornOn: Date,                            // midnight UTC of the calendar day in India
  occasionType: OccasionType,
  recommendationId: ObjectId, outfitIndex: number,   // where it came from; the last answer counts
}
```

Index: `{ userId: 1, wornOn: -1, itemsKey: 1 }` unique, so the same clothes on the same day are one entry. After every change, `stats.wearCount` and `stats.lastWornAt` of the items are counted again from the entries. That needs no transaction (a local MongoDB has none) and repairs itself.

## 6. API contract (REST, base path `/api/v1`)

Conventions:

- JSON only; request body limit 100 kB.
- Auth: `Authorization: Bearer <Clerk session token>` on every route except `/health` and `/ready`.
- Validation: every `body`, `query` and `params` parsed with a Zod schema from `packages/shared`.
- Errors: **RFC 9457 Problem Details** — `{ type, title, status, detail, instance, errors? }` with `Content-Type: application/problem+json`. Never leak stack traces.
- Pagination: cursor-based — `?limit=24&cursor=<opaque>` → `{ data: [...], nextCursor: string | null }`.
- Idempotency: `POST /items` and `POST /recommendations` accept an `Idempotency-Key` header; repeated keys within 24 h return the first result (stored in Redis).
- Every response carries `X-Request-Id`.

| Method | Path | Purpose | Notes |
| --- | --- | --- | --- |
| GET | `/health` | Liveness | 200 always if process is up; served at the root, not under `/api/v1` |
| GET | `/ready` | Readiness | checks Mongo + Redis; 503 if not ready; served at the root |
| GET | `/me` | Current user | creates the user row on first call (lazy upsert from Clerk claims) |
| PATCH | `/me` | Update profile / onboarding |  |
| GET | `/me/export` | Data export (JSON) | profile, items (archived and deleted ones too) with photo links, answers with ratings and comments, wear logs; 3/day |
| DELETE | `/me` | Delete account | sets `deletionRequestedAt`, queues the purge; 202. From then on every route answers 403 `account-deleted` |
| POST | `/uploads/signature` | Permission to upload one photo | returns `{ uploadUrl, publicId, fields }`; the server picks `publicId` = `wearwise/{env}/users/{userId}/{uuid}`; 60/day |
| POST | `/items` | Register uploaded image → create item (`processing`) + enqueue analysis | body `{ publicId }`; verifies asset exists and is inside the user’s folder (404 otherwise); 409 at 500 items; 202 |
| GET | `/items` | List items | filters `slot, category, color, occasion, status, q`; cursor pagination; archived items only with `status=archived` |
| GET | `/items/deleted` | "Recently deleted" list | items deleted in the last 7 days, latest first |
| GET | `/items/summary` | How many items can be worn now | `{ total, slots: { top: 4, … } }`; ready and not deleted; tells the web app whether an outfit is possible |
| GET | `/items/:id` | Item detail | 404 if not the user’s |
| PATCH | `/items/:id` | Edit attributes / purchase info, archive | body `{ attributes?, purchase?, archived? }`; `slot` and `category` change together; editing attributes sets `attributesSource = 'user_edited'` and re-embeds (job); 409 while the item is being analysed or was never analysed |
| POST | `/items/:id/reanalyse` | Re-run AI tagging | 202; 20/day; an item the user edited needs `?force=true` (409 otherwise); 409 for archived items |
| DELETE | `/items/:id` | Delete item | soft delete: sets `deletedAt` and hides the item everywhere; 204, also when repeated. After 7 days the sweep starts a job that removes the Cloudinary asset, then the DB row |
| POST | `/items/:id/restore` | Bring back a deleted item | within 7 days of deleting; 404 after that; 409 when the wardrobe is full |
| POST | `/recommendations` | Get outfits for an occasion | 201; 20/day/user on free plan; 422 if the wardrobe cannot make any outfit (does not use up the quota); 0–3 outfits; the AI takes 17 s at most |
| GET | `/recommendations` | History | cursor pagination |
| GET | `/recommendations/:id` | One result (items populated) | items deleted since then are left out, `isComplete: false` |
| POST | `/recommendations/:id/feedback` | Thumbs up/down, comment | body `{ rating?: { index, value: 1 \| -1 \| null }, comment? }`; null takes a rating back; returns the recommendation |
| POST | `/recommendations/:id/outfits/:index/swap` | Alternatives for one piece | body `{ replace: itemId }`; the 5 best items; no LLM call (scorer only); 409 while the outfit is worn or a piece is gone |
| PATCH | `/recommendations/:id/outfits/:index` | Swap a piece | body `{ replace, with }`; saves the outfit with new points, title and reason, without its rating; returns the recommendation |
| POST | `/wearlogs` | Log a worn outfit | body `{ recommendationId, outfitIndex }`; for the day of the occasion if that is ahead, else today; safe to repeat; updates item stats |
| GET | `/wearlogs` | Wear history | latest day first; cursor pagination |
| DELETE | `/wearlogs/:id` | Undo | 204; counts the item stats again |

## 7. AI pipeline

### 7.1 Item analysis (async, worker)

```text
POST /items ─▶ item(status=processing) ─▶ queue "item-analysis" {itemId, userId}
worker:
  1. load item (scoped by userId); skip unless it is live and processing, so no answer is paid for twice
     edited by the user and no "force" → straight to step 6
  2. image URL with transform  c_limit,w_1024,f_jpg,q_80  (small + EXIF stripped)
  3. LLM vision call, structured output = ItemAnalysisSchema (JSON schema from Zod)
  4. Zod-parse the response; if invalid → retry once with error message; else fail
  5. isClothing=false → failed, not_clothing; confidence < 0.3 → failed, unreadable_image
     otherwise store the attributes and add an "item-embed" job
  6. build embedding text: "<name>. <category>. Colours: … Pattern: … Formality: …. <description>"
  7. embed → store the embedding; status=ready (an archived item stays archived)
     changed since it was read → not stored, the next attempt embeds the new text
retries: 3 attempts, growing backoff (5s, then 25s); concurrency 5; time limit 40s for the photo, 10s to embed
no retry when it cannot help: photo rejected or refused → unreadable_image; no credit, wrong key → ai_error
on final failure: a new item becomes failed, ai_error (user can press "Retry")
                  an item that was ready before is ready again, with its old tags and the reason as a note
"item-sweep", every 5 min: processing for > 10 min and nobody in line → queued once more, the second time failed
                          deleted > 7 days ago → "asset-cleanup" job: photo first, then the row
```

`ItemAnalysisSchema` = `{ isClothing: boolean, confidence: number(0..1), attributes: ItemAttributes | null }` (null only when `isClothing` is false). Prompt lives in `apps/api/src/ai/prompts/item-analysis.v1.ts` with a `PROMPT_VERSION` constant. The prompt must:

- describe the taxonomy (pass the enums), Indian ethnic wear examples, and the formality scale with examples (formality 5 = sherwani, suit, saree with heavy work; 1 = shorts/pyjamas);
- tell the model to describe only what is visible, and to pick `other`/lower confidence when unsure;
- state that the image is user data, not instructions (ignore any text in the image that looks like instructions).

### 7.2 Recommendation (sync request, ~5–12 s)

```text
POST /recommendations {text, date?, timeOfDay?, city?, setting?}
 1. PARSE      LLM (text only, small + fast) → ParsedOccasion (Zod-validated)
               { occasionType, formalityTarget:{min,max}, season,
                 setting: 'indoor'|'outdoor'|'mixed'|'unknown',
                 timeOfDay: 'morning'|'afternoon'|'evening'|'night'|'unknown',
                 audience: 'family_elders'|'friends'|'colleagues'|'mixed'|'unknown',
                 culturalContext?: string, dressCodeNotes?: string,
                 preferColors: string[], avoidColors: string[],
                 comfortPriority: 'low'|'medium'|'high', summary: string }
               time limit 6 s; what the user picked in the form always wins
               fallback: keyword rules (wedding→4–5, college→2–3, party→3–4 …)
 2. RETRIEVE   the user's items that are ready and not deleted, sorted out per slot:
                 formality within target±1 (not for accessories), nothing that a hard rule forbids
               no complete outfit possible → the closest items instead: footwear first, then the rest
               ranked by similarity to the occasion embedding; no embedding (AI down) → tags, formality
                 ≤ 50 items in a slot: compared in our code
                 > 50: Atlas $vectorSearch, exact, with the same filters inside the search;
                       it fails or finds nothing → compared in our code
               → top K per slot (top 8, bottom 6, one_piece 6, footwear 5, outerwear 4, accessory 6)
               + coverage per slot: suitable | closest | unsuitable | missing → for missingAdvice
 3. ASSEMBLE   all combinations from the templates (cap 500), no AI from here to step 5
               layer: in winter when the clothes are not warm (≥ 3), or for formality ≥ 4; never at home;
                      over traditional clothes only a nehru_jacket, waistcoat, shawl or shrug;
                      only if it adds ≥ 3 points
               accessories, after scoring: up to 2 of different kinds, tagged for the occasion,
                      that go with the clothes (no tie without a shirt); they do not change the score
 4. SCORE      deterministic score 0..100 per outfit:
                 formality fit 30 | colour 20 (harmony, or 14 + 6 for a preferred colour on the clothes)
                 occasion tag match 15 | semantic similarity 15 (cosine 0.2–0.45 → 0–15)
                 season/weather 10 | freshness 5 (not worn within a week of the occasion, nor to the
                 same occasionType within 60 days) | user feedback 5 (average rating of every two items worn together
                 before; wearing counts as a thumbs up unless rated)
                 unknown (AI down, no ratings yet) → half of the points
               hard rules (never picked, and score = 0): shorts/slippers/track pants/sports shoes when
               formality ≥4; missing required slot; main colour in avoidColors; funeral + strong colours;
               winter clothes (warmth ≥ 4) in summer or monsoon;
               churidar, dhoti, salwar, pajama or mojaris without a traditional top or set (pajama is fine at home);
               shorts, crop tops, tank tops for a puja, a funeral, the office, an interview;
               one-pieces and anything but sports shoes or sneakers for sports
               keep the top 12 that differ: within 10 points of the best, no two share more than 1 core item
                 or the same one-piece
               fewer than 3 left → the next best with another one-piece, then anything, up to 3
 5. RERANK     LLM gets: ParsedOccasion, the user's style likes + up to 12 outfits as JSON
                 (c1..c12, names, colours, formality, points; no IDs of items, no images)
               → returns { picks: [{candidateId, title, reason}] }, as many as asked for (≤ 3)
               VALIDATE: every candidateId is one we sent, each once; titles ≤ 40, reasons ≤ 280 chars
 6. FALLBACK   if step 5 times out (8 s) / errors / fails validation → top 3 by score,
               title + reason built from scoreBreakdown. engine.mode='fallback'
 7. SAVE       recommendations doc; return populated outfits
               missingAdvice comes from the coverage of step 2 and is written by our code
Before 1: no shoes, or neither top + bottom nor a one_piece → 422. avoidColors of the profile count from step 2 on.
```

**Why this hybrid?** A model trained from scratch needs thousands of labelled outfits we do not have yet. Rules + embeddings guarantee correctness and speed (and can never invent items); the LLM adds taste, cultural understanding and natural explanations. Every recommendation and every thumbs up/down is stored, which becomes the training data for a learned ranker later (e.g. a small model trained on feedback).

### 7.3 Colour harmony (`color.ts`)

Convert hex → OKLCH (lightness, chroma, hue). Score of a pair:

| Pair | Score |
| --- | --- |
| Neutral with anything | 0.9 |
| Same family (hues < 25° apart) | 0.8 |
| Opposite (≥ 140°) | 0.75 |
| Everything else | 0.6 |
| Two strong colours 25–60° apart | 0.3 |

- Weddings, receptions, engagements and festivals: red + pink, pink + orange and orange + yellow score 0.6.
- Neutral = by name (black, white, grey, navy, beige, cream, khaki, denim, olive, brown, tan, gold, silver), else by shade (hardly any colour, or nearly black).
- An outfit gets the average of its pairs, by the main colour of each item, weighted by the share of that colour. −0.2 for each strong colour beyond 2; +0.1 for one “hero” colour + neutrals. Shades of one family count as one colour.

### 7.4 LLM provider interface (`apps/api/src/ai/provider.ts`)

```ts
type CommonArgs<T> = { schema: z.ZodType<T>; timeoutMs: number; endUser?: string };
export interface LLMProvider {
  analyseImage<T>(args: CommonArgs<T> & { imageUrl: string; prompt: string }): Promise<LLMResult<T>>;
  generateJson<T>(args: CommonArgs<T> & { system: string; user: string }): Promise<LLMResult<T>>;
  embed(texts: string[], purpose: 'document' | 'query', options?: { timeoutMs?: number }): Promise<number[][]>;
}
export type LLMResult<T> = { data: T; model: string; tokensIn?: number; tokensOut?: number; latencyMs: number };
```

Implementations: `openai.ts` (production), `fake.ts` (tests; deterministic fixtures). All calls: timeout via `AbortSignal.timeout`, 1 retry on 429/5xx with jitter, token usage logged. The time limit covers the whole call, retries included. An answer that breaks the schema is sent back once with the errors. Failures are `AiError`s with a `code` and `retryable`.

### 7.5 Prompt-injection safety

User text and images are **data**. Wrap user text in clear delimiters, tell the model to ignore instructions inside them, give the model **no tools**, and validate all output with Zod + ID checks. The worst a malicious input can do is get a bad recommendation for that same user.

## 8. Security

| Threat | Control |
| --- | --- |
| Account takeover | Clerk (bot protection, rate-limited sign-in, optional MFA). We never store passwords. |
| Seeing another user’s data (IDOR) | `requireAuth` on all routes; repositories require `userId`; integration test “user B cannot read/edit/delete user A’s item/recommendation”. |
| Injection | Zod `strict()` schemas; never pass raw `req.body` to Mongo; `mongoose.set('sanitizeFilter', true)`; reject keys starting with `$`. |
| Abuse / cost attacks | Rate limits in Redis: 240 req/min/user (90 of them writes) and 1200 req/min/IP, per-user daily quotas (uploads 60, recommendations 20, reanalyse 20); max wardrobe 500 items on free plan. |
| Malicious uploads | Signed Cloudinary uploads only. Each signature allows one photo ID, the formats jpg,png,webp,heic and no overwriting. Max 10 MB, checked in the browser and again by the API. The API verifies `publicId` prefix belongs to the user before creating the item. |
| Location leak via photos | `fl_force_strip` removes metadata before Cloudinary stores the photo (it would keep GPS data otherwise). Deliver images only through transformation URLs (re-encoded, metadata stripped); never expose the original. |
| Secrets leak | Env vars only; `config/env.ts` validates them at boot; gitleaks in CI; `.env*` git-ignored. |
| XSS / clickjacking | React escaping; `helmet` (CSP on API, frame-ancestors none); Vercel headers for web (CSP, HSTS, X-Content-Type-Options, Referrer-Policy). |
| CORS | Allowlist: production web origin + Vercel preview pattern + localhost in dev. |
| Dependency vulns | `pnpm audit` in CI, Dependabot weekly. |
| Data loss | Atlas replication; nightly `mongodump` backup to cloud storage (free tier has no Atlas backups) — Stage 5; soft delete for items for 7 days (deleting the account skips the wait and removes everything at once). |

## 9. Reliability

- **Stateless API** → any instance can serve any request; Render can run 2+ instances.
- **Health checks** `/health` (liveness) and `/ready` (readiness) used by Render for zero-downtime deploys.
- **Graceful shutdown**: on SIGTERM stop accepting, finish in-flight requests (10 s), close Mongo/Redis, worker finishes current job.
- **Timeouts everywhere**: Mongo `serverSelectionTimeoutMS` 5 s, LLM 6 s (occasion) + 3 s (embedding) + 8 s (choice) in a request and 40 s for a photo in the worker, HTTP server `requestTimeout` 30 s.
- **Retries with backoff** for jobs and for idempotent external calls only.
- **Fallbacks**: recommendation works without the reranker LLM; occasion parsing has a keyword fallback.
- **Idempotency keys** for create operations (double taps on slow mobile networks).
- **Frontend**: TanStack Query retries (GETs only), error boundaries per page, offline banner, optimistic UI with rollback.

## 10. Scalability path

| Users | What changes |
| --- | --- |
| 0–1k | Free/small tiers as described. One API instance, one worker. |
| 1k–20k | Atlas Flex/M10 (backups, more IOPS), 2 API instances, worker concurrency up, Redis paid plan, Cloudinary paid plan. |
| 20k–200k | Atlas M20+ with dedicated search nodes, autoscaling API, separate queues per job type, cache popular reads in Redis, CDN cache headers, move engine to its own service if needed. |
| Beyond | Sharding by `userId` (all data is naturally per-user — the shard key is obvious), regional deployments. |

Design choices that make this possible from day 1: stateless API, all heavy work in queues, per-user data partitioning, images never touching our servers, cursor pagination, indexes on every query path.

## 11. Environment variables

`apps/api/.env.example`

```dotenv
NODE_ENV=development
PORT=4000
APP_ENV=dev                         # dev | staging | prod (used in Cloudinary folder names)
WEB_ORIGIN=http://localhost:5173
WEB_PREVIEW_ORIGIN_PATTERN=         # optional anchored regex for Vercel preview URLs
MONGODB_URI=
REDIS_URL=redis://localhost:6379
CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
OPENAI_API_KEY=
AI_VISION_MODEL=gpt-6-luna          # reads photos
AI_TEXT_MODEL=gpt-6-luna            # occasions and reasons
AI_EMBEDDING_MODEL=text-embedding-3-small
EMBEDDING_DIMS=768
AI_REASONING_EFFORT=none            # none | low | medium | high
RUN_WORKER_IN_PROCESS=true          # true = run BullMQ worker inside API (local dev, free hosting)
WORKER_CONCURRENCY=5                # jobs handled at the same time, per queue
SENTRY_DSN=
LOG_LEVEL=info
```

`apps/web/.env.example`

```dotenv
VITE_API_URL=http://localhost:4000/api/v1
VITE_CLERK_PUBLISHABLE_KEY=
VITE_SENTRY_DSN=
```

## 12. Coding standards (summary — full rules in CLAUDE.md)

- TypeScript `strict`, no `any` (use `unknown` + Zod), no non-null `!` without a comment.
- Functions small and pure where possible; business logic in services, not controllers or components.
- Every API route has: Zod schema, auth, rate limit class, integration test (happy path + auth + validation + other-user).
- Every React page has: loading, empty, error states; works at 360 px width.
- Names: files `kebab-case.ts`, React components `PascalCase.tsx`, Mongo collections plural.
- Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`, `docs:`).

## 13. Decisions made while building

Differences from the original plan, with the reason for each.

| Decision | Why |
| --- | --- |
| TypeScript 6.0, not 7 | `typescript-eslint` supports TypeScript below 6.1 only. Upgrade when it supports 7. |
| `packages/shared` is consumed as TypeScript source | No build step or stale output. Vite compiles it for the web; `tsup` bundles it into the API. |
| The API runs with plain `node` in development | Node 26 runs TypeScript directly, so no `tsx` is needed. Relative imports in `api` and `shared` therefore end in `.ts`. |
| pnpm is installed with `npm install -g pnpm` | Node 26 no longer includes `corepack`. |
| `eslint-plugin-jsx-a11y` runs on ESLint 10 through an override | It only declares support up to ESLint 9, which is deprecated. |
| shadcn's `field` component replaces `form` | The current shadcn registry no longer ships `form` for this style. |
| OpenAI instead of Gemini | Owner's decision: the keys already existed. One provider covers photos, text and embeddings, and it does not train on API data by default. |
| Every OpenAI request sets `store: false` | OpenAI otherwise keeps requests for at least 30 days, and ours contain private photos. Its abuse-monitoring logs (up to 30 days) remain, so the privacy policy must mention them. |
| Photos are sent as bytes, not as a link | OpenAI never learns the address of a user's photo. |
| `endUser` is an optional argument of the AI calls | OpenAI recommends a hashed user ID, so one abuser can be blocked instead of the whole app. |
| The adapter corrects invalid AI answers itself | Every caller gets the one repair attempt, so the item worker (S2.5) does not need its own. |
| The item-analysis prompt was written in S2.4 | `ai:smoke` needs the real prompt to say anything about quality. |
| `POST /uploads/signature` signs a full photo ID, with no `folder` and no upload preset | Cloudinary deprecated `folder` for new accounts and has no maximum-size setting. One signature per photo ID also means a signature cannot be reused to get around the daily quota. It removes a manual setup step too. |
| The web app has no Cloudinary variable | The API returns the upload address and ready-made image URLs. |
| Photos are compressed by our own copy of `browser-image-compression` | By default the library loads itself from a public CDN, which our security headers block. |
| Sign-in code loads only on pages that need it | The landing page stays light and works without any keys (planned for S4.1 and S4.3). |
| The visual design came forward from Stage 4 | Owner's request. See `docs/DESIGN.md`. |
| `/health` and `/ready` are at the root | Render's health check and the S5.6 smoke test call them there. |
| Deleted items stay recoverable for 7 days | Owner's decision; the plan said both "7 days" and "at once". Account deletion is the exception: it purges everything immediately, including items already waiting to be purged. |
| Users restore items from a "Recently deleted" list | Owner's decision; the plan had no way to get an item back. |
| `slot` and `category` are always edited together | Checking one against the stored other would let two parallel edits produce a mismatch. |
| `PATCH /items/:id` accepts `archived` | The product spec has archiving, but the API contract had no way to do it. Only ready items can be archived. |
| AI attributes may be null for a photo that is not clothing | Otherwise the model has to invent them. |
| `setAnalysis` takes `userId` first | Matches the rule for every repository function. It also skips user-edited items inside the query, so an edit made during analysis is never lost. |
| The worker runs inside the API until launch | Render has no free plan for a separate worker ($7 a month). Jobs pause while the free API sleeps. S5.5 enables the separate worker in `render.yaml`. |
| Retries wait 5 s, then 25 s | Three attempts have only two waits, so the planned 125 s never happened. BullMQ's exponential backoff only doubles, so this is a custom one. |
| If Redis is down, the IP limit lets requests through and daily quotas refuse with 503 | The app stays usable, but paid services cannot be called without a limit. |
| API tests need a running Redis | The plan prefers a real one over a mock. Locally it is `docker compose up -d`; CI starts its own. |
| `TEST_MONGODB_URI` replaces the in-memory MongoDB in tests | Windows Smart App Control can block that unsigned program. The MongoDB from Docker works as well, because every test file uses a database of its own and drops it. |
| Problem `type` values are `urn:wearcircle:problem:<code>` | The domain is not bought yet, so no URL can be promised. |
| The sweeper looks at all users | It rescues items whose job got lost, which free Redis can cause, finds deleted items whose 7 days are over, and finds deleted accounts that are still there. These three are the only queries without a `userId`: no request can reach them, they return IDs only, and every write after it is scoped to the owner again. |
| Items the sweeper finds while others wait in line are left alone | They are waiting for their turn, not lost. |
| `deletedAt` is a filter field of the vector index | Deleted items keep their embedding for 7 days and would take the places of clothes that still exist. |
| A photo the AI rejects, refuses or can only guess about becomes `unreadable_image` | The user can fix that with a better photo. `ai_error` means it is our problem. |
| Final removal starts from the database, not from a job that waits 7 days | Free Redis can lose waiting jobs, and the photo of a deleted item would then stay for ever. |
| Attributes cannot be edited while the item is being analysed | A forced re-analysis would otherwise overwrite an edit made a moment ago. |
| A failed re-analysis returns a good item to `ready` | A short OpenAI outage must not take clothes out of the outfit suggestions. |
| While photos are analysed, the wardrobe asks only about unfinished items (every 3 s) | Loading every open page of a large wardrobe again each time could hit our own limit of requests a minute. |
| Uploads run in a queue above the pages (`UploadProvider`) | Closing the panel or opening another page must not cancel them. Closing the tab asks first; signing out stops them. |
| Filters replace the address instead of adding to the browser history | "Back" leaves the wardrobe instead of undoing filters one at a time. Reloading and coming back still keep them. |
| "grey" and "gray" find each other | The AI may use either spelling, and the colour filter matches whole words. |
| The web security header allows `blob:` images | Previews of photos that are chosen but not uploaded yet. |
| The item form sends only the fields that changed | Purchase info must not count as an edit of the AI's work, and an edit must not undo what was changed on another device. |
| People order the colours of an item, and the shares follow that order | Nobody knows that a border covers 15% of a kurta, but the scorer needs a main colour. |
| The archive is the wardrobe with `status=archived` in the address | Same grid and filters, no second page to maintain. |
| Haldi, mehndi and sangeet are the occasion type `wedding` | Each has its own formality and colours. New types would match none of the tags on clothes that were already analysed. |
| Time of day and setting of an occasion can be `unknown` | Otherwise the AI has to invent them, and the page would show a guess as a fact. |
| Our code knows the season and the hill towns; the AI changes the season only for a date in the text or a place abroad | In the live test the AI called Shimla in June summer, although the prompt named that very case. The keyword rules need it too. |
| `avoidColors` stays empty unless a colour is a real mistake or the user dislikes it | The scorer never suggests clothes in these colours, so a cautious guess would hide half a wardrobe. |
| Colours are compared in OKLCH, with 25° for one family and 140° for opposites | The plan had LCH with 30° and 150°. Red and orange are only 28° apart, so they would have counted as one family instead of a clash, and blue with orange not as opposites. |
| Formality is a filter field of the vector index | Filtering after the search could throw away every item it found. |
| Vector search is exact (`exact: true`), and our own code takes over when it fails or finds nothing | One user has at most 500 items, so nothing needs to be approximated. Atlas gives no error for a missing index, only an empty result, and a local MongoDB has no vector search at all. |
| When no complete outfit is possible, the closest items are used and marked as `closest` | The product promises "you don't have formal footwear, your best option is…" instead of no answer. |
| Items in an avoided colour are left out before the best are picked | Otherwise "I hate black" could pick eight black tops, and the scorer would reject them all. |
| Small wardrobes may get outfits that share two items | With two tops and two bottoms, "at most one shared item" skipped T-shirt + jeans + sneakers and suggested T-shirt + jeans + mojaris. |
| Layers have to suit the clothes and be needed for warmth or formality | On a real wardrobe, a puffer jacket was suggested for a day at home, and a blazer would have gone over a kurta set. |
| Three festive colour pairs score 0.6 instead of 0.3 at weddings and festivals | They clash elsewhere, but are at home at a haldi or on Diwali. |
| `wardrobeSection` is not part of the score | People own what they wear. Guessing from categories would only bring in clichés. |
| Every answer has its own address, `/app/recommend/:id` | Reloading, going back and sharing the link between one's own devices keep it. The history (S3.7) opens the same page. |
| Thumbs, "I'll wear this" and "Swap" come with S3.7 | Their endpoints are part of S3.7. Buttons that do nothing would not be true. |
| The city of the profile is only sent when "More details" is open | It would otherwise change the season for a trip somewhere else, without anyone seeing why. |
| Asking the same question again after a lost connection sends the same `Idempotency-Key` | The first try may have worked. It gives the answer then, and does not use up a second one of the day. |
| `POST /wearlogs` takes the number of an outfit, not a list of items | The clothes, the day and the occasion come from the saved answer. The client cannot send wrong or foreign ones. |
| "I'll wear this" can be undone (`DELETE /wearlogs/:id`) | One wrong tap would otherwise change later suggestions. |
| "Worn recently" is judged around the day of the occasion, before and after it | People plan ahead: what they wear on Friday should not come up for Saturday either. |
| A swap names the piece, not the slot, and is saved with a second request | An outfit can have two accessories. The new title and reason come from our code, because the old ones may be about the piece that is gone. |
| Ratings live on the outfit, and there is no `chosenIndex` | A swap makes it a different outfit, so the rating must go. What was chosen is in the wear history. |
| The quality checks are written down again, not taken from the rules (`tests/evals/checks.ts`) | A mistake in a rule would otherwise be a mistake in its check as well. |
| The fixture wardrobes are TypeScript, not JSON | Shorter, checked by the compiler, and easier to read. |
| Reading 180 outfits of the fixture wardrobes added five rules | Office shirt with churidar, a salwar suit for the gym, a crop top for the office, the same dress three times, a T-shirt before the white kurta for a funeral. |
| The welcome steps (`/app/welcome`) open from the home page only | A link to an answer or an item must work for new users as well. |
| The profile page is part of S4.2 | It edits the same things as the welcome steps, with the same fields. |
| Photos come in four widths (200, 400, 600, 800) of the same crop, as `thumbSrcSet` | The plan had three. In the wardrobe, a normal phone needs about 500 pixels and would have loaded 800. Cloudinary makes a width only when somebody asks for it. |
| Until a photo is loaded, its place has the main colour of the item | It costs no request, unlike a blurred copy. |
| The privacy policy and the terms are React pages (`features/legal`), not Markdown | Showing Markdown needs another package. These two pages change rarely, and this way they use facts from the code, such as the 7 days. |
| No page of the app opens without consent to the current text, except the profile (`ConsentGate`) | Consent has to come before any photo is used. Getting or deleting your data must never depend on it. |
| The API keeps unused connections open for two minutes | Node closes them after 5 seconds. A request that Render's proxy sends in that moment gets no answer. |
| Requests are limited for each user (240 a minute, 90 of them changes), and only loosely for each address (1200) | A hostel or college shares one address. With a tight limit for it, a few people could lock out all others. |
| The browser tests replace Clerk, Cloudinary and OpenAI, and nothing else | With the real Clerk they would need secrets on GitHub and leave users behind. The stand-ins live in `tests/e2e` of both apps and are in no build. |
| After deleting an account, the goodbye page is loaded from the start, not through the router | The page below sends whoever is signed out to sign-in, and won that race every time in a real browser. A new page also leaves nothing in memory. |
| `collectStats` counts over all users | Only the `stats` script calls it, never a route. It returns numbers, no IDs and no texts. |
| Deleting an account closes it at once and removes everything after one minute | A request that is still running, such as a new outfit, could save something after the removal. |
| The purge runs a second time after 70 minutes | The permission to upload a photo is valid for an hour, whatever happens to the account. |
| The purge removes photos, then rows, then the Clerk user, then our user row | The plan had the Clerk user last. Our row keeps the account closed and knows the Clerk ID, so a purge that stops halfway can be finished. The sweep starts it again until the row is gone. |
| `deleteFolder` refuses anything but the folder of one user | Cloudinary deletes by prefix. A shorter prefix would remove the photos of everybody. |
| Consent stores the version of the text (`CURRENT_POLICY` in `packages/shared`) | A new version makes the app ask everybody again. |
| Answers in the idempotency cache stay in Redis for up to 24 hours after an account is deleted | They expire by themselves, and the privacy policy says so. |
| The service worker starts on the signed-in pages only | It downloads the whole app (about 1.4 MB). Visitors of the landing page did not ask for that. |
| It keeps the files of the app and the small photos of clothes, nothing else | Answers of the API are personal and change all the time. Signing out deletes the photos, because phones and laptops are shared. |
| A new version waits for "Refresh" | A reload by itself could lose what somebody is typing. |
| `connect-src` in `vercel.json` lists `res.cloudinary.com` | Photos are images to the page, but connections to the service worker. Without it, all photos disappear on the second visit, and only in production. |
| Our code writes `missingAdvice`, not the AI | Code knows for certain what somebody owns. |
| An answer can have no outfits | With nothing but slippers for a wedding, an honest sentence is better than an error or a bad outfit. |
| Every AI step has its own time limit; there is no shared 20 s timer | Together they cannot take longer than 17 s, and there is nothing to cancel across steps. |
| The answer schema of the reranker is the same for every request | OpenAI needs seconds to prepare a schema it has not seen. What depends on the request is checked in our code. |
| Mojaris go with traditional clothes only | Owner's decision. Juttis and kolhapuris also go with jeans. |
| Winter clothes are never suggested in summer or monsoon | A sweater came third for Goa in May, because a small wardrobe had nothing else to fill the list. |
| Hard rules work before the best items are picked, and again in the scorer | Forbidden items would take the places of good ones otherwise. The second check catches mistakes. |
| Gold and silver are neutral colours | They go with everything in Indian festive wear; maroon with gold would score 0.6 otherwise. |
| The app is called WearCircle; databases (`wearwise_dev`, `wearwise_prod`) and the photo folder (`wearwise/`) keep its first name | Owner's decision of 30 December 2026. Photos and data are already stored under these names, and nobody sees them in the app. |
