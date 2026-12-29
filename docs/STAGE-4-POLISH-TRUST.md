# Stage 4 — Product polish + trust (Days 10–11)

**Goal:** turn a working app into a product people trust with their photos: smooth first-run experience, fast and accessible mobile UI, installable PWA, clear privacy, full data export and deletion, error tracking, and end-to-end tests of the main flows.

**Exit result:** a friend who has never seen the app signs up on their phone, adds 5 items and gets an outfit in under 5 minutes without asking you anything. Lighthouse (mobile) ≥ 90 for Performance, Accessibility, Best Practices on the landing page and the wardrobe page.

## S4.1 — Landing page

> Already built (see `docs/DESIGN.md`): headline, “How it works”, privacy block, FAQ, no auth SDK on this page. Still to do: footer links (they need the S4.6 pages), real screenshots, Open Graph and Twitter meta, `robots.txt`, `sitemap.xml`, web manifest.

**Do:** public `/` page (fast, no auth SDK needed to render the hero): headline (“Never wonder what to wear again”), 3-step “How it works” (Snap → Describe → Wear), privacy promise block (“Your photos are private. Never sold. Never used to train public AI models.”), FAQ, footer links (Privacy, Terms, Contact). Real screenshots of the app (no stock photos of people). Open Graph + Twitter meta, `robots.txt`, `sitemap.xml`, favicon set, web manifest.

**Commit:** `feat(web): landing page and seo meta`

## S4.2 — Onboarding

**Do:** after first sign-in (`onboardingCompletedAt` empty) → 3-step flow: (1) name + wardrobe section (menswear / womenswear / both), (2) city + style chips (minimal, traditional, streetwear, formal, colourful…) + colours to avoid, (3) “Add your first items” with photo tips → opens upload sheet. Skippable; progress saved per step via `PATCH /me`. Wardrobe progress card until minimum is met: “2 more items to unlock outfit ideas (need: footwear)”.

> Built, together with the profile page. Open question for the owner: `wardrobeSection` is asked and stored, but nothing uses it (see architecture §13). The page says that it never limits the suggestions. Either find a use for it or stop asking.

**Commit:** `feat(web): onboarding flow and wardrobe progress`

## S4.3 — UX polish pass

> Already built: design tokens, dark mode, route-level code splitting, and the landing page is inside its JS budget (about 130 kB gzipped).

**Do:**

- Consistent design tokens (spacing, radius, 2 brand colours, typography scale) in Tailwind theme; dark mode checked on every page.
- Every async action: disabled button + spinner; success/error toast; no layout shift (skeletons with fixed aspect ratio for images, `width`/`height` on `<img>`).
- Images: `loading="lazy"`, `decoding="async"`, responsive `srcset` from Cloudinary (`w_200/400/600/800`), placeholder colour from the item’s dominant colour. One component for all of them: `ClothesPhoto`.
- Offline banner (`navigator.onLine` + query errors); retry buttons.
- Error copy reviewed: human, specific, with a next step. No raw codes.
- Route-level code splitting (`React.lazy`) for wardrobe, recommend, history, settings.
- Performance budget: initial JS ≤ 200 kB gzipped for landing; check with `vite build --mode production` + `rollup-plugin-visualizer`.

**Commit:** `feat(web): ux polish, image performance, offline handling`

## S4.4 — Accessibility

**Do:** keyboard-only pass of all flows; visible focus rings; dialogs trap focus (Radix does); `aria-live` for upload progress and recommendation steps; alt text = item name; colour is never the only signal; contrast AA; `prefers-reduced-motion` respected. Add `@axe-core/playwright` checks to E2E.

**Built:** checked with axe (light and dark, phone and wide), with only the Tab key on every page, with reduced motion, and at 320 px (what is left at 400% zoom). `@axe-core/playwright` comes with the E2E tests in S4.8. Not checked: a real screen reader.

**Commit:** `fix(web): accessibility pass`

## S4.5 — PWA (installable now, Play Store-ready later)

**Do:** `vite-plugin-pwa` with manifest (name, short_name, icons 192/512 + maskable, theme/background colour, `display: standalone`, `start_url: /app`), service worker: precache app shell, runtime cache for Cloudinary thumbnails (stale-while-revalidate, max 300 entries), **never cache API responses with user data**. “Install app” prompt on Android after 2nd visit. Update flow: “New version available — Refresh”. Document in `docs/ANDROID.md` the two paths to Play Store: (a) **Trusted Web Activity** with Bubblewrap (wraps this PWA; needs Digital Asset Links file `/.well-known/assetlinks.json`), fastest; (b) **Expo React Native** app reusing `packages/shared` + this API + `@clerk/expo`, best long-term.

**Built:** see `docs/ANDROID.md` and `apps/web/pwa.config.ts`. Tried with a production build in Edge and the headers of `vercel.json`: installable, no API answer kept, update on "Refresh", opens without a connection, photos deleted on signing out. Not tried: installing on a real phone.

**Commit:** `feat(web): installable pwa with safe caching`

## S4.6 — Privacy, terms, data rights

