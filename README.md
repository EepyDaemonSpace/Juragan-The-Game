# Juragan

> Dari warung ke waralaba. (Formerly *Warung Mimpi*.)

> *Sebuah warung yang buka selamanya.*
> An endless Indonesian street-food simulator built as a JavaScript PWA.

---

## Restaurant tycoon mode (what runs now)

Pick how you start: selling from home, a tiny rented warung (the default: one stove, four seats, you at the stove, Rp10.5 million of working cash and a Rp12 million family loan repaid Rp600k a week), a small rented restaurant, or an inherited shop with a mixed name, each with or without the family loan. Then grow it into a chain. **Jakarta's four locations are playable today; the other four cities are previews that open in later updates.**

- **Build:** the kitchen and dining hall, then kitchen tools, interior design, restrooms, cold storage, a VIP hall, a garden terrace, a parking lot, a staff room, a manager office and a billboard. Every upgrade shows up in the world.
- **Hire:** chefs (one per stove) and waiters. The Staff panel shows which stage is the bottleneck.
- **Menu:** unlock and improve 10 Indonesian dishes. Recipes are shared by every branch. Each level adds 8% to the price, but guests have a budget: price a menu past it and fewer of them come. Each branch sets every dish to Murah (cheap), Normal or Mahal (premium): the card shows the profit per day at each.
- **Land:** buy the neighbouring lots, in order, to unlock new rooms.
- **Map (Peta):** 5 cities with 16 locations on the map. **Only Jakarta is released**: Bandung, Yogyakarta, Surabaya and Bali show as "coming soon" previews and can't be visited or opened yet, and buying more Jakarta branches doesn't unlock them. In Jakarta you can open a branch at any location and travel between them; you can also look around a location you don't own, where the plot shows as a branch site with its price.

  | City | Locations |
  |---|---|
  | Jakarta | Kemang, Gambir, Kota Tua, Ancol |
  | Bandung | Dago, Braga, Lembang |
  | Yogyakarta | Malioboro, Kraton, Prambanan |
  | Surabaya | Tunjungan, Tanjung Perak, Kenjeran |
  | Bali | Seminyak, Ubud, Uluwatu |

  When a city is released, it unlocks once you run 2 branches in the city before it. Later locations have higher prices and costs. Branches you aren't viewing keep earning, and every open branch earns its net profit, at lower efficiency and up to a cap, while you're offline.
