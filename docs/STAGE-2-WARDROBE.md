# Stage 2 — Wardrobe: upload + AI tagging (Days 3–5)

**Goal:** the user can photograph clothes, upload them reliably (even on slow mobile data), and within seconds each photo becomes a structured, searchable, editable wardrobe item with an embedding.

**Exit result:** upload 10 real photos of your own clothes from your phone → all become `ready` with correct categories → filter “footwear” → open one → fix a wrong colour → save.

## S2.1 — Item schemas + model

**Do:**

- `packages/shared/src/schemas/item.ts`: `ColorSchema`, `ItemAttributesSchema` (all enums from taxonomy; `.strict()`), `ItemSchema` (API shape), `CreateItemSchema` (`{ publicId }`), `UpdateItemSchema` (partial attributes + purchase), `ListItemsQuerySchema` (filters + `limit` 1–60 default 24 + `cursor`), `ItemAnalysisSchema` (`{ isClothing, confidence, attributes }`).
- Rule: `category` must belong to `slot` — add a Zod `.superRefine`.
- `apps/api/src/modules/items/item.model.ts` per architecture §5 with indexes.
- `item.repo.ts`: `create(userId, data)`, `findById(userId, id)`, `list(userId, filters, cursor)`, `update(userId, id, patch)`, `setAnalysis(userId, itemId, …)` (worker-only), `softDelete(userId, id)` (sets `deletedAt`; every other read and write ignores deleted items), `listDeleted(userId)`, `restore(userId, id)`.
- Cursor = base64 of `{createdAt, _id}`; sort `createdAt desc, _id desc`.

**Tests:** schema unit tests (category/slot mismatch rejected); repo tests incl. user isolation and cursor pagination over 50 items.

**Commit:** `feat(items): item schemas, model, repository`

## S2.2 — Redis + BullMQ queue infrastructure

**Do:**

- `lib/redis.ts` (ioredis, `maxRetriesPerRequest: null` as BullMQ requires), add Redis to `/ready`.
- `jobs/queues.ts`: queues `item-analysis`, `item-embed`, `asset-cleanup`, `account-purge`. Default job options: `attempts: 3`, growing backoff (5 s, then 25 s), `removeOnComplete: 1000`, `removeOnFail: 5000`.
- `worker.ts` entrypoint: registers processors, concurrency from env (default 5), graceful shutdown (`worker.close()`), logs job start/end/fail with jobId + itemId (never image URLs with signatures).
- `RUN_WORKER_IN_PROCESS=true` starts the worker inside `server.ts` (for local dev / cheapest hosting).
- Add Render **Background Worker** (`node apps/api/dist/worker.js`; written but switched off until S5.5, because it is paid) and **Key Value** (Redis) to `render.yaml`.
- Rate limiter: `express-rate-limit` + `rate-limit-redis` store; helpers `limitPerIp(n, window)` and `dailyQuota(key, n)` (per `userId`, resets at 00:00 IST) — returns 429 problem+json with `Retry-After`.

**Tests:** quota helper with a test Redis (`ioredis-mock` or a real Redis in CI service container — prefer real Redis service in CI).

**Commit:** `feat(api): redis, bullmq queues, worker process, rate limiting`

## S2.3 — Signed direct upload to Cloudinary

**Do:**

- Cloudinary setup: no upload preset. The API signs `allowed_formats`, `overwrite=false` and the incoming transformation `c_limit,fl_force_strip,h_2000,w_2000` (caps the size and strips metadata). The 10 MB limit is checked by our own code, because Cloudinary has no such setting.
- `POST /uploads/signature` (auth, daily quota 60): returns `{ uploadUrl, publicId, fields }` where `publicId = wearwise/{APP_ENV}/users/{userId}/{uuid}` and `fields` is posted unchanged with the file; signature via `cloudinary.utils.api_sign_request`. Never return the API secret.
- Web `lib/upload.ts`:
   1. compress in browser with `browser-image-compression` (max 1600 px, ~0.8 quality, keep HEIC fallback: if compression fails on HEIC, upload original);
   2. request signature;
   3. `XMLHttpRequest`/`fetch` POST to `https://api.cloudinary.com/v1_1/{cloud}/image/upload` with progress events;
   4. on success call `POST /items { publicId }` with an `Idempotency-Key` (= a UUID made per file).
   5. 2 automatic retries with backoff for network errors; per-file status (`compressing → uploading 42% → saving → analysing`).
