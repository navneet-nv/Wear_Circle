# Load test

**Date:** 29 December 2026. **Where:** a laptop (20 processors, on mains power), with the database in Docker on the same machine. **What:** our real API, database, queues and sign-in check, with 100 users who own 200 pieces and have 60 answers each. The AI is replaced and answers at once.

**Result:** our own code and the database are fast enough. One real fault was found and fixed. **These numbers say nothing about Render yet:** its free plan has a small part of one processor and sleeps when idle.

## Numbers

The target is that 95 of 100 answers arrive within 300 ms and fewer than 1 in 200 requests fail.

| Scenario | Requests | 95 of 100 within | Failed |
| --- | --- | --- | --- |
| `browse.js`: 50 people look around for a minute | 4,086 (63 a second) | **33 ms** | 0 |
| `spike.js`: from 0 to 200 people in 30 seconds | 17,004 (279 a second) | **15 ms** | 0 |
| `recommend.js`: 10 people ask for outfits for 45 seconds | 422 (9 a second) | **123 ms** | 0 |

The plan says 5 minutes for each. These runs were shorter, because longer ones on a laptop show how it gets warm, not how the API behaves.

- **Memory:** no growth. 359 MB right after filling the database, 192 MB after the first two runs, 307 MB after the last.
- **Computing time for one request:** 1 ms for a page of clothes, 2.4 ms for a page of the history, 16 ms for outfits. So one processor of this laptop manages about 45 requests for outfits a second. The two calls to OpenAI take a few seconds more, but the server does other work meanwhile.

## What was found

1. **Fixed: now and then, a request got no answer.** Two of 16,876 requests failed in an early run. Node closes a connection that was unused for 5 seconds, and a request that arrives in that moment is lost. Clients that wait exactly that long lost 16 of about 1,500 requests. Render's proxy uses connections again, so users would have seen rare errors that no log explains. The API now keeps connections for two minutes (`apps/api/src/lib/http-server.ts`), and the same provocation loses none.
2. **Every query uses an index.** `apps/api/tests/query-plans.test.ts` lets MongoDB record everything that the routes and jobs do, and fails if one of them reads a whole collection.
3. **On battery, the same laptop missed the target by far:** 95 of 100 answers took up to 1.8 seconds in `browse.js`, instead of 33 ms. Compare only runs with the same power supply.

## Still to do, on the real server

- **Repeat the test there** once the API is on a paid plan (S5.5). It needs a test copy of the API, because the scenarios cannot sign in with Clerk, and the real one would pay OpenAI for every request.
- **Check that answers are compressed.** A page of clothes has 32 kB, and compressed only a fraction of it. Our API leaves this to Render, which lists Brotli as a feature: `curl -sI -H "Accept-Encoding: br" https://<api>/health` should show `content-encoding` on larger answers. If not, add the `compression` package.
- **Vector search** runs only on Atlas. Here, our own code compares the clothes instead, which is slower, so the real thing should be faster.

## How to run it

```powershell
docker compose up -d
pnpm --filter api load:server
# in a second window, from the main folder
docker run --rm -v "${PWD}/load/k6:/k6" -e API=http://host.docker.internal:4200 -e DURATION=1m grafana/k6 run /k6/browse.js
```

The server fills a database of its own, `wearcircle-load`, and empties it at every start. Your own data is not touched.
