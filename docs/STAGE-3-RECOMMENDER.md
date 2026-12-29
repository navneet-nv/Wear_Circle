# Stage 3 — Recommendation engine (Days 6–9)

**Goal:** the core of the product. From a free-text occasion, return 3 complete, sensible, explained outfits built **only** from the user’s own items, in ≤ 12 s p95, and still return a good answer when the AI is down.

Build order matters: deterministic parts first (testable, fast), LLM last. Read `02-ARCHITECTURE.md §7.2–7.5` before starting.

**Exit result:** with your real wardrobe, “Friend’s brother’s wedding reception, evening, banquet hall” returns 3 festive outfits with good explanations; “Going home from hostel by train” returns comfortable casual ones; with the OpenAI key made invalid, both still return outfits (fallback mode).

## S3.1 — Occasion schemas + parser

**Do:**

- `packages/shared/src/schemas/occasion.ts`: `RecommendRequestSchema` (`text` 3–500 chars, optional `date`, `timeOfDay`, `city`, `setting`), `ParsedOccasionSchema` (architecture §7.2 step 1; `formalityTarget.min ≤ max`, both 1–5).
- `recommendations/occasion-parser.ts`:
   - `parseWithLLM(input)`: prompt `ai/prompts/occasion-parse.v1.ts`. The prompt explains Indian social context: weddings/receptions/sangeet/haldi/mehndi differ (haldi → yellow, old clothes OK; mehndi → bright/green; reception → most formal), family functions with elders → modest and traditional-leaning, pujas → traditional, light colours, funerals → white/muted, college → casual. It must handle Hinglish (“nani ke ghar function hai”, “dost ki party”). Season derived from `date` (or today) for India: Mar–Jun summer, Jul–Sep monsoon, Oct–Nov post-monsoon (treat as all), Dec–Feb winter; city may adjust (note: hill cities colder).
   - `parseWithRules(input)`: keyword fallback table (English + common Hinglish words: shaadi, vivah, puja, party, college, office, interview, trip, ghar, funeral/antim) → occasionType + default formality range. Always returns a valid `ParsedOccasion`.
   - `parseOccasion(input)` = LLM with 6 s timeout → on any error, rules. Returns `{ occasion, source: 'llm' | 'rules' }`.

- Script `pnpm --filter api reco:debug "<occasion>"` shows what is understood, with the real AI. S3.3 extends it.

**Tests:** rules parser table test (≥ 20 phrases incl. Hinglish); LLM path with FakeProvider; LLM failure → rules.

**Commit:** `feat(reco): occasion schemas and parser with rules fallback`

## S3.2 — Colour harmony

**Do:** `recommendations/color.ts`

- `hexToOklch(hex)` (small own implementation — tested).
- `isNeutral(color)`: low chroma, or in the named neutral list (black, white, grey, navy, beige, cream, khaki, denim, olive, brown, tan, gold, silver).
- `pairScore(a, b)` 0..1: neutral+anything 0.9; same hue family (∆h < 25°) 0.8; complementary (∆h ≥ 140°) 0.75; clashing high-chroma pairs (e.g. red + orange, ∆h 25–60°) 0.3; everything else 0.6.
- `outfitColorScore(items)`: use each item’s dominant colour (share-weighted); average pairwise score; penalty −0.2 per saturated non-neutral colour beyond 2; bonus +0.1 for “one hero colour + neutrals”.

**Tests:** ≥ 15 known pairs (navy+white high, black+anything high, red+green festive acceptable ≥ 0.6, red+orange low, 3 loud colours low).

**Commit:** `feat(reco): colour harmony scoring`

## S3.3 — Retrieval

**Do:** `recommendations/retrieval.ts`

- `getCandidates(userId, occasion, occasionEmbedding | null)` returns per slot the best `CandidateItem`s, a compact projection (id, attributes, stats, similarity, no embedding), and the `coverage`.
- `candidate-pools.ts` decides what is worth looking at: the user's items that are `ready` and not deleted, formality from min−1 to max+1 (accessories: any), nothing that `item-rules.ts` forbids. If that allows no complete outfit, the closest footwear is taken, then the closest top, bottom and one_piece.
- Ranking by cosine similarity with the occasion. If a slot has ≤ 50 matching items, compare them in memory (load embeddings for those only). Else → `$vectorSearch` (index `items_embedding`, `exact`, limit 50, `filter` on userId, status, slot, formality and `deletedAt` not existing); if it fails or finds nothing, compare in memory. Without an occasion embedding: matching occasion tag first, then formality.
- K per slot: top 8, bottom 6, one_piece 6, footwear 5, outerwear 4, accessory 6.
- `coverage` per slot: `suitable`, `closest`, `unsuitable` (owns some, none fits) or `missing` (owns none) → used for `missingAdvice`.