- `POST /items`: validates `publicId` starts with the user’s folder; calls Cloudinary Admin API `resource(publicId)` to confirm it exists and get width/height/bytes/format; creates item `processing`; enqueues `item-analysis`; returns 202 with the item. Max 500 items per user (409 problem otherwise).
- Idempotency middleware (Redis, 24 h): same key + same user → return stored response.

**Tests:** signature endpoint (folder contains own userId; quota); `POST /items` rejects foreign-folder publicId, duplicates with same idempotency key return same item, enqueues job (assert with a queue spy). Cloudinary SDK mocked.

**Commit:** `feat: signed direct uploads to cloudinary and item registration`

## S2.4 — AI provider + OpenAI adapter

**Do:**

- `ai/provider.ts` interface (architecture §7.4), `ai/openai.ts` using the official `openai` SDK (Responses API, `store: false`):
   - `analyseImage`: fetch the image from the transformation URL (`c_limit,w_1024,f_jpg,q_80`), send inline as base64 with the prompt; request strict JSON-schema output generated from Zod (`z.toJSONSchema`). Strict mode wants every field required, so optional ones are sent as nullable and turned back afterwards.
   - `generateJson`: same for text-only.
   - `embed`: batch embed with `dimensions = EMBEDDING_DIMS`; match results by `index`.
   - All calls: `AbortSignal.timeout`, retry once on 429/5xx with jitter, log `model`, `latencyMs`, tokens.
- `ai/fake.ts`: deterministic fixtures keyed by a filename hint (e.g. publicId containing `kurta` → kurta attributes).
- `ai/index.ts`: picks provider (`fake` in tests).
- A tiny script `pnpm --filter api ai:smoke <photo, folder or web address>` that prints the analysis — for manual checking with real keys.

**Tests:** adapter unit tests with the SDK mocked (timeout → error, invalid JSON → retry, 429 → retry once).

**Commit:** `feat(ai): llm provider interface, openai adapter, fake provider`

## S2.5 — Item analysis worker

**Do:**

- Prompt `ai/prompts/item-analysis.v1.ts` (`PROMPT_VERSION = 'item-analysis@1'`). Content requirements are in architecture §7.1. Include 4 few-shot style examples as text (not images): a navy embroidered kurta (top, formality 4), white sneakers (footwear, 2), black formal trousers (bottom, 4), a printed cotton saree (one_piece, 3).
- Processor `jobs/item-analysis.ts` exactly as architecture §7.1, including:
   - skip if item deleted or `attributesSource === 'user_edited'` (unless `force`);
   - Zod validation + one repair retry (done inside the AI adapter since S2.4);
   - `isClothing=false` → `failed/not_clothing`, `confidence < 0.3` → `failed/unreadable_image`; Cloudinary asset kept so the user can see what failed;
   - success → set attributes + `ai` metadata, enqueue `item-embed`.
- Processor `jobs/item-embed.ts`: build embedding text (architecture §7.1 step 6), embed (purpose `document`), save `embedding` + `embeddingModel`, set `status = 'ready'`.
- Create the Atlas Vector Search index via a script `pnpm --filter api db:create-vector-index` using the driver’s `createSearchIndex` (type `vectorSearch`, `numDimensions = EMBEDDING_DIMS`, similarity `cosine`, filter fields `userId`, `status`, `attributes.slot`, `deletedAt`).
- Sweeper `jobs/item-sweep.ts`, every 5 minutes: items `processing` for more than 10 minutes are queued once more, then failed.