**Do:**

- `/privacy` and `/terms` pages (Markdown rendered). Privacy policy must truthfully list: what we collect (account info, photos, wardrobe attributes, occasion texts, feedback), why, processors (Clerk, MongoDB Atlas, Cloudinary, OpenAI API (keeps abuse-monitoring logs for up to 30 days), Render, Vercel, Sentry), storage regions, retention, user rights (access, correction, deletion, export), contact email, and that photos are not sold or used to train public models. Mention India’s Digital Personal Data Protection (DPDP) Act: consent at sign-up, purpose limitation, grievance contact. *You (the owner) must review this text — the agent drafts it; it is not legal advice.*
- Consent checkbox on onboarding step 1 linking to both pages; store `consentAt` + policy version on the user.
- `GET /me/export`: JSON with profile, items (attributes + image URLs), recommendations, wear logs; rate-limited 3/day; web “Download my data” button.
- `DELETE /me`: confirmation dialog (type “DELETE”); sets `deletionRequestedAt`, enqueues `account-purge`: delete all Cloudinary assets under the user’s folder (by prefix, paginated), all DB documents (including items still in their 7-day recovery period), then the Clerk user (Clerk Backend API). Idempotent, retried, logged (without personal data). Signs the user out. Public page `/delete-account` explaining how to delete (Play Store requires a web link).

**Tests:** export contains only own data; purge job removes everything (DB assertions + Cloudinary/Clerk mocks called with correct prefix/id); re-running purge is safe.

**Built:** everything above, tested with stand-ins for Cloudinary and Clerk only. **Still to do by the owner:** the list "Before launch: privacy" in `docs/DEPLOY.md`. Not tried: deleting a real account.

**Commit:** `feat: privacy pages, consent, data export and account deletion`

## S4.7 — Observability

**Do:**

- Sentry in web (`@sentry/react`, error boundary integration, source maps uploaded on build, `tracesSampleRate` 0.1, PII scrubbing — no occasion text, no image URLs) and API (`@sentry/node`, Express integration, request ID as tag, user ID hashed).
- API metrics logged per request: route, status, latency. Recommendation logs: mode, latency per step, tokens, cost estimate.
- Admin-only script `pnpm --filter api stats` (counts: users, items, recommendations/day, fallback rate, thumbs-up rate, avg latency). No admin web UI in v1.
- Optional PostHog (cookieless/memory persistence) events: `signed_up`, `item_uploaded`, `recommendation_requested`, `outfit_rated`, `outfit_worn` — no personal data in properties.

**Built so far:** logs with route, status and time for each request, and with mode, time per step and tokens for each answer; `pnpm --filter api stats [--days 14]`, which reads only and prints numbers only. The cost estimate is left out: it needs the current OpenAI prices. **Waiting for the owner:** a Sentry DSN, and the decision whether to use PostHog. The privacy policy says "no trackers", so PostHog would mean changing it.

**Commit:** `feat: sentry, structured metrics and product events`

## S4.8 — End-to-end tests

**Do:** Playwright (Chromium + mobile viewport Pixel 7) against a local stack with `FakeProvider` and Cloudinary upload mocked by route interception; Clerk test mode via `@clerk/testing`. Flows: sign up → onboarding → upload 3 items → items ready → recommend → rate → wear → history → export → delete account. Run in CI on PRs (headless, with Mongo + Redis service containers).

**Built:** `pnpm --filter web e2e` (needs `docker compose up -d`) runs everything on a laptop and a Pixel 7 screen: from sign-up to a deleted account with nothing left, links that survive signing in, one user never seeing another's clothes, a photo without clothes, and axe on every page. It uses our real API, database, queues and worker, and a production build of the website. **Different from the plan:** Clerk is replaced as well (`apps/web/tests/e2e/clerk-stand-in.tsx`), so no secrets are needed and pull requests can run it. **Not covered:** Clerk's own forms. Try sign-up, sign-out and deleting an account once by hand (`docs/DEPLOY.md`).

**Commit:** `test(e2e): main user journeys with playwright`

## Stage 4 exit checklist

- [ ] Friend test passed (5 minutes, no help)
- [ ] Lighthouse mobile ≥ 90 (Perf, A11y, Best Practices) on landing + wardrobe
- [ ] axe: 0 serious/critical issues
- [ ] PWA installs on Android; API data never served from SW cache
- [ ] Export + delete verified on production with a test account (Cloudinary folder empty afterwards, Clerk user gone)
- [ ] Sentry receives a test error from web and API with readable stack traces
- [ ] E2E suite green in CI

## Stretch

- Share an outfit as an image (client-side canvas collage) — great for Instagram reels marketing.
- Weekly “unworn items” nudge (email via Resend) — opt-in only.

## Check yourself

1. Which data does the service worker cache, and why must it never cache API responses?
2. Walk through account deletion end to end. What happens if Cloudinary is down during the purge?
3. Why do we upload source maps to Sentry but not ship them publicly?
4. What does the DPDP Act require from you as the operator, in simple words?
5. Name the two paths to the Play Store and when you would choose each.
