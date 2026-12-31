# Deploying WearCircle

The API runs on Render and the web app on Vercel. Secrets live only in those dashboards and in local `.env` files.

First deployed on 31 December 2026, on free plans: https://wear-this-seven.vercel.app and https://wearcircle-api.onrender.com.

## Order of steps

The API and web app each need the other's URL, so go in this order.

1. **GitHub:** push this repository to a private repo. Wait for CI to pass, then protect `main` (Settings → Branches → require the `verify` and `secrets` checks).
2. **Atlas:** create a project of its own for the live website, with a free cluster in Singapore (`ap-southeast-1`). Atlas allows one free cluster per project, and test data and network rules stay apart this way. Add a database user that can only use `wearwise_prod`. Put the database name in the connection string: `...mongodb.net/wearwise_prod?...`.
3. **Cloudinary:** create a free account and copy the cloud name, API key and API secret. Nothing else needs to be set up there.
4. **Clerk:** create an application with Email and Google sign-in. Copy the publishable and secret keys.
5. **Render:** New → Blueprint → choose the repo. Render reads `render.yaml` and asks for the secret values. Use `http://localhost:5173` for `WEB_ORIGIN` for now. Copy the service URL.
6. **Vercel:** import the repo and set **Root Directory** to `apps/web`. Vercel may suggest running the API there too, as "services": skip that. Add the web variables below, then deploy. Copy the URL.
7. **Render again:** set `WEB_ORIGIN` to the Vercel URL. Render redeploys.
8. **Indexes:** production never builds indexes on boot. Run once, and again after any index change:

   ```powershell
   $env:NODE_ENV = 'production'; $env:MONGODB_URI = '<production connection string>'
   pnpm --filter api db:sync-indexes
   pnpm --filter api db:create-vector-index
   Remove-Item Env:NODE_ENV, Env:MONGODB_URI
   ```

   The other variables come from your `apps/api/.env`.

## Check that it works

- `https://<api>/health` and `https://<api>/ready` return 200.
- `https://<api>/api/v1/me` returns 401 as problem+json.
- On your phone: open the Vercel URL, sign in with Google, and see "Hello, your name".

## Before launch: privacy

The coding agent wrote the texts on `/privacy` and `/terms`, and the owner read them on 30 December 2026. They are not legal advice.

Done:

- **Contact address:** `CONTACT_EMAIL` in `apps/web/src/features/legal/contact.ts`. People write there about their data, so read it regularly.
- **Location:** the live Atlas cluster is in Singapore, as the policy says.
- **Name on the sign-in form:** changed in the Clerk dashboard. Clerk shows it on the form and in its emails.
- **Cloudinary backups:** automatic backup is off. Leave it off: Cloudinary would otherwise keep a copy of photos that people have deleted, and the policy would be wrong.

Still to do:

1. **Database user:** the live API still signs in as an Atlas admin. Make a user with only `readWrite` on `wearwise_prod`, put it into `MONGODB_URI` in Render, then delete the admin user.
2. **Try it once for real:** make a test account in production, add two photos, delete the account. Two hours later, the folder `wearwise/prod/users/<id>` in Cloudinary must be empty and the user gone from Clerk.

Whenever a new company gets data (Sentry, PostHog, an email service), add it to the list in `PrivacyPage.tsx`. Then add the date as a new version to `POLICY_VERSIONS` in `packages/shared/src/schemas/user.ts` and make it `CURRENT_POLICY`: everybody is then asked to agree again.

## API variables (Render → wearcircle-api → Environment)

| Variable | Value | Secret |
| --- | --- | --- |
| `NODE_ENV` | `production` (from `render.yaml`) | |
| `APP_ENV` | `prod` (from `render.yaml`) | |
| `LOG_LEVEL` | `info` (from `render.yaml`) | |
| `PORT` | Set by Render | |
| `WEB_ORIGIN` | The Vercel URL, for example `https://wearcircle.vercel.app` | |
| `WEB_PREVIEW_ORIGIN_PATTERN` | Optional. A regex for this project's preview URLs, starting with `^` and ending with `$` | |
| `MONGODB_URI` | Atlas connection string ending in `/wearwise_prod` | Yes |
| `CLERK_PUBLISHABLE_KEY` | Clerk → API keys | |
| `CLERK_SECRET_KEY` | Clerk → API keys | Yes |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary → API Keys | |
| `CLOUDINARY_API_KEY` | Cloudinary → API Keys | |
| `CLOUDINARY_API_SECRET` | Cloudinary → API Keys | Yes |
| `OPENAI_API_KEY` | OpenAI platform → API keys | Yes |
| `AI_VISION_MODEL`, `AI_TEXT_MODEL`, `AI_EMBEDDING_MODEL` | From `render.yaml` | |
| `EMBEDDING_DIMS`, `AI_REASONING_EFFORT` | Optional, 768 and `none` by default | |
| `REDIS_URL` | Filled in by Render from `wearcircle-redis` | Yes |
| `RUN_WORKER_IN_PROCESS` | `true` (from `render.yaml`) | |
| `WORKER_CONCURRENCY` | Optional, 5 by default | |

The Sentry variable joins this list in Stage 4.

Keep `WEB_PREVIEW_ORIGIN_PATTERN` specific to your own Vercel account name. A loose pattern such as `^https://.*\.vercel\.app$` would let anyone's Vercel site call the API from a browser.

## Web variables (Vercel → Settings → Environment Variables)

These are public: they become part of the browser bundle.

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `https://<api>/api/v1` |
| `VITE_CLERK_PUBLISHABLE_KEY` | The same publishable key as the API |

Vite reads them at build time, so redeploy after changing one.

## Choices to know about

- **Atlas network access:** Render's free plan has shared outgoing IPs, so the simple choice is `0.0.0.0/0` with a long random password and a database user limited to one database. When you move to a paid plan, replace it with the outgoing IPs shown in Render.
- **Free Render plan:** the API sleeps when idle and the first request after that is slow. Task S5.5 moves to an always-on plan.
- **Background jobs:** the free setup runs them inside the API, so they pause while it sleeps, and the free Redis can lose waiting jobs when Render restarts it. Render allows one free Key Value instance per workspace. Task S5.5 moves to a separate worker (about $7 a month) and a paid Redis (about $10 a month).
- **Content-Security-Policy:** `apps/web/vercel.json` allows `*.onrender.com` and Clerk's development domain. With a custom domain and Clerk production keys (S5.5), replace those with your exact API host and `clerk.<domain>`.
