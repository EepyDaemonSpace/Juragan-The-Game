/**
 * The warung's books (design/gdd/gameplay-loop.md §7 Rules, Tier 1b): every sale books
 * its ingredient cost (COGS), and when the warung closes at 02:00 the day's running
 * costs (wages, rent, utilities, cleaning) are charged and a day statement is kept.
 *
 * Interim cost model (§7 "Interim cost model"): until recipes and stock exist (Tier 2),
 * COGS is `ingredientShare` of the dish's menu price at its level, and every cost runs
 * at today's prices. Prices, facilities and rewards are retuned only after these costs
 * are measured (§7.1), with the economy harness (harness.ts).
 */
import { CLOCK, advanceClock, gameTime } from "./calendar";
import { BRANCHES, BRANCH_BY_ID, DISH_BY_ID, LOTS, dishWeight, type BranchId, type DishId, type FacilityId, type LotNumber, type StaffRole } from "./data";
import { hasRecipe, recipeCost, servingsInStock, takeServings, type StockBatch } from "./ingredients";
import { merchantTier, paymentFees, permitsPerDay, type MerchantTier } from "./costs";
import {
  branchParams,
  dishPrice,
  facilityCost,
  isOpen,
  level,
  lotCost,
  menuOf,
  seatCounts,
  electricityCost,
  offlineCapHours,
  offlineRateFactor,
  ratePerMin,
  throughput,
  type BranchState,
  type EventMods,
  type MenuState,
} from "./economy";

/**
 * Tuning (§7 running-cost table). Rupiah per game day unless noted; × the location's `mult`.
 * Costs grow with the warung's size (player decision, T1f): floor space and seats, stoves,
 * guests per staff, and the equipment bought, so a bigger warung is not free margin.
 */
export const COSTS = {
  /** Share of a dish's menu price that is ingredients (§7 example uses 0.38). */
  ingredientShare: 0.42,
  /** Daily pay; the first cook is the owner, whose draw is a wage line like any other (§7 example). */
  wagePerDay: { chef: 75_000, waiter: 60_000 } as Readonly<Record<StaffRole, number>>,
  /** Guests one staff member of each role handles in a full day before overtime. */
  comfortableGuests: { chef: 60, waiter: 50 } as Readonly<Record<StaffRole, number>>,
  /** Overtime and extra hands for each guest beyond a role's comfortable load (cooks and servers each). */
  overtimePerGuest: 3_500,
  /** Rent per day for each lot held: lot 1, 2, 3, 4. */
  rentPerLot: [50_000, 130_000, 250_000, 500_000] as readonly number[],
  /** Rent for the floor space each seat takes. */
  rentPerSeat: 5_000,
  /** Power, water and LPG: per stove, per seat (lights, fans) and per guest (cooking). */
  utilitiesPerStove: 15_000,
  utilitiesPerSeat: 2_000,
  utilitiesPerGuest: 500,
  /**
   * Upkeep and wear per facility level per day. Per level, not a share of what it cost:
   * top levels cost hundreds of millions, which would make a built-up warung's upkeep absurd.
   */
  maintenancePerLevel: 4_500,
  /** Cleaning supplies per guest served (not × location). */
  cleaningPerGuest: 300,
} as const;

/** One branch's takings so far today. */
export interface BranchTake {
  readonly gross: number;
  readonly cogs: number;
  readonly tips: number;
  readonly guests: number;
  /** Real seconds of open hours the branch was open and played today: running costs follow it. */
  readonly openSec: number;
  /** Real seconds of night phases (Malam, Larut) played today: night electricity follows it (§4). */
  readonly nightSec?: number;
  /** Stock thrown out at the close because it spoiled (§9 freshness), at its cost. */
  readonly waste?: number;
  /** Guests lost because what they wanted was sold out (§9): demand the stock didn't meet. */
  readonly missed?: number;
  /** Campaigns launched for this day, paid in cash at launch (§7.4). */
  readonly marketing?: number;
  /** Each dish's servings sold and sales, for the menu report (§8.4). */
  readonly dishes?: Readonly<Partial<Record<DishId, DishTake>>>;
}

/** One dish's day at a branch. */
export interface DishTake {
  readonly n: number;
  readonly gross: number;
}

/** The open day's books: takings per branch, settled when the warung closes. */
export interface Ledger {
  readonly day: number;
  readonly branches: Readonly<Partial<Record<BranchId, BranchTake>>>;
}