**Tests:** with seeded items (in-memory path): formality window respected, other users’ items never returned, empty-slot coverage. Vector path: test the pipeline builder output (pipeline JSON) — memory server does not support `$vectorSearch`; verify manually against Atlas by extending the script from S3.1: `pnpm --filter api reco:debug "<occasion>" --user <id>`.

**Commit:** `feat(reco): candidate retrieval with in-memory and vector search paths`

## S3.4 — Assembler + scorer

**Do:**

- `assembler.ts`: outfits for the templates `separates` (top × bottom × footwear) and `one_piece` (one_piece × footwear), capped at 500 with the best matches first; which layers suit an outfit; up to 2 accessories. The rules are in architecture §7.2 step 3.
- `item-rules.ts` — items that are never allowed: shorts / track pants / slippers / sports shoes when target.min ≥ 4; main colour in `avoidColors`; strong colours at a funeral; clothes with warmth ≥ 4 in summer or monsoon; shorts, crop tops and tank tops where people should be covered; dresses and dress shoes for sports. Used before the best are picked and again by the scorer.
- `scorer.ts` — `scoreOutfit(outfit, occasion, ctx) → { total 0..100, breakdown }`. Core items and layer count, accessories do not:
   - formality fit (30): each item: 1 − |item.formality − target.mid| / 4, −0.25 outside [min, max]; average; × 30.
   - colour (20): `outfitColorScore`; if the occasion prefers colours, 30% of the points are for having one on the clothes.
   - occasion tags (15): share of items whose `occasions` include the occasionType or a related type (`occasion-traits.ts`).
   - semantic similarity (15): mean cosine(item, occasion), 0.2–0.45 → 0..15 (measured with real items). Unknown → 7.5.
   - season/warmth (10): summer and monsoon: the warmest piece should have warmth ≤ 2; winter: warm on top (a layer adds one level) and no shorts.
   - freshness (5): less for items worn in the last 7 days, and for items worn to the same occasionType within 60 days (`ctx`, filled in S3.7).
   - feedback (5): +/− from past ratings of outfits containing the same item pairs (`ctx`, filled in S3.7). None → 2.5.
   - total = 0: an item that is never allowed; a missing or extra slot; a churidar, dhoti, salwar, pajama or mojaris without a traditional top or one-piece.
- `outfit-ranking.ts` — `rankOutfits` puts it together; `pickDiverse(scored, n=12)`: greedy, skips an outfit that shares > 1 core item or the one-piece with one already picked. Looks only at outfits within 10 points of the best; if that leaves fewer than 3, the next best fill up.
- `profile.wardrobeSection` is not used: people own what they wear.

**Tests:** this is the heart — test hard. Hand-built fixtures: a wedding must never get shorts; summer prefers low warmth; diversity rule works; score is deterministic; 500-cap respected; performance: 500 combos scored in < 50 ms.

**Commit:** `feat(reco): outfit assembler, scorer and diversity selection`

## S3.5 — LLM reranker + explanations + engine

**Do:**

- Prompt `ai/prompts/outfit-rerank.v1.ts`: a thoughtful stylist who understands Indian and western dressing. Input: ParsedOccasion, style likes and up to 12 outfits as JSON (`c1..c12`, each with item names, kinds, colours, pattern, formality, warmth, points). Output: `{ picks: [{ candidateId, title (≤ 40 chars), reason (≤ 280 chars) }] }`. Instruct: pick only from given ids; prefer variety; mention only pieces of the outfit; be honest if nothing fits well.
- `reranker.ts`: `generateJson` with 8 s timeout; every id is one we sent, distinct, exactly 3 (or as many as there are).
- `fallback.ts`: top 3 by score; title and reason made from what the points show.
- `missing-advice.ts`: what the wardrobe lacks, from the coverage of S3.3.
- `engine.ts` — `suggest(userId, input, preferences)`: parse → embed (3 s) → retrieve → assemble, score, diversify → rerank or fallback → advice. Each step logs its latency. It saves nothing, so `reco:debug --user` can use it.
- `recommendation.service.ts`: wardrobe minimum (≥ 1 footwear and (≥ 1 top + 1 bottom or ≥ 1 one_piece)), else 422 with what to add; runs the engine; saves the `recommendations` doc; returns populated outfits.
- Routes `POST /recommendations` (auth, idempotency key, wardrobe minimum, daily quota 20, in this order), `GET /recommendations`, `GET /recommendations/:id`.

**Tests:** engine with FakeProvider: llm mode; reranker returns an unknown id → fallback; reranker timeout → fallback; parser failure → rules + still works; never returns an item not owned by the user (property test: random wardrobes × random occasions, 200 runs, assert ownership + template completeness + no hard-rule violations).