**Tests:** processors with FakeProvider: success path, not-clothing path, invalid-then-valid JSON path, permanent failure → `failed/ai_error`, user-edited item not overwritten.

**Commit:** `feat(items): ai analysis and embedding workers`

## S2.6 — Item endpoints

**Do:** `GET /items`, `GET /items/:id`, `PATCH /items/:id` (sets `attributesSource='user_edited'`, enqueues `item-embed`), `POST /items/:id/reanalyse` (quota 20/day), `DELETE /items/:id` (soft delete; after 7 days the sweep queues `asset-cleanup`, which destroys the Cloudinary asset and then the DB row; idempotent), `GET /items/deleted`, `POST /items/:id/restore`. Responses include a `thumbUrl` (`c_fill,g_auto,w_400,h_500,f_auto,q_auto`) and `imageUrl` (`c_limit,w_1200,f_auto,q_auto`) built by a helper — never the raw upload URL.

**Tests:** full route matrix (happy, 401, 400, other-user 404), filters, pagination, patch validation (slot/category consistency), the sweep enqueues cleanup only after 7 days.

**Commit:** `feat(items): list, detail, edit, reanalyse and delete endpoints`

## S2.7 — Wardrobe UI

**Do:**

- `/app/wardrobe`: responsive grid (2 cols mobile, 4–6 desktop) of item cards (thumb, name, slot badge); infinite scroll with `useInfiniteQuery`; filter bar (slot tabs, colour chips, occasion select, search input with 300 ms debounce, filters stored in URL query string).
- Item states: `processing` card with shimmer + “Analysing…”; `failed` card with reason + Retry/Delete.
- **Polling**: while any visible item is `processing`, refetch every 3 s (stop when none). (SSE is a later upgrade.)
- Upload sheet: “Take photo” (`<input type="file" accept="image/*" capture="environment">`) and “Choose from gallery” (`multiple`), per-file progress list, cancel, retry. Upload max 3 files concurrently.
- Item detail page/sheet: large image, all attributes as editable form (React Hook Form + shared Zod schema; colour editor with swatches; slot change resets category), purchase info, wear stats, Re-analyse, Delete (confirm dialog). Optimistic update with rollback on error; toast feedback.
- “Recently deleted” page, linked from the wardrobe: items with days left and a Restore button; empty state. The delete dialog says the item can be restored for 7 days.
- Empty state: illustration + “Add your first items” + tips for good photos (plain background, good light, one item per photo, lay flat or on hanger).

**Tests:** component tests for grid states, filter → URL sync, edit form validation; MSW for API.

**Commit:** `feat(web): wardrobe grid, upload flow, item detail and editing`

## Stage 2 exit checklist

- [ ] 10 real photos upload on mobile data; all reach `ready` or a clear `failed` state
- [ ] Category correct for ≥ 9 of 10 (if not, improve the prompt and bump `PROMPT_VERSION`)
- [ ] User A cannot see, edit or delete user B’s items (tests)
- [ ] Killing the worker mid-job → job retries after restart, no stuck `processing` items (the S2.5 sweeper rescues what is left)
- [ ] Deleting an item hides it at once, and removes the Cloudinary asset and DB row after 7 days
- [ ] Vector index exists in Atlas and items have embeddings

## Stretch

- Background removal / auto-crop for nicer thumbnails (Cloudinary add-on, paid).
- Duplicate detection (“You already uploaded this”) via embedding similarity > 0.97.

## Check yourself

1. Why does the photo go from the browser straight to Cloudinary instead of through our API? Name two benefits.
2. What stops a user from registering someone else’s Cloudinary image as their own item?
3. Walk through what happens if OpenAI returns invalid JSON on the first try.
4. Why is item analysis done in a queue instead of inside `POST /items`?
5. What is an embedding, and what text do we embed for each item? Why that text and not the raw image?