/** One branch's line in a day statement (§7 Terms). */
export interface BranchStatement extends BranchTake {
  readonly wages: number;
  readonly rent: number;
  readonly utilities: number;
  readonly maintenance: number;
  readonly cleaning: number;
  /** Electricity for night phases (§4). */
  readonly electricity?: number;
  /** QRIS payment fees (§7; nothing for a micro merchant). */
  readonly fees?: number;
  /** Permits and simplified tax, the day's share (§7 game estimate). */
  readonly permits?: number;
  /** Laba bersih operasional: gross − COGS − waste + tips − running costs. */
  readonly net: number;
  /** Cash paid that night for tomorrow's stock (§9): not a cost of this day, so not in `net`. */
  readonly restock?: number;
}

export interface DayStatement {
  readonly day: number;
  readonly branches: Readonly<Partial<Record<BranchId, BranchStatement>>>;
  readonly net: number;
  /** The full-day net the setup at closing time should make (estimate.ts), for "estimate vs actual" (§3.6). */
  readonly estimate?: number;
}

/** The state the books read and write (a GameState satisfies it). */
interface Books {
  readonly money: number;
  readonly worldMinutes: number;
  readonly branches: Readonly<Partial<Record<BranchId, BranchState>>>;
  readonly ledger: Ledger;
  readonly lastStatement: DayStatement | null;
}

const NO_TAKE: BranchTake = { gross: 0, cogs: 0, tips: 0, guests: 0, openSec: 0 };

export function emptyLedger(day: number): Ledger {
  return { day, branches: {} };
}

/** Ingredient cost of one serving of a dish at its recipe level. */
/**
 * One serving's ingredient cost. A recipe dish costs its ingredients at base prices (§9),
 * raised with its level like its price, since upgraded recipes use better ingredients
 * (§15, T1b); any other dish keeps the interim `ingredientShare` of its price at its level.
 */
export function dishCost(id: DishId, lvl: number): number {
  if (!hasRecipe(id)) return Math.round(COSTS.ingredientShare * dishPrice(DISH_BY_ID[id], lvl));
  const base = dishPrice(DISH_BY_ID[id], 1);
  return Math.round(recipeCost(id) * (base > 0 ? dishPrice(DISH_BY_ID[id], Math.max(1, lvl)) / base : 1));
}

/**
 * The part of a serving's cost paid in cash when it sells: all of it for a dish without
 * tracked stock; for a recipe dish drawn from stock, only what its level adds above the
 * tracked basics (the basics were paid when the stock was bought).
 */
export function cashCost(id: DishId, lvl: number, fromStock: boolean): number {
  return fromStock && hasRecipe(id) ? Math.max(0, dishCost(id, lvl) - Math.round(recipeCost(id))) : dishCost(id, lvl);
}

/** What the branch's equipment and lots cost to buy, at today's prices (the Aset ledger, §7.1). */
export function assetValue(b: BranchState, branch: BranchId): number {
  let v = 0;
  for (const [id, lvl] of Object.entries(b.facilities) as [FacilityId, number | undefined][]) {
    for (let l = 0; l < (lvl ?? 0); l++) v += facilityCost(id, l, branch);
  }
  for (let n = 2; n <= Math.min(b.lots, LOTS.length); n++) v += lotCost(n as LotNumber, branch);
  return v;
}

/** Every facility level the branch has built. */
function facilityLevels(b: BranchState): number {
  return Object.values(b.facilities).reduce<number>((s, l) => s + (l ?? 0), 0);
}

/** A branch's fixed running costs for one full game day (guest-driven costs are `guestCosts`). */
export function dailyCosts(b: BranchState, branch: BranchId, isNight = false): { wages: number; rent: number; utilities: number; maintenance: number; electricity?: number } {
  const mult = BRANCH_BY_ID[branch].mult;
  const seats = seatCounts(b).total;
  const wages = (b.chefs * COSTS.wagePerDay.chef + b.waiters * COSTS.wagePerDay.waiter) * mult;
  // a home kitchen pays no commercial rent on its first lot (§7.1 starting modes)
  const lots = COSTS.rentPerLot.slice(b.homeKitchen ? 1 : 0, Math.min(b.lots, LOTS.length)).reduce((s, r) => s + r, 0);
  const rent = (lots + seats * COSTS.rentPerSeat) * mult;
  const utilities = (level(b, "kitchen") * COSTS.utilitiesPerStove + seats * COSTS.utilitiesPerSeat) * mult;
  const electricity = isNight ? electricityCost(level(b, "interior"), level(b, "terrace"), mult, true) : 0;
  return {
    wages: Math.round(wages),
    rent: Math.round(rent),
    utilities: Math.round(utilities),
    maintenance: Math.round(facilityLevels(b) * COSTS.maintenancePerLevel * mult),
    electricity,
  };
}

