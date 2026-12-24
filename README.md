# WearWise

Photograph your clothes, describe where you are going, and get complete outfits made only from what you own.

## Run it locally

You need Node 26 and pnpm (`npm install -g pnpm`), a MongoDB database (Atlas, or `docker compose up -d`) and a Clerk application.

```powershell
pnpm install
Copy-Item apps/api/.env.example apps/api/.env   # fill in MONGODB_URI and the two Clerk keys
Copy-Item apps/web/.env.example apps/web/.env   # fill in the Clerk publishable key
pnpm dev
```

The web app is at http://localhost:5173 and the API at http://localhost:4000.

| Command | What it does |
| --- | --- |
| `pnpm verify` | Typecheck, lint, tests and build. Must pass before a task is done. |
| `pnpm format` | Format every file |
| `pnpm --filter api test` | API tests only (the first run downloads MongoDB, about 900 MB) |

Do not keep this folder inside OneDrive or another synced folder: `node_modules` has tens of thousands of files.

## Where things are

- `apps/api`: Express API
- `apps/web`: React app
- `packages/shared`: Zod schemas and types used by both
- `docs`: the build plan. Start with `docs/00-BUILD-PLAN.md`; deployment is in `docs/DEPLOY.md`.
