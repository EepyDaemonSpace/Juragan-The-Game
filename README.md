# Warung Mimpi

> *Sebuah warung yang buka selamanya.*
> An endless Indonesian street-food simulator built as a JavaScript PWA.

---

## Restaurant tycoon mode (what runs now)

You start with an empty plot in Kemang, Jakarta and build a restaurant from scratch, then grow it into a chain across Indonesia.

- **Build:** the kitchen and dining hall, then kitchen tools, interior design, restrooms, cold storage, a VIP hall, a garden terrace, a parking lot, a staff room, a manager office and a billboard. Every upgrade shows up in the world.
- **Hire:** chefs (one per stove) and waiters. The Staff panel shows which stage is the bottleneck.
- **Menu:** unlock and improve 10 Indonesian dishes. Recipes are shared by every branch.
- **Land:** buy the neighbouring lots, in order, to unlock new rooms.
- **Map (Peta):** 5 cities with 16 locations. Open a branch at any location, and travel between them from the city map. You can also look around any location, even in a city that is still locked; while visiting, the plot shows as a branch site with its price and a banner offers to open a branch or go home.

  | City | Locations |
  |---|---|
  | Jakarta | Kemang, Gambir, Kota Tua, Ancol |
  | Bandung | Dago, Braga, Lembang |
  | Yogyakarta | Malioboro, Kraton, Prambanan |
  | Surabaya | Tunjungan, Tanjung Perak, Kenjeran |
  | Bali | Seminyak, Ubud, Uluwatu |

  A city unlocks once you run 2 branches in the city before it. Later locations have higher prices and costs. Branches you aren't viewing keep earning, and every branch earns while you're offline.
- **Every location is its own place, laid out like the real one:** its own street plan and the real landmarks in their real arrangement (Monas in Medan Merdeka with Istiqlal and Gambir station beside it, Fatahillah Square, Prambanan's temple court, Malioboro running to the Tugu, Uluwatu's clifftop pura and kecak stage, and more), its own terrain (coast, cliffs, rice terraces, tea gardens, plazas, a port), building styles and traffic: angkot, bajaj, ojek, becak, andong. Neighbourhoods grow organically along gang lanes from seeded, one-of-a-kind houses and shops, so no two streets repeat.
- **Jakarta in detail:** the four Jakarta locations follow the real street plans, each turned so the landmark façades face the camera. Gambir has Medan Merdeka's fenced square with Monas on its court, the deer park, Lenggang Jakarta and Patung Arjuna Wijaya, plus Gambir station on the elevated line, Immanuel, Istiqlal, the Cathedral, Balai Kota, Thamrin's busway, Sabang, Jl. Jaksa and Sarinah. Kota Tua has Taman Fatahillah ringed by its museums, the Kali Besar canal with Toko Merah and the Kota Intan bridge, Kota station and Glodok. Kemang has Kemang Raya's cafés, Kem Chicks, walled villas, the Krukut kampung and Kemang Village. Ancol has the beach gondola, Jembatan Cinta, the floating mosque, Dufan, Atlantis and the harbour toll road. The Jakarta map is drawn from real coordinates (art in [`src/render/jakarta.ts`](src/render/jakarta.ts), map in [`src/ui/cityMaps.ts`](src/ui/cityMaps.ts)).
- **Real scale:** one tile is one metre everywhere, and every person, vehicle, building and landmark is drawn at its real size (a 1.7 m person, a 4.3 m car, a 12 m TransJakarta bus, 132 m Monas, a 47 m Candi Shiva). The restaurant is a 36 × 20 m lot on the front of a real-size city block. Distances between landmarks are shortened so each location fits; sizes are not. Size factors live in [`src/render/scale.ts`](src/render/scale.ts). Buildings are drawn in vertical slices that each sort against what stands in front of or behind them, so people on the pavement never vanish behind a shop front. Big scenery is baked on first use and freed when you leave a location.
- **Art:** everything is original 2D chibi-style vector art drawn in code: chibi people, puffy roofs and cushiony buildings and furniture, bubbly vehicles and boats, all with the same ink outline.
- **Living neighbourhoods:** townsfolk on every sidewalk and lane, crowds at landmarks and food carts, farmers in caping hats in the fields, beachgoers, chickens, cats, pigeons and monkeys, drifting clouds, birds overhead and bobbing boats.
- **Language:** Bahasa Indonesia by default. Switch to English with the ID/EN toggle in the top bar; the choice is remembered.
- **Goals (Misi):** guide a new player from the empty plot to a branch in every location.

