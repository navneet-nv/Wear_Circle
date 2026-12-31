# Stage 1 — Foundation (Days 1–2)

**Goal:** a production-shaped skeleton that is already deployed: monorepo, strict TypeScript, linting, tests, CI, sign-in, database, logging, error handling, health checks. Everything later is built on this, so it must be solid.

**Exit result:** you open the live Vercel URL on your phone, sign in with Google, and see “Hello, Navneet” loaded from the live API, which read your user row from MongoDB Atlas.

## S1.1 — Monorepo scaffold

**Do:**

- `pnpm` workspace with `apps/web`, `apps/api`, `packages/shared` (layout exactly as `02-ARCHITECTURE.md §3`).
- Root `package.json` with `"packageManager"` field, `"engines": { "node": ">=26" }`, `.nvmrc` = `26`.
- `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `moduleResolution: "bundler"` (web) / `"nodenext"` (api), `verbatimModuleSyntax`.
- ESLint flat config (typescript-eslint recommended-type-checked, react-hooks, jsx-a11y for web), Prettier, `.editorconfig`.
- Husky + lint-staged (format + lint staged files on commit).
- Root scripts: `dev`, `build`, `typecheck`, `lint`, `test`, `verify` (= typecheck && lint && test && build).
- `.gitignore` (node_modules, dist, .env*, !.env.example, coverage, playwright-report).

**Done when:** `pnpm install && pnpm verify` passes on a clean clone.

**Commit:** `chore: scaffold pnpm monorepo with strict TypeScript, lint and format`

## S1.2 — Shared package

**Do:**

- `packages/shared` builds with `tsup` (ESM + d.ts) or is consumed as TS source via workspace path — choose one, document it.
- Add Zod 4. Create `taxonomy.ts` (from architecture §4) and `schemas/user.ts` (`UserProfileSchema`, `UpdateMeSchema`) and `schemas/api.ts` (`ProblemDetailsSchema`, `PaginatedSchema(itemSchema)`).
- Unit tests: taxonomy categories belong to exactly one slot; schemas reject unknown keys.

**Done when:** web and api can `import { SLOTS } from '@wearcircle/shared'` and tests pass.

**Commit:** `feat(shared): add taxonomy and base schemas`

## S1.3 — API skeleton (Express 5)

**Do:**

- `config/env.ts`: Zod schema for all env vars (architecture §11). Fail fast with a clear message listing missing vars.
- `lib/logger.ts` (pino; pretty in dev, JSON in prod; redact `authorization`, `cookie`).
- `app.ts` builds the app (no `listen`): `helmet`, `cors` (allowlist from env), `express.json({ limit: '100kb' })`, request-ID middleware (`X-Request-Id`, reuse incoming if valid UUID), `pino-http`, routes under `/api/v1`, 404 handler, error handler.
- `lib/errors.ts`: `AppError` (status, code, title, detail) + helpers `notFound()`, `badRequest()`, `unauthorized()`, `forbidden()`, `tooMany()`.
- `middleware/error-handler.ts`: maps `AppError`, `ZodError` (→ 400 with `errors[]`), unknown (→ 500, logged, generic message) to RFC 9457 problem+json.
- `middleware/validate.ts`: `validate({ body?, query?, params? })` using Zod; puts parsed values on `req.valid`.
- `server.ts`: listen, graceful shutdown on SIGTERM/SIGINT (stop server, close DB/Redis, exit within 10 s), `server.requestTimeout = 30_000`.
- `GET /health` → `{ status: 'ok', version, uptime }`.

**Tests:** health 200; unknown route 404 problem+json; validation error 400 format; thrown error → 500 without stack trace.

**Commit:** `feat(api): express 5 skeleton with env validation, logging and problem+json errors`

## S1.4 — MongoDB connection

**Do:**

- `lib/db.ts`: Mongoose connect with `serverSelectionTimeoutMS: 5000`, `maxPoolSize: 20`, `autoIndex` only outside prod (prod indexes created by a `pnpm --filter api db:sync-indexes` script), `mongoose.set('sanitizeFilter', true)`, `strictQuery`.
- `GET /ready` → checks `mongoose.connection.readyState === 1` (and Redis later) → 200 or 503.
- Test setup: `mongodb-memory-server` global setup for integration tests.
- Local dev: `docker-compose.yml` with `mongo` and `redis` (optional; Atlas dev cluster also fine).

**Commit:** `feat(api): mongodb connection, readiness check, test database`

## S1.5 — Authentication (Clerk)

**Do:**

- API: `@clerk/express clerkMiddleware()` + own `requireUser` middleware: reads Clerk auth, 401 problem+json if missing, then **lazy-upserts** the `users` row by `clerkUserId` (email/name from Clerk), and sets `req.user = { id, clerkUserId }`. Cache the user lookup per request only.
- Users module (`model`, `repo`, `service`, `controller`, `routes`): `GET /me`, `PATCH /me` (validated by `UpdateMeSchema`).
- Test auth helper: in `NODE_ENV=test`, a header `x-test-user: <clerkUserId>` is accepted instead of Clerk (code path physically impossible in production — guard with env check **and** a unit test that it is rejected when `NODE_ENV=production`).
- Web: `@clerk/react ClerkProvider`; routes: `/` (landing, public), `/sign-in/*`, `/sign-up/*`, `/app/*` (protected). `lib/api-client.ts`: fetch wrapper that attaches `await getToken()` as Bearer, parses problem+json into a typed `ApiError`, adds `Idempotency-Key` when asked, 15 s timeout.

**Tests:** `/me` 401 without auth; creates user on first call; second call does not duplicate; `PATCH /me` validation.

**Commit:** `feat: clerk authentication with lazy user provisioning`

## S1.6 — Web app shell

**Do:**

- Vite + React 19 + TS, Tailwind v4, shadcn/ui init (button, card, input, dialog, sheet, toast/sonner, skeleton, badge, dropdown-menu, tabs, form).
- `QueryClientProvider` (defaults: `staleTime: 30s`, retry 2 for queries, 0 for mutations), React Router, top-level `ErrorBoundary` with a friendly fallback + “Reload”.
- Layout: mobile bottom nav (Wardrobe, Recommend, History, Profile), desktop sidebar. Dark/light via system preference.
- `/app` home page calls `GET /me` and shows “Hello, {name}” with skeleton + error states.
- Basic `index.html` meta: title, description, theme-color, viewport, favicon placeholder.

**Tests:** Vitest + Testing Library: home page renders loading → name; error state on API failure (mock fetch with MSW).

**Commit:** `feat(web): app shell, routing, providers, api client`

## S1.7 — CI

**Do:** `.github/workflows/ci.yml`: on PR and push to `main`: checkout, setup pnpm + Node 26 with cache, `pnpm install --frozen-lockfile`, `pnpm verify`, gitleaks action. Add Dependabot config (weekly, grouped minor/patch).

**Done when:** a PR shows a green check. Turn on branch protection for `main` (require CI) in GitHub settings — *human step*.

**Commit:** `ci: verify workflow, secret scanning, dependabot`

## S1.8 — First deploy (walking skeleton)

**Do (config and docs in the repo, the rest in the dashboards):**

- `render.yaml` blueprint: `wearcircle-api` web service (build `pnpm install --frozen-lockfile && pnpm --filter api build`, start `node apps/api/dist/server.js`, health check `/ready`, region Singapore — closest to India, auto-deploy on `main`). Worker and Redis are added in Stage 2.
- Vercel project for `apps/web` (root directory `apps/web`, build `pnpm build`, SPA rewrite `/(.*) → /index.html` in `vercel.json`, security headers).
- Atlas: production database `wearwise_prod`, separate dev database; network access for Render (Render egress IPs or 0.0.0.0/0 with strong credentials — document the choice).
- Clerk: add production URLs; Sentry not yet.
- `docs/DEPLOY.md`: every env var and where it is set.

**Done when:** live web URL → sign in → “Hello, {name}” from live API; `/ready` returns 200.

**Commit:** `chore: deployment config for render and vercel`

## Stage 1 exit checklist

- [ ] `pnpm verify` green locally and in CI
- [ ] Missing env var → API refuses to start with a clear message
- [ ] `/health` and `/ready` live
- [ ] Sign-in works on production URL, on a phone
- [ ] 401 for unauthenticated API calls; errors are problem+json
- [ ] No secrets in git history (`gitleaks detect`)

## Stretch (only if ahead)

- Staging environment (second Render service + Vercel preview env pointing to it).

## Check yourself (answer without notes)

1. Why does `app.ts` not call `listen()`? What does that make possible?
2. What is the difference between `/health` and `/ready`, and who uses each?
3. Where does the user’s ID used in DB queries come from, and why must it never come from the request body?
4. What happens, step by step, when the API gets SIGTERM during a deploy?
5. Why is Clerk safer for this product than writing JWT auth yourself?