**Commit:** `feat(reco): llm reranker, fallback and recommendation engine`

## S3.6 — Recommendation UI

**Do:**

- `/app/recommend`: textarea with placeholder examples, example chips (click to fill), optional “More details” (date picker, time of day, indoor/outdoor, city prefilled from profile). Disabled with explanation when the wardrobe minimum is not met (link to wardrobe).
- Submit → progress UI with 3 timed steps (“Understanding your occasion”, “Picking from your {n} items”, “Styling your outfits”) — honest, not fake percentages.
- Results at `/app/recommend/:id`, on the cloth of the occasion: summary chip row (e.g. “Reception · Formal · Evening · Winter”), 3 outfit cards: item images laid out (core items large, accessories small), title, reason, expandable “Why this works” (score breakdown as small bars). The actions thumbs up / down, “I’ll wear this” and “Swap” follow in S3.7 with their endpoints.
- `missingAdvice` shown as a calm info card.
- If `engine.mode === 'fallback'`, show nothing scary — results are still good (optionally a small “quick mode” label).
- Errors: 429 → “You have used all 20 outfit ideas for today. This resets at midnight.” ; 422 → what to add.

**Tests:** component tests for form validation, loading steps, results rendering, error states.

**Commit:** `feat(web): recommendation page and outfit cards`

## S3.7 — Feedback, swap, wear log, history

**Do:**

- `POST /recommendations/:id/feedback` (one rating per outfit, null takes it back; comment ≤ 500).
- `POST /recommendations/:id/outfits/:index/swap { replace }`: re-run scorer for that piece with the other items fixed; return top 5 alternatives (no LLM). `PATCH /recommendations/:id/outfits/:index { replace, with }` saves the swap.
- `POST /wearlogs { recommendationId, outfitIndex }` (idempotent per user+day+same set) → counts the item stats again; `DELETE /wearlogs/:id` undoes it; `GET /wearlogs`.
- Web: the actions on the outfit cards (thumbs up / down, “I’ll wear this”, “Swap” per item); swap sheet; “I’ll wear this” → wear log + toast “Saved. We won’t suggest it again too soon.”; `/app/history` page (recommendations list with occasion summary + chosen outfit thumbnails; wear log tab).
- Feedback feeds the scorer’s feedback component (S3.4).

**Tests:** route matrix for each endpoint; stats increment once for repeated calls.

**Commit:** `feat: feedback, swap alternatives, wear log and history`

## S3.8 — Evaluation suite (quality you can measure)

**Do:**

- `apps/api/tests/evals/wardrobes.ts`: 3 fixture wardrobes (menswear 30 items, womenswear 30 items, small and mixed 20 items incl. ethnic wear).
- 20 scenarios: wedding reception, haldi, mehndi, puja at home, family function with elders, college fest, party with friends, first date, interview, office, train journey home, beach trip, funeral, Diwali, Eid, gym, winter wedding in Delhi, monsoon college day, Hinglish inputs, a vague input (“bahar ja raha hu”).
- Checks per scenario (`checks.ts`): understood correctly; 3 different outfits; complete; at most one dress level off; nothing that people would find wrong for this occasion; two outfits around a garment made for the occasion, or as many as the wardrobe has; ≤ 2 s.
- `pnpm --filter api eval` runs them without the AI, for all 3 wardrobes, and so does CI. `pnpm --filter api eval:live --yes` runs the same scenarios against the real OpenAI API (61 requests for one wardrobe, `--wardrobe` chooses it) and writes a Markdown report (`apps/api/evals/report-<date>-<wardrobe>.md`, not in git) with each output for you to read and rate — run before launch and after every prompt change.

**Commit:** `test(reco): evaluation suite with fixture wardrobes and scenarios`

## Stage 3 exit checklist

- [ ] Deterministic evals pass in CI; live eval report read and ≥ 16/20 rated “good” by you
- [ ] p95 recommendation latency ≤ 12 s over 20 live runs (logged `latencyMs`)
- [ ] Fallback mode verified by using an invalid OpenAI key locally
- [ ] Property test: never returns foreign or non-existent items
- [ ] Quotas and idempotency work (double-tap does not run twice)

## Stretch

- Weather: if `date` within 7 days and `city` given, fetch forecast from Open-Meteo (free, no key) → feed temperature/rain into `season`/warmth scoring.
- Streaming results over SSE so outfits appear one by one.

## Check yourself

1. Why do rules + scoring run **before** the LLM, and what exactly does the LLM decide?
2. How does the code guarantee the LLM cannot recommend an item the user does not own?
3. When do we use `$vectorSearch` and when in-memory cosine? Why both?
4. Explain the score breakdown for one of your real recommendations.
5. What data are we collecting now that could train a learned ranker later? What would its input and label be?
