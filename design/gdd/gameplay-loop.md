# Juragan — Gameplay Loop & Mechanics (living GDD)

> **Status: DRAFT v0.8 (2026-12-07): v0.7 (the as-built state of T0–T1, §3.7 and tier
> T1u) with its text brought in line with the build after a review (§15).** Written on request without section-by-section
> review (v0.1 base, v0.2 deeper systems and engagement design, v0.3 day/night cycle
> with phase challenges and events, v0.4 merged the deep code audit, v0.5 merged
> *Juragan — Complete Master GDD*: its second code audit, gameplay expansion, economy
> audit and rebalance, realistic starting capital and release governance). Per
> `.claude/rules/design-docs.md`, each of §4–§12 needs the user's approval before
> it is implemented. Mark a section `Approved` in §15 when it is.
>
> **Source of truth for gameplay.** Read §0 before changing any gameplay code
> (`src/game/tycoon/**`, `src/state/tycoon-store.ts`, `src/scenes/RestaurantScene.ts`,
> gameplay parts of `src/ui/hud.ts`). Update §13 (status) and §15 (decision log)
> in the same change that implements or alters a rule.
>
> **Money has one authority.** §7 is the binding financial specification. Where any
> other section implies a money rule that conflicts with §7, §7 wins and the other
> section is fixed. Numbers in §7 are starting hypotheses for the economy harness
> (§12.10), not playtest-validated truths.

---

## 0. Read me first

**How to use this document**

1. Find the system you are touching in §4–§11. Its **Rules**, **Formulas** and
   **Tuning** are binding; code must match them or this doc must change first.
2. Numbers in **Tuning** tables are starting values. They live in code as named
   data (one tuning module per system, e.g. `src/game/tycoon/tuning/*.ts`), never
   as literals inside logic (`.claude/rules/gameplay-code.md`).
3. Every system ships with its **Acceptance criteria** proven by unit tests, and
   pacing changes are checked with the pacing simulation (§12).
4. When a rule or number changes, record it in §15 with the reason.

**Status legend:** `[ ]` not started · `[~]` in progress · `[x]` done · `[!]` exists but broken.

**Guardrails (never break these)**

- **Offline never loses money.** Away time runs on *net* results (§7.6), so it can
  earn little, but a branch's offline result is clamped at ≥ 0 (loss protection,
  on by default). Away time never costs stock beyond the capped rules of §9.
- **No punishing streaks or fear-of-missing-out timers.** Missed days restart
  rewards gently or not at all; seasonal rewards come back later; no energy system.
- **No pay-to-win.** Real-money items are cosmetic or convenience with a free path,
  and the economy is balanced without them (§7.7). No paid stock, cash or power.
- **Active play is rewarded, idle play is never punished.** A player who plans and
  taps well earns more; a player who leaves the game open loses nothing they had.
- **Every purchase changes a number the player can see.** No dead upgrades (§6).
  Upgrades should change decisions or unlock strategies, not only inflate numbers.
- **Readable failure.** When something goes wrong (a walk-out, a bad review, a
  stock-out, a losing day) the HUD shows what happened, why, and how to fix it.
  The game never hides why a guest left, a dish failed or a branch lost money.
- **Recoverable failure.** A bad day, a failed challenge or an empty till is a
  setback with a recovery path (§7.2), never a deleted save or a dead end.
- **No chores.** Never make the player buy supplies one unit at a time or schedule
  every worker every day: reorder rules, templates and bulk actions come with the
  system that needs them, and managers automate what the player has mastered.
- **One crisis at a time.** The challenge director (§10.0) keeps overlapping
  problems within a pressure budget.
- **Hooks pull, they never trap.** Every engagement hook in §3.1 has a stated
  limit: natural stopping points at shift end, no loot boxes or paid randomness,
  push notifications opt-in and at most one a day, competitive scores capped per day
  so marathon sessions and spending don't decide rankings.
- **Opt-in risk.** Anything that can cost the player (loans, shift goals, contract
  deposits, ascension modifiers) is chosen, shows its worst case first, and never
  runs while offline.

### 0.1 Engineering contracts

Rules for *how* gameplay code is built, from the code audit (§2.1). They apply to
every system in this document; a system is not done until it meets them.

**A. Who owns which clock.** The Phaser frame loop renders; it does not own game timers.

| Work | Cadence | Notes |
|---|---|---|
| Render and animation | every frame | — |
| Agent simulation (`sim.ts`) | fixed step `SIM_HZ = 60`, accumulator, max 12 catch-up steps per frame, backlog capped at 2 s | done in step 1; before it a 1 s frame advanced only 0.25 s and dropped the rest (JUR-017) |
| Day clock, phases, challenges, events | from the same accumulated sim time | never from wall-clock frames |
| Satisfaction and rating | every `SAT_TICK_SEC = 5` s, from rolling metrics | never per frame (JUR-005) |
| Background branches, play-time stats | the same elapsed time the sim actually advanced | one time policy for everything (JUR-017) |
| Autosave | every 15 s and on lifecycle events (hide, close, prestige) | — |
| Difficulty | chosen mode only (§12.3); nothing auto-recalculates | dynamic scaling is removed (JUR-011) |

**B. One transition per tick.** Game rules are pure functions:

```
advance(state, dtSec, now, rng) → { state, events }
```

The store commits **once** per tick with `set((s) => …)` from the latest state, never
from a snapshot taken earlier in the same tick (JUR-001). No `Date.now()` or
`Math.random()` inside rules: time and randomness are passed in, so tests and the
daily seeded challenge (§10.6) are deterministic.

**C. One effective-parameters function.**

```
branchParams(branch, menu, branchId, bonus, mods) =
  base facilities → reputation, design, staff → phase and weekday (§4, §4.4)
  → active events and challenges (§10.2, §10.3) → difficulty mode (§12.3)
```

*As built:* `branchParams` in `economy.ts`; active events arrive as `mods`
(`eventMods` in `disasters.ts`). Difficulty modes don't exist yet (§12.3).

The visible sim, background income, offline income, the flow chart and every
estimate in the UI read this one function (JUR-007, JUR-016). Modifiers of the same
kind **multiply**; expired effects are ignored; each modifier is listed by name in
the flow chart so the player can see why a number changed.

**D. Customer lifecycle events.** The sim emits exactly these, and each statistic
or goal names the event that drives it (JUR-019):

| Event | Drives |
|---|---|
| `orderPlaced` | dish demand stats, stock use (§9) |
| `orderPrepared` | chef XP, burnt-dish checks (§6.2) |
| `orderDelivered` | waiter XP, wait time measured |
| `customerPaid` | revenue, `customersServed`, dish sales, reviews, tips, missions |
| `customerAbandoned` | walk-outs, 1★ review, rating, Lancar reset (§5.5) |
| `customerTurnedAway` | "turned away" in the shift report |

**E. Saves are a versioned contract** (JUR-002, JUR-020):

- `TYCOON_SAVE_VERSION` is checked on load; each older version has a migration.
- Every field of `GameState` has a validator; an invalid optional field is dropped
  **alone**, never the whole save.
- A round-trip test serialises a fully populated state and compares **every** field.
  Adding a field to `GameState` without parser and test coverage fails CI.
- `writeTycoon()` returns `{ ok: true } | { ok: false, error }`. Local and cloud save
  status are separate; a failed local save shows a non-blocking "Gagal menyimpan"
  indicator and retries with backoff.

**F. Estimates are calibrated.** For each stage in §12.5 a seeded benchmark runs
the agent sim for 20 in-game days and compares served guests and profit with the
analytic model. Tolerance ±10%; if parity is too costly, the analytic model must err
low (offline earnings must not be more generous than play) (JUR-016).

**G. Competitive scores are verified.** Any board that ranks players (§12.7,
§10.6) accepts only server-verified scores (§12.7) (JUR-021). The same goes for
rewards, purchases and anything else of real value: client simulation may drive play,
but valuable outcomes need server validation.

**H. Systems share one truth.**

- Menu and recipe definitions are the single source for ingredients, cook time,
  quality, price and station needs (§8, §9, §6.5).
- Stock is consumed by fulfilled orders (`customerPaid` / `orderPrepared`), never by
  the throughput estimate alone.
- Customer demand feeds marketing, purchase forecasts, kitchen load, staffing and
  finance from the same numbers.
- Weather and events act only through named modifiers in `branchParams`
  (C), each shown with its reason; no hidden penalties.
- Reputation and rating come from service, food, value, cleanliness and reliability
  outcomes (§5.5, §8.2), never from wealth alone.
- Offline time never simulates decisions the player couldn't make while away: it
  uses a simplified, disclosed policy (§7.6).
- Branch automation runs player-configured policies and reports exceptions (§11.3);
  it never makes opaque strategic choices.
- Every time-based system uses the shared clock (§4.6) and handles pause, offline,
  tab suspension, save/load and time-zone changes.
- Every new persisted field gets a versioned migration, a safe default and a test
  for old saves (E).

### 0.2 Feature status and definition of done

**Feature status.** Every system in §13 carries exactly one status; a data type, a
panel or a placeholder alone never counts as implemented.

| Status | Meaning | Evidence required |
|---|---|---|
| Released / verified | Accepted and available to players | passing automated tests + a documented manual test |
| Existing / active | Available and working in the current build | source path + a runtime test |
| Existing / gated | Code exists but is switched off or locked | feature flag or config + UI check |
| Existing / incomplete | Partial or placeholder | source and a reproducible test |
| In development | Work started, not accepted | commit/PR + incomplete test evidence |
| Implemented / unverified | Code looks complete, acceptance not passed | source review; runtime proof pending |
| Proposed | Design only | this document |

**Definition of done** for a major gameplay system. It is not done because its UI
exists. Before release it has:

1. a player-facing purpose and at least one meaningful decision;
2. inputs, outputs, costs, benefits, failure states and recovery paths written here;
3. integration with every system it affects (H);
4. feedback that explains consequences and suggests an action;
5. deterministic unit tests for its calculations and edge cases;
6. integration tests with the systems it depends on;
7. save/load and migration tests for any persisted state;
8. explicit tests for offline time and time manipulation;
9. mobile layout, touch, performance and accessibility checks;
10. a playable acceptance scenario showing an interesting choice, not busywork;
11. economy-harness or telemetry coverage for tuning (§12.10);
12. this document and its §13 status updated.

**Maintenance.** When a feature is implemented, removed, gated or redesigned: record
the commit and date in §13, move items between statuses, mark acceptance criteria
pass / fail / not tested, and never delete a known issue (§14) just because a fix
has been written; close it when the fix is verified.

### 0.3 Design principles and non-goals

**Principles** (every system answers to these):

1. Demand is earned through market fit, not granted only by a multiplier.
2. Ingredients matter, but stock management is concise and forgiving.
3. A bigger menu is not automatically better.
4. Marketing is a capacity and reputation decision, not a free income button.
5. The environment changes the best strategy and creates opportunities as well as threats.
6. A crisis is understandable, telegraphed and recoverable.
7. The live restaurant, background branches and offline time use compatible
   economic assumptions (§0.1 C, §7.6).
8. Automation removes repetitive chores and keeps strategic ownership.
9. Long play comes from mastery, variety and goals, not coercive timers.
10. Every new system answers: **what interesting decision does this create, and how
    will the player understand the result?**

**North-star test.** If a player can leave the warung running for ten minutes, come
back, buy the next upgrade and repeat without a strategic decision, the game is still
too passive. If the player must click every ingredient and staff member every
minute, it has become tedious. The target is between: a living business that rewards
planning, observation, adaptation and long-term strategy.

**Non-goals**

- No clicker: orders are never tapped one by one to be served.
- No simulating every grain of rice or every second of staff movement.
- No mandatory online play, and no catastrophic offline spoilage or bankruptcy.
- No dozens of currencies or opaque multipliers.
- No failure that permanently destroys a save.
- No PvP or competitive boards until server-side score integrity exists (§0.1 G).
- No complex system made mandatory before the player understands the basic loop.

---

## 1. Vision and pillars

*Juragan* is a warung tycoon: grow a roadside cart into a Nusantara-wide chain.
The current build is a smooth idle game that runs out of decisions after about
30 minutes. This design turns it into a **management game with a living shift**,
real trade-offs, and a long arc.

**Product direction.** Turn Juragan from a passive build-and-wait loop into a living
Indonesian restaurant-business simulation, where the player keeps making meaningful
decisions about **who to attract, what to sell, how to source and prepare it, how to
serve, how to answer local conditions, and how to grow a sustainable business**. The
player is an owner-operator first and a strategic business leader later; complexity
comes from readable trade-offs, never from chores (§0.3).

| Pillar | Means in play |
|---|---|
| **A warung that feels alive** | Guests have types, budgets and patience; staff have names, skills and stamina; the day has a rhythm of rushes and quiet. |
| **Every rupiah is a decision** | Income is *net profit*: ingredients, wages, rent, utilities and waste are real (§7), so hiring, pricing, buying and upgrading are trade-offs. |
| **Busy hands, calm heart** | Hands-on actions during a shift pay off; leaving the game open still runs the warung, just less sharply. |
| **Dari gerobak ke waralaba** | Five cities, rival warung, managers that automate what you mastered, and a franchise prestige loop for the long run. |

**Player experience targets**

| Horizon | Something to look forward to |
|---|---|
| Next 60 s | A rush, a critic, a tip, a stove finishing, a guest about to walk out |
| This session (10–20 min) | Finish today's shift with 3 stars, complete a contract, afford the next upgrade |
| Next few sessions | Open the next branch, beat the rival's rating, unlock the next city |
| Weeks | Franchise prestige, perk tree, achievements, seasonal festivals, leaderboards |

Decision density target in active play: **a meaningful choice at least every 60–90 s.**

**Hook model.** The game holds attention through four needs, each served by
several systems (details in §3.1):

| Need | The player feels | Served by |
|---|---|---|
| Competence | "I'm getting good at this" | shift grades, Lancar streak, trials, cook-offs, ascension |
| Progress | "I'm almost there" | the Next-up widget, reputation, dish stars, contracts, city mastery |
| Discovery | "What will happen today?" | rare guests, critics, recipe R&D, forecasts, dilemma events |
| Belonging | "These are *my* people" | named regulars and staff, the rival, leagues, the warung's own name and look |

---

## 2. As-built baseline (updated 2026-12-07, after T0, T1a–T1h, price tiers, the T1 exit and U1: PRs #3–#14 and `feat/t1u-keuangan`)

What the code does today, so changes can be measured against it. The pre-T0 numbers are
kept in *Playtest findings (2026-12-06)* below, because §7.0 and §13 refer to them.

- **Economy** (`economy.ts`, `ledger.ts`): guests/min = slowest of arrivals, seating,
  kitchen, service. Base arrivals 6/min × parking × billboard × interior × rating
  factor × **price demand** (§5.4 first version: the guests' budget against the average
  bill) × phase traffic (live sim). Each sale books its ingredients (42% of the dish's
  price at its level) so cash keeps gross − COGS; at 02:00 the day's wages, rent,
  utilities, upkeep and cleaning are charged and a day statement is kept (§7).
- **Start** (§7.1, `startModes.ts`): chosen on the first-play sheet. Default: a rented
  Kemang stall (stove 1, 4 seats, the owner cooking), Rp10.5m cash and a Rp12m family
  loan repaid Rp600k a week; hiring the first helper opens it. Four modes, each with a
  no-debt version.
- **Prices**: real-scale equipment, lots, hiring fees, recipes and branches (§7.1 as
  built). Dishes: 10, price +8%/level and ×1.2 per star (§8.1), upgrade cost ×1.55/level.
- **Juragan level** (§8.2): from Juragan points (1 per Rp1,000 of net profit, missions,
  the day-7 gift), 25 levels; no price bonus, no cash gift.
- **Service**: per-guest patience, walk-outs, 1–5★ reviews, a Bayesian branch rating
  that drives arrivals and the guests' budget, a door queue during rushes.
- **Calendar**: one shared clock, 620 s days (06:00–02:00 open, 02:00–06:00 closed),
  five phases with traffic, 28-day months, seasons, the closing summary with the day's
  net result, rushes scheduled by phase, weekday and location.
- **Engagement**: Misi Harian (5 a day, cash in fixed era bands plus Juragan points),
  Jalan Juragan goals, a calendar-locked 7-day gift, tips capped at 5% of the day's
  sales, rush challenges rewarded from the branch's net profit, kitchen fatigue and
  burnout from real load.
- **Money trouble** (§7.2): a low-cash warning, Mode Pemulihan below zero, selling
  equipment, closing a branch for now, letting staff go, a rescue loan.
- **Offline** (§7.6): each open branch's net per minute × 40% (more with an office),
  2 h cap, never negative.
- **Explaining money** (§3.6, §3.7): a "what limits my warung" line atop Bangun, Staf
  and Menu; before → after on every purchase card; estimate vs actual for each closed
  day; per-branch price tiers per dish (§5.4); *Keuangan* opens from the cash and holds
  every money view (U1).
- **Saves**: versioned (v13), round-trip tested, reload resume via sessionStorage;
  startup reads the device save first and syncs the cloud in the background.
- **Tooling**: `npm run sim:economy` (the §12.10 harness), CI on every PR (typecheck,
  lint, unit tests, build), Vercel Web Analytics in production builds.

**Harness findings (2026-12-07, after T1g; net margin of sales):** untouched starting
stall ≈ break-even; cautious play ~13%; a payback optimiser ~58% by day 30 (~65% once
the bot tunes price tiers; the 8–18% band waits on Tier 2's waste, fees and guest types,
§14 T1-2); reckless hiring −52%. Every starting
mode, with or without debt, plays into profit within four game weeks. A fully built
warung with a full menu stays profitable. Scenario E-F recovers within 7 game days.

**Released vs gated** (from the second audit, §2.2):

| Feature | State | Player sees |
|---|---|---|
| Jakarta (Kemang, Gambir/Monas, Kota Tua, Ancol) | released | playable |
| Bandung, Yogyakarta, Surabaya, Bali (12 locations) | gated (`comingSoon`) | map preview only |
| Design / customisation | gated (`FEATURES.design = false`) | "coming soon" teaser |
| Weekly leaderboard | gated | "SOON" tab |
| Real-money purchases | gated (no production provider) | shop visible, purchase can't complete |
| Server reconciliation (`reconcile-idle`) | stub, not called | — |

**Playtest findings (2026-12-06 pacing sim, near-optimal player; before T0, kept for history):**

- All 4 Jakarta branches fully built by **0h33m**; afterwards no purchase raises
  income. Rep Lv 20 at 14 h and Lv 25 at ~800 h come from waiting alone.
- Each branch becomes **arrival-bound** (~37 guests/min cap), making kitchen,
  dining, staff, tools, terrace and staff room upgrades worthless.
- **Unlocking a dish lowers income** once existing dishes are upgraded (random
  dish choice averages the bill down). Mission `menu_3` pushes players into it.
- **No costs**: the early game is tight (one-time exponential prices) and the late
  game is a snowball (gross sales kept in full, income-scaled rewards). See §7.0.
- Broken systems: see §14.

### 2.1 First code audit (2026-12-06)

A static code audit of `main` at `675d277` ("Juragan — Deep Code Audit & Game QA
Report", 25 findings JUR-001 to JUR-025) was merged into this document. The
findings below were re-checked against the code on 2026-12-06 and confirmed; most
are now fixed (§14 Status):

- `tickDifficulty()` runs every frame and commits several updates from one stale
  snapshot; on a fresh save dynamic scaling recalculates every frame and can undo
  the disaster bookkeeping, so a health inspection can be re-emitted every frame (JUR-001).
- `parseState()` drops `globalProgression`, `activeDisasters`, `lastDisasterCheck`,
  branch `satisfaction` and two statistics fields on every reload (JUR-002).
- Satisfaction maps dish level 5 to 0 stars (`floor((level − 1) / 5)`) (JUR-004).
- `RestaurantSim.update()` caps a frame at 0.25 s and discards the rest (JUR-017).
- Every MP3 in `public/assets/audio/` is the same 40-byte placeholder (JUR-025);
  commit `e6caac2` wrongly described them as sampled sound files.

**Consequence for the build order:** no new progression content until the state
lifecycle and system integration are fixed. That stability work is Tier 0 (§13).

### 2.2 Second audit (*Complete Master GDD*, 2026-12-07)

A second repository audit (static review of a ZIP taken after steps 1–5; its tests
were counted, not run) found 14 issues, numbered JUR-001…014 in that document. They
are imported here as **A2-001…A2-014** so they don't collide with the first audit;
§14 lists each with its status and the section that resolves it. The new ones are:

- **A2-001** startup awaits Supabase auth and cloud hydration before Phaser starts,
  with no timeout: a stalled request leaves the player on the boot splash.
- **A2-006 / A2-007** `applySignature()` discards every style change and restores
  only the first table and stove. Dormant while Design is gated; must be fixed and
  tested before Design is enabled.
- **A2-008** the analytic model averages cook time without the specialty weight the
  sim uses, so estimates drift from play as menus diversify (sharpens JUR-016).
- **A2-009** Misi Harian size guest targets from the busiest branch but money targets
  and rewards from the whole chain, so difficulty is uneven with several branches.

The audit's verdict is adopted: *the game doesn't mainly need more mechanics; it
needs the current ones transparent, consistently balanced and reliable, and its
content promises aligned with what is released.* That verdict orders Tiers 0–1.

---

## 3. The loops

```mermaid
flowchart TD
  subgraph Moment["Moment (seconds)"]
    A[Guests arrive by type] --> B[Seat / queue at door]
    B --> C[Order → cook → serve]
    C --> D{Waited too long?}
    D -- no --> E[Pay + review + tip]
    D -- yes --> F[Walk out + bad review]
    H[Hands-on actions] --> C
  end
  subgraph Shift["Shift (one in-game day ≈ 10 min)"]
    P[Prep: menu, prices, stock] --> Q[Lunch peak / dinner peak / events]
    Q --> R[Shift report: profit, rating, stars]
  end
  subgraph Growth["Growth (hours)"]
    S[Upgrade, hire, train, expand] --> T[New branches, cities, rivals]
  end
  subgraph Legacy["Legacy (days–weeks)"]
    U[Franchise prestige] --> V[Perk tree, harder rivals, new run]
  end
  E --> R
  F --> R
  R --> S
  T --> P
  T --> U
  V --> P
```

1. **Moment loop:** keep guests happy while the kitchen and staff keep up. Fail
   states are local and visible (a walk-out, a burnt dish, a stock-out).
2. **Shift loop:** plan before the day, react during peaks and events, read the
   report after. The report is the main feedback: *why* profit went up or down.
3. **Growth loop:** spend profit on capacity, quality and reach. Every upgrade
   relieves a specific bottleneck shown in the flow chart.
4. **Legacy loop:** sell the chain for Bintang Juragan, buy permanent perks, and
   start a faster, harder run.

### 3.1 Engagement architecture

Every hook below names the system that delivers it and the limit that keeps it fair.

| Hook | Mechanic | Cadence | Limit |
|---|---|---|---|
| Goal gradient | **Next-up widget**: the HUD always shows the 3 nearest goals with bars (rep level, next dish star, a contract, a regular's request, a daily mission). At least one bar should be ≥ 60% full at any time in normal play. | constant | goals never expire while offline |
| Variable reward | rare guests (VIP, critic, influencer, *tamu misterius* with a recipe hint), recipe discoveries (§8.5), market swings (§9), event deck (§10.3) | every few minutes | no paid randomness; odds shown in a help screen |
| Unfinished business | multi-shift contracts, regulars' requests, R&D timers, rival duels; the shift report ends with a **"Besok"** (tomorrow) preview | every session | deadlines extendable once; nothing lost for being away |
| Mastery | shift stars, Lancar streak (§4.2), trials and the daily seeded trial (§10.6), cook-offs (§11.5), Tantangan (§12.8) | every shift | difficulty is chosen, never hidden |
| Collection | Buku Resep (recipes), guest album, regular album, city mastery, achievements, cosmetics | long | all obtainable by play |
| Social standing | rival Koh Hendra (§11.4), weekly league (§12.7), daily trial board | weekly | league score capped per day; opt-in |
| Anticipation | prep forecast (§4.1) names tonight's likely challenge, the week calendar (§4.4) fixes weekly highlights (Malam Minggu, Pasar Malam, Car Free Day), festival calendar | daily | forecasts are honest (stated accuracy) |
| Ownership | warung name, design and signature looks, staff you hired, trained and named | always | — |

**Natural stopping points.** The shift report (§4) is the session's resting beat:
it summarises, shows "Besok", and offers *Lanjut* (next day) or *Istirahat* (pause
the clock). Pausing never costs anything.

### 3.2 Challenge ramp: one new pressure per stage

Each stage adds **one** new problem, the **tool** to beat it, and a **mastery
check** that opens the next stage (money alone never does). A mentor beat (§11.4)
introduces each pressure.

| Stage | New pressure | New tool | Mastery check to advance |
|---|---|---|---|
| Gerobak (0–45 min) | impatient guests | Turun Tangan actions, tools upgrades | first 3★ shift |
| Warung (45 min–4 h) | lunch-peak overflow | seats, staff schedules, Lancar streak | a 3★ rush challenge |
| Rumah makan (4–8 h) | thin margins: wages, rent, ingredient prices | price tiers, suppliers, menu slots | a 7-day week with positive net profit every day (§7) |
| Jakarta finale (8–12 h) | rival Koh Hendra and the critic | rating, regulars, marketing | win the Jakarta Festival Kuliner |
| Waralaba (12–40 h) | too many branches to watch | managers, promotions, loans | every branch ≥ 4.0★ for 3 days |
| Each new city | different tastes and weather | taste profiles, R&D variants | that city's festival win |
| Juragan besar (40–80 h) | 5★ critics, league rivals | staff mastery, recipe mastery perks | reach league tier Emas |
| Prestige runs (80 h +) | self-chosen modifiers | perk tree | Tantangan level 6, 12, 18 |

**Eras.** The stages group into five eras, each with its own kind of difficulty:
early survival, then forecasting and staffing, then multi-branch cash flow.

| Era | Stages | The player learns | Era goal |
|---|---|---|---|
| 1 · Warung pertama | Gerobak, Warung | service, the first menu, the first supplier, stock levels, revenue ≠ profit | several days in a row of positive net profit |
| 2 · Favorit kampung | Rumah makan, Jakarta finale | guest types, positioning, specials, rivals, loyalty, weather | a top-rated neighbourhood warung with a stable customer base |
| 3 · Grup lokal | Waralaba (Jakarta) | branches with different markets, supplier contracts, managers, training | two or more profitable branches with distinct strategies |
| 4 · Merek regional | each new city | central kitchen, brand standards vs local adaptation, regional content | a recognisable regional chain |
| 5 · Juragan besar | Juragan besar, prestige | contracts, flagship stores, seasonal campaigns, mastery | rotating seasonal and city challenges, no endless inflation |

The business starts as a tiny rented stall (§7.1), so *Gerobak → Warung → Rumah
makan* is a real change of scale, not just another lot.

**As built (T1e), until stages and mastery checks exist:** the era comes from what the
game tracks today (`eraFor` in `progression.ts`): Juragan Lv 1–6 → Era 1; Lv 7+ with one
branch → Era 2; two or more branches → Era 3; branches in two or more cities → Era 4;
Lv 20+ → Era 5. It sizes reward cash (§7.7). Replace it with the stage table above when
stages ship.

### 3.3 First session script (FTUE)

Target: a new player feels competent, sees a problem, solves it, and leaves
wanting tomorrow — inside 20 minutes.

| Time | Beat | Teaches |
|---|---|---|
| 0:00 | Name the warung, pick Pak/Bu Juragan, pick a starting mode (§7.1) | ownership |
| 0:30 | Guided first step: hire the first helper, and the stall opens (the stove, seats and the owner-cook come with the stall, §7.1) | the funnel |
| 1:30 | First guest pays; coin burst; first review ★★★★ | the loop works |
| 3:00 | Scripted lunch wave; a guest's patience ring turns red | patience |
| 3:20 | Bu Sari: "Tap the stove to help cook!" — the save | Turun Tangan |
| 5:00 | First shift report (likely 2★) with the reason and one tip | reading the report |
| 6:00 | The first Misi Harian set appears in Next-up | goals |
| 8:00 | Darto the ojek driver becomes the first regular | belonging |
| 12:00 | First phase challenge (Jam Makan Siang Kantor), offered at Mudah with the tier picker explained | mastery, risk/reward |
| 14:00 | The sky turns gold, then night: lamps light up, families arrive | day/night rhythm |
| 15:00 | Lot 2 within reach; mentor hint about seats | planning |
| 18:00 | Shift 3 report: "Besok: a food critic may visit. Forecast: rain." | anticipation, a natural stop |

**Later lessons.** Systems that arrive after the first session are each introduced
by one short, skippable lesson with a safe first instance, replayable from a help
journal (*Buku Panduan*). Never a long forced dialogue, and never more than one new
mandatory decision a day until its lesson is done.

| Lesson | When | Teaches |
|---|---|---|
| First closing report | day 1 close | revenue vs profit, the day's three biggest drivers (§7) |
| First menu choice | day 2 Persiapan | which 2–3 dishes to feature and why menu fit matters (§8.4) |
| First purchase | day 2 Persiapan | buying beras and telur at the pasar; stock is used per dish (§9) |
| First shortage | a low-risk warning | emergency buy, or pause the dish (§9) |
| First campaign | Era 1, after a 3★ day | pick students or office workers; read the forecast and capacity warning (§7.4) |
| First weather change | the first rain | walk-ins fall, takeaway rises; what to prepare (§4.8) |
| First supplier choice | Era 2 | cheap and variable vs reliable and dear (§9.1) |
| First rival move | Era 2 | Koh Hendra's promo; differentiate instead of only cutting price (§11.1) |
| First branch | Era 3 | a new location needs its own strategy (§11.6) |

### 3.4 Return rhythm

Something new waits on each return (real days, typical player).

| Return | New on that day |
|---|---|
| Day 1 | a new Misi Harian set, regular's first request, market prices moved, daily gift |
| Day 2–3 | first contract board refresh, first dilemma event, rival rumours |
| Day 3–4 | Koh Hendra opens across the street (rival introduced) |
| Day 5–7 | Jakarta Festival Kuliner announced, then held; league placement |
| Week 2 | second and third branches, managers, first loan offer |
| Week 3–4 | Bandung opens (new tastes, weather, regional dishes) |
| Month 2+ | later cities, first prestige preview, ascension |

### 3.5 Session design

**Session modes.** At any moment the player has an optional focus, and each is a
reason to open the game:

| Mode | The player… |
|---|---|
| Operate | watches live service and handles tactical moments (rushes, shortages, walk-outs) |
| Plan | tunes menu, prices, stock, staff and marketing in Persiapan |
| Improve | upgrades recipes, equipment, layout or training |
| Explore | reads the market panel, rivals and the calendar |
| Expand | evaluates a new branch or city |
| Challenge | prepares for a festival, a rush, an inspection or a supply problem |

**Decision budget.** A short session (10–20 min) should hold **2–5 meaningful
decisions**, not dozens of tiny clicks. A decision is meaningful when it changes at
least one of demand, margin, quality, capacity, risk or long-term strategy.

**No passive waiting.** In a quiet stretch the HUD offers useful optional
information (forecast vs actual guest mix, stock runway, rival news, dish
performance, staff fatigue, the next weather or event, one small planning task). No
fake timers to keep the player watching; when nothing needs deciding, the player can
speed up (×2 / ×4) where it's safe (not during a rush or an open card).

**Healthy retention.** Daily missions stay optional and never need a login streak;
weekly goals fit flexible sessions; taking a break is never punished; no time-limited
paid power; no energy system; offline progress stays useful but less detailed than
play; clear stopping points after the closing report.

### 3.6 Explain the economy (UX rules)

The game's systems are only fun if the player can read them. These rules apply to
every panel and system.

**Every purchase answers four questions** before it is confirmed:

1. What does this improve?
2. Is it my current bottleneck?
3. How much more throughput or profit should I expect (a range)?
4. What becomes the bottleneck after it?

The throughput model (§0.1 C) already has every stage; the purchase card shows
before → after for the stage it touches, e.g. "+1 koki: dapur 9 → 14 tamu/mnt;
hambatan sekarang: pelayan".

**Always-visible answers**

- **What is limiting my warung?** A one-line summary with numbers and one
  recommended action, e.g. "Dapur memperlambat layanan: rata-rata masak 6,4 dtk.
  Saran: tambah koki."
- **Why did a guest leave?** Seat queue, food wait, too pricey or sold out, each with
  the upgrade or setting that addresses it.
- **Estimate vs actual.** The flow chart shows the estimated rate and today's actual
  rate side by side, and says when they differ and why.
- **Today**: served, revenue, net profit, walk-outs, best dish, busiest phase (the
  day summary in Tutup is the first version, §4.6).
- **Where the money goes**: upcoming expenses for the next 7 game days, and a warning
  before a purchase would eat the working capital needed to open tomorrow (§7.1).
- **Away vs live**: the first session explains offline income, background branches
  and the live branch in one card; the office upgrade shows the offline cap and rate.
- **City previews** say plainly that a city is coming later; buying more Jakarta
  branches does not unlock it until it is released.

**Alerts** come in three levels, each saying what happened, why it matters and what
the player can do; similar alerts are batched and none repeats while visible.

| Level | Examples |
|---|---|
| Info | forecast, suggestion, market news |
| Warning | low stock, staff fatigue, equipment wear, a rush in 15 s |
| Critical | stock-out during service, cash-flow risk, a hygiene problem |

**Progressive disclosure.** Panels appear when their era does (§3.2): Era 1 shows
menu, simple stock, one supplier, one campaign; Era 2 adds guest mix, specials,
rivals; Era 3 adds several suppliers, storage types, shifts and branch policies;
Era 4 adds the central kitchen and contracts. Each new panel arrives with its lesson
(§3.3).

**Panels.** New management areas — **Pasar** (market: guest mix, rivals, research),
**Stok** (supplies: stock, suppliers, orders, freshness, reorder rules), **Dapur**
(kitchen: queue, stations, prep, equipment), **Keuangan** (finance: day statement,
cash-flow forecast, cost breakdown) and **Operasional** (staff shifts, training,
cleanliness, maintenance) — merge into the existing dock and panels where they
overlap (Build, Staff, Menu, Land, Peta, Misi, Statistik) rather than adding a dozen
equal tabs.

**Mobile.** One-thumb cards and segmented controls; expandable rows instead of dense
tables; full rupiah formatting with compact numbers only in overviews; confirmation
for expensive orders, hiring, campaign spend and irreversible menu changes; nothing
only on hover.

**As built (T1h).** Limiter line atop Bangun, Staf and Menu; a before → after line on
every purchase card (guests/day, profit/day, bottleneck change); "Estimate vs actual"
and the 7-day fixed-cost forecast (in Keuangan since U1); the low-cash and recovery sheet (T1g).
The four questions sit on the card rather than a confirm step, the "why did a guest
leave" breakdown, alert levels, progressive disclosure and the new panels are still to do.

### 3.7 HUD and panels: keep it a game (UX simplification plan)

**Why.** Tier 1 made the economy honest, and each step added a line of explanation: a
net rate, a statement, a balance sheet, a forecast, a limiter sentence, before → after
lines, a guest budget, price tiers, a finance sheet. Each is right on its own; together
they read like accounting software. Juragan is a cosy tycoon game. The player should
*feel* the business, not study it.

**The test (applies to every screen):**

- **5-second test.** A new player looking at the main screen can say, within 5 seconds,
  (1) is my warung making money today, and (2) what should I do next.
- **One number per card.** A card shows one headline effect; anything else is one tap
  away.
- **One unit.** Money decisions talk *per day* (a game day is 10 minutes, the natural
  rhythm). *As built (U2):* the per-minute rate left the HUD; the cash shows today's
  running laba instead.
- **Short words, no jargon.** "Bahan", "Gaji", "Sewa", "Laba"; never "HPP", "biaya
  operasional", "modal kerja" in the main UI (the glossary keeps them).
- **Show, don't tell.** Icons, colour, arrows and the restaurant itself before
  sentences: a red glow on the full tables beats "Kursi penuh: 4 kursi melayani…".
- **Colour means the same everywhere:** green = good / profit, red = loss or problem,
  amber = careful, gold = the thing to tap next.
- **Nothing important only in text, nothing only on hover**, and every panel works with
  one thumb (§3.6 Mobile).

**What the current build shows (2026-12-07 audit, from the T1 browser checks):**

| Where | Today | Problem |
|---|---|---|
| Purchase cards (Bangun, Staf, Tanah) | name, blurb, level, bar, before → after sentence, sell link, buy button | 6–7 things per card; the useful part (the effect) is the smallest text |
| Dish cards (Menu) | price sentence with next price and next star, before → after, three tier buttons with prices, a profit line for three tiers, upgrade | the busiest card in the game; three rupiah numbers in one line |
| Panel headers | a long limiter sentence + (Menu) a budget sentence + a long note | 30–40 words before the first card |
| Money | cash + /mnt rate, Statistik statement table, balance sheet, forecast, finance sheet, closing banner, welcome-back card | seven places, three units (per minute, per day, per week) |
| Dock and top bar | 9 dock buttons (one "Segera hadir") + 3 top tools + mission chip + level chip + cash alert pill | too many equal choices; Hadiah and Toko compete with core play |
| Alerts | toasts, the event banner, the rush card, the day banner, the cash pill | they can stack and cover the restaurant on a phone |

**Plan (most important first; each step ships on its own and is checked with the
5-second test on desktop and a phone):**

| Step | What | How it stays simple |
|---|---|---|
| **U1 · Keuangan, one money home** | One *Keuangan* panel opened by tapping the cash: a big **Laba hari ini** number (green/red) with a small bar of where it went (Bahan · Gaji · Sewa · Lainnya), yesterday beside it, then "Minggu ini" (next costs and the loan) and the warning/recovery moves when needed. Statistik keeps only fun stats (best dish, busiest hour, guests). The balance-sheet table becomes three chips: Aset · Kas · Utang | one big number, one bar, three chips; tables only behind "Rincian" |
| **U2 · Cash chip that answers "am I winning?"** | Cash, and under it today's running *laba* with an ▲/▼ instead of "+Rp/mnt"; it pulses gold when a reward or close lands, red when cash runs low (replaces the separate alert pill) | one glance, one colour |
| **U3 · Card diet** | Every purchase card: icon, name, level pips, **one effect chip** ("+7 tamu/hari", "+Rp45rb/hari", or a grey "tidak menambah tamu"), and the price button. Blurb, bottleneck change, sell and details move behind an ⓘ tap. The card that fixes today's limit gets a gold "Saran" ribbon | the decision is readable without reading |
| **U4 · Menu card diet** | Price tier as a 3-step switch with emoji (🙂 Murah · 😊 Normal · 🤩 Mahal) and one badge on the best one ("paling untung"); the price shows once; stars as ★ pips; "next level" moves behind ⓘ | one price, one switch, one badge |
| **U5 · The limit, shown in the world** | The limiter sentence becomes a short header chip with an icon ("🪑 Kursi penuh", "🍳 Dapur sibuk", "💸 Kemahalan") and the restaurant shows it too: a soft red glow on full tables, a busy stove, a queue at the door. Tapping the chip scrolls to the card with the Saran ribbon | the world explains itself |
| **U6 · Calm alerts** | One alert queue with three levels (§3.6): info → a small toast, warning → the cash chip or a card badge, critical → one banner. Never more than one toast at a time; same-kind alerts merge ("3 tamu pergi"); nothing covers the counter on a phone | fewer interruptions, each one actionable |
| **U7 · Fewer, clearer tabs** | Dock: **Bangun** (rooms and land together), **Staf**, **Menu**, **Peta**, **Misi**. Keuangan opens from the cash chip. Hadiah and Toko move to small icons by the profile; Desain is hidden until it is released; Peringkat, Statistik and Pengaturan go into one ☰ menu | 5 main choices instead of 12 |
| **U8a · First-time coach marks** | The first time a panel opens, one bubble points at the one thing to do there ("Ketuk ini untuk menambah meja"), one at a time, skippable, replayable from ☰ › Panduan. Words follow a short glossary (Laba, Bahan, Gaji, Sewa, Tamu/hari) | learn by doing, not by reading |
| **U8b · One panel pattern** (player request, 2026-12-07) | Keuangan, Kalender (day/night), Hadiah Harian, Statistik, Peringkat, Pengaturan and Toko Warung are remade on one dialog pattern: a fixed header (icon, title, one short line, ✕) that never scrolls away, a scrolling body of soft section cards, and a fixed footer for the one main action (claim, collect). Every menu panel and dialog with a ✕ also closes with a tap outside it (the backdrop, or the world beside the side panel) and with Escape; dialogs that need an answer (first-play profile, welcome-back) keep no ✕ and don't close that way | the same shape everywhere, nothing to hunt for |
| **U8c · Level panel** (player request, 2026-12-07) | The level chip opens *Level Juragan*: progress and points left, how to earn points (with today's), the next perks on a short track; profile editing moves to its footer (§8.2.1) | the level means something you can plan for |
| **U9 · Cause → effect moments** | At 02:00 the closing card animates the day: coins in from sales, out to Bahan, Gaji and Sewa, landing on Laba; purchases pop their effect chip over the room they changed ("+7 tamu/hari ✨") | the economy becomes something you watch |
| **U10 · Mobile and accessibility polish** | text scale, 44 px tap targets, contrast ≥ 4.5:1, reduced motion, colour-blind safe (icons + colour), safe areas (§T7 mobile pass) | — |

**As built (U1, `src/ui/finance.ts`).** Tapping the cash (now a button; Enter works too)
opens *Keuangan*: **Laba hari ini** large in green/red (it, the bar and the chips stay live
while the panel is open; parts with buttons refresh on the next action) with
*Kemarin* beside it; the warning block when there is one (recovery, low cash or a branch
closed for now: cash and days covered, the suggested moves as buttons, each branch's
close/open switch); one bar of where today's sales went (Bahan · Gaji · Sewa · Lainnya ·
Laba, each also named with its amount, so colour isn't the only signal); three chips Aset ·
Kas · Utang with "aman dibelanjakan" (cash above the reserve); *Minggu ini* (7 days of fixed
costs, the next installment and Lunasi); and *Rincian* (closed by default: the full
statement today beside the last closed day, the estimate and its gap reason, net by branch,
the three biggest costs). Statistik keeps only the fun stats (guests, sales, tips, play time,
best dish, stars, busiest hour, fastest order, the hourly chart and dish sales). The cash
alert pill stayed until U2 and opened the same panel. Checked at 800 px and 375 px with no
sideways scroll; evidence `production/qa/evidence/u1-*.jpg`.

**As built (U2, `hud.ts` `renderCash`, `cashAlert` in `recovery.ts`).** Under the cash, today's
running laba with ▲ (green) or ▼ (red) and "hari ini", the same number as Keuangan's *Laba
hari ini* (it resets at the 02:00 close). The "+Rp/mnt" rate is gone from the HUD and not
moved into Keuangan (one unit: per day). The separate cash alert pill is gone: the chip
itself turns red with a ⚠ badge in recovery or on low cash, amber for a branch closed for
now (one warning, most serious first), and screen readers hear the warning's name. The chip
pulses gold when the day closes or a reward lands (goal, mission, daily gift, offline
collection, a won rush challenge); reduced motion stills it. Still one tap to Keuangan.
Checked at 1280 px and 375 px with no sideways scroll; evidence
`production/qa/evidence/u2-*`.

**As built (U3, `purchaseShell` in `hud.ts`; `effectOf` and `suggestion` in `explain.ts`).**
Every Bangun, Staf and Tanah card shows the icon, the name, level pips (staff: team size;
lots keep their owned / for-sale tag), **one effect chip** and the price button. The chip:
"+N tamu/hari" when the purchase adds a guest a day, else "+RpX/hari" when it adds profit,
else a grey "tidak menambah tamu"; guests round at each end so the chip agrees with the line
behind ⓘ. "ⓘ Detail" (a closed `<details>`) holds the blurb, the before → after line, the
team and wage (Staf), and the sell or let-go link. A gold **★ Saran** ribbon and border
mark the one purchase across the three tabs that adds the most guests a day to the branch
on screen, cheaper first on a tie, whatever the cash; none when nothing adds a guest (a
branch closed for now, or every purchase capped). Menu cards are U4. Checked at 1280 px
and 375 px with no sideways scroll; evidence `production/qa/evidence/u3-*`.

**As built (U4, the Menu cards in `hud.ts`; `tierNets` and `bestTier` in `explain.ts`).** A
dish card shows ★ stars, the **one price** it sells for here (at its tier, location and
interior), the tier switch 🙂 Murah · 😊 Normal · 🤩 Mahal with no prices on it, and the
upgrade button. One "paling untung" badge sits on the tier that earns the chain the most
profit a day; on a tie the current tier keeps it, and no badge shows when every tier
earns the same. Behind ⓘ: the level, next price and next star, the before → after line,
and the three tiers' profit per day. A locked dish shows its base price and the unlock
button only. Checked at 1280 px and 375 px with no sideways scroll; evidence
`production/qa/evidence/u4-*`.

**As built (U5; `limiterLine` and `goToSaran` in `hud.ts`, `drawLimitGlow` in
`RestaurantScene.ts`, `fullTables` in `layout.ts`).** The limiter sentence became a header
chip in two or three words (💸 Kemahalan · 🚶 Kurang tamu · 🪑 Kursi penuh · 🍳 Dapur sibuk ·
🛎️ Pelayan kewalahan · 🔒 Belum buka · ⏸️ Tutup sementara), red-toned for price, missing and
paused; the full sentence with its numbers sits behind "ⓘ Detail" beside it. Tapping the
chip opens the tab holding the Saran card (Bangun, Staf or Tanah), scrolls to it and flashes
it; with no Saran it opens the sentence. In the restaurant: when seats are the limit, a
red ring pulses under each table whose seats are all taken; when the kitchen is, under each
stove a cook is using; steady under reduced motion. The door queue stays the rush queue
(§10.2.1); no world sign yet for service, arrivals or price. Checked at 1280 px and 375 px
(one-line header, no sideways scroll); the kitchen glow was not seen live (no
kitchen-limited save); evidence `production/qa/evidence/u5-*`.

**As built (U6, `src/ui/alerts.ts`, `toast` in `hud.ts`).** Every toast goes through one
queue: one toast on screen; a repeat of the one showing or waiting merges into it ("Uang
tidak cukup ×3") and restarts its time; problems (red) go ahead of waiting good news; at
most 3 wait, the oldest news dropped first; a toast stays 2.2 s, 1.6 s while others wait.
The three levels map onto places that already exist: info → the toast; warning → the cash
chip (U2), the Saran card and the limit chip (U3, U5), the fatigue row in Staf; critical →
the event, rush and day banners, shown one at a time (`arrangeBanners`, `bannerToShow`):
a rush first (it runs on a timer), then an event, then the closed-for-the-night card; a
waiting banner keeps its content and returns when the one ahead clears (an event during a
rush shows after it). Not yet: walk-outs merge only as identical text, not as a counted
"3 tamu pergi" (walk-outs aren't toasted today). Evidence `production/qa/evidence/u6-*`.

**As built (U7; `dockTabs`, `lotCard` and the top tools in `hud.ts`).** The dock has five
tabs: Bangun, Staf, Menu, Peta, Misi (keys 1–5); Desain joins only once it is released.
Tanah is folded into Bangun (player decision): each lot's section opens with its purchase
card until the lot is owned, and tapping an empty plot in the restaurant opens Bangun on
that card. Hadiah (with its red dot) and Toko moved out of the dock into the round tools
beside the cash and clock, not beside the profile: that row already exists on every
layout. The three old tools (Peringkat, Statistik, Pengaturan) sit in a ☰ "Lainnya" menu
that closes on a pick, a tap outside or Escape, and opens rightwards on phones. Checked at
1280 px and 375 px with no sideways scroll; evidence `production/qa/evidence/u7-*`.

**As built (U8b; `dialog` and `renderDialog` in `hud.ts`, the "one panel pattern" CSS).**
Keuangan, Kalender, Hadiah Harian, Statistik, Peringkat, Pengaturan and Toko Warung share
one shell: a fixed header (gold icon, title, at most one short line, ✕), a body that
scrolls under it (each block a soft card, like the side panel's cards) and, for Hadiah,
a fixed footer holding the claim. Longer hints (Hadiah, Toko, Peringkat) open the body
instead of the header, so every header is 72 px on a 375 px phone (Kalender's date takes
two lines, 93 px). Redrawing the same panel keeps its scroll. A tap on the backdrop (press
and release on it) closes any dialog with a ✕; a tap on the world closes the side panel,
while a drag (camera pan) does not, a world tap that opens a panel keeps it open, and
renovation mode is exempt. The first-play profile, welcome-back and test-purchase dialogs
keep no ✕ and close only by answering. Evidence `production/qa/evidence/u8b-*`.

**As built (U8a; `src/ui/coach.ts`, `coach` / `placeCoach` / `showGuide` in `hud.ts`).**
The first time Bangun, Staf, Menu, Misi, Keuangan or Level Juragan opens, one dark bubble
points at the one thing to look at there (the limit chip, the guest flow, a dish's price
switch, the first mission, the day's profit, the level rewards), with a gold ring on it.
One at a time; "Oke" (or Escape) retires that tip, "Lewati semua" retires all six; closing
the panel only hides it until next time. The bubble sits under its target (above it when
there's no room) and follows it as the panel scrolls. Seen tips are remembered per device
(localStorage, like the text size), so no save change. ☰ › Panduan holds a nine-word
glossary (Laba, Bahan, Gaji, Sewa, Lainnya, Tamu/hari, Batas, ★ Saran, Poin Juragan) and
"Tampilkan petunjuk lagi". Not yet: tips for the systems T2 adds (they come with those
panels, §3.3 later lessons). Evidence `production/qa/evidence/u8a-*`.

**As built (U9, pulled forward from T7 on player request; `closedResult` in `hud.ts`,
`effectPop` in `RestaurantScene.ts`).** At 02:00 the closing card lists the day's money in
order (Penjualan in, then Bahan, Gaji, Sewa and Lainnya out, landing on Laba), each line
sliding in about half a second after the last; it plays once a day and later redraws stay
still. A purchase that adds guests or profit pops its effect ("+3 tamu/hari") as a green
pill with a gold rim and a pointer, over the room it changed (tools over the kitchen,
interior over the dining room, a hire over the kitchen or the dining room, a dish over the
kitchen, land over its lot); it springs in, drifts up, throws a few gold sparks and fades
in about 2 s, and under reduced motion it holds still. Not yet: coins flying along the
closing card (the lines carry the story), and a pop for purchases made while the room is
off screen. Evidence `production/qa/evidence/u9-*`.

**Rules for new systems (Tier 2 and later).** Stock, suppliers, guest types, campaigns
and weather follow the same patterns from day one: a card shows one effect chip; a
panel has at most one header chip; numbers are per day; new panels arrive with their
coach mark (§3.3 later lessons); anything a casual player can ignore is folded behind
"Rincian".

**Acceptance.** Five new players, each with 5 minutes and no explanation: 4 of 5 can
say whether today is profitable and name the next useful purchase. No card has more
than one money number visible before tapping. No panel header is longer than one line
on a 375 px phone. The main screen shows at most one toast and one banner at a time.
Every number a player acts on is per day.

---

## 4. Day and night cycle (the shift)

**Overview.** Each branch lives through in-game days. A day runs from dawn to
late night in five phases, each with its own look, sound, guests, rules,
challenges and events (§10.2, §10.3). The day ends with closing duties and the
shift report.

**Player fantasy.** "Lunch is coming — are we ready? …and tonight is Malam Minggu."

**Rules**

- A day lasts `DAY_LENGTH_SEC` real seconds. The in-game clock runs 06:00 → 02:00;
  02:00–06:00 is **Prep** (§4 below). Phases:

  | Phase | Clock | Share | Traffic | Guest mix | What it tests |
  |---|---|---|---|---|---|
  | Pagi (morning) | 06:00–10:00 | 15% | 0.6 | students ×1.5, ojek drivers ×1.5 | speed: quick breakfasts and drinks |
  | Siang (midday) | 10:00–15:00 | 25% | 1.5 | office workers ×2 | volume under pressure |
  | Sore (afternoon) | 15:00–18:00 | 20% | 0.8 | students, families | preparation for the night |
  | Malam (night) | 18:00–22:00 | 30% | 1.3 | families ×2, tourists, couples | quality and atmosphere |
  | Larut (late night) | 22:00–02:00 | 10% | 0.4 | ojek drivers ×2, night workers | endurance and choices (opt-in, §4.5) |

  Weighted traffic averages ≈ 1.05 (Larut open), so analytic (offline/background) rates use 1.0.
- **Day half vs night half.** Pagi–Sore reward *throughput* (fast dishes, enough
  staff). Malam–Larut reward *atmosphere and quality*: ambience counts double and a
  lighting factor applies (formulas below), soups gain taste appeal, and electricity costs money.
- **Persiapan** (planning) happens in the closed window between days (§4.6 Tutup,
  20 s, pausable and skippable): read the forecast (§4.1) and tomorrow's calendar,
  choose the menu focus and the daily special (§8.4), set price tiers (§5.4), approve
  the suggested stock order (§9), set staff shifts (§6.4), pick marketing (§7.4) and
  whether to stay open late (§4.5). If skipped, last settings and policies carry over.
  Later, a manager runs Persiapan from the player's policies (§11.3).
- The day therefore has three beats: **Persiapan → Layanan (service) → Laporan
  (closing report)**. None of them makes the day longer; Persiapan and Laporan share
  the existing closed window and can be paused.
- At day end the **shift report** (*Laporan*) shows: the day's operating statement
  (§7: sales, ingredient cost, wages, rent, utilities, waste, net profit and its three
  biggest drivers), guests served, walk-outs and why, average wait, rating change,
  the menu report (§8.4), stock left and expiring, every challenge and event of the
  day with its tier and result, tomorrow's warnings, and a **shift grade of 1–3 stars**.
- Background branches and offline time run analytic days (no report popups, no
  challenges; a summary appears in the welcome-back dialog).

**Night formulas** (apply during Malam and Larut)

```
nightAppeal   = lightingFactor × ambienceFactor          // ambience counts twice at night
lightLevel    = min(4, floor(interior / 3) + floor(terrace / 2))     // 0–4
lightingFactor = 0.8 + 0.1 × lightLevel                   // 0.8 (dark warung) – 1.2
electricityPerMin = ELECTRICITY_BASE × branchMult × (1 + lightLevel)
nightTaste: Gurih +0.5 for every guest type (warm soups sell at night, §5.6)
```

*Example:* Kemang with interior 6 and terrace 2 → lightLevel = 2 + 1 = 3 →
lightingFactor **1.1**; with ambienceFactor 1.34 the night appeal term is
1.1 × 1.34 = 1.47 versus 1.34 by day (+10%). A bare warung (interior 0, terrace 0)
gets 0.8: **−20% at night**, a visible reason to decorate.

**Formulas**

- `shiftStars = 1 + [walkOutRate ≤ 0.08] + [avgSatisfaction ≥ 75]`, where
  `walkOutRate = walkOuts / (served + walkOuts)` (0–1) and `avgSatisfaction` is
  the day's mean guest satisfaction (0–100). Range 1–3; a 0-guest day is 0 stars
  and not shown. *Example:* 120 served, 6 walk-outs (rate 0.048), satisfaction 81
  → 1 + 1 + 1 = **3★**.
- Shift stars feed reputation points: `repPoints += shiftStars × dayServed × 0.5`
  (§8.2), where `dayServed` counts guests who paid. *Example:* the 3★ day above
  (120 served) → +180 points, about 40% on top of an early day's profit points
  (a 450,000 profit day = 450 points).

**Tuning:** `DAY_LENGTH_SEC = 600`, `PREP_SEC = 20`, `ELECTRICITY_BASE = 120`
(Rp per minute), phase table above.

**Edge cases:** all branches share one clock (§4.6); offline time does not advance
it; first day of a new branch starts at Pagi;
weather is rolled per branch per day; a challenge in progress pauses (not fails) when the
player switches branch and resumes on return, unless its phase ended meanwhile, in
which case it ends as *not attempted* with no penalty.

**Dependencies:** demand (§5), costs (§7), reputation (§8), phase challenges and
events (§10.2, §10.3, §10.7), taste (§5.6), staff schedules (§6.4).

**Acceptance criteria**

- Traffic follows the phase table within ±5% in a 10-day sim.
- The shift report lists every cost type and sums to the profit shown.
- Analytic day profit is within ±10% of the agent sim's mean over 20 days.

### 4.1 Forecast and shift goals

- **Forecast** (shown in Prep for the coming day): weather, most likely event and
  its chance, rush type, and market arrows for the 3 ingredients that move most.
  Accuracy is `FORECAST_ACCURACY` (stated in the UI): forecasts can be wrong.
- **Shift goal** (opt-in, one per day): Prep offers 3, e.g. *Tanpa walk-out*,
  *30 Nasi Goreng*, *Rating ≥ 4.5 today*. Accepting stakes `GOAL_STAKE` of the day's
  profit: success pays `GOAL_REWARD`× the stake, failure loses it. Offline days
  never take goals.
- *Example:* day profit 2,000,000, stake 5% = 100,000; success pays 300,000.

### 4.2 Lancar streak

**Rules.** A served guest whose `waitRatio ≤ 0.5` adds 1 to the branch's streak.
A walk-out, or a guest served at `waitRatio > 0.8`, resets it. The streak shows
in the HUD with a callout at each tier.

| Streak | Effect while held |
|---|---|
| 5 | tips ×1.2 |
| 10 | tips ×1.5, every guest +2 satisfaction ("ramai dan lancar") |
| 20 | tips ×2, +5% to the day's profit at day end |

**Acceptance:** an idle branch at comfortable capacity reaches tier 1 regularly;
tier 3 needs active play in peaks (agent sim, 20 days, idle vs scripted-active).

### 4.3 Look and sound of each phase

The cycle must be *seen and heard*, not only read on a clock. This table is the
mood reference; §4.7 plans how lighting, sound and street life deliver it.

| Phase | Overlay tint | Overlay alpha | Lights | Ambience bed | Music |
|---|---|---|---|---|---|
| Pagi | `#FFE7C2` | 0.10 | lamps off; long warm shadows | birds, roosters, motorbikes starting | light, acoustic |
| Siang | none | 0.00 | full daylight | traffic, street vendors, heat haze (optional) | upbeat |
| Sore | `#FFB36B` | 0.18 | golden hour; signs fade on in the last 20% | traffic jam honks, kids after school | warm |
| Malam | `#1A2A5C` | 0.42 | street lamps and warung lamps glow (additive light pools), lit windows, neon sign on | night insects (existing synthesised soundscape); a real kampung-night recording replaces the 40-byte placeholder `kampung_night.mp3` (JUR-025) | relaxed, dangdut-lite |
| Larut | `#0F1838` | 0.55 | fewer lamps, moon, quiet street | insects only, distant motorbikes | sparse |

- Phases blend over 8 s. The HUD is never tinted.
- **HUD clock chip** (top bar): sun/moon icon, weekday, time and phase name, e.g.
  "Sab · 19:40 · Malam", with a thin ring showing progress through the day.
- **Accessibility:** darkness is capped so sprites keep ≥ 3:1 contrast against the
  ground; guests and staff get a soft rim light at night; Settings has
  *Kurangi gelap malam* (reduce night darkness: alpha × 0.5). Phase is always named
  in text, never shown by colour alone.

### 4.4 Week calendar

Days have names: **Senin–Jumat** (weekdays) and **Sabtu–Minggu** (weekend).
At `DAY_LENGTH_SEC = 600` a week is 70 minutes of play.

| Day | Modifiers | Fixed highlight |
|---|---|---|
| Senin–Kamis | office workers ×1.2 at Siang | — |
| Rabu | — | **Pasar Malam** near the warung (event E-ML1, Malam) |
| Jumat | office workers ×1.2 at Siang, families ×1.2 at Malam | weekend starts tonight |
| Sabtu | families ×1.5, tourists ×1.5, office ×0.4 | **Malam Minggu** (challenge C-ML1, Malam) |
| Minggu | families ×1.5, tourists ×1.5, office ×0.3 | **Car Free Day** (C-PG3, Pagi, Jakarta); Festival Kuliner finale (§11.5) at Malam |

### 4.5 Staying open late and closing duties

- **Buka sampai larut** (set in Prep, unlocks at rep Lv 4, default off): if on, the
  branch serves through Larut with wages ×1.25 for those hours, electricity, and
  Larut-only challenges and events. If off, Larut fast-forwards ×4 with no guests
  and no costs.
- **Tutup Toko** (closing duties) at the end of the last open phase, a short checklist:
  cleanliness ≥ 70, every stove ≥ 50% condition, perishables stored. All three →
  **Tutup Rapi**: +5 morale for every staff member and +5% appeal in the next day's
  first phase. Missing it costs nothing. A manager (§11.3) does it automatically.

### 4.6 Time and calendar

**Overview.** One game clock and calendar for the whole chain, *Waktu Juragan*. Every
branch shares the same date and time, so "Sabtu malam" means the same moment
everywhere, and the player can plan around the week. The clock drives the five
phases (§4), the week calendar (§4.4), and which rushes and challenges can happen
(§10.2.1, §10.8).

**Player fantasy.** "It's Jumat sore, Malam Minggu is tomorrow night: I'll add tables
before then." The calendar is a planning tool, not decoration.

**Detailed rules**

1. **Clock.** Game time is a single number, `worldMinutes`: minutes since 00:00 on
   day 1. A new game starts on **Senin, 1 Januari, Tahun 1, 06:00**.
2. **Speed.** Open hours (06:00–02:00, 20 game hours) take `DAY_LENGTH_SEC` = 600 s,
   so **1 real second = 2 game minutes**. Closed hours (02:00–06:00, 4 game hours) take
   `CLOSED_SEC` = 20 s (12 game minutes a second). A full day is 620 s.
3. **The clock runs only while the game is open** and not paused. Offline time pays
   offline income (§7) but does not advance the calendar, so a player never comes
   back to find that Malam Minggu passed without them. A reload resumes the clock
   where it was.
4. **Phases** follow the §4 table by time of day. **Tutup** (closed, 02:00–06:00) is
   a sixth state: no new guests, guests already inside finish. The day summary shows
   during Tutup (rule 8). Prep (§4) will live in this window when its features ship.
5. **Calendar.** Days are named Senin → Minggu (day 1 is Senin). A **month has 28
   days** (exactly 4 weeks, so every month starts on Senin), named Januari → Desember;
   a **year has 12 months** (336 days). A full year is about 58 hours of play.
6. **Seasons** follow Indonesia's two: **Musim Hujan** (rainy) in Nov–Mar and **Musim
   Kemarau** (dry) in Apr–Oct. Display only for now; weather events (E-PG3, E-SG1,
   E-ML2) read the season when they ship.
7. **Special days** (fixed dates, active when their system ships): Tahun Baru (1 Jan),
   Hari Kemerdekaan (17 Agustus, mapped to day 17 of Agustus), Festival Kuliner every
   Minggu (§11.5). Lebaran (moves each year) comes with the seasonal events in T6 (§13).
8. **Day summary.** At 02:00 the HUD shows, until 06:00: the day's name and date,
   guests served, money earned and walk-outs, with "Buka lagi 06:00". These per-day
   counters reset at 06:00. The full shift report (§4) replaces it in T2 (§13).
9. **HUD clock chip** (top bar, next to the money): sun or moon icon, the time, and
   "Sab · Malam" under it. On phones it is one line, "Sab 19:40", between the warung
   name and the level (the level shows as its pill alone there). No progress bar.
   Tapping it opens the **calendar panel**:
   - today's full date and season;
   - the day's timeline with the five phases and a "now" marker;
   - this week, Senin → Minggu: rushes possible every day are listed once, and each day
     lists only its own (Sabtu: Libur Akhir Pekan, Malam Minggu);
   - the month grid with today, weekends and special days marked.

**Formulas**

```
day          = floor((worldMinutes − 360) / 1440) + 1       // a day runs 06:00 → 06:00
minuteOfDay  = worldMinutes mod 1440                          // 0–1439 (clock time)
weekday      = (day − 1) mod 7                                // 0 Senin … 6 Minggu
month        = floor((day − 1) / 28) mod 12                   // 0 Januari … 11 Desember
dateOfMonth  = (day − 1) mod 28 + 1                           // 1–28
year         = floor((day − 1) / 336) + 1
open         = minuteOfDay ≥ 360 or minuteOfDay < 120          // 06:00–02:00
gameMinPerSec = open ? 1200 / DAY_LENGTH_SEC : 240 / CLOSED_SEC   // 2 or 12
```

*Example:* `worldMinutes` = 8,140 → day = floor(7780 / 1440) + 1 = 6;
minuteOfDay = 8140 − 7200 = 940 = 15:40 → Sore; weekday = 5 → **Sabtu**; dateOfMonth
6, Januari, Tahun 1, Musim Hujan. Malam Minggu can start 140 game minutes
(70 real seconds) from now.

**Phase traffic in play.** The live sim multiplies arrivals by the phase's traffic
(0.6 / 1.5 / 0.8 / 1.3 / 0.4, 0 during Tutup). Analytic rates (offline, background
branches, reward sizing) keep ×1.0, the day's weighted average (§4).

**Rush schedule** (replaces the old timer of one rush every 150–240 s). At the start
of each phase, the branch on screen rolls `CHALLENGE_CHANCE[phase]`. On a hit it
picks one eligible rush by weight and schedules it at a random moment that leaves
room for its full length before the phase ends. At most one rush per phase.

| Rush | Phase | Days | Where (weight ×2) | Crowd |
|---|---|---|---|---|
| Sarapan Kilat (C-PG1) | Pagi | every day | any | ×1.5 for 40 s |
| Car Free Day (C-PG3) | Pagi | Minggu | Jakarta only | ×1.8 for 60 s |
| Jam Makan Siang Kantor (C-SG1) | Siang | Senin–Jumat | Monas | ×1.8–2.0 |
| Libur Akhir Pekan (C-SG4) | Siang | Sabtu–Minggu | Ancol | ×1.7–2.0 |
| Jam Pulang Sekolah (C-SR1) | Sore | Senin–Jumat | any | ×1.6 |
| Rombongan Turis (C-SR2) | Sore | every day (weekend ×2) | Kota Tua only | groups of 4–6 |
| Keluarga Besar (C-ML2, first version) | Malam | every day (weekend ×2) | any | groups of 6–8 |
| Malam Minggu (C-ML1) | Malam | Sabtu | any (Kemang ×2) | ×1.6–1.9, VIP-leaning |

Larut has no rush yet (Ojek Begadang, C-LR1, needs per-guest patience types). Every
rush still plays as a §10.2.1 challenge.

**Edge cases**

- **Switching branch:** the clock is shared, so the new branch is at the same time; its
  rush roll for the current phase happens on arrival if it hasn't rolled this phase.
- **A rush running at the phase's end** finishes its full length.
- **A rush running when Tutup starts** ends early. Its challenge resolves at that moment.
- **Old saves** without a clock start at Senin, Hari 1, 06:00.
- **Background branches** get no rushes or phases; they earn at the analytic ×1.0.
- **Misi Harian** still reset at the player's real midnight (§8.3). Game days are 10
  minutes long, too short for a daily-mission rhythm; the panel says "hari ini" in
  real time.

**Dependencies:** phases and look (§4, §4.3); week calendar (§4.4); rushes and
challenges (§10.2.1, §10.8); offline income (§7); reload resume (§0.1 E); later the
weather (§10.3), Festival Kuliner (§11.5) and seasonal events (T6).

**Tuning knobs**

| Knob | Value | Safe range | Affects |
|---|---|---|---|
| `DAY_LENGTH_SEC` | 600 | 300–1200 | length of an open day |
| `CLOSED_SEC` | 20 | 10–40 | pause between days |
| `MONTH_DAYS` | 28 | 28 | must stay a multiple of 7 |
| `CHALLENGE_CHANCE` | 0.5 / 0.9 / 0.6 / 0.9 / 0 | 0.2–1.0 | rushes per day (Larut 0 until C-LR1) |
| phase traffic | 0.6 / 1.5 / 0.8 / 1.3 / 0.4 | ±0.3 each | the day's rhythm |

**Acceptance criteria**

- `worldMinutes` 8,140 reads "Sab · 15:40 · Sore", 6 Januari Tahun 1 (unit test).
- A day takes 620 ± 1 real seconds of play; the clock does not move while the tab is
  hidden or the game is closed.
- A save and reload, or a reload within 60 s, keeps the clock to the second.
- Over a 7-day sim of Kemang: Malam Minggu starts only on Sabtu during Malam, Makan
  Siang only on weekdays during Siang, and nothing starts during Tutup.
- Arrivals during Siang are 1.5 / 0.6 = 2.5 × those during Pagi, within ±5% (sim).

### 4.7 A living world by time of day (plan)

**Overview.** Step 5 gave the world a clock, but only the sky tint and the crowd
size change: lamps never switch on, the street sounds the same at 07:00 and 23:00,
and the same pedestrians walk at noon and at 1 a.m. This section plans the world's
**lighting, ambience and activity** so each phase looks, sounds and moves
differently, and so what the player sees **predicts what is about to happen** in the
warung. It extends the look-and-sound table in §4.3, which stays the colour and
mood reference.

**Player fantasy.** "The lamps are flickering on, the satay carts are rolling out,
the street is filling up: Malam Minggu is coming. Better get ready."

**Design goals**

1. **Readable at a glance.** A screenshot with the HUD hidden tells you the phase.
2. **It means something.** Activity on the street follows demand, and builds up
   before a rush. Lighting shows the warung's night appeal (§4).
3. **Never in the way.** Guests, staff and their icons stay readable at night; a
   setting reduces darkness; nothing blinks fast.
4. **Cheap.** It holds frame rate on a mid-range phone, and every layer can be
   scaled down or off.

#### 4.7.1 Lighting

**Light layer.** One baked soft radial texture (`light_pool`), drawn with additive
blending **above the sky layer** and below coin pops, tip bubbles and HUD. Each light
is one sprite at a world point with a colour, radius and intensity. Lights in view
are drawn; the rest are culled.

| Source | Where it comes from today | On / off | Colour, radius |
|---|---|---|---|
| Street lamps | every `lamp` prop the city builder places (`city.ts`) | on 17:30–18:30, off 05:30–06:30, each lamp at its own random minute inside the window, with 2–3 dusk flickers | warm `#FFD9A0`, 2.5 tiles |
| Lampion strings | `lampion` props (Pecinan, Kota Tua) | 17:00 → 23:30, gentle sway | red-gold `#FF8A5C`, 1.5 tiles |
| Warung sign | the `sign_pylon` neon by the road (`restaurant.ts`) | on 17:30 → closing time | pink `#FF7EB6`, 2 tiles, a slow 4 s pulse |
| Warung interior | one light per room the player built | on Sore (last 20%) → closing time | warm white, radius and strength from `lightLevel` (§4) |
| Building windows | a seeded 40% of houses and shops | lit 18:00–23:00; only 15% still lit in Larut | yellow `#FFE6A0`, small |
| Landmark glows | existing `fx.glows` (Monas flame, lanterns) | brighter at night (×2) | as they are |
| Vehicle headlights | ambient riders and lane traffic | 18:00–06:00 | a short cone sprite in the direction of travel |
| Food-cart lamps | `gerobak` carts with smoke | Sore–Larut | a small kerosene glow |

**Warung lighting is gameplay.** §4's `lightLevel` (0–4, from interior and terrace)
already sets the night appeal factor (0.8–1.2). The interior lights draw with
`strength = 0.35 + 0.16 × lightLevel`, so a bare warung reads visibly darker than a
decorated one, and the player can see *why* nights earn less. The calendar panel and
the Build cards say so in one line ("Malam: warung gelap, tamu −20%").

**Sky layer** (step 5, unchanged in place): add a per-location night colour so
places feel different. The coast (Ancol) is bluer, Kota Tua warmer, Kemang
purple-neon. The same keyframes and alphas apply.

**Day shadows** (optional, last): building and tree shadows stretch and rotate
with the sun at Pagi and Sore. This is the most expensive item, so it comes last
and can be cut.

**Accessibility**

- **Setting: *Kurangi gelap malam*** (reduce night darkness). Sky alpha ×0.5; lights
  stay. On by default when the OS asks for more contrast.
- **People stay readable.** At night, guests, staff and their icons get a soft rim
  light: their depth puts them above the sky layer inside the warung's light pools.
  Patience faces (💭/😐/😠) and dish icons are drawn above the sky.
- **No fast flicker.** At most 3 flickers per lamp, each ≥ 150 ms, never in sync.

#### 4.7.2 Ambience and music

**Phase layers.** Each location bed (`soundscape.ts` `BedKey`) gets one layer per
phase that crossfades over 8 s as the phase changes. The table is written for
Jakarta; other cities swap the voices (§11.2).

| Phase | Layers (synthesised now; real recordings replace them, JUR-025) | One-shots (random, rate-limited) |
|---|---|---|
| Pagi | birds dense, light traffic warming up | rooster (kampung beds), broom sweeping, motorbike starting, "sayur!" vegetable cart call |
| Siang | full traffic hum, busy street murmur | bakso bowl-tapping ("ting-ting"), ice-cream cart jingle, distant horn |
| Sore | traffic jam hum, kids playing | bicycle bell, kite flapping (dry season), kids laughing |
| Malam | night insects (exists), warung chatter, distant radio (dangdut-lite) | satay fan and sizzle, kerupuk cart, gecko "cek-cek" |
| Larut | insects only, far traffic | night watch kentongan (bamboo knocks) on each hour, a dog barking, one motorbike passing |
| Tutup | insects, very quiet | rolling shutter down at 02:00; shutter up + rooster at 06:00 |

- **Traffic hum** follows the traffic curve below, not only the vehicles in view.
- **Music by phase.** Same city style, different arrangement:

  | Phase | Tempo | Arrangement |
  |---|---|---|
  | Pagi | ×0.92 | pluck lead, no kendang |
  | Siang | ×1.0 | full |
  | Sore | ×0.96 | warmer pad |
  | Malam | ×0.98 | dangdut-lite groove (kendang pattern, flute lead) |
  | Larut | ×0.85 | pad and bell only, sparse |
  | Tutup | — | music fades to 30% |

  Rush mode (existing) still overrides.
- **Mix.** Phase layers sit on the existing ambience channel, so the player's
  ambience volume covers them. One-shots share the existing SFX limiter.

#### 4.7.3 Activity on the street

**Crowd and traffic curves.** Ambient pedestrians and road traffic follow the clock
and the place, never the reverse. The economy stays in the sim (§4.6), and the street
shows it.

```
pedestrians(t) = BASE_PEOPLE[location] × PEOPLE_CURVE[phase](t) × weekendMult × rushLead(t)
traffic(t)     = BASE_TRAFFIC[location] × TRAFFIC_CURVE(t) × weekendMult
rushLead(t)    = 1 + RUSH_LEAD_BOOST × clamp(1 − (rushStart − t) / RUSH_LEAD_MIN, 0, 1)   // last 30 game min before a planned rush
```

- `PEOPLE_CURVE` (share of a location's max, by phase): Pagi 0.5, Siang 0.9, Sore 0.7,
  Malam 1.0, Larut 0.3, Tutup 0.1. Shaped per location tag (below).
- `TRAFFIC_CURVE`: two rush hours (07:00–09:00 and 17:00–19:00) at 1.0, midday 0.7,
  Malam 0.6, Larut 0.25, Tutup 0.1.
- `weekendMult`: 1.2 for leisure places (Kemang, Ancol, Kota Tua) and 0.6 for office
  areas (Monas) on Sabtu and Minggu.
- `RUSH_LEAD_BOOST` 0.8, `RUSH_LEAD_MIN` 30 game minutes (15 real seconds). The street
  visibly fills before a planned rush (§4.6 schedule), so **a watching player gets
  about 15 s warning.** A matching sound cue (crowd murmur rising) plays with it.

*Example:* Kemang, Sabtu 18:40, Malam Minggu planned at 19:00, `BASE_PEOPLE` 24:
24 × 1.0 × 1.2 × (1 + 0.8 × (1 − 20/30)) = 24 × 1.2 × 1.27 ≈ **37 people** on the
street, against 24 on a quiet weekday night.

**Who is out, by phase.** New `LifeSpot`/`Mover` kinds join the existing walkers.
Each has a time window, a look and sometimes a sound.

| Phase | People | Vehicles | Animals |
|---|---|---|---|
| Pagi | joggers (Car Free Day on Minggu fills the road), school kids 06:30–07:00 in uniform, office commuters, a vegetable cart | motorbikes, buses, school vans | bird flocks at dawn, roosters, chickens in kampung lanes |
| Siang | office workers at lunch 11:30–13:00, couriers, street vendors at stalls | full traffic, delivery bikes | cats sleeping in shade |
| Sore | kids after school 14:30–15:30, families walking, kite flyers (dry season) | jam-heavy | bats at dusk, birds going home |
| Malam | couples, nongkrong groups at spots, families, gerobak vendors with smoke and lamps | ojek drivers waiting at corners, fewer buses | cats, geckos on warung walls |
| Larut | ojek drivers, night-shift workers, night watch (ronda) with a torch | sparse motorbikes, headlights | cats, a stray dog |
| Tutup | almost empty: a street sweeper, one ronda pass | very sparse | cats |

Location tags shape the mix: **office** (Monas: lunch and commute peaks, quiet
weekends), **nightlife** (Kemang: Malam and Larut peaks), **tourist** (Kota Tua: Sore
and Malam, groups with a flag guide), **beach** (Ancol: daytime and weekends).

**The warung's own day**

- **06:00 open:** the shutter rolls up, staff walk in from the sidewalk, chairs come
  down (one 2 s animation).
- **Closing time (02:00, or 22:00 when §4.5 is off):** the last guests finish; the
  shutter rolls down; lights go off room by room over 3 s.
- **During Tutup:** chairs up on tables, one staff sweeping, the sign off.
- **Before a rush** (rushLead): a few pedestrians stop and look at the warung's sign,
  which telegraphs the crowd.

#### 4.7.4 Formulas (summary)

```
lightOn(lamp, t)  = t ≥ onAt(lamp) and t < offAt(lamp)      // onAt in [17:30, 18:30], offAt in [05:30, 06:30], seeded per lamp
warungLight       = 0.35 + 0.16 × lightLevel                 // 0.35 bare … 0.99 at lightLevel 4
skyAlpha'         = skyAlpha × (reduceDark ? 0.5 : 1)
pedestrians(t), traffic(t), rushLead(t)  as in 4.7.3
```

#### 4.7.5 Edge cases

- **Switching branch or a reload** re-derives everything from the clock: no saved
  state. Lamps use seeded times, so the same lamp lights at the same minute.
- **Tutup runs 6× faster:** transitions there use real time (2 s), not game time, so
  the shutter doesn't snap.
- **Reduced motion:** no flicker, no sway, fades instead of animations.
- **Canvas renderer (no WebGL):** additive lights off, sky only; the setting says so.
- **Low-end devices:** the quality setting drops window lights first, then headlights,
  then half the lamps.
- **Rush cancelled** (the warung closes, or the player leaves the branch): rushLead
  stops and the gathered crowd disperses.
- **Visiting a branch you don't own:** world lights and life run; the warung lot stays dark.

#### 4.7.6 Dependencies

The clock and phases (§4.6); the §4.3 look table; night appeal and `lightLevel` (§4);
the rush schedule (§4.6, §10.2.1); `city.ts` props and `LifeSpec`; `ambient.ts`;
`soundscape.ts` and `music.ts`; settings; later: weather (§10.3), seasons (§4.6),
staying open late (§4.5), electricity costs (§7).

#### 4.7.7 Tuning knobs

| Knob | Value | Safe range | Affects |
|---|---|---|---|
| `MAX_LIGHTS_IN_VIEW` | 80 | 30–150 | night look vs. GPU cost |
| lamp on/off windows | 17:30–18:30 / 05:30–06:30 | ±1 h | when the city lights up |
| `warungLight` slope | 0.16 per level | 0.1–0.2 | how much decorating shows at night |
| `PEOPLE_CURVE` | 0.5 / 0.9 / 0.7 / 1.0 / 0.3 / 0.1 | 0–1.2 | the street's rhythm |
| `TRAFFIC_CURVE` peaks | 1.0 at 07–09 and 17–19 | 0.5–1.2 | traffic and its hum |
| `RUSH_LEAD_BOOST` / `RUSH_LEAD_MIN` | 0.8 / 30 game min | 0.3–1.2 / 15–60 | how clearly a rush is telegraphed |
| phase crossfade | 8 s | 3–15 s | audio and light transitions |
| reduce-dark factor | 0.5 | 0.3–0.7 | accessibility |

#### 4.7.8 Acceptance criteria

- Five screenshots at 07:00, 12:00, 16:30, 20:00 and 01:00, with the HUD hidden, are
  told apart by 5 of 5 testers (phase named correctly).
- Every street lamp is on between 18:30 and 05:30 and off between 06:30 and 17:30.
- A warung at `lightLevel` 0 has visibly weaker interior light than at 4. The rendered
  strength follows `warungLight` (unit test on the value).
- Pedestrians on screen in Kemang average ≥ 2.5× more at Malam than at Tutup over a
  10-day run, and rise ≥ 40% in the 30 game minutes before a planned rush.
- With the clock running through a full day, phase audio layers switch within 8 s of
  each phase change, and no one-shot plays more than its rate limit.
- On a mid-range phone at the default quality: ≥ 55 fps at night with the city in
  view; the light and life update costs ≤ 1.5 ms per frame.
- *Kurangi gelap malam* halves the sky alpha; patience faces stay readable at 01:00
  (≥ 3:1 contrast against the floor).

#### 4.7.9 Build plan

Each step ships on its own and is playable. This is the next work after step 5.

| Step | Scope | Proves |
|---|---|---|
| **6a Lights** | `light_pool` texture and light layer; street lamps, lampion and sign on a schedule; warung interior light from `lightLevel`; windows; reduce-dark setting; face/icon readability at night | night looks like night and decorating visibly pays at night |
| **6b Sound by phase** | phase layers per bed with crossfade; one-shots table; music arrangement by phase; shutter sounds at open and close | you can hear the time of day with your eyes closed |
| **6c Street life by the clock** | crowd and traffic curves; location tags; new people (joggers, school kids, office workers, vendors with carts, ojek, ronda) and animals by phase; headlights | the street changes all day, and the weekend feels different |
| **6d The warung's day and rush telegraph** | open and close animations, Tutup scene, rushLead crowd and murmur before a planned rush | a watching player gets about 15 s warning of a rush |
| **6e Polish (optional)** | day shadows with the sun; per-location sky colour; quality setting | each place has its own mood |

### 4.8 Weather, infrastructure and local events

**Overview.** The environment changes the best strategy; it is never decoration
only. Weather, the neighbourhood and the event calendar act through named modifiers
(§0.1 C), are forecast where possible, and always leave at least two responses.

**Weather.** Rolled per city per game day from the season (§4.6), forecast in
Persiapan with the stated `FORECAST_ACCURACY` (§4.1), and able to change at a phase
boundary.

| Weather | Typical effects (location-aware) | Responses |
|---|---|---|
| Cerah / panas (clear, hot) | weekend tourists and families +; cold drinks ×1.5 | promote drinks, beverage stock |
| Berawan (cloudy) | none | — |
| Hujan ringan (light rain) | walk-ins −15%, takeaway and delivery + | packaging, delivery promo |
| Hujan deras (heavy rain) | walk-ins −35%, supplier deliveries may slip half a phase, terrace closed | awning, indoor seats, safety stock |
| Badai petir (storm) | as heavy rain; short power cut risk (E-ML3) | backup power (office Lv 2) |
| Gelombang panas (heatwave) | cold drinks ×2, terrace comfort −, fresh stock spoils faster | cold storage, drinks on the menu |
| Banjir lokal (local flood) | rare, location-specific, dry season never; one road closed for a phase, access −50% | drainage upgrade, alternate supplier |

Investments that answer weather: awning (terrace usable in light rain), drainage,
indoor seating, backup power, weatherproof signage, takeaway packaging. Severe
weather is telegraphed at least one Persiapan ahead and never runs offline (§7.6).

**Infrastructure.** Each location has access and demand generators: road access and
congestion, parking and transit, utilities reliability, waste collection, and nearby
offices, campuses, homes, markets and attractions (these set the guest mix, §5.1).
Infrastructure events are shown on the map and announced ahead where real life would
announce them: **roadworks** or a **road closure** redirect guest types and deliveries
for their duration instead of erasing demand; a **utility outage** is short and
telegraphed by a warning.

**Local event calendar.** On top of the week calendar (§4.4) and special days
(§4.6): Ramadan (buka puasa and sahur demand windows, daytime demand shifts),
Lebaran (holiday travel: city demand falls, home-town branches rise), school
holidays, campus festivals, Car Free Day, markets and cultural festivals, concerts
and sports matches, tourist seasons, rainy-season disruptions. An event is an
opportunity with a constraint: a festival raises foot traffic but also ingredient
prices, and may need temporary staff or a pop-up stall (§10.4).

**Preparation.** Before a known event or forecast the player can buy extra stock,
schedule staff, shift the menu to fast or in-demand dishes, run a targeted promotion,
prepare takeaway packaging, or close an exposed section. A prepared warung gets a
real advantage; an unprepared one still survives with reduced performance.

**Acceptance criteria**

- Weather effects differ by location and guest type (unit test on the modifier table).
- Every severe event is announced at least one Persiapan ahead and has ≥ 2 viable
  counters.
- A road closure moves demand between guest types and channels; total demand never
  drops by more than its stated cap.
- Outcomes are deterministic under a seeded RNG.

---

## 5. Demand, guests and satisfaction

### 5.1 Guest types

**Rules.** Every arriving party has a type. Types differ in budget, patience,
party size, tip chance and dish preference. Location, phase, weekday, weather and
events set the mix (§4.8, §11.6). Types shift probabilities, they are not
stereotypes: each guest carries a small preference vector, so a student can value
quality and an office worker can order premium food.

| Type | Base share | Budget (Rp, × location purchasing power) | Seat→food patience (s) | Door queue patience (s) | Party | Tip chance | Prefers |
|---|---|---|---|---|---|---|---|
| Ojek & komuter | 25% | 18,000 | 60 | 20 | 1 | 4% | cheap rice, drinks, takeaway |
| Office worker | 30% | 40,000 | 40 | 10 | 1–2 | 6% | rice, noodles, lunch combos |
| Student | 20% | 15,000 | 70 | 30 | 2–3 | 2% | drinks, cheap, bundles |
| Family | 15% | 70,000 | 60 | 25 | 3–5 | 8% | variety, soups |
| Tourist | 8% | 90,000 | 50 | 15 | 2–6 | 10% | local specialty ×3 |
| VIP (pejabat) | 2% | 160,000 | 35 | 5 | 1–3 | 25% | premium, VIP seats only |
| Pecinta kuliner (food enthusiast) | 0 → 6% once rating ≥ 4.0 (taken from Office) | 60,000 | 55 | 20 | 1–2 | 12% | signature and 4★+ dishes, R&D variants |
| Begadang (late-night) | Larut only, replaces the mix there | 20,000 | 50 | 15 | 1–2 | 4% | short menu, warm food, coffee |
| Pesan antar (delivery) | 0 until a delivery channel opens (§7.4) | 30,000 | 900 (order to door) | — | 1–4 | 0% | packaging-safe dishes |

Budgets grow with the location's purchasing power (§7.5), **not** with the
player's wealth or level (§8.2): a rich chain does not earn the right to charge more.

**What each type values**

| Type | Values | Sensitive to | Good strategy |
|---|---|---|---|
| Ojek & komuter | speed, takeaway, easy access | queues, traffic, parking | grab-and-go counter, drink + snack paket |
| Office worker | speed, predictable quality, value | queue time, price, the lunch window | lunch paket, fast dishes, prep |
| Student | price, filling portions, promos | price, social buzz | student bundle, loyalty stamps, social promo |
| Family | seats, cleanliness, variety, comfort | crowding, hygiene, waits | big tables, broad menu, restroom |
| Tourist | local specialties, signature dishes, ambience | discoverability, authenticity | the local signature, landmark tie-ins |
| VIP | comfort, premium quality, exclusivity | ambience, stock-outs, service | VIP hall, premium menu, reservations |
| Pecinta kuliner | quality, novelty | inconsistency, low quality | R&D variants, specials, premium ingredients |
| Pesan antar | accurate, intact, fast delivery | packaging, delays | packing station, delivery-safe menu |

**Food critic** (event, §10): one guest, budget 120,000, patience 45 s, review weight ×20.

### 5.2 Arrivals

**Formula**

```
arrivalsPerMin = BASE_ARRIVALS × locationTraffic × phaseTraffic × appeal × marketing × rivalShare

appeal     = ratingFactor × varietyFactor × ambienceFactor × repDemand × weather
ratingFactor   = 1 + 0.25 × (rating − 3)                 // 1★ 0.5 · 3★ 1.0 · 5★ 1.5
varietyFactor  = 1 + 0.06 × (availableDishes − 1)        // 10 dishes → 1.54
ambienceFactor = (1 + 0.12 × log2(interior + 1)) × decorAmbience
repDemand      = 1 + 0.04 × (repLevel − 1)               // Lv 25 → 1.96
marketing      = parking × billboard (existing log curves, §6)
rivalShare     = clamp(1 + 0.3 × (rating − rivalRating), 0.6, 1.4)   // §11.1
```

Variables: `rating` 1–5 (§5.5); `availableDishes` 1–10+ (unlocked and in stock);
`interior` 0–10; `decorAmbience` 1.00–1.15 (`designCatalog.ts`); `repLevel` 1–25;
`weather` 0.7–1.0; `rivalShare` 0.6–1.4, and **1.0 until rivals ship** (T4).

*Examples:*
- New Kemang, 2 dishes, rating 3.5, no marketing:
  6 × 1.0 × 1.0 × (1.125 × 1.06 × 1.0 × 1.0 × 1.0) × 1.0 × 1.0 ≈ **7.2 guests/min**.
- Late Kemang, rating 4.5, 10 dishes, interior 10, Lv 20, parking 3 and billboard 3:
  6 × (1.375 × 1.54 × 1.415 × 1.76) × (2.2 × 2.0) ≈ **139 guests/min**. Seating that
  load at ~23 s per guest needs ≈ 53 seats; a fully built Kemang has 40, so
  capacity upgrades still matter late (today's cap is ~37 guests/min).

Because demand keeps growing with rating, variety and reputation, capacity
upgrades stay useful for the whole game. The agent sim may cap visible guests for
performance; the analytic rate is not capped. This also fixes the
"new dish lowers income" trap: variety raises arrivals instead of averaging bills down.

**Appeal breakdown (why guests choose you).** The formula above sets *how many*
guests come. A second layer, added with guest types (Tier 2, §13), sets *which* types
convert and explains it to the player. For each guest type the warung gets an appeal
score 0–100, compared with the neighbourhood baseline and the rivals (§11.1):

```
appeal(type) = 0.22 × menuFit + 0.18 × valueFit + 0.16 × reputation + 0.12 × visibility
             + 0.10 × servicePromise + 0.08 × ambience + 0.08 × convenience + 0.06 × promotionFit
conversion(type) = baseShare(type) × appeal(type) / mean(appeal of you and rivals for that type)
```

| Factor (0–100) | From |
|---|---|
| menuFit | the type's preferred dishes and meal occasion are on today's menu (§8.4) |
| valueFit | dish prices against the type's budget and price sensitivity (§5.3, §5.4) |
| reputation | the branch rating and its sub-scores (§5.5) |
| visibility | signage, billboard, marketing reach, map position (§6.1, §7.4) |
| servicePromise | expected queue and wait for this type (§5.5) |
| ambience | cleanliness, decor, seats, weather protection (§6.3) |
| convenience | access, parking, takeaway or delivery, opening hours (§4.8) |
| promotionFit | an active campaign targets this type (§7.4) |

Weights are starting values. Guests can also choose a rival or nothing: better fit
wins a larger share, but some baseline foot traffic always remains. The market panel
(§5.9) shows these factors in plain words ("Mahasiswa: harga terlalu mahal").

### 5.3 Dish choice

**Rules.** A party member picks from *available* dishes (unlocked, in stock) by
weight `preference × affordability × quality`.

```
affordability = clamp(budget / dishPrice, 0, 1) ^ 2
quality       = 1 + 0.1 × dishStars + 0.05 × chefSkillLevel   // §6.2
```

If every dish weighs below `0.05`, the party leaves without ordering (counts as
"too pricey" in the report, not a walk-out).

### 5.4 Price tiers and price sensitivity

Per dish, chosen in Persiapan: **Murah** (cheap) ×0.8 price, **Normal**, **Mahal**
(premium) ×1.25. Price feeds affordability (§5.3), value fit (§5.2) and satisfaction
(§5.5), so premium pricing pays only with high quality and wealthy guests.

- Raising a price improves the contribution per sale (§7) and lowers conversion,
  most for price-sensitive types (students, ojek); it also raises the quality
  guests expect.
- Lowering a price draws price-sensitive guests, but only adds volume if capacity
  and marketing can carry it, and it thins the margin and loads the kitchen.
- The tier card shows the expected effect before confirming (a range of guests/day
  and margin per dish). A price change is never punished by a hidden reputation
  loss: value shows up only in the reviews and the value sub-score (§5.5).
- Later (Tier 4): a free price inside a recommended band and a portion size per
  dish, replacing the three tiers for players who want finer control.

**Acceptance:** raising a price raises margin per sale and lowers demand for
price-sensitive types more than for premium types (unit test); a price increase does
not always raise total profit (economy harness, §12.10).

**First version (built in T1f, before price tiers and guest types).** One guest budget
per branch; no player price control yet, so recipe levels and the venue set the bill.

```
menuBase   = Σ basePrice(d) × localPriceMult(d) × weight(d) / Σ weight(d)     // level 1, no multipliers
budget     = menuBase × 1.35 × location.mult × max(0.5, 1 + 0.15 × (rating − 3.5))
             × (venueMult × starQuality)^0.5                                    // venue = interior × storage × restroom × decor
demand     = 1 if avgBill ≤ budget, else (budget / avgBill)^2                   // multiplies arrivals
```

*Example:* the starting menu (Es Teh Rp4k, Nasi Goreng Rp15k) has menuBase Rp9.5k, so a
3.5★ Kemang stall's budget is about Rp12.8k; a bill of Rp25.6k (twice the budget) keeps
a quarter of the guests. The budget follows the menu fully: tested weaker links (power
0.75 and 0.5 on menuBase) left warungs whose recipe levels (which can't be undone) had
priced them out losing money with no way back. Price tiers (above) give the player that
way back; then the link can be revisited. The Menu panel shows "Tagihan rata-rata …
· anggaran tamu …" and how many guests stay away when over budget.

Tuning: `GUEST_BUDGET` in `economy.ts` (tolerance 1.35, perStar 0.15, standardPower 0.5,
elasticity 2).

**Price tiers (built after T1h, ahead of the rest of T2).** Murah ×0.8 / Normal / Mahal
×1.25 on the dish's price, chosen **per branch** per dish in the Menu panel (free, any
time, recovery included; saved on the branch, save v13). Ingredients cost the same at
any tier, so Mahal earns more per plate. Guests answer through the budget (fewer above
it) and satisfaction: Murah +5, Mahal −5 (0 for a dish at 3★ or more). Each dish card
shows the three prices and the chain's profit/day at each tier, the best in bold.
Guest types aren't built, so "most for price-sensitive types" waits for T2.

*Measured:* tiers don't lower margins: a profit-seeking player prices up to the budget,
so the tuned optimiser's margin rises from 58% to 65%. They soften the trap of
irreversible recipe levels (a mid warung's worst case at a 0.75 budget link goes from
−Rp189k to −Rp40k a day) but don't remove it (0.5: −Rp418k), so the budget still follows
the menu fully. Acceptance: a price increase lowers demand once over budget ✓, and does
not always raise total profit ✓ (unit tests).

### 5.5 Patience, waiting and satisfaction

**Rules**

- No free seat → the party queues at the door up to its door patience, then walks
  by (counted as **turned away**).
- Seated → the seat→food timer runs until the food arrives. If it expires, the
  party **walks out**: no payment, a 1★ review, and the table is freed.
- Each served guest gets a satisfaction score 0–100 and leaves a 1–5★ review.

**Formulas**

```
waitRatio    = waitSec / (patience × patienceBonus)          // patienceBonus from interior & staff traits
satisfaction = 100
             − 50 × clamp(waitRatio − 0.5, 0, 1)            // waiting past half patience hurts
             + 8  × (dishStars − 2)                          // quality
             + priceTierDelta                                 // Murah +5, Normal 0, Mahal −5 (0 at ≥3★)
             + 10 × (cleanliness/100 − 0.7)                   // §6.3
             + ambienceBonus (0..10)
review       = 1 + round(4 × clamp(satisfaction, 0, 100) / 100)
rating       = (10 × 3.5 + Σ last 50 reviews) / (10 + n)      // Bayesian average per branch
tipChance    = baseTip × (0.5 + satisfaction/100)
```

Variables: `waitSec` seconds from seating to food; `patience` from §5.1;
`patienceBonus` 1.0–1.6; `dishStars` 0–5; `cleanliness` 0–100; `ambienceBonus` 0–10;
`baseTip` from §5.1.

*Example:* an office worker (patience 40 s) waits 30 s → `waitRatio` 0.75 → −12.5;
dish 2★ → 0; Normal price → 0; cleanliness 80 → +1; ambience +5 → satisfaction
**93.5** → review 1 + round(3.74) = **5★**. The same guest waiting 41 s walks out.

**Abandonment cleanup** (JUR-018): when a party walks out, in one step: cancel its
pending order (remove it from the order queue, or mark a cooking/ready order as
waste), release its seat, emit `customerAbandoned` (§0.1 D), and show a cue over the
seat. A chef or waiter finishing that order afterwards finds no guest and drops it:
a late delivery can never serve a guest who has left.

**Background branches** (JUR-006): satisfaction and rating for a branch not on
screen come from the analytic model (expected wait from its throughput margin),
updated on the same `SAT_TICK_SEC` cadence. An unmeasured branch is never treated
as 100%.

**Rating sub-scores** (Tier 4). The star rating stays the headline; behind it the
branch keeps six explainable sub-scores from the same reviews, each a rolling
average of what drove the review: **food quality**, **value for money**, **service
speed**, **cleanliness**, **atmosphere**, **reliability** (stock-outs and closures).
The rating card names the weakest one with its fix. One bad day can't sink a branch:
the Bayesian prior and the 50-review window bound any single day's effect.

**Tuning:** shares, budgets, patience and tips in the tables above;
`RATING_PRIOR = 3.5`, `RATING_PRIOR_WEIGHT = 10`, `RATING_WINDOW = 50`.

**Edge cases:** a party is paid and reviewed as one unit; a rush raises traffic
but not budgets; a branch with no reviews shows rating 3.5 "new".

**Dependencies:** staff (§6.2), cleanliness (§6.3), stock (§9), events (§10).

**Acceptance criteria**

- Unlocking an additional dish never lowers expected profit/min in the analytic model.
- A guest whose wait exceeds patience never pays.
- Rating moves toward 5 for a branch with zero walk-outs and quality ≥ 3★, and toward
  2 with 30% walk-outs (sim, 200 guests).

### 5.6 Taste profiles

**Rules.** Every dish has a profile on four axes, 0–3: **Pedas** (spicy),
**Manis** (sweet), **Gurih** (savoury), **Segar** (fresh). Every guest type and
every city has a taste vector, −1 to +1 per axis. Per dish, a **bumbu level**
(0–3, set in Prep) overrides its Pedas value and costs +3% ingredients per level.

```
taste = clamp(1 + 0.15 × Σ_axis dish[axis] × (typeTaste[axis] + cityTaste[axis]), 0.5, 1.8)
dishWeight = preference × affordability × quality × taste        // extends §5.3
```

*Example:* Soto Ayam (P1 M0 G3 S1) for a Bandung student (type P+0.5 G+0.25,
city P+0.5 G+0.25 S−0.5): Σ = 1×1.0 + 3×0.5 + 1×(−0.5) = 2.0 → taste **1.3**.

**Acceptance:** each city's top-3 dishes by expected orders differ from Jakarta's.

### 5.7 Pelanggan setia (regulars)

**Overview.** Happy guests can become named regulars who come back, ask for
things, and talk about you.

**Rules**

- A guest who leaves a ≥ 4★ review becomes a regular with chance `REGULAR_CHANCE`,
  up to `REGULAR_CAP` per branch. A regular has a name, a chibi look, a type, a
  favourite dish and **hearts** (0–5, start 1).
- Regulars visit every 1–3 in-game days in their favourite phase.
  Favourite served at `waitRatio ≤ 0.5` → +1 heart (max one per visit);
  walk-out → −2 hearts. At 0 hearts the regular leaves for the rival (one
  "win back" event may return them).
- **3 hearts:** requests (one active at a time, 2–3 day deadline): a dish at a bumbu
  level, a catering job, a variant from R&D. Rewards: money, rep points, recipe hints.
- **5 hearts:** *Pelanggan Emas* — arrives with +2 friends, and offers one large contract.

**Formula (word of mouth):** `traffic × min(1.30, 1 + 0.005 × totalHearts)`
(12 regulars × 5 hearts = 60 hearts → +30%).

**Edge cases:** a regular never visits a closed or visiting-only branch; offline
visits count as served at the branch's average satisfaction, never as walk-outs.

**Acceptance:** losing a regular is always preceded by a visible heart drop with the reason.


**Loyalty at scale.** Named regulars are capped per branch (`REGULAR_CAP`); every
other returning guest is part of a **cohort** per guest type (visit rate, average
satisfaction trend), so loyalty costs no extra agents. A **loyalty card** (§7.4)
raises repeat visits at a small discount; discounts are never mandatory.

### 5.8 Service recovery

**Rules.** When a guest is unhappy (a long wait, a wrong or burnt dish, a stock-out
substitution), the player may answer once from a short list. Similar incidents are
batched into one service alert ("3 tamu kecewa di jam makan siang"), never a modal per
guest; an unanswered alert defaults to *do nothing*.

| Response | Cost | Effect |
|---|---|---|
| Minta maaf + diskon kecil | 10% of the bill | the review improves one star (max 3★) |
| Ganti hidangan | the dish's ingredients and one cook slot | the review is graded as if served on time, if the redo arrives within half the patience |
| Refund | the whole bill | no review (instead of 1–2★) |
| Hadiah loyalitas | one loyalty stamp | a regular keeps their heart; others +5 satisfaction |
| Biarkan (do nothing) | nothing | the review stands |

Refunds and discounts are booked in the day statement (§7). **Acceptance:** recovery
costs are recorded exactly once; batching never answers an incident twice.

### 5.9 Market research and positioning

**Market panel** (*Pasar*, Tier 4; a basic version in Tier 2). Per branch: the guest
mix by phase, the spending range and price sensitivity, top requested dish
categories, rivals' strengths, a foot-traffic map, nearby demand generators (offices,
schools, campuses, transit, tourist sites, homes, markets) and upcoming local events
and roadworks. The basic view is free; a marketing lead (§6.2) or surveys make it
more precise. A critical mechanic is never hidden behind paid currency.

**Positioning** (Tier 4). When a branch opens, the player picks an identity; changing
it later costs a game day of reduced appeal and a small fee.

| Positioning | Wins | Gives up |
|---|---|---|
| Warung Hemat | students, ojek (+value fit); high volume | lower margin; premium types −appeal |
| Cepat & Praktis | office, komuter (+service promise); takeaway | families and tourists −ambience |
| Keluarga | families (+ambience, seats); broad menu | ojek −convenience; slower turnover |
| Khas Daerah | tourists, food enthusiasts (+menu fit for local dishes) | needs the specialty and local ingredients |
| Premium | VIP, food enthusiasts; high margin | students and ojek −value fit; low volume |
| Kedai Kekinian | students (+social buzz); drinks and snacks | office −menu fit at lunch |

Each identity gives its types about +10 appeal and the others about −5. No identity
wins every location: the harness (§12.10) checks that each one is best somewhere.

---

## 6. Capacity, staff and facilities

### 6.1 No dead upgrades

Every facility level must move a stat shown in the flow chart or the shift report.
When the warung builder ships (§6.6), facility levels become object unlocks and
capacity comes from placed objects (§6.6.12); the effects below carry over to those objects.
Rework of effects (the current log curves are kept where noted):

| Facility | Effect per level |
|---|---|
| Kitchen | +1 stove (parallel cooking), +1 chef slot (max 6) |
| Dining | +2 seats |
| Tools | cook speed `+0.4·log2(lv+1)` (kept), dish quality +0.05/level |
| Interior | ambience (kept), patience +4%/level |
| Restroom | cleanliness decay −15%/level, satisfaction +2/level |
| Storage | stock capacity +40%/level, spoilage −20%/level (§9) |
| VIP hall | +2 VIP seats, VIP guests appear (lot 2+) |
| Parking | traffic `+0.6·log2(lv+1)` (kept), family/VIP share +2%/level |
| Terrace | +2 seats, dinner traffic +10%/level |
| Staff room | stamina recovery +25%/level |
| Office | manager slot at Lv1, offline efficiency (kept), auto-restock at Lv2 |
| Billboard | traffic `+0.5·log2(lv+1)` (kept), tourist share +2%/level |

### 6.2 Staff 2.0

**Overview.** Staff are individuals, not counters.

**Rules**

- Each staff member has: name, chibi look, role (chef / waiter / cleaner /
  manager), **Speed**, **Skill**, **Stamina** (1–5 each), level 1–10, wage, one trait.
- **Hiring:** each branch has a candidate pool of 3, refreshed every in-game day.
  Better candidates ask higher wages. Hiring costs a one-time fee (today's `hireCost`).
- **Stamina** drains while working (`−1 per 30 s busy`, 5 = 150 s of work before
  "tired"). Tired staff work at 70% speed and double mistake chance; idle and
  staff-room time restores stamina.
- **Experience:** staff gain XP per guest served; levels raise one stat and the wage (+8%).
- **Traits** (one each): *Cekatan* +15% speed · *Ramah* +30% tips · *Teliti* −50%
  mistakes · *Kuat* +50% stamina · *Kalem* rush patience +10% · *Pelupa* +50%
  mistakes but −20% wage.
- **Cleaner** (new role): restores cleanliness. **Manager**: runs Prep
  automatically and improves offline efficiency (§11.3, §12.4).
- **Mistakes** (chefs): burnt dish chance `4% × (6 − Skill)/5 × tiredMult`, which
  wastes ingredients and restarts cooking.

- **More roles** (unlock by era, §3.2): **Penjaga stok** (storekeeper: receiving
  checks, FEFO discipline, waste −30%), **Supervisor** (shift planning, service
  recovery alerts answered with the best default, training), **Kepala pemasaran**
  (marketing lead: campaign reach +20%, sharper market research). Each is one
  person with the same stats, never a dozen hidden ones.
- **Training** (Tier 3): costs money and takes the person off the floor for part of a
  shift, then raises one stat by 1 (capped at 5). Experienced staff cost more, waste
  less and work faster; turnover costs a new hiring fee and training time.
- **Owner first.** In Era 1 the owner works one role (cashier or prep) at no wage;
  hiring becomes necessary when demand outgrows the owner (§7.1).

**Wages** are recurring costs paid per game day for the shifts worked (§7); the
one-time hiring fee (`hireCost`) is separate. Wage levels are game estimates per city
band and role, labelled as such, never a claimed legal minimum wage (§7.5).

**Tuning:** stamina drain, trait values, wage table per game day by role and city
band (Jakarta first values in §7.1), level factor +8% per level.

**Acceptance criteria:** a tired chef cooks slower in the agent sim; trait effects
are unit-tested; a full shift with no staff room produces at least one tired chef
at kitchen-bound load.

### 6.3 Cleanliness, equipment and food safety

- **Cleanliness** 0–100 per branch: −0.3 per served guest (restroom reduces it),
  +6 per cleaner action, + a cleaning schedule in Persiapan. Below 50: satisfaction
  −10 and inspection risk (§10.3 E-SG2). Storage discipline (§9) and equipment
  condition feed it too.
- **Equipment condition** 0–100 per stove (and per station, §6.5): −1 per dish
  cooked. Worn equipment cooks slower (×(0.7 + 0.3 × condition/100)) and varies
  quality more. Below 40, breakdown chance 2% per dish (the stove is offline until
  repaired). Breakdowns are telegraphed: a warning at 50, a second at 40.
- **Maintenance**: preventive service in Persiapan or a quiet phase restores
  condition at ~25% of the emergency repair cost (repair = 20% of the stove's
  facility cost, and the stove is out for a phase). A maintenance contract (office
  Lv 1) services automatically at +30%. Higher facility levels raise capacity and
  reliability, not arbitrary income.
- **Food safety.** Each dish has a risk class (§8.1); unsafe storage (§9: wrong
  storage type, expired batches) and low cleanliness raise a branch's hygiene risk.
  Health inspections are announced or follow a predictable cadence (one per in-game
  week per branch, ± a day). Failing one costs a fine, a temporary menu restriction
  or a short closure, never a game over; passing gives a certificate (+5% appeal for
  a week).

**Acceptance:** wear is gradual and two warnings precede any breakdown; preventive
maintenance is always cheaper than repair; an inspection is never a surprise.

### 6.4 Morale, schedules and promotions

**Rules**

- **Morale** 0–100 per staff member (start 70). Day-end changes: wage ≥ market +5
  (≥ 120% of market +10); a 3★ shift +5; *Puji* (praise, tap once a day per person) +3;
  overtime day −8; tired for > 30% of the shift −10; a 1★ shift −5.
- **Effects:** morale ≥ 80 → +10% speed; < 40 → −15% speed and ×1.5 mistakes;
  < 25 → quit chance `QUIT_CHANCE` per day, warned one day ahead.
- **Schedules:** each staff member works **Shift A** (Pagi–Sore), **Shift B**
  (Sore–Larut) or **Penuh** (all day: wage ×1.5 for the extra hours, −8 morale/day).
  Peak coverage becomes a planning puzzle.
- **Poaching** (rival event, §11.1): a staff member level ≥ 6 gets an offer of
  wage +30%. Match it (wage up permanently) or lose them.
- **Promotion:** a staff member level ≥ 8 with morale ≥ 60 can be promoted to
  manager of another branch (manager level = staff level − 5, traits kept).

**Acceptance:** an all-Penuh roster paid at market wage, with no praise and no staff
room, loses ≥ 15 average morale over 5 days in the sim (−8 overtime + 5 wage − 10
tired per day).


**Templates and automation.** Shifts are set from templates (Pagi-heavy, lunch-heavy,
evening-heavy, all-day, plus **Shift Larut** when staying open late, §4.5) with
the forecast's recommended head-count; advanced players override per person.
Understaffing slows service; overstaffing costs wages and idle time; fatigue only
builds during scheduled work. Early game: pick a template. Mid game: a manager
assigns from the forecast. Late game: a chain operations manager applies policies to
every branch with per-branch overrides (§11.3).

### 6.5 Kitchen stations, orders and prep (Tier 3)

**Overview.** The kitchen stops being one number. Dishes route through stations, and
the player can see which station is choking and choose how orders are prioritised.
It stays readable: a few stations, a few policies, no per-order tapping.

**Stations** (added gradually, each a facility card):

| Station | Cooks | Unlocks with |
|---|---|---|
| Meja persiapan (prep counter) | washing, cutting, marinating, portioning | kitchen Lv 1 (starts as the owner's bench) |
| Kompor / wajan (stove, wok) | fried and hot dishes | kitchen Lv 1 |
| Rebus (boiling) | noodles, soups, hot drinks | kitchen Lv 2 |
| Panggang (grill) | sate and grilled dishes | lot 2 |
| Minuman (beverage) | tea, coffee, iced drinks | Kopi Susu unlocked |
| Saji & bungkus (plating, packing) | dine-in finishing, takeaway and delivery packing | lot 2 or delivery |

Each dish has a **route** through one or more stations (§8.1). A missing station
blocks the dish or uses a slower workaround (×1.5 time) shown on the menu card.

**Work orders.** Every order becomes a work order with its dish, ingredients,
stations, estimated finish, priority (normal, group, takeaway, VIP, timed order) and
the guest's patience deadline. The kitchen panel shows a compact queue and station
load.

**Service policy** (one choice, changeable any time):

| Policy | Helps | Costs |
|---|---|---|
| Urut datang (first in, first out) | fairness | nothing special |
| Tercepat dulu (fastest first) | throughput in a rush | complex dishes wait longer |
| Gabung pesanan (batch groups) | efficiency for groups | one guest may wait longer |
| VIP dulu | VIP satisfaction | regulars and others wait |
| Bungkus dulu (takeaway first) | delivery and takeaway times | dine-in waits |

**Batch prep.** A few base items (rice, broth, sauce, marinated protein) can be
prepared ahead in Persiapan or a quiet phase as **one setting per item** (how many
portions). Prep uses staff time and stock up front and cuts order time in the rush;
too much becomes waste when demand falls. Better forecasts and recipe skill raise
yield. Never a tapping minigame.

**Formulas**

```
stationLoad(s)  = Σ queued work minutes at s / (staff at s × condition factor)
kitchenCapacity = min over stations of (60 / mean route minutes at s) × staff at s   // feeds throughput(), §0.1 C
prepSaving      = PREP_SAVING × min(1, preppedPortions / ordersUsingIt)          // PREP_SAVING ≈ 0.35 of that step
```

**Acceptance criteria:** station bottlenecks appear in the throughput estimate and the
"what is limiting my warung" line (§3.6); each policy produces its documented queue
order (unit test); prep left over at day end is booked as waste (§7).

### 6.6 Warung builder (build and design your own restaurant)

**Overview.** Today every warung is the same building. Each branch has four fixed lots
(36 × 20 m in total) holding ten rooms at fixed positions with fixed doors; tables slide
only along fixed rows, stoves sit on one fixed line, and the gated Design mode (A2-005)
only swaps floors, walls, furniture sets, stove finish and decor. The builder replaces
that with a **sim-building layer**: the player draws walls and rooms, chooses and places
every table, stove, counter and decoration, picks the kitchen style and the facade, and
expands onto more land, so no two warung look or work alike. The layout is gameplay,
not decoration: walking distances, kitchen flow, seat mix, comfort and curb appeal all
feed the simulation.

**Player fantasy.** "This is *my* warung: lesehan in the back, a coffee bar by the
window, an open kitchen where guests can watch the wok, and the busiest tables right
by the pass."

**Design pillars for the builder**

1. **Function first.** Every object does something the simulation uses (seats,
   cooking, storage, comfort, charm, speed). Pure decoration exists but is never needed
   to run well.
2. **Layout matters.** Distances and adjacency change throughput, so a good floor plan
   beats a pretty one at rush hour, and the best warung are both.
3. **Freedom with guard-rails.** Anything is placeable if it can be reached and used;
   the builder explains every rule it enforces in plain words and never silently
   refuses.
4. **Never a chore.** Templates, copy-to-branch, drag to paint, undo and auto-fix keep
   it fun on a phone; a player who doesn't care for building can apply a template and
   play.
5. **Your save stays yours.** Existing warung convert to an equal layout; nothing a
   player built or bought is lost.

#### 6.6.1 Land and the plot

- **Bigger, location-shaped land.** Each location has a **parcel map**: a starting
  parcel and the adjacent parcels the player can lease or buy, each with its own shape,
  frontage and price (§7.1 lease model: deposit + weekly rent). Parcels replace the four
  fixed lots.

  | Location | Starting parcel (default tiny warung) | Fully expanded | Character |
  |---|---|---|---|
  | Kemang side street | 6 × 8 m stall in a ruko row | ~48 × 32 m, corner plot onto the main street | wide frontage, garden space |
  | Gambir / Monas | 5 × 10 m ruko unit | ~40 × 28 m over three ruko units | deep and narrow; lunch-rush counters |
  | Kota Tua | 6 × 12 m heritage ruko | ~36 × 30 m with an inner courtyard | heritage facade rules (§6.6.6), high ceilings |
  | Ancol | 8 × 8 m beach kiosk | ~50 × 30 m with a beach deck | open-air, weather exposure (§4.8) |

- **Grid.** Building uses the existing 0.5 m snap grid (`SNAP`), with 1 m tiles for
  floors and walls. Object footprints are whole half-metres.
- **Zoning by tile.** Every tile is **indoor**, **outdoor** (terrace, garden, parking,
  frontage) or **public** (sidewalk; only frontage items with a permit). The street side
  of the plot is the frontage.
- **Second floor** (§6.6.10, late): selected parcels allow an upper floor or rooftop.

#### 6.6.2 Walls, doors, windows and rooms

- **Draw walls** by dragging along tile edges; **doors** (single, double, swing,
  sliding, kitchen pass-through) and **windows** go into walls. Wall styles come from
  the catalogue (bata, kayu, bambu, kaca, ruko plaster, heritage).
- **Rooms are recognised by what's in them**, not by a facility rect. An enclosed area
  becomes a room type when it meets that type's requirements; open-plan spaces may hold
  several **zones** marked with a floor or a divider.

  | Room / zone | Requires | Gives |
  |---|---|---|
  | Dapur (kitchen) | ≥ 1 stove + ≥ 1 prep counter; a door or pass to a serving area | cooking (§6.5) |
  | Ruang makan (dining) | ≥ 1 table with seats; reachable from the entrance | seats |
  | Ruang VIP | premium tables, a door separating it, ambience ≥ 60 | VIP seats (§5.1) |
  | Teras (terrace) | outdoor tiles with tables | seats; weather-exposed (§4.8) |
  | Toilet | toilet stall + sink | cleanliness, family appeal (§6.3) |
  | Gudang (storage) | shelves; fridge or freezer for chilled or frozen | stock capacity by type (§9) |
  | Ruang staf | lockers + bench | stamina recovery (§6.2) |
  | Kantor (office) | desk + chair | manager slot, reports (§11.3) |
  | Parkir | marked bays on outdoor tiles, reachable from the road | traffic for drivers and families (§6.1) |
  | Taman / frontage | outdoor tiles with plants, benches | charm, curb appeal (§6.6.6) |
  | Kasir & antrean (cashier and queue) | cashier counter + queue space | ordering point; door queue becomes a visible line (§5.5) |
  | Konter bungkus (takeaway counter) | counter facing the street or entrance | takeaway and delivery orders (§5.1) |

- A room that loses a requirement shows a warning card ("Dapur tanpa meja persiapan")
  and stops giving its function until fixed; nothing is deleted.

#### 6.6.3 Objects: tables, seats, kitchen and service

Every object has a **footprint**, **access tiles** (where a guest or staff member must
stand to use it), **stats**, a **price**, a **style** and **condition** (§6.3). Objects
can be moved, rotated (4 ways) and sold (refund 50%, 100% within the same build
session).

**Seating** (the player decides the seat mix):

| Object | Seats | Footprint | Good for | Notes |
|---|---|---|---|---|
| Meja 2 (two-top) | 2 | 1 × 1.5 m | couples, office | efficient turnover |
| Meja 4 | 4 | 1.5 × 2 m | families, groups | the all-rounder |
| Meja panjang (long table) | 6–8 | 1.5 × 4 m | families, rombongan (§10.2.2) | seats groups together |
| Konter bar | 1 per 0.6 m | 0.6 m deep | ojek, students, solo | fastest turnover, low comfort |
| Lesehan (floor mats) | 4–6 | 2 × 2.5 m | families, tourists | high charm, slower turnover, shoes-off area |
| Sofa / booth | 4 | 2 × 2 m | VIP, food enthusiasts | high comfort, needs ambience |
| Bangku teras | 2–4 | outdoor | ojek, students | cheap, weather-exposed |

Seat **comfort** (0–5) adds patience (+4% per point) and satisfaction; **turnover**
(eating time ×0.8–×1.3) is the trade-off.

**Kitchen** (the player decides the kitchen style; stations of §6.5 are these objects):

| Object | Station | Options |
|---|---|---|
| Kompor (stove) | wok / stove | anglo arang (charcoal: flavour +, slow, smoke), kompor gas 1-tungku, 2-tungku, kompor industri (fast, costly), induksi (clean, needs power) |
| Panci rebus / steamer | boiling | single pot, multi-pot range, steamer tower |
| Panggangan (grill) | grill | sate grill (smoke, charm when visible), flat-top |
| Penggorengan (fryer) | fryer | wajan dalam, deep fryer |
| Meja persiapan | prep | small bench, steel prep table, prep table with sink |
| Mesin kopi / dispenser | beverage | teko & termos, espresso machine, juice and ice station |
| Wastafel cuci (washing sink) | cleaning | single, double; near prep → cleanliness + |
| Kulkas / freezer / rak | storage | capacity by type (§9) |
| Jendela saji (pass) | pass | where cooked food waits for waiters; its position sets serving distances |
| Exhaust hood | — | removes smoke; needed above charcoal and grills indoors |

**Kitchen styles** are layouts the player builds, each with a trade-off the sim models
through distances and adjacency (§6.6.4): **line** (stations in a row: simple, long walks
in big kitchens), **galley** (two facing rows: compact, busy aisle), **island** (central
prep: short walks, needs space), **open kitchen / dapur terbuka** (visible from dining:
+charm and food-enthusiast appeal, but cleanliness and smoke show to guests).

**Service objects:** cashier counter, waiter station (where idle waiters wait and grab
cutlery; its position cuts serving walks), dish-return rack, menu board, queue
stanchions, takeaway shelf, hand-wash point.

**Comfort and climate:** fans, AC (needs power, §6.6.8), heaters for Bandung, curtains
and awnings (sun and rain).

**Decor and lighting:** the existing catalogue (plants, lamps, lampion, bookshelf,
aquarium, gunungan…) grows with themes (§6.6.5); light fixtures set the light level used
by night appeal (§4, §4.7).

#### 6.6.4 Layout drives the simulation

The builder is a strategy layer because the sim reads the real layout:

- **Pathfinding.** Guests and staff walk a grid path (A* on the walkable tiles) instead
  of fixed waypoints. Walking time between entrance → seat, pass → table and stove →
  prep → pass becomes real service time.
- **Walkways.** Main aisles need ≥ 1 m, kitchen aisles ≥ 0.8 m; narrower paths slow
  everyone (×0.8) and a blocked path is not allowed (the builder refuses with the
  reason and highlights the blocking object).
- **Adjacency.** Neighbouring stations speed each other: prep next to the stove −10%
  cook time; fridge within 2 m of prep −5%; washing sink by prep +cleanliness; pass next
  to the stove −walk. Kitchen noise and smoke next to dining lower comfort unless a wall
  or hood sits between.
- **Distances in the estimate.** `throughput()` (§0.1 C) gains a layout term: mean
  serve distance, mean seat-to-door distance and kitchen route length, so the flow chart
  and every purchase card (§3.6) show how a layout change moves capacity.
- **Overlays** (the existing heatmaps grow): guest flow, waiter walking, wait times,
  comfort, noise, light, charm, cleanliness. One tap switches overlays in build mode.

```
serveSec(table)   = pathLength(pass → table) / waiterSpeed + DELIVER_HANDOFF_SEC
seatCycleSec      = walkIn + order + cook(route, adjacency) + mean serveSec + eat × turnover + walkOut
layoutEfficiency  = 1 − mean(serveSec − idealServeSec) / seatCycleSec     // shown as "Efisiensi tata letak"
```

*Example:* moving the busiest four tables from the far wall (pass distance 11 m) to
beside the pass (3 m) at waiter speed 1.3 m/s cuts each delivery by ~6 s; with a 70 s
seat cycle that is ~9% more turns (70 / 64 s) at those tables in a rush.

#### 6.6.5 Ambience, comfort and themes

- **Tile scores** computed when the layout changes (never per frame): **charm** (decor,
  plants, art, views from windows), **comfort** (seats, climate, space per seat),
  **noise** (kitchen, street, crowding; walls and plants reduce it), **light** (fixtures,
  windows; day and night), **cleanliness** (§6.3, per area).
- They roll up into each room's **ambience 0–100**, which feeds `ambienceFactor` (§5.2),
  the atmosphere sub-score (§5.5), VIP requirements and guest-type appeal (families want
  comfort, tourists charm, students cheap seats with light and outlets).
- **Themes** (*gaya*): Warung Jawa (wood, batik, lesehan), Kopitiam (marble tables, tiles,
  ceiling fans), Industrial (concrete, steel, Edison bulbs), Kekinian (pastel, neon, photo
  wall), Betawi (ondel-ondel, red-green), Bali (stone, thatch, offerings), Pesisir (rattan,
  sea blue). Four or more items of one theme in a room give a **set bonus** (+charm, and
  +appeal for the theme's guest types). Themes are cosmetic paths to the same numbers, so
  no theme is required to win.
- **Photo spots**: a mural, a big sign, a plant wall. Students and Kekinian fans share
  them (+visibility, §5.2) when they are lit and clean.

#### 6.6.6 Exterior and curb appeal

The street front is the warung's advert. Facade style (ruko plaster, kayu, kaca modern,
heritage), signboard (size, neon, wood carving; the name from §7.1), awning, menu board,
frontage seating, lighting, plants, a gerobak display, banners from campaigns (§7.4),
and parking layout. They add up to **curb appeal 0–100**, which feeds visibility (§5.2)
and the first guess of passers-by. Location rules shape it: **Kota Tua heritage** keeps
the historic facade (only colours, signs and lighting change, with a heritage charm
bonus); **Ancol** facades must survive salt and rain (weather wear, §4.8).

#### 6.6.7 Build mode and tools

- **Build mode** (*Mode Renovasi*) opens over the live warung. Small changes (moving a
  table, adding decor) happen during service; structural changes (walls, rooms, kitchen
  equipment) close the affected area until confirmed, and its seats or stations stop
  meanwhile (§6.6.9).
- **Tools:** place, move, rotate, sell; drag-paint floors and walls; draw rooms
  (rectangle and wall-by-wall); copy and paste an area; **undo / redo** (50 steps); a
  ghost preview with the price, the stat change and every warning before confirming;
  **auto-fix** (suggest the nearest valid spot); one-tap **templates**.
- **Cost preview:** each build session shows the total to pay and the refunds before the
  player confirms; nothing is charged until **Selesai** (done).
- **Phone first:** one-thumb placement with a drag handle, snap, zoom to the room, large
  rotate and confirm buttons; no hover-only information; keyboard and gamepad shortcuts
  on desktop.

#### 6.6.8 Utilities (mild realism)

Each parcel has hookups at its edge: **gas** (or LPG tank spots), **water** and
**electricity** with a capacity (kVA tier). Stoves need gas or power, sinks and toilets
need water within reach of a pipe run, AC and induction need power. Upgrading the
supply costs money and raises the monthly utility bill (§7); exceeding it trips a
breaker (a short outage event, telegraphed, §4.8). Off by default in Santai (§12.3).

#### 6.6.9 Construction and renovation (mild realism)

Structural work takes game time (a few game hours, faster with a contractor upgrade),
can be scheduled into Tutup (§4.6) so service is not hit, and costs money up front. A
renovation of a whole floor reopens with a **Grand re-opening** buzz (+10% traffic for a
day, like the rush buzz of §10.2.2). Small moves are instant.

#### 6.6.10 Upper floor, rooftop and seasons (late)

Selected parcels add a second floor or rooftop reached by stairs (stairs take space and
add walking time): rooftop dining with a view (+charm at night), a function room for
events (§10.4). Seasonal decor sets (Ramadan, 17 Agustus, Tahun Baru) swap in for a
period and return each year (§12.2).

#### 6.6.11 Blueprints, templates and sharing

- **Templates** per format (tiny stall, warung, kopitiam, family restaurant, takeaway
  kitchen) give a working layout in one tap; a player who doesn't enjoy building is never
  disadvantaged by more than the template's honest efficiency.
- **Blueprints**: save a layout, apply it to another branch with a matching parcel (the
  builder adapts it and lists what doesn't fit), share as a code (the existing signature
  system grows into this; A2-006 and A2-007 are fixed first). Applying a blueprint shows
  its full price before building.
- **Gallery** (later, online): browse shared warung; never a competitive board.

#### 6.6.12 Migration, economy and rules

- **Existing saves** convert each branch's facilities and lots into an equal built layout
  on a parcel of the same total size: the same rooms where they stand today, the same
  tables, stoves and decor, at no cost. Its capacity, ambience and prices must equal the
  old values (round-trip test).
- **Facilities become objects and unlocks.** Capacity now comes from placed objects
  (seats = placed seats, stoves = placed stoves, storage = placed shelving); facility
  "levels" become **unlocks** for better objects (e.g. *Dapur Lv 3* unlocks industrial
  stoves) gated by Juragan level and money. §6.1's "no dead upgrades" applies to every
  object: each must move a number the player can see.
- **Costs** are asset purchases (§7.1 ledgers: book value, condition, resale 50%).
  Running costs follow what's built: more floor space raises cleaning, more lights and
  AC raise utilities, bigger parcels raise rent.
- **Limits** keep it fair and fast: an object cap per parcel by area, a decor charm
  cap with diminishing returns (`AMBIENCE_CAP`), and pathfinding recomputed only on
  change.
- **Determinism:** the layout is data in the save (versioned, validated: anything that
  no longer fits is returned to storage, never deleted).

**Edge cases:** a layout with no path from the street to a seat cannot be confirmed;
selling the last stove closes the kitchen with a warning (allowed, e.g. a drinks-only
kopi bar needs no stove but needs a beverage station); a weather-exposed terrace closes
in heavy rain (§4.8) unless covered; a rush door queue needs queue space or spills onto
the sidewalk at −20% door patience.

**Dependencies:** sim pathfinding (§0.1 A), throughput estimate (§0.1 C), stations
(§6.5), cleanliness and condition (§6.3), storage (§9), ambience and appeal (§5.2, §5.5),
night light (§4, §4.7), money and ledgers (§7, §7.1), weather (§4.8), signatures
(A2-006/007).

**Tuning knobs**

| Knob | Start | Safe range | Affects |
|---|---|---|---|
| starting parcel | 48 m² (Kemang) | 30–80 m² | early layout freedom vs cost |
| max land per location | ~1,500 m² | 800–2,500 m² | late-game building scope |
| aisle minimum (main / kitchen) | 1.0 / 0.8 m | 0.8–1.2 / 0.6–1.0 | crowding vs density |
| adjacency bonus (prep–stove) | −10% cook | 5–15% | value of kitchen planning |
| seat comfort → patience | +4% per point | 2–6% | value of nicer seats |
| set bonus threshold | 4 items | 3–6 | how hard themes are to complete |
| object resale | 50% (100% same session) | 30–70% | cost of experimenting |
| object cap per 10 m² | 6 | 4–10 | performance and clutter |

**Acceptance criteria**

- Two players starting the same location can build layouts that differ in room
  positions, seat mix and kitchen style, and both can run profitably (harness).
- Moving tables closer to the pass measurably shortens serve times in the sim, and the
  estimate shows the change before confirming.
- Every refused placement names its rule; no layout can block the path from the street
  to any seat or station.
- An old save converts to a layout with equal capacity, ambience and prices
  (round-trip test), and loses nothing.
- Build mode works one-handed on a 375 × 812 phone; undo restores the previous state
  exactly.
- Pathfinding updates in < 50 ms after a change on a mid-range phone; no per-frame
  layout scoring.

**Build steps, most important first** (each a playable slice; tiers in §13):

| Step | Delivers | Why it comes here | Tier |
|---|---|---|---|
| **B0 Layout data and pathfinding** | `BranchLayout` (tiles, walls, doors, objects) in the save; old saves converted; grid A* paths for guests and staff; validation with plain-language reasons | everything else stands on it, and walking distances become real | T3 (before §6.5) |
| **B1 Place what matters** | free placement, rotate, move, sell for tables (all seat types), stoves, prep, pass, cashier, sinks, storage; capacity from placed objects; build mode with ghost, price preview and undo | the core promise: the player decides what kind of tables and stoves, and where | T3 |
| **B2 Walls, doors and rooms** | draw walls, doors, windows; rooms recognised by contents; zones; room warnings | turns fixed rooms into the player's floor plan | T3 |
| **B3 More land** | parcel maps per location, leases and expansion; outdoor terrace, parking, garden tiles | "the land is too small" | T3 |
| **B4 Kitchen style and flow** | equipment tiers and types, kitchen styles (line, galley, island, open), adjacency, layout term in the estimate, overlays | makes layout a strategy, not just looks | T3 (with §6.5) |
| **B5 Ambience and themes** | tile scores, room ambience feeding appeal, themes and set bonuses, photo spots, a bigger decor catalogue | gives looks a purpose | T4 |
| **B6 Exterior and curb appeal** | facade, sign, awning, frontage, lighting; heritage and coastal rules | the street front as advertising | T4 |
| **B7 Templates and blueprints** | templates, save and apply blueprints across branches, share codes (A2-006/007 fixed), cost preview | fast for players who don't love building; needed for many branches | T5 |
| **B8 Utilities and construction** | hookups and capacity, construction time, Tutup scheduling, grand re-opening | realism for players who want it | T7 |
| **B9 Upper floor, rooftop, seasonal sets, gallery** | stairs and a second floor, rooftop dining, seasonal decor, online gallery | delight and long-term expression | T7 |

---

## 7. Money: net profit, costs, capital and rewards

**Overview.** This section is the binding financial specification (see the header).
The player runs a business, so **revenue is not profit**: every sale has a cost, every
branch has running costs, expansion is a new obligation, and cash only grows by what
the warung actually keeps. The goal is not to keep the player poor; it is to make every
rupiah feel deserved and every big investment consequential.

**Player fantasy.** "Ramai sih, tapi untung nggak?" Busy is not the same as
profitable, and a good owner knows the difference.

### 7.0 Why the current economy snowballs

The 2026-12-07 economy audit traced the "hard start, trivial late game" curve to these
causes in the code. Each row names the rule below that replaces it.

| Cause | Where | Effect | Replaced by |
|---|---|---|---|
| Every bill goes to cash in full | `earn()` in `state.ts` | gross sales behave like profit | 7 Rules: accounting flow |
| No recurring costs | `ratePerMin()` returns gross sales | bigger branches are free money machines | 7 Rules: running costs |
| Background branches and offline time pay gross | `tickBackground()`, `offlineEarnings()` | expansion and absence multiply income with no burden | §7.6 |
| Dish upgrades raise prices with no demand response | `dishPrice()` | upgrading a recipe is always right | §5.4, §8.1 |
| Reputation comes from lifetime gross earnings and raises prices | `repLevel()`, `repBonus()` | "richer → pricier → richer" loop | §8.2 |
| Daily gift and mission rewards scale with income | `dailyGift()`, `makeMission()` | rewards grow with every multiplier | §7.7 |
| Tips and goals are free cash | `earnTip()`, `claimGoal()` | income on top of sales | §7.7 |
| Location multiplier raises prices but only one-time costs | `BRANCH_BY_ID[].mult` | rich locations are simply better | §7.5 |
| Start is Rp25,000 with toy equipment prices | `STARTING_MONEY`, facility costs | implausible scale; the first stage is tight only because prices are tiny | §7.1 |

**Design goals.** (1) Revenue is not profit. (2) Each branch has a financial identity.
(3) Expansion adds responsibility, not free income. (4) Every growth lever has a
trade-off. (5) Preparation beats reaction. (6) Mistakes cost but are recoverable.
(7) Active play beats offline play. (8) Difficulty grows through decisions, not just
bigger numbers. (9) No hidden inflation: the game says why a cost changed. (10) The
economy is fair without paid boosts.

**Rules**

- **Terms** (shown in the day statement with tooltips in both languages):

  | Term | Meaning |
  |---|---|
  | Penjualan kotor (gross sales) | everything guests paid, tips excluded |
  | Diskon & refund | money returned or discounted (§5.8, §7.4) |
  | Penjualan bersih (net sales) | gross sales − discounts and refunds |
  | HPP / COGS | ingredient and packaging cost of the dishes sold |
  | Laba kotor (gross profit) | net sales − COGS |
  | Biaya operasional (operating costs) | wages, rent, utilities, cleaning, maintenance, marketing, fees, waste |
  | Laba bersih operasional (net operating profit) | gross profit + tips − operating costs |
  | Arus kas (cash flow) | the timing of cash in and out, incl. supplier payments, investments and loan installments |

- **Accounting flow, per fulfilled order:** price the dish (tier, promotions, guest
  modifiers) → record gross sales → consume the recipe's stock (§9) → record its COGS
  at the batch's cost → record packaging and payment fees → add the contribution to the
  branch's day. At the end of the game day, deduct the day's wages, rent share,
  utilities and other running costs, then settle the result into cash. A cost is
  recorded **exactly once**: stock is an asset when bought and becomes COGS when used
  (or waste when it spoils), never both.
- **Only net results reach spendable cash.** Gross sales are still recorded for
  statistics, missions that count sales, and milestones.
- **Running costs and when they are charged** (game cadence: 1 game day = 620 s of
  play, 1 week = 7 game days, 1 month = 28 game days, §4.6):

  | Cost | Charged | Driven by | Player control |
  |---|---|---|---|
  | Ingredients (COGS) | per order, at consumption | recipes sold, supplier price | supplier, menu, reorder levels |
  | Packaging | per takeaway or delivery order | order channel | packaging quality, supplier |
  | Payment fees | per transaction | payment channel and merchant tier | channel mix (cash has no fee) |
  | Wages | end of each game day, per shift worked | head-count, role, skill, shift length | hiring, shifts, training, overtime |
  | Rent | weekly (Senin 06:00), accrued per day in the statement | location, lot size | location, lots |
  | Utilities (electricity, water, LPG) | per game hour open + per dish cooked | equipment, opening hours, night lighting | equipment, hours, staying open late |
  | Cleaning supplies | daily | floor area, guests | cleaning schedule, staff |
  | Maintenance | when serviced or repaired | equipment wear | preventive service (§6.3) |
  | Marketing | when a campaign runs | campaign | campaign choice and timing |
  | Delivery commission | per delivery order | delivery share | channel, contract |
  | Permits and simplified tax | monthly | business size | — (labelled game estimate) |
  | Waste | when stock spoils, prep is left over, or a dish is burnt | forecasting, storage, menu | planning, storage, staff skill |

- **No flat universal tax.** Each cost responds to the decision that drives it; a
  single percentage on all revenue is never used as a balance lever.
- **Payment fees are real, not invented.** Cash pays no fee. QRIS follows the
  merchant category: at the time of writing Bank Indonesia lists 0% MDR for qualifying
  micro merchants (UMI) on transactions up to Rp500,000 and 0.3% above, with other
  rates for larger merchants. Check the current official rules before shipping.
- **Upcoming costs are visible**: the Keuangan panel forecasts the next 7 game days
  (wages, rent due, loan installments, scheduled orders) so no deduction surprises.
- **Interim cost model (Tier 1a).** Until recipes and stock exist (Tier 2), COGS is
  `INGREDIENT_SHARE × dish base price` per dish sold, and all costs run at **current
  prices**. Costs are added first and measured; prices, facility costs and rewards are
  retuned only afterwards (§7.1). Changing every value at once would hide which change
  fixed or broke the economy.
- **As built (T1b, retuned in T1f and the review; `COSTS` in `ledger.ts`).** Costs grow
  with the warung's size (player decision): floor space, stoves, guests per staff and
  equipment. Packaging, payment fees, marketing, delivery, permits and waste wait for
  their systems (Tier 2+), so today's margins run above the target bands.

  | Line | Rule as built (per game day, × the location's `mult` unless noted) |
  |---|---|
  | Ingredients (COGS) | 42% of the dish's price at its recipe level, booked at payment (not × location, interior or rating) |
  | Wages | Rp75k a cook (the owner's draw for the first), Rp60k a server; × the share of the open day the branch was open and played |
  | Overtime | Rp3,500 for each guest past a role's comfortable load (60 cooked, 50 served per staff member per full day), for cooks and servers each |
  | Rent | Rp50k / 130k / 250k / 500k for lots 1–4 (none on lot 1 for a home kitchen) + Rp5k a seat; × the open share (the full day while a branch is closed for now) |
  | Utilities | Rp15k a stove + Rp2k a seat, × the open share; + Rp500 a guest |
  | Upkeep (Perawatan) | Rp4,500 per facility level, × the open share (the full day while closed for now) |
  | Cleaning | Rp300 a guest (not × location) |

  Everything except COGS is charged at 02:00 (Tutup); background branches book the same
  way; the cash chip shows today's running net (§3.7 U2). Charging by the open share means a
  warung still being set up, or a save loaded mid-day, pays only for the hours it ran.
  The 7-day fixed-cost forecast is built (T1h) and shows in Keuangan as *Minggu ini*
  (U1); a forecast broken down per day is not built yet.

  *Example (as built): the default stall with its helper, Es Teh and Nasi Goreng at
  level 1, a full day at Kemang (from the harness).* 63 guests, sales Rp595k;
  ingredients −Rp250k (42% COGS); wages −Rp135k and overtime −Rp54k; rent −Rp70k; utilities
  −Rp54k; upkeep −Rp13.5k; cleaning −Rp19k → net ≈ Rp0 (break-even). The first upgrades (seats,
  recipe levels) are what make it profitable.

**Formulas**

```
contribution(order) = netPrice − COGS(order) − packaging − paymentFee
dayNet(branch)      = Σ contribution + tips − wages − rentShare − utilities − cleaning
                      − maintenance − marketing − deliveryCommission − waste − permitsShare
chainCash         += Σ dayNet(branch) at each day's settlement           // loan installments are cash flow, not expenses
contributionPerKitchenMinute(dish) = contribution(dish) / routeMinutes(dish)   // shown in the menu report, §8.4
```

*Example (Era 1, a tiny Kemang warung on a weekday; owner cooks, one paid helper):*

| Line | Rp |
|---|---:|
| Gross sales: 110 guests × 11,000 | 1,210,000 |
| Ingredients (COGS, 42%) | −508,200 |
| Packaging and payment fees | −20,000 |
| **Gross contribution** | **681,800** |
| Wages: helper 90,000 + owner's draw 150,000 | −240,000 |
| Rent (1,050,000 a week ÷ 7) | −150,000 |
| Utilities and LPG | −85,000 |
| Cleaning and maintenance | −20,000 |
| Waste (expired stock, leftover prep) | −30,000 |
| **Net operating profit** | **156,800 (13% of sales)** |

The family-loan installment (§7.3) of 600,000 a week is paid from cash on Senin; it is
not an expense. The owner's draw is a wage line so the margin reads like a real
business and the owner role can later be replaced by a hired cook.

**Target economic health** (starting targets for the harness, §12.10; they vary by
concept, location and menu, and no warung is forced into identical margins):

| Metric | Early (Era 1–2) | Mid (Era 3) | Late (Era 4–5) |
|---|---:|---:|---:|
| Net operating margin | 8–18% | 10–20% | 8–18% |
| Cash reserve | 2–3 operating days | 3–5 days | 5–7 days |
| Waste | 5–12% before mastery | 3–8% | 2–6% |
| Payroll / net sales | 15–25% | 18–28% | 20–30% |
| COGS / net sales | 30–40% | 28–38% | 28–40% |
| Rent, utilities, other overhead / net sales | 15–25% | 15–25% | 15–25% |

**Every growth lever has a counter-pressure** (no rich-get-richer loop):

| Lever | Its cost, constraint or risk |
|---|---|
| More customers | more stock, staff and queue pressure |
| Higher prices | lower conversion, higher expectations (§5.4) |
| More seats | rent, cleaning, utilities, service load |
| Faster kitchen | equipment wear, energy |
| More branches | management overhead, capital reserve (§11.6) |
| Premium menu | dearer ingredients, quality expectations |
| More marketing | campaign cost, demand spikes beyond capacity |
| Offline operation | conservative efficiency, stock limits (§7.6) |
| Reputation | raises demand, never prices directly (§8.2) |
| Rewards | fixed budgets, mostly non-cash (§7.7) |

New systems add no new independent exponential curves; use soft caps, diminishing
returns and opportunity cost.

**Edge cases:** a branch with zero guests still pays wages and rent (right-sizing
matters); a day cut short by switching branch settles at the next 06:00; switching the
live branch never double-counts background income; refunds reverse sales, not COGS
(the food was made); selling a lot is not allowed.

**Acceptance criteria**

- Every completed sale records gross revenue exactly once and never adds full gross
  revenue to cash.
- Every sold recipe consumes the correct stock and books its COGS exactly once.
- Payroll is deducted exactly once per payroll period; save/load keeps balances and
  pending costs.
- Branch statements sum to the chain total, and the day statement's lines sum to the
  change in cash (minus investments and installments).
- Hiring a 7th waiter in an arrival-bound branch lowers net profit.
- A branch can be profitable, break even or lose money in the harness.

### 7.1 Starting capital and the business premise

**The premise changes, not just the number.** The player starts as a tiny rented
warung, not a fully equipped restaurant:

> You saved what you could, borrowed a little from family, and took over a small
> food stall on a Kemang side street. It is not a proper restaurant yet: a tiny kitchen,
> a few seats, basic equipment, a short menu and very little cash to spare.

The growth arc becomes **tiny stall → established warung → small restaurant → popular
local restaurant → multi-branch brand → regional chain** (§3.2 eras).

**Default start (Tiny warung, Normal)**

| Item | Value |
|---|---:|
| Total startup capital | Rp30,000,000 |
| Owner's savings | Rp18,000,000 |
| Family loan (§7.3) | Rp12,000,000 |
| Already committed to the stall (rent, equipment, stock, setup) | Rp19,500,000 |
| Reserved working capital | Rp7,500,000 |
| Free cash (contingency) | Rp3,000,000 |
| Staff | the owner (works the stove); hire when demand outgrows the owner |
| Menu | Es Teh and Nasi Goreng (2–3 simple items) |
| Seats | 4–6 |
| Kitchen | one basic stove and prep bench, small storage |
| Opening stock | enough for the first days, not unlimited |

*Where the capital went (shown on the first screen and in Keuangan):*

| Use | Rp |
|---|---:|
| Stall rent, deposit and first lease | 5,000,000 |
| Basic cooking equipment | 4,000,000 |
| Display case, tables, chairs, utensils | 3,000,000 |
| Basic refrigerator and storage | 3,000,000 |
| Small setup, signboard, installation | 1,500,000 |
| Opening ingredients and packaging | 2,500,000 |
| Opening promotion | 500,000 |
| Reserved working capital | 7,500,000 |
| Contingency (free cash) | 3,000,000 |
| **Total** | **30,000,000** |

**Three ledgers** the player can always see:

- **Aset (fixed assets):** stove, utensils, display case, tables and chairs, fridge,
  signboard. Bought once, have condition (§6.3), can be upgraded, repaired or sold
  (resale 50% of book value).
- **Modal kerja (working capital):** cash reserved for stock, packaging, gas and
  utilities, rent, wages and emergencies. The UI shows *available cash* and *reserved
  working capital* separately and warns before a purchase would spend money needed to
  open tomorrow.
- **Utang (debt):** principal, interest or service charge, installment schedule, due
  dates, remaining balance, early-repayment rules, consequence of lateness. The total
  repayment is shown before anything is accepted. No predatory or compounding terms.

**Starting modes** (chosen at a new game; each has its own assets, liabilities, fixed
costs, capacity and expectations, not only a different cash number):

| Mode | Capital | Premise | Difficulty |
|---|---:|---|---|
| Jualan dari rumah (home seller) | Rp8–15m | home kitchen, takeaway and pre-orders, no commercial rent | accessible |
| Warung kecil (tiny warung) | Rp20–35m (Rp30m default) | rented stall, few seats, short menu | recommended |
| Rumah makan sewaan (small rented restaurant) | Rp50–80m | more equipment, seats and staff; larger fixed costs | hard |
| Warisan (inherited) | Rp10–20m cash + old assets | an existing shop with worn equipment and a mixed reputation | story / challenge |

A **no-debt** option exists for every mode: start with the savings only and a
smaller, slower setup.

**Repricing (Tier 1b), never a blanket ×1,000.** Menu prices are already plausible
(Es Teh around Rp4,000, Nasi Goreng around Rp15,000) and stay as the baseline. Each
category is corrected on its own, then tuned with the harness:

| Current value | Problem | Change (first anchors) |
|---|---|---|
| Starting money Rp25,000 | implausible | the capital plan above |
| Kitchen, dining, tools, interior from Rp3,000–18,000 | toy prices | durable assets: a second stove ~Rp1.5m, +2 seats ~Rp800k, tools ~Rp600k, interior ~Rp2m; growth curves kept |
| Hire cost Rp3,000–4,000 | a one-time payment isn't payroll | a recruitment and training fee (~Rp100–300k) **plus** daily wages (§6.2) |
| Lots Rp500k / 5m / 40m | must stand for a lease | lot = lease deposit + renovation, and each lot adds weekly rent |
| Branch opening = one fee | omits working capital | setup + opening stock + hiring + launch marketing + a cash reserve (§11.6) |
| Dish unlock Rp6,000–60m | toy at the start, then huge | unlock = equipment and a test batch (~Rp300k for Kopi Susu up to a few million for Rendang) |
| Large cash rewards | distort the scale | mostly non-cash (§7.7) |
| Money display | big numbers get hard to read | full rupiah in statements; compact (12,5jt) only in overviews |

**Early milestones** (pacing goals, tuned by the harness; the game's day is 620 s):

| When | Goal | Lesson |
|---|---|---|
| Day 1 | open the tiny warung | capital is split into assets and working cash |
| Days 2–3 | learn demand and daily buying | revenue is not profit |
| Days 4–5 | cut waste, adjust prices | menu margin matters |
| Days 6–7 | cover running costs and the first installment | cash flow matters |
| Week 2 | build repeat customers, save a reserve | stability before expansion |
| Week 3+ | hire the first employee or add capacity | payroll must be justified by demand |
| Later | move up to a small shop (lot 2) | expansion needs capital and reserves |

**Acceptance criteria**

- Capital is plausible for the format the opening story describes.
- Assets, working capital and debt are shown separately, and the player can see how
  much of the capital is already committed.
- The player cannot spend all working capital on cosmetics without a clear warning.
- The opening warung runs several days without free supplies.
- Menu prices stay plausible; equipment and facility prices are repriced on their own.
- Rent, wages, stock, utilities and supplier costs vary by format and location.
- At least one low-cost path to profitability exists, and a bad opening week is
  recoverable through sensible actions, not by waiting for free rewards.

**As built (T1f; `startModes.ts`, `data.ts`).** Cash is what's left once the business is
set up (its working capital); the setup is already in the branch.

| Mode | Setup | With family loan | No debt |
|---|---|---|---|
| Jualan dari rumah (Mudah) | stove 1, 2 seats, the owner cooking; a home kitchen pays no lot-1 rent | Rp4m + Rp5m loan, Rp250k/week | Rp1.5m |
| Warung kecil (Disarankan, default) | stove 1, 4 seats, the owner cooking | Rp10.5m + Rp12m loan, Rp600k/week | Rp2m |
| Rumah makan sewaan (Sulit) | stoves 2, 8 seats, tools 1, interior 1, 2 cooks, 1 server | Rp15m + Rp30m loan, Rp1.5m/week | Rp3m |
| Warisan (Tantangan) | stoves 2, 6 seats, interior 1, 1 cook, 1 server; already open; ~3★ reviews | Rp16m + Rp8m loan, Rp400k/week | Rp8m |

The no-debt versions keep the same business with less cash (smaller setups lost money
even untouched). Every mode, with or without debt, plays into profit within four game
weeks in the harness. Prices as built: stove Rp1.5m, +2 seats Rp800k, tools Rp600k,
interior Rp2m, restroom 5m, storage 3m, VIP 8m, parking 15m, terrace 10m, staff room
25m, office 30m, billboard 40m (growth curves kept); lots 2/3/4 Rp15m/60m/200m; hiring
fees Rp250k (cook) and Rp150k (server) ×1.15 per head; recipes Rp300k (Kopi Susu) to
Rp8m (Rendang), upgrades from Rp40k ×1.55 per level; branch opening ×2 the old fee
(Gambir Rp30m). The three ledgers are in Keuangan since U1 (Aset = what the equipment and lots
cost; Kas against the working-capital reserve; Utang). Any purchase that would leave cash
under the reserve (two days of fixed costs plus the next installment) shows ⚠ but is not
blocked (player decision). Staff can be let go (no refund, one of each stays).

Acceptance status: plausible capital ✓; ledgers shown separately ✓; spending warning ✓;
"runs several days without free supplies" — needs stock (T2); repricing ✓; costs vary by
format and location ✓ (stock and suppliers: T2); low-cost path and recoverable bad week ✓
(T1g). Not built: worn equipment for Warisan (needs condition, §6.3).

### 7.2 Cash flow, reserve and recovery

- **Reserve warning.** When cash would cover fewer than `RESERVE_WARN_DAYS` (2) days
  of fixed costs, a warning card names the three biggest costs and recommends cuts.
- **Recovery options**, always available: pause marketing, shrink the menu, switch to
  a cheaper supplier, shorten hours (skip Larut), sell unused equipment (50% of book
  value), ask a supplier with a good relationship for payment terms (§9.1), or close
  temporarily (wages stop, rent continues, progress kept).
- **Mode Pemulihan** (recovery state). If cash goes below zero at a settlement, the
  game does not end: purchases lock except stock and essentials, a 7-day recovery plan
  lists three recommended actions, unpaid costs carry over without compounding, and an
  optional rescue loan (§7.3) is offered with its full cost shown. Recovery ends when
  cash is back above one day of fixed costs. A save is never deleted.
- **Offline protection.** Offline results never push a branch into recovery (§7.6).

**Acceptance:** cash below zero always enters recovery with a plan; recovery never
deletes progress; a scripted "expansion too early" save (Appendix B, E-F) recovers
within 7 game days by following the recommended actions.

**As built (T1g; `recovery.ts`, save v12).**

| Rule | As built |
|---|---|
| Low-cash warning | cash < 2 days of fixed costs (open branches in full; closed-for-now ones their rent and upkeep): an amber "⚠ Kas menipis" pill under the money chip opens the finance sheet |
| Enter recovery | cash < 0 right after a day closes (02:00), installment included; never from a purchase or offline time |
| Leave recovery | as soon as cash ≥ 1 day of fixed costs (checked after every action and every close) |
| Locked in recovery | build and upgrade, buy land, hire, unlock or upgrade recipes, open a branch (Design is gated anyway) |
| Sell equipment | any time; one level for 50% of what that level costs now; a branch keeps a stove and a table, and every cook keeps a stove |
| Close for now | any time, per branch: no guests, no wages, no offline income; full-day rent and upkeep continue; reopen any time |
| Let staff go | any time (from T1f); no refund; one of each role stays |
| Rescue loan | in recovery only, once per episode: the deficit + 2 days of fixed costs, rounded up to Rp100k; a 10% fee, shown in full; added to the weekly installments over 4 weeks (with the family loan if there is one) |
| Recovery plan | up to three suggested moves, strongest first: close a branch that loses more open than closed (only if another stays open); let one idle staff member go (wage less the overtime the rest pick up); sell the dearest level that adds no seats or stoves; the rescue loan |
| Finance sheet | cash and days covered, the three biggest daily costs, the plan as buttons, each branch's close/open switch; a toast when recovery starts and ends |

E-F passes as a unit test (a second branch at −Rp300k recovers within 7 game days by
following the plan, and also without the rescue loan). "A 7-day recovery plan" is a plan
recomputed each time the sheet opens, not a fixed 7-day schedule.

**Not built yet (each waits for its system; tracked in §13):**

- *Pause marketing* — needs campaigns (§7.4, T4).
- *Shrink the menu* — needs menu slots and roles (§8.4, T2); today a recipe can't be
  removed, and with the guest budget (§5.4) dropping a dish would change the bill.
- *Switch to a cheaper supplier* and *supplier payment terms* — need suppliers (§9.1, T2).
- *Shorten hours (skip Larut)* — needs per-branch opening hours (§4.5, T3); the ledger
  already charges wages by the open share, so skipping hours would cut wages.
- *Closing the only open branch* is allowed and stops all income; decide whether the
  sheet should warn first (§16 Q22).
- *Unpaid costs carry over* happens as negative cash; there is no separate arrears line.

### 7.3 Loans (Pinjaman)

- **Family loan (start, Tier 1b).** Part of the default start: Rp12,000,000, no
  interest, Rp600,000 every Senin for 20 weeks. A missed installment can be delayed
  twice (a short story beat, no fee); early repayment is allowed. Choosing *no-debt*
  removes it.
- **Bank loan (Tier 5).** From Juragan level 6 (§8.2) with 7 days of history, the bank
  offers up to `10 × average daily net profit` for 7 or 14 game days at a flat
  `LOAN_RATE_7` / `LOAN_RATE_14`. Installments come from day-end settlement; a
  shortfall carries over and costs credit score. **Credit score** 0–100 (start 60):
  on-time day +2, late day −5; below 40 no new loans; 80+ rates −2 points.
- **Rescue loan** (only in recovery, §7.2): small, fixed fee, transparent schedule,
  never required to keep playing.
- Offline: installments come from offline results; a shortfall carries over **without**
  penalty (guardrail).

*Example:* average daily net profit Rp2,000,000 → max bank loan Rp20,000,000; 14 days
at 10% → Rp22,000,000 total, **Rp1,571,429 per day**.

**As built (T1f, T1g; `state.ts`, `recovery.ts`).** The family loan comes with the chosen
starting mode (§7.1 table) and is paid when Minggu's books close (the night into Senin),
not "on Senin" during play: when cash is short it is put off a week (twice at most, no
fee), after that it is paid anyway and cash can go below zero (which starts recovery).
"Lunasi" in Keuangan (*Minggu ini*, since U1) repays the whole balance early when cash covers it; there is no
partial early payment yet. Installments don't run offline (the clock doesn't), so the
offline rule above has nothing to do yet. The rescue loan is built as in §7.2. The bank
loan and credit score are not built (T5).

#### 7.3.1 Pinjaman: bank and online loans (design, player request 2026-12-07)

**Status: built (L1–L5) 2026-12-09.** Save v15 migrates legacy single `loan` -> `loans: Loan[]`.
Uses default table values below (pending final balance pass under §16 Q27–Q28).

**Overview.** A *Pinjaman* menu where the player applies for money when they need it,
from two lenders that feel different, each with its own options: a **bank** (cheap,
slow, with requirements and a limit tied to the warung's profit) and an **online lender**
(instant and open to anyone, but expensive, daily repayments and late fees). The family
and rescue loans show in the same list. This replaces the T5 bank-loan sketch above.

**Research behind it.** Indonesian small-business credit (KUR Mikro) charges about 6% a
year on the first loan and one point more on each later one up to 9%, lends Rp10–100 jt,
runs 3–5 years, and asks for a business active ≥ 6 months with papers ([Bisnis.com:
KUR BRI 2025](https://finansial.bisnis.com/read/20251005/90/1917461/kur-bri-2025-syarat-pengajuan-bunga-dan-tabel-angsuran),
[KUR Mandiri 2025](https://finansial.bisnis.com/read/20251008/90/1918373/kur-bank-mandiri-2025-syarat-bunga-simulasi-cicilan-rp5-juta-rp500-juta)).
Licensed online lenders (OJK) are fast but cost far more: productive micro loans up to
about 0.275% a day for tenors ≤ 6 months, late fees per day, and total interest and fees
capped at the amount lent ([OJK](https://ojk.go.id/id/berita-dan-kegiatan/siaran-pers/Pages/OJK-Pengaturan-Bunga-Pinjaman-Daring-untuk-Lindungi-Konsumen.aspx),
[Bisnis.com: tidak bayar pinjol](https://finansial.bisnis.com/read/20251213/563/1936511/tidak-bayar-pinjol-ini-dampak-dan-risiko-hukumnya),
[detik](https://finance.detik.com/fintech/d-7967022/jangan-coba-coba-tak-bayar-pinjol-ada-bunga-dan-denda)).
Tycoon games use loans as a safety valve against a sudden "out of money, game over"
([Positech forum](https://forums.positech.co.uk/t/thoughts-on-designing-the-bank-loans-system/9809)),
offer a few packages where bigger and longer trade rate against term
([Retail Tycoon 2 guide](https://oembed.org/blog/retail-tycoon-2-mastering-loans)), and cap
borrowing ([MMA Tycoon](https://mmatycoon.info/index.php/Loans)); uncapped loans with no
credit check break the economy ([Organised Crime Tycoon devlog](https://mcdandyandy.itch.io/organised-crime-tycoon/devlog/61817/creating-the-ability-to-take-a-loan)).
So: two lenders on the real contrast (cheap but gated and slow vs fast but costly), a
limit from profit, a few clear options, the full cost and the worst case shown before
applying (§0 opt-in risk), and a hard cap on what lateness can cost.

**Player fantasy.** "I need Rp20 jt for a stove. The bank is cheap but wants proof and
pays tomorrow; the app pays now and costs a lot." A planner earns the cheap money; a
gambler can still buy time, and knows the price.

**Rules (game numbers are harness hypotheses, §12.10).** Game time is compressed (a
day ≈ 10 real minutes), so rates are set for feel and the harness, not copied per year.

| | Bank (*Kredit Usaha*) | Online (*Pinjaman Online*, a fictional app) |
|---|---|---|
| Requirements | warung open ≥ 14 game days; positive average net over the last 7 closed days; no late payment in the last 14 days; not in Mode Pemulihan; no other bank loan | none, except one online loan at a time |
| Limit | `min(10 × average daily net of the last 7 closed days, BANK.cap[era])`, rounded down to Rp100k | `ONLINE.amounts[era]`: four preset amounts |
| Amount options | 25 / 50 / 75 / 100% of the limit | the four presets |
| Tenor options | 4, 8 or 12 weeks | 7 or 14 days |
| Cost | flat `BANK.rate4w` per 4 weeks of tenor (start 3%), +1 point for each earlier bank loan (max +3), like KUR's step-up | `ONLINE.feeUpfront` (3%) taken from the payout + `ONLINE.ratePerDay` (1%) per day of tenor |
| Paid | weekly, at Minggu's close, like the family loan | daily, at the 02:00 close |
| Arrives | the next morning (06:00); cancel any time before | at once |
| Short of cash | paid anyway, cash may go below zero (recovery, §7.2); a late mark: no new bank loan for 14 days, +1 point on the next | the day's payment is carried; `ONLINE.lateFee` (0.5%) of what is overdue per day; interest + fees never exceed the amount lent |
| Early repayment | "Lunasi" any time: the rest of the principal, no further interest | "Lunasi": what is due so far plus the rest of the principal, no further daily interest |

The **family loan** keeps its rules (§7.3, two penalty-free delays). The **rescue loan**
stays a recovery-only lender (§7.2) but becomes its own row instead of joining the family
loan. Nothing runs while offline (the clock stops), so no installment or fee is charged
for time away (guardrail).

**Formulas.**
- Bank: `total = amount × (1 + (rate4w + steps) × tenorWeeks / 4)`, `weekly = ceil(total /
  tenorWeeks)`. Example: limit Rp20 jt (average net Rp2 jt/day), take 100% over 8 weeks
  at 3%: total Rp21.2 jt, Rp2.65 jt a week.
- Online: `paid out = amount × (1 − feeUpfront)`, `total = amount × (1 + ratePerDay ×
  tenorDays)`, `daily = ceil(total / tenorDays)`; late: `fee/day = lateFee × overdue`,
  with `interest + fees ≤ amount`. Example: Rp2 jt for 7 days: Rp1.94 jt paid out, total
  Rp2.14 jt, Rp305,715 a day.

**UI (the one panel pattern, §3.7 U8b).** *Pinjaman* opens from Keuangan (the Utang chip
and a button in *Minggu ini*) and from ☰. Header: total debt today. Body: **Utangmu**, one
card per loan (lender, left to pay, next payment and when, Lunasi); **Ajukan pinjaman**,
the two lenders as cards with one line each ("Murah, cair besok" / "Cair sekarang, mahal")
and, for the bank, the requirements as a ✓/✗ checklist with the limit. Picking a lender
opens its form: amount chips, tenor chips, then a summary card — you receive, total to
repay, each payment and how often, and the worst case if late — and one "Ajukan" button.

**Edge cases.** Applying in recovery: the bank refuses (requirement), the online lender
warns in red that recovery gets harder. Closing the only open branch with a loan running:
payments still fall due. A second online loan while one runs: refused with the reason.
Profit falls after a bank loan: the limit moves, the loan doesn't. Old saves: the single
family loan (with any rescue loan merged in) becomes one "family" row.

**Dependencies.** §7.2 recovery (refusals, rescue loan, plan suggestions), §7.1 ledgers
(Utang), the ledger's closed days (average net), §3.2 eras (caps), §3.7 panels, the save
(§0.1 E: `loans` list, save v14 with a migration and round-trip test), the harness
(§12.10: a borrow-to-grow strategy).

**Tuning knobs.** `BANK.rate4w` 2–6%, `BANK.limitDays` 5–15, `BANK.cap[era]`,
`BANK.minDays` 7–28, `ONLINE.ratePerDay` 0.5–2%, `ONLINE.feeUpfront` 0–5%,
`ONLINE.lateFee` 0.2–1%, `ONLINE.amounts[era]`.

**Acceptance.** The bank's limit equals the formula and is 0 (with each failed reason
shown) when a requirement fails; every option's summary equals what is later paid,
cent for cent, in the harness; an online loan's interest and fees never exceed its
amount; a late bank payment blocks the next for 14 days; a borrow-to-grow bot ends
richer than the same bot without loans only when its upgrades pay back, and no loan
strategy keeps gaining without decisions; old saves load with their family loan intact.

**Build plan (L1–L5).**
- L1 Loans become a list (save v14, migration, tests); *Pinjaman* panel showing every
  loan with Lunasi; entries from Keuangan and ☰.
- L2 Online loan: offers, options, summary and worst case, instant payout, daily
  payments, carried payments, late fee and cap.
- L3 Bank loan: requirements checklist, limit, options, next-morning payout, weekly
  payments, late marks and step-up rate.
- L4 Recovery: the plan suggests the bank when eligible, else the rescue loan; the
  online lender's red warning in recovery.
- L5 Harness: a borrow-to-grow strategy and the acceptance checks above; tune.

### 7.4 Marketing campaigns

**Rules.** Marketing creates demand for a chosen guest type; it never simply
multiplies revenue. Every campaign has a target type, a cost, a duration, a reach and
a conversion, and shows **before launch** a forecast range of extra guests, its cost
and a **capacity warning** if the forecast exceeds what the warung can serve (§3.6).
Demand beyond capacity turns into queues, walk-outs and lower ratings, not free money.
After it ends, a short report shows attributable extra guests and its return
(campaign cost included).

| Campaign | Cost (Jakarta, game estimate) | Duration | Effect | Unlock |
|---|---|---|---|---|
| Spanduk & brosur (banner, flyers) | Rp150,000 / day | while paid | visibility +; traffic +15%; students and ojek ×1.3 share; better near foot traffic | Era 1 |
| Promo medsos (social post) | Rp300,000 | 2 days | traffic +25% for students and Kekinian fans; 5% chance to go viral (×2 for 1 day) | Era 1 |
| Promo pembukaan / hari diskon | prices −15% | 1 day | first-visit conversion +35%; every regular served +1 heart; thin margin, long queues | Era 1 |
| Kartu loyalitas | Rp200,000 setup; 5% off stamped visits | ongoing | repeat visits +; acquisition low | Era 2 |
| Influencer (Mbak Rina) | Rp2,000,000 | 1 visit | critic-like visit: satisfaction ≥ 85 → +0.4 rating and +40% traffic for 3 days; < 60 → −0.3 rating | Era 2 |
| Kerja sama kantor / kampus | no fee; commit to N boxes a day at a set price | 5 days | predictable bulk demand at a set time; needs capacity and stock (links to §10.4) | Era 2 |
| Booth acara (event booth) | Rp1,000,000 + a staff member | 1 event | big burst at a festival (§4.8); permits and temporary equipment | Era 3 |
| Aplikasi antar (delivery-app promo) | 20% commission per delivery order + packaging | ongoing | opens the delivery type (§5.1); reach + | Era 3 |

Repeating a campaign within 3 days works at 50%. Costs scale with the location's rent
band (§7.5). *Example:* Promo medsos at Rp300,000 pays back only if its extra guests
bring ≥ Rp300,000 of contribution (≈ 45 guests at a 6,600 average contribution) over
its 2 days, so it suits a warung with spare seats and stock.

**Acceptance:** a campaign raises awareness only during its window; one that
overwhelms capacity produces measurable queue and walk-out risk; campaign ROI in the
report includes its cost; marketing can lose money when used at the wrong time.

### 7.5 Location economics

Each location has a two-sided profile: a high average bill comes with high rent,
competition or seasonality, so no area is simply best. This replaces the single
branch price multiplier, which raised prices and one-time costs only.

| Profile | Rent | Purchasing power (budget ×) | Foot traffic | Competition | Supply access | Jakarta example |
|---|---|---|---|---|---|---|
| Gang permukiman (residential alley) | low | 0.8 | local, repeat | low–medium | good market nearby | — (future cities) |
| Kawasan kampus (campus) | medium | 0.8 | strong meal peaks | high | good | — (Yogyakarta) |
| Kawasan kantor (office district) | high | 1.2 | strong weekday lunch, quiet weekends | high | good, delivery pressure | Gambir / Monas |
| Kawasan wisata (tourist district) | high, seasonal | 1.3 | volatile, weekends and seasons | high | depends on local suppliers | Kota Tua, Ancol |
| Jalan komersial premium | very high | 1.5 | high potential | very high | good; costs high | Kemang main street |

The default start is a **Kemang side street** (residential-commercial edge): lower rent
than the main street, so the first expansion can be moving onto it (§11.6). Wages,
delivery costs and supplier prices also vary by city band (§11.2). These are design
profiles inspired by real differences, not claimed market statistics.

### 7.6 Offline and background economy

- **Background branches** (open, not on screen) settle each game day with the same
  rules as the live branch, from the analytic model (§0.1 C, F): expected sales by phase
  and guest mix, stock consumed by the menu mix, wages for scheduled shifts, rent,
  utilities and waste. Their day statements appear in Keuangan.
- **Offline** (the game closed): branches run on their last menu, staffing and
  purchasing policies. Stock is consumed at the expected rate; when an ingredient runs
  out, the dishes needing it stop selling (and if nothing can sell, the branch closes
  and says so). Wages and running costs continue at the offline rate; spoilage follows
  §9's capped offline rule; **no events or disasters run offline**.

```
offlineNet(branch) = max(0, OFFLINE_EFFICIENCY × (netSales − COGS − wages − rent&utilities − waste − maintenance))
                     over min(timeAway, offlineCap), at the branch's recent per-minute rates
OFFLINE_EFFICIENCY = 0.4, up to 0.8 with a manager (40% + 8% × managerLevel); offlineCap = 2 h + 3 h × office level
```

- Efficiency applies to the **net** result, never to gross revenue. The ≥ 0 clamp is
  the loss protection of the guardrail; a player who wants realism can later opt into
  *offline realistis* (bounded losses up to one day of fixed costs), off by default.
- The game clock does not run offline (§4.6), so no weekly rent falls due while away;
  offline costs are the per-minute share of the branch's recent day.
- **Office** improves management rather than a share of gross: better forecasts,
  longer report history, automation slots, a longer offline cap.
- The welcome-back card summarises each branch: net result, stock used and left,
  dishes that sold out, and what to restock.

**Acceptance:** offline income is net, not gross; it is never negative with protection
on; the cap and efficiency are deterministic; a branch with no stock earns nothing and
says why; offline income cannot outpace active, well-managed play (harness).

**As built (T1c; `offlineBranch` in `ledger.ts`).** Background branches earn and pay
through the same ledger as the live branch (T1b). Offline, each *open* branch earns
`max(0, efficiency × (sales − COGS − running costs)) per minute` at normal traffic and
with no events, over min(time away, cap). Efficiency and cap keep the office rule (0.4 +
0.15 × office level; 2 h + 3 h × office level) until managers exist; a branch closed for
now (§7.2) earns nothing. The Night Shift shop item doubles the net total (and so the
Juragan points from it; the shop is off in production). The welcome-back card lists each
branch (hours counted, efficiency, sales, ingredients and costs, net) and shows Rp0 with
the reason when costs beat sales. Not built: stock, restock hints (T2), *offline
realistis* (off by default). Acceptance: net ✓, never negative ✓, deterministic ✓, no
stock — T2; an hour away earns less than an hour of play ✓ (unit test).

### 7.7 Rewards budget

Rewards are bonuses, never the main income engine. Their total cash per game day stays
under `REWARD_CASH_SHARE` (15%) of a well-run branch's average net profit (harness),
and most rewards unlock options instead of paying cash.

| Reward | Was | Becomes |
|---|---|---|
| Daily gift (7 days) | 5–60 minutes of chain income | non-cash first: supplier voucher (−10% on the next order), a stock crate, a training voucher, a cosmetic token; day 7 a cosmetic or a supplier-relationship boost. Cash, where used, is a small fixed band by era. The week's amounts lock when it starts, and it follows the calendar: a missed day's gift is skipped (player decision, §15). |
| Misi Harian | 2 min of chain income × tier, +50% all-done | a small fixed cash band by era × tier, plus non-cash (rep points for the Juragan level, vouchers); templates reward good business (below); targets and rewards use the **same scope** (A2-009, §8.3) |
| Jalan Juragan goals | fixed cash up to Rp100 billion | unlock options first (a supplier contract, a recipe, a training programme, a marketing channel, a manager role, a report, an automation), with modest cash |
| Reputation level gift | 8% of the threshold in cash | removed; levels unlock content (§8.2) |
| Tips | free cash | booked as service income in the statement; kept small (≤ 5% of sales in the harness); never the hidden rescue of a losing branch |
| Rush challenges | minutes of chain gross income × tier | minutes of the branch's recent **net contribution** × tier; stake unchanged; never a repeatable money exploit |
| Paid boosts (starter pack, money bag, night shift, tip magnet) | income-scaled cash, ×2 offline, ×2 tips | reviewed once the new economy exists; cash packs become fixed era bands or cosmetic bundles; night shift doubles *net* offline; nothing bypasses an economic decision, and the free path is never made deliberately frustrating |

**Missions that reward good business** (join the §8.3 pool as their systems ship):
keep waste below a target, serve a guest type well, finish the lunch peak with no
walk-outs, keep a cash reserve, hit a gross-margin target, a day with no stock-outs,
use a local supplier, run a campaign that pays back, hold the rating, finish a day with
positive net profit.

**Acceptance:** no reward loop pays more cash than its budget; rewards are never paid
twice across save/load; mission difficulty follows the relevant branch or chain metric;
wealth never creates price power; boosts never bypass the base economy's challenge.

**As built (T1e, re-banded in T1f; `REWARDS` in `progression.ts`).**

| Reward | As built |
|---|---|
| Era cash band | Rp4k / 6k / 20k / 60k / 200k for Eras 1–5 (era as in §3.2 "As built") |
| Misi Harian | band × 1 / 1.75 / 3 (Mudah / Sedang / Sulit), +50% all-done; plus Juragan points 20 × 1 / 1.5 / 2.5 |
| Daily gift | era 1 week Rp5k, 10k, 15k, 20k, 25k, 30k, 50k; × 1 / 1.5 / 4 / 12 / 40 by era; locked when the week starts; follows the calendar (missed days are skipped and shown *Terlewat*); day 7 adds 50 Juragan points. Cash only: vouchers, crates and cosmetics wait for their systems |
| Goals | unchanged modest cash (Rp3k–8m in Jakarta); unlocking options waits for the systems they'd unlock |
| Level-up gift | removed (T1d) |
| Tips | about one bill (was ×6), 4% of guests (VIP 10%), stop for the day at 5% of the branch's sales; booked in the statement |
| Rush challenges | minutes of the branch's net profit per minute × tier (was chain gross) |
| Paid boosts | not reviewed yet: starter and money-bag packs still scale with gross income; night shift doubles net offline. The shop is off in production |

**Budget check (harness test).** A real day's average reward cash (every mission and the
all-done bonus, plus the week's gifts spread over 7 days) divided by
`GAME_DAYS_PER_REAL_DAY` = 3 (an assumed ~30-minute session) stays ≤ 15% of a well-run
warung's average net per game day, in every era the test bot reaches (Eras 1–2 today).
Good-business mission templates are not built yet.

---

## 8. Progression

### 8.1 Dishes and recipes

- Dish levels raise **quality** and price. Reduce price growth to `+8%/level` and
  star multiplier to `×1.2` (from 15% / 1.35) so prices stay within guest budgets;
  quality (§5.3, §5.5) carries the rest of the value. This retune happens **after**
  costs exist (Tier 2, §7 interim rule). **Done in T1f** (`DISH_LEVEL_PRICE`, `STAR_MULT`),
  once costs were in; what else a level should improve (below) is still to build.
- **What a recipe level improves** (no longer price alone): quality ceiling,
  consistency (less quality variance between plates), prep and cook efficiency
  (capped at −20%), ingredient yield (less waste per plate), and signature reputation
  at 5★. Variants (§8.5) are trade-offs in cost, appeal and prep, not +1% upgrades.
- **Dish data** (one definition per dish is the source of truth, §0.1 H): recipe
  (ingredients and quantity per serving, §9), prep time and cook time, station route
  (§6.5), skill needed, quality ceiling and variance, portion size, allowed
  substitutions, meal occasions (breakfast, lunch, dinner, snack, drink), guest-type
  appeal tags (§5.1), seasonal demand modifiers (§4.6), packaging suitability
  (dine-in, takeaway, delivery) and food-safety risk class (§6.3).
- **Regional dishes** unlock with each city (§11.2), so the menu grows for the
  whole campaign.
- **Recipe mastery:** at 5★ a dish grants a permanent perk (e.g. Nasi Goreng 5★:
  −10% cook time for rice dishes).

### 8.2 Brand rating and Juragan level

Two separate measures replace the old reputation, which came from lifetime gross
earnings and raised every price (§7.0):

- **Rating (brand reputation)** is per branch and comes only from guests: reviews,
  their sub-scores (§5.5) and reliability. It drives arrivals (§5.2) and appeal
  (§5.2 breakdown). It never raises prices directly.
- **Juragan level** (1–25) is the business milestone, global, from **Juragan points**:
  lifetime **net** profit (`1 point per 1,000 net profit`) plus shift stars (§4)
  plus mission points (§8.3). Thresholds keep the curve: `REP_BASE = 40` points,
  `REP_GROWTH = 2.3`. Existing saves convert lifetime gross to points at 1:1,000 once,
  so nobody loses a level.
- **What the level does:** unlocks cities (§11.2), staff roles and traits in the hiring
  pool, facilities (VIP at Lv 6, terrace at Lv 9, staff room at Lv 12, office at
  Lv 14), loans (§7.3), campaigns and suppliers. **No price bonus** and no cash gift on
  level-up (the +3% per level and the 8% gift are removed, §7.7).
- The HUD shows both: the rating chip by the warung name, the level by the profile.

Older references to *rep Lv* in this document mean the Juragan level.

**Acceptance:** two otherwise identical branches with different lifetime earnings charge
the same prices; a branch's rating moves only with its guests' reviews.

**As built (T1d, T1e; save v9).** `juraganPoints`: 1 per Rp1,000 of each closed day's
net profit (a losing day adds none), of net offline profit, plus missions (20 × 1 / 1.5
/ 2.5 by tier) and 50 from the day-7 gift. Shift stars don't exist yet. Thresholds:
`REP_BASE` 40 points × `REP_GROWTH` 2.3 (unrounded). Older saves convert lifetime gross
at 1:1,000, never below the level already celebrated. No price bonus, no cash gift; the
chip shows "points / next level". The rating also raises the guests' budget (§5.4 first
version). What levels unlock (cities, staff traits, facilities at Lv 6/9/12/14, loans,
campaigns, suppliers) waits for those systems; Design items keep their own level gates.
Acceptance ✓ (unit tests: identical branches charge the same; levels never come from
gross sales).

#### 8.2.1 The level panel (§3.7 U8c, player request 2026-12-07)

Tapping the level chip opens **Level Juragan** (it used to open the profile editor, which
moves to the panel's footer and stays in Pengaturan). Research on progression screens
(level journeys, reward tracks, mastery screens) agrees on four things: show the current
level and the exact amount left, say how to earn more, show earned and upcoming rewards on
one track with the current spot pinned, and keep a long track short. So, in the one panel
pattern (U8b):

| Block | Shows | Rule |
|---|---|---|
| Header | "Level Juragan", today's title (e.g. "Lv 2 · Gerobak") | — |
| Progress card | the level big, the bar, "80 / 132 poin", "52 poin lagi ke Lv 3"; at Lv 25 "Level tertinggi" | `repThreshold`, `repProgress` |
| Cara dapat poin | net profit 1 poin per Rp1.000 at closing, with today's: "laba hari ini ≈ +N poin saat tutup" (a loss: "rugi tidak mengurangi poin"); Misi Harian 20 / 30 / 50 by tier; day-7 gift +50; offline net profit counts too | the §8.2 sources, read from their tuning constants |
| Hadiah level | the next three perks with the level each arrives at and how far away it is, then the last perk reached; all levels behind "Semua level" | only perks that exist in the build (below) |
| Note | "Level tidak menaikkan harga dan tidak memberi uang." | §7.0, §7.7 |
| Footer | "Ubah profil" | — |

**Perks that exist today** (the panel shows only these; planned unlocks join as their
systems ship): a new title every 3 levels (Lv 4, 7, 10, 13, 16, 19, 22: Warung Kaki
Lima … Ikon Nusantara), and reward eras: from Lv 7 Misi Harian cash and the daily gift
move to the Era 2 band, from Lv 20 to the Era 5 band (unless branches or cities already
put the warung higher, §3.2 As built). The era levels become named tuning
(`ERA_LEVELS`) instead of literals in `eraFor`.

**Acceptance:** the panel's "poin lagi" equals the threshold minus the points; the perk
list holds every title change and both era levels, each once, in level order; a perk
appears only if the build has it; the chip still shows the level at a glance.

**As built (U8c; `showLevel` in `hud.ts`, `levelPerks`, `pointsToNext` and `ERA_LEVELS` in
`progression.ts`).** As designed above. The track shows the last perk reached and the next
three, each with its points to go; "Semua level" lists all nine (seven titles, two eras).
Today's line is green only when today is in profit. Acceptance ✓ by unit tests (points
left, the perk list, the era levels) and checked at 1280 px and 375 px; evidence
`production/qa/evidence/u8c-*`.

### 8.3 Missions

**Mission menu layout** (the Misi tab), top to bottom:

1. **Misi Harian** (daily missions): 5 missions, new every real day.
2. **Jalan Juragan** (the 23 missions in `goals.ts`, now the tutorial track): only
   the *current* step is shown, with a counter ("Langkah 9 / 23"). Replace `menu_3`
   ("add a third dish") with a mission that works under §5.2.

**Finished missions disappear.** Claiming a mission removes its card from the
list; the header keeps only a count ("Selesai hari ini: 3 / 5"). Nothing finished
stays on screen. When all 5 daily missions are claimed, the section shows the
all-done bonus and "Misi baru besok" (no countdown timer).

**Misi Harian rules** (replaces session goals and daily targets)

- A new set of 5 is generated at the player's local midnight, from a pool of
  mission templates, seeded by `hash(playerId, date)` so a reload shows the same set.
- **Different every day:** no template used yesterday appears today (when ≥ 10
  are eligible), no template twice in one set, and every set mixes at least three
  kinds: service, money, challenge/event, collection.
- **Difficulty mix:** 2 Mudah, 2 Sedang, 1 Sulit (§10.7 tiers), shown with pips.
- One free **reroll** per day replaces one unclaimed mission.
- Progress counts play while the game is open (all branches); offline time does
  not count, and nothing is lost when the day ends unfinished.

**Template pool** (examples; numbers at Sedang, scaled by `TARGET_FACTOR`)

| Kind | Template | Eligible from |
|---|---|---|
| service | serve N guests | start |
| service | finish a peak (Siang or Malam) with zero walk-outs | rep Lv 3 |
| service | reach a Lancar streak of 10 | Lancar shipped |
| service | serve N guests during Malam | day/night cycle |
| money | earn N profit today | start |
| money | sell N of a named dish (an unlocked one, chosen by seed) | 3 dishes |
| challenge | clear any phase challenge at Sedang or above | §10.2 |
| challenge | clear a challenge in a named phase (Pagi/Sore/Larut) | §10.2 |
| event | handle an event (§10.3) | §10.3 |
| rating | finish a shift with 3★ | shift reports |
| collection | collect N tips | start |
| people | serve a regular their favourite dish | §5.7 |
| growth | buy N upgrades | start |
| R&D | run an experiment | §8.5 |

**Scope** (A2-009). Every mission names its scope: **this branch** (the branch where
the player is when the set is made) or **the whole chain**, shown on the card. A
mission's target and reward use that same scope's numbers, so a player with many small
branches is never asked for chain-size income with one-branch guest rates.

**Rewards** (budgeted by §7.7)

```
money   = MISSION_CASH[era] × MONEY_MULT[tier]          // a small fixed band, not a share of income
points  = REWARD_POINTS[template] × REP_MULT[tier]       // Juragan points, §8.2
all-done bonus = 50% of the day's mission money + a non-cash pick (voucher, stock crate) + a full Semangat refill
```

*Example:* "Serve 60 guests" at Sedang in Era 1, `MISSION_CASH` Rp50,000:
50,000 × 1.75 = **Rp87,500** and 20 × 1.5 = **30 points**. The first build (step 2)
paid 2 minutes of chain income × tier; that rule is retired in Tier 1 (§13).

*As built (T1e/T1f):* `MISSION_CASH` per era is Rp4k / 6k / 20k / 60k / 200k (§7.7), so
the same mission pays 4,000 × 1.75 = **Rp7,000** and **30 points**. The example's Rp50k
band was sized for the old economy; at real prices it would break the §7.7 budget. The
all-done bonus is cash only (no voucher, crate or Semangat yet).

**Weekly:** finishing all 5 on any 5 of the 7 days of the week (not necessarily in
a row) earns the weekly chest (cosmetic + 1 day of profit). Missed days never reset it.

**Lifecycle** (from JUR-003, which broke today's session goals): the day's set is
**persisted** with each mission's template, parameters and **original target**,
its progress, and a `rewarded` flag. Progress is checked against the stored target
(never a regenerated one); the reward is paid exactly once and the flag is saved in
the same transition. Generation happens only at day rollover, never on a tick.
`sessionGoals.ts` is retired.

**Acceptance criteria**

- The same player and date always produce the same set; the next date produces a
  different set with no template repeated from yesterday (pool ≥ 10).
- A claimed mission's card is never rendered again that day.
- An unfinished set is replaced at midnight with no penalty.
- Completing a mission, reloading, and claiming pays once; completing, then reloading
  before the reward flag is saved, still pays once (round-trip test).

### 8.4 Menu board and paket (combos)

- **Menu slots:** `3 + floor(kitchenLevel / 2)` (3–6). Choosing which dishes to
  serve is a strategic choice: each empty slot gives +4% cook speed (a focused
  kitchen), each filled slot adds variety (§5.2) and taste coverage (§5.6).
- **Paket:** one combo slot per 2 menu slots. A paket pairs a main and a drink at
  −10% of their sum; guests who order a main add the paired drink with +60% chance.
  Known good pairs ("favorit", e.g. Kopi Susu + Martabak) give +5 satisfaction.

*Example:* Nasi Goreng 20,000 + Es Teh 5,000 as a paket = 22,500; with the drink
add-on at 60% the average main-guest bill rises from 20,000 to 21,500 (+7.5%).

**Menu roles.** A compact menu of strong items beats a long one: every active dish
adds stock to manage, prep overhead and possible waste. The menu card tags each dish
with its roles so the choice reads at a glance:

| Role | Means |
|---|---|
| Penarik (traffic driver) | affordable, popular, brings visits |
| Pencetak untung (profit maker) | high contribution, efficient ingredients |
| Andalan (signature) | builds identity and rating |
| Cepat saji (fast seller) | short route, saves a rush |
| Musiman (seasonal) | strong in one season or event |
| Pelengkap (complement) | drink, side or dessert that lifts the average bill |

**Daily special** (*Menu spesial*). One slot (two from Era 3), set in Persiapan: a
seasonal ingredient, surplus stock, or a local event dish. It draws attention
(+20% appeal for its fitting types) but is limited by stock and prep. The report
tells **"habis karena laris"** (sold out after strong demand, a good outcome) apart
from **"habis karena kurang stok"** (poor planning).

**Menu report** (in the closing report, §4). Per dish: units sold, revenue, ingredient
cost, contribution and contribution per kitchen minute (§7), average quality and
complaints, prep time, minutes sold out, waste, and its effect on repeat visits.
Dishes are sorted into four plain-language groups, with the jargon only in a detail
row:

| Group (ID / EN) | Popular | Profitable | Suggested action |
|---|---|---|---|
| Laris & untung / Star | yes | yes | feature it, keep quality |
| Laris tapi tipis / Workhorse | yes | no | adjust price, portion or process |
| Untung tapi sepi / Puzzle | no | yes | promote, reposition, make it a special |
| Sepi & tipis / Dog | no | no | remove or redesign |

### 8.5 Recipe R&D (Dapur Uji)

**Overview.** Assign a chef to research and invent dish variants: discovery,
collection, and better taste fits.

**Rules**

- Unlocks at rep Lv 8. A chef assigned to R&D leaves the line and makes research
  points: `RP/min = chefSkill × (1 + 0.1 × toolsLevel)`.
- **Experiment** (60 RP + the ingredients): base dish + one modifier ingredient
  + one technique (goreng, rebus, bakar, kukus). About 40 valid variants exist in a
  hidden table (e.g. Nasi Goreng + pete + goreng → *Nasi Goreng Pete*).
- Success: the variant joins the menu as its own dish (counts for variety),
  quality +1 star-equivalent over the base, shifted taste profile.
  Failure: 50% RP back and a hint revealing one correct element.
- Hints also come from regulars (§5.7), critics and the *tamu misterius*.
- **Buku Resep** collects base dishes, regional dishes and variants; each full
  page grants a small permanent perk.

**Acceptance:** every variant is reachable from hints alone (no pure guessing
needed); the hidden table is unit-tested for duplicates and reachability.

---

## 9. Ingredients, stock and suppliers

**Overview.** Dishes need ingredients, so stock is the warung's second pillar after
demand. It should feel like running a real food business while costing only a few
decisions a day: forecast, order, store, and decide what to do when something runs
short. Managers and reorder rules automate it once the player has learned it.

**Rules**

- **Ingredient model.** Each ingredient has a category (protein, sayuran, bahan pokok,
  bumbu, susu, minuman, kemasan, kebersihan), a unit (kg, gram, liter, butir, pak), a
  base market price and volatility, a shelf life, a storage type (**kering** dry,
  **dingin** chilled, **beku** frozen), a quality grade, its suppliers, its use per
  serving in each recipe (§8.1), and its substitution group, if any.
- **The catalogue** grows with the menu: beras, telur, minyak, bumbu, teh, gula, es,
  kopi, susu, mie, ayam, daging, sayur, kemasan (packaging). **Tier 2 tracks only the
  5–7 the starter dishes use** (beras, telur, minyak, bumbu for Nasi Goreng; teh, gula,
  es for Es Teh; kopi and susu join with Kopi Susu); the rest arrive with their dishes.
- **Batches, not items.** Stock is held as batches per ingredient (quantity, quality,
  received, expires, storage type, unit cost); compatible batches merge, and each
  ingredient keeps at most `MAX_BATCHES` (6). Orders consume **FEFO** (first expiring,
  first out); advanced players may prefer FIFO or prioritise one batch.
- **Lifecycle:** forecast → required quantities → choose supplier, quantity and
  delivery → receive (check quantity and quality) → store by type → consume per
  fulfilled order (§0.1 H) → track what's left, what expires, waste and shortages →
  reorder, substitute or change the menu.
- **Reorder assistant.** Persiapan suggests an order per ingredient as a range
  (hemat / seimbang / aman = conservative / balanced / safe) and the player approves
  it in one tap, with its cost shown. The player can also buy now at the pasar, book
  tomorrow's delivery, set a standing order (Era 2), keep safety stock, accept a
  supplier's substitute, or change an order before it's dispatched.
- **Capacity.** Storage holds a capacity per type: pantry (kering), fridge (dingin),
  freezer (beku). The `storage` facility becomes these capacities (+40% per level and
  a fridge at Lv 1, a freezer at Lv 2) instead of a price multiplier. Low storage with
  frequent pasar trips and big storage with wholesale buying are both viable.
- **Freshness.** Fresh items lose quality over time by shelf life and storage; the
  wrong storage type spoils them faster; spoiled stock is discarded as waste (a small
  salvage value where real, e.g. compost). Dry goods keep long and need little care.
- **Fairness.** No large offline spoilage in Era 1–2. Offline spoilage is capped and
  conservative: no batch disappears entirely while the player is away unless they
  opted into a risky storage policy. Expiry warnings appear at least one Persiapan
  ahead. A dish can be paused when an ingredient runs low. A stock-out never silently
  becomes a bad review: the report says what ran out and when.
- **Prices move a little, and say why.** Daily moves are small (±2–5% typical; the
  pasar ±8%); big moves are rare, telegraphed and explained (a flood on a supply route,
  a festival, the season). Players hedge with contracts, safety stock, menu flexibility
  and substitutes. No ingredient stays mandatory and unaffordable for long.
- **Stock-out policy**, set per dish (default *stop selling*):

  | Policy | What happens |
  |---|---|
  | Berhenti jual (stop selling) | the menu shows *Habis*; guests pick another dish or leave ("habis" in the report) |
  | Ganti bahan (substitute) | an allowed substitute is used; quality and cost change are shown first |
  | Batasi porsi (limit) | only N portions today, then *Habis* |
  | Beli darurat (emergency buy) | the emergency supplier delivers fast at a premium |

  The menu is always honest: no dish is advertised that can't be made, and no dish is
  sold without its ingredients unless a valid substitute is set. Chicken never
  silently replaces beef in a signature dish.

**Formulas**

```
recommendedQty = forecastServings × usagePerServing × safetyFactor − usableStock − confirmedIncoming
safetyFactor   = 1.0 (hemat) | 1.15 (seimbang) | 1.35 (aman), × (1 + 0.1 × (1 − supplierReliability))
quality(batch, t) = q0 × max(0, 1 − ageDays / shelfLifeDays × storageMismatch)   // storageMismatch 1, or 2 in the wrong storage
```

Confirmed incoming stock is not usable until it arrives.

**Edge cases:** an order that can't be fulfilled and has no valid substitute is never
sold; stock never goes negative; a purchase order charges cash once; old saves migrate
with a safe starter stock (the opening stock of §7.1) or an explicit grant.

**Acceptance criteria**

- Recipe consumption is deterministic for a fixed order sequence; FEFO takes the
  earliest-expiring usable batch first; a batch in the wrong storage loses quality
  faster as documented.
- A branch with a reorder rule never runs out in a 10-day sim; a branch without one
  and with no player action runs out, and the report says why.
- Supplier failures follow reliability and event rules, never arbitrary chance, and
  are deterministic in tests.
- Offline inventory is capped and can't wipe all stock unexpectedly.
- A player can run several days with planned stock without excessive clicking.

### 9.1 Suppliers

| Supplier | Price | Daily swing | Quality | Reliability and terms | Unlock |
|---|---|---|---|---|---|
| Pasar tradisional | ×0.85 | ±8% | variable (−0.05 to +0.05 dish quality) | same day; 10% chance a delivery is late by half a phase; limited stock | start |
| Agen / grosir (wholesaler) | ×1.00 (×0.92 in bulk) | ±3% | good | next-day, minimum order, always on time | start (Pak Joko) |
| Premium | ×1.30 | ±2% | +0.10 dish quality | always on time | Era 2 |
| Darurat (emergency) | ×1.60 | — | variable | within the phase, small quantities | Era 1 (only through *beli darurat*) |
| Langsung petani / nelayan (direct farm, fishery) | ×0.80 at volume | seasonal | high, fresh | seasonal supply; needs a contract and planning | Era 3 |
| Koperasi (cooperative) | ×0.90, stable | ±1% | good | membership and regular orders | Era 3 |

**Relationship.** Regular, on-time orders and fair payment raise a supplier's
relationship (0–5); higher levels give better reliability, credit terms (pay within
3 days) and contract offers, but never guarantee perfect supply. Pak Joko (§11.4) is
the player's first agen.

**Contracts** (Era 2). A contract fixes the unit price, minimum order, delivery
schedule, payment terms, quality guarantee, late-delivery compensation and length
(7 or 28 days). A cheap supplier may ask for big orders paid up front; a premium one
costs more but cuts spoilage and stock-out risk.

**Reorder rules** (Era 2, or office Lv 2, or a manager). Per ingredient: minimum stock,
target stock, preferred supplier, emergency supplier, maximum spend per day, auto on or
off. Automation costs a small fee (+5% on auto orders) but replaces manual restocking
entirely.

**Acceptance:** a cheap unreliable supplier during a high-demand period creates a
shortage the player can answer by emergency buying, pausing a dish or substituting
(Appendix B, E-C).

---

## 10. Events, challenges and hands-on play

### 10.0 Challenge philosophy and the director

**A good challenge is** readable (the player understands what is happening),
telegraphed (warning comes in time to prepare), actionable (at least two viable
responses), proportional (failure is a setback, not a lost save) and learnable (the
player can do better next time).

**Challenge director** (Tier 3). One module decides what may start, from the branch's
recent setbacks and the player's era, using a **pressure budget**:

- At most **one major** challenge or event per branch at a time; minor modifiers may
  overlap only when they don't compound unfairly.
- After a major setback (a lost Sulit challenge, a Berat event, a losing day), the
  branch gets a recovery window (`RECOVERY_DAYS`, 1 game day) with no new major event.
- New mechanics arrive one at a time, through controlled first instances (§3.3).
- Events read only data the game tracks (JUR-010) and use the seeded RNG (§0.1 B).

**Challenge families** and where each lives:

| Family | Trigger | The player decides | Counter-play | Section |
|---|---|---|---|---|
| Sudden rush | calendar, event, promotion | tier; prioritise; limit the menu; call a shift | prep, staffing, a fast menu | §10.2.1, §10.8 |
| Ingredient shortage | pasar dip, late supplier | substitute, emergency buy, pause the dish | backup supplier, safety stock, flexible recipe | §9, E-PG2 |
| Heavy rain | forecast | move marketing to delivery, close the terrace | awning, packaging, indoor seats | §4.8, E-ML2 |
| Heatwave | weather | promote drinks, protect stock | cold storage, beverage station | §4.8, E-SG1 |
| Road closure | infrastructure | redirect marketing and deliveries | signage, alternate access | §4.8 |
| Rival discount | rival schedule | match, differentiate, ignore | loyalty, signature quality, paket | §11.1 |
| Equipment failure | low condition | repair now or work around | maintenance, a backup station | §6.3, E-ML3 |
| Staff absence, burnout | schedule, fatigue | reassign, shrink the menu, relief staff | cross-training, fair shifts | §6.2, step 1 burnout |
| Inspection | weekly cadence, hygiene risk | fix the hygiene issue | cleaning schedule, training, storage | §6.3, E-SG2 |
| Festival opportunity | local calendar | invest in a pop-up, stock, staff | forecast, event menu, partnerships | §4.8, §10.4 |

### 10.1 Hands-on actions ("Turun Tangan")

Tap actions during a shift, paid from a **Semangat** (energy) meter that refills
over time. Missing them never hurts; using them well raises profit and rating.

| Action | Effect | Cost |
|---|---|---|
| Bantu masak (tap a stove) | that stove cooks 50% faster for 10 s | 2 Semangat |
| Sapa tamu (tap a waiting guest) | +20 s patience | 1 |
| Bersih-bersih (tap a dirty table) | +8 cleanliness | 1 |
| Kumpulkan tip | as today | free |

`SEMANGAT_MAX = 10`, refill 1 per 6 s.

### 10.2 Phase challenges

**Overview.** The old rush banner becomes a **challenge card** with a goal, a
chosen difficulty, a reward and a stated risk. Every phase has its own pool
(catalogue in §10.8), so mornings, middays, evenings and nights each play differently.

**Rules**

- At the start of each phase the branch on screen is offered a challenge with
  chance `CHALLENGE_CHANCE[phase]`, drawn from that phase's pool by weight
  (location tags, weekday, stage eligibility). The same challenge never repeats
  twice in a row in one branch. At most one challenge is active at a time.
- **The card** shows: phase icon, title, one line of story, objective, time limit,
  the difficulty tiers allowed for this challenge (§10.7) each with its reward and
  its worst case, and **Terima** (accept, with the chosen tier) / **Lewati** (skip).
  The game keeps running while the card is up.
- **No answer within 15 s → observe mode:** the challenge runs at Mudah with no
  fail consequence and 50% rewards. A player who is watching but not tapping still
  gets meaning; nothing is lost.
- **While active:** a progress strip under the top bar shows the objective
  counters, the timer and the tier badge. It resolves the moment the objective is
  met (success), becomes impossible (fail), or time runs out.
- **Result:** a toast with the outcome and rewards (paid automatically), a stamp
  if it was a first clear at that tier (§10.7), and a line in the shift report.
- Events (§10.3) can start a linked challenge (a critic event starts *Serve the critic*).
- Background branches and offline time get no challenges.

**Formulas** (shared with §10.7)

```
expectedServed(window) = analytic served/min × windowMin × challengeTrafficMult
target N               = round(expectedServed × TARGET_FACTOR[tier])
```

**Edge cases:** a challenge whose objective is already impossible when offered
(e.g. no free seats for Keluarga Besar) is not offered; a card offered at the very
end of a phase extends into the next phase by up to its time limit; declining is
always free.

**Acceptance criteria**

- Every challenge in §10.8 is reachable in some phase/weekday/location and none is
  offered outside its phase.
- With `CHALLENGE_CHANCE` as tuned, a 10-day sim offers 3–5 challenges per day in the open branch.
- Observe mode never reduces money, rating or morale.

### 10.2.1 First version: rush challenges (build step 4)

**Overview.** The four rushes the game has today (Malam Minggu in Kemang, Makan Siang
Kantor, Rombongan Turis, Libur Akhir Pekan) become challenges now, built only from
what the game already measures: guests served, walk-outs and rating. The full card
(§10.2) comes in T3, and these four cards move into the §10.8 phase
pools unchanged when the day/night cycle ships.

**Why now (what a rush means today).** A rush multiplies arrivals by its `arrivalMult`
(×1.2–2.0) for 35–45 s and shows a banner. Since step 3 that can cause walk-outs, and
lower the rating, in a branch whose kitchen or waiters can't keep up. Three things
still make it meaningless:

- **A full warung ignores it (P-7):** a guest who finds no free seat is turned into a
  passer-by, so when seats are the bottleneck the rush changes nothing on screen.
- **No goal, no reward, no stated risk:** nothing the player does during it is judged,
  so there is no reason to watch it, prepare for it, or act.
- **No decision:** the player can't choose how much to take on.

**Player fantasy.** "Rame nih! Can my warung take it?" The rush becomes a short test
of the warung the player built, which they choose to take on at a stake they set,
and which pays well when it's handled.

**Detailed rules**

1. **Offer.** When a rush starts in the branch on screen, its banner becomes a card:
   the rush title and line of story, the objective *"Serve N guests before the rush
   ends, with at most W walk-outs"*, the time left, a **bottleneck hint** (which
   stage will overflow under rush traffic: "Dapur akan kewalahan", "Kursi akan penuh"
   or "Pelayan kurang", from `throughput()` at rush traffic), and the tiers **Mudah,
   Sedang and Sulit**, each with its N, its W, its reward and its worst case. A tier
   button accepts at that tier. Ekstrem waits for the §10.7 unlocks.
2. **Observe mode.** No answer within `CARD_DECIDE_SEC` (8 s, shorter than §10.2's
   15 s because a rush lasts only 35–45 s) runs it at Mudah with 50% reward, no stake
   and no rating loss. The clock starts when the rush starts, whatever the player picks.
3. **Door queue (fixes P-7).** During a rush, a guest who finds no free seat waits at
   the door for up to `DOOR_PATIENCE_SEC` (12 s; §5.1 door patience is 5–30 s), with at
   most `QUEUE_MAX` (6) waiting. A freed seat goes to the first in line. Past their
   patience they leave, counted as **turned away**: no payment and no review (§5.5),
   but a missed guest the challenge needed. Seats become a visible limit.
4. **Tier traffic.** An accepted tier multiplies the rush's arrivals by its §10.7
   "extra traffic" (×1.00 / ×1.10 / ×1.25): a harder tier is a bigger crowd, not only
   a higher number.
5. **Progress.** The banner becomes a strip: served `n / N`, walk-outs `w / W`, time
   left, and the tier badge with its pips. It resolves **on success** the moment
   `n ≥ N`, **on fail** the moment `w > W`, and at the end of the rush (fail if `n < N`).
6. **Result.** A toast with the outcome. On success the money is paid, plus the stake
   back. On fail, Sedang and Sulit add one-star reviews (`FAIL_REVIEWS`: 0 / 1 / 2),
   which cost about 0.05 and 0.10 rating with a full window of 50, matching §10.7's
   −0.05 and −0.10. Sulit also keeps its stake.
7. **Counter-play.** The game keeps running while the card is up: the player can hire,
   build or upgrade before or during the rush. The bottleneck hint says where.

**Formulas**

```
normalPerMin     = throughput(branchParams).served
rushPerMin       = throughput(branchParams with arrivals × rushMult × TIER_TRAFFIC[tier]).served
lag              = SEAT_OVERHEAD_SEC + cookSec + deliverSec + EAT_SEC     // seat to payment, ~25 s
expectedServed   = (normalPerMin × min(lag, rushSec) + rushPerMin × max(0, rushSec − lag)) / 60
N                = max(3, round(expectedServed × TARGET_FACTOR[tier]))
W                = floor(N × WALKOUT_SHARE[tier])
refProfitPerMin  = max(2,000, totalIncomePerMin)          // until day profit exists (§7)
money            = RUSH_REWARD_MINUTES × refProfitPerMin × MONEY_MULT[tier]
stake (Sulit)    = 0.5 × RUSH_REWARD_MINUTES × refProfitPerMin, paid on accepting
observe mode     = Mudah, money × 0.5, no stake, no rating loss
```

Variables: `rushMult` is the rolled `arrivalMult` (1.2–2.0); `rushSec` is the rush
length (35–45 s); `TARGET_FACTOR`, `WALKOUT_SHARE`, `TIER_TRAFFIC` and `MONEY_MULT`
come from §10.7 (0.8/1.0/1.2; 20%/10%/5%; 1.00/1.10/1.25; 1/1.75/3).

The lag term is the calibration (§0.1 F): without it, targets assumed rush guests pay
the moment they arrive, and a balanced Kemang cleared Sedang 1% of the time.

*Example:* Kemang serves 9 guests/min normally and 15 at rush traffic (kitchen-bound),
the lag is 25 s, the Malam Minggu roll is 40 s, and profit is 274,000/min.
expectedServed = (9 × 25 + 15 × 15) / 60 = 7.5.

| Tier | N | W | Reward | Worst case |
|---|---|---|---|---|
| Mudah | round(7.5 × 0.8) = 6 | 1 | 2 × 274,000 = 548,000 | nothing |
| Sedang (×1.10 traffic) | 8 | 0 | 959,000 | 1 one-star review |
| Sulit (×1.25 traffic) | 9 | 0 | 1,644,000 | −274,000 stake, 2 one-star reviews |

(At Sedang and Sulit the kitchen-bound rate stays 15/min, so the extra traffic adds
pressure and walk-outs rather than servable guests.)

**Measured** (seeded sim, 1 hour, no hands-on play): balanced Kemang Mudah 100%,
Sedang 90%, Sulit 32%; a bigger Kemang 100%, 91%, 29%.

**Edge cases**

- **Switching branch** mid-challenge ends it with no result, and the stake is returned.
- **A reload** keeps the challenge: its state goes into the reload resume with the sim's rush.
- **Visiting** a branch the player doesn't own: no card.
- **An event during the rush** (staff burnout): N and W stay as accepted; the card was
  the player's choice.
- **A closed warung** (no menu or staff) gets no card.
- **N is already met** when the player taps a tier: it resolves as a success at once.

**Dependencies:** the sim's rushes (`sim.ts`, `LOCAL` in `data.ts`); patience,
walk-outs and rating (§5.5); the Misi Harian rush template (§8.3), which keeps
counting either way; the tiers and formulas in §10.7. Later: §10.8 phase pools and
the full card (§10.2).

**Tuning knobs**

| Knob | Value | Safe range | Affects |
|---|---|---|---|
| `CARD_DECIDE_SEC` | 8 | 5–15 | time to choose before observe mode |
| `DOOR_PATIENCE_SEC` | 12 | 8–20 | how much a full warung can absorb |
| `QUEUE_MAX` | 6 | 3–10 | size of the door queue (and on-screen crowd) |
| `RUSH_REWARD_MINUTES` | 2 | 1–4 | reward size against income |
| `FAIL_REVIEWS` | 0 / 1 / 2 | 0–3 | the rating risk of Sedang and Sulit |

**Acceptance criteria**

- During a rush with every seat taken, guests visibly queue at the door and leave
  after their door patience. None turns silently into a passer-by.
- The N and W on the card are the ones judged, and the strip's counters match the
  sim's paid and walk-out events (unit test).
- Ignoring the card for 8 s gives observe mode: 50% of the Mudah reward on success,
  and money and rating never go down.
- Failing Sulit costs exactly its stake and adds exactly 2 one-star reviews; clearing
  it pays the reward plus the stake.
- In a 10-minute sim of a balanced Kemang (2 chefs, 2 waiters, 8 seats), Mudah
  succeeds at least 85% of the time and Sulit at most 60%.

### 10.2.2 Rush tiers that play differently (v2)

**Overview.** In step 4 the three tiers differ mostly in numbers: a slightly bigger
crowd (×1.0 / ×1.1 / ×1.25), a higher target and a bigger reward. A player feels little
difference between Sedang and Sulit apart from the counter. In v2 each tier is a
**different rush**: a much bigger crowd than normal, guests who behave differently,
special guests, its own tactical tools, and rewards that last beyond the rush.

**Player fantasy.** Mudah: "a busy lunch, fine." Sedang: "groups everywhere, the
kitchen has to keep up." Sulit: "the street is overflowing, a critic just walked in,
everyone needs to move."

**Detailed rules**

| | **Mudah · Ramai** (busy) | **Sedang · Padat** (packed) | **Sulit · Membludak** (overflowing) |
|---|---|---|---|
| Crowd vs a normal phase | the rolled rush (×1.5–2.0 arrivals) | rush × 1.4 (≈ ×2.1–2.8 normal) | rush × 1.9 (≈ ×2.9–3.8 normal) |
| How they arrive | one by one | groups of 2–4 together every few seconds | groups of 2–6 in waves, plus walk-ins |
| Seat→food patience | ×1.1 (forgiving) | ×1.0 | ×0.85 (impatient) |
| Door queue | up to 6, 12 s patience | up to 8, 10 s | up to 10, 8 s |
| What they order | the usual mix | +30% drinks and add-ons (the paired drink, §8.4) | favour fast dishes; +50% add-ons |
| Special guest | — | 50% chance of a **rombongan** (one party of 6–8 that wants one table area) | always one: a **food critic**, a **VIP pejabat** or **Mbak Rina** live (§11.4) |
| Unlocked tools (§ below) | none needed | **Menu kilat** | Menu kilat, **Panggil bantuan**, **Antrean tertib** |
| Reward on clear | money ×1, Juragan points | money ×1.75, **regulars' buzz**: +5% traffic next game day | money ×3 + the stake back, **viral buzz**: +15% traffic next game day, a stamp, a regular from the crowd |
| On fail | nothing (observe-mode rules) | one 1★ review | stake lost, two 1★ reviews, and the special guest's review counts ×5 |
| Feel | yellow banner, normal music | orange banner, music +8% tempo | red banner, music +15% tempo, crowd murmur, the street fills (§4.7 telegraph) |

- **Special guests.** The critic and VIP are announced on the strip with their
  patience ring. Served within half their patience: the critic adds a 5★ review weighted
  ×5 (≈ +0.1 rating) and the VIP pays ×2; a walk-out by either counts ×5 against the
  rating. The **rombongan** needs adjacent seats; seating it within 20 s gives its whole
  bill +20%, and failing sends it away (it does not count as walk-outs).
- **Tactical tools** (only during that tier's rush; each a one-tap toggle on the strip):

  | Tool | Effect | Cost |
  |---|---|---|
  | Menu kilat (rush menu) | only dishes with cook time ≤ the menu median stay on; average cook −25% | menuFit −15 for the rush; bills −10% |
  | Panggil bantuan (call a helper) | +1 temporary cook or waiter for the rest of the rush (beyond the cap) | a day's wage of that role, paid now |
  | Antrean tertib (queue care) | door-queue patience +50%; queued guests get free es teh | the drinks' COGS |

  Tools are bought only at tier start or during the rush; none carries over.
- **Targets** keep the step 4 calibration (§10.2.1: expected served with the seat-to-pay
  lag) with the new traffic, so the bigger crowd also means a bigger, realistic target.
- **Buzz** stacks with nothing: a new buzz replaces the old one; it shows on the clock
  chip ("Ramai dibicarakan +15%") and in tomorrow's forecast.

**Formulas**

```
tierArrivals = phaseArrivals × rushMult × TIER_CROWD[tier]           // TIER_CROWD = 1.0 / 1.4 / 1.9
tierPatience = patience × TIER_PATIENCE[tier]                         // 1.1 / 1.0 / 0.85
groupSize    ~ uniform(TIER_GROUP[tier])                              // 1 / 2–4 / 2–6
addOnChance  = baseAddOn × (1 + TIER_ADDON[tier])                     // 0 / +30% / +50%
buzz         = TIER_BUZZ[tier] for the next game day in this branch   // 0 / +5% / +15% traffic
reward       = RUSH_REWARD_MINUTES × recentNetContributionPerMin × MONEY_MULT[tier]   // §7.7
```

*Example:* Kemang, Siang, normal 9 guests/min; Malam Minggu rolls ×1.7.
Mudah: 15.3 guests/min. Sedang: 21.4/min in groups. Sulit: 29.1/min in waves, patience
×0.85, a critic arrives in the first 15 s. A kitchen good for 15/min clears Mudah,
needs Menu kilat for Sedang, and needs Menu kilat + Panggil bantuan to have a chance
at Sulit.

**Edge cases:** if the branch has no adjacent seats for a rombongan, it is replaced by
two normal groups; a special guest never arrives during Tutup; tools cannot push staff
above the cap outside a rush; observe mode (no pick) always plays Mudah.

**Dependencies:** rush challenges (§10.2.1), guest types and patience (§5.1, §5.5),
paket and add-ons (§8.4), regulars (§5.7), rating (§5.5), staff wages (§6.2, §7),
living-world telegraph (§4.7), rewards budget (§7.7).

**Tuning knobs**

| Knob | Value | Safe range | Affects |
|---|---|---|---|
| `TIER_CROWD` | 1.0 / 1.4 / 1.9 | 1.0 / 1.2–1.6 / 1.6–2.4 | how much bigger each tier feels |
| `TIER_PATIENCE` | 1.1 / 1.0 / 0.85 | ±0.1 | how forgiving the crowd is |
| `TIER_BUZZ` | 0 / 5% / 15% | 0–10% / 5–25% | the lasting payoff of a hard clear |
| special guest weight | ×5 | ×3–×8 | rating swing from one guest |
| Panggil bantuan cost | 1 day's wage | 0.5–2 days | how cheap rescue is |

**Acceptance criteria**

- Each tier changes at least three of arrivals, group size, patience, orders, special
  guests and tools (data test).
- Calibration (no tools, harness): Mudah ≥ 85% clears, Sedang 55–75%, Sulit 20–40%;
  with the right tools Sulit rises to 45–65%.
- Buzz never stacks and expires after one game day.
- A special guest walk-out moves the rating by the stated weight, no more.

### 10.3 Phase events

**Overview.** Events change conditions (weather, inspections, power cuts, markets)
rather than set a goal. Each has a **severity** (Ringan, Sedang, Berat), an
effect, a duration, a counter-play, and a **handled reward** for meeting its
counter condition. So events have difficulty and rewards too.

**Rules**

- One event roll per phase per branch with chance `EVENT_CHANCE[phase]`, from that
  phase's event pool (§10.8), plus the fixed weekly events (§4.4). At most one
  active event per branch.
- An event shows a small banner: severity pips, effect, time left, and the
  handled condition with its reward. Events never need accepting.
- Severity scales the effect and the handled reward:

  | Severity | Pips | Effect strength | Handled reward × | Never worse than |
  |---|---|---|---|---|
  | Ringan (light) | ● | ×0.7 | 1.0 | −10% traffic for its duration |
  | Sedang (moderate) | ●● | ×1.0 | 1.75 | the effect as listed |
  | Berat (severe) | ●●● | ×1.3 | 3.0 | a fine of 5 minutes of profit or −0.15 rating |

  Severity is rolled `[0.5, 0.35, 0.15]` (Ringan, Sedang, Berat), shifted one step
  milder in Santai mode and one step harsher in Juragan mode (§12.3).
- Events are **capped at one active per branch**, always show their fix, and
  **never run offline**. Positive events (Pasar Pagi) exist so not every surprise is bad.
- **No repeats** (JUR-009): an event type cannot recur in a branch until
  `EVENT_COOLDOWN_DAYS = 1` in-game day after it ends. Active events persist across
  reloads with their end time (JUR-002) and expire by in-game time, not real days.
- Every event's trigger reads data the game actually tracks; an event whose inputs
  are not tracked yet is disabled, never shown (JUR-010).

**Acceptance criteria:** every event shows its handled condition the moment it
starts; a Berat event never costs more than its stated cap; a 20-day sim produces
1–3 events per day per open branch.

### 10.3.1 Staff burnout (Kelelahan dapur)

**Overview.** Burnout is the first live event (step 1). Its first version rolled a
random chance per staff member every minute: more staff meant *more* burnout, an empty
warung could burn out, waiters counted towards kitchen burnout, the banner told a full
kitchen (6/6 chefs) to hire, and the only answer was to wait 3 minutes (P-10). v2 makes
it a consequence of **sustained hard work** that the player can see coming and handle.

**Player fantasy.** "The lunch rush is wearing the cooks out. Give them a breather
now, or push through and pay for it later."

**Rules**

- **Kitchen fatigue meter** (*Lelah dapur*), 0–100 per branch, shown on the staff panel
  and, from 70, as a warning on the HUD.
- **It moves only with real work.** Every systems tick (5 s) the branch's **kitchen
  load** is measured: in the live branch, the share of chefs actually cooking over the
  last tick; in a background branch, the analytic kitchen load (served ÷ kitchen
  capacity at the current phase traffic). No guests means no cooking, so load is 0 and
  the meter only drains. The clock and the meter don't run offline or in Tutup (the
  meter drains in Tutup).
- **Burnout starts at 100**, never by chance: cooking ×0.8 for 3 minutes (as before).
  When it ends the meter drops to 30. One burnout per branch at a time.
- **Warnings** at 70 ("Koki mulai lelah") and 90 ("Hampir kelelahan"), each with the
  responses below, so burnout is always telegraphed.
- **Responses** (on the banner, the live branch only):

  | Response | When | Effect | Cost |
  |---|---|---|---|
  | Istirahat bergantian (rotate breaks) | meter ≥ 70, or during burnout | the meter drops by 40 at once and a running burnout ends; for 30 s one chef rests (cooking × max(0.5, (n − 1)/n)) | 30 s of reduced cooking |
  | Traktir tim (treat the team) | during burnout, once | the remaining burnout time is halved, and the meter ends at 0 instead of 30 | 1 minute of the branch's current income, at least Rp5,000 (T1: a fixed band by era) |
  | Tambah koki (hire) | only shown if a chef slot is free | lowers the load | the hire cost and wage |
  | Ruang staf (staff room, lot 4) | prevention | the meter fills 15% slower per level and drains 25% faster per level | the facility |
  | Later: Menu kilat, Turun Tangan "Bantu masak" (§10.2.2, §10.1) | busy phases | lower the load | as listed there |

- **Honest banner.** It names the real state: the effect, the time left, and whether the
  kitchen is the bottleneck right now; if the kitchen has spare capacity it says the
  slowdown barely matters ("Dapur masih longgar: efeknya kecil"). It never suggests
  hiring when chefs are at the cap.

**Formulas**

```
load       = busyChefSeconds / (chefs × tickSeconds)          // live branch; analytic served/kitchen elsewhere
fill/min   = FILL_PER_MIN × clamp((load − LOAD_START) / (1 − LOAD_START), 0, 1) × (1 − 0.15 × staffRoom)
drain/min  = DRAIN_PER_MIN × (1 + 0.25 × staffRoom)            // when load < LOAD_REST; half that between LOAD_REST and LOAD_START
FILL_PER_MIN = 40, LOAD_START = 0.6, LOAD_REST = 0.4, DRAIN_PER_MIN = 20
```

*Example:* a 6-chef kitchen fully busy (load 1.0) and no staff room fills 40/min, so it
burns out after 2.5 minutes of a non-stop rush, with warnings at 1:45 and 2:15. At load
0.8 it fills 20/min (5 minutes). At the screenshot's load (kitchen 256/min, guests
39/min, load ≈ 0.15) it only drains, so no burnout can start.

**Edge cases:** a branch with no chefs never fills; switching branch keeps each meter;
a rest break during a rush counts against the rush's kitchen capacity (a real trade-off);
offline the meter is frozen; old saves start at 0.

**Acceptance criteria**

- No burnout can start in a branch with no guests, or at load below 0.6 (unit test over
  a simulated hour).
- Sustained full load reaches burnout in 2.5 min ± one tick, with both warnings first.
- Rotate breaks ends a running burnout at once, lowers the meter by 40, and slows cooking only for its 30 s.
- Treat the team halves the remaining time, can be used once per burnout, costs
  exactly its price, and leaves the meter at 0 when the burnout ends.
- The banner never shows "hire" when chefs are at the cap.

### 10.4 Contracts board

Three contract slots per branch, refreshed daily: catering, festival stalls,
office subscriptions. Each has a deadline, a reward and a small deposit. Contracts
give planned goals that span several shifts.

### 10.5 Dilemma events

One choice card every 2 in-game days per active branch. Each option states its
cost and its odds up front.

| Card | Option A | Option B |
|---|---|---|
| Gas LPG naik | prepay 3 days of gas now at +10% | wait: 50% chance prices rise +40% for 3 days |
| Karyawan minta cuti | grant: −1 staff today, +20 morale | deny: −15 morale, 10% chance they quit |
| Tetangga komplain asap | install exhaust (1 day of profit) | risk it: 30% chance of an inspection tomorrow |
| Ojol menawarkan kerja sama | accept: delivery orders +100%, 20% commission on them | decline: nothing changes |
| Tawaran kios festival | take a stall: −1 waiter for the day, +2 days of profit if staffed | decline |
| Pemasok baru | try their cheap stock: −20% cost, 25% chance a dish drops 1 quality tier for 2 days | keep the current supplier |

### 10.6 Shift Trials and the daily challenge

- **Trials:** 30 handcrafted shifts unlocked by stage, each with a fixed layout,
  staff, guest script and seed, a goal, and 3-star thresholds. Best scores are kept.
- **Tantangan Harian:** one seeded trial per real day, identical for every player,
  scored and ranked on a daily board. Reward: a badge and 50 rep points on the first
  clear of the day. Missing a day costs nothing.

**Acceptance:** the same seed produces the same guest arrivals and orders on any device.

### 10.7 Difficulty tiers and rewards

**Overview.** Every challenge can be taken at up to four tiers. Higher tiers ask
more, bring more guests, and pay much more; they also put a stake at risk. The
player always chooses; nothing scales behind their back.

| Tier | Pips | Target factor | Extra traffic | Walk-outs allowed | Money × | Rep × | Stake on fail | Rating on fail | Unlock |
|---|---|---|---|---|---|---|---|---|---|
| Mudah (easy) | ● | 0.8 | ×1.00 | 20% | 1.0 | 1.0 | — | — | always |
| Sedang (medium) | ●● | 1.0 | ×1.10 | 10% | 1.75 | 1.5 | — | −0.05 | rep Lv 3 |
| Sulit (hard) | ●●● | 1.2 | ×1.25 | 5% | 3.0 | 2.0 | 50% of the Mudah reward | −0.10 | first Sedang clear of this challenge |
| Ekstrem (extreme) | ●●●● | 1.4 | ×1.40 | 0% | 5.0 | 3.0 | 100% of the Mudah reward | −0.15 | first Sulit clear + rep Lv 12 |

The stake is paid on accepting and returned with the reward on success.

**Formulas**

```
money        = REWARD_MINUTES[c] × refProfitPerMin × MONEY_MULT[tier] × overachieve
refProfitPerMin = max(2,000, this branch's mean profit/min over its last full day)
overachieve  = 1 + 0.5 × clamp((achieved − target) / target, 0, 1)        // 1.0–1.5
rep          = REWARD_REP[c] × REP_MULT[tier]
stake        = STAKE_SHARE[tier] × REWARD_MINUTES[c] × refProfitPerMin      // the Mudah money
observe mode = Mudah tier, money × 0.5, no stake, no rating loss
```

Rewards scale with the branch's own profit, so a challenge matters at every stage.

*Example (Jam Makan Siang Kantor, Sulit):* `REWARD_MINUTES` 4, refProfitPerMin
500,000, expected 21 served in the window → target round(21 × 1.2) = 25. The player
serves 30 → overachieve 1 + 0.5 × 0.2 = 1.1. Money = 4 × 500,000 × 3.0 × 1.1 =
**6,600,000**, rep = 30 × 2.0 = **60**. Stake = 50% × 4 × 500,000 = 1,000,000,
returned on success. On failure: −1,000,000 and −0.10 rating.

**Why the curve looks like this** (expected money per attempt, in Mudah rewards,
for an *average* prepared player with success odds 90 / 70 / 45 / 25%):

| Tier | Expected value |
|---|---|
| Mudah | 0.9 × 1.0 = **0.90** |
| Sedang | 0.7 × 1.75 = **1.23** |
| Sulit | 0.45 × 3.0 − 0.55 × 0.5 = **1.08** |
| Ekstrem | 0.25 × 5.0 − 0.75 × 1.0 = **0.50** |

Sedang is the sensible default; Sulit and Ekstrem pay only for players who are good
at that challenge (a skilled player at 60% on Ekstrem expects 0.6 × 5 − 0.4 × 1 = **2.6**).
Getting better is what unlocks the big rewards.

**Stamps and phase mastery.** The first clear of each challenge at each tier gives
a **stamp** in the challenge album. Clearing every challenge of one phase at Sulit
grants that phase's mastery perk:

| Phase | Mastery perk |
|---|---|
| Pagi | breakfast dishes (drinks, light meals) cook 10% faster |
| Siang | office workers' patience +10% |
| Sore | Siap Tempur (C-SR3) auto-completes at Mudah every day |
| Malam | night appeal +5% |
| Larut | Larut wages ×1.10 instead of ×1.25 |

**Acceptance criteria:** the tier picker shows each tier's reward *and* its worst
case before accepting; rewards follow the formula exactly (unit test with the
example above); a locked tier shows what unlocks it.

### 10.8 Day and night catalogue

Objectives below are written at **Sedang**; other tiers scale the numbers with
`TARGET_FACTOR` and the walk-out limit (§10.7). Rewards are the **Mudah base**
(`REWARD_MINUTES` of profit, `REWARD_REP` points) plus any item. C = challenge, E = event.

**Pagi (06:00–10:00)**

| ID | Name | Where / when | Objective or effect | Base reward | Counter-play |
|---|---|---|---|---|---|
| C-PG1 | Sarapan Kilat | any | 90 s: serve N breakfast orders (drinks count double), average wait ≤ 50% of patience | 3 min, 20 rep | Bantu masak, drinks on the menu |
| C-PG2 | Rombongan Anak Sekolah | weekdays, student share ≥ 15% | a group of 8 students (6/8/10/12 by tier) arrives at once; seat and serve all before their patience runs out | 2 min, 15 rep, +1 heart for each student regular present | free seats, cheap tier drinks |
| C-PG3 | Car Free Day | Minggu, Jakarta | joggers ×1.8 for 120 s; serve ≥ 80% of them a drink | 4 min, 30 rep; Ekstrem first clear: *Kaos CFD* cosmetic | teh/kopi stock, waiters |
| E-PG1 | Pasar Pagi (positive) | weekdays 30% | ingredient prices −20% during Pagi | handled (restock ≥ 50% of capacity in the window): 10 rep and the savings | storage space |
| E-PG2 | Pemasok Telat | Pasar supplier | one ingredient arrives only at Siang | handled (no "Habis" walk-aways in Pagi): 1 min, 10 rep | change the menu, Agen supplier |
| E-PG3 | Hujan Pagi | weather | traffic −30%, delivery ×2 | handled (≥ 8 deliveries): 2 min | delivery capacity |

**Siang (10:00–15:00)**

| ID | Name | Where / when | Objective or effect | Base reward | Counter-play |
|---|---|---|---|---|---|
| C-SG1 | Jam Makan Siang Kantor *(was the `makan_siang` rush)* | weekdays; ×2 chance at Gambir | traffic ×1.8–2.0 for 45 s; serve N with walk-outs ≤ tier limit | 4 min, 30 rep | seats, chefs, Lancar streak |
| C-SG2 | Katering Kantor | rep Lv ≥ 5 | cook K boxes (20 at Sedang) of one dish by the end of Siang while serving guests (boxes occupy a stove) | 2× the boxes' revenue, 25 rep, unlocks an office subscription contract | stoves, chef skill, stock |
| C-SG3 | Kritikus Makan Siang | rating ≥ 3.5 | the critic's satisfaction ≥ 80 (70/80/90/95 by tier) | +0.3 rating (scaled by tier), 40 rep, a recipe hint | best dish, Sapa tamu, a free table |
| C-SG4 | Libur Akhir Pekan *(was `libur_akhir_pekan`)* | Sabtu–Minggu; Ancol ×2 | families ×1.7–2.0 for 60 s; serve N with ≤ tier walk-outs | 4 min, 30 rep | seats, paket deals |
| E-SG1 | Panas Terik | dry season | cold-drink demand ×2, staff stamina drain ×1.3 | handled (no drink stock-out and no tired chef): 3 min | ice and drink stock, staff room |
| E-SG2 | Inspeksi Dinas Kesehatan | cleanliness < 60, or a dilemma (§10.5) | the inspector checks at a random moment in Siang | handled (cleanliness ≥ 70 at the check): certificate +5% appeal for 3 days, 30 rep; failed: fine of 5 min profit, −0.1 rating | cleaner, restroom |
| E-SG3 | Mati Lampu | 3% | kitchen stops for 20 s; patience −10% (no fans) | handled (zero walk-outs during the cut): 15 rep | genset (office Lv 2), Sapa tamu |

**Sore (15:00–18:00)**

| ID | Name | Where / when | Objective or effect | Base reward | Counter-play |
|---|---|---|---|---|---|
| C-SR1 | Jam Pulang Sekolah | weekdays | student groups ×1.6 for 60 s; serve N with ≤ tier walk-outs | 2 min, 15 rep | Murah drinks, seats |
| C-SR2 | Rombongan Turis *(was `rombongan_turis`)* | Kota Tua and tourist sites; weekend ×2 | groups of 4–6 every 12 s for 45 s; turn away no more groups than the tier allows | 5 min, 35 rep, local specialty sales +25% for the day | seats, specialty in stock |
| C-SR3 | Siap Tempur | always, last 25% of Sore | before Malam starts: cleanliness ≥ 80 (75/80/85/90 by tier), every stove ≥ 50%, stock ≥ 60% | night appeal +8% for Malam (+5/8/12/15% by tier), 20 rep | cleaner, repairs, restock |
| E-SR1 | Macet Total | weekdays | arrivals −20%, ojek drivers ×2, door patience −30% | handled (≥ 90% of arrivals seated): 1 min | seats |
| E-SR2 | Hujan Sore | weather | traffic −30%, soup demand +30% | handled (sell ≥ N soups): 2 min | soto/bakso on the menu |

**Malam (18:00–22:00)**

| ID | Name | Where / when | Objective or effect | Base reward | Counter-play |
|---|---|---|---|---|---|
| C-ML1 | Malam Minggu *(was `malam_minggu`)* | Sabtu only; ×2 chance at Kemang | traffic ×1.6–1.9 for 60 s, couples prefer VIP seats; serve N and keep today's rating ≥ 4.2 (4.0/4.2/4.4/4.6) | 6 min, 50 rep, VIP-regular chance ×3 tonight | VIP seats, lighting, Lancar |
| C-ML2 | Keluarga Besar | weekends ×2 | a party of 10 (8/10/12/14) needs seats in one room within 60 s, then all served within 120 s | 4 min + the party's bill ×1.5, 30 rep, a family regular | dining/terrace seats, waiters |
| C-ML3 | Live Mbak Rina | rating ≥ 4.0, or an influencer campaign (§7.2) | a 4-minute live stream: no walk-out in the branch and her satisfaction ≥ 85 | traffic +40% for 3 days (scaled by tier), 60 rep | ambience, best dish, Sapa tamu |
| C-ML4 | Pengamen Malam (player-started) | any Malam; costs 1 min of profit to hire | 3 min: traffic +25%, satisfaction +5; walk-outs ≤ tier limit | 3 min, +1 heart for every regular present | seats |
| E-ML1 | Pasar Malam | Rabu (fixed) | traffic +30%, rival prices −10% | handled (tonight's profit ≥ last Rabu's): 4 min, 30 rep | price tiers, paket |
| E-ML2 | Hujan Malam | weather | traffic −40%, delivery ×2, soups +0.5 Gurih | handled (≥ 10 deliveries): 3 min | delivery, soups |
| E-ML3 | Listrik Turun | 2% | lights dim: night appeal −20% and stoves −30% speed for 60 s | handled (zero walk-outs during it): 20 rep | genset |

**Larut (22:00–02:00, only if open late)**

| ID | Name | Where / when | Objective or effect | Base reward | Counter-play |
|---|---|---|---|---|---|
| C-LR1 | Ojek Begadang | Jakarta, Surabaya | 16 ojek drivers (12/16/20/24) within 90 s, each wanting food within 30 s | 3 min, 25 rep, ojek-regular chance ×2 | fast dishes, Bantu masak |
| C-LR2 | Shift Malam Pelabuhan | Surabaya | one big order: 30 meals (20/30/40/50) by the end of Larut | 2.5× the order's revenue, 40 rep | stoves, chefs on Shift B |
| C-LR3 | Tamu Misterius | any, 5% | serve the stranger's exact request (dish + bumbu level) within 60 s | a guaranteed recipe-variant reveal (§8.5), 50 rep; Ekstrem first clear: rare cosmetic | R&D, bumbu settings |
| E-LR1 | Petugas Ronda | weekly | the night watch checks cleanliness and noise | handled (cleanliness ≥ 60, no walk-outs during the visit): +5% traffic tomorrow, 15 rep | cleaner |
| E-LR2 | Kucing Liar | cleanliness < 70 | a stray cat sneaks in; tap it 3 times within 20 s or cleanliness −10 | 5 rep; after 10 shoos: *Si Belang* cosmetic | tap |


---

## 11. Growth beyond one warung

### 11.1 Rival warung and competitors

- Each location has a **lead rival** (Koh Hendra's branch, §11.4) with a rating
  (starts 3.2–3.8), positioning (§5.9), price tier and growth rate, plus 1–3 **minor
  competitors** as compact profiles (positioning, price tier, menu strengths, speed and
  quality, marketing, rating, opening hours). None is a rendered business; they compete
  through the appeal model (§5.2).
- Rivals improve slowly (+0.05 rating per 3 days, capped at 4.6). `rivalShare` (§5.2)
  rewards out-rating them. Holding a rating 0.5 above the lead rival for 3 days →
  **Penguasa Kawasan** (area leader): +10% traffic until the rival recovers.
- **Rival actions** are scheduled and announced in neighbourhood news (the market
  panel and Persiapan) at least a day ahead: a discount campaign, a new signature dish,
  a temporary closure (renovation or supply), riding a festival or road closure, or
  adjusting price and marketing after the player's success, within bounded rules.
  Rivals never instantly and perfectly counter a player's move; the player answers
  with differentiation, not only price wars.

**Acceptance:** rival changes never cancel a player's strategy on the same day; every
rival action is visible a day before it lands.

### 11.2 Cities

Release cities **one at a time as real content** (unique guest mix, dishes, weather,
suppliers, events and challenges), never as map labels. Each brings a twist, regional
dishes and rivals. World art already exists for every location.

| City | Unlock | Twist | Regional dishes |
|---|---|---|---|
| Jakarta | start | office lunch peaks, high wages | (current 10) |
| Bandung | 3 Jakarta branches + Juragan Lv 12 | cool & rainy: hot dishes +20% demand, rain 2× | Batagor, Seblak |
| Yogyakarta | 2 Bandung branches + Lv 15 | students & tourists, low budgets, cheap wages | Gudeg, Bakmi Jawa |
| Surabaya | 2 Yogya branches + Lv 18 | port night shift: Larut traffic ×3 | Rawon, Rujak Cingur |
| Bali | 2 Surabaya branches + Lv 21 | tourist seasons, VIP share ×3, premium tier sells | Ayam Betutu, Sate Lilit |

Each location gets a specialty, a market profile (§7.5, §11.6) and rushes in `LOCAL` and
the rush schedule (today only Jakarta has them).

- **Kuasai Jakarta (Master Jakarta).** While other cities are gated, the near-term
  goal is framed as mastering Jakarta, not the whole archipelago: a milestone with its
  own reward (a trophy, a cosmetic set, and the first look at the next city's story)
  when every Jakarta location is open and profitable and the Jakarta Festival Kuliner
  is won. City previews say plainly that the city comes in a later update.
- **Which city first** is open (§16 Q14): the order above (Bandung first) follows the
  difficulty curve; the second audit suggests Yogyakarta first for its distinct food
  identity, students and tourism.

### 11.3 Managers and automation

A manager (office Lv 1) runs a branch on **policies the player sets**, reports
exceptions, and never makes opaque strategic choices:

| Policy | Options |
|---|---|
| Reorder | minimum and target stock per ingredient, preferred and emergency supplier, max spend per day (§9.1) |
| Safety stock | days of cover (0.5–3) |
| Menu priority | which dishes to keep on, the special, what to pause first when short |
| Shifts | a template (§6.4) |
| Prices | a band per dish (§5.4) |
| Marketing | a budget cap per week |
| Waste tolerance | how much leftover prep to accept |

Managers have competence (level) and a wage. A manager lifts a branch's offline
efficiency from 40% to `40% + 8% × managerLevel` (max 80%, §7.6) and runs Persiapan
automatically. Automation is the reward for mastering a branch, freeing attention for
the newest one. Late game, a **chain operations manager** applies policies across
branches with per-branch overrides.

### 11.4 Story and characters

Short, skippable beats (≤ 3 lines each, Indonesian and English) give every
pressure a face.

| Character | Role |
|---|---|
| **Bu Sari** | retired warung owner, mentor; introduces each new pressure (§3.2) |
| **Koh Hendra** | owner of the Warung Hendra chain; the rival in every city |
| **Darto** | ojek driver, the first regular; comic relief and hints |
| **Mbak Rina** | food blogger; the critic and influencer visits |
| **Pak Joko** | supplier (§9.1) |

**Chapters:** one per city, each with 3 story missions and a finale at the city's
Festival Kuliner. Koh Hendra escalates per chapter: Jakarta price war → Bandung
poaches your best chef → Yogyakarta race to open a contested location (first to
fund it wins) → Surabaya rumour campaign against your rating → Bali grand final.

### 11.5 Festival Kuliner (city cook-off)

**Rules.** Every 7 in-game days, each unlocked city holds a cook-off with a theme
(a taste axis or a dish category). The player enters one dish or variant and one
chef; it runs as a 4-entrant bracket against rival warung.

```
score = 40 × quality01 + 40 × (taste − 0.5) / 1.3 + 20 × chefSkill / 5 + noise(−5, +5)
quality01 = clamp((dishStars + chefSkillLevel × 0.5) / 7.5, 0, 1)
```

Rival entries score `rivalStrength × 100 + noise(−5, +5)`, with `rivalStrength`
0.45–0.85 by city and chapter.

*Example:* a 4★ dish, chef skill level 3 (quality01 = 0.733), taste 1.4, chef skill 4/5:
40 × 0.733 + 40 × 0.692 + 16 = **73.0** ± 5. Against a 0.65 rival (65 ± 5) it wins about
98% of the time; against a 0.75 rival (75 ± 5) about 32%. (Two ±5 noises differ by a
triangular −10..+10: ahead by g, P(win) = 1 − (10 − g)² / 200; behind by g,
P(win) = (10 − g)² / 200, for 0 ≤ g ≤ 10.)

**Rewards:** a trophy, money (1–3 days of profit by place) and city mastery
progress; 3 wins master a city (+5% traffic in every branch there, permanently).

**Acceptance:** a prepared entry (variant fitting the theme, rested top chef) wins
50–70% of first cook-offs in the sim; an unprepared one wins < 20%.

### 11.6 Opening a branch

**Branches are not clones.** Each location has a market profile: guest mix by phase
(§5.1), price tolerance and rent (§7.5), ingredient supply access, weather and
infrastructure risks (§4.8), rival landscape (§11.1), rush calendar (§4.6) and local
specialty demand. A tourist branch and a campus branch need different strategies.

**Expansion is a new obligation.** Opening a branch costs, and the open screen lists:

| Item | Paid |
|---|---|
| Lease deposit and fee | at opening |
| Renovation and equipment | at opening |
| Opening stock | at opening |
| Hiring and training | at opening |
| Launch marketing | first days |
| Cash reserve | kept aside: `BRANCH_RESERVE_DAYS` (5) days of its fixed costs |
| Management capacity | a manager or the player's attention |

The branch has its own day statement and cash reserve (§7.6); the chain view sums
them. A player can open too early and struggle; the recovery rules (§7.2) keep it a
manageable challenge, not a lost save.

**Acceptance:** a second branch adds both revenue and running costs; more branches
never mean proportionally more net profit by default (harness).

### 11.7 Central kitchen and logistics (Era 4)

After a chain milestone (3 profitable branches), the player can open a **dapur pusat**
that prepares sauces, marinades, broths or semi-finished food for the branches.

| Gains | Costs |
|---|---|
| lower unit cost, more consistent quality | building upkeep, logistics wages, fuel |
| bulk procurement, shared storage | transport time and delay; cold-chain needs |
| fewer prep hours in branches | spoilage in transit; one failure hits several branches |

Branches keep local backup stock. A delivery fleet, branch supply routes and regional
managers follow, each adding cost as well as saving it.

### 11.8 Brand standards vs local adaptation (Era 4)

Chain policies the player chooses: a standard menu and recipes or local additions;
shared or local suppliers; central or branch marketing; one price or local pricing.
Standardising raises control and brand consistency; adapting raises market fit. Both
are rewarded in different contexts (the harness checks that neither always wins).

---

## 12. Long game

### 12.1 Franchise prestige ("Waralaba")

- Available once the chain's **valuation** (sum of branch build costs + 50× daily
  profit) reaches Rp 5 M rb (5 billion).
- Selling resets branches, money, dishes and staff; keeps achievements, cosmetics,
  perk tree and **Bintang Juragan**: `floor(sqrt(valuation / 1e9))`.
- **Perk tree** (5 branches × 6 perks): Dapur (cooking), Layanan (patience, tips),
  Bisnis (costs, prices), Ekspansi (cheaper lots, start with lot 2), Otomasi
  (managers from start).
- Each run, rivals start `+0.1 rating × prestige count` (cap +0.6) so the challenge keeps up.

### 12.2 Mastery and collection

- **Mastery tracks** (each with its own perks and achievements; the player can
  specialise, but no track gates basic survival): **Kuliner** (recipe variants,
  quality, signature dishes), **Operasional** (fast, consistent kitchen and service),
  **Pengadaan** (supplier deals, low waste, reliable stock), **Pemasaran** (research,
  campaigns, loyalty, reach), **SDM** (staff training, morale, automation), **Ekspansi**
  (branch portfolio, central kitchen, regional strategy).
- **Goals beyond money** (achievements and Jalan Juragan steps): win a local food
  festival; become the favourite lunch spot of office workers; hold 4.7★ while serving
  high volume; a week with low waste; a signature dish from local ingredients; reliable
  supply through the rainy season; turn around a losing branch; a profitable branch with
  a compact menu; a city's culinary collection.
- Achievements (target 100+), including skill ones: "a 3★ shift with no walk-outs
  in a rush", "beat 5 rivals", "every dish 5★".
- Seasonal festivals on the real calendar (Ramadan/Lebaran, 17 Agustus, Tahun Baru)
  with themed dishes and cosmetics; past rewards return the next year. Seasonal content
  remixes existing mechanics and dishes; a new event is added only when it creates a
  distinct decision.

### 12.3 Difficulty modes

Chosen at a new game or prestige; can be lowered (not raised) mid-run with a clear
warning. Difficulty changes the **same rules through parameters**, never three separate
games.

| Mode | Patience | Costs | Event rate | Price volatility | Rivals | Automation | Reward mult |
|---|---|---|---|---|---|---|---|
| Santai | ×1.5 | ×0.7 | ×0.5 | ×0.5 | slower | earlier | ×0.8 |
| Normal | ×1.0 | ×1.0 | ×1.0 | ×1.0 | as tuned | as tuned | ×1.0 |
| Juragan | ×0.75 | ×1.2 | ×1.5 | ×1.5 | sharper | as tuned | ×1.3 (separate leaderboard) |

The starting mode (§7.1) is a separate choice: a home seller on Juragan difficulty is
allowed. Any board segments by difficulty (§12.7).

### 12.4 Offline

See §7.6: offline runs on net results at `OFFLINE_EFFICIENCY` (40%, up to 80% with a
manager), cap `2 h + 3 h × office level`, clamped at ≥ 0, no events, no walk-out
penalties, capped spoilage. Without a reorder rule a branch closes when its stock runs
out, and the welcome-back card says so.

### 12.5 Pacing targets (typical player)

| Stage | Rep | Play time | Profit/min | Key unlocks |
|---|---|---|---|---|
| Gerobak | 1–5 | 0–45 min | 0.03–0.5 jt | first branch, shift reports, staff basics |
| Warung | 6–10 | 45 min–4 h | 0.5–5 jt | lots 2–3, rating, contracts, hands-on actions |
| Rumah makan | 11–15 | 4–12 h | 5–50 jt | Jakarta branches 2–4, managers, stock |
| Waralaba | 16–20 | 12–40 h | 50 jt–1 M rb | Bandung, Yogyakarta, rivals |
| Juragan besar | 21–25 | 40–80 h | 1–20 M rb | Surabaya, Bali, first prestige |
| Prestige runs | — | 80 h + | — | perk tree, festivals, achievements |

**Pacing check:** the greedy pacing sim (scratch script used in the 2026-12-06
playtest; to be promoted to `tools/sim/pacing.ts`) must show ≥ 4 h to finish Jakarta
and ≥ 1 purchase that raises profit in every hour up to 40 h.

**After T1** the profit/min column is recomputed on net profit with the realistic start
(§7.1); until then it describes today's gross economy.

**Measured after T1g (harness, net, one Kemang branch, per real minute of play; 10 min
= 1 game day):** untouched stall ≈ Rp0; cautious play (best payback within 10 days)
≈ Rp10k; a payback optimiser ≈ Rp200k by day 30 (~5 h of play). That fits the Gerobak
and early Warung rows, but growth then levels off within one branch, and no bot opens a
second one yet (§14 T1-6). The pacing check moves into the harness (§12.10) instead of a
separate `tools/sim/pacing.ts`; redo this table when strategies 1, 3, 4, 5, 7 and 8 and
branch valuation exist.

### 12.6 Tuning knobs and safe ranges

Starting values are binding until changed in §15. Outside the safe range, the
named aspect breaks first.

| Knob | Start | Safe range | Affects |
|---|---|---|---|
| `DAY_LENGTH_SEC` | 600 | 360–900 | session rhythm; shorter = more reports, less planning |
| `BASE_ARRIVALS` | 6 | 4–10 | early pacing; low = slow start, high = early capacity crunch |
| rating factor slope | 0.25 | 0.15–0.35 | how much service quality pays; high = snowballing |
| variety per dish | 0.06 | 0.03–0.10 | value of unlocking dishes; must stay > 0 |
| rep demand per level | 0.04 | 0.02–0.06 | late-game demand growth vs capacity |
| office worker patience | 40 s | 30–60 s | lunch-peak difficulty; low = frustrating walk-outs |
| `INGREDIENT_SHARE` (interim until recipes, T1) | 0.42 (built) | 0.30–0.45 | COGS share; high = upgrades feel unprofitable |
| chef / server wage (per game day, Kemang) | Rp75,000 / Rp60,000 (built) | 60–200k | over-hiring penalty |
| comfortable guests per cook / server per day | 60 / 50 (built) | 40–110 | when overtime starts; low = small stalls can't break even |
| overtime per guest past comfort | Rp3,500 (built) | 2–6k | cost of under-staffing |
| rent per lot (1–4) / per seat | Rp50k / 130k / 250k / 500k; Rp5k (built) | ±50% | cost of size and expansion |
| utilities per stove / seat / guest | Rp15k / 2k / 500 (built) | ±50% | cost of size |
| upkeep per facility level | Rp4,500 (built) | 2–10k | cost of building up; it must not scale with a level's price (review fix) |
| guest budget tolerance / per star / standard power / elasticity | 1.35 / 0.15 / 0.5 / 2 (built, §5.4) | 1.2–1.6 / 0.1–0.25 / 0.3–0.7 / 1.5–3 | over-pricing penalty; a weaker link to the menu traps players until price tiers |
| reward era bands (Misi Mudah) | Rp4k / 6k / 20k / 60k / 200k (built) | within the §7.7 budget test | rewards vs running the warung |
| `GAME_DAYS_PER_REAL_DAY` (budget test) | 3 | 2–6 | how a real day's rewards are spread |
| sell-back share / rescue fee / rescue weeks | 50% / 10% / 4 (built) | 30–60% / 5–20% / 2–8 | cost of a bad week |
| dish price growth / level | 8% | 5–12% | affordability vs upgrade value |
| star price multiplier | 1.2 | 1.1–1.35 | 5★ payoff; high = prices exceed budgets |
| `SEMANGAT_MAX` / refill | 10 / 6 s | 6–15 / 4–10 s | active-play power; high = idle feels weak |
| event rolls per day | 1 | 0.5–2 | chaos; high = unfair, low = dull |
| prestige valuation threshold | 5 M rb | 2–10 M rb | first prestige time (~40–80 h target) |
| `FORECAST_ACCURACY` | 0.8 | 0.6–0.95 | planning trust; low = forecasts feel useless |
| `GOAL_STAKE` / `GOAL_REWARD` | 5% / 3× | 2–10% / 2–4× | shift-goal risk appetite |
| Lancar tiers | 5 / 10 / 20 | 3–8 / 8–15 / 15–30 | flow feeling; low = trivial, high = unreachable |
| `REGULAR_CHANCE` / `REGULAR_CAP` | 3% / 12 | 1–6% / 6–20 | how fast the warung feels known |
| word of mouth per heart | 0.5% (cap +30%) | 0.3–1% | value of loyalty |
| `QUIT_CHANCE` (morale < 25) | 8%/day | 3–15% | cost of neglecting staff |
| `LOAN_RATE_7` / `LOAN_RATE_14` | 6% / 10% | 3–12% / 6–18% | value of borrowing to expand early |
| menu slots | 3 + kitchen/2 | 3–8 | menu strategy; high = no real choice |
| R&D experiment cost | 60 RP | 30–120 RP | discovery pace |
| dilemma cards | 1 per 2 days | 1 per 1–4 days | decision load; high = nagging |
| league score cap | 30 points/day | 20–50 | fairness to short sessions |
| `CHALLENGE_CHANCE` Pagi/Siang/Sore/Malam/Larut | 0.5 / 0.9 / 0.6 / 0.9 / 0.7 | 0.2–1.0 each | how eventful each phase feels |
| `EVENT_CHANCE` per phase | 0.35 | 0.15–0.6 | surprise rate; high = chaotic |
| card answer window (then observe mode) | 15 s | 8–30 s | pressure to decide vs. fairness to idle players |
| `TARGET_FACTOR` by tier | 0.8 / 1.0 / 1.2 / 1.4 | ±0.1 each | challenge difficulty |
| `MONEY_MULT` by tier | 1 / 1.75 / 3 / 5 | keep Sedang EV > Mudah EV | risk premium |
| `STAKE_SHARE` (Sulit / Ekstrem) | 0.5 / 1.0 | 0.25–1.0 | cost of failing high tiers |
| `REWARD_MINUTES` per challenge | 1–6 (catalogue) | 0.5–10 | how much a challenge is worth vs. a normal minute |
| night lighting factor range | 0.8–1.2 | 0.7–1.3 | value of decorating for night |
| `ELECTRICITY_BASE` | 120 Rp/min | 50–300 | cost of night trading |
| Larut wage multiplier | 1.25 | 1.1–1.5 | whether staying open late pays |
| night tint alpha (Malam/Larut, multiply) | 0.52 / 0.62 | ≤ 0.65 | readability; deeper and sprites lose contrast |
| `SIM_HZ` / max catch-up steps | 60 / 12 | 30–60 / 6–15 | sim fidelity vs. CPU on slow devices |
| `SAT_TICK_SEC` | 5 s | 2–10 s | how fast satisfaction reacts |
| `EVENT_COOLDOWN_DAYS` | 1 | 0.5–3 | how soon an event type can return |
| starting capital (Tiny warung) | Rp30m (built: Rp10.5m cash after setup + Rp12m loan) | Rp20–35m | opening difficulty, room for mistakes |
| `RESERVE_WARN_DAYS` | 2 | 1–4 | how early cash warnings fire |
| `BRANCH_RESERVE_DAYS` | 5 | 3–7 | cost of expanding |
| `REWARD_CASH_SHARE` | 15% of a good branch's net | 5–25% | how much rewards matter vs running the warung |
| `OFFLINE_EFFICIENCY` | 0.4 (0.8 with a manager) | 0.2–0.8 | value of leaving vs playing |
| pasar / agen daily price swing | ±8% / ±3% | ±3–12% / ±1–5% | value of buying well vs fairness |
| `MAX_BATCHES` per ingredient | 6 | 3–10 | stock detail vs memory |
| burnout `FILL_PER_MIN` / `LOAD_START` | 40 / 0.6 | 20–60 / 0.5–0.75 | how long a kitchen can be pushed (§10.3.1) |
| `TIER_CROWD` | 1.0 / 1.4 / 1.9 | see §10.2.2 | how different the rush tiers feel |

### 12.7 Liga Juragan (weekly leagues)

Opt-in, online (Supabase). Players are grouped 30 per league by tier: Perunggu,
Perak, Emas, Berlian, Legenda. Weekly score = shift stars + 3 × trial stars, capped
at 30 points per day so a few good sessions compete with marathons. Top 7 move up,
bottom 5 move down one tier. Rewards: cosmetics and Bintang Juragan. Nothing bought
raises the score.

**Score integrity** (JUR-021, JUR-022): RLS only proves a row is the player's own,
not that the score is real. Until a server validates scores (deltas checked against
server-held checkpoints, rate limits, anomaly flags), every board is labelled
**casual** and stores `unverified_score`; competitive boards show only
`verified_score`, written by the server. The speed board measures from a defined
`level10AttemptStartedAt` (set when a new run starts), records once, and states its
rule on the board.

### 12.8 Tantangan (ascension)

After the first prestige, a run can start with modifiers, each adding Tantangan
points and Bintang:

| Modifier | Points | Bintang bonus |
|---|---|---|
| Tamu rewel: patience −20% | 2 | +10% |
| Pasar gila: market swings ×2 | 2 | +10% |
| Tanpa manajer | 3 | +20% |
| Saingan kejam: rivals +0.5 rating | 3 | +15% |
| Gaji tinggi: wages ×1.5 | 2 | +10% |
| Hujan terus: rain every other day | 1 | +5% |
| Sewa mahal: rent ×2 | 2 | +10% |
| Tangan terikat: no Turun Tangan actions | 3 | +20% |

Tantangan level = sum of chosen points (max 18 with this list; new modifiers raise
the cap). Each level has its own leaderboard.

### 12.9 Measuring engagement

Anonymous telemetry (opt-out in Settings) checks that the hooks work and finds
where players get stuck.

| Event | Fields |
|---|---|
| `session_start` / `session_end` | duration, stage |
| `shift_end` | stars, profit, walk-outs, streak max |
| `purchase` | kind, cost, stage |
| `event_resolved` | card, option, outcome |
| `regular_gained` / `regular_lost` | branch, reason |
| `recipe_discovered` | variant, attempts |
| `cookoff_result` | city, place, score |
| `prestige` | valuation, hours played |

| KPI | Target |
|---|---|
| Day-1 / Day-7 / Day-30 retention | ≥ 40% / ≥ 15% / ≥ 6% |
| Median session | 12–20 min |
| Sessions per day (active players) | 2–4 |
| Shifts graded 3★ | 30–50% |
| Walk-out rate | 5–12% |
| Players with no purchase for > 2 h of play | < 10% |

**Balancing metrics** (local debug metrics in single-player, anonymised telemetry
when opted in): sales, net profit, gross margin, COGS, waste; stock-out frequency and
length; forecast error; conversion by guest type and branch; campaign ROI; average
wait, walk-outs and review drivers; staff utilisation and fatigue; actions per session
and time in Persiapan, service and Laporan; time to each milestone. Telemetry is used to
find boring or unfair pacing, **never to push longer sessions**.

### 12.10 Economy harness

A deterministic headless simulator (`tools/sim/economy.ts`; it absorbs the pacing
script of §12.5 and the benchmarks of §0.1 F) runs thousands of game days per minute
with fixed seeds, from scripted saves: fresh start, first open warung, first lot,
fully built Kemang, several Jakarta branches, high lifetime profit.

**Strategies**, each a bot policy:

1. minimal upgrades, low prices;
2. rushes everything, no cost control;
3. conservative stock and staff;
4. aggressive marketing, premium menu;
5. expansion first;
6. one-branch optimiser;
7. heavy offline reliance;
8. careless and wasteful.

**Recorded per strategy:** cash over time, net profit per day, gross margin, branch
survival, stock-outs, spoilage, staff cost, satisfaction, time to each upgrade, cash
reserve, debt and recovery episodes.

**The economy is ready for release only if:**

- a player can tell why a branch is profitable or not;
- a branch can fail financially through poor choices, and recovery is possible;
- more branches don't automatically mean proportionally more net profit;
- raising a menu price doesn't always raise total profit;
- buying more staff isn't always optimal;
- marketing can lose money when timed badly;
- stock management creates decisions, not chores;
- offline earnings can't outpace active strategic play;
- daily rewards and missions are bonuses, not the main income;
- no single upgrade or multiplier makes all other choices irrelevant;
- the economy works without paid boosts;
- the early game is understandable and not grindy;
- mid- and late-game decisions still matter after the player has wealth;
- every positioning, supplier and campaign is the best choice somewhere, and none is
  the best everywhere.

Manual scenarios for the same goals are in Appendix B.

**As built (T1a–T1g; `src/game/tycoon/harness.ts`, `npm run sim:economy -- <days>`).**
Each game day is computed analytically, phase by phase through `ratePerMin` at that
phase's traffic (so bottlenecks and the guest budget apply), with `netModel` charging
the §7 costs; loan installments come off every seventh day. It leaves out rushes, tips,
missions, the daily gift and reviews (the rating stays at the 3.5 prior). Strategies
built: **2** (buy the cheapest thing), **3** (`cautious`: payback within 10 days, never
below the working-capital reserve), **6** (best payback within N days; 10, 30 and 90
are used in tests) and **7** (`runRealDays` with 0 played days: open once a real day,
collect offline, buy, close; with 3 played days it is the active comparison). Strategies
1, 4, 5 and 8 need price bands, marketing, branch valuation and waste. Branch valuation (a new branch earns nothing until it is
built out, so no bot opens one), and the scripted saves beyond "fresh start", the four
starting modes and a fully built Kemang are still to do. Unit tests use it for: the
untouched stall breaking even, a well-run warung's margin > 10%, reckless play losing,
every starting mode reaching profit within 4 weeks, a fully built warung staying
profitable, the rewards budget, and scenarios E-A, E-D, E-F, E-G and E-H
(`tests/unit/scenarios.test.ts`, `recovery.test.ts`).

---

## 13. Implementation tiers and status

Work is ordered **from the most important change to polish**. A tier's exit criteria
gate the next tier's *gameplay* work (fixes and tests may always go ahead). Inside a
tier, items are listed in build order; each is one playable, tested vertical slice.
Status uses §0.2 (shortened: **Done** = Existing / active with tests, **Partial** =
Existing / incomplete, **Gated**, **Proposed**, **In dev**).

**Why this order.** Both audits agree that the game mostly needs its current systems
made trustworthy and its money made real before more content: content built on an
untrustworthy economy multiplies the problems. So: trust (T0) → money that means
something (T1) → make it readable (T1u, added after T1 grew the UI) → the first complete
business day (T2) → depth (T3–T4) → growth (T5) → long game (T6) → presentation polish
(T7).

| Tier | Name | Player-facing promise | Exit criteria |
|---|---|---|---|
| T0 | Trust the build | it never hangs, loses progress or lies | soak, CI and honesty checks below |
| T1 | Money means something | revenue ≠ profit; a real start; rewards don't snowball | economy harness passes its T1 checks |
| T1u | Make it readable | at a glance: am I making money, and what do I do next | the §3.7 5-second test passes with new players |
| T2 | The business day (MVP) | plan → serve → react → learn, every day | the integrated milestone below is fun and understood |
| T3 | Operations depth | staff, kitchen and crises the player can read and handle | layouts and staffing produce distinct, visible outcomes |
| T4 | Market, menu and world | guests choose you for reasons; the world changes strategy | menu, price and positioning measurably change conversion |
| T5 | Growth and cities | branches are strategic, cities are real content | multi-branch play isn't repetitive; one new city ships |
| T6 | Long game and competition | mastery and seasons keep it fresh | prestige and leagues work with verified scores |
| T7 | Presentation and polish | the world looks and sounds alive | performance and accessibility budgets hold |

### History: steps 1–5 (2026-12-06)

| Step | What shipped | Status | Commit |
|---|---|---|---|
| 1 | events deduped with cooldown and real effect; versioned full saves; fixed-step sim; play time per second | Done | `6b0c890` |
| 2 | Misi Harian (5 a day, swap, all-done bonus, claimed cards leave), Jalan Juragan one step | Done (rewards and scope revised in T1) | `90e0e9a` |
| 3 | patience, walk-outs with order cleanup, reviews, Bayesian rating driving arrivals, rating chip; reload resume | Done | `1d6bf28` |
| 4 | rush challenges with tiers, stakes, door queue, bottleneck hint, compact card | Done | `7412d5c` |
| 5 | shared clock and calendar, phase traffic, Tutup and day summary, scheduled rushes, clock chip, calendar panel, night tint | Done | `2d908b1` |

All five are on `feat/gameplay-loop-steps-1-5` (PR #2), with 233 unit tests passing.

### T0 — Trust the build

Goal: the game starts, saves, measures and describes itself truthfully.

- [x] One state transition per tick; dynamic scaling removed (§0.1 B) — JUR-001, JUR-011, JUR-012 — **Done**
- [x] Saves keep every field; versioned migrations; round-trip test (§0.1 E) — JUR-002, JUR-020 — **Done**
- [x] Fixed-step sim, one time policy (§0.1 A) — JUR-017 — **Done**
- [x] Events deduped, cooldown, persisted expiry, effects through `branchParams(…, mods)` (§10.3) — JUR-007, JUR-009, JUR-010 — **Done**
- [x] Staff burnout v2: kitchen fatigue meter from real load, warnings at 70/90, rotate breaks, treat the team, honest banner (§10.3.1) — **Implemented / unverified** (`disasters.ts`, `staffCare.ts`, `tests/unit/disasters.test.ts`; save v6). Soak-tested in `tests/unit/soak.test.ts` — **Done** `446abbe`
- [x] **Startup never blocks on the cloud** (A2-001): load the local save and resume, start Phaser, then run auth and cloud sync in the background with a timeout and retry; a newer cloud save arrives with a "cloud save updated" notice — **Done** `89cf97d` (`tests/unit/cloudSync.test.ts`)
- [x] Weighted cook time in the analytic model (A2-008) — **Done** `635c0f7` (`tests/unit/economyWeights.test.ts`); the wider analytic-vs-sim gap (JUR-016) stays a T1a telemetry item
- [x] Customer lifecycle events and stat definitions (§0.1 D) — JUR-019 — **Done** `635c0f7`: the paid event names the dish; sales, the busiest game hour and `sell` missions count at payment, never at the order
- [x] Misi Harian scope: guest missions belong to the branch on screen, money and growth missions are chain-wide (A2-009, §8.3) — **Done** `635c0f7`
- [x] `applySignature()` keeps style changes and every table and stove, with a round-trip test, before Design is enabled (A2-006, A2-007) — **Done** `5caef0c`
- [x] Boards labelled casual; level-10 timer = play time when Lv 10 is first reached (save v7 `level10PlaySec`); `reconcile-idle` anti-cheat claims removed (JUR-021, JUR-022, A2-002, A2-003) — **Done** `663bb13`. Server verification stays T6
- [x] README rewritten (current architecture, Web Audio not Howler, playable cities stated plainly, honest Status section) (JUR-023, A2-010, A2-011) — **Done** `6dfed53`
- [x] Delete the 40-byte MP3 placeholders and the unused Howler dependency and chunk (JUR-025, A2-012) — **Done** `b67bd05`, `ae5e7a8`
- [x] Replace goal `menu_3` with `dish_star`; `decor_1` done by interior Lv 1 while Design is gated (JUR-024) — **Done** `5caef0c`
- [x] CI runs typecheck, lint, unit tests and the production build on every push to main and every PR (`.github/workflows/ci.yml`; lint cleaned from 33 errors to 0) — **Done** `b67bd05`. Playwright E2E in CI stays open (needs a browser install and a served build)
- [x] Startup console clean: 30 failed guest sprite-sheet loads removed (the sheets were never added) — **Done** `6036527`

**Exit check (2026-12-07):** 30-minute soak at rush traffic passes (`tests/unit/soak.test.ts`, watched failing against a planted repeat-burnout bug); startup reads only the device save, so an unreachable cloud can't delay it (the sync gives up after 8 s in the background); README matches the build; no console errors on a fresh load. CI green is confirmed on the PR run.

**Exit:** a fresh save runs 30 minutes with no repeated events, reverted fields or
console errors; startup with the cloud unreachable reaches the game in < 5 s; CI is
green; README and in-game city claims match the build.

### T1 — Money means something

Goal: the economy audit's P0 and P1 changes (§7). Costs first with current prices,
then the realistic start, then rewards (§7 interim rule).

- [x] **T1a Telemetry baseline**: day and branch metrics plus the scripted saves of
  §12.10 reproduce today's tight start and late snowball — **Done** `3a34430`
  (`src/game/tycoon/harness.ts`, `npm run sim:economy -- <days>`; strategies 2 and 6 so
  far). Baseline from a fresh save, before T1b: strategy 6 grosses Rp0.67M on day 1,
  Rp12.8M/day by day 3 and Rp17.8M/day by day 7, all of it kept; strategy 2 runs 4
  branches by day 21 at Rp3.6B/day. Rewards, tips and rushes are left out.
- [x] **T1b Ledger and running costs** at current prices: gross vs net, COGS by
  `INGREDIENT_SHARE`, wages per shift, weekly rent, utilities, waste, day settlement,
  the day statement in Keuangan and in the Tutup summary, branch statements (§7) — **Done**
  `37b8ba4` (`src/game/tycoon/ledger.ts`, save v8). As built at T1b (retuned in T1f and the review; today's values are in §7
  *As built*): COGS = 0.38 × the dish's
  menu price at its recipe level (before location, interior and reputation
  multipliers); per game day, wages Rp60k a chef and Rp45k a waiter, rent Rp80k / 130k /
  250k / 500k for lots 1–4, utilities Rp5k a facility level, all × the location's
  `mult`, plus cleaning Rp300 a guest; settled at 02:00 (Tutup). Wages, rent and utilities
  are charged for the share of the open day the branch was open and played. Rent is
  daily rather than weekly, and waste waits for stock (T2). The statement is in
  Statistik, Keuangan since U1 (today beside the last closed day, net by branch), the Tutup banner and a
  toast; the money chip shows estimated net per minute. Harness after T1b: day-1 net
  margin 29% (strategy 6) and 14% (strategy 2), then 82–95% from day 5, because recipe
  levels and the reputation bonus raise prices while costs stay flat. That is the T1d
  and T1f work.
- [x] **T1c Background and offline on net**, clamped ≥ 0, welcome-back statement (§7.6) — **Done**
  on `feat/gdd-t1c-offline`. Background branches went net in T1b. Offline:
  `offlineBranch()` in `ledger.ts` = max(0, efficiency × (sales − COGS − wages, rent,
  utilities and cleaning per minute)) over min(time away, cap), at normal traffic with no
  events. Efficiency and cap keep today's office rule (0.4 + 0.15 × office; 2 h + 3 h ×
  office) until managers exist. The welcome-back card lists each open branch (hours,
  efficiency, sales, ingredients and costs, net), and shows a losing warung at Rp0 with
  why. Example: the 2-chef, 2-waiter starter warung away 2 h nets Rp0.87M where the old
  formula paid Rp3.77M gross. The Night Shift item still doubles the total.
- [x] **T1d Brand rating vs Juragan level**: remove the reputation price bonus and level
  gift; level from net profit, stars and missions (§8.2) — **Done** on `feat/gdd-t1d-level`.
  As built: `juraganPoints` (save v9) from each closed day's net profit (a loss adds
  none), offline net, and claimed missions (`MISSIONS.points` 20 × tier 1 / 1.5 / 2.5);
  shift stars wait for T2. `REP_BASE` = 40 points, thresholds unrounded; old saves
  convert lifetime gross at 1:1,000 and never below their celebrated level. `incomeBonus`,
  `repBonus` and `levelUpGift` are removed. The level chip shows points to the next
  level. Harness, strategy 6: day-60 cash Rp575M (was Rp954M), late gross Rp13.4M/day
  (was Rp19M), margin 77% (was 83%). Recipe-level prices (§8.1, T1f) are what's left.
- [x] **T1e Rewards budget**: daily gift non-cash and no-reset; mission cash in fixed
  era bands; goals unlock options; rush rewards from net contribution; tips booked and
  capped (§7.7) — **Done** on `feat/gdd-t1e-rewards`. As built at T1e (re-banded in T1f; today's values are in
  §7.7 *As built*): era from what exists
  (`eraFor`: Lv ≤ 6 → 1, one branch → 2, 2+ branches → 3, 2+ cities → 4, Lv ≥ 20 → 5);
  `REWARDS.eraCash` Rp6k / 80k / 800k / 4M / 16M; a mission pays band × `moneyMult`
  (1 / 1.75 / 3) plus Juragan points, all-done +50%. Daily gift: era 1 week Rp5k, 10k, 15k,
  20k, 25k, 30k, 50k (× 1 / 5 / 50 / 250 / 1,000 by era), **locked when the week starts**
  and **following the calendar** (a missed day is skipped; player decisions, §15); day 7
  adds 50 points. Tips: chance 4% (VIP 10%), one bill, capped at 5% of the branch's day
  sales. Rush rewards: minutes of the branch's net profit per minute, not chain gross.
  Budget test (`harness.test.ts`): the most reward cash a real day can pay is ≤ 15% of a
  well-run warung's average net per game day in every era it reaches. Not yet: non-cash
  vouchers and goal unlocks (need stock, suppliers and the systems they unlock),
  good-business mission templates, and the paid boosts review (shop is off in production).
- [x] **T1f Realistic start and repricing**: Rp30m tiny warung, three ledgers, family
  loan, owner as the first cook, assets/working-capital warnings, starting modes,
  repriced facilities, hires, lots and unlocks (§7.1, §7.3) — **Done** on
  `feat/gdd-t1f-start` (PR #8), except two acceptance checks that need Tier 2 (below). Done: the tiny stall start (kitchen 1, dining 2 = 4 seats, the
  owner as the first cook, Rp10.5m cash; hiring a helper opens it); real prices
  (stove Rp1.5m, +seats Rp800k, tools Rp600k, interior Rp2m, lot 2/3/4 Rp15m/60m/200m,
  hire fee Rp250k/150k ×1.15, dish unlock Rp300k–8m, upgrades Rp40k–900k, branches ×2);
  recipe price +8%/level and ×1.2 per star (§8.1); running costs that grow with size
  (rent per seat, utilities per stove/seat/guest, overtime per role past 60 cooked / 50
  served guests a day, upkeep Rp4.5k a facility level a day); a first §5.4 guest budget
  (1.35 × the menu's average base price, × location × rating × (venue × stars)^0.5;
  arrivals × (budget/bill)^2); letting
  staff go. Harness: untouched stall ≈ break-even, cautious 13%, optimiser ~58% after the
  review fixes (31–37% before them came from the bug that priced premium menus out),
  reckless −52%. Also done: the family loan (Rp12m, Rp600k when Minggu's books close,
  two penalty-free delays, early repayment; save v11, older saves have none), the three
  ledgers in Statistik, Keuangan since U1 (Aset = equipment and lot cost, Kas against the working-capital
  reserve, Utang), and a ⚠ warning on any purchase that leaves cash under the reserve
  (two days of fixed costs plus the next installment). Starting modes are picked on the
  first-play sheet (`startModes.ts`): Jualan dari rumah (2 seats, home kitchen pays no
  lot-1 rent; Rp4m + Rp5m loan), Warung kecil (default; Rp10.5m + Rp12m), Rumah makan
  sewaan (2 stoves, 8 seats, tools, interior, 2 cooks; Rp15m + Rp30m), Warisan (already
  open, ~3★ reviews; Rp16m + Rp8m); each has a no-debt version (same business, Rp1.5m /
  2m / 3m / 8m and no loan). Every mode, with or without debt, reaches a profit within
  four game weeks in the harness, and the harness now pays loan installments. Waiting on
  Tier 2: the optimiser's margin (~58%) reaches the 8–18% band only with waste,
  packaging and fees, and price tiers with guest types; "the opening warung runs several
  days without free supplies" needs stock. Worn equipment for Warisan waits for
  equipment condition (§6.3).
- [x] **T1g Recovery**: reserve warnings, recovery options, Mode Pemulihan (§7.2) — **Done** on
  `feat/gdd-t1g-recovery` (`recovery.ts`, save v12). Mode Pemulihan starts when cash is
  below zero at a close and ends once cash covers a day of fixed costs; it locks building,
  land, hiring, recipes and new branches (letting staff go and selling stay open). Always
  available: sell a facility level for 50% of its price (the warung keeps a stove and a
  table, and every cook a stove), close a branch for now (no guests or wages; rent and
  upkeep continue), let staff go. In recovery, once per episode: a rescue loan of the
  deficit plus 2 days of fixed costs (rounded up to Rp100k), a 10% fee shown in full,
  repaid over 4 weeks with the family loan. The low-cash warning (cash under 2 days of
  fixed costs) and recovery show a pill under the money chip that opens a finance sheet:
  cash and days covered, the three biggest costs, up to three suggested moves (close a
  losing branch, let idle staff go, sell the dearest non-capacity equipment, the rescue
  loan) as buttons, and each branch's close/open switch. E-F passes in the harness test
  within 7 game days with the plan, and also without the rescue loan. Not yet: pausing
  marketing, a smaller menu, cheaper suppliers and supplier terms (their systems come
  later), shorter hours.
- [x] **T1h Explain the economy (core)**: "what limits my warung" line, before → after
  purchase cards, expense forecast, estimate vs actual (§3.6) — **Done** on
  `feat/gdd-t1h-explain` (`explain.ts`, `estimate.ts`). As built: a limiter line atop
  Bangun, Staf and Menu (missing, closed for now, price over the guests' budget,
  arrivals, seats, kitchen, service; numbers and one suggestion); every purchase card
  (facility, hire, recipe, lot) shows guests/day and the chain's profit/day before →
  after, plus the bottleneck if it moves (red when profit falls); Statistik (Keuangan since U1) forecasts the
  next 7 days' fixed costs and installments; each closed day keeps its full-day
  estimate (the setup at closing), shown beside the actual with a reason (part of the day,
  walk-outs, or a busier/quieter day or a setup changed mid-day). The day estimate moved
  out of the harness into `estimate.ts` and now charges branches like the ledger
  (closed-for-now: rent and upkeep; not yet open: nothing). Not yet: "why did a guest
  leave" per cause, the cost forecast per day, a guest-cost forecast, the four questions
  on a confirm dialog (they're on the card), and alert levels (§3.6).

**Exit:** the harness shows net margins in the §7 bands for strategies 3 and 6,
strategy 2 losing money, strategy 7 below active play, rewards under 15% of net, and no
strategy that keeps gaining cash without decisions. Scenarios E-A, E-D, E-F, E-G and
E-H (Appendix B) pass by hand.

**T1 exit status (2026-12-07, after T1a–T1h, price tiers and the exit run on `feat/t1-exit`):**

| Check | Status |
|---|---|
| Net margins in the §7 bands for strategies 3 and 6 | ✗ strategy 3 24%, strategy 6 ~65% with tuned price tiers. Needs waste, packaging and fees, and guest types (T2; §14 T1-2). The one check left open on purpose |
| Strategy 2 loses money | ✓ −52% |
| Strategy 7 below active play | ✓ in the harness: 14 real days of once-a-day offline collection end at Rp23.5m, playing 30 minutes a day as well ends at Rp28.1m; an hour away earns 0.4× an hour of play. See §14 T1-11 |
| Rewards under 15% of net | ✓ budget test (per game day, 3 game days per real day) |
| No strategy keeps gaining without decisions | ✓ untouched stall ≈ break-even |
| E-A early survival | ✓ by test: an untouched open stall stays above Rp0 for 14 days and pays both installments; strategy 3 never dips under Rp0 in 42 days and grows its cash, and short of cash it keeps the reserve where strategy 6 spends into it (at the default Rp10.5m start the two buy the same) |
| E-D overstaffing | ✓ by test: 3 extra waiters serve no more guests, cut the day's net, the limiter doesn't blame service, and the statement's wages line rises by exactly their pay |
| E-F expansion too early | ✓ by test: within 7 game days, also without the rescue loan |
| E-G offline | ✓ by test: 24 h away pays the same as the 2 h cap, a losing branch pays Rp0, and the welcome-back lines add up (net = sales − ingredients − costs) |
| E-H late-game snowball | ✓ by test: a fully built 5★ Kemang's fixed costs are > 8× the stall's and costs take > 20% of sales; no further purchase raises its profit and most lower it (a new branch adds nothing until it is built out), while the price tiers still move it by > 10% (+Rp3.8m/day) |

Scenarios run as automated tests (`tests/unit/scenarios.test.ts`) rather than by hand;
the by-hand pass joins the T2 playtest. **T1 is closed except for the margin band**, which
T2's cost lines and guest types own.

### T1u — Make it readable (§3.7)

Goal: Tier 1's honest economy, without the accounting feel. One money home, one number
per card, one unit (per day), the limit shown in the world. Before T2, because T2's new
panels (stock, suppliers, guest types) should be born in the simple pattern.

- [x] **U1** Keuangan panel from the cash chip: Laba hari ini, where it went, yesterday,
  this week, warnings and recovery; Statistik keeps fun stats only — **Done** on
  `feat/t1u-keuangan` (`src/ui/finance.ts`; §3.7 As built). The 5-second test with new
  players runs at the T1u exit, after U2–U5
- [x] **U2** Cash chip shows today's running laba ▲/▼; it replaces the cash alert pill — **Done** on
  `feat/t1u-cash-chip` (§3.7 As built; `tests/unit/recovery.test.ts` for the warning order)
- [x] **U3** Card diet: icon, name, level pips, one effect chip, price; details behind ⓘ;
  a "Saran" ribbon on the card that fixes today's limit — **Done** on `feat/t1u-card-diet`
  (§3.7 As built; `tests/unit/explain.test.ts`)
- [x] **U4** Menu card diet: emoji tier switch with one "paling untung" badge; one price — **Done** on
  `feat/t1u-card-diet` (§3.7 As built; `tests/unit/explain.test.ts`)
- [x] **U5** The limit as a short header chip and shown in the restaurant (glow on full
  tables, busy stove) — **Done** on `feat/t1u-card-diet` (§3.7 As built; the door queue stays
  the rush queue; `tests/unit/tycoon.test.ts`)
- [x] **U6** One alert queue, three levels, one toast at a time, merged repeats — **Done** on
  `feat/t1u-card-diet` (§3.7 As built; `tests/unit/alerts.test.ts`); one banner at a time
- [x] **U7** Five dock tabs (Bangun incl. Tanah, Staf, Menu, Peta, Misi); Hadiah and Toko
  in the top tools; ☰ for Peringkat, Statistik, Pengaturan; Desain hidden until released — **Done** on
  `feat/t1u-card-diet` (§3.7 As built)
- [x] **U8a** First-time coach marks, one per panel, and a short glossary — **Done** on
  `feat/t1u-card-diet` (§3.7 As built; `tests/unit/coach.test.ts`)
- [x] **U8b** One panel pattern for Keuangan, Kalender, Hadiah, Statistik, Peringkat, Pengaturan
  and Toko: fixed header, scrolling body, fixed footer action; tap outside closes every panel
  with a ✕ — **Done** on `feat/t1u-card-diet` (§3.7 As built; player request)
- [x] **U8c** The level chip opens a Level Juragan panel: progress, how to earn points, the
  next perks (§8.2.1) — **Done** on `feat/t1u-card-diet` (`tests/unit/progression.test.ts`; player request)

U9 (closing card, effect pops) was pulled forward and is done (§3.7 As built); U10 (mobile and accessibility) joins T7.

**Exit:** the §3.7 acceptance passes (4 of 5 new players read profit and the next
purchase in 5 minutes; one money number per card; one-line headers on a 375 px phone;
at most one toast and one banner).

### T2 — The business day (first integrated playable milestone)

Goal: one complete operating day where the player must plan, adapt and learn.

*Status audit (review 2026-12-08, §0.2).* The T2 commits so far are **pure logic
modules with unit tests**. Only the variety factor and the shift-report day stats
reach the running game; `suppliers.ts`, `weather.ts`, `campaigns.ts`, `costs.ts` and
`marketPanel.ts` are imported by nothing in `src`, and ingredient stock is never
consumed by the sim or saved. Under §0.2 those are **Implemented / unverified**, not
done, so they are `[~]` below with "logic only". The review fixed the bugs listed in
§15 (2026-12-08) and the type errors that broke `npm run build`.

- [~] Persiapan → Layanan → Laporan structure in the existing day (§4); shift report
  with the statement, menu report and shift stars; "Besok" preview (§3.1) — **Partial**:
  - [x] Phase system (§4): 5 phases with traffic, share-of-day, guest multipliers — **Done** commit `69baf45`
  - [x] Night formulas (§4): lightLevel 0–4, lightingFactor 0.8–1.2, nightAppeal, electricityCost — **Done** (2026-12-09): `branchParams` applies `nightAppealFactor` during Malam/Larut in the live sim, `estimate.ts`, and `tickBackground`; `recordOpenTime` tracks `nightSec` so `branchStatement` charges night electricity at close and `finance.ts` / `hud.ts` show it
  - [x] Shift stars (§4): 1 + [walkout ≤ 8%] + [satisfaction ≥ 75], rep points formula — **Done** commit `69baf45`;
    each paid guest's satisfaction and wait reach `DayStats` (review 2026-12-08); since phase 1
    the close adds `stars × served × 0.5` Juragan points and the closing card shows them
  - [x] Laporan on the closing card (§4, §3.1; `closedShift` in `hud.ts`) — **Done** (T2 phase 1, 2026-12-08):
    the day's shift stars with the reason for a missing star and the Juragan points they add,
    tomorrow's forecast for this branch ("Besok"), and *Lanjut* (open at 06:00 now) or
    *Istirahat* (the clock holds in the closed window until *Lanjut*; not saved). The
    closing card stays the one Laporan (§3.7: one card, not a second panel); the menu
    report and the cost lines join it with phases 4 and 6. Evidence `production/qa/evidence/t2-p1-*`
  - [~] Persiapan (§4): the closed window shows the forecast and *Lanjut*; its decisions
    (stock order, campaign, daily special) join the card with phases 3, 5 and 6 (superseded stubs
    `src/ui/prep-window.ts` / `shift-report.ts` and `marketPanel.ts` removed 2026-12-09)
  - [x] "Besok" preview (§3.1) — **Done** (phase 1): tomorrow's weather and its effect, with the stated accuracy
- [~] Guest types with budgets, patience, dish choice; variety raises demand (§5.1–§5.3) — **Partial**:
  - [x] All 9 guest type definitions (§5.1): budgets, patience, party size, tip chance, preferences — **Done** commit `69baf45`
  - [x] Dish affordability formula (§5.3): clamp(budget/price, 0, 1)² — **live since the retune** (2026-12-08) in `branchParams` (`economy.ts`)
  - [x] Dish quality formula (§5.3): 1 + 0.1×stars (chef skill 0 until §6.2) — **live since phase 7**
  - [x] Variety factor (§5.2): 1 + 0.06×(dishes−1), integrated into branchParams arrivals — **Done** commit `69baf45`
  - [x] Phase-driven guest mix (§5.1 table multipliers) — **live since phase 7** (2026-12-08): each
    guest in the sim is a type drawn from the phase's mix (the core four; *begadang* fill Larut),
    picks a dish by its type's weights (preference ×2 for its categories, the specialty for
    those who seek it, × quality from stars) and waits with its §5.1 seat patience relative to
    the phase's average. The estimates use the same mix (`BranchParams.guestMix`,
    `typeWeights`; `dishWeights` is now each dish's order share), phase by phase in `overDay`
  - [~] Guest-type-specific sim weighting — **types live** (above); a campaign's type shares apply
    (spanduk students and ojek ×1.3). The appeal breakdown and conversion stay T4 (§5.2).
  - [x] **Tips by type in analytical revenue (2026-12-09)**: background branches and offline
    earnings include tips weighted by guest mix (§5.1 tipChance × avgBill). Tests in
    `tests/unit/guest-tips.test.ts`.
  - Still owed: party sizes in seating capacity, tourists, VIPs and food enthusiasts (locked types)
- [x] Basic market panel: guest mix by phase and a simple rival comparison (§5.9) — **Done in
  phase 7** (2026-12-08): a Menu-panel row ("👥 Sekarang: …") and *Pasar*, each phase's guest
  types with their share, what they like and the dish they pick most on today's menu, the
  same mix the sim draws from. The rival comparison is left out until rivals exist (T4): a
  placeholder rival would mislead. Evidence `production/qa/evidence/t2-p7-*`
- [x] Menu slots and roles, one daily special, price tiers, pakets & musiman (§8.4, §5.4) — **Done**: each branch serves `3 + floor(kitchen/2)`
  dishes (3–6), chosen on the menu cards (*Di menu ✓* / *Masukkan ke menu*); an untouched
  branch serves its highest-priced unlocked dishes that fit (player decision); a newly
  unlocked dish joins a chosen menu with room; each empty slot cooks 4% faster. One
  *⭐ spesial* per branch (+20% choice, kept until changed). Each card shows one role
  (*Andalan*, *Pelengkap*, *Pencetak untung*, *Cepat saji*, *Penarik*, plus *Musiman* by
  season). *Paket* combos (`paketSlots = floor(menuSlots/2)`, 1–3 pairs of main + drink at
  −10% combo bill, 60% add-on drink chance, +5 satisfaction on classic Indonesian pairings).
  Per-dish takings feed the **menu report** (§8.4) and the *shrink-menu* recovery move
  (`recovery.ts`). Tests in `tests/unit/menu-board.test.ts`.
- [x] Ingredients & offline stock (§9, §7.6): all 10 dishes have recipes across 13
  ingredients (adding `kopi`, `susu`, `mie`, `ayam`, `daging`, `sayur`), batches, FEFO, storage
  capacity (base 15 batches, −20% spoilage/level), honest *Habis*, nightly orders, and offline
  stock consumption (`offlineBranch` deducts FEFO batches when tracked, caps servings by
  stock, returns `remainingStock`/`soldOut`, applied on claim via `applyOfflineStock`).
  Still owed for T4: substitute/emergency auto stock-out policies. Tests in
  `tests/unit/ingredients.test.ts` and `tests/unit/stock.test.ts`.
  - Commit `27c95b8`: 7 starter ingredients, batch system, FEFO, quality degradation
  - Commit `539069a`: consumption logic, availability checks, reorder calculation
  - Commit `3bec08a`: `BranchState.stock` / `stockOutPolicy` types and helpers, `isDishHabis()`
  - Review 2026-12-08: `consumeIngredients` no longer changes the caller's batches
- [x] Two suppliers (pasar, agen) plus emergency buy; manual order and the reorder
  assistant (§9, §9.1) — **Done in phase 3** (2026-12-08; logic from commit `58d642d`):
  each branch keeps an order plan (hemat / seimbang / aman × agen / pasar, saved;
  skipped nights reuse it) set in the *Pesanan bahan* dialog, opened from the Menu panel or
  the closing card, which shows each choice's cost and tomorrow's forecast in servings. In
  the closed window a change refunds and replaces tonight's order (§9 "before it's
  dispatched"). Agen: ×1.00, 06:00, always on time, orders raised to its Rp50k minimum.
  Pasar: ×0.85 with a seeded ±8% daily swing, ±0.05 quality, 1 in 10 late by half a phase
  (arrives 08:00). *Beli darurat* on a menu card when a dish has under 10 servings: 10
  servings at once at ×1.6. The forecast learns real demand: guests served plus those lost
  to *Habis*, weather taken out, half-weighted per day, as a floor under the analytic day
  (which errs low on purpose, §0.1 F). Evidence `production/qa/evidence/t2-p3-*`
  - 3 T2 suppliers: pasar (0.85×, ±8%, 90% reliable), agen (1.0×, 100% reliable), darurat (1.6×)
  - Purchase order system with delivery timing and reliability mechanics
  - Manual reorder assistant (forecast-based suggestions)
  - Review 2026-12-08: a late order arrives at the next check (it was stuck forever);
    `shouldDeliver` and `deliverOrder` return new orders instead of changing them; the
    reorder assistant uses usage per serving (§9 formula)
  - [x] **Agen bulk discount and pasar limited stock (2026-12-09)**: agen orders ≥Rp200k get
    0.92× pricing. Pasar has 10% chance per order to deliver only 50% (limited stock).
    Tests in `tests/unit/suppliers.test.ts`.
  - [x] **Storage capacity integration fix (2026-12-09)**: minimum order check moved after
    capacity trimming to prevent undersized orders.
  - [x] **T2 recovery moves (2026-12-09)**: *switch supplier* (`agen` -> `pasar`),
    *shrink-menu* (drop low-margin/excess dish when `menuOf > 1`), and *stop-campaign*
    (`pauseCampaign`) wired in `recovery.ts`, `finance.ts`, and `hud.ts`. Tests in
    `tests/unit/recovery.test.ts`.
- [x] Two campaigns (spanduk, promo medsos) with forecast, capacity warning and report (§7.4) — **Done in phase 5** (2026-12-08; data from commit `352dc19`)
  - *Promosi* dialog from the Menu panel: each campaign's effect, cost (× the location's
    band), forecast range of extra guests served (the analytic day with and without the
    boost, at the start day's weather and the warung's capacity) and a warning when over
    25% of its extra demand can't be served (queues, walk-outs). One campaign per branch.
  - spanduk: Rp150k a day, +15% arrivals; promo medsos: Rp300k, 2 days, +25%, 5% chance its
    first day goes viral (boost ×2, seeded); a promo repeated within 3 days works at 50%.
    Paid at launch and booked as *Promosi* on the start day's statement; launched in the
    closed window it starts tomorrow. Its boost is a named arrivals modifier in
    `branchMods`; it never runs offline (§0 opt-in risk).
  - Report on the closing card of its last day: extra guests credited (each day's guests ×
    the share the warung wouldn't have served without the boost) and their contribution
    less the cost, green or red. The Menu row shows what's running or 🔥 viral today.
  - **Done (2026-12-09)**: `pauseCampaign` added as T2 recovery move alongside guest-type targeting (`guestBoost`). Evidence `production/qa/evidence/t2-p5-*`
- [x] Weather states with seasonal rolls, forecast, counters, delivery slip, and backup power (§4.8) — **Done (2026-12-09)**:
  each branch's day rolls weather from `SEASON_WEATHER` (wet season includes `hujan_deras`,
  `badai`, `banjir`; dry season includes `gelombang_panas` and never rolls `banjir`) from the
  save's seed (`dayWeather`, `weatherOn`), and `weatherMods` in `state.ts` applies
  `calculateWeatherModifiers(weather, getWeatherCounters(b))` across sim, estimates,
  background, offline, `spoilStock`, and `deliverStock` (`deliverySlipChance` delays non-`agen`
  deliveries when unmitigated; `powerCutRisk` scales `cookSpeed × 0.85` unless mitigated by
  `backup_power`; `terraceUsable` gates outdoor terrace seats in `seatCounts` and `seatsFor`).
  Calendar panel shows `suggestCounters` counter tips when tomorrow forecasts severe weather.
  - [x] All 7 weather states & `SEASON_WEATHER` seasonal probabilities
  - [x] Weather modifiers & counters wired into `weatherMods`, `seatCounts`, `seatsFor`, `spoilStock`, `deliverStock`, and `cookSpeed`
  - [x] Forecast system (85% accurate) & `suggestCounters` counter hint in calendar
  - [x] Counter facilities (`awning`, `drainage`, `backup_power`, `cold_storage`) with icons/hues & tests in `tests/unit/weather.test.ts`
- [x] No dead upgrades (§6.1) — **Done**. All 12 facilities have per-level effects (e.g., kitchen +1 stove/level, dining +2 seats/level, tools cook speed + quality). Revisions kept current log curves where noted; all facilities move stats in the flow chart or shift report.
- [~] Packaging, payment fees, waste and permits as cost lines (§7 running-cost table), so well-run margins reach the 8–18% band — **lines live since phase 4**
  (2026-12-08), **band not reached**. QRIS fees (40% of guests pay by QRIS; Bank Indonesia
  MDR: 0 for a micro merchant, every bill being under Rp500,000, 0.7% above micro) and
  permits (Rp50k / 300k / 1m a month per branch by size, a game estimate) are charged once
  at the close, in the estimates and the 7-day forecast, shown in Keuangan and in the
  closing card's *Lainnya*; business size follows PP 7/2021 (micro ≤ Rp2bn a year,
  small ≤ Rp15bn) from the chain's day of sales × 336. Waste has been live since phase 2.
  Packaging stays 0 until takeaway or delivery orders exist (§5.1, §7.4). Offline time
  doesn't charge them yet. Measured (`bestPayback(30)`, net model): margin 70.1% before
  and after; the day-30 warung spends 21.5% on COGS, 4.3% on payroll and 4.2% on overhead
  against targets of 30–40%, 15–25% and 15–25%: closing the gap is the §7.1 retune (§15)
- [x] **Economy retune, structural (2026-12-08, player decision; interim targets)** — §6.1: venue
  upgrades no longer raise prices (interior and decor bring guests through §5.2 ambience;
  interior +4% patience a level, restroom +2 satisfaction a level, storage −20% spoilage a
  level); §5.1/§5.4: each guest type has its §5.1 budget × the location's purchasing power,
  weighs dishes by affordability (§5.3), and stays away past it by (budget / its bill)²; the
  T1 single budget that followed the menu is retired. Measured (net model): the starting
  stall with its helper keeps 11%; a payback-30 bot 42% from day 1 (Rp494k a day); a
  payback-90 bot 54% from day 15; buy-cheapest −2%; the mature warung 81% → 47% (Rp38.7m →
  16.7m a day), the E-H guard green. A lone warung levels off in its first days; growth is
  lots and branches, which the harness bots don't value yet (§14 T1-6). The 8–18% band needs
  §5.2 value fit and rivals (§11.1) and moves to T4
- [x] Recovery sheet: warn before closing the only open branch (§16 Q22) — **Done** on `feat/t1u-card-diet` (§14 T1-8)
- [x] *Pinjaman* menu: bank (*Kredit Usaha*) and online (*Pinjaman Online*) loans (§7.3.1 L1–L5) — **Done (2026-12-09)**:
  - L1: `GameState.loans: Loan[]` list (save v15 with migration from legacy `loan`); *Pinjaman* modal accessible from Keuangan (`Utang` chip & `Minggu ini`) and `☰`, showing all active/pending loans (`family`, `bank`, `online`, `rescue`) with individual *Lunasi* / *Batalkan*.
  - L2: *Pinjaman Online* (`ONLINE.amounts[era]`, 7 or 14 days, 3% upfront fee, 1%/day interest, instant cash payout, daily 02:00 repayment, carried overdue + 0.5%/day late fee capped at `interest + fees ≤ amount`, max 1 active, waives unbilled daily interest on early *Lunasi*).
  - L3: *Kredit Usaha* (bank checklist: ≥14 `openDays`, positive 7-day avg `recentNets`, no bank late mark within 14 days, `!recovery`, no active bank loan; limit `min(10 × avgNet7, BANK.cap[era])` floored to Rp100k; 25/50/75/100% × 4/8/12 weeks; `rate4w = 3% + steps`; next-morning 06:00 payout cancellable before dawn; weekly Minggu repayment with 14-day lock & +1% step-up on shortfall; waives remaining interest on *Lunasi*).
  - L4: `recoveryPlan` suggests `bank-loan` when eligible (low cash pre-recovery) else `rescue` (separate `"rescue"` row inside `loans`), and online lender shows red warning in recovery mode.
  - L5: `borrowToGrow` harness strategy and acceptance tests in `tests/unit/loan.test.ts`, `recovery.test.ts`, `save.test.ts`, `harness.test.ts`.
- [x] Lessons for each new T2 system (§3.3 later lessons) — **Done (2026-12-09)**: coach marks (`COACH_IDS`) for `weather`, `campaign`, `order`, and `report` wired with ID/EN copy across the build tab, campaigns modal, order plan modal, and menu report modal (`tests/unit/coach.test.ts`).

*Not in T2:* station routing, central kitchen, bank loans, supplier contracts, named
regulars, delivery, full inspections, new cities.

**Exit (the integrated milestone):** in one game day the player inspects demand and
picks a target type; picks a menu balancing appeal, margin, stock and kitchen
capacity; buys from two suppliers; sets a reorder or prep plan; runs a modest campaign;
plays through a changing phase with one weather modifier; responds to a shortage, queue
or bottleneck; reads sales, stock used, waste, satisfaction and net profit; and changes
tomorrow's plan because of it. Playtesters describe *why* their day made or lost money.

### T3 — Operations depth

- [ ] Staff 2.0: individuals, hiring pool, stamina, XP, traits, roles, training (§6.2) — **Proposed**
- [ ] Morale, shift templates, promotions (§6.4) — **Proposed**
- [ ] Cleanliness, equipment condition, maintenance, food safety, inspections (§6.3) — **Proposed**.
  Replaces the flat upkeep line (§7 as built) and gives the Warisan start its worn
  equipment (§7.1)
- [ ] Warung builder B0–B4: layout data and pathfinding, free placement of tables, stoves and counters, walls and rooms, more land, kitchen style and flow (§6.6) — **Proposed**
- [ ] Kitchen stations, work orders, service policy, batch prep (§6.5; stations are builder objects) — **Proposed**
- [ ] Challenge director and pressure budget (§10.0) — **Proposed**
- [ ] Full challenge card, observe mode, progress strip, Ekstrem tier, stamps (§10.2, §10.7) — **Partial** (rush version, step 4)
- [ ] Phase events with severity and handled rewards; catalogue (§10.3, §10.8) — **Partial** (burnout only)
- [ ] Semangat and Turun Tangan actions (§10.1) — **Proposed**
- [ ] Forecast and shift goals (§4.1); Lancar streak (§4.2) — **Proposed**
- [ ] Night rules, staying open late, closing duties (§4, §4.5) — **Proposed**. With
  per-branch opening hours this adds the recovery move *shorten hours (skip Larut)* (§7.2)

**Exit:** different kitchen layouts and staffing strategies give distinct, visible
outcomes in the sim; no two major crises overlap in a branch (director test); every
crisis has two viable responses.

### T4 — Market, menu and world

- [ ] All guest types incl. tourist, VIP, food enthusiast, late-night (§5.1) — **Proposed**
- [ ] Appeal breakdown and conversion; full market panel; positioning (§5.2, §5.9) — **Proposed**
- [ ] Rival profiles and scheduled rival actions; Koh Hendra (§11.1, §11.4) — **Proposed**
- [ ] Full marketing set incl. loyalty card, partnerships, event booth (§7.4) — **Proposed**
- [ ] Regulars, hearts, cohorts, loyalty; service recovery (§5.7, §5.8) — **Proposed**
- [ ] Rating sub-scores (§5.5) — **Proposed**
- [ ] Warung builder B5–B6: ambience tiles, themes and set bonuses, exterior and curb appeal (§6.6.5, §6.6.6) — **Proposed**
- [ ] Price bands and portions (§5.4) — **Proposed**
- [ ] Taste profiles and bumbu; paket; R&D and Buku Resep (§5.6, §8.4, §8.5) — **Proposed**
- [ ] Full weather, infrastructure, local event calendar incl. Ramadan and Lebaran (§4.8) — **Proposed**
- [ ] Contracts board; dilemma events (§10.4, §10.5) — **Proposed**
- [ ] More suppliers and contracts; reorder rules (§9.1) — **Proposed**
- [ ] Story beats for Jakarta (§11.4) — **Proposed**

**Exit:** changing menu, prices or positioning measurably changes conversion by type and
the player can say why; weather changes strategy but never causes unexplained,
unavoidable failure.

### T5 — Growth and cities

- [ ] Opening a branch as an obligation; branch market profiles; location economics (§11.6, §7.5) — **Proposed**
- [ ] Managers with policies; chain operations manager (§11.3) — **Proposed**
- [ ] Bank loans and credit score; rescue loan (§7.3) — **Superseded** by §7.3.1 *Pinjaman*, pulled forward (player request), build plan L1–L5
- [ ] Kuasai Jakarta milestone (§11.2) — **Proposed**
- [ ] Festival Kuliner (§11.5) — **Proposed**
- [ ] Release the next city as real content (dishes, guests, weather, suppliers, events,
  rushes, story chapter), then one at a time (§11.2) — **Gated** (`comingSoon`)
- [ ] Central kitchen and logistics; brand standards vs local adaptation (§11.7, §11.8) — **Proposed**
- [ ] Warung builder B7: templates, blueprints across branches, share codes (§6.6.11) — **Proposed**

**Exit:** running several branches is strategic without repetitive micromanagement; a
second branch can struggle and recover; the first new city plays differently from
Jakarta.

### T6 — Long game and competition

- [ ] Shift Trials and the daily challenge (§10.6) — **Proposed**
- [ ] Mastery tracks, achievements, collections, seasonal festivals (§12.2) — **Proposed**
- [ ] Difficulty modes (§12.3) — **Proposed**
- [ ] Franchise prestige and perk tree; Tantangan (§12.1, §12.8) — **Proposed**
- [ ] Server-verified scores, then Liga Juragan and the weekly board (§12.7, §0.1 G) — **Gated** (weekly tab "SOON")
- [ ] Telemetry and KPI dashboard (§12.9) — **Proposed**

**Exit:** prestige runs feel different; leagues accept only verified scores; seasonal
content returns without new one-off systems.

### T7 — Presentation and polish

- [ ] A living world by time of day (§4.7): 6a lights, 6b sound by phase, 6c street life
  by the clock, 6d the warung's day and the rush telegraph, 6e polish — **Proposed**
  (planned as step 6 before the merge; 6d's rush telegraph may move to T3 if rushes
  feel unannounced in playtests)
- [ ] Look and sound per phase; reduce-darkness setting; real ambience recordings or a
  decision to stay synthesised (§4.3, §16 Q13) — **Partial** (night tint, step 5)
- [ ] Warung builder B8–B9: utilities, construction time, upper floor and rooftop, seasonal sets, gallery (§6.6.8–§6.6.11) — **Proposed**
- [ ] Today's Design panel (styles and decor) retired into build mode once B1 ships; until then it stays gated (A2-005) — **Gated**
- [ ] Sound settings preview; audio smoke test (resume after a gesture, mute
  persistence, no audio device) — **Proposed**
- [ ] Mobile and accessibility pass: text overflow, focus and Escape in every panel,
  reduced motion, touch targets, browser back — **Partial** (HUD remake); §3.7 U10
- [x] Cause → effect moments: the closing card shows the day's money step by step; purchases pop
  their effect over the room they changed (§3.7 U9) — **Done** on `feat/t1u-card-diet`, ahead of T7
- [ ] Performance on a low-end phone: first location bake, return visits, branch
  switching within budget (Appendix B, Q-G) — **Proposed**
- [ ] Time speed-up (×2, ×4) outside rushes (§3.5) — **Proposed**

**Exit:** ≥ 55 fps on a mid-range phone at night with the city in view; first location
bake under the stated budget on a low-end phone; accessibility checks pass.

---

## 14. Known issues

From the 2026-12-06 playtest (P), the first code audit (JUR, §2.1) and the second
audit (A2, §2.2). Severity: P0 blocker, P1 high, P2 medium, P3 low. **Status:** Fixed
(verified in a commit), Open, Partial, Gated. *Resolved by* = the section whose rules
fix it; *Tier* = when (§13). An issue is closed only when its fix is verified (§0.2).

| ID | Sev | Issue | Where | Resolved by | Tier | Status |
|---|---|---|---|---|---|---|
| JUR-001 | P0 | `tickDifficulty()` commits from a stale snapshot every frame; events repeat per frame | `tycoon-store.ts`, `RestaurantScene.ts` | §0.1 A–B | T0 | Fixed `6b0c890` |
| JUR-002 | P0 | Save parser drops fields; no version migrations | `save.ts` | §0.1 E | T0 | Fixed `6b0c890` |
| JUR-003 | P1 | Session-goal rewards unreachable (goals regenerate before completion) | `sessionGoals.ts` | §8.3 lifecycle | T0 | Fixed `90e0e9a` (retired) |
| JUR-004 | P1 | Satisfaction maps level 5 to 0 stars | `satisfaction.ts` | §5.5 | T0 | Fixed `1d6bf28` (module replaced) |
| JUR-005 | P1 | Satisfaction uses a placeholder wait and crowding | `satisfaction.ts` | §5.5 | T0 | Fixed `1d6bf28` |
| JUR-006 | P1 | Background branches default to 100% satisfaction | `economy.ts` | §5.5 background | T1 | Partial (they keep their last rating) |
| JUR-007 | P1 | Disaster effects never reach the sim or income | `disasters.ts`, `economy.ts` | §0.1 C, §10.3 | T0 | Fixed `6b0c890` |
| JUR-008 | P2 | Health inspection rule mismatched its comment | `disasters.ts` | §6.3 inspections | T3 | Partial (old rule removed; returns with cleanliness) |
| JUR-009 | P1 | Health inspection re-created with no dedupe | `disasters.ts` | §10.3 no repeats | T0 | Fixed `6b0c890` |
| JUR-010 | P2 | Market competition could never trigger | `disasters.ts` | §10.3 | T0 | Fixed `6b0c890` (disabled until tracked) |
| JUR-011 | P1 | Dynamic-difficulty multipliers never applied | `dynamicScaling.ts` | removed; §12.3 | T0 | Fixed `6b0c890` (removed) |
| JUR-012 | P2 | Skill detection used lifetime earnings as a rate | `dynamicScaling.ts` | removed | T0 | Fixed `6b0c890` |
| JUR-013 | P2 | Session-goal time units mixed | `sessionGoals.ts` | retired | T0 | Fixed `90e0e9a` |
| JUR-014 | P2 | Rep estimate used a different curve | `sessionGoals.ts` | retired | T0 | Fixed `90e0e9a` |
| JUR-015 | P2 | Dish goal estimated the wrong upgrade cost | `sessionGoals.ts` | retired | T0 | Fixed `90e0e9a` |
| JUR-016 / A2-008 | P2 | Analytic throughput only approximates the sim; cook time averaged without the specialty weight | `economy.ts` `branchParams` | §0.1 C, F | T0 | A2-008 fixed `635c0f7`; JUR-016 → T1a |
| JUR-017 | P2 | Sim discarded frame time | `sim.ts` | §0.1 A | T0 | Fixed `6b0c890` |
| JUR-018 | P2 | No patience or abandonment in the sim | `sim.ts` | §5.5 | T0 | Fixed `1d6bf28` |
| JUR-019 | P2 | No shared definition of a completed customer | `sim.ts`, `state.ts` | §0.1 D | T0 | Fixed `635c0f7` |
| JUR-020 | P2 | Local save failures swallowed | `save.ts` | §0.1 E | T0 | Fixed `6b0c890` |
| JUR-021 / A2-002 | P1 | Leaderboard scores are client-submitted; RLS checks ownership only | `leaderboards.ts`, migrations | §0.1 G, §12.7 | T0 label, T6 verify | Labelled `663bb13`; verification T6 |
| A2-003 | P1/P2 | `reconcile-idle` Edge Function is a stub and not called | `supabase/functions/reconcile-idle` | §0.1 G | T0 | Fixed `663bb13` (claims removed; stub stays) |
| JUR-022 | P2 | Speed board times from save creation | `tycoon-store.ts`, `leaderboards.ts` | §12.7 | T0 | Fixed `663bb13` |
| JUR-023 / A2-004 / A2-010 | P2 | Four advertised cities are not released; marketing promises five | `data.ts`, README | §11.2 | T0 honesty, T5 release | README `6dfed53`; release T5 |
| A2-011 | P3 | README "scaffold vs not" section is stale (old scenes, audio stack, i18n, icons) | README | — | T0 | Fixed `6dfed53` |
| JUR-024 | P2 | `decor_1` waits on the gated Design feature; `menu_3` lowers income | `goals.ts` | §8.3 | T0 | Fixed `5caef0c` |
| A2-005 | P2 | Design / customisation gated off; the fixed lots and rooms make every warung identical | `FEATURES.design`, `layout.ts` | §6.6 warung builder | T3–T7 | Gated |
| A2-006 | P2 | `applySignature()` discards every style change | `design.ts` | §6.6.11 | T0 (before Design) | Fixed `5caef0c` |
| A2-007 | P2 | `applySignature()` restores only the first table and stove | `design.ts` | — | T0 (before Design) | Fixed `5caef0c` |
| A2-001 | P1 | Startup awaits Supabase auth and cloud hydration; no timeout | `main.ts` | §13 T0 | T0 | Fixed `89cf97d` |
| A2-009 | P2 | Missions use busiest-branch guests but chain-wide money | `missions.ts` | §8.3 scope | T0 | Fixed `635c0f7` |
| JUR-025 / A2-012 | P3 | 8 identical 40-byte MP3s, unreferenced; Howler dependency unused | `public/assets/audio/`, `package.json`, `vite.config.ts` | §4.3, §16 Q13 | T0 | Fixed `b67bd05`, `ae5e7a8` |
| A2-013 | P3 | Weekly leaderboard shown as "SOON" | `ui/leaderboard.ts` | §12.7 | T6 | Gated |
| A2-014 | P2 | The second audit couldn't run tests or the build | — | — | — | Fixed: CI added `b67bd05` and green on every PR since; 348 unit tests pass (2026-12-07) |
| P-1 | P1 | Content ends ~33 min in for an optimal player; then no purchase raises income | economy, `data.ts` | §5.2, §6.1, §7, §12.5 | T1–T2 | Partial: real prices and costs (T1f) slow the early game to game days, not minutes; one branch still levels off once arrivals cap (P-2) |
| P-2 | P1 | Arrival cap makes most upgrades dead | `economy.ts` | §5.2, §6.1 | T2 | Partial (rating raises arrivals) |
| P-3 | P1 | Unlocking a dish lowers income | `economy.ts`, `sim.ts` | §5.2 variety | T2 | Open: the guest budget now follows the menu (review fix `b257697`), but random dish choice still averages the bill |
| P-4 | P1 | Rush pop-ups have no goal, reward or consequence | `sim.ts`, `hud.ts` | §10.2.1 | T0 | Fixed `7412d5c` |
| P-5 | P2 | Comments cite `difficulty-curve.yaml` and a master GDD that don't exist | `src/game/tycoon/*.ts` | point to this doc | T0 | Fixed (2026-12-07 review: no source comment cites a missing doc) |
| P-6 | P2 | Character sprite sheets missing (`person_guest_*` load errors) | `render/peopleSheets.ts` | outside this doc | T7 | Partial: the 30 failing preloads removed `6036527`; the sheets themselves don't exist yet |
| P-7 | P1 | A rush at a full warung did nothing | `sim.ts` | §10.2.1 door queue | T0 | Fixed `7412d5c` |
| P-8 | P1 | Revenue is treated as profit; rewards and reputation scale with gross income | `state.ts`, `progression.ts`, `missions.ts` | §7, §8.2 | T1 | Fixed: ledger and running costs `37b8ba4`, offline net `6f5567c`, Juragan points `5738bde`, reward bands `4ae48ca` |
| P-9 | P2 | Starting capital Rp25,000 is implausible for the business shown | `data.ts` | §7.1 | T1 | Fixed `7a5b8b3`, `930b440` (starting modes) |
| P-10 | P2 | Staff burnout scales with head-count, hits idle kitchens, tells a full kitchen to hire, and offers no response but waiting | `disasters.ts`, `hud.ts` | §10.3.1 | T0 | Fixed `446abbe` (v2 meter) |
| T1-1 | P1 | A built-up warung lost money: upkeep was 0.4%/day of today's equipment prices (Rp13.8m/day for a full warung), and a fixed Rp13k guest budget drove ~95% of guests away from a menu with Rendang or Martabak | `ledger.ts`, `economy.ts` | §7 as built, §5.4 first version | T1 | Fixed `b257697` (review), regression test |
| T1-2 | P2 | Well-run margins sit ~58%, above the 8–18% band | economy | §7 cost lines, §5.4 price tiers | T2 | Open (~65% with price tiers tuned by the bot) |
| T1-3 | P2 | Recipe levels can't be undone and only raise prices, so a weaker guest-budget link would trap a warung; the budget fully follows the menu until price tiers exist | `economy.ts` | §5.4, §8.4 | T2 | Open (mitigated: full menu link; price tiers soften it but Murah ×0.8 can't undo up to ×7 from levels) |
| T1-4 | P3 | A day's wages and upkeep use the staff and equipment at 02:00, not over the day | `ledger.ts` | §7 accounting flow | T3 (shifts) | Open (not exploitable: re-hiring costs more than a day's wage) |
| T1-5 | P3 | The shop's starter and money-bag packs still scale with gross income; Night Shift also doubles offline Juragan points | `shop.ts`, `tycoon-store.ts` | §7.7 paid boosts | T1 review of boosts | Open (shop off in production) |
| T1-6 | P3 | The harness can't value opening a branch (it earns nothing until built out), so no bot expands | `harness.ts` | §12.10 | T1–T5 | Open |
| T1-7 | P3 | A reload's replayed seconds book sales without open time | `RestaurantScene.ts` resume | §7 | — | Open (negligible) |
| T1-8 | P3 | The finance sheet lets the player close their only open branch, which stops all income | `hud.ts` | §7.2, §16 Q22 | T2 | Fixed (2026-12-07): the first tap asks, saying income stops while rent and upkeep go on; "Ya, tutup" (red) closes, "Batal" keeps it open (`isLastOpen`, test) |
| T1-9 | P3 | Recovery moves that need other systems are missing: pause marketing, shrink the menu, cheaper supplier, supplier terms, shorter hours | — | §7.2 | T2–T3 | Open (listed in §13) |
| T1-10 | P3 | Between 02:00 and 06:00, guests finishing after closing land in the next day's running statement with overtime, as no open time is counted yet; it evens out by that day's close | `ledger.ts` `branchStatement` | §7 as built | T2 (shift report) | Open (display only) |
| T1-11 | P2 | Opening the game once a day collects the 2 h offline cap at 0.4 (≈ 4.8 game days of net, Rp955k/day for a small warung), more than a 30-minute session's 3 played days add; and since the clock doesn't run offline, an offline-only player never pays a loan installment | `ledger.ts` `offlineBranch`, §7.6 rule | §7.6, §7.3 | T2 (with stock: offline sells only what's stocked) | Open (playing still adds to offline, so strategy 7 ends poorer; decide whether the cap or efficiency should shrink, or installments accrue by real days) |

## 15. Decision log

| Date | Decision | Why |
|---|---|---|
| 2026-12-06 | Created this living GDD; Phase 0 → 7 build order | Playtest showed content ends at ~33 min with no failure states |
| 2026-12-06 | Income shown as profit; offline profit clamped ≥ 0 | Real trade-offs without punishing absence |
| 2026-12-06 | Variety raises demand instead of averaging the bill | Unlocking dishes must never lower income |
| 2026-12-06 | Disasters capped at one per branch, never offline | Challenge must stay readable and fair |
| 2026-12-06 | Remove dynamic difficulty; add player-chosen modes | Hidden difficulty changes feel unfair; players asked for "more demanding" by choice |
| 2026-12-06 | Shift stars give `0.5` rep points per guest per star (not 10) | 10 would out-earn profit by ~20× early |
| 2026-12-06 | v0.2: engagement architecture, challenge ramp, FTUE, return rhythm (§3.1–3.4) | Player asked for a game that challenges and hooks; each hook gets a stated limit |
| 2026-12-06 | v0.2: regulars, taste profiles, menu slots, R&D, suppliers, morale, loans, marketing, dilemmas, trials, story, cook-offs, leagues, ascension, telemetry | More decisions per minute and per week, each with a counter-play |
| 2026-12-06 | Mastery checks, not money, open each stage (§3.2) | Progress should prove skill; money alone made the game an idle wait |
| 2026-12-06 | League score capped at 30 points/day | Short sessions stay competitive; spending and marathons don't decide rank |
| 2026-12-06 | Build order grows to 9 phases (0–8) | New systems slotted by dependency |
| 2026-12-06 | v0.3: day/night cycle with five phases, week calendar, stay-open-late, closing duties (§4, §4.3–4.5) | Player asked for day and night with their own challenges |
| 2026-12-06 | Rush banners become challenge cards with goals, player-chosen tiers, rewards and stated risks (§10.2, §10.7) | Pop-ups "didn't mean anything" |
| 2026-12-06 | Events get severity and a handled reward (§10.3) | Every event and challenge has its own difficulty and reward |
| 2026-12-06 | Unanswered cards run in observe mode (Mudah, 50% reward, no risk) | Idle players see meaning without being punished |
| 2026-12-06 | v0.4: merged the deep code audit; Phase 0 becomes a 3-part stability pass that gates all later phases | Content built on unreliable systems multiplies the bugs |
| 2026-12-06 | Engineering contracts (§0.1): fixed-step sim, one transition per tick, one effective-params function, lifecycle events, versioned saves, calibrated estimates, verified boards | Each audit finding traced to a missing contract |
| 2026-12-06 | JUR-008: health inspection follows the cleanliness rule (§10.3), not facility levels | Restrooms only exist from lot 2; the old rule punished every new warung |
| 2026-12-06 | JUR-011/012: dynamic difficulty is deleted, not repaired | Hidden scaling is unfair and its inputs were wrong; modes are chosen (§12.3) |
| 2026-12-06 | JUR-003/013–015: session goals retired for Misi Harian with a persisted lifecycle | Fixing the generator would still leave a design players can't see |
| 2026-12-06 | JUR-021: all boards casual until server validation exists | RLS proves ownership, not honesty |
| 2026-12-06 | Misi Harian: 5 new missions every real day, claimed missions disappear, tutorial track shows one step (§8.3) | Player asked for daily missions and a clean mission menu |
| 2026-12-06 | Tier rewards tuned so Sedang has the best expected value for average players; Sulit/Ekstrem pay for skill | Getting better should be what unlocks big rewards |
| 2026-12-06 | Step 1: sim steps at 60 Hz, not 20 | 20 Hz made walking visibly choppy; 60 Hz costs little at current agent counts |
| 2026-12-06 | Step 1: staff burnout lasts 3 min, slows cooking to ×0.8, 0.5% chance per staff per minute, 10 min cooldown per branch | Long enough to notice and react to, short enough not to sink a session |
| 2026-12-06 | Step 1: health inspection and market competition switched off until their inputs exist | An event the player can't read or counter is noise |
| 2026-12-06 | Step 1: events change only live income; offline income and reward sizing ignore them | Events never run offline (§10.3) |
| 2026-12-06 | Step 2: Misi Harian pool starts with the 9 templates the game can measure today (serve, rush, VIP, earn, sell a dish, tips, tip money, upgrades, recipe levels) | Templates for systems not built yet (walk-outs, challenges, shift stars) join when those ship |
| 2026-12-06 | Step 2: targets = minutes of normal play at the current rate (Mudah 4, Sedang 10, Sulit 20); reward = 2 min of chain profit × tier multiplier | Keeps every set reachable in one session at any stage; harder tiers pay for skill (§10.7) |
| 2026-12-06 | Step 2: below 10 eligible templates, yesterday's may return, but only after every rested template is used | The no-repeat rule needs a pool of 10; until then variety comes first |
| 2026-12-06 | Step 2: mission rewards are money only; the all-done bonus is 50% of the day's mission money | Reputation is earned from lifetime money and Semangat doesn't exist yet |
| 2026-12-06 | Step 2: only sales, tips and purchases count; offline income and rewards never do | §8.3: progress counts play while the game is open |
| 2026-12-06 | Step 3: one guest type until §5.1 ships: seat→food patience 45 s (VIP 35 s), ±15% per guest | The office/ojek range (40–60 s) without needing guest types yet |
| 2026-12-06 | Step 3: the placeholder satisfaction price penalty is removed; rating changes arrivals instead (§5.2 `ratingFactor`) | One clear consequence the player can see: slow service → fewer guests |
| 2026-12-06 | Step 3: satisfaction uses only wait and dish stars; price tier, cleanliness and ambience terms join with their systems | Those inputs don't exist yet; their terms are 0 |
| 2026-12-06 | Reload resume: game state and the live restaurant are kept in sessionStorage on `pagehide`; within 60 s a reload restores them and plays up to 15 s of missed time | Player report: a refresh reset guests and lost up to 15 s of money (async save cut off by the reload) |
| 2026-12-06 | Rush challenges (§10.2.1) pulled forward as step 4, ahead of the day/night cycle | The rush banner is what players see now and it means nothing; tiers, stakes and walk-outs already exist to build it |
| 2026-12-06 | Rush fail rating loss is paid as one-star reviews (Sedang 1, Sulit 2) | The rating is an average of reviews; one 1★ in a window of 50 moves it by about the −0.05 of §10.7 |
| 2026-12-06 | Step 4: rush targets count the seat-to-payment lag; a rush challenge resolves the moment N is met, with no overachieve bonus | Sim calibration (Sedang went from 1% to 90%); an instant win is clearer than waiting out the rush for a small bonus |
| 2026-12-06 | Step 4: the door queue runs only during rushes; outside them a guest with no seat still walks past | Keeps the change to where it is judged; the always-on queue of §5.5 comes with guest types |
| 2026-12-06 | Time and calendar (§4.6): one shared clock, 28-day months, Indonesian seasons; the clock runs only while playing | Player asked for a time and calendar system; a shared clock makes the week plannable, and not running offline means no missed weekend nights |
| 2026-12-06 | Rushes are scheduled by phase and weekday instead of a 150–240 s timer; four first-version rushes are added from §10.8 | Malam Minggu on a Tuesday made the calendar meaningless |
| 2026-12-06 | Step 5: the day/night tint is drawn in the Phaser scene as a multiply layer (night alpha 0.52–0.62), not a DOM overlay | A CSS overlay didn't reliably composite over the WebGL canvas; multiply is gentler than §4.3's plain alphas, so night runs deeper |
| 2026-12-06 | Step 5: no progress bar on the clock chip; on phones the level shows as its pill alone | Player asked to remove the bar; three pills in one phone row left the warung name a stub |
| 2026-12-06 | §4.7 plan: lighting, sound and street life by time of day become step 6, ahead of the full challenge card | Player asked for world ambience, lighting and activity; the clock exists but the world doesn't react to it |
| 2026-12-06 | Street life is driven by the clock and the rush schedule, never the reverse; it fills the street 30 game minutes before a planned rush | Ambience should carry meaning: a watching player sees a rush coming |
| 2026-12-06 | Warung interior light strength follows `lightLevel` | Makes the night appeal factor (§4) visible, so decorating has a visible payoff |
| 2026-12-07 | v0.5: merged *Juragan — Complete Master GDD* into this document instead of keeping two GDDs | One source of truth (CLAUDE.md); the master's systems fold into the matching sections, its audit into §2.2 and §14 |
| 2026-12-07 | §7 is the binding financial specification (adopting the master's Part III precedence) | Money touches every system; one authority avoids contradictory rules |
| 2026-12-07 | Build order becomes implementation tiers T0–T7, most important first (§13); the 9 phases are retired | Both audits rank trust and a real economy above new content |
| 2026-12-07 | New tier T1u "Make it readable" (§3.7) before T2: one money home, one number per card, per-day units, the limit shown in the world, five dock tabs, calm alerts | Player request: T1 added a lot of honest numbers; it must still feel like a simple game, and T2's panels should be born in the simple pattern |
| 2026-12-07 | Price tiers are per branch, not per chain; built before the rest of T2 (Q24) | Each location has its own guests' budget; measured, tiers give control and a trade-off but raise optimised margins (58% → 65%) and don't make a tighter budget link safe, so margins stay a T2 cost-lines job |
| 2026-12-07 | GDD v0.6: every section touched by T0–T1g gets an "As built" note next to its design (design text kept), T1g's missing recovery moves are placed in T2–T3, and new issues T1-1…T1-9 join §14 | Keep the doc the source of truth: what is designed, what is built and what is still owed are visible in one place |
| 2026-12-07 | Review fixes: upkeep is per facility level, not 0.4% a day of equipment cost; the guest budget follows the menu's own base prices instead of a fixed Rp13k | A fully built warung paid Rp13.8m a day in upkeep and lost ~95% of guests once it sold Rendang or Martabak; a weaker link to the menu leaves warungs with high recipe levels (which can't be undone) losing money until price tiers exist (T2). Optimised margins return to ~58%, which waits on T2 |
| 2026-12-07 | T1f: running costs grow with size, and a first version of §5.4 (a guest budget per branch; arrivals fall above it) ships now instead of in T2; the start keeps Rp10.5m with a warning, not a lock; staff can be let go; §3.3's guided build becomes "hire your first helper" because §7.1 (money authority) starts with an equipped stall | Player decisions: margins were 57–72% with real prices because bills grew far faster than costs; size-based costs alone left them at 51–66%, so guests must react to price |
| 2026-12-07 | Daily gift: the week's amounts lock when it starts, and the week follows the calendar, so a missed day's gift is skipped (this replaces "advances only on claim" in §7.7) | Player request: what the calendar shows must be what it pays, and the week should run by date |
| 2026-12-07 | T1b interim costs: COGS from the dish's price at its recipe level; running costs prorated by open time played; rent charged daily; cash may go negative until T1g | Upgraded recipes use better ingredients; a player setting up or loading mid-day shouldn't pay for hours that never ran; a daily charge reads more simply than a weekly one in a 10-minute day |
| 2026-12-07 | T0 closed on `feat/gdd-t0-trust`: boards stay client-submitted but are labelled casual (verification T6); the speed board uses play time; Playwright stays out of CI for now | Honest labels now beat a server rewrite; E2E in CI needs a browser and served build |
| 2026-12-07 | The living world (§4.7, planned as step 6) moves to T7; its rush telegraph may move up to T3 | Presentation comes after the economy and the business day; the telegraph has gameplay value |
| 2026-12-07 | Net profit replaces "profit per minute at 35–55% margin"; targets are the master's bands (8–18% early) with an owner's draw line | Real margins make money valuable; the owner's draw keeps the statement honest |
| 2026-12-07 | Costs are added first at current prices (`INGREDIENT_SHARE` interim), then the start and prices are repriced, then rewards | Changing everything at once hides which change fixed or broke the economy |
| 2026-12-07 | Start becomes a Rp30m tiny rented warung (savings + family loan) with assets, working capital and debt shown; starting modes; no-debt option | Rp25,000 is implausible; the premise changes with the number |
| 2026-12-07 | Offline stays clamped ≥ 0 by default (guardrail kept); efficiency applies to net; a realistic offline option may allow bounded losses later | Resolves the master's "bounded loss" with our "offline never loses" guardrail |
| 2026-12-07 | Reputation splits into brand rating (guests only) and Juragan level (net profit, stars, missions); no price bonus, no level-up cash | Wealth must not buy price power (economy audit) |
| 2026-12-07 | Guest budgets scale with location purchasing power, not the player's level | Same reason as above |
| 2026-12-07 | Rewards are budgeted (≤ 15% of a good branch's net): daily gift non-cash and never resets; mission cash in fixed era bands; goals unlock options | Income-scaled rewards were part of the snowball |
| 2026-12-07 | The G multiplicative arrivals model stays for volume; the master's appeal score becomes the per-type conversion layer and its explanation | Keeps the implemented, calibrated rating factor and adds "why guests choose you" |
| 2026-12-07 | Guest types merged: Ojek & komuter, Office, Student, Family, Tourist, VIP, Pecinta kuliner, Begadang, Pesan antar | Both lists, without duplicates |
| 2026-12-07 | Suppliers merged to six (pasar, agen, premium, darurat, langsung, koperasi); daily price swings bounded (±2–5%, pasar ±8%) instead of ±25% | The master's fairness rule: no unbounded volatility; buying low stays a small skill |
| 2026-12-07 | Second-audit IDs imported as A2-001…A2-014 | Its JUR-001… numbers collide with the first audit's |
| 2026-12-07 | Burnout v2: a kitchen fatigue meter fed by real kitchen load replaces the per-staff random roll; rotate breaks and treat the team added (§10.3.1) | Player report: burnout hit an idle full-staffed kitchen, told a full kitchen to hire, and could only be waited out |
| 2026-12-07 | Rush tiers v2: each tier is a different rush (crowd ×1.0/1.4/1.9 of the rush, groups, patience, special guests, tactical tools, next-day buzz) (§10.2.2) | Player asked for tiers that change the mechanics, not only the numbers |
| 2026-12-07 | Warung builder (§6.6): parcels per location, drawn walls and rooms recognised by contents, free placement of every table, stove and counter, kitchen styles, ambience themes, exterior; layout drives pathfinding and throughput | Player asked for fully customisable restaurants; fixed lots made every warung identical |
| 2026-12-07 | Builder order B0 → B9 by importance: data and pathfinding, placement, rooms, land, kitchen flow, then ambience, exterior, blueprints, utilities, upper floor | Function before looks; each step stands on the one before |
| 2026-12-07 | Builder core (B0–B4) sits in T3 just before kitchen stations, which become builder objects | Stations and the builder share the same objects and pathfinding; building them apart would mean doing it twice |
| 2026-12-07 | Facility levels become object unlocks; capacity comes from placed objects; old saves convert to an equal layout at no cost | One source of truth for capacity; no player loses what they built |
| 2026-12-07 | U1: Keuangan opens from the cash and holds every money view; the statement table, balance sheet and forecast leave Statistik; Rincian is closed by default | One money home; tables only for those who ask (§3.7) |
| 2026-12-07 | T1 exit run as automated scenario tests (E-A, E-D, E-G, E-H; E-F already) with harness strategies 3 and 7; T1 closes except the margin band, owned by T2 | Tests repeat every push; the by-hand pass joins the T2 playtest |
| 2026-12-07 | v0.8 doc review: the GDD follows the build where text had drifted (§0.1 C names `branchParams`, autosave 15 s, §2 baseline through U1 and save v13, money views in Keuangan since U1, §13 T1b/T1e numbers point to §7's current values, P-5 closed, test count). Open: §0's `tuning/*.ts` modules and §0.1 E's `writeTycoon()` result type don't match the code yet | One source of truth: stale numbers in §13 contradicted §7 and the code |
| 2026-12-07 | U2: the cash chip shows today's running laba with ▲/▼ instead of the per-minute rate, takes over the cash alert pill (red for recovery and low cash, amber for a closed branch, a ⚠ badge so colour isn't the only signal) and pulses gold on rewards and the day's close | §3.7: one money number per screen, in one unit (per day); one warning place instead of a chip plus a pill |
| 2026-12-07 | U3: a purchase card's one chip is guests/day when the purchase adds guests, else profit/day, else "tidak menambah tamu"; the Saran ribbon goes to the one purchase that adds the most guests to the branch on screen, cheaper first, whether or not it is affordable | Player go-ahead on the chip rule; guests are what the limiter talks about, so "fixes today's limit" reads as "adds the most guests"; showing it before it's affordable gives the player something to save for |
| 2026-12-07 | U4: the "paling untung" badge goes to the tier with the highest chain profit per day; the current tier keeps it on a tie, and no badge when all tiers are equal; the tiers' profit line moves behind ⓘ | The badge should never ask for a change that gains nothing; three rupiah numbers on a card broke the one-number rule (§3.7) |
| 2026-12-07 | U5: the header chip opens the Saran card's tab; the restaurant glows full tables (seats limit) and stoves in use (kitchen limit) from the live sim, while the limit itself comes from the day estimate | The chip and the world should point at the same fix as the ribbon; glowing only what is actually full right now keeps the sign honest at quiet hours |
| 2026-12-07 | U6: one toast at a time from one queue; identical alerts merge as ×N; problems first; 3 may wait; warnings and criticals keep the homes they already have (cash chip, Saran and limit chips, banners) | Toasts could stack four deep over the restaurant; the warning and critical places were built in U2–U5, so U6 only had to calm the toasts. Banner stacking is left for the challenge director (§10.0, T3), which owns "one crisis at a time" |
| 2026-12-07 | U7: Tanah folds into Bangun (each lot heads its own section); Hadiah and Toko go to the round tools by the cash instead of beside the profile; ☰ holds Peringkat, Statistik, Pengaturan | Player decision on Tanah; the tools row already exists on every layout, so rewards move out of the dock without a new top-left slot |
| 2026-12-07 | U8 splits: U8a coach marks and glossary (still to do), U8b one panel pattern for the seven dialogs, with tap-outside to close; a world tap closes the side panel but a drag doesn't | Player request: headers scrolled away with the content and panels closed only by ✕; a drag is how the camera pans, so it must not close anything |
| 2026-12-07 | U8c: the level chip opens Level Juragan (progress, how to earn points, the next perks) instead of the profile editor, which moves to its footer; only perks the build has are listed; the era levels become named tuning (`ERA_LEVELS`) | Player request; progression screens that show the amount left, the sources and the next rewards make a level something to plan for; listing planned unlocks (VIP, terrace…) before they exist would be a promise the build can't keep |
| 2026-12-07 | U8a: one tip per panel (six), one at a time, remembered per device rather than in the save; Panduan in the ☰ menu holds the glossary and the replay | Tips are a device preference, not progress: keeping them out of the save avoids a migration and lets a second device show them again |
| 2026-12-07 | U9 pulled forward from T7: the closing card shows the day's money as lines that play in once, and purchases pop their effect as a pill over the room they changed | Player request; it completes the readable economy of T1u by showing cause and effect where they happen |
| 2026-12-07 | One banner at a time: rush, then event, then the closed card; the others wait | T1u's exit asks for at most one toast and one banner; the rush can't wait, a burnout event can sit out a 40-second rush. The challenge director (§10.0) still owns keeping crises apart |
| 2026-12-07 | Closing the last open branch asks first (Q22): a second tap after a warning that income stops while rent and upkeep continue | Player decision; forbidding it would remove a real recovery move, closing silently hid that all income stops |
| 2026-12-07 | §7.3.1 *Pinjaman*: a bank (cheap, slow, requirements, limit 10 days of net profit, weekly) and an online lender (instant, costly, daily, late fees capped at the amount lent), as a menu with options; pulled forward from T5 on player request, ahead of the T1u exit | Player request; modelled on KUR and OJK-regulated online lending so the choice is real, with the full cost and worst case shown first (§0 opt-in risk) |
| 2026-12-08 | T2 review: a T2 module counts as done only once the game calls it (§0.2); the logic-only systems move to `[~]` and §13 gets the real cost-lines commit (`5a9cfdf`) | Most "Done" T2 items were imported by nothing in `src`, one cited a commit that doesn't exist, and the type errors they added broke `npm run build` |
| 2026-12-08 | A late supplier order is late once and arrives at the next check; supplier and stock rules return new objects instead of changing their inputs (§0.1 B) | A late pasar order never arrived; mutating rules would corrupt store state once wired |
| 2026-12-08 | The weather forecast uses two independent rolls, and a wrong forecast picks from the other weathers by frequency | One shared roll meant a wrong forecast was always rain or worse, never clear, and could name the actual weather |
| 2026-12-08 | The campaign capacity warning compares base plus extra guests with the serving rate, and the forecast is shown as a range (§7.4) | Comparing the extra guests alone with the full capacity almost never warned |
| 2026-12-08 | Reorder suggestions follow §9: forecast servings per dish × usage per serving × safety factor | The first version ordered one unit per serving of every ingredient (110 kg of rice for 100 plates) |
| 2026-12-08 | Each paid guest's satisfaction and wait reach `DayStats` | Without them the shift report's satisfaction star could never be earned |
| 2026-12-08 | T2 phase 1: weather is derived from the save's seed, the branch and the day (no save field); a T2 day rolls cerah / berawan / hujan ringan with season weights (hujan 0.3 / 0.3 / 0.4, kemarau 0.55 / 0.3 / 0.15); severe weather waits for its counters | Deterministic across reloads and devices with nothing to migrate; §4.8 asks two viable responses for severe weather, which T2 doesn't have yet |
| 2026-12-08 | Weather acts through `branchMods` (events × weather) wherever event mods were used, offline included at today's weather; iced drinks = es teh and kopi susu; light rain no longer cuts drinks (data 0.8 → 1.0, §4.8 names no such effect) | §0.1 C/H: one modifier path, named and shown; offline must not beat play on a rainy day (§0.1 F) |
| 2026-12-08 | The Laporan is the existing closing card (stars, *Besok*, *Lanjut* / *Istirahat*), not a new panel; *Istirahat* holds the clock only while closed and is not saved | §3.7 one card per moment; a stopping point that costs nothing and can't freeze a service |
| 2026-12-08 | The close adds shift-star points (`stars × served × 0.5`, §4) | Already in §4's formulas; it rewards service quality, not only profit |
| 2026-12-08 | T2 phase 2: stock is taken when a guest orders (§0.1 D), not when they pay; a walk-out's dish is still used | §0.1 D's table names `orderPlaced`; the food was cooked |
| 2026-12-08 | Cash leaves when stock is bought; the day's Bahan line books what was used (no second cash charge) and spoilage as *Bahan basi*; tonight's order shows under Laba, not in it | Accrual books: profit follows what was sold, cash follows what was bought; the card says both |
| 2026-12-08 | Until Persiapan has controls, each open branch auto-orders the reorder assistant's *seimbang* amount (×1.15 of tomorrow's forecast) from the agen every night; an untracked branch starts at its first close (no starter grant) | §0 "No chores": stock without a default order would mean daily manual buying; starting at a close needs no migration |
| 2026-12-08 | A recipe dish's cost scales with its level like its price (basics paid at purchase, the level's extra at the sale) | Keeps §15's T1b rule that better recipes cost more; a flat recipe cost raised mature margins |
| 2026-12-08 | Phase 2 economy check (`bestPayback(30)`, net model): margin day 7 65.5% → 67.0%, day 15+ 69.1% → 70.1% | Recipe costs of the two starter dishes sit below the 42% interim share; still far above the 8–18% band, which phase 4's cost lines own |
| 2026-12-08 | T2 phase 3: the order plan is per branch and saved; changing it in the closed window replaces tonight's undelivered order at once; by day it's for tonight | §4 "if skipped, last settings carry over"; §9 "change an order before it's dispatched" |
| 2026-12-08 | The order forecast's floor is the branch's real demand (guests served + lost to *Habis*, weather divided out, `DEMAND_MEMORY` 0.5); days played under half, or with no guests, aren't learned from | Live play sold ~25% above the analytic day, so the default plan sold out daily; the analytic day must stay low for offline pay (§0.1 F) but must not size stock |
| 2026-12-08 | Agen orders under Rp50,000 are raised to the minimum; eggs are ordered whole; a late pasar order arrives at 08:00 | §9.1 terms; "late by half a phase" = half of Pagi |
| 2026-12-08 | Storage capacity is not built yet: §9 turns the `storage` facility (today +8% price per level, lot 2) into pantry/fridge/freezer capacity, which changes what players already bought | Needs the player's decision before it ships |
| 2026-12-08 | T2 phase 4: QRIS fees and permits follow real rules and business size (micro pays no QRIS fee; permits a small monthly estimate), never a percentage of sales as a lever | §7 "no flat universal tax", "payment fees are real"; the old `costs.ts` (flat Rp200 per QRIS bill, permits cheaper for a worse rating) is replaced and its unused `calculateDailyCosts` deleted |
| 2026-12-08 | The cost lines can't reach the 8–18% band: a well-run day-30 warung keeps 70.1% (COGS 21.5%, payroll 4.3%, overhead 4.2%). Sales per staff member grow with recipe levels, stars and *Mahal* while wages, rent and ingredient amounts stay flat. Closing it is the §7.1 retune of prices and running costs, measured with the harness after the systems that move demand are in (phases 5–7) | §7 "costs are added first and measured; prices are retuned only afterwards"; retuning before guest types change demand would be done twice |
| 2026-12-08 | T2 phase 5: campaigns raise arrivals (a named modifier) until guest types exist; a viral promo doubles its boost for its first day; spanduk renewals aren't repeats | §7.4's per-type shares need phase 7; "×2 for 1 day" read as the boost doubling, the cautious reading |
| 2026-12-08 | A campaign's report credits only the guests its boost brought at the warung's real capacity (analytic day with vs without the boost), not boost × guests | §7.4 "demand beyond capacity turns into queues, not free money"; a full warung's campaign must show a loss |
| 2026-12-08 | Measured on the live stall: spanduk forecasts +9–13 guests for Rp150k, below its cost; promo medsos +30–63 for Rp300k | §7.4 allows a losing campaign; whether spanduk should pay at a stall is part of the §7.1 retune |
| 2026-12-08 | T2 phase 6: an untouched branch's menu is its highest-priced unlocked dishes that fit its slots | Player decision: what a player would pick; late-game income rises (harness day 15+: sales Rp4.18m → 6.47m a day, margin 70.1% → 68.1%, day-60 cash Rp145m → 209m) and the E-H margin guard (costs > 20% of a mature warung's sales; now 19.3%) stays red until the retune |
| 2026-12-08 | §5.2's example ("10 dishes → ×1.54") conflicts with §8.4's 3–6 slots; slots win, so variety tops out at ×1.30 | §8.4 is the specific T2 rule; §16 should settle whether variety counts slots or the unlocked catalogue |
| 2026-12-08 | Menu groups use the usual menu-engineering rule: popular at ≥ 70% of an even share of servings, profitable at ≥ the day's average contribution per serving | §8.4 names the four groups without thresholds |
| 2026-12-08 | Known: the closing card is rebuilt when a late guest pays after 02:00, so a tap on its buttons in that moment can miss | Found in browser checks; rebuilding the card in place is a polish task |
| 2026-12-08 | T2 phase 7: guest types choose by preference × quality; per-type affordability waits for the retune, where type budgets and prices are set together; the calibrated branch budget stays the one price check | Player decision after measuring four rules on a small and a mature warung: budgets relative to the branch budget left price-sensitive types ~Rp6–7k (Es Teh 70% of orders, a small warung at break-even); §5.1's absolute budgets with the branch budget priced out 49% of a mature warung's guests (Rp40m → 15m a day); replacing the branch budget removed the arrivals brake (Rp76m); deferring kept both near their phase-6 level (small Rp166k kept, mature Rp38.7m) |
| 2026-12-08 | A preferred category counts ×2 (`PREFERENCE_BONUS`); dish categories in `DISH_CATEGORY`; Larut is all *begadang* (§5.1) though §4's table lists ojek ×2 there | §5.1 says types shift probabilities; §5.1 is the specific rule for who comes at night |
| 2026-12-08 | Phase 7 economy (`bestPayback(30)`): day 7 sales Rp4.25m → 2.91m (margin 67.9% → 63.7%); day 15+ unchanged (Rp6.44m, 68.1%) | Early types lean to the cheap drink and the specialty; the retune owns it |
| 2026-12-08 | Retune (player decision): structural fix with interim targets. Venues stop raising prices (§6.1); guest types get fixed §5.1 budgets × location with per-type affordability and a per-type §5.4 price brake; the menu-following budget (T1f, §5.4 first version) is retired | The snowball came from guest budgets that followed the menu and venue price multipliers (§7.0), not from flat costs; the band itself needs value fit and rivals (T4), and heavier costs would have sunk the untouched stall |
| 2026-12-08 | Interim T2 targets (harness, net): untouched stall ≈ break-even, stall + helper ≈ 11%, payback bots 35–54%, reckless play loses, mature warung under 60% kept; 8–18% stays the T4 target | Measured after the retune; records what T2 can reach |
| 2026-12-08 | Tests restated in the retune: E-H "buying more lowers profit" → "nothing pays back within 30 days at the top" (opening a branch adds a little at a years-long payback); E-H tier tuning > 10% → > 5%; §5.4 "a price increase doesn't always raise profit" is shown on a dish past every type's budget (families keep paying a rise below Rp70k); fixtures for the limiter, offline loss and variety moved to menus guests can afford | Same intent, under fixed budgets; documented so they aren't read as loosened |
| 2026-12-08 | Known after the retune: existing late-game saves earn far less (mature Rp38.7m → 16.7m a day); a lone warung stops growing early | Accepted with the decision; branch valuation in the harness (§14 T1-6) and T4's market systems are the follow-ups |
| 2026-12-09 | Code review fixes: `tickBackground` skips `tutup`; night `electricity` tracks `nightSec` so it settles at 02:00 and `nightAppealFactor` applies across sim, estimates, and background; facility blurbs in `tycoon.ts` match the retune; closing card updates summary/stars in place; save parser preserves `nightSec`, `electricity`, and `Loan` fields; half-built loan stubs and superseded unused files (`prep-window.ts`, `shift-report.ts`, `marketPanel.ts`, legacy JSON i18n) removed | Review caught background earnings during *Istirahat*, lost night electricity at 02:00 settlement, false facility blurbs after the retune, dropped closing-card taps on late payouts, and unexercised save fields |
| 2026-12-09 | Fix T0–T2 baseline before continuing T2: wire `getWeatherCounters` + `calculateWeatherModifiers` into `weatherMods`, `seatCounts`, `seatsFor`, and `spoilStock`; add missing counter icons/hues; fix `hud.ts` / `tycoon.ts` / `finance.ts` compile/logic bugs in coach targets, i18n parts, and rescue-loan modal | Typecheck, 3 unit tests, weather-counter wiring, and recovery loan modal trigger were broken on HEAD + working tree |
| 2026-12-09 | Complete remaining T2 tasks & §7.3.1 *Pinjaman* (L1–L5): enable `SEASON_WEATHER`, `powerCutRisk` (`cookSpeed × 0.85`), `deliverySlipChance` (non-`agen`), and calendar `suggestCounters` hints; add `supplier`, `shrink-menu`, `stop-campaign` recovery moves; add coach marks `order` & `report`; add remaining 8 dish recipes + 6 ingredients (13 total, ~42% COGS ratio), `musiman` dish role, `MenuPaket` combos (−10% bill, 60% add-on drink, +5 satisfaction on classics), and offline FEFO stock consumption (`remainingStock` applied on claim); implement §7.3.1 *Pinjaman* with save v15 `loans[]` migration, *Pinjaman Online*, *Kredit Usaha*, separate `"rescue"` rows, *Pinjaman* UI from Keuangan/`☰`, and `borrowToGrow` harness checks | Remaining T2 systems and pulled-forward §7.3.1 loan system approved by user after baseline verification |

**Section approvals:** none recorded (§4–§12 are draft). T0, T1 and U1 were built from
these drafts on the player's requests (see the entries above), without a section-by-section
approval.

## 16. Open questions

1. Day length: 10 real minutes, or shorter (6 min) for mobile sessions?
2. Should the shift report pop up after every day, or only on request after the first few days?
3. ~~Stock: optional depth or core?~~ Answered by the merge: core from T2, small (5–7
   ingredients) and forgiving, automated by reorder rules later (§9).
4. New regional dishes need icons (`src/ui/icons.ts`) and in-world food art: in scope for each city phase?
5. Leagues and the daily challenge need an online backend (Supabase tables, anti-cheat on scores): build them, or keep them local first?
6. Story scope: who writes the dialogue beats, and should they be voiced (audio) or text only?
7. ~~Loans: keep or drop?~~ Answered: a small family loan in the default start (with a
   no-debt option), bank loans later in T5 (§7.3).
8. How many R&D variants for launch: 40 as drafted, or fewer to start?
9. Day length: does a 70-minute in-game week feel right, or should a day be shorter so weekends come round faster?
10. Should the day/night cycle follow the player's real clock (night when it's night for them) instead of the in-game clock?
11. Larut (stay open late): opt-in as drafted, or on by default once unlocked?
12. ~~Leaderboards: stay casual or validate first?~~ Built as casual and labelled (T0,
    `663bb13`); server validation stays a T6 item.
13. ~~Audio: real recordings or the synthesised soundscape?~~ The unused MP3s and Howler
    were deleted (T0); the synthesised soundscape is what ships. Real recordings remain
    a T7 option.
14. Which city ships first: Bandung (difficulty order, §11.2) or Yogyakarta (the second
    audit's pick for its food identity, students and tourism)?
15. ~~Default starting mode?~~ Built: Warung kecil with the family loan is the default;
    each mode has a no-debt checkbox on the first-play sheet (T1f).
16. ~~Side street or main street?~~ Built as the side street ("Kios sewaan di gang Kemang")
    with the Rp10.5m + Rp12m plan; moving to the main street is not modelled yet.
17. Payment channels: model QRIS and cash shares per location now (fees mostly 0% for
    micro merchants), or keep payment fees at 0 until the delivery channel ships?
18. Should time speed-up (×2, ×4) exist at all, given the clock is the calendar's pace?
19. Builder timing: keep the builder core in T3 (after the economy and the business day), or pull B0–B2 earlier because customisation is a headline feature?
20. Builder realism: should utilities (§6.6.8) and construction time (§6.6.9) be on by default, or only in Normal/Juragan difficulty?
21. Should a parcel's shape and size differ per location as drafted (deep ruko in Gambir, heritage ruko in Kota Tua), or be the same everywhere for fairness?
22. ~~Closing the only open branch: allow silently, warn first, or forbid?~~ Warn first
    (player decision, 2026-12-07): a second tap after saying income stops while rent and
    upkeep go on.
23. The rewards budget assumes 3 game days per real day (§7.7). Should Vercel Web
    Analytics (or the telemetry of §12.9) measure real sessions before the bands are
    retuned?
24. ~~Pull price tiers forward?~~ Built right after T1h. They give price control but, as
    measured, don't bring margins into the band or make a tighter budget link safe; that
    stays with T2's cost lines and guest types.
25. ~~U2: today's running *laba* or the live per-minute rate on the cash chip?~~ Today's
    laba (player go-ahead, 2026-12-07). The rate was not moved into Keuangan; add it there
    only if players miss it.
26. ~~U7: does Tanah fold into Bangun, or stay its own tab?~~ Folded into Bangun (player
    decision, 2026-12-07): each lot's purchase heads its section.

---

27. *Pinjaman* (§7.3.1) numbers: bank 3% per 4 weeks and online 1% a day with a 3%
    fee are feel-first guesses for compressed time; confirm before L2/L3, and re-tune with
    the L5 harness.
28. Should the online lender's late fees and carried payments feed a visible credit
    record that the bank reads, or stay separate (as now designed: only bank lateness
    counts)?

## Appendix A. Technical direction

**New pure modules** under `src/game/tycoon/` as their tiers arrive (one owner per
concern, each independently testable; no module per tiny formula): `finance.ts`
(ledger, statements, cash flow, recovery, T1), `customers.ts` (guest types, appeal,
conversion, T2), `ingredients.ts` + `inventory.ts` (catalogue, batches, FEFO, waste,
reorder, T2), `suppliers.ts` (offers, orders, delivery, reliability, contracts, T2),
`marketing.ts` (campaigns, reach, reports, T2), `weather.ts` (state and effects, T2),
`kitchen.ts` + `recipes.ts` (stations, routes, work orders, policies, prep, T3),
`staffing.ts` (people, shifts, fatigue, training, T3), `director.ts` (pressure budget,
T3), `market.ts` (profiles, rivals, research, T4), `loyalty.ts` (regulars and cohorts,
T4).

**Illustrative types** (align with `GameState`, `BranchState`, save versioning):

```ts
export type GuestTypeId = "ojek" | "office" | "student" | "family" | "tourist"
  | "vip" | "enthusiast" | "latenight" | "delivery";
export interface IngredientDef { id: string; category: string; unit: "kg" | "g" | "l" | "pcs" | "pack";
  basePrice: number; shelfLifeDays: number; storage: "dry" | "chilled" | "frozen"; volatility: number }
export interface IngredientBatch { ingredientId: string; quantity: number; quality: number;
  receivedDay: number; expiresDay: number; storage: "dry" | "chilled" | "frozen"; unitCost: number }
export interface RecipeLine { ingredientId: string; perServing: number; optional?: boolean; substitutes?: string[] }
export interface SupplierOffer { supplierId: string; ingredientId: string; unitPrice: number;
  qualityRange: [number, number]; leadTimeHours: number; reliability: number; minOrder: number }
export interface DayStatement { day: number; branch: string; grossSales: number; discounts: number;
  cogs: number; packaging: number; fees: number; tips: number; wages: number; rent: number;
  utilities: number; cleaning: number; maintenance: number; marketing: number; waste: number; net: number }
```

**Simulation boundaries.** The live branch stays a deterministic fixed-step sim
(§0.1 A) and consumes batches per fulfilled order. Background branches use an hourly or
daily aggregate with the same recipes and demand rules, reconciled at a fixed interval.
Offline is a conservative aggregate with capped spoilage (§7.6, §9), never an unbounded
replay. Every random draw uses the injected seeded RNG.

**Save migration.** Each new persisted system increments `TYCOON_SAVE_VERSION`,
provides defaults, keeps older saves readable when its data is absent, and adds a
migration test for every prior version (§0.1 E). Never assume a fresh save.

**Performance and memory.** Compact batch arrays (merged, capped per ingredient);
cohorts instead of persistent agents for most returning guests; management panels
update on state changes or a low-frequency tick, never every frame; mind mobile memory
and battery.

## Appendix B. QA and playtest plan

**Build and flow checks** (Q-A … Q-G; run on desktop and a real mid-range phone,
record the commit, date and results in §13):

| Test | Steps | Pass when |
|---|---|---|
| Q-A Fresh onboarding | clear site data; load with no Supabase env; name the warung, try an invalid name and no owner choice; reload; switch ID → EN and reload | no endless splash, no repeated profile prompt, no missing strings |
| Q-B Open the first warung | from a fresh save, open the warung and watch 5 game minutes | no stuck guest, chef or waiter; money and statement change sensibly; no seat stays taken; no double payment |
| Q-C Bottleneck and upgrade value | record each stage's capacity; change one facility or staff level at a time; watch 2–3 min; unlock a long dish and the local specialty | observed served matches the estimate within the documented tolerance; the bottleneck change is explainable |
| Q-D Rush challenge | play a morning, lunch and evening; take Mudah, Sedang, Sulit and no pick on separate rushes | risk and reward are clear; no rush is impossible at its estimate; the stake comes back only on a win; nothing sticks after the rush |
| Q-E Expansion and background income | buy lots 2–4 on a test save; open a second branch; switch back and forth; close and reopen | no cross-branch leakage; correct active branch; no double offline payout; consistent branch statements |
| Q-F Save, resume and cloud failure | reload during service; corrupt the local save in a throwaway profile; sync to the cloud; start with the network slow or offline | the local game starts on its own; cloud errors are non-fatal; save conflicts are explicit; no silent rollback |
| Q-G Mobile performance and use | cold start, first location bake, return visit, branch switching; touch targets, scrolling, rotation, back button; text overflow in cards; mute and volume after the first gesture | no repeated long stalls, no critical clipping, stable touch, sound controls predictable |

**Economy scenarios** (E-A … E-H; by hand on a build with T1, and as harness
strategies, §12.10):

| Scenario | Do | Expect |
|---|---|---|
| E-A Early survival | start the default mode, pick a menu, play several game days | ingredients, wages and bills are affordable while learning |
| E-B Price trap | raise prices hard | price-sensitive types stop buying; higher price doesn't guarantee higher profit |
| E-C Supplier shortage | use a cheap unreliable supplier in a busy period | emergency buy, pausing a dish or a substitute rescues the day |
| E-D Overstaffing | hire more than needed | payroll cuts profit and the statement shows why |
| E-E Marketing overspend | run a campaign while the kitchen is at capacity | queues and walk-outs, not free profit |
| E-F Expansion too early | open a second branch with a thin reserve | a manageable financial challenge; recovery within 7 game days |
| E-G Offline | leave for the maximum offline time | stock, payroll and overhead handled consistently; the card explains the net result |
| E-H Late-game snowball | a mature branch with high dish levels and rating | costs scale with operations; investment decisions still matter |

**Coverage gaps to close** (each a T0–T1 item): a full `applySignature()` round-trip
test; a server test that leaderboard scores can't be spoofed; a test that
reconciliation validates a save independently; a startup test with stalled auth and
cloud; a browser audio smoke test; a long-run economy simulation; an analytic-vs-live
test with specialty-weighted menus; a first-bake performance budget on a low-end phone.
