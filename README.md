# HEXAGLITCH — The Ultimate Brain Race

Unlock. Decode. Dominate. A five-world multiplayer puzzle event for 100–150 people in one room: every player on their own phone browser, one host dashboard, one projector.

## How it is built

| Part | What | Where |
|---|---|---|
| Game engine | Postgres functions: event state machine, squads, five puzzle evaluators, scoring, tiebreaks | `supabase/migrations/` |
| Web app | Next.js + TypeScript + Tailwind, exported as a **static site** | `app/`, `components/`, `lib/` |
| Content | 205 validated challenges (about half tech-themed), 41 semantic rank tables | `content/`, `data/` |
| Tools | migrate, seed, bank validator, local API, tests, load simulator | `scripts/` |

Browsers call the `hx_*` database functions directly over Supabase's REST endpoint. Every table has row-level security with no policies, so answer keys, tokens and photos are unreachable except through those functions. All timing uses persisted server timestamps: the event advances even if the host closes the dashboard.

Routes: `/` players · `/host/` host dashboard · `/display/?k=…` projector · `/v/?id=…` pass verification.

## Run locally (no accounts needed)

```bash
npm install
npm run dev:api        # terminal 1: real migrations on in-process Postgres, port 54321
npm run dev            # terminal 2: http://localhost:3000  (host passphrase: host-secret-dev)
```

## Deploy

1. **Supabase**: create a project (or reuse one). Copy `.env.example` to `.env` and fill in the project URL, publishable key, the database connection string (Dashboard → Connect → Session pooler) and a host passphrase of your choice.
2. `npm run db:migrate` — creates tables and functions, sets the host passphrase, prints the projector path.
3. `npm run db:seed` — loads challenges and about 820,000 semantic rank rows (a few minutes, roughly 100 MB of the database).
4. `npm run build` — writes the static site to `out/`.
5. **Host `out/` anywhere that serves static files.** With Vercel: import the repo and set the two `NEXT_PUBLIC_…` variables. No server functions are used.
6. Open `/host/`, enter the passphrase, check "Question-bank health ✓", set date and venue.

### Cost and terms — check before the event

- Vercel's Hobby plan is for personal, non-commercial use. For a corporate event use a company Pro/Team account, or host `out/` on any internal web server, GitHub Pages or similar. The app has no dependency on Vercel.
- Supabase's free plan allows this use but pauses inactive projects and has shared compute. Nothing here has been load-tested on a real Supabase project yet. Run `scripts/sim.mjs` against your project (see below) at least a day before the event. If p95 latency is high, a one-month compute upgrade is the fix.
- No paid AI or third-party APIs are called at any point.

## Tests

```bash
npm run bank:validate   # every challenge: answers in range, password solutions proven, rank files present
npm run test:engine     # 115 engine acceptance tests on real migrations
npm run build && npm run test:ui    # 4 phones + host + projector play a whole event in headless Chrome
npm run test:sim        # 160 bots, 40 squads, full automatic event with short rounds
# Load-test the deployed project (resets the event first — never run during the real event):
API=https://YOUR.supabase.co KEY=publishable-key HOST_SECRET=... WORLD_SECS=120 node scripts/sim.mjs
```

Results are in `docs/TEST_REPORT.md`.

## Changing content

Edit `content/passwords.ts` or `content/puzzles.ts`, run `npm run bank:build`, then `npm run db:seed`. To change secret words edit `data/semantic-secrets.json` and rerun `scripts/build-semantic.py` (instructions in the file; GloVe 6B 100d, public-domain licence, runs offline).

## Privacy

Squad photos are compressed and re-encoded in the browser (strips EXIF/GPS), stored in the database, and only returned to the squad itself, or to others and the projector when the captain ticked consent. No facial recognition or external processing. The host can remove one photo, turn projector photos off, or delete all photos after the event. Password Prison strings are checked and discarded, never stored.
