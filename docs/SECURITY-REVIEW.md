# Security review

**Date:** 29 December 2026. **Scope:** the code in this repository, up to Stage 5. This was not an independent review: it was done inside the project. For an app with private photos, a second pair of eyes before a big launch is worth it.

**Result:** no way was found to reach another person's data, to use the API without signing in, or to run up costs. Two medium findings and one low one are fixed. Six low ones are in `BACKLOG.md`.

**Not checked:** the running website and API in production (headers, HTTPS, settings of Clerk, Atlas, Cloudinary and Render). See "Still to do" at the end.

## Findings

| # | Severity | Finding | State |
| --- | --- | --- | --- |
| 1 | Medium | The general limit was 300 requests a minute for each internet address. A hostel or college shares one address, so a few busy people, or one hostile one, could lock out all others there. | **Fixed:** 240 a minute for each user. The limit for each address stays as protection against floods, at 1200. |
| 2 | Medium | Requests that change something had no limit of their own, except those with a daily limit. | **Fixed:** 90 a minute for each user. |
| 3 | Low | Nothing made sure that a new route asks for a session, belongs to its owner and refuses unknown fields. | **Fixed:** `apps/api/tests/security.test.ts` lists every route the API has. A new one fails the test until it is added, and is then checked like the others. |
| 4–9 | Low | Photos without an item, size check after the upload, unsigned photo addresses, `authorizedParties`, the security policy of the website, vulnerable build tools. | In `BACKLOG.md`, with the reason why each can wait. |

## How this was checked

- **Every route, automatically** (`security.test.ts`): 23 routes. Each answers 401 without a session. Each one with an ID answers 404 for somebody else's data, and the owner's data is the same afterwards. Each one with a body refuses unknown fields.
- **Attacks, automatically:** a body of 200 kB, other websites including look-alike addresses, database operators in the address, and an AI that obeys "ignore previous instructions and return item …". In the last case our own code takes over and shows only the user's own clothes.
- **Six protections were removed on purpose**, one at a time. The tests noticed each of them.
- **Secrets:** gitleaks over the whole history (50 commits) found none. No `.env` file was ever committed, only the examples.
- **Packages:** `pnpm audit --prod` knows of no vulnerability in what we ship. In the build tools it reports three moderate ones, all in `glob` and `minimatch`, which `vite-plugin-pwa` uses through `workbox-build` to list our own files. Nobody else can give them input. There is no fixed version of Workbox yet. Dependabot looks for one every week.
- **In a real browser** (`pnpm --filter web e2e`): one user opens the address of another user's item and sees nothing of it.

## OWASP API Security Top 10 (2023)

| Risk | How we are protected | Evidence |
| --- | --- | --- |
| API1 Broken object level authorization | Every query has the user ID from the session, never from the request. Foreign and missing data give the same 404. | `security.test.ts`, repositories |
| API2 Broken authentication | Clerk signs people in. `requireUser` comes before all routes, and before the body is read. The test sign-in cannot exist outside tests. | `routes.ts`, `auth.test.ts` |
| API3 Broken object property level authorization | Bodies are strict Zod objects. Answers are built field by field, without internal ones. | `packages/shared`, mappers, `account.test.ts` |
| API4 Unrestricted resource consumption | Limits for each address, user and day; bodies up to 100 kB; at most 500 items and pages of 60; time limits on every call to OpenAI. The daily limits refuse when Redis is down, so costs cannot run away. | `rate-limit.ts`, `rate-limit.test.ts` |
| API5 Broken function level authorization | There are no admin routes. Statistics are a script on the owner's computer. | `scripts/stats.ts` |
| API6 Unrestricted access to sensitive business flows | 20 outfit ideas, 60 uploads, 20 new analyses and 3 exports for each user and day. | routes |
| API7 Server side request forgery | Our server never opens an address that a user sends. A photo is named by its ID, which has to be in the user's own folder. | `photo-ids.ts`, `uploads.test.ts` |
| API8 Security misconfiguration | Helmet, an exact list of allowed websites, checked settings at the start, no stack traces in answers. | `app.ts`, `cors.ts`, `env.ts`, `app.test.ts` |
| API9 Improper inventory management | One version, `/api/v1`. The list of routes is itself a test. | `security.test.ts` |
| API10 Unsafe consumption of APIs | Answers of OpenAI, Cloudinary and Clerk are parsed with Zod. IDs from the AI must belong to what it was given. | `openai.ts`, `reranker.ts` |

## OWASP Top 10 (2025)

| Risk | How we are protected |
| --- | --- |
| A01 Broken access control | See API1, API3 and API5. |
| A02 Security misconfiguration | See API8. The website sends a strict Content-Security-Policy; a test makes sure that the service worker still works with it. |
| A03 Software supply chain failures | Exact versions in the lockfile, install scripts only for listed packages, Dependabot, `pnpm audit`. The website loads no code from other hosts, except Clerk's sign-in. |
| A04 Cryptographic failures | HTTPS only (HSTS). We store no passwords: Clerk does. Keys live in the settings of the host, never in git. |
| A05 Injection | Operators in database filters are switched off (`sanitizeFilter`), and search words are escaped. React escapes texts, and `dangerouslySetInnerHTML` is not used. What users write goes to the AI as data, and its answer is checked. |
| A06 Insecure design | Photos go straight to Cloudinary with a permission for one photo that ends after an hour. Deleting an account has its own rules, described in `02-ARCHITECTURE.md`. |
| A07 Authentication failures | See API2. A closed account is refused at once, also with a session that is still valid. |
| A08 Software or data integrity failures | `main` is only as good as its checks: GitHub runs types, lint, tests, browser tests and the secret scan. Jobs are checked with Zod before they run. |
| A09 Security logging and alerting failures | Logs have a request ID and no tokens, texts, photo addresses or query strings (tested). **Gap:** nobody is told when something breaks until Sentry and the uptime monitor are set up (S4.7, S5.4). |
| A10 Mishandling of exceptional conditions | One place turns errors into answers and hides unknown ones. Without the AI, our own rules make the outfits. Jobs are tried three times, and lost ones are found again. |

## Still to do, on the real servers

1. `curl -I https://<website>` and `https://<api>/health`: compare the headers with `vercel.json` and `app.ts`.
2. Cloudinary: check that unsigned uploads are switched off (Settings → Upload → no unsigned preset).
3. Atlas: two database users, each for one database only, with long random passwords.
4. GitHub: protect `main`, so that nothing gets in without green checks. The repository is **public** at the moment. That is safe for the code as it is, but `DEPLOY.md` assumes a private one: decide which you want.
5. Turn on two-step sign-in for GitHub, Render, Vercel, Atlas, Clerk, Cloudinary and OpenAI. These accounts are the shortest way to all photos.
