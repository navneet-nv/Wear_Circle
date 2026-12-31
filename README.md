<div align="center">

<img src="apps/web/public/favicon.svg" width="72" alt="">

# WearCircle

**Never wonder what to wear again.**<br>
Photograph your clothes, say where you are going, and get complete outfits made only from what you own.

[![Checks](https://github.com/navneet-nv/Wear_this-/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/navneet-nv/Wear_this-/actions/workflows/ci.yml)

**[Open the app](https://wear-this-seven.vercel.app)** &nbsp;·&nbsp; [How it chooses](#how-it-chooses-an-outfit) &nbsp;·&nbsp; [Under the hood](#under-the-hood) &nbsp;·&nbsp; [Run it yourself](#run-it-yourself)

<a href="https://wear-this-seven.vercel.app"><img src="docs/images/occasions.webp" width="100%" alt="The home page of WearCircle. For each occasion it shows another outfit on another cloth: a pink kurta on yellow bandhani for a haldi, a Nehru jacket on wine-red silk for a reception, and more."></a>

</div>

Your friend's brother is getting married on Saturday. You own plenty of clothes, forget half of them, and end up in the same few.

Fashion apps often answer that with things to buy. WearCircle knows your wardrobe, understands sentences like _"cousin ki haldi, morning, outdoors"_, and puts together outfits you can wear tonight. It knows kurtas, sarees, sherwanis and juttis as well as jeans and blazers.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/app-dark.webp">
  <img src="docs/images/app-light.webp" width="100%" alt="Four screens on a phone: a wardrobe with kurtas, jackets and juttis; the question “Where are you going?”; the answer for a wedding, outdoors on a winter evening; and the reasons why the outfit works.">
</picture>

1. **Add your clothes.** Take a photo of each piece. AI reads what it is: the kind, colours, pattern, how formal and how warm it is, and what it suits. You can correct everything.
2. **Say where you are going.** Use your own words, in English or Hinglish.
3. **Get up to three outfits.** Each comes with a short reason and shows what it scored well on. Swap a single piece if you like, or give it a thumbs up or down.
4. **Press "I'll wear this".** WearCircle remembers the day, so it does not suggest the same outfit again next week.

If something is missing, it says so. With only slippers in the wardrobe, you get an honest sentence instead of a bad outfit for a wedding.

It runs in the browser and installs on Android and iPhone like an app, with a light and a dark look.

<sub>The screenshots show a sample wardrobe with drawings instead of photos.</sub>

## How it chooses an outfit

Asking a chatbot "what should I wear?" has a problem: it invents clothes you do not have. So here the AI does only what it is good at, understanding language and taste. Everything that must be correct is ordinary, tested code.

```mermaid
flowchart LR
    A(["Your words"]) --> B["<b>AI</b><br/>understands"]
    B --> C["<b>Code</b><br/>finds, combines,<br/>scores"]
    C -->|best 12| D["<b>AI</b><br/>chooses, explains"]
    D --> E(["Outfits"])
    C -.->|"if the AI fails"| E
```

1. **Understand.** The AI turns your sentence into facts: the occasion, dress code, season, time of day and who will be there.
2. **Find.** Rules remove what can never work, such as shorts at a puja or a sweater in May. The rest is ranked by how close it is to the occasion.
3. **Combine.** The code builds real combinations of what is left, with layers and accessories.
4. **Score.** Each outfit gets points:

   | Points | For |
   | ---: | --- |
   | 30 | Dress code |
   | 20 | Colours that go together |
   | 15 | Made for this kind of occasion |
   | 15 | Fits what you described |
   | 10 | Right for the season |
   | 5 | Not worn lately |
   | 5 | Your earlier ratings |

5. **Choose and explain.** The AI picks from the best twelve and writes the reasons.

**The AI cannot make up clothes.** It never sees a database ID. It gets a numbered list and may only answer with numbers from it, and the code checks each one. If the AI is slow, down or answers nonsense, the scores decide and you still get outfits.

**Colours are judged the way eyes see them**, in the OKLCH colour space. Festive clothes have their own rule: pink with orange loses points at the office, but far fewer at a wedding.

## Your photos stay yours

A wardrobe is personal, so privacy is part of the design:

- **Photos skip our server.** They go from your phone straight to the image store, with a permission that is valid for one photo only.
- **The place, date and phone details** inside a photo are removed before it is stored.
- **OpenAI sees the clothes, not who owns them:** no name and no email address. It does not train its models on them.
- **No ads and no trackers.**
- **Your data is yours to take or delete.** One button downloads everything, another deletes the account with all its photos.
- **Nobody reaches the wardrobe of somebody else.** One test calls every route of the API without signing in, and asks for every kind of data as another user. A new route fails that test until it is covered.

The details are on the [privacy page](https://wear-this-seven.vercel.app/privacy) and in the [security review](docs/SECURITY-REVIEW.md).

## Under the hood

```mermaid
flowchart LR
    P["Phone or laptop<br/>React app"]
    P -->|questions| API["API<br/>Express 5"]
    P ==>|photos| C["Cloudinary<br/>stores photos"]
    API --> M[("MongoDB Atlas<br/>+ vector search")]
    API --> R[("Redis<br/>queue + limits")]
    R --> W["Worker<br/>BullMQ"]
    W --> M
    W -->|describes photos| O["OpenAI"]
    API -->|understands and explains| O
```

| Part | Built with |
| --- | --- |
| **Web app** | React 19, Vite, TanStack Query, Tailwind CSS 4, shadcn/ui. The moving cloth on the home page is a hand-written WebGL shader. |
| **API and worker** | Node 26, Express 5, Mongoose, BullMQ, Zod |
| **Shared code** | One package of Zod schemas gives the web app, the API and the AI the same types |
| **Services** | MongoDB Atlas, Redis, Cloudinary, Clerk (sign-in), OpenAI |
| **Runs on** | Vercel (web) and Render (API) |

TypeScript is strict everywhere, and everything that comes from outside is checked before it is used, including every answer of the AI.

**What is checked on every push**

- About 1,000 tests of the logic, the API and the pages
- Whole journeys in a real browser, on a laptop and a phone screen, from the first visit to deleting the account
- Automatic accessibility checks on the main pages
- A search for leaked keys

**How fast it is:** with 50 people looking around at once, 95 of 100 answers took 33 ms or less, and none of 4,086 requests failed. That was measured on a laptop, without the time that OpenAI needs. The [load test](docs/LOAD-TEST.md) has all numbers and what they do not say.

## Run it yourself

**Just looking?** The home page needs no keys:

```sh
pnpm install
pnpm --filter web dev
```

**The whole app** needs [Node 26](https://nodejs.org), pnpm (`npm install -g pnpm`), Docker, and keys from [Clerk](https://clerk.com), [Cloudinary](https://cloudinary.com) and [OpenAI](https://platform.openai.com). The first two have free plans. OpenAI needs a little credit.

1. Start the databases and install:

   ```sh
   docker compose up -d
   pnpm install
   ```

2. Copy the settings, then fill in your keys:

   ```sh
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env
   ```

   For the database from Docker, set `MONGODB_URI=mongodb://localhost:27017/wearcircle_dev`.

3. Start everything and open http://localhost:5173:

   ```sh
   pnpm dev
   ```

### Commands

| Command | What it does |
| --- | --- |
| `pnpm verify` | Types, lint, tests and build. Has to pass before anything is done. |
| `pnpm --filter web e2e` | Whole journeys in a real browser. Needs Docker, but no keys: Clerk, Cloudinary and OpenAI are replaced. |
| `pnpm --filter api ai:smoke "path/to/photos"` | Lets the real AI describe your own photos. Needs only the OpenAI key. |
| `pnpm format` | Formats every file |

<details>
<summary><b>Something does not work?</b></summary>

- **The first test run takes long.** It downloads MongoDB, about 900 MB.
- **Windows blocks that MongoDB** (`spawn UNKNOWN`). Let the tests use the one from Docker: run `setx TEST_MONGODB_URI mongodb://localhost:27017` once and open a new terminal.
- **Everything is slow, or files are locked.** Move the folder out of OneDrive or any other synced folder.

</details>

### Where things are

```text
apps/web          the React app
apps/api          the API and the worker
  src/ai            talks to OpenAI; a stand-in for tests
  src/modules       users, items, uploads, recommendations, ...
packages/shared   schemas, types and the list of clothes, used by both
load              load tests
docs              plans, decisions and guides
```

| Read this | To find out |
| --- | --- |
| [Architecture](docs/02-ARCHITECTURE.md) | How it is built, and the reason behind each decision |
| [Design](docs/DESIGN.md) | How it should look and move |
| [Deployment](docs/DEPLOY.md) and [runbook](docs/RUNBOOK.md) | How to put it online, and what to do when something breaks |
| [Android](docs/ANDROID.md) | The way to the Play Store |
| [Backlog](docs/BACKLOG.md) | What is known and can wait |

## Where it stands

The first version went online on 31 December 2026. It runs on free servers, so the first visit after a quiet while can take about a minute.

Next: its own domain, error reports, and the Play Store.

Found a bug or have an idea? [Open an issue](https://github.com/navneet-nv/Wear_this-/issues). For a security problem, please write to wear.circle.0@gmail.com instead.

---

<div align="center">
Made by <a href="https://github.com/navneet-nv">navneet-nv</a>
</div>