/**
 * Costs that follow guests: overtime once guests pass what the staff handle comfortably in
 * the `share` of the day they worked, cooking gas and power, and cleaning.
 */
export function guestCosts(b: BranchState, branch: BranchId, guests: number, share: number): { overtime: number; utilities: number; cleaning: number } {
  const mult = BRANCH_BY_ID[branch].mult;
  // every guest needs cooking and serving: each role's load beyond its comfort is overtime
  const extra = (role: StaffRole, staff: number): number => Math.max(0, guests - staff * COSTS.comfortableGuests[role] * share);
  return {
    overtime: Math.round((extra("chef", b.chefs) + extra("waiter", b.waiters)) * COSTS.overtimePerGuest * mult),
    utilities: Math.round(guests * COSTS.utilitiesPerGuest * mult),
    cleaning: Math.round(guests * COSTS.cleaningPerGuest),
  };
}

/**
 * Ingredient cost per minute of a branch earning in the background, mirroring `ratePerMin`.
 * `cashOnly` leaves out dishes drawn from tracked stock, whose cost was paid when the
 * stock was bought (§9); estimates count every dish.
 */
export function cogsPerMin(b: BranchState, menu: MenuState, branch: BranchId, mods?: EventMods, cashOnly = false, isNight = false): number {
  const p = branchParams(b, menu, branch, 1, mods, isNight);
  const served = throughput(p).served;
  const dishes = Object.keys(p.dishWeights) as DishId[];
  const w = (d: DishId): number => p.dishWeights[d] ?? dishWeight(branch, d);
  const weights = dishes.reduce((s, d) => s + w(d), 0);
  if (served <= 0 || weights === 0) return 0;
  const cost = (d: DishId): number => (cashOnly ? cashCost(d, menu[d] ?? 0, b.stock !== undefined) : dishCost(d, menu[d] ?? 0));
  const avgCost = dishes.reduce((s, d) => s + cost(d) * w(d), 0) / weights;
  return served * avgCost;
}

/** Counts open play and night play for every owned branch that is open (call before the clock moves). */
export function recordOpenTime<S extends Books>(s: S, realSec: number): S {
  if (realSec <= 0 || gameTime(s.worldMinutes).phase === "tutup") return s;
  const m0 = s.worldMinutes;
  const m1 = advanceClock(m0, realSec);
  const dawn = 360 + (gameTime(m0).day - 1) * 1440;
  // 2 game minutes pass per real open second (CLOCK.dayLengthSec = 600 for 1200 open game minutes)
  const gameMinPerOpenSec = 1200 / CLOCK.dayLengthSec;
  const openOverlap = Math.max(0, Math.min(m1, dawn + 1200) - Math.max(m0, dawn));
  const nightOverlap = Math.max(0, Math.min(m1, dawn + 1200) - Math.max(m0, dawn + 720));
  const openSec = openOverlap / gameMinPerOpenSec;
  const nightSec = nightOverlap / gameMinPerOpenSec;
  if (openSec <= 0) return s;
  let g = s;
  for (const def of BRANCHES) {
    const b = g.branches[def.id];
    if (b && isOpen(b)) g = recordTake(g, def.id, nightSec > 0 ? { openSec, nightSec } : { openSec });
  }
  return g;
}

/**
 * Adds to a branch's takings for today (the statement's lines). Cash is moved by the
 * caller (`sell`, `earnTip` in state.ts). A branch the player doesn't own records nothing.
 */
export function recordTake<S extends Books>(s: S, branch: BranchId, add: Partial<BranchTake>): S {
  if (!s.branches[branch]) return s;
  const was = s.ledger.branches[branch] ?? NO_TAKE;
  const take: BranchTake = {
    gross: was.gross + (add.gross ?? 0),
    cogs: was.cogs + (add.cogs ?? 0),
    tips: was.tips + (add.tips ?? 0),
    guests: was.guests + (add.guests ?? 0),
    openSec: was.openSec + (add.openSec ?? 0),
    ...(was.nightSec || add.nightSec ? { nightSec: (was.nightSec ?? 0) + (add.nightSec ?? 0) } : {}),
    ...(was.waste || add.waste ? { waste: (was.waste ?? 0) + (add.waste ?? 0) } : {}),
    ...(was.missed || add.missed ? { missed: (was.missed ?? 0) + (add.missed ?? 0) } : {}),
    ...(was.marketing || add.marketing ? { marketing: (was.marketing ?? 0) + (add.marketing ?? 0) } : {}),
    ...(was.dishes || add.dishes ? { dishes: addDishes(was.dishes, add.dishes) } : {}),
  };
  return { ...s, ledger: { ...s.ledger, branches: { ...s.ledger.branches, [branch]: take } } };
}