Code: game rules in [`src/game/tycoon/`](src/game/tycoon) (pure, unit-tested), strings in [`src/i18n/tycoon.ts`](src/i18n/tycoon.ts), rendering in [`src/render/`](src/render) (location worlds in `city.ts`, the Indonesian art kit in `kit.ts`, seeded building variants in `variants.ts`), the scene in [`src/scenes/RestaurantScene.ts`](src/scenes/RestaurantScene.ts), and the HUD and city map in [`src/ui/`](src/ui). Art direction: [`docs/art/tycoon-art-direction.md`](docs/art/tycoon-art-direction.md).

The original night-stall scenes (`StallScene` and friends) are still in `src/scenes/`, but they're no longer loaded.

To run the e2e tests against a dev server on another port:

```powershell
$env:PLAYWRIGHT_BASE_URL = "http://localhost:5174"; npm run test:e2e
```

---

## Design

Full design blueprint lives in [`blueprint/`](./blueprint).
Start with [`blueprint/00_OVERVIEW.md`](./blueprint/00_OVERVIEW.md).

| | |
|---|---|
| **Engine** | Phaser 3.90 |
| **Build** | Vite 6 + TypeScript 5.6 |
| **PWA** | vite-plugin-pwa (Workbox) |
| **State** | Zustand 4 |
| **Audio** | Howler.js 2 |
| **Save** | idb-keyval (local) + Supabase (cloud) |
| **Auth** | Supabase Auth (Google OAuth + anonymous guest) |
| **Backend** | Supabase (Postgres + Edge Functions) |
| **Host** | Cloudflare Pages |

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
├── blueprint/               # Full design docs
├── public/                  # Static assets (served at /)
│   └── favicon.svg
├── src/
│   ├── main.ts              # Phaser bootstrap + boot sequence
│   ├── palette.ts           # Canonical color constants
│   ├── scenes/              # Phaser scenes
│   ├── game/                # Game logic (economy, save, recipes)
│   ├── data/                # Dishes, customers, upgrades, districts
│   ├── state/               # Zustand store
│   ├── audio/               # Howler bus mixer
│   ├── supabase/            # Client, auth, cloud save, leaderboard
│   ├── i18n/                # ID + EN JSON dictionaries
│   └── styles/global.css    # CSS variables for palette + boot splash
├── supabase/
│   ├── config.toml
│   ├── migrations/          # Timestamped SQL migrations
│   └── functions/
│       └── reconcile-idle/  # Edge Function for server-side idle math
├── tests/
│   ├── unit/                # Vitest
│   └── e2e/                 # Playwright
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── vitest.config.ts
├── playwright.config.ts
├── eslint.config.js
└── .prettierrc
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

## What's in this scaffold vs. what's not

**In:**
- Full repo layout per `blueprint/07_TECH.md §13`.
- Working Phaser boot with 5 scenes (Boot, MainMenu, Stall, Summary, Upgrade).
- Zustand store with real save + idle progression math.
- idb-keyval local save, Supabase cloud save sync.
- Supabase anonymous sign-in, Google OAuth linking.
- Complete SQL migration (tables, RLS, views, triggers) per `blueprint/08_BACKEND.md §3–§4`.
- `reconcile-idle` Edge Function (stub with bounded-delta math).
- Vitest unit tests + one Playwright smoke test.
- PWA manifest, service worker, installable.

**Stubbed / placeholder:**
- Visual assets (characters, dishes, backdrops) — scenes use graphics primitives.
- Audio files — Howler mixer is wired but no .ogg assets yet.
- Cooking mechanic — one-tap wok as proof of loop. Full ingredient system per `blueprint/02_MECHANICS.md §2` lands iteratively.
- Leaderboard UI scene — module is fetch-ready, UI is not yet rendered.
- i18n runtime — JSON dictionaries exist, no loader hooked up yet.
- PWA icons at 192/512 — add `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable.png`.

---

## Blueprint cross-references

- Design pillars: [`blueprint/00_OVERVIEW.md`](./blueprint/00_OVERVIEW.md)
- Storyboard: [`blueprint/01_STORYBOARD.md`](./blueprint/01_STORYBOARD.md)
- Mechanics: [`blueprint/02_MECHANICS.md`](./blueprint/02_MECHANICS.md)
- Art style: [`blueprint/03_ART_STYLE.md`](./blueprint/03_ART_STYLE.md)
- UI wireframes: [`blueprint/04_UI_WIREFRAMES.md`](./blueprint/04_UI_WIREFRAMES.md)
- Audio: [`blueprint/05_AUDIO.md`](./blueprint/05_AUDIO.md)
- Progression & content: [`blueprint/06_PROGRESSION.md`](./blueprint/06_PROGRESSION.md)
- Tech stack: [`blueprint/07_TECH.md`](./blueprint/07_TECH.md)
- Backend & auth: [`blueprint/08_BACKEND.md`](./blueprint/08_BACKEND.md)
