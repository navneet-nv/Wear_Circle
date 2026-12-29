# WearCircle

Photograph your clothes, describe where you are going, and get complete outfits made only from what you own.

## Run it locally

You need Node 26, pnpm (`npm install -g pnpm`), Docker Desktop, a Clerk application, a free Cloudinary account and an OpenAI API key with credit.

To look at the public page only, run `pnpm install` and `pnpm --filter web dev`. It needs no keys.

```powershell
docker compose up -d                            # MongoDB and Redis
pnpm install
Copy-Item apps/api/.env.example apps/api/.env   # set MONGODB_URI=mongodb://localhost:27017/wearwise_dev and the Clerk, Cloudinary and OpenAI keys
Copy-Item apps/web/.env.example apps/web/.env   # fill in the Clerk publishable key
pnpm dev
```

The web app is at http://localhost:5173 and the API at http://localhost:4000.

| Command | What it does |
| --- | --- |
| `pnpm verify` | Typecheck, lint, tests and build. Must pass before a task is done. |
| `pnpm --filter api ai:smoke "C:\photos"` | Tag your own photos with the real AI. Needs only the OpenAI key and uses a little credit. |
| `pnpm format` | Format every file |
| `pnpm --filter api test` | API tests only. Needs Docker running (the first run downloads MongoDB, about 900 MB) |

If Windows blocks the downloaded MongoDB (`spawn UNKNOWN`), let the tests use the one from Docker. Run this once, then restart VS Code: `setx TEST_MONGODB_URI mongodb://localhost:27017`

Do not keep this folder inside OneDrive or another synced folder: `node_modules` has tens of thousands of files.

## Where things are

- `apps/api`: Express API
- `apps/web`: React app
- `packages/shared`: Zod schemas and types used by both
- `docs/DESIGN.md`: how the website should look and move
- `docs`: the build plan. Start with `docs/00-BUILD-PLAN.md`; deployment is in `docs/DEPLOY.md`.