- **Every location is its own place, laid out like the real one:** its own street plan and the real landmarks in their real arrangement (Monas in Medan Merdeka with Istiqlal and Gambir station beside it, Fatahillah Square, Prambanan's temple court, Malioboro running to the Tugu, Uluwatu's clifftop pura and kecak stage, and more), its own terrain (coast, cliffs, rice terraces, tea gardens, plazas, a port), building styles and traffic: angkot, bajaj, ojek, becak, andong. Neighbourhoods grow organically along gang lanes from seeded, one-of-a-kind houses and shops, so no two streets repeat.
- **Jakarta in detail:** the four Jakarta locations follow the real street plans, each turned so the landmark façades face the camera. Gambir has Medan Merdeka's fenced square with Monas on its court, the deer park, Lenggang Jakarta and Patung Arjuna Wijaya, plus Gambir station on the elevated line, Immanuel, Istiqlal, the Cathedral, Balai Kota, Thamrin's busway, Sabang, Jl. Jaksa and Sarinah. Kota Tua has Taman Fatahillah ringed by its museums, the Kali Besar canal with Toko Merah and the Kota Intan bridge, Kota station and Glodok. Kemang has Kemang Raya's cafés, Kem Chicks, walled villas, the Krukut kampung and Kemang Village. Ancol has the beach gondola, Jembatan Cinta, the floating mosque, Dufan, Atlantis and the harbour toll road. The Jakarta map is drawn from real coordinates (art in [`src/render/jakarta.ts`](src/render/jakarta.ts), map in [`src/ui/cityMaps.ts`](src/ui/cityMaps.ts)).
- **Real scale:** one tile is one metre everywhere, and every person, vehicle, building and landmark is drawn at its real size (a 1.7 m person, a 4.3 m car, a 12 m TransJakarta bus, 132 m Monas, a 47 m Candi Shiva). The restaurant is a 36 × 20 m lot on the front of a real-size city block. Distances between landmarks are shortened so each location fits; sizes are not. Size factors live in [`src/render/scale.ts`](src/render/scale.ts). Buildings are drawn in vertical slices that each sort against what stands in front of or behind them, so people on the pavement never vanish behind a shop front. Big scenery is baked on first use and freed when you leave a location.
- **Art:** everything is original 2D chibi-style vector art drawn in code: chibi people, puffy roofs and cushiony buildings and furniture, bubbly vehicles and boats, all with the same ink outline.
- **Living neighbourhoods:** townsfolk on every sidewalk and lane, crowds at landmarks and food carts, farmers in caping hats in the fields, beachgoers, chickens, cats, pigeons and monkeys, drifting clouds, birds overhead and bobbing boats.
- **Language:** Bahasa Indonesia by default. Switch to English with the ID/EN toggle in the top bar; the choice is remembered.
- **Service that can fail:** guests have patience; if the kitchen or waiters are too slow they walk out without paying and leave a 1★ review. Every branch has a rating from its last 50 reviews, and the rating raises or lowers how many guests come.
- **A day and night clock:** one shared calendar (Senin–Minggu, 28-day months, seasons). A game day is about 10 minutes: morning, lunch, afternoon, night and late night each bring a different crowd, and the warung closes 02:00–06:00 with a summary of the day. The clock only runs while you play.
- **Rush challenges:** rushes follow the calendar (office lunch on weekdays, Malam Minggu on Saturday night, tour groups at Kota Tua…). When one starts you pick Mudah, Sedang or Sulit for a bigger crowd, a bigger reward and a stake; guests who find no seat queue at the door.
- **Juragan level:** grows from Juragan points (1 per Rp1,000 of net profit, plus missions) and unlocks new things; it never raises prices and pays no cash. Each branch's star rating comes only from its guests.
- **Books:** sales aren't profit. Each dish costs its ingredients, and when the warung closes at 02:00 the day's wages, rent, utilities and cleaning are charged. The Statistik panel shows today's statement next to yesterday's, and the money chip shows net profit per minute.
- **Knowing why:** the Build, Staff and Menu panels say what limits the warung right now (seats, kitchen, servers, arrivals or prices over the guests' budget) with one suggestion, and every purchase shows guests and profit per day before and after. Statistik shows each closed day's estimate beside the actual result and the next 7 days of fixed costs.
- **Running short:** when cash covers under two days of costs a warning appears; below zero at closing time, recovery mode locks spending until cash recovers and suggests moves (let staff go, sell equipment for half its price, close a branch for now, or a rescue loan with its full cost shown). Nothing is ever deleted.
- **Kitchen fatigue:** a kitchen that's flat out for minutes gets tired and can burn out; rotate breaks or treat the team before it does.
- **Missions:** five daily missions (Misi Harian, new each real day, one free swap) and the Jalan Juragan track, one step at a time.
- **Rewards are bonuses:** missions pay a fixed cash band for your era and tier (plus Juragan points); the daily gift week has fixed amounts that lock when the week starts, follows the calendar (a missed day is skipped), and day 7 adds points; tips are about one bill and capped at 5% of the day's sales; rush rewards come from the branch's net profit.
- **Saves:** on this device (IndexedDB) and, when signed in, online; a reload resumes the guests, orders and rush in progress. The game always starts from the device save and syncs the cloud in the background.

Code: game rules in [`src/game/tycoon/`](src/game/tycoon) (pure, unit-tested), strings in [`src/i18n/tycoon.ts`](src/i18n/tycoon.ts), rendering in [`src/render/`](src/render) (location worlds in `city.ts`, the Indonesian art kit in `kit.ts`, seeded building variants in `variants.ts`), the scene in [`src/scenes/RestaurantScene.ts`](src/scenes/RestaurantScene.ts), and the HUD and city map in [`src/ui/`](src/ui).


To run the e2e tests against a dev server on another port:

```powershell
$env:PLAYWRIGHT_BASE_URL = "http://localhost:5174"; npm run test:e2e
```

---

## Tech

| | |
|---|---|
| **Engine** | Phaser 3.90 |
| **Build** | Vite 6 + TypeScript 5.6 |
| **PWA** | vite-plugin-pwa (Workbox) |
| **State** | Zustand 4 |
| **Audio** | Web Audio API: music, ambience, traffic and SFX are synthesised at runtime (`src/audio/`); there are no audio files |
| **Save** | idb-keyval (local) + Supabase (cloud) |
| **Auth** | Supabase Auth (Google OAuth + anonymous guest) |
| **Backend** | Supabase (Postgres + Edge Functions) |
| **Host** | Vercel |
| **Analytics** | Vercel Web Analytics (cookieless page views, production only) |

---

## Quick start

### 1. Install deps

```powershell
npm install
```

### 2. Create your `.env.local`

Copy the block below into a new file `.env.local` in the project root:

```
VITE_SUPABASE_URL=http://localhost:54321
VITE_SUPABASE_ANON_KEY=replace-me-after-supabase-start
VITE_ENABLE_LEADERBOARD=true
VITE_ENABLE_CLOUD_SAVE=true
```

> The game runs **fully offline** if these are blank or missing. Cloud save and leaderboard just turn off.

### 3. Start local Supabase (optional, for cloud features)

```powershell
npx supabase start
```

Copy the printed `anon key` into `.env.local` as `VITE_SUPABASE_ANON_KEY`.

### 4. Apply migrations

```powershell
npx supabase db reset
```

### 5. Run the dev server

```powershell
npm run dev
```

Open `http://localhost:5173`.

---

## Scripts

```powershell
npm run dev        # Vite dev server with HMR
```

```powershell
npm run build      # typecheck + production build to dist/
```

```powershell
npm run preview    # Serve the production build locally
```

```powershell
npm run typecheck  # TS strict typecheck only
```

```powershell
npm run lint       # ESLint
```

```powershell
npm run test       # Vitest unit tests
```

```powershell
npm run test:e2e   # Playwright E2E tests (starts dev server)
```

---

## Repository layout

```
.
├── public/                  # Static assets (favicon, PWA icons, brand art)
├── src/
│   ├── main.ts              # Boot: local save first, Phaser, then cloud sync in the background
│   ├── game/tycoon/         # Game rules: pure, unit-tested (economy, sim, calendar, rating, missions, events, saves…)
│   ├── scenes/              # RestaurantScene (the city and restaurant) and ambient street life
│   ├── render/              # Procedural vector art: cities, landmarks, buildings, people, vehicles, sky
│   ├── state/               # Zustand store, reload resume
│   ├── audio/               # Web Audio soundscape, music and traffic voices
│   ├── supabase/            # Client, auth, cloud save, casual leaderboards
│   ├── ui/                  # DOM HUD, panels, icons, city maps
│   ├── i18n/                # Bahasa Indonesia + English strings
│   └── styles/              # Global and HUD CSS
├── supabase/
│   ├── config.toml
│   ├── migrations/          # Timestamped SQL migrations
│   └── functions/
│       └── reconcile-idle/  # Stub, not anti-cheat and not called (see Status)
├── tests/
│   ├── unit/                # Vitest
│   └── e2e/                 # Playwright
└── production/qa/evidence/  # Screenshots kept as QA evidence
```

---

## Google OAuth setup (for Google sign-in)

1. Create a Google Cloud OAuth 2.0 Client (type: **Web application**).
2. Add authorized redirect URIs:
   - Local: `http://localhost:54321/auth/v1/callback`
   - Production: `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. In the Supabase dashboard (or `supabase/.env` locally), set:
   ```
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=...
   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=...
   ```
4. Restart Supabase: `npx supabase stop && npx supabase start`.

---

## Status

**Playable now:** the restaurant tycoon in Jakarta's four locations, with everything listed under *Restaurant tycoon mode* above, in Bahasa Indonesia and English, as an installable PWA.

**Gated (in the code, switched off):**
- Bandung, Yogyakarta, Surabaya and Bali: map previews only (`comingSoon` in `src/game/tycoon/data.ts`).
- Design (restyling and arranging the restaurant): `FEATURES.design = false`; a full restaurant builder is planned instead.
- The weekly leaderboard tab ("SOON").
- Real-money purchases: production uses an unavailable payment provider until a server-verified one exists; dev builds use a clearly labelled test provider.

**Honest limits:**
- Leaderboards are **casual**: scores come from players' devices and are not verified by a server, and the boards say so.
- `supabase/functions/reconcile-idle` is a stub: it doesn't replay the economy and the client doesn't call it, so it is not anti-cheat.
- Running costs use an interim model: ingredients are a fixed share of the menu price, and wages, rent, utilities and cleaning are charged at closing time (02:00) at today's prices. Background branches pay them too, and time away earns the branch's net result at offline efficiency (never a loss). Recipe-level prices haven't been retuned yet, so later in the game margins stay high. `npm run sim:economy` shows the curve.

---

## Deploy (Vercel)

The repo ships a [`vercel.json`](vercel.json): Vercel runs `npm ci` and `npm run build` (typecheck + Vite) and serves `dist/` as a static PWA.

1. Import the GitHub repo in Vercel (framework preset **Vite** is detected; the settings in `vercel.json` apply).
2. Add the environment variables (Project → Settings → Environment Variables), for Production and Preview:
   - `VITE_SUPABASE_URL`: your Supabase project URL
   - `VITE_SUPABASE_ANON_KEY`: the project's public anon key
   Without them the game still runs fully offline with local saves; sign-in and cloud save stay off.
3. In Supabase → Authentication → URL Configuration, add the Vercel domain (and `https://*.vercel.app` for previews) to the allowed redirect URLs, so Google sign-in returns to the game.
4. In the Vercel project, open **Analytics** and enable **Web Analytics**. The game loads it only in production builds (`@vercel/analytics` in `src/main.ts`); it counts page views without cookies.

Every push to `main` deploys to production; other branches and pull requests get preview URLs.