function addDishes(a: BranchTake["dishes"], b: BranchTake["dishes"]): Partial<Record<DishId, DishTake>> {
  const out: Partial<Record<DishId, DishTake>> = { ...a };
  for (const [id, t] of Object.entries(b ?? {}) as [DishId, DishTake][]) {
    const was = out[id];
    out[id] = { n: (was?.n ?? 0) + t.n, gross: (was?.gross ?? 0) + t.gross };
  }
  return out;
}

/** True once the ledger's day has closed (02:00) or passed. */
export function dayClosed(s: Books): boolean {
  const t = gameTime(s.worldMinutes);
  return t.day > s.ledger.day || (t.day === s.ledger.day && t.phase === "tutup");
}

/**
 * One branch's statement for a day with these takings. Wages, rent and utilities are for
 * the share of the open day the branch was open and played, so a warung still being set
 * up, or a save loaded mid-day, pays only for the hours it ran.
 */
export function branchStatement(_s: Books, b: BranchState, branch: BranchId, take: BranchTake, tier: MerchantTier = "mikro"): BranchStatement {
  const share = Math.min(1, take.openSec / CLOCK.dayLengthSec);
  // a branch closed for now still pays the whole day's rent and upkeep (§7.2); its wages stop
  const held = b.paused ? 1 : share;
  const c = dailyCosts(b, branch, false);
  const g = guestCosts(b, branch, take.guests, share);
  const wages = Math.round(c.wages * share) + g.overtime;
  const rent = Math.round(c.rent * held);
  const utilities = Math.round(c.utilities * share) + g.utilities;
  const maintenance = Math.round(c.maintenance * held);
  const nightMin = Math.min(480 / (1200 / CLOCK.dayLengthSec), take.nightSec ?? 0) / 60;
  const electricity = nightMin > 0 ? Math.round(electricityCost(level(b, "interior"), level(b, "terrace"), BRANCH_BY_ID[branch].mult, true) * nightMin) : 0;
  const cleaning = g.cleaning;
  const fees = paymentFees(take.gross, tier);
  // a monthly cost like rent: the full day while the branch is closed for now
  const permits = Math.round(permitsPerDay(tier) * held);
  const net = take.gross - take.cogs - (take.waste ?? 0) - (take.marketing ?? 0) + take.tips - wages - rent - utilities - maintenance - cleaning - electricity - fees - permits;
  return { ...take, wages, rent, utilities, maintenance, cleaning, ...(electricity > 0 ? { electricity } : {}), ...(fees > 0 ? { fees } : {}), ...(permits > 0 ? { permits } : {}), net };
}

/**
 * Closes the ledger's day: charges every owned branch's running costs to cash (a branch
 * with no guests still pays wages and rent, §7 edge cases), keeps the statement, and opens
 * the next day's ledger. Cash may go below zero; recovery is Tier 1g.
 */
export function closeDay<S extends Books>(s: S): { state: S; statement: DayStatement } {
  const statement = openStatement(s);
  let costs = 0;
  for (const st of Object.values(statement.branches)) costs += st.wages + st.rent + st.utilities + st.maintenance + (st.electricity ?? 0) + st.cleaning + (st.fees ?? 0) + (st.permits ?? 0);
  const state = { ...s, money: s.money - costs, ledger: emptyLedger(s.ledger.day + 1), lastStatement: statement };
  return { state, statement };
}

/** The open day's statement so far: takings and running costs to now. */
export function openStatement(s: Books): DayStatement {
  const branches: Partial<Record<BranchId, BranchStatement>> = {};
  let net = 0;
  // fees and permits follow the whole business's size (§7)
  const tier = merchantTier(Object.values(s.ledger.branches).reduce((sum, t) => sum + (t?.gross ?? 0), 0));
  for (const def of BRANCHES) {
    const b = s.branches[def.id];
    if (!b) continue;
    const st = branchStatement(s, b, def.id, s.ledger.branches[def.id] ?? NO_TAKE, tier);
    branches[def.id] = st;
    net += st.net;
  }
  return { day: s.ledger.day, branches, net };
}

