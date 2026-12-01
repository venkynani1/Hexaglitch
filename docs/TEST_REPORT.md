# Test report

Run in the build sandbox against the real migrations on in-process Postgres 16 (PGlite), with the exported production site in headless Chrome. The database is now deployed on Supabase (see "Live database checks"); the browser suite and the 160-bot simulation numbers are from the local run. Nothing was run on physical phones.

## Results

| Suite | Result |
|---|---|
| Challenge bank validation | Challenge bank: W0=6  W1=40  W2=28  W3=60  W4=91  W5=40 total=265 — all valid |
| Engine acceptance tests | 133 passed, 0 failed |
| Browser end-to-end (4 phones, host, projector) | 43 passed, 0 failed |
| Whole-event simulation | see below |

### Simulation (160 players, 40 squads, host, projector over HTTP)
```
players 160, squads 40, world length 25s, duration 204s
requests 23657 (116/s), failed 0
latency ms: p50 6  p95 47  p99 175  max 1252
✓ automatic phase sequence: COUNTDOWN → WORLD_1 → WORLD_2 → WORLD_3 → WORLD_4 → WORLD_5 → RESULTS → WINNER_REVEAL
✓ all 40 squads on the final board
✓ board ordered by points, then recorded time
✓ every total equals solved × points per world
✓ zero failed requests
top 3: Atomic Sparks 5400 | Electric Titans 5175 | Electric Wizards 5150
```

## Live database checks (Supabase, Mumbai, shared free-tier project)

- Migrations and seed applied: 265 challenges, 41 rank tables (820,000 rows), database about 86 MB. All tables RLS-locked; a direct table read with the public key returns nothing; 19 `hx_*` functions callable, 0 internal ones exposed.
- A full automatic event (160 bot players, 40 squads, 30-second worlds) ran to COMPLETED on the live database with no host input after START.
- That run found a real defect: Supabase rejects `DELETE` without `WHERE` for API sessions, so START/reset/wipe failed. Fixed (`where true`) and re-verified live.
- Server-side cost per `hx_state` call, measured inside the database: 1.1–2.7 ms during worlds, 4.3 ms during the reveal (was 20 ms before the final board was cached in migration 0003). At ~80 polls per second that is roughly 0.2 CPU-seconds per second.
- **Throughput from real networks is still unmeasured.** The test machine reaches Supabase through a proxy that capped it near 30 requests per second with ~350 ms round trips, so its numbers say nothing about the venue. Run `scripts/sim.mjs` from an office laptop on the venue Wi-Fi before the event.

## Acceptance checklist

| Item | Status | Evidence |
|---|---|---|
| Concurrent registration | Pass | 160 parallel registrations, unique tokens |
| Squad creation and joining | Pass | engine + browser |
| Duplicate role prevention | Pass | 3 simultaneous claims → 1 winner; unique index |
| Group selfie upload, crop, consent | Pass (file upload) | browser test; **live camera capture not testable headless** |
| Photo consent and access control | Pass | 9 engine checks |
| Pass PNG and PDF download | Pass | files written and verified in Chrome |
| Mobile keyboard usability | **Not verified** | layout follows the visual viewport; needs real iOS/Android |
| Semantic ranking correctness | Pass | rank equals precomputed GloVe rank; unknown words rejected |
| Password puzzle solvability | Pass | 28 puzzles solved server-side; browser and server validators agree |
| Challenge-bank validity | Pass | 265 challenges |
| Correct answer evaluation | Pass | every accept-list entry accepted, garbage rejected, all 91 Paradox District answers played |
| Automatic next question | Pass | engine + browser |
| Round timer accuracy | Pass (logic) | phases chain on stored timestamps; intro 8 s + exact duration |
| Automatic world transitions | Pass | simulation: no host input after START |
| Pause and resume | Pass | time shifted by pause length; recorded time excludes it |
| Score integrity | Pass | totals equal sum of accepted answers; no double resolution |
| Time-based tiebreakers | Pass | lower recorded time ranks higher; shared ranks; zero-score rule |
| Network recovery | Partial | session restore, PIN rejoin, retry-safe submits pass; **real flaky Wi-Fi not tested** |
| Host dashboard recovery | Pass | stateless dashboard; timeline is server-side |
| Projector synchronisation | Pass | all layouts rendered in the browser test |
| Winner reveal and replay | Pass | staged server-side; replay leaves scores identical |
| Achievement card and poster download | Pass | browser test |
| Uninterrupted 60-minute simulation | **Not run** | ran a ~3.5-minute compressed event; full-length run needs the deployed system |
| Load test on the deployed app | **Partial** | full event completed on live Supabase; network throughput not measurable from the build machine |

## Known limits and open items

1. The database shares a free-tier Supabase project with the Onboard Goodies app (project limit reached). Event load lands on that database; free projects also pause after a week without activity.
2. Real concurrency: in-process Postgres runs one statement at a time, so row-lock paths (join, role claim, scoring) are proven by constraint, not by true parallel load.
3. Device coverage: only desktop Chrome in phone emulation. iOS Safari and mid-range Android need a hands-on pass (camera capture, keyboard, downloads).
4. Scoring balance is uncalibrated: 100 points for a semantic word against 25 for a connection puzzle is the spec default. Playtest with two or three squads and adjust points in the host dashboard.
5. Semantic City difficulty: GloVe neighbours are sometimes odd (e.g. "keyboard" ranks musical instruments highly). Category hint appears after 12 guesses and first letter after 25 to keep squads moving.
6. Recovery PINs are stored in plain text inside an RLS-locked table (low-value, event-scoped).
7. Reference images were not available; the visual identity is original SVG artwork built from the written brief.
8. Personal avatar photos stay on the player's own phone and are not shown to others.
