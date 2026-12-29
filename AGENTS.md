# CLAUDE.md — Rules for the coding agent (WearCircle)

You are building **WearCircle**, an AI wardrobe + outfit recommendation web app. Production quality matters: real users will upload private photos. Read this file at the start of every task.

## Source of truth

1. `docs/02-ARCHITECTURE.md` — stack, layout, data models, API contract, AI pipeline. Follow it exactly.
2. `docs/STAGE-*.md` — the task you are asked to do. Do **only** the task ID you are given.
3. `docs/01-PRODUCT-SPEC.md` — product behaviour. If something is unclear or the docs conflict, **stop and ask**. Do not invent requirements. If you must deviate (e.g. a library API changed), explain why and update `docs/02-ARCHITECTURE.md` in the same change.

## Workflow for every task

1. Read the relevant docs and the existing code you will touch.
2. Post a short plan: files to create/change, tests to write, any risks. **Wait for approval.**
3. Implement in small steps. Write/extend tests alongside the code.
4. Run `pnpm verify` (typecheck + lint + tests + build). Fix until green. Never skip or delete a failing test to get green.
5. Report: what changed, how to test by hand, a Conventional Commit message. Do not commit or push unless asked.

## Commands

- `pnpm dev` — web + API (+ worker if `RUN_WORKER_IN_PROCESS=true`)
- `pnpm verify` — must pass before any task is “done”
- `pnpm --filter api test` / `pnpm --filter web test` / `pnpm --filter web e2e`

## Hard rules (never break)

- **TypeScript strict.** No `any`. Parse external data (requests, env, LLM output, third-party responses) with Zod.
- **Data isolation.** Every query on user-owned data includes `userId` from the authenticated request — never from the body/params. Repositories take `userId` as a required argument. Add an “other user gets 404” test for every new route.
- **Never trust the LLM.** Validate LLM output with Zod; verify every item ID it returns belongs to the candidate set; always have a non-LLM fallback path.
- **Secrets** only via `config/env.ts` (Zod-validated). Never hard-code keys, never log them, never write real values into files. Update `.env.example` when adding a variable.
- **No large files through the API.** Images go browser → Cloudinary directly with a signed upload.
- **Errors**: throw typed `AppError`s; the error middleware returns RFC 9457 problem+json. Never send stack traces to clients.
- **Logging**: use the pino logger with the request ID. Never `console.log` in committed code. Never log photos, tokens, or full user text at info level.
- **Dependencies**: prefer what is already installed. Before adding a new package, say why. Install `@latest` stable and read its current docs — do not use APIs from memory if the major version changed.
- **AI model IDs** come from env vars only.
- **UI**: every page/component that fetches data has loading, empty, and error states; works on a 360 px wide screen; uses shadcn/ui primitives; images have `alt`; interactive elements are keyboard accessible.
- Do not change unrelated code. Do not reformat files you did not need to touch.
- Do not disable lint rules or TypeScript checks to make errors go away.

## Testing rules

- Unit tests for pure logic (scorer, colour harmony, parsers, assemblers).
- API integration tests with Supertest + mongodb-memory-server + `FakeProvider` for AI + a test auth helper (`NODE_ENV=test` only).
- Every route: happy path, 401 without auth, 400 on invalid input, 404 for another user’s resource.
- No real network calls in tests (OpenAI, Cloudinary, Clerk are mocked/faked).
- Playwright E2E for the main flows (added in Stage 4).

## Style

- Files `kebab-case.ts`; React components `PascalCase.tsx`; one component per file.
- Controllers: HTTP only. Services: business logic. Repositories: DB only.
- Small functions, early returns, descriptive names, comments explain *why* not *what*.
- Shared types and schemas live in `packages/shared` — never duplicate them in web or api.