/** Sum of every branch's lines. */
/** Every money line of a statement, summed over branches (per-dish takings and internal nightSec are left out). */
export type StatementTotal = Required<Omit<BranchStatement, "dishes" | "nightSec">>;

export function statementTotal(st: DayStatement): StatementTotal {
  const sum = { gross: 0, cogs: 0, tips: 0, guests: 0, openSec: 0, wages: 0, rent: 0, utilities: 0, maintenance: 0, cleaning: 0, net: 0, waste: 0, restock: 0, missed: 0, fees: 0, permits: 0, marketing: 0, electricity: 0 };
  for (const b of Object.values(st.branches)) for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += b[k] ?? 0;
  return sum;
}

/** One branch's running costs per real minute of open play, at `guestsPerMin` guests. */
export function branchCostsPerMin(b: BranchState, branch: BranchId, guestsPerMin: number, isNight = false): number {
  const dayMinutes = CLOCK.dayLengthSec / 60;
  const c = dailyCosts(b, branch, isNight);
  const g = guestCosts(b, branch, guestsPerMin * dayMinutes, 1);
  return (c.wages + c.rent + c.utilities + c.maintenance + (c.electricity ?? 0) + g.overtime + g.utilities + g.cleaning) / dayMinutes;
}

/** One branch's result while the player was away (§7.6), after the offline efficiency. */
export interface OfflineBranch {
  /** Hours counted: time away, up to the branch's offline cap. */
  readonly hours: number;
  /** Offline efficiency (0.4, more with an office). */
  readonly efficiency: number;
  readonly gross: number;
  readonly cogs: number;
  /** Wages, rent, utilities and cleaning for the hours counted. */
  readonly costs: number;
  /** max(0, gross − cogs − costs): a losing branch earns nothing offline, never a debt. */
  readonly net: number;
  /** Dishes on the branch menu that ran out of stock while away (§7.6). */
  readonly soldOut?: readonly DishId[];
  /** Remaining stock batches after offline consumption (undefined when branch did not track stock). */
  readonly remainingStock?: readonly StockBatch[];
}

/**
 * What an open branch makes while the game is closed (§7.6): its net result per minute at
 * normal traffic and no events (none run offline), × the offline efficiency, over the
 * time away up to its cap, clamped at zero. Tracks ingredient consumption when stock is tracked.
 */
export function offlineBranch(b: BranchState, menu: MenuState, branch: BranchId, bonus: number, hoursAway: number, mods?: EventMods): OfflineBranch {
  const hours = Math.min(Math.max(0, hoursAway), offlineCapHours(b));
  const efficiency = offlineRateFactor(b);
  const minutes = hours * 60 * efficiency;
  const p = branchParams(b, menu, branch, 1, mods);
  const served = throughput(p).served;
  const costsPerMinute = branchCostsPerMin(b, branch, served);
  const costs = costsPerMinute * minutes;
  if (!b.stock) {
    const gross = ratePerMin(b, menu, branch, bonus, mods) * minutes;
    const cogs = cogsPerMin(b, menu, branch, mods) * minutes;
    return { hours, efficiency, gross, cogs, costs, net: Math.max(0, gross - cogs - costs) };
  }
  let stock = b.stock;
  const wantedServings = served * minutes;
  const soldOut: DishId[] = [];
  let gross = 0;
  let cogs = 0;
  const weights = p.dishWeights;
  const weightSum = Object.values(weights).reduce<number>((s, v) => s + (v ?? 0), 0);
  if (wantedServings > 0 && weightSum > 0) {
    const grossPerGuest = served > 0 ? ratePerMin(b, menu, branch, bonus, mods) / served : 0;
    for (const [dish, w] of Object.entries(weights) as [DishId, number][]) {
      const share = (w ?? 0) / weightSum;
      const want = wantedServings * share;
      if (want <= 0) continue;
      const take = takeServings(dish, stock, want);
      stock = take.batches;
      gross += take.made * grossPerGuest;
      cogs += take.cogs + cashCost(dish, menu[dish] ?? 1, true) * take.made;
      if (take.made + 1e-6 < want) soldOut.push(dish);
    }
  }
  for (const d of menuOf(b, menu)) {
    if (!soldOut.includes(d) && servingsInStock(d, stock) < 1) soldOut.push(d);
  }
  return {
    hours,
    efficiency,
    gross,
    cogs,
    costs,
    net: Math.max(0, gross - cogs - costs),
    ...(soldOut.length > 0 ? { soldOut } : {}),
    remainingStock: stock,
  };
}
