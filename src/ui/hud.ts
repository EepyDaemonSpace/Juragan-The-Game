/**
 * DOM HUD for tycoon mode: top stats bar, next-goal hint, bottom dock,
 * slide-in management panel, the city map, toasts and the welcome-back modal.
 *
 * Panels are built once per tab and refreshed in place a few times a second
 * so buttons don't flicker or lose hover state. Every string comes from
 * @i18n/tycoon so the whole HUD can switch between Indonesian and English.
 */

import {
  BRANCH_BY_ID,
  CITIES,
  CITY_BY_ID,
  DISHES,
  DISH_BY_ID,
  DISH_MAX_LEVEL,
  FACILITIES,
  LOCAL,
  LOTS,
  SPECIALTY_PRICE_MULT,
  STAFF,
  branchesInCity,
  cityReleased,
  featureReleased,
  localPriceMult,
  type BranchId,
  type CityId,
  type DishId,
  type FacilityId,
  type LotNumber,
  type RushId,
  type StaffRole,
} from "@game/tycoon/data";
import {
  activePakets,
  branchParams,
  dishPrice,
  dishUpgradeCost,
  DRINK_DISHES,
  emptyBranch,
  facilityCost,
  getWeatherCounters,
  hireCost,
  isFavoritePaket,
  level,
  lotCost,
  isOpen,
  MENU,
  menuOf,
  menuSlots,
  missingToOpen,
  paketSlots,
  ratePerMin,
  staffCap,
  type MenuPaket,
  throughput,
  type BranchState,
  tierOf,
  tierPrice,
  type PriceTier,
} from "@game/tycoon/economy";
import { formatHours, formatMoney } from "@game/tycoon/format";
import { isTired, rosterOf, staminaMax } from "@game/tycoon/staff";
import { GOALS, nextGoal, type GoalId } from "@game/tycoon/goals";
import { MISSION_METRICS, allDoneBonus, missionDone, missionPoints, type Mission, type MissionMetric } from "@game/tycoon/missions";
import {
  BANK,
  ONLINE,
  bankEligibility,
  bankOffer,
  branchCount,
  branchMods,
  buyFacility,
  buyNextLot,
  cityUnlocked,
  campaignForecast,
  emergencyCost,
  forecastServings,
  hire,
  isVisiting,
  eraOf,
  onlineOffer,
  orderCost,
  orderPlanOf,
  repayCost,
  staffPool,
  totalDebt,
  upgradeDish,
  weatherOn,
  workingReserve,
  type Failure,
  type GameState,
} from "@game/tycoon/state";
import { DisasterType, FATIGUE, isEventActive, treatCost } from "@game/tycoon/disasters";
import { canRestBreak } from "@game/tycoon/staffCare";
import { branchRating } from "@game/tycoon/rating";
import { CLOCK, PHASES, WEEKEND, eligibleRushes, gameTime, phaseAt } from "@game/tycoon/calendar";
import { RUSH_CHALLENGE, type ChallengeResult, type RushChallenge } from "@game/tycoon/rushChallenge";
import { SHOP_BY_ID, SHOP_ITEMS, canBuy, itemCash, type ShopItem, type ShopItemId } from "@game/tycoon/shop";
import { paymentProvider, priceLabel } from "@game/tycoon/payments";
import {
  DAILY_DAYS,
  REP_MAX,
  REWARDS,
  STAR_LEVELS,
  currentWeek,
  dailyPoints,
  dailyStatus,
  dishStars,
  levelPerks,
  nextStarLevel,
  pointsToNext,
  profitPoints,
  repLevel,
  repProgress,
  repThreshold,
  repTitleIndex,
  type LevelPerk,
} from "@game/tycoon/progression";
import { S, fmt, lang, onLangChange, setLang } from "@i18n/tycoon";
import { FORECAST_ACCURACY, WEATHER, isSevereWeather, suggestCounters, type WeatherCounters, type WeatherType } from "@game/tycoon/weather";
import { servingsInStock } from "@game/tycoon/ingredients";
import { EMERGENCY_SERVINGS, type OrderPlan } from "@game/tycoon/suppliers";
import { T2_CAMPAIGNS, campaignBoost, campaignStrength } from "@game/tycoon/campaigns";
import { dishRole, menuReport } from "@game/tycoon/menuReport";
import { GUEST_TYPES, type GuestTypeId } from "@game/tycoon/guests";
import { SHIFT_STARS, createShiftReportFromDayStats } from "@game/tycoon/shiftReport";
import { persistTycoon, useTycoon, type OfflineReport } from "@state/tycoon-store";
import { statementTotal, type OfflineBranch } from "@game/tycoon/ledger";
import { cashAlert, isLastOpen, recoveryPlan, rescueOffer, sellValue, type RecoveryAction } from "@game/tycoon/recovery";
import { bestTier, effectOf, limiter, preview, suggestion, tierNets, type Preview, type Purchase } from "@game/tycoon/explain";
import { checkName, isGender } from "@game/tycoon/profile";
import { DEFAULT_START, START_MODES, startSetup, type StartModeId } from "@game/tycoon/startModes";
import { emit, on, type UiTab } from "./bus";
import { cityMapSvg } from "./cityMaps";
import { loginWithGoogle, signOut } from "@sb/auth";
import { account } from "@sb/tycoonCloud";
import { ICON_HUES, icon, iconBadge as badge, type IconName } from "./icons";
import { installEmojiIcons } from "./emojiIcons";
import { DesignPanel } from "./designPanel";
import { boardAbout, boardBody, boardTabs, loadBoard, type BoardData } from "./leaderboard";
import { statisticsBody } from "./statistics";
import { AlertQueue, alertText, bannerToShow, type Tone } from "./alerts";
import { COACH_IDS, getSeen, markSeen, resetSeen, type CoachId } from "./coach";
import { financeBody, liveParts, todayNet } from "./finance";
import type { BoardType } from "@sb/leaderboards";
import { TEXT_SCALES, applyTextScale, getTextScale, parseTextScale, setTextScale } from "./textScale";
import {
  VOLUME_CHANNELS,
  getVolumes,
  isMusicEnabled,
  isSoundEnabled,
  playSfx,
  setMusicEnabled,
  setSoundEnabled,
  setVolume,
  unlockAudio,
  type VolumeChannel,
} from "../audio/soundscape";

const TABS: readonly { id: UiTab; icon: IconName; label: () => string }[] = [
  { id: "build", icon: "build", label: () => S().ui.build },
  { id: "staff", icon: "staff", label: () => S().ui.staff },
  { id: "menu", icon: "menu", label: () => S().ui.menu },
  { id: "design", icon: "design", label: () => S().design.title },
  { id: "branches", icon: "map", label: () => S().ui.map },
  { id: "goals", icon: "goals", label: () => S().ui.goals },
];

/** The dock's tabs (§3.7 U7): Bangun, Staf, Menu, Peta, Misi; Desain joins once it is released. */
function dockTabs(): (typeof TABS)[number][] {
  return TABS.filter((t) => t.id !== "design" || featureReleased("design"));
}

/** Each goal's card shows the icon of what it asks for. */
const GOAL_ICON: Readonly<Record<GoalId, IconName>> = {
  hire_waiter: "waiter",
  serve_25: "guests",
  decor_1: "interior",
  dish_star: "star",
  tables_4: "seat",
  tools_3: "tools",
  lot_2: "lot2",
  vip_1: "vip",
  serve_500: "bell",
  lot_3: "lot3",
  branch_2: "monas",
  parking_1: "parking",
  lot_4: "lot4",
  office_1: "office",
  city_bandung: "dago",
  branches_6: "pin",
  city_yogyakarta: "malioboro",
  city_surabaya: "tunjungan",
  city_bali: "seminyak",
  branch_all: "trophy",
};

/** "06:00" from a minute on the 06:00-based day scale (1560 = 02:00 next day). */
function hhmm(dayMinute: number): string {
  const m = dayMinute % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Fixed special days in the 28-day months (§4.6 rule 7). */
function specialDay(month: number, date: number): "newYear" | "independence" | null {
  if (month === 0 && date === 1) return "newYear";
  if (month === 7 && date === 17) return "independence";
  return null;
}

/** Each daily mission kind's icon ("sell" shows its dish). */
const MISSION_ICON: Readonly<Record<MissionMetric, IconName>> = {
  serve: "guests",
  rush: "flame",
  vip: "vip",
  earn: "coin",
  sell: "menu",
  tips: "coins",
  tipMoney: "chart",
  upgrade: "build",
  cook: "flask",
};

function missionTitle(m: Mission): string {
  const money = m.metric === "earn" || m.metric === "tipMoney";
  const title = fmt(S().mission[m.metric], { n: money ? formatMoney(m.target) : m.target, dish: m.dish ? DISH_BY_ID[m.dish].name : "" });
  // guest-based missions count in one branch only (A2-009), so the card says which
  return m.branch ? fmt(S().ui.missionAt, { title, branch: BRANCH_BY_ID[m.branch].name }) : title;
}

/** Changes when a mission is claimed, rerolled or replaced, or the path step moves: the Misi tab is rebuilt. */
function goalsKey(g: GameState): string {
  const day = g.missions;
  const missions = day ? `${day.date}:${day.missions.map((m) => `${m.metric}${m.claimed ? "+" : ""}`).join(",")}` : "";
  return `${missions}|${nextGoal(g)?.id ?? ""}`;
}

/** Tabs that sit with the rewards on the phone's right rail (the rest go left). */
const WORLD_TABS: ReadonlySet<string> = new Set(["branches", "goals"]);

const FOCUSABLE = "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])";

/** Keyboard-reachable controls inside `root`, in DOM order, skipping hidden ones. */
function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => !n.closest("[hidden]") && n.getClientRects().length > 0);
}

/** Focus a dialog's starting control: [data-autofocus], else its first control that isn't ✕. */
function focusFirst(layer: HTMLElement): void {
  const list = focusables(layer);
  const target =
    layer.querySelector<HTMLElement>("[data-autofocus]:not([disabled])") ?? list.find((n) => !n.classList.contains("hud-panel__close")) ?? list[0];
  target?.focus({ preventScroll: true });
}

/** A stable identity for a control that survives the HUD re-rendering its markup. */
function focusKeyOf(t: EventTarget | null): string {
  if (!(t instanceof HTMLElement)) return "";
  const d = t.dataset;
  return [d.action ?? "", d.id ?? "", d.tab ?? "", d.volume ?? "", t.id].join("|");
}

function findByFocusKey(root: HTMLElement, key: string): HTMLElement | null {
  if (!key) return null;
  return focusables(root).find((n) => focusKeyOf(n) === key) ?? null;
}

/** Give a dock button its tab colour, for the tinted "selected" background. */
function tintTab(b: HTMLElement, name: IconName): void {
  const hue = ICON_HUES[name];
  if (!hue) return;
  b.style.setProperty("--tab-hue", hue[0]);
  b.style.setProperty("--tab-ink", hue[1]);
}

/** The ✕ button shared by the panel, the map and every dialog. */
function closeButton(action: string, label: string): string {
  return `<button type="button" class="hud-panel__close" data-action="${action}" aria-label="${escapeHtml(label)}">${icon("close")}</button>`;
}

/** What a dialog in the one panel pattern holds (§3.7 U8b). `title`, `sub`, `body` and `foot` are HTML. */
interface DialogSpec {
  readonly cls: string;
  readonly id: string;
  readonly icon: IconName;
  readonly title: string;
  /** One short line under the title; longer hints go in the body as a .hud-dlg__note. */
  readonly sub?: string;
  readonly body: string;
  readonly foot?: string;
}

/**
 * The one panel pattern (§3.7 U8b): a fixed header (icon, title, one short line, ✕) that
 * never scrolls away, a scrolling body of section cards, and an optional fixed footer for
 * the main action. The ✕ also marks the dialog as one a tap outside may close.
 */
function dialog(d: DialogSpec): string {
  return `<div class="hud-modal__card hud-dlg ${d.cls}" role="dialog" aria-modal="true" aria-labelledby="${d.id}">
      <header class="hud-dlg__head">
        <span class="hud-dlg__icon">${icon(d.icon)}</span>
        <div class="hud-dlg__titles"><h2 id="${d.id}">${d.title}</h2>${d.sub ? `<p>${d.sub}</p>` : ""}</div>
        ${closeButton("modal-close", S().ui.closePanel)}
      </header>
      <div class="hud-dlg__body">${d.body}</div>
      ${d.foot ? `<footer class="hud-dlg__foot">${d.foot}</footer>` : ""}
    </div>`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function setText(node: Element | null, text: string): void {
  if (node && node.textContent !== text) node.textContent = text;
}

function branchOf(g: GameState): BranchState {
  return g.branches[g.activeBranch] ?? emptyBranch();
}


/** Tonight's net result on the closed-for-the-night banner, once the books for `day` are settled. */
/**
 * The closing card's money (§3.7 U9): sales in, then each cost out, landing on the day's
 * profit. The lines appear one after another (CSS), so the economy is something you watch.
 */
function closedResult(g: GameState, day: number, still: boolean): string {
  const st = g.lastStatement;
  if (!st || st.day !== day) return "";
  const t = statementTotal(st);
  const parts = S().finance.money.parts;
  const line = (cls: string, label: string, text: string): string => `<li class="${cls}"><span>${escapeHtml(label)}</span><b>${escapeHtml(text)}</b></li>`;
  const out = (label: string, n: number): string => (n > 0 ? line("is-out", label, `−${formatMoney(n)}`) : "");
  return `<ol class="hud-day__flow${still ? " is-still" : ""}">
    ${line("is-in", S().books.gross, `+${formatMoney(t.gross + t.tips)}`)}
    ${out(parts.cogs, t.cogs)}${out(parts.waste, t.waste)}${out(parts.marketing, t.marketing)}${out(parts.wages, t.wages)}${out(parts.rent, t.rent)}${out(parts.other, t.utilities + t.maintenance + t.cleaning + t.electricity + t.fees + t.permits)}
    ${line(`is-net ${st.net < 0 ? "is-loss" : "is-profit"}`, parts.net, formatMoney(st.net))}
  </ol>`;
}

/** Tomorrow's stock order row, once tonight's restock is settled. */
function closedRestock(g: GameState, day: number): string {
  const st = g.lastStatement;
  if (!st || st.day !== day) return "";
  const t = statementTotal(st);
  return t.restock > 0 ? orderRow(g, `−${formatMoney(t.restock)}`) : "";
}

/** A titled block of the closing card. */
function daySection(title: string, body: string): string {
  return body.trim() === "" ? "" : `<section class="hud-day__sec"><h4>${escapeHtml(title)}</h4>${body}</section>`;
}

/** The closing card's menu report in one line (§8.4): the best group's dishes, and a button to the full report. */
function menuLine(g: GameState, day: number): string {
  const b = g.branches[g.activeBranch];
  const st = g.lastStatement?.day === day ? g.lastStatement.branches[g.activeBranch] : undefined;
  if (!b || !st?.dishes) return "";
  const lines = menuReport(st.dishes, menuOf(b, g.menu), g.menu);
  const m = S().menuBoard;
  const group = (["star", "workhorse", "puzzle", "dog"] as const).find((k) => lines.some((l) => l.group === k));
  if (!group) return "";
  const dishes = lines.filter((l) => l.group === group).map((l) => DISH_BY_ID[l.dish].name).join(", ");
  return `<p class="hud-order-row"><span>${escapeHtml(fmt(m.line, { group: m.group[group], dishes }))}</span>
    <button type="button" class="btn hud-order-row__btn" data-action="menu-report">${escapeHtml(m.open)}</button></p>`;
}

/** The closing card's campaign lines (§7.4): the report of one that ended today, and tomorrow's. */
function campaignLines(g: GameState, day: number): string {
  const c = S().campaign;
  const b = g.branches[g.activeBranch];
  if (!b) return "";
  const done = b.lastCampaign?.endDay === day ? b.lastCampaign : undefined;
  const net = done ? done.contribution - done.cost : 0;
  const report = done
    ? `<p class="hud-day__campaign ${net >= 0 ? "is-profit" : "is-loss"}">${escapeHtml(fmt(c.report, { name: c.name[done.id], guests: done.extraGuests, money: formatMoney(net) }))}</p>`
    : "";
  const next = b.campaign && campaignBoost(b.campaign, day + 1) > 1 ? `<p class="hud-day__campaign">${escapeHtml(fmt(c.tomorrow, { name: c.name[b.campaign.id] }))}</p>` : "";
  return report + next;
}

/** Tonight's stock order in one line with its plan and a button to change it (§9 Persiapan). */
function orderRow(g: GameState, money: string): string {
  const o = S().order;
  const b = g.branches[g.activeBranch];
  if (!b) return "";
  const plan = orderPlanOf(b);
  return `<p class="hud-order-row"><span>${escapeHtml(fmt(o.row, { level: o.level[plan.level].name, supplier: o.supplier[plan.supplier].name, money }))}</span>
    <button type="button" class="btn hud-order-row__btn" data-action="prep-order">${escapeHtml(o.open)}</button></p>`;
}

/** A weather's emoji: the name and its effect always go with it in text (§3.7: never colour or icon alone). */
const WEATHER_EMOJI: Readonly<Record<WeatherType, string>> = {
  cerah: "☀️",
  berawan: "☁️",
  hujan_ringan: "🌦️",
  hujan_deras: "🌧️",
  badai: "⛈️",
  gelombang_panas: "🔥",
  banjir: "🌊",
};

/** What a weather does, from its data (§4.8): "tamu −15%", "minuman es ×1,5", or no effect. */
function weatherEffect(w: WeatherType): string {
  const c = S().calendar;
  const d = WEATHER[w];
  const parts: string[] = [];
  if (d.arrivalsMult !== 1) {
    const pct = Math.round((d.arrivalsMult - 1) * 100);
    parts.push(fmt(c.effectGuests, { pct: `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%` }));
  }
  if (d.coldDrinkMult !== 1) parts.push(fmt(c.effectDrinks, { x: d.coldDrinkMult.toLocaleString(lang() === "id" ? "id-ID" : "en-US") }));
  return parts.length > 0 ? parts.join(", ") : c.effectNone;
}

function closedStarsHtml(g: GameState, day: number): string {
  const c = S().calendar;
  const d = g.dayStats;
  if (d.day !== day || d.served + d.walkouts <= 0) return "";
  const r = createShiftReportFromDayStats(d);
  const why = r.stars === 3 ? c.starsWhy.all : r.walkoutRate > SHIFT_STARS.walkoutThreshold ? c.starsWhy.walkouts : c.starsWhy.satisfaction;
  return `<p class="hud-day__stars"><span class="hud-day__pips" aria-label="${escapeHtml(`${c.starsLabel}: ${r.stars}/3`)}">${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)}</span>
      <small>${escapeHtml(why)}${r.repPoints > 0 ? ` · ${escapeHtml(fmt(c.starsPoints, { points: r.repPoints }))}` : ""}</small></p>`;
}

/**
 * The closing card's shift (§4, §3.1): the day's stars and why, tomorrow's forecast
 * for this branch, and *Lanjut* / *Istirahat*.
 */
function closedShift(g: GameState, day: number, resting: boolean): string {
  const c = S().calendar;
  const d = g.dayStats;
  const stars = `<div data-day-stars>${closedStarsHtml(g, day)}</div>`;
  const gone = d.day === day ? (d.soldOut ?? []) : [];
  // §8.4: sold out after strong demand (it sold at least its forecast) is good news; short stock isn't
  const sold = g.lastStatement?.day === day ? (g.lastStatement.branches[g.activeBranch]?.dishes ?? {}) : {};
  const want = forecastServings(g, g.activeBranch, day);
  const why = (id: DishId): string => fmt((sold[id]?.n ?? 0) >= Math.floor(want[id] ?? 0) ? S().menuBoard.soldOutBusy : S().menuBoard.soldOutShort, { dish: DISH_BY_ID[id].name });
  const soldOut = gone.length > 0 ? `<p class="hud-day__soldout">🚫 ${escapeHtml(gone.map(why).join(" · "))}</p>` : "";
  const w = weatherOn(g, g.activeBranch, day + 1).forecast;
  const besok = `<p class="hud-day__besok"><b>${WEATHER_EMOJI[w]} ${escapeHtml(fmt(c.besok, { weather: c.weather[w], effect: weatherEffect(w) }))}</b>
    <small>${escapeHtml(fmt(c.forecastNote, { pct: Math.round(FORECAST_ACCURACY * 100) }))}</small></p>`;
  const actions = resting
    ? `<p class="hud-day__resting">${escapeHtml(c.resting)}</p><div class="hud-day__actions"><button type="button" class="btn btn--gold" data-action="start-day">${escapeHtml(c.startNow)} ▶</button></div>`
    : `<div class="hud-day__actions"><button type="button" class="btn btn--gold" data-action="start-day">${escapeHtml(c.startNow)} ▶</button><button type="button" class="btn" data-action="rest-night">${escapeHtml(c.rest)}</button></div>`;
  // what happened (stars, shortages, menu report), then what to do before tomorrow
  const review = daySection(c.secReview, stars + soldOut + menuLine(g, day) + campaignLines(g, day));
  const tomorrow = daySection(c.secTomorrow, closedRestock(g, day) + besok);
  return review + tomorrow + actions;
}

/** The price tier switch's faces (§3.7 U4): shape and words, not colour alone. */
const TIER_EMOJI: Readonly<Record<PriceTier, string>> = { murah: "🙂", normal: "😊", mahal: "🤩" };

/** A starting mode's cash and loan, as its card shows them. */
function startLine(id: StartModeId, debt: boolean): string {
  const t = S().ui.start;
  const s = startSetup(id, debt);
  return s.loan
    ? fmt(t.withLoan, { cash: formatMoney(s.cash), loan: formatMoney(s.loan.balance), installment: formatMoney(s.loan.installment) })
    : fmt(t.noLoan, { cash: formatMoney(s.cash) });
}

function prevCity(city: CityId): CityId | undefined {
  const idx = CITIES.findIndex((c) => c.id === city);
  return CITIES[idx - 1]?.id;
}

/** Turn a failed action into a sentence for the player. */
export function reasonText(f: Failure): string {
  const s = S();
  const vars: Record<string, string> = {};
  if (f.lot) vars.lot = s.lot[f.lot];
  if (f.city) vars.city = CITY_BY_ID[f.city].name;
  // placement and level problems say exactly what is wrong
  if (f.reason === "badSpot" && f.spot) return s.design.spot[f.spot];
  if (f.reason === "repLow" && f.rep) return fmt(s.design.needRep, { n: f.rep });
  return fmt(s.reason[f.reason], vars);
}

interface Card {
  readonly node: HTMLElement;
  readonly refresh: (g: GameState) => void;
}

/** Cash to keep for running the warung (state.ts `workingReserve`), refreshed with the HUD. */
let reserveNow = 0;

function priceButton(btn: HTMLButtonElement, opts: { label: string; cost?: number; money: number; disabled?: boolean }): void {
  const affordable = opts.cost === undefined || opts.money >= opts.cost;
  // allowed, but say so: spending this leaves less than two days of running costs (§7.1)
  const dips = affordable && opts.cost !== undefined && !opts.disabled && opts.money - opts.cost < reserveNow;
  const label = opts.cost === undefined ? opts.label : `${opts.label} · ${formatMoney(opts.cost)}${dips ? " ⚠" : ""}`;
  setText(btn, label);
  btn.disabled = Boolean(opts.disabled) || !affordable;
  btn.classList.toggle("is-poor", !affordable && !opts.disabled);
  btn.classList.toggle("is-reserve", dips);
  btn.title = dips ? S().books.reserveWarn : "";
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly top: HTMLElement;
  private readonly brand: HTMLButtonElement;
  private readonly stats: HTMLElement;
  private readonly goalBar: HTMLElement;
  /** goalsKey of the Misi tab as built. */
  private goalsKey = "";
  /** True while `open` builds a panel (its own refreshes mustn't rebuild it again). */
  private opening = false;
  private readonly rep: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly panelTitle: HTMLElement;
  private readonly panelBody: HTMLElement;
  private readonly dock: HTMLElement;
  private readonly toasts: HTMLElement;
  private readonly modal: HTMLElement;
  /** Shown while the warung is closed for the night: the day's summary (§4.6 rule 8). */
  private readonly dayBanner: HTMLElement;
  private readonly map: HTMLElement;
  private readonly visit: HTMLElement;
  private readonly rushBanner: HTMLElement;
  /** The active event in the branch on screen (gameplay-loop.md §10.3). */
  private readonly eventBanner: HTMLElement;
  private rush: { id: RushId; endAt: number; total: number } | null = null;
  /** The rush as a challenge (scene → bus); `cleared` keeps a win on the banner until the rush ends. */
  private challenge: RushChallenge | null = null;
  private challengeCleared = false;
  private challengeKey = "";
  private tab: UiTab | null = null;
  private menuSub: "dishes" | "ops" = "dishes";
  private cards: Card[] = [];
  private mapCards: Card[] = [];
  private mapCity: CityId = "jakarta";
  private mapSelected: BranchId | null = null;
  private lastErrorAt = 0;
  /** The Design tab's content; collapses the panel to a slim bar while placing things. */
  private readonly design = new DesignPanel({ setPeek: (on) => this.panel.classList.toggle("is-peek", on) });
  /** The open leaderboard board, what it last loaded, and a counter so a slow load can't overwrite a newer one. */
  private board: BoardType = "lifetime";
  private boardData: BoardData = { kind: "loading" };
  private boardRequest = 0;

  constructor(mount: HTMLElement) {
    applyTextScale(getTextScale());
    this.root = el("div", "hud");
    this.top = el("header", "hud-top");
    this.brand = el("button", "hud-brand");
    this.brand.type = "button";
    this.brand.dataset.action = "map";
    this.stats = el("div", "hud-top__right");
    this.goalBar = el("div", "hud-goal");
    this.rep = el("button", "hud-rep");
    this.rep.type = "button";
    this.rep.dataset.action = "rep-info";
    this.dock = el("nav", "hud-dock");
    this.panel = el("aside", "hud-panel");
    this.panel.setAttribute("aria-hidden", "true");
    this.panel.setAttribute("aria-labelledby", "hud-panel-title");
    const head = el("header", "hud-panel__head");
    this.panelTitle = el("h2");
    this.panelTitle.id = "hud-panel-title";
    // focus lands on the title when the panel opens, so it is announced and Tab goes inside
    this.panelTitle.tabIndex = -1;
    const close = el("button", "hud-panel__close", icon("close"));
    close.type = "button";
    close.dataset.action = "close";
    head.append(this.panelTitle, close);
    this.panelBody = el("div", "hud-panel__body");
    this.panel.append(head, this.panelBody);
    this.toasts = el("div", "hud-toasts");
    this.toasts.setAttribute("role", "status");
    this.toasts.setAttribute("aria-live", "polite");
    this.modal = el("div", "hud-modal");
    this.modal.setAttribute("aria-hidden", "true");
    this.map = el("section", "hud-map");
    this.map.setAttribute("aria-hidden", "true");
    this.visit = el("section", "hud-visit");
    this.visit.hidden = true;
    this.rushBanner = el("div", "hud-rush");
    this.rushBanner.hidden = true;
    this.rushBanner.setAttribute("role", "status");

    // Top-left: brand + rep side-by-side in an identity row, next mission below. Top-right: single clean bar.
    // The rush / closing / event banners sit cleanly in center without squeezing the corners.
    const left = el("div", "hud-top__left");
    const identity = el("div", "hud-top__identity");
    identity.append(this.brand, this.rep);
    left.append(identity, this.goalBar);
    this.eventBanner = el("div", "hud-event");
    this.eventBanner.hidden = true;
    this.eventBanner.setAttribute("role", "status");
    this.dayBanner = el("div", "hud-day");
    this.dayBanner.hidden = true;
    this.dayBanner.setAttribute("role", "status");
    const center = el("div", "hud-top__center");
    center.append(this.dayBanner, this.rushBanner, this.eventBanner);
    this.top.append(left, center, this.stats);

    this.root.append(this.top, this.visit, this.dock, this.panel, this.map, this.toasts, this.modal);
    mount.append(this.root);
    // one icon style: emoji in panel text become the game's own icons
    installEmojiIcons(this.root);

    this.renderChrome();
    this.watchLayout();
    this.watchLayers();
    // the first-time tip follows its target as panels scroll or the window resizes (§3.7 U8a)
    document.addEventListener("scroll", () => this.placeCoach(), { capture: true, passive: true });
    window.addEventListener("resize", () => this.placeCoach());
    // a tap outside closes what's open (§3.7 U8b): the ☰ menu, a dialog with a ✕, the side panel
    let downOnBackdrop = false;
    let worldDown: { x: number; y: number } | null = null;
    document.addEventListener("pointerdown", (e) => {
      const target = e.target as Node;
      const more = this.top.querySelector<HTMLDetailsElement>("details.hud-more");
      if (more?.open && !more.contains(target)) more.open = false;
      downOnBackdrop = target === this.modal;
      worldDown = this.root.contains(target) ? null : { x: e.clientX, y: e.clientY };
    });
    // a tap on the world (outside every HUD element) closes the side panel; a drag pans the
    // camera and leaves it open, and renovating needs those taps
    document.addEventListener("pointerup", (e) => {
      const tap = worldDown && Math.hypot(e.clientX - worldDown.x, e.clientY - worldDown.y) < 8;
      worldDown = null;
      if (!tap || !this.tab || this.tab === "design") return;
      // the same tap may open a panel in the world (a plot for sale): leave that one open
      const opened = this.opened;
      window.setTimeout(() => {
        if (this.opened === opened && this.tab && this.modal.getAttribute("aria-hidden") !== "false") this.open(null);
      }, 60);
    });
    this.modal.addEventListener("click", (e) => {
      // pressed and released on the backdrop itself, so a drag out of the card doesn't close it
      if (e.target !== this.modal || !downOnBackdrop || !this.modal.querySelector("[data-action=modal-close]")) return;
      playSfx("close");
      this.modal.setAttribute("aria-hidden", "true");
    });

    this.root.addEventListener("click", (e) => this.onClick(e));
    this.root.addEventListener("focusin", (e) => {
      this.focusKey = focusKeyOf(e.target);
    });
    this.root.addEventListener("input", (e) => this.onVolume(e, false));
    this.root.addEventListener("change", (e) => this.onVolume(e, true));
    window.addEventListener("keydown", (e) => this.onKey(e));
    on("open", ({ tab, focus }) => this.open(tab, focus));
    on("rush", ({ rush }) => this.setRush(rush));
    on("challenge", ({ challenge, result }) => this.setChallenge(challenge, result));
    // A reload can restore a rush in the scene before this HUD exists: ask for what is on now.
    emit("rush-sync", {});
    on("rep-up", ({ level }) => this.celebrate(level));
    on("disaster", ({ branchId }) => {
      const s = S().ui;
      this.toast(fmt(s.eventStarted, { title: s.eventBurnoutTitle, branch: BRANCH_BY_ID[branchId].name }), "error");
      playSfx("deny");
      this.refresh();
    });
    on("cloud-loaded", () => {
      this.toast(S().ui.cloudLoaded, "info");
      this.showPendingOffline();
      this.refresh();
    });
    on("recovery", ({ active }) => {
      this.toast(active ? S().finance.started : S().finance.ended, active ? "error" : "good");
      this.refresh();
    });
    on("loan", ({ kind, amount, left }) => {
      const b = S().books;
      if (kind === "repaid") this.toast(b.loanRepaid, "good");
      else if (kind === "paid") this.toast(fmt(b.loanPaid, { money: formatMoney(amount), left: formatMoney(left) }), "info");
      else this.toast(fmt(b.loanDelayed, { money: formatMoney(amount) }), "error");
      this.refresh();
    });
    on("day-closed", ({ statement }) => {
      const b = S().books;
      const text = fmt(statement.net >= 0 ? b.closedProfit : b.closedLoss, { n: statement.day, money: formatMoney(Math.abs(statement.net)) });
      this.toast(text, statement.net >= 0 ? "good" : "error");
      this.pulseCash();
      this.refresh();
    });
    on("fatigue", ({ branchId, level }) => {
      this.toast(fmt(S().ui.fatigueWarn, { branch: BRANCH_BY_ID[branchId].name, pct: level }), "info");
      this.refresh();
    });
    on("star-up", ({ dish, stars }) => {
      this.toast(fmt(S().ui.starUp, { name: DISHES.find((d) => d.id === dish)?.name ?? "", n: stars }), "good");
      playSfx("levelup");
    });
    onLangChange(() => {
      this.renderChrome();
      this.renderRush();
      if (this.tab && this.tab !== "branches") this.open(this.tab);
      if (this.map.getAttribute("aria-hidden") === "false") this.renderMap();
      const off = useTycoon.getState().offline;
      const dialogOpen = this.modal.getAttribute("aria-hidden") === "false";
      if (this.modal.querySelector(".hud-settings") && dialogOpen) this.showSettings();
      if (this.modal.querySelector(".hud-board") && dialogOpen) this.renderLeaderboard();
      if (this.modal.querySelector(".hud-stats") && dialogOpen) this.showStatistics();
      if (this.modal.querySelector(".hud-finance") && dialogOpen) this.showFinance();
      if (this.modal.querySelector(".hud-calendar") && dialogOpen) this.showCalendar();
      const profileOpen = this.modal.querySelector(".hud-profile");
      if (profileOpen && this.modal.getAttribute("aria-hidden") === "false") this.showProfile(!useTycoon.getState().game.profile);
      else if (off && this.modal.getAttribute("aria-hidden") === "false") this.showOffline(off);
    });

    if (!useTycoon.getState().game.profile) this.showProfile(true);
    else this.showPendingOffline();

    // warn once when saving on this device starts failing (gameplay-loop.md §0.1 E)
    useTycoon.subscribe((st, prev) => {
      if (prev.localSaveOk && !st.localSaveOk) this.toast(S().ui.localSaveFailed, "error");
    });

    // Event-driven: redraw when the game state changes, coalesced to at most once a frame.
    // A slow clock covers the purely time-based bits (rush countdown, today's gift).
    useTycoon.subscribe(() => this.scheduleRefresh());
    window.setInterval(() => this.scheduleRefresh(), 1000);
    this.refresh();
  }

  private refreshQueued = false;

  private scheduleRefresh(): void {
    if (this.refreshQueued) return;
    this.refreshQueued = true;
    requestAnimationFrame(() => {
      this.refreshQueued = false;
      this.refresh();
    });
  }

  // ----------------------------------------------------------------- focus

  /** The control focused last, as "action|id|tab|volume", to find it again after a re-render. */
  private focusKey = "";
  private readonly layerState = new Map<HTMLElement, { open: boolean; back: HTMLElement | null }>();

  /**
   * The map and the dialog layer behave as a stack over the game: opening one
   * moves focus into it, focus stays inside while it is open, and closing it
   * hands focus back to whatever had it before.
   */
  private watchLayers(): void {
    for (const layer of [this.map, this.modal]) {
      this.layerState.set(layer, { open: false, back: null });
      new MutationObserver(() => this.onLayerChange(layer)).observe(layer, {
        attributes: true,
        attributeFilter: ["aria-hidden"],
        childList: true,
      });
    }
  }

  private onLayerChange(layer: HTMLElement): void {
    const st = this.layerState.get(layer);
    if (!st) return;
    const open = layer.getAttribute("aria-hidden") === "false";
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (open && !st.open) {
      st.open = true;
      st.back = active && !layer.contains(active) ? active : null;
      focusFirst(layer);
    } else if (open) {
      // re-rendered while open (a toggle in Settings): keep focus on the same control
      if (!active || !layer.contains(active)) {
        const again = findByFocusKey(layer, this.focusKey);
        if (again) again.focus({ preventScroll: true });
        else focusFirst(layer);
      }
    } else if (st.open) {
      st.open = false;
      const back = st.back;
      st.back = null;
      const lost = !active || active === document.body || layer.contains(active);
      if (lost && back?.isConnected) back.focus({ preventScroll: true });
    }
  }

  /** The topmost open layer, which keeps keyboard focus to itself. */
  private topLayer(): HTMLElement | null {
    if (this.modal.getAttribute("aria-hidden") === "false") return this.modal;
    if (this.map.getAttribute("aria-hidden") === "false") return this.map;
    return null;
  }

  /** Static chrome that only changes with the language. */
  private renderChrome(): void {
    const s = S().ui;
    document.documentElement.lang = lang();
    this.brand.title = s.mapButton;
    this.brand.innerHTML = `
      <img class="hud-brand__mark" src="/assets/brand/juragan-logo.png" alt="" width="40" height="40" />
      <span class="hud-brand__text"><span class="hud-brand__name"><b data-warung-name>Juragan</b><span class="hud-rating" data-rating hidden></span></span><small>${icon("pin")}<span data-branch></span></small></span>`;
    const tool = (action: string, name: IconName, label: string): string =>
      `<button type="button" class="hud-tool" data-action="${action}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon(name)}</button>`;
    this.stats.innerHTML = `
      <button type="button" class="hud-res" data-action="finance" title="${escapeHtml(S().finance.money.open)}">
        <span class="hud-res__coin">${icon("coin")}</span>
        <span class="hud-res__nums">
          <b data-money></b>
          <small class="hud-res__rate"><span data-trend aria-hidden="true"></span><span data-rate></span> ${escapeHtml(S().finance.money.chipToday)}</small>
        </span>
        <span class="hud-res__alert" data-cash-alert hidden><span aria-hidden="true">⚠</span><span class="hud-sr" data-cash-alert-text></span></span>
      </button>
      <button type="button" class="hud-clock" data-action="calendar">
        <span class="hud-clock__icon" data-clock-icon></span>
        <span class="hud-clock__text"><b data-clock-time></b><small><span data-clock-wd></span><span class="hud-clock__phase" data-clock-phase></span></small></span>
        <span class="hud-clock__weather" data-clock-weather aria-hidden="true"></span>
      </button>
      <div class="hud-tools">
        <button type="button" class="hud-tool hud-tool--gift" data-action="daily" aria-label="${escapeHtml(s.dailyTitle)}" title="${escapeHtml(s.dailyTitle)}">${icon("gift")}<i class="hud-gift__dot" data-gift-dot></i></button>
        ${tool("shop", "shop", s.shopTitle)}
        <details class="hud-more">
          <summary class="hud-tool" aria-label="${escapeHtml(s.moreMenu)}" title="${escapeHtml(s.moreMenu)}"><span aria-hidden="true">☰</span></summary>
          <div class="hud-more__menu">
            <button type="button" data-action="open-loans">${icon("coin")}<span>${escapeHtml(s.moreMenu ? S().finance.money.loansMenu : "Pinjaman")}</span></button>
            <button type="button" data-action="leaderboard">${icon("trophy")}<span>${escapeHtml(s.leaderboardTitle)}</span></button>
            <button type="button" data-action="statistics">${icon("chart")}<span>${escapeHtml(s.statisticsTitle)}</span></button>
            <button type="button" data-action="settings">${icon("settings")}<span>${escapeHtml(s.settingsTitle)}</span></button>
            <button type="button" data-action="guide">${icon("star")}<span>${escapeHtml(S().coach.guide)}</span></button>
          </div>
        </details>
      </div>`;
    this.visit.innerHTML = `
      <div class="hud-visit__text"><b>${icon("pin")}<span data-visit-title></span></b><small data-visit-note></small></div>
      <div class="hud-visit__actions">
        <button type="button" class="btn" data-action="branch-open" data-visit-open></button>
        <button type="button" class="btn btn--ghost" data-action="home">${escapeHtml(s.backHome)}</button>
      </div>`;
    this.rep.innerHTML = `
      <span class="hud-rep__lv" data-rep-lv></span>
      <span class="hud-rep__body"><b data-rep-title></b><span class="hud-rep__bar"><i data-rep-bar></i></span><small data-rep-bonus></small></span>`;
    this.rep.title = s.repHint;
    this.goalBar.innerHTML = `<span class="hud-goal__tag">${icon("goals")}${escapeHtml(s.nextGoal)}</span><span data-goal-title></span><button type="button" data-action="claim-goal" class="btn btn--gold"></button>`;
    this.dock.setAttribute("aria-label", s.dockLabel);
    const tabButton = (t: (typeof TABS)[number], i: number): HTMLElement => {
      const b = el("button", "hud-dock__btn", `<span>${icon(t.icon)}</span><small>${escapeHtml(t.label())}</small>`);
      b.type = "button";
      b.dataset.tab = t.id;
      b.title = `${t.label()} (${i + 1})`;
      b.setAttribute("aria-keyshortcuts", String(i + 1));
      tintTab(b, t.icon);
      if (t.id === "design" && !featureReleased("design")) {
        // still opens: the panel explains what's coming instead of showing nothing
        b.classList.add("is-soon");
        b.title = `${t.label()} · ${s.comingSoon}`;
        b.querySelector("span")?.insertAdjacentHTML("beforeend", `<i class="hud-dock__soon" aria-hidden="true">${escapeHtml(s.soonShort)}</i>`);
      }
      return b;
    };
    // Two groups: running the warung (left rail on phones) and the world (right rail).
    // On wider screens both flow as one bar, same order. Hadiah and Toko sit in the top tools (§3.7 U7).
    const manage = el("div", "hud-dock__group hud-dock__group--manage");
    const world = el("div", "hud-dock__group hud-dock__group--world");
    dockTabs().forEach((t, i) => (WORLD_TABS.has(t.id) ? world : manage).append(tabButton(t, i)));
    this.dock.replaceChildren(manage, world);
    this.panel.querySelector(".hud-panel__close")?.setAttribute("aria-label", s.closePanel);
  }

  /**
   * Publish how much room the top cluster and the dock take as CSS variables, so the
   * panel, toasts and banners sit clear of them on every layout without magic numbers.
   */
  private watchLayout(): void {
    const measure = (): void => {
      const hud = this.root.getBoundingClientRect();
      if (hud.height === 0) return;
      // Top right edge sets desktop panel top; on phone layouts left/identity/stats use display:contents.
      const right = this.stats.getBoundingClientRect();
      const topEdge = right.height > 0 ? right.bottom : this.top.getBoundingClientRect().bottom;
      const dock = this.dock.getBoundingClientRect();
      this.root.style.setProperty("--hud-top-h", `${Math.round(topEdge - hud.top)}px`);
      this.root.style.setProperty("--hud-top-full", `${Math.round(this.top.getBoundingClientRect().bottom - hud.top)}px`);
      this.root.style.setProperty("--hud-dock-h", `${Math.round(hud.bottom - dock.top)}px`);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(this.root);
    ro.observe(this.top);
    ro.observe(this.dock);
    measure();
  }

  /** Escape backs out of whatever is on top: a dismissable dialog, then the map, then the panel. */
  private onKey(e: KeyboardEvent): void {
    const layer = this.topLayer();
    if (e.key === "Tab" && layer) {
      this.trapTab(e, layer);
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
      this.moveInDock(e);
      return;
    }
    // 1–5 open the dock tabs (keyboard players), unless typing or a dialog is up
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if (!layer && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && /^[1-9]$/.test(e.key)) {
      const t = dockTabs()[Number(e.key) - 1];
      if (t) {
        e.preventDefault();
        if (t.id === "branches") this.toggleMap();
        else this.open(this.tab === t.id ? null : t.id);
      }
      return;
    }
    if (e.key !== "Escape") return;
    if (this.coachEl) {
      this.endCoach(true);
      return;
    }
    const more = this.top.querySelector<HTMLDetailsElement>("details.hud-more");
    if (more?.open) {
      more.open = false;
      more.querySelector("summary")?.focus();
      return;
    }
    if (this.modal.getAttribute("aria-hidden") === "false") {
      // The first-play profile form has no close button and must be filled in.
      if (this.modal.querySelector("[data-action=modal-close]")) this.modal.setAttribute("aria-hidden", "true");
      return;
    }
    if (this.map.getAttribute("aria-hidden") === "false") this.toggleMap(false);
    else if (this.tab) this.open(null);
  }

  /** Keep Tab cycling inside the open dialog or map. */
  private trapTab(e: KeyboardEvent, layer: HTMLElement): void {
    const list = focusables(layer);
    const first = list[0];
    const last = list[list.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !layer.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /** Arrow keys walk the dock like a toolbar (wrapping), Home/End jump to its ends. */
  private moveInDock(e: KeyboardEvent): void {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !this.dock.contains(active)) return;
    const list = focusables(this.dock);
    const i = list.indexOf(active);
    if (i < 0) return;
    e.preventDefault();
    const n = list.length;
    const next = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + n) % n;
    list[next]?.focus();
  }

  // ------------------------------------------------------------- top level

  private refresh(): void {
    const st = useTycoon.getState();
    const g = st.game;
    const s = S();
    const def = BRANCH_BY_ID[g.activeBranch];
    reserveNow = workingReserve(g);
    this.renderCash(g);
    this.refreshFinance(g);
    this.placeCoach();

    setText(this.top.querySelector("[data-branch]"), `${def.name}, ${CITY_BY_ID[def.city].name}`);
    setText(this.top.querySelector("[data-money]"), formatMoney(g.money));
    setText(this.top.querySelector("[data-warung-name]"), g.profile?.name ?? "Juragan");
    const ratingChip = this.top.querySelector<HTMLElement>("[data-rating]");
    const here = g.branches[g.activeBranch];
    if (ratingChip) {
      ratingChip.hidden = !here;
      if (here) {
        const r = branchRating(here.reviews).toFixed(1);
        setText(ratingChip, fmt(s.ui.ratingChip, { r }));
        ratingChip.title = fmt(s.ui.ratingAbout, { r, n: here.reviews?.length ?? 0 });
      }
    }

    // reputation and today's gift
    const lv = repLevel(g.juraganPoints);
    setText(this.rep.querySelector("[data-rep-lv]"), fmt(s.ui.repLevel, { n: lv }));
    setText(this.rep.querySelector("[data-rep-title]"), s.ui.repTitles[repTitleIndex(lv)] ?? "");
    const pts = Math.floor(g.juraganPoints).toLocaleString(lang() === "id" ? "id-ID" : "en-US");
    const next = Math.ceil(repThreshold(lv + 1)).toLocaleString(lang() === "id" ? "id-ID" : "en-US");
    setText(this.rep.querySelector("[data-rep-bonus]"), lv >= REP_MAX ? fmt(s.ui.repPointsMax, { pts }) : fmt(s.ui.repPoints, { pts, next }));
    const bar = this.rep.querySelector<HTMLElement>("[data-rep-bar]");
    if (bar) bar.style.width = `${(lv >= REP_MAX ? 1 : repProgress(g.juraganPoints)) * 100}%`;
    const dot = this.top.querySelector<HTMLElement>("[data-gift-dot]");
    if (dot) dot.hidden = !dailyStatus(g.daily, Date.now()).available;

    const visiting = isVisiting(g);
    this.refreshVisit(g, visiting);

    const goal = nextGoal(g);
    this.goalBar.hidden = !goal;
    if (goal) {
      setText(this.goalBar.querySelector("[data-goal-title]"), s.goal[goal.id]);
      const btn = this.goalBar.querySelector<HTMLButtonElement>("[data-action=claim-goal]");
      const done = goal.done(g);
      if (btn) {
        btn.hidden = !done;
        btn.dataset.id = goal.id;
        setText(btn, fmt(s.ui.claimReward, { amount: formatMoney(goal.reward) }));
      }
      this.goalBar.classList.toggle("is-done", done);
    }

    this.renderEvent(g);
    this.renderClock(g);
    this.arrangeBanners();

    const mapOpen = this.map.getAttribute("aria-hidden") === "false";
    this.root.classList.toggle("has-panel", this.panel.getAttribute("aria-hidden") === "false");
    this.root.classList.toggle("has-map", mapOpen);
    const panelOpen = this.panel.getAttribute("aria-hidden") === "false";
    for (const btn of this.dock.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
      // only a tab whose panel (or the map) is on screen is lit; a closed panel leaves none
      const active = mapOpen ? btn.dataset.tab === "branches" : panelOpen && btn.dataset.tab === this.tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    const step = nextGoal(g);
    const claimable = Boolean(step?.done(g)) || Boolean(g.missions?.missions.some((m) => !m.claimed && missionDone(m)));
    this.dock.querySelector("[data-tab=goals]")?.classList.toggle("has-badge", claimable);

    this.tickRush();
    for (const c of this.cards) c.refresh(g);
    if (this.tab === "goals" && !this.opening && goalsKey(g) !== this.goalsKey) {
      // a claimed mission leaves the list; keep focus inside the panel
      const hadFocus = this.panel.contains(document.activeElement);
      this.open("goals");
      if (hadFocus && !this.panel.contains(document.activeElement)) this.panelTitle.focus({ preventScroll: true });
      return;
    }
    this.design.refresh(g);
    if (mapOpen) for (const c of this.mapCards) c.refresh(g);

    if (st.lastError && st.lastError.at !== this.lastErrorAt) {
      this.lastErrorAt = st.lastError.at;
      this.toast(reasonText(st.lastError.failure), "error");
      playSfx("deny");
    }
  }

  /**
   * The branch's staff state (gameplay-loop.md §10.3.1): a burnout or a rotating break with its
   * time left, or a fatigue warning. Says honestly whether the kitchen is the bottleneck and
   * offers only the responses that can be used now (never "hire" when chefs are at the cap).
   */
  /**
   * One banner at a time (§3.7 U6): a rush first (it runs on a timer), then an event, then
   * the closed-for-the-night card. A waiting banner keeps its content and returns when the
   * one ahead of it clears.
   */
  private arrangeBanners(): void {
    const order = [this.rushBanner, this.eventBanner, this.dayBanner];
    const show = bannerToShow(order.map((b) => !b.hidden));
    order.forEach((b, i) => b.classList.toggle("is-waiting", !b.hidden && i !== show));
  }

  private renderEvent(g: GameState): void {
    const now = Date.now();
    const s = S().ui;
    const b = g.branches[g.activeBranch];
    const e = g.activeDisasters.find((x) => x.branchId === g.activeBranch && isEventActive(x, now));
    const fatigue = Math.round(g.kitchenFatigue[g.activeBranch] ?? 0);
    const warn = !e && b && fatigue >= (FATIGUE.warnAt[0] ?? 70);
    this.eventBanner.hidden = !e && !warn;
    if (!b || (!e && !warn)) {
      this.eventKey = "";
      return;
    }
    const burnout = e?.type === DisasterType.STAFF_BURNOUT;
    const onBreak = e?.type === DisasterType.STAFF_BREAK;
    const live = branchMods(g, g.activeBranch, now);
    const t = throughput(branchParams(b, g.menu, g.activeBranch, 1, { ...live, arrivals: live.arrivals * CLOCK.traffic[phaseAt(g.worldMinutes)] }));
    const tight = t.bottleneck === "kitchen";
    const roomForChef = b.chefs < staffCap("chef", b);
    const canBreak = canRestBreak(g, g.activeBranch, now);
    const cost = treatCost(ratePerMin(b, g.menu, g.activeBranch));
    const key = [e?.type ?? "warn", e?.treated, tight, roomForChef, canBreak, formatMoney(cost), lang()].join("|");
    if (key !== this.eventKey) {
      this.eventKey = key;
      const pct = Math.round((1 - (e ? live.cookSpeed : 1)) * 100);
      let title = s.eventBurnoutTitle;
      let line = `${escapeHtml(fmt(s.eventBurnoutEffect, { pct }))} · <span data-event-left></span>`;
      let fix = roomForChef ? s.eventBurnoutFix : s.eventBurnoutFixFull;
      if (onBreak) {
        title = s.eventBreakTitle;
        fix = s.eventBreakFix;
      } else if (!e) {
        title = fmt(s.fatigueTitle, { pct: fatigue });
        line = escapeHtml(s.fatigueFix);
        fix = "";
      }
      const note = burnout ? `<small class="hud-event__note">${escapeHtml(tight ? s.eventBurnoutTight : s.eventBurnoutLoose)}</small>` : "";
      const actions = [
        !onBreak && canBreak ? `<button type="button" class="hud-event__btn" data-action="staff-break">${escapeHtml(s.actionBreak)}</button>` : "",
        burnout && !e?.treated
          ? `<button type="button" class="hud-event__btn" data-action="staff-treat"${g.money < cost ? " disabled" : ""}>${escapeHtml(fmt(s.actionTreat, { cost: formatMoney(cost) }))}</button>`
          : "",
      ].join("");
      this.eventBanner.title = fix;
      this.eventBanner.classList.toggle("has-actions", actions !== "");
      this.eventBanner.innerHTML = `${badge("staff", "hud-event__icon")}
        <span class="hud-event__text"><b data-event-title>${escapeHtml(title)}</b>
        <small>${line}</small>${note}
        ${fix ? `<small class="hud-event__fix">${escapeHtml(fix)}</small>` : ""}
        ${actions ? `<span class="hud-event__actions">${actions}</span>` : ""}</span>`;
    }
    if (!e) {
      setText(this.eventBanner.querySelector("[data-event-title]"), fmt(s.fatigueTitle, { pct: fatigue }));
      return;
    }
    const left = Math.max(0, Math.ceil((e.endsAt - now) / 1000));
    setText(this.eventBanner.querySelector("[data-event-left]"), fmt(s.eventLeft, { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` }));
  }

  private eventKey = "";

  /** Banner shown while looking around a location you don't own. */
  private refreshVisit(g: GameState, visiting: boolean): void {
    // The side panel and the map carry the same actions, so the banner steps aside for them.
    const covered = this.panel.getAttribute("aria-hidden") === "false" || this.map.getAttribute("aria-hidden") === "false";
    this.visit.hidden = !visiting || covered;
    this.root.classList.toggle("is-visiting", visiting && !covered);
    if (!visiting) return;
    const s = S().ui;
    const def = BRANCH_BY_ID[g.activeBranch];
    const city = CITY_BY_ID[def.city];
    const unlocked = cityUnlocked(g, def.city);
    const prev = prevCity(def.city);
    setText(this.visit.querySelector("[data-visit-title]"), fmt(s.visitTitle, { name: def.name, city: city.name }));
    setText(
      this.visit.querySelector("[data-visit-note]"),
      unlocked ? s.visitOpen : fmt(s.visitLocked, { city: city.name, n: city.unlockBranches, prev: prev ? CITY_BY_ID[prev].name : "" }),
    );
    const open = this.visit.querySelector<HTMLButtonElement>("[data-visit-open]");
    if (open) {
      open.dataset.id = def.id;
      if (unlocked) priceButton(open, { label: s.openBranch, cost: def.openCost, money: g.money });
      else priceButton(open, { label: city.name, money: g.money, disabled: true });
      open.classList.toggle("ico-lock", !unlocked);
    }
  }

  /** Panel body for Build/Staff/Land while visiting: explain and offer to open a branch. */
  private visitPanel(): void {
    const s = S().ui;
    const g = useTycoon.getState().game;
    const def = BRANCH_BY_ID[g.activeBranch];
    const c = this.cardShell(def.id, def.name, fmt(s.needBranchHere, { name: def.name }), `visit-${def.id}`);
    c.node.querySelector(".hud-card__bar")?.remove();
    c.btn.dataset.action = "branch-open";
    c.btn.dataset.id = def.id;
    this.addCard({
      node: c.node,
      refresh: (gs) => {
        const unlocked = cityUnlocked(gs, def.city);
        setText(c.meta, unlocked ? fmt(s.prices, { mult: def.mult }) : s.locked);
        if (unlocked) priceButton(c.btn, { label: s.openBranch, cost: def.openCost, money: gs.money });
        else priceButton(c.btn, { label: s.locked, money: gs.money, disabled: true });
      },
    });
    const home = el("button", "btn btn--ghost hud-visit__home", escapeHtml(s.backHome));
    home.type = "button";
    home.dataset.action = "home";
    this.panelBody.append(home);
  }

  /** Volume sliders: apply live while dragging; on release, play a sample so the level can be heard. */
  private onVolume(e: Event, released: boolean): void {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || !input.dataset.volume) return;
    const ch = input.dataset.volume;
    if (!(VOLUME_CHANNELS as readonly string[]).includes(ch)) return;
    const channel = ch as VolumeChannel;
    const pct = Number(input.value);
    setVolume(channel, pct / 100);
    input.setAttribute("aria-valuetext", `${pct}%`);
    setText(this.modal.querySelector(`[data-volume-out="${channel}"]`), `${pct}%`);
    if (released && (channel === "master" || channel === "sfx")) {
      unlockAudio();
      playSfx("coin");
    }
  }

  private onClick(e: Event): void {
    const target = (e.target as HTMLElement).closest<HTMLElement>("[data-action],[data-tab]");
    if (!target) return;
    if (this.design.onClick(target)) {
      this.refresh();
      return;
    }
    const store = useTycoon.getState();
    const s = S().ui;
    const tab = target.dataset.tab as UiTab | undefined;
    if (tab && !target.dataset.action) {
      if (tab === "branches") this.toggleMap();
      else this.open(this.tab === tab ? null : tab);
      return;
    }
    const id = target.dataset.id ?? "";
    this.closeMore();
    switch (target.dataset.action) {
      case "close":
        this.open(null);
        break;
      case "map":
        this.toggleMap(true);
        break;
      case "map-close":
        this.toggleMap(false);
        break;
      case "map-city":
        playSfx("click");
        this.mapCity = id as CityId;
        this.mapSelected = null;
        this.renderMap();
        break;
      case "map-pin":
        playSfx("click");
        this.mapSelected = id as BranchId;
        this.renderMap();
        break;
      case "lang":
        playSfx("click");
        setLang(id === "en" ? "en" : "id");
        break;
      case "text-scale":
        playSfx("click");
        setTextScale(parseTextScale(id));
        if (this.modal.querySelector(".hud-settings")) this.showSettings();
        break;
      case "sound": {
        const on = !isSoundEnabled();
        setSoundEnabled(on);
        if (on) {
          unlockAudio();
          playSfx("click");
        }
        if (this.modal.querySelector(".hud-settings")) this.showSettings();
        break;
      }
      case "music":
        setMusicEnabled(!isMusicEnabled());
        playSfx("click");
        if (this.modal.querySelector(".hud-settings")) this.showSettings();
        break;
      case "settings":
        playSfx("open");
        this.showSettings();
        break;
      case "leaderboard":
        playSfx("click");
        this.showLeaderboard();
        break;
      case "statistics":
        playSfx("click");
        this.showStatistics();
        break;
      case "lb-board":
        playSfx("click");
        this.showLeaderboard(id as BoardType);
        break;
      case "edit-profile":
        this.showProfile(false);
        break;
      case "google-login":
        void this.googleLogin(target as HTMLButtonElement);
        break;
      case "cloud-save":
        void persistTycoon(true).then((ok) => this.toast(ok ? s.savedOnline : s.saveFailed, ok ? "good" : "error"));
        break;
      case "sign-out":
        void signOut().then(() => window.location.reload());
        break;
      case "fix-open": {
        const b = branchOf(store.game);
        this.open(level(b, "kitchen") > 0 && level(b, "dining") > 0 ? "staff" : "build");
        break;
      }
      case "limit":
        this.goToSaran(target);
        break;
      case "guide":
        playSfx("open");
        this.showGuide();
        break;
      case "coach-reset":
        resetSeen();
        this.toast(S().coach.replayDone, "good");
        this.modal.setAttribute("aria-hidden", "true");
        break;
      case "claim-goal":
        if (store.claimGoal(id)) {
          playSfx("goal");
          this.toast(s.goalDone, "good");
          this.pulseCash();
        }
        break;
      case "staff-break":
        if (store.restBreak()) playSfx("click");
        break;
      case "staff-treat":
        if (store.treatTeam()) playSfx("coin");
        break;
      case "challenge-tier": {
        const tier = (["mudah", "sedang", "sulit"] as const).find((x) => x === id);
        if (tier) emit("challenge-pick", { tier });
        break;
      }
      case "claim-mission": {
        const metric = MISSION_METRICS.find((m) => m === id);
        const reward = store.game.missions?.missions.find((m) => m.metric === metric)?.reward ?? 0;
        if (metric && store.claimMission(metric)) {
          playSfx("goal");
          this.toast(fmt(s.missionClaimed, { amount: formatMoney(reward) }), "good");
          this.pulseCash();
          const day = useTycoon.getState().game.missions;
          if (day?.missions.every((m) => m.claimed)) this.toast(fmt(s.missionBonus, { amount: formatMoney(allDoneBonus(day)) }), "good");
        }
        break;
      }
      case "reroll-mission": {
        const metric = MISSION_METRICS.find((m) => m === id);
        if (metric && store.rerollMission(metric)) playSfx("click");
        break;
      }
      case "facility": {
        const gain = this.gainText("facility", id);
        // the scene plays the build sound when the room changes
        if (store.buyFacility(id as FacilityId)) {
          this.toast(fmt(s.upgraded, { name: S().facility[id as FacilityId].name }), "good");
          if (gain) emit("effect-pop", { text: gain, at: { kind: "facility", id: id as FacilityId } });
        }
        break;
      }
      case "hire-open":
        this.showHire(id as StaffRole);
        break;
      case "hire": {
        const gain = this.gainText("hire", id);
        const role = id as StaffRole;
        const g0 = useTycoon.getState().game;
        const who = staffPool(g0, g0.activeBranch, role).find((c) => c.id === target.dataset.staff)?.name ?? "";
        if (store.hire(role, target.dataset.staff)) {
          playSfx("hire");
          this.toast(fmt(S().crew.joined, { name: who, role: S().staff[role].name.toLowerCase() }), "good");
          if (gain) emit("effect-pop", { text: gain, at: { kind: "staff", role } });
          this.showHire(role);
        }
        break;
      }
      case "tier": {
        const [dish, tier] = id.split(":") as [DishId, PriceTier];
        if (store.setPriceTier(dish, tier)) playSfx("click");
        break;
      }
      case "finance":
        this.showFinance();
        break;
      case "recover": {
        const action = this.financePlan[Number(id)];
        if (action && store.recover(action)) {
          playSfx("click");
          this.showFinance();
        }
        break;
      }
      case "pause-branch":
      case "reopen-branch": {
        const pausing = target.dataset.action === "pause-branch";
        // closing the last open branch stops all income: ask once, inline (§14 T1-8)
        if (pausing && isLastOpen(store.game, id as BranchId) && target.dataset.confirm !== "1") {
          this.pauseConfirm = id as BranchId;
          this.showFinance();
          break;
        }
        this.pauseConfirm = null;
        if (store.setPaused(id as BranchId, pausing)) this.showFinance();
        break;
      }
      case "pause-cancel":
        this.pauseConfirm = null;
        this.showFinance();
        break;
      case "menu-sub":
        if (id === "dishes" || id === "ops") {
          this.menuSub = id;
          playSfx("click");
          this.refresh();
        }
        break;
      case "market":
        this.showMarket();
        break;
      case "menu-report":
        this.showMenuReport();
        break;
      case "menu-pick":
      case "menu-special": {
        const dish = target.dataset.id as DishId | undefined;
        const st = useTycoon.getState();
        const b = st.game.branches[st.game.activeBranch];
        if (!dish || !b) break;
        const ok =
          target.dataset.action === "menu-pick"
            ? st.setOnMenu(dish, !menuOf(b, st.game.menu).includes(dish))
            : st.setSpecial(b.special === dish ? null : dish);
        if (ok) playSfx("click");
        this.refresh();
        break;
      }
      case "prep-campaign":
        this.showCampaigns();
        break;
      case "prep-paket":
        this.showPakets();
        break;
      case "paket-toggle": {
        const main = target.dataset.main as DishId | undefined;
        const drink = target.dataset.drink as DishId | undefined;
        const st = useTycoon.getState();
        const b = st.game.branches[st.game.activeBranch];
        if (!main || !drink || !b) break;
        const cur = b.pakets ?? [];
        const has = cur.some((pk) => pk.main === main && pk.drink === drink);
        const next: MenuPaket[] = has
          ? cur.filter((pk) => !(pk.main === main && pk.drink === drink))
          : [...cur.filter((pk) => pk.main !== main), { main, drink }];
        if (st.setPakets(next)) playSfx("click");
        this.showPakets();
        this.refresh();
        break;
      }
      case "campaign": {
        const kind = target.dataset.id;
        if ((kind === "spanduk" || kind === "promo_medsos") && useTycoon.getState().launchCampaign(kind)) playSfx("cashier");
        this.showCampaigns();
        this.refresh();
        break;
      }
      case "pause-campaign":
        if (useTycoon.getState().pauseCampaign()) playSfx("click");
        this.showCampaigns();
        this.refresh();
        break;
      case "prep-order":
        this.showOrderPlan();
        break;
      case "order-level":
      case "order-supplier": {
        const b = useTycoon.getState().game.branches[useTycoon.getState().game.activeBranch];
        if (!b) break;
        const plan = orderPlanOf(b);
        const id = target.dataset.id ?? "";
        const next: OrderPlan =
          target.dataset.action === "order-level"
            ? { ...plan, level: id === "hemat" || id === "aman" ? id : "seimbang" }
            : { ...plan, supplier: id === "pasar" ? "pasar" : "agen" };
        if (useTycoon.getState().setOrderPlan(next)) playSfx("click");
        this.showOrderPlan();
        this.refresh();
        break;
      }
      case "emergency": {
        const dish = target.dataset.id as DishId | undefined;
        if (dish && useTycoon.getState().emergencyBuy(dish)) playSfx("cashier");
        this.refresh();
        break;
      }
      case "start-day":
        useTycoon.getState().startDayNow();
        break;
      case "rest-night":
        useTycoon.getState().restNight();
        break;
      case "sell": {
        const fid = id as FacilityId;
        const before = useTycoon.getState().game.money;
        if (store.sellFacility(fid)) {
          this.toast(fmt(S().finance.sold, { name: S().facility[fid].name, money: formatMoney(useTycoon.getState().game.money - before) }), "info");
        }
        break;
      }
      case "repay-loan":
        if (store.repayLoan(target.dataset.id)) {
          this.toast(S().books.loanRepaid, "good");
          if (this.modal.querySelector(".hud-loan")) this.showLoanApplication();
          else this.showFinance();
        }
        break;
      case "cancel-loan":
        if (id && store.cancelPendingLoan(id)) {
          this.toast(S().finance.money.loanCancelled, "info");
          this.showLoanApplication();
        }
        break;
      case "open-loans":
      case "apply-loan":
        this.showLoanApplication();
        break;
      case "loan-lender":
        if (id === "bank" || id === "online") this.showLoanApplication(id);
        break;
      case "loan-amount": {
        const amt = Number(target.dataset.amount);
        if (Number.isFinite(amt) && amt > 0) this.showLoanApplication(this.loanLender, amt, this.loanTenor);
        break;
      }
      case "loan-tenor": {
        const tn = Number(target.dataset.tenor);
        if (Number.isFinite(tn) && tn > 0) this.showLoanApplication(this.loanLender, this.loanAmount, tn);
        break;
      }
      case "submit-loan":
        if (this.loanLender === "online") {
          const tenor = this.loanTenor === 14 ? 14 : 7;
          if (store.applyOnlineLoan(this.loanAmount, tenor)) {
            this.toast(S().finance.money.loanAppliedOnline, "good");
            playSfx("cashier");
            this.showLoanApplication();
          }
        } else if (this.loanLender === "bank") {
          const tenor = this.loanTenor === 4 || this.loanTenor === 12 ? this.loanTenor : 8;
          if (store.applyBankLoan(this.loanAmount, tenor)) {
            this.toast(S().finance.money.loanAppliedBank, "good");
            playSfx("cashier");
            this.showLoanApplication();
          }
        }
        break;
      case "confirm-loan":
        if (store.rescueLoan()) {
          this.toast(S().finance.money.loanReceived ?? "Pinjaman diterima", "good");
          this.showLoanApplication();
        }
        break;
      case "dismiss": {
        const g0 = useTycoon.getState().game;
        const who = rosterOf(g0.branches[g0.activeBranch] ?? emptyBranch()).find((m) => m.id === target.dataset.staff)?.name ?? S().staff[id as StaffRole].name.toLowerCase();
        if (store.dismiss(id as StaffRole, target.dataset.staff)) this.toast(fmt(S().crew.released, { name: who }), "info");
        break;
      }
      case "dish": {
        const gain = this.gainText("dish", id);
        if (store.upgradeDish(id as DishId)) {
          playSfx("upgrade");
          this.toast(fmt(s.dishImproved, { name: DISHES.find((d) => d.id === id)?.name ?? "" }), "good");
          if (gain) emit("effect-pop", { text: gain, at: { kind: "kitchen" } });
        }
        break;
      }
      case "lot": {
        const n = Math.min(4, (branchOf(store.game).lots ?? 1) + 1) as LotNumber;
        const gain = this.gainText("lot", String(n));
        if (store.buyLot()) {
          this.toast(s.landBought, "good");
          if (gain) emit("effect-pop", { text: gain, at: { kind: "lot", n } });
        }
        break;
      }
      case "branch-open":
        if (store.openBranch(id as BranchId)) {
          playSfx("fanfare");
          this.toast(fmt(s.branchOpened, { name: BRANCH_BY_ID[id as BranchId].name }), "good");
          this.toggleMap(false);
          this.open("build");
        }
        break;
      case "home":
        if (store.goHome()) {
          playSfx("travel");
          this.toast(fmt(s.nowViewing, { name: BRANCH_BY_ID[useTycoon.getState().game.activeBranch].name }), "info");
          this.toggleMap(false);
          this.open(null);
        }
        break;
      case "branch-go":
        if (store.switchBranch(id as BranchId)) {
          playSfx("travel");
          this.toast(fmt(s.nowViewing, { name: BRANCH_BY_ID[id as BranchId].name }), "info");
          this.toggleMap(false);
        }
        break;
      case "daily":
        playSfx("open");
        this.showDaily();
        break;
      case "calendar":
        playSfx("open");
        this.showCalendar();
        break;
      case "shop":
        playSfx("open");
        this.showShop();
        break;
      case "buy":
        void this.buy(id as ShopItemId);
        break;
      case "claim-daily": {
        const before = useTycoon.getState().game.money;
        if (store.claimDaily()) {
          const got = useTycoon.getState().game.money - before;
          playSfx("tip");
          this.toast(fmt(s.dailyGot, { money: formatMoney(got) }), "good");
          this.pulseCash();
          this.showDaily();
        }
        break;
      }
      case "modal-close":
        playSfx("close");
        this.modal.setAttribute("aria-hidden", "true");
        break;
      case "rep-info":
        playSfx("open");
        this.showLevel();
        break;
      case "claim-offline":
        playSfx("tip");
        store.claimOffline();
        this.modal.setAttribute("aria-hidden", "true");
        this.toast(s.collected, "good");
        this.pulseCash();
        break;
      default:
        break;
    }
    this.refresh();
  }

  // ----------------------------------------------------------------- panel

  open(tab: UiTab | null, focus?: string): void {
    this.opening = true;
    try {
      this.openPanel(tab, focus);
    } finally {
      this.opening = false;
    }
    // closing (tab null) refreshes too, so the dock stops lighting the tab that just closed
    this.refresh();
  }

  private openPanel(tab: UiTab | null, focus?: string): void {
    this.opened++;
    if (tab === "branches") {
      this.toggleMap(true);
      return;
    }
    const wasOpen = this.panel.getAttribute("aria-hidden") === "false";
    const prevTab = this.tab;
    const focusWasInside = this.panel.contains(document.activeElement);
    if (tab && tab !== this.tab) playSfx("open");
    else if (!tab && wasOpen) playSfx("close");
    this.tab = tab;
    this.cards = [];
    this.panelBody.replaceChildren();
    if (!tab) {
      this.panel.setAttribute("aria-hidden", "true");
      // closing from inside the panel: give focus back to the tab that opened it
      if (focusWasInside && prevTab) this.dock.querySelector<HTMLElement>(`[data-tab="${prevTab}"]`)?.focus({ preventScroll: true });
      this.refresh();
      return;
    }
    if (tab !== prevTab || !focusWasInside) {
      // after the content is built, so the title is announced with the panel
      requestAnimationFrame(() => {
        if (this.tab === tab && !this.topLayer()) this.panelTitle.focus({ preventScroll: true });
      });
    }
    this.toggleMap(false);
    const meta = TABS.find((t) => t.id === tab);
    const isSoon = tab === "design" && !featureReleased("design");
    const soonBadge = isSoon ? `<span class="hud-panel__soon">${escapeHtml(S().ui.soonShort)}</span>` : "";
    this.panelTitle.innerHTML = meta ? `${icon(meta.icon, "i hud-panel__icon")}<span>${escapeHtml(meta.label())}</span>${soonBadge}` : "";
    this.panel.setAttribute("aria-hidden", "false");

    const visitingHere = isVisiting(useTycoon.getState().game);
    switch (tab) {
      case "build":
        if (visitingHere) this.visitPanel();
        else this.buildTab();
        break;
      case "staff":
        if (visitingHere) this.visitPanel();
        else this.staffTab();
        break;
      case "menu":
        this.menuTab();
        break;
      case "goals":
        this.goalsTab();
        break;
      case "design":
        if (featureReleased("design")) this.design.mount(this.panelBody);
        else this.designSoonTab();
        break;
    }
    this.refresh();
    if (tab === "build" || tab === "staff" || tab === "menu" || tab === "goals") this.coach(tab);
    // Show weather coach when severe weather is forecast
    const g = useTycoon.getState().game;
    if (tab === "build") {
      const tomorrow = weatherOn(g, g.activeBranch, gameTime(g.worldMinutes).day + 1).forecast;
      if (isSevereWeather(tomorrow)) this.coach("weather");
    }

    if (focus) {
      const card = this.panelBody.querySelector<HTMLElement>(`[data-card="${focus}"]`);
      if (card) {
        card.scrollIntoView({ block: "center", behavior: "smooth" });
        card.classList.remove("is-flash");
        void card.offsetWidth;
        card.classList.add("is-flash");
      }
    }
  }

  private addCard(card: Card, parent: HTMLElement = this.panelBody): void {
    this.cards.push(card);
    parent.append(card.node);
  }

  private section(title: string, sub?: string): HTMLElement {
    const sec = el("section", "hud-section");
    sec.append(el("h3", undefined, `${escapeHtml(title)}${sub ? ` <small>${escapeHtml(sub)}</small>` : ""}`));
    this.panelBody.append(sec);
    return sec;
  }

  /** A panel card, headed by the item's own icon. */
  private cardShell(iconName: IconName, title: string, desc: string, cardId: string) {
    const node = el("article", "hud-card");
    node.dataset.card = cardId;
    node.innerHTML = `
      ${badge(iconName, "hud-card__icon")}
      <div class="hud-card__main">
        <div class="hud-card__title">${escapeHtml(title)}<span class="hud-card__meta"></span></div>
        <p>${escapeHtml(desc)}</p>
        <div class="hud-card__bar"><i></i></div>
        <small class="hud-card__preview" hidden></small>
      </div>
      <button type="button" class="btn"></button>`;
    return {
      node,
      preview: node.querySelector(".hud-card__preview") as HTMLElement,
      meta: node.querySelector(".hud-card__meta") as HTMLElement,
      bar: node.querySelector(".hud-card__bar i") as HTMLElement,
      btn: node.querySelector("button") as HTMLButtonElement,
      desc: node.querySelector("p") as HTMLElement,
    };
  }

  /**
   * A purchase card on Bangun, Staf or Tanah (§3.7 U3): icon, name, level pips, one effect
   * chip and the price button. The blurb, the before → after line and secondary links sit
   * behind ⓘ; a gold "Saran" ribbon marks the purchase that adds the most guests today.
   */
  private purchaseShell(iconName: IconName, title: string, desc: string, cardId: string) {
    const ui = S().ui;
    const node = el("article", "hud-card hud-card--buy");
    node.dataset.card = cardId;
    node.innerHTML = `
      ${badge(iconName, "hud-card__icon")}
      <div class="hud-card__main">
        <div class="hud-card__title">${escapeHtml(title)}<span class="hud-card__saran" hidden>★ ${escapeHtml(ui.saran)}</span><span class="hud-card__meta" hidden></span></div>
        <div class="hud-card__row"><span class="hud-card__pips" role="img"></span><span class="hud-card__effect" hidden></span></div>
        <details class="hud-card__more">
          <summary><span aria-hidden="true">ⓘ</span> ${escapeHtml(ui.moreInfo)}</summary>
          <p>${escapeHtml(desc)}</p>
          <small class="hud-card__preview" hidden></small>
        </details>
      </div>
      <button type="button" class="btn"></button>`;
    return {
      node,
      meta: node.querySelector(".hud-card__meta") as HTMLElement,
      pips: node.querySelector(".hud-card__pips") as HTMLElement,
      effect: node.querySelector(".hud-card__effect") as HTMLElement,
      saran: node.querySelector(".hud-card__saran") as HTMLElement,
      more: node.querySelector(".hud-card__more") as HTMLElement,
      desc: node.querySelector(".hud-card__more p") as HTMLElement,
      preview: node.querySelector(".hud-card__preview") as HTMLElement,
      btn: node.querySelector("button.btn") as HTMLButtonElement,
    };
  }

  /** Level pips: filled up to `n` of `max`, named for screen readers; hidden when `max` is 0. */
  private static pips(node: HTMLElement, n: number, max: number, label: string): void {
    node.hidden = max <= 0;
    node.setAttribute("aria-label", label);
    const html = Array.from({ length: max }, (_, i) => `<i${i < n ? ' class="is-on"' : ""}></i>`).join("");
    if (node.innerHTML !== html) node.innerHTML = html;
  }

  /** The card's one effect chip from its preview (§3.7 U3); hidden when there is nothing to buy. */
  private static effect(node: HTMLElement, p: Preview | null): void {
    node.hidden = !p;
    if (!p) return;
    const x = S().explain;
    const e = effectOf(p);
    setText(node, e.kind === "guests" ? fmt(x.effectGuests, { n: e.n }) : e.kind === "profit" ? fmt(x.effectProfit, { money: formatMoney(e.money) }) : x.effectNone);
    node.classList.toggle("is-none", e.kind === "none");
  }

  /** The suggested purchase for the branch on screen, worked out once per change of that branch. */
  private saranFor(g: GameState): Purchase | null {
    const key = JSON.stringify([g.activeBranch, g.branches[g.activeBranch], g.menu]);
    if (key !== this.saranKey) {
      this.saranKey = key;
      this.saranValue = suggestion(g, g.activeBranch);
    }
    return this.saranValue;
  }

  private saranKey = "";
  private saranValue: Purchase | null = null;

  /** Shows the "Saran" ribbon when this card's purchase is today's suggestion. */
  private markSaran(c: { node: HTMLElement; saran: HTMLElement }, g: GameState, p: Purchase): void {
    const on = JSON.stringify(this.saranFor(g)) === JSON.stringify(p);
    c.saran.hidden = !on;
    c.node.classList.toggle("is-saran", on);
  }

  private buildTab(): void {
    const s = S();
    this.limiterLine();
    for (const lot of LOTS) {
      const sec = this.section(s.lot[lot.number], lot.number === 1 ? s.ui.yourFirstBuilding : fmt(s.ui.lotN, { n: lot.number }));
      if (lot.number > 1) this.lotCard(lot.number, sec);
      for (const f of FACILITIES.filter((x) => x.lot === lot.number)) {
        const c = this.purchaseShell(f.id, s.facility[f.id].name, s.facility[f.id].blurb, f.id);
        c.btn.dataset.action = "facility";
        c.btn.dataset.id = f.id;
        // selling a level back is always allowed, for half its price (§7.2)
        const sell = el("button", "hud-card__reroll", "");
        sell.dataset.action = "sell";
        sell.dataset.id = f.id;
        c.more.append(sell);
        this.addCard(
          {
            node: c.node,
            refresh: (g) => {
              const b = branchOf(g);
              const lvl = level(b, f.id);
              const locked = b.lots < f.lot;
              c.node.classList.toggle("is-locked", locked);
              c.meta.hidden = !locked;
              setText(c.meta, s.ui.locked);
              Hud.pips(c.pips, lvl, locked ? 0 : f.maxLevel, fmt(s.ui.lvl, { n: lvl, max: f.maxLevel }));
              sell.hidden = lvl === 0;
              if (lvl > 0) setText(sell, fmt(S().finance.sell, { money: formatMoney(sellValue(f.id, lvl, g.activeBranch)) }));
              if (locked) priceButton(c.btn, { label: fmt(s.ui.needs, { what: s.lot[lot.number] }), money: g.money, disabled: true });
              else if (lvl >= f.maxLevel) priceButton(c.btn, { label: s.ui.max, money: g.money, disabled: true });
              else priceButton(c.btn, { label: lvl === 0 ? s.ui.buildBtn : s.ui.upgradeBtn, cost: facilityCost(f.id, lvl, g.activeBranch), money: g.money });
              Hud.effect(c.effect, this.showPreview(c.preview, g, "facility", f.id, !locked && lvl < f.maxLevel));
              this.markSaran(c, g, { kind: "facility", id: f.id });
            },
          },
          sec,
        );
      }
    }
  }

  private staffTab(): void {
    const s = S();
    this.limiterLine();
    const flow = el("div", "hud-flow");
    this.panelBody.append(flow);
    this.cards.push({
      node: flow,
      refresh: (g) => {
        const b = branchOf(g);
        const t = throughput(branchParams(b, g.menu, g.activeBranch, 1, branchMods(g, g.activeBranch, Date.now())));
        const rows: [IconName, string, number, Exclude<typeof t.bottleneck, "closed">][] = [
          ["arrive", s.ui.flowArrivals, t.arrivals, "arrivals"],
          ["seat", s.ui.flowSeating, t.seating, "seating"],
          ["flame", s.ui.flowKitchen, t.kitchen, "kitchen"],
          ["bell", s.ui.flowService, t.service, "service"],
        ];
        const max = Math.max(1, ...rows.map((r) => r[2]));
        const firstMissing = missingToOpen(b)[0];
        const fatigue = Math.round(g.kitchenFatigue[g.activeBranch] ?? 0);
        const tips: Record<typeof t.bottleneck, string> = {
          closed: b.paused ? S().finance.pausedTip : fmt(s.ui.tipClosed, { what: firstMissing ? s.missing[firstMissing] : s.ui.addDish }),
          arrivals: s.ui.tipArrivals,
          seating: s.ui.tipSeating,
          kitchen: s.ui.tipKitchen,
          service: s.ui.tipService,
        };
        flow.innerHTML = `
          <h3>${escapeHtml(s.ui.guestsPerMin)}</h3>
          ${rows
            .map(
              ([name, label, v, key]) => `
            <div class="hud-flow__row ${t.bottleneck === key ? "is-bottleneck" : ""}">
              <span class="hud-flow__label">${icon(name)}${escapeHtml(label)}</span>
              <div class="hud-flow__bar"><i style="width:${(v / max) * 100}%"></i></div>
              <b>${v.toFixed(1)}</b>
            </div>`,
            )
            .join("")}
          <div class="hud-flow__row hud-flow__fatigue ${fatigue >= (FATIGUE.warnAt[0] ?? 70) ? "is-bottleneck" : ""}">
            <span class="hud-flow__label">${icon("chef")}${escapeHtml(s.ui.fatigueLabel)}</span>
            <div class="hud-flow__bar"><i style="width:${fatigue}%"></i></div>
            <b>${fatigue}%</b>
          </div>
          <p class="hud-flow__tip">${escapeHtml(tips[t.bottleneck])}</p>`;
      },
    });

    for (const role of ["chef", "waiter"] as const) {
      const def = STAFF[role];
      const c = this.purchaseShell(role, s.staff[role].name, s.staff[role].desc, role);
      // the button opens the day's three candidates; a person is hired from there (§6.2)
      c.btn.dataset.action = "hire-open";
      c.btn.dataset.id = role;
      const team = el("p", "hud-card__team", "");
      const crew = el("ul", "hud-crew", "");
      c.preview.before(team);
      // the people stay in view; only the blurb and the wage line sit behind ⓘ (§3.7)
      c.more.before(crew);
      this.addCard({
        node: c.node,
        refresh: (g) => {
          const b = branchOf(g);
          const count = role === "chef" ? b.chefs : b.waiters;
          const cap = staffCap(role, b);
          const people = rosterOf(b)
            .filter((m) => m.role === role)
            .sort((x, y) => y.level - x.level || x.name.localeCompare(y.name));
          const mult = BRANCH_BY_ID[g.activeBranch].mult;
          setText(team, `${count}/${cap} · ${fmt(S().crew.wageDay, { money: formatMoney(Math.round(people.reduce((sum, m) => sum + m.baseWage, 0) * mult)) })}`);
          const html = people
            .map((m) => {
              const max = staminaMax(m);
              const tired = isTired(m);
              const t = S().crew.trait[m.trait];
              return `<li class="hud-crew__row${tired ? " is-tired" : ""}">
                <span class="hud-crew__who"><b>${escapeHtml(m.name)}</b><small>${escapeHtml(fmt(S().crew.lv, { n: m.level }))} · ${escapeHtml(t.name)}${tired ? ` · ${escapeHtml(S().crew.tired)}` : ""}</small></span>
                <span class="hud-crew__sta" role="img" aria-label="${escapeHtml(`${S().crew.stamina} ${m.stamina.toFixed(1)}/${max.toFixed(1)}`)}"><i style="width:${Math.round((m.stamina / max) * 100)}%"></i></span>
                <button type="button" class="hud-card__reroll" data-action="dismiss" data-id="${role}" data-staff="${escapeHtml(m.id)}"${count <= 1 ? ` hidden` : ""}>${escapeHtml(S().crew.release)}</button>
              </li>`;
            })
            .join("");
          if (crew.innerHTML !== html) crew.innerHTML = html;
          Hud.pips(c.pips, count, def.max, `${count}/${def.max}`);
          if (count >= def.max) priceButton(c.btn, { label: s.ui.fullTeam, money: g.money, disabled: true });
          else if (count >= cap) priceButton(c.btn, { label: s.ui.addStoveFirst, money: g.money, disabled: true });
          else priceButton(c.btn, { label: S().crew.choose, cost: hireCost(role, count, g.activeBranch), money: g.money });
          Hud.effect(c.effect, this.showPreview(c.preview, g, "hire", role, count < cap && count < def.max));
          this.markSaran(c, g, { kind: "hire", id: role });
        },
      });
    }
  }

  /** The day's three candidates for a role (§6.2): their stats and trait, what they ask, and the hire fee. */
  private showHire(role: StaffRole): void {
    const g = useTycoon.getState().game;
    const b = g.branches[g.activeBranch];
    if (!b) return;
    const c = S().crew;
    const count = role === "chef" ? b.chefs : b.waiters;
    const fee = hireCost(role, count, g.activeBranch);
    const open = count < staffCap(role, b);
    const mult = BRANCH_BY_ID[g.activeBranch].mult;
    const pool = staffPool(g, g.activeBranch, role);
    const rows = pool
      .map((p) => {
        const trait = c.trait[p.trait];
        const stats = (["speed", "skill", "stamina"] as const).map((k) => `${c.stat[k]} ${p.stats[k]}`).join(" · ");
        const poor = g.money < fee;
        return `<button type="button" class="hud-order__opt hud-order__opt--pick" data-action="hire" data-id="${role}" data-staff="${escapeHtml(p.id)}"${!open || poor ? " disabled" : ""}>
          <b>${escapeHtml(p.name)}</b>
          <small>${escapeHtml(stats)}</small>
          <small>${escapeHtml(`${trait.name} (${trait.note}) · ${fmt(c.wageDay, { money: formatMoney(Math.round(p.wageExpectation * mult)) })}`)}</small>
          <span>${escapeHtml(formatMoney(fee))}</span></button>`;
      })
      .join("");
    this.renderDialog({
      cls: "hud-order",
      id: "hire-title",
      icon: role,
      title: escapeHtml(fmt(c.pickTitle, { role: S().staff[role].name.toLowerCase() })),
      sub: escapeHtml(c.pickSub),
      body: `<div class="hud-order__opts">${rows || `<p class="hud-dlg__note">${escapeHtml(c.empty)}</p>`}</div>
        <p class="hud-dlg__note">${escapeHtml(c.rosterNote)}</p>`,
    });
  }

  private menuTab(): void {
    const s = S();
    this.limiterLine();

    // 1. Slim 1-Card Status Strip: slots/focus, special, and budget balance
    const cockpit = el("section", "hud-menu-cockpit");
    const cockpitPills = el("div", "hud-menu-cockpit__pills");
    const slotPill = el("span", "hud-menu-cockpit__pill", "");
    const specialPill = el("span", "hud-menu-cockpit__pill", "");
    const budget = el("div", "hud-menu-cockpit__price hud-budget", "");
    cockpitPills.append(slotPill, specialPill);
    cockpit.append(cockpitPills, budget);
    const pct = Math.round((SPECIALTY_PRICE_MULT - 1) * 100);
    this.addCard({
      node: cockpit,
      refresh: (g) => {
        const b = g.branches[g.activeBranch];
        const here = branchOf(g);
        const m = S().menuBoard;
        if (b) {
          const n = menuOf(b, g.menu).length;
          const slots = menuSlots(b);
          const focus = n < slots ? fmt(m.focus, { pct: Math.round(MENU.emptySlotSpeed * (slots - n) * 100) }) : "";
          setText(slotPill, `${fmt(m.slots, { n, slots })}${focus}`);
          setText(specialPill, b.special ? fmt(m.special, { dish: DISH_BY_ID[b.special].name }) : m.noSpecial);
        }
        slotPill.hidden = specialPill.hidden = !b;

        const p = branchParams(here, g.menu, g.activeBranch);
        const bill = formatMoney(p.avgPrice * p.priceMult);
        const cap = formatMoney(p.budget);
        const lost = Math.round((1 - p.demandFactor) * 100);
        const high = lost >= 1;
        budget.innerHTML = high
          ? `<b>${escapeHtml(fmt(s.ui.budgetHigh, { pct: lost }))}</b><small>${escapeHtml(fmt(s.ui.budgetHighHint, { bill, budget: cap }))}</small>`
          : `<b>${escapeHtml(fmt(s.ui.budgetOk, { bill, budget: cap }))}</b>`;
        budget.classList.toggle("is-over", high);
      },
    });

    // 2. Clean 2-Tab Sub-navigation: Hidangan (Dishes) vs Operasional (Strategy)
    const subTabs = el("div", "hud-menu-tabs");
    subTabs.setAttribute("role", "tablist");
    const subDishesBtn = el("button", "hud-menu-tab", escapeHtml(S().menuBoard.tabDishes));
    subDishesBtn.type = "button";
    subDishesBtn.setAttribute("role", "tab");
    subDishesBtn.dataset.action = "menu-sub";
    subDishesBtn.dataset.id = "dishes";
    const subOpsBtn = el("button", "hud-menu-tab", escapeHtml(S().menuBoard.tabOps));
    subOpsBtn.type = "button";
    subOpsBtn.setAttribute("role", "tab");
    subOpsBtn.dataset.action = "menu-sub";
    subOpsBtn.dataset.id = "ops";
    subTabs.append(subDishesBtn, subOpsBtn);

    const dishesWrap = el("div", "hud-menu-pane");
    const opsWrap = el("div", "hud-menu-pane");

    this.addCard({
      node: subTabs,
      refresh: (g) => {
        const hasBranch = Boolean(g.branches[g.activeBranch]);
        subTabs.hidden = !hasBranch;
        if (!hasBranch) this.menuSub = "dishes";
        const isDishes = this.menuSub === "dishes";
        subDishesBtn.classList.toggle("is-active", isDishes);
        subDishesBtn.setAttribute("aria-selected", String(isDishes));
        subOpsBtn.classList.toggle("is-active", !isDishes);
        subOpsBtn.setAttribute("aria-selected", String(!isDishes));
        dishesWrap.hidden = !isDishes;
        opsWrap.hidden = isDishes;
      },
    });

    this.panelBody.append(dishesWrap, opsWrap);

    // Operasional Tab: full-clarity horizontal action cards (zero cramped ellipsis)
    const localLine = el("p", "hud-local");
    const opsList = el("div", "hud-ops-list");
    const makeOpCard = (action: string, emoji: string, title: string, cta: string) => {
      const card = el("div", "hud-ops-card");
      const info = el("div", "hud-ops-card__info");
      const head = el("b", "", `${emoji} ${escapeHtml(title)}`);
      const desc = el("small", "", "");
      info.append(head, desc);
      const btn = el("button", "btn btn--ghost hud-ops-card__btn", escapeHtml(cta));
      btn.type = "button";
      btn.dataset.action = action;
      card.append(info, btn);
      opsList.append(card);
      return { card, desc, btn };
    };
    const mInit = S().menuBoard;
    const paketOp = makeOpCard("prep-paket", "🍱", mInit.tilePaket, mInit.paketOpen);
    const orderOp = makeOpCard("prep-order", "📦", mInit.tileOrder, S().order.open);
    const marketOp = makeOpCard("market", "👥", mInit.tileMarket, S().market.open);
    const promoOp = makeOpCard("prep-campaign", "📣", mInit.tilePromo, S().campaign.open);
    const reportOp = makeOpCard("menu-report", "📊", mInit.title, mInit.open);
    this.addCard(
      {
        node: opsList,
        refresh: (g) => {
          const b = g.branches[g.activeBranch];
          if (!b) return;
          const m = S().menuBoard;
          const spec = LOCAL[g.activeBranch]?.specialty;
          localLine.hidden = !spec;
          if (spec) setText(localLine, fmt(s.ui.localSpecialty, { dish: DISH_BY_ID[spec].name, pct }));

          const pks = activePakets(b, g.menu, false);
          const cap = paketSlots(b);
          const list = pks.map((pk) => `${DISH_BY_ID[pk.main].name} + ${DISH_BY_ID[pk.drink].name}`).join(", ");
          setText(paketOp.desc, pks.length > 0 ? `${fmt(m.paketShort, { n: pks.length, slots: cap })} · ${list}` : m.paketNone);

          const openBranch = isOpen(b);
          orderOp.card.hidden = !openBranch;
          if (openBranch) {
            const o = S().order;
            const plan = orderPlanOf(b);
            const money = fmt(o.cost, { money: formatMoney(orderCost(g, g.activeBranch, plan)) });
            setText(orderOp.desc, fmt(o.row, { level: o.level[plan.level].name, supplier: o.supplier[plan.supplier].name, money }));
          }

          const phase = phaseAt(g.worldMinutes);
          marketOp.card.hidden = phase === "tutup";
          if (!marketOp.card.hidden) {
            const mk = S().market;
            const boost = branchMods(g, g.activeBranch, Date.now()).guestBoost ?? {};
            const mix = (Object.entries(branchParams(b, g.menu, g.activeBranch, 1, { arrivals: 1, cookSpeed: 1, phase, guestBoost: boost }).guestMix) as [GuestTypeId, number][])
              .sort((x, y) => y[1] - x[1])
              .slice(0, 2)
              .map(([t, share]) => `${mk.type[t]} ${Math.round(share * 100)}%`)
              .join(", ");
            setText(marketOp.desc, fmt(mk.row, { list: mix }));
          }

          promoOp.card.hidden = !openBranch;
          if (openBranch) {
            const c = S().campaign;
            const run = b.campaign;
            const today = gameTime(g.worldMinutes).day;
            setText(
              promoOp.desc,
              !run ? c.none : run.viralDay === today ? fmt(c.viral, { name: c.name[run.id] }) : fmt(c.running, { name: c.name[run.id], day: run.endDay }),
            );
          }

          const st = g.lastStatement;
          reportOp.card.hidden = !st?.branches[g.activeBranch]?.dishes;
          if (st) setText(reportOp.desc, fmt(m.sub, { n: st.day }));
        },
      },
      opsWrap,
    );
    opsWrap.prepend(localLine);

    // Hidangan Tab: 3 Organized Dish Sections + Slim Card Diet
    const makeSubSection = (title: string) => {
      const sec = el("section", "hud-section");
      sec.append(el("h3", undefined, escapeHtml(title)));
      dishesWrap.append(sec);
      return sec;
    };
    const secActive = makeSubSection(S().menuBoard.secActive);
    const secBench = makeSubSection(S().menuBoard.secBench);
    const secLocked = makeSubSection(S().menuBoard.secLocked);
    const activeHead = secActive.querySelector("h3");

    const dishStatus: Record<string, "active" | "bench" | "locked"> = {};
    const syncSections = () => {
      const counts = Object.values(dishStatus);
      secActive.hidden = !counts.includes("active");
      secBench.hidden = !counts.includes("bench");
      secLocked.hidden = !counts.includes("locked");
    };

    for (const d of DISHES) {
      // §3.7 U4: stars, price, stock & role badges; menu toggles; active price tiers; tier profit tucked in ⓘ
      const c = this.purchaseShell(d.id, d.name, "", d.id);
      c.btn.dataset.action = "dish";
      c.btn.dataset.id = d.id;
      c.pips.hidden = true;
      const badges = el("div", "hud-card__badges");
      const price = el("b", "hud-card__price", "");
      const stars = el("span", "hud-card__stars", "");
      stars.setAttribute("role", "img");
      const stock = el("span", "hud-card__stock", "");
      const role = el("span", "hud-card__role", "");
      badges.append(price, stars, stock, role);
      c.pips.after(badges);

      const menuBtns = el("div", "hud-card__menu");
      const pickBtn = el("button", "btn hud-card__pick", "");
      pickBtn.dataset.action = "menu-pick";
      pickBtn.dataset.id = d.id;
      const specialBtn = el("button", "btn hud-card__special", "");
      specialBtn.dataset.action = "menu-special";
      specialBtn.dataset.id = d.id;
      menuBtns.append(pickBtn, specialBtn);
      c.more.before(menuBtns);

      const rescue = el("button", "btn hud-card__rescue", "");
      rescue.dataset.action = "emergency";
      rescue.dataset.id = d.id;
      c.more.before(rescue);

      const tiers = el("div", "hud-tiers");
      tiers.setAttribute("role", "group");
      const tierButtons = (["murah", "normal", "mahal"] as const).map((t) => {
        const tb = el("button", "hud-tiers__btn", "");
        tb.dataset.action = "tier";
        tb.dataset.id = `${d.id}:${t}`;
        tiers.append(tb);
        return [t, tb] as const;
      });
      c.more.before(tiers);
      // Keep verbose daily profit comparison cleanly inside ⓘ Info (progressive disclosure)
      const tierProfit = el("small", "hud-tiers__profit", "");
      c.preview.after(tierProfit);

      this.addCard(
        {
          node: c.node,
          refresh: (g) => {
            const lvl = g.menu[d.id] ?? 0;
            const local = localPriceMult(g.activeBranch, d.id);
            const mult = branchParams(branchOf(g), g.menu, g.activeBranch).priceMult * local;
            const sellMult = mult * tierPrice(branchOf(g), d.id);
            const here = branchOf(g);
            const onMenu = menuOf(here, g.menu);
            const isOn = lvl > 0 && onMenu.includes(d.id);

            const group: "active" | "bench" | "locked" = lvl === 0 ? "locked" : isOn ? "active" : "bench";
            dishStatus[d.id] = group;
            const targetSec = group === "active" ? secActive : group === "bench" ? secBench : secLocked;
            if (c.node.parentElement !== targetSec) targetSec.append(c.node);
            if (activeHead) {
              const slots = menuSlots(here);
              setText(activeHead, `${S().menuBoard.secActive} (${onMenu.length}/${slots})`);
            }
            syncSections();

            c.node.classList.toggle("is-locked", lvl === 0);
            c.node.classList.toggle("is-local", local > 1);
            const badge = local > 1 ? fmt(s.ui.localBadge, { pct }) : "";
            c.meta.hidden = lvl > 0 && !badge;
            setText(c.meta, lvl === 0 ? s.ui.locked : badge);
            const n = dishStars(lvl);
            stars.hidden = lvl === 0;
            setText(stars, `${"★".repeat(n)}${"☆".repeat(STAR_LEVELS.length - n)}`);
            stars.setAttribute("aria-label", `${n}/${STAR_LEVELS.length} ★`);
            setText(price, formatMoney((lvl === 0 ? d.basePrice : dishPrice(d, lvl)) * sellMult));
            const held = here.stock;
            const left = held && lvl > 0 ? servingsInStock(d.id, held) : Infinity;
            stock.hidden = !Number.isFinite(left);
            stock.classList.toggle("is-out", left < 1);
            setText(stock, left < 1 ? s.ui.soldOutBadge : fmt(s.ui.stockLeft, { n: left }));
            menuBtns.hidden = lvl === 0 || !g.branches[g.activeBranch];
            setText(pickBtn, isOn ? S().menuBoard.onMenu : onMenu.length >= menuSlots(here) ? S().menuBoard.full : S().menuBoard.addToMenu);
            pickBtn.classList.toggle("is-on", isOn);
            pickBtn.disabled = !isOn && onMenu.length >= menuSlots(here);
            pickBtn.setAttribute("aria-pressed", String(isOn));
            specialBtn.hidden = !isOn;
            setText(specialBtn, here.special === d.id ? S().menuBoard.isSpecial : S().menuBoard.makeSpecial);
            specialBtn.classList.toggle("is-on", here.special === d.id);
            specialBtn.setAttribute("aria-pressed", String(here.special === d.id));
            role.hidden = lvl === 0;
            if (lvl > 0) setText(role, S().menuBoard.role[dishRole(d.id, g.activeBranch, g.menu, onMenu, gameTime(g.worldMinutes).season)]);
            c.node.classList.toggle("is-off-menu", lvl > 0 && !isOn);
            rescue.hidden = !Number.isFinite(left) || left >= EMERGENCY_SERVINGS;
            if (!rescue.hidden) {
              const cost = emergencyCost(d.id);
              setText(rescue, fmt(S().order.emergency, { money: formatMoney(cost) }));
              rescue.disabled = g.money < cost;
            }
            const nextStar = nextStarLevel(lvl);
            const starNote = lvl === 0 ? "" : ` · ${nextStar === null ? s.ui.allStars : fmt(s.ui.nextStar, { n: nextStar })}`;
            setText(
              c.desc,
              lvl === 0
                ? fmt(s.ui.sellsFor, { price: formatMoney(d.basePrice * sellMult), sec: d.cookSec })
                : `${fmt(s.ui.lvl, { n: lvl, max: DISH_MAX_LEVEL })} · ${fmt(s.ui.sellsForHere, { price: formatMoney(dishPrice(d, lvl) * sellMult), next: formatMoney(dishPrice(d, lvl + 1) * sellMult) })}${starNote}`,
            );
            if (lvl >= DISH_MAX_LEVEL) priceButton(c.btn, { label: s.ui.mastered, money: g.money, disabled: true });
            else priceButton(c.btn, { label: lvl === 0 ? s.ui.unlock : s.ui.improve, cost: dishUpgradeCost(d, lvl), money: g.money });
            this.showPreview(c.preview, g, "dish", d.id, lvl < DISH_MAX_LEVEL);
            // Slim card diet: show price tier toggles only on active on-menu dishes
            const showTiers = isOn && Boolean(g.branches[g.activeBranch]);
            tiers.hidden = tierProfit.hidden = !showTiers;
            if (showTiers) {
              const x = S().explain;
              tiers.setAttribute("aria-label", fmt(x.tierGroup, { dish: d.name }));
              const current = tierOf(here, d.id);
              const nets = this.tierNets(g, d.id);
              const best = bestTier(nets, current);
              for (const [t, tb] of tierButtons) {
                const html = `<span aria-hidden="true">${TIER_EMOJI[t]}</span> ${escapeHtml(x.tiers[t])}${t === best ? `<small class="hud-tiers__best">${escapeHtml(x.tierBest)}</small>` : ""}`;
                if (tb.innerHTML !== html) tb.innerHTML = html;
                tb.classList.toggle("is-active", t === current);
                tb.classList.toggle("is-best", t === best);
                tb.setAttribute("aria-pressed", String(t === current));
              }
              tierProfit.innerHTML = fmt(escapeHtml(x.tierProfit), { murah: formatMoney(nets.murah), normal: formatMoney(nets.normal), mahal: formatMoney(nets.mahal) });
            }
          },
        },
        secLocked,
      );
    }
  }

  /** A lot's purchase at the head of its Bangun section (§3.7 U7: Tanah folded into Bangun); gone once owned. */
  private lotCard(n: LotNumber, sec: HTMLElement): void {
    const s = S();
    const unlocks = FACILITIES.filter((f) => f.lot === n).map((f) => s.facility[f.id].name).join(" · ");
    const c = this.purchaseShell(`lot${n}`, s.lot[n], unlocks, `lot${n}`);
    c.btn.dataset.action = "lot";
    c.meta.hidden = false;
    Hud.pips(c.pips, 0, 0, "");
    this.addCard(
      {
        node: c.node,
        refresh: (g) => {
          const b = branchOf(g);
          const owned = b.lots >= n;
          const next = n === b.lots + 1;
          c.node.hidden = owned;
          c.node.classList.toggle("is-locked", !next);
          setText(c.meta, next ? s.ui.forSale : s.ui.locked);
          if (!next) priceButton(c.btn, { label: fmt(s.ui.buyLotFirst, { n: n - 1 }), money: g.money, disabled: true });
          else priceButton(c.btn, { label: s.ui.buyLand, cost: lotCost(n, g.activeBranch), money: g.money });
          Hud.effect(c.effect, this.showPreview(c.preview, g, "lot", String(n), next && !owned));
          if (next) this.markSaran(c, g, { kind: "lot" });
          else c.saran.hidden = true;
        },
      },
      sec,
    );
  }

  /** The Design menu isn't ready yet: a friendly teaser instead of an empty panel. */
  private designSoonTab(): void {
    const s = S().ui;
    this.panelBody.append(
      el(
        "div",
        "hud-soon",
        `<span class="hud-soon__art">${icon("design")}</span><span class="hud-soon__tag">${escapeHtml(s.comingSoon)}</span><b>${escapeHtml(s.designSoonTitle)}</b><p>${escapeHtml(s.designSoonNote)}</p>`,
      ),
    );
  }

  /**
   * Misi tab (gameplay-loop.md §8.3): today's unclaimed daily missions, then only the
   * current Jalan Juragan step. Claimed missions leave the list (see `refresh`).
   */
  private goalsTab(): void {
    const s = S();
    const g = useTycoon.getState().game;
    this.goalsKey = goalsKey(g);
    const day = g.missions;
    if (day) {
      const open = day.missions.filter((m) => !m.claimed);
      const sec = this.section(s.ui.missionsTitle, fmt(s.ui.dailyCount, { n: day.missions.length - open.length, total: day.missions.length }));
      const bonus = formatMoney(allDoneBonus(day));
      if (open.length === 0) {
        sec.append(el("div", "hud-daily-done", `${badge("trophy", "hud-card__icon")}<div><b>${escapeHtml(fmt(s.ui.dailyAllDone, { amount: bonus }))}</b><p>${escapeHtml(s.ui.dailyTomorrow)}</p></div>`));
      } else {
        sec.append(el("p", "hud-note", escapeHtml(fmt(s.ui.dailyBonusHint, { amount: bonus }))));
        for (const m of open) this.missionCard(sec, m, day.rerolled);
      }
    }

    const goal = nextGoal(g);
    const path = this.section(s.ui.pathTitle, goal ? fmt(s.ui.pathStep, { n: GOALS.indexOf(goal) + 1, total: GOALS.length }) : undefined);
    if (!goal) {
      path.append(el("p", "hud-note", escapeHtml(s.ui.pathDone)));
      return;
    }
    const c = this.cardShell(GOAL_ICON[goal.id], s.goal[goal.id], fmt(s.ui.reward, { amount: formatMoney(goal.reward) }), goal.id);
    c.btn.dataset.action = "claim-goal";
    c.btn.dataset.id = goal.id;
    c.node.querySelector(".hud-card__bar")?.remove();
    this.addCard(
      {
        node: c.node,
        refresh: (g) => {
          const done = goal.done(g);
          setText(c.meta, s.ui.ready);
          c.meta.hidden = !done;
          priceButton(c.btn, { label: s.ui.claim, money: g.money, disabled: !done });
          c.btn.classList.toggle("btn--gold", done);
        },
      },
      path,
    );
  }

  private missionCard(parent: HTMLElement, m: Mission, rerolled: boolean): void {
    const s = S();
    const c = this.cardShell(m.dish ?? MISSION_ICON[m.metric], missionTitle(m), fmt(s.ui.reward, { amount: formatMoney(m.reward) }), `mission-${m.metric}`);
    c.node.classList.add("hud-card--mission");
    c.btn.dataset.action = "claim-mission";
    c.btn.dataset.id = m.metric;
    let reroll: HTMLButtonElement | null = null;
    if (!rerolled) {
      reroll = el("button", "hud-card__reroll", escapeHtml(s.ui.reroll));
      reroll.type = "button";
      reroll.dataset.action = "reroll-mission";
      reroll.dataset.id = m.metric;
      reroll.title = s.ui.rerollLabel;
      reroll.setAttribute("aria-label", `${s.ui.rerollLabel}: ${missionTitle(m)}`);
      c.desc.append(" ", reroll);
    }
    const money = m.metric === "earn" || m.metric === "tipMoney";
    const show = (n: number): string => (money ? formatMoney(n) : String(Math.floor(n)));
    this.addCard(
      {
        node: c.node,
        refresh: (g) => {
          const cur = g.missions?.missions.find((x) => x.metric === m.metric);
          if (!cur) return;
          const done = missionDone(cur);
          c.bar.style.width = `${Math.min(100, (cur.progress / cur.target) * 100)}%`;
          setText(c.meta, done ? s.ui.ready : fmt(s.ui.missionProgress, { n: show(cur.progress), target: show(cur.target) }));
          priceButton(c.btn, { label: s.ui.claim, money: g.money, disabled: !done });
          c.btn.classList.toggle("btn--gold", done);
          c.node.classList.toggle("is-done", done);
          if (reroll) reroll.hidden = done;
        },
      },
      parent,
    );
  }

  // ------------------------------------------------------------------- map

  private toggleMap(show?: boolean): void {
    const isOpen = this.map.getAttribute("aria-hidden") === "false";
    const next = show ?? !isOpen;
    if (next) {
      const g = useTycoon.getState().game;
      if (!isOpen) {
        this.mapCity = BRANCH_BY_ID[g.activeBranch].city;
        this.mapSelected = g.activeBranch;
      }
      this.tab = null;
      this.cards = [];
      this.panel.setAttribute("aria-hidden", "true");
      this.renderMap();
    } else {
      this.mapCards = [];
    }
    if (next !== isOpen) playSfx(next ? "open" : "close");
    this.map.setAttribute("aria-hidden", next ? "false" : "true");
    this.refresh();
  }

  private renderMap(): void {
    const s = S();
    const g = useTycoon.getState().game;
    const city = this.mapCity;
    const locs = branchesInCity(city);
    const unlocked = cityUnlocked(g, city);
    const prev = prevCity(city);

    this.mapCards = [];
    this.map.innerHTML = `
      <div class="hud-map__card hud-dlg" role="dialog" aria-modal="true" aria-labelledby="map-title">
        <header class="hud-dlg__head hud-map__head">
          <span class="hud-dlg__icon">${icon("map")}</span>
          <div class="hud-dlg__titles"><h2 id="map-title">${escapeHtml(s.ui.mapTitle)}</h2><p>${escapeHtml(s.ui.mapHint)}</p></div>
          ${closeButton("map-close", s.ui.closePanel)}
        </header>
        <div class="hud-map__content">
        <nav class="hud-map__cities">
          ${CITIES.map((c) => {
            const open = cityUnlocked(g, c.id);
            const count = branchCount(g, c.id);
            const total = branchesInCity(c.id).length;
            const sel = c.id === city ? "is-on" : "";
            if (!cityReleased(c.id)) {
              // not released yet: a "coming soon" tag where the branch dots would be
              return `<button type="button" data-action="map-city" data-id="${c.id}" class="${sel} is-locked is-soon" aria-label="${escapeHtml(`${c.name} · ${s.ui.comingSoon}`)}">
              <b>${escapeHtml(c.name)}</b><span class="hud-map__soon">${escapeHtml(s.ui.comingSoon)}</span></button>`;
            }
            const dots = Array.from({ length: total }, (_, i) => `<i class="${i < count ? "is-on" : ""}"></i>`).join("");
            return `<button type="button" data-action="map-city" data-id="${c.id}" class="${sel} ${open ? "" : "is-locked"}" aria-label="${escapeHtml(`${c.name} · ${fmt(s.ui.branchesHere, { n: count, total })}`)}">
              <b>${open ? "" : icon("lock")}${escapeHtml(c.name)}</b><span class="hud-map__dots">${dots}</span><small>${escapeHtml(fmt(s.ui.branchesHere, { n: count, total }))}</small></button>`;
          }).join("")}
        </nav>
        <div class="hud-map__body">
          <div class="hud-map__side">
          <div class="hud-map__canvas ${unlocked ? "" : "is-locked"} ${cityReleased(city) ? "" : "is-soon"}">
            ${cityMapSvg(city)}
            <div class="hud-map__title"><b>${escapeHtml(CITY_BY_ID[city].name)}</b><span>${escapeHtml(s.city[city])}</span></div>
            ${[...locs]
              .sort((a, b) => a.openCost - b.openCost)
              .map((l, i) => {
                const mine = Boolean(g.branches[l.id]);
                const here = g.activeBranch === l.id;
                return `<button type="button" class="hud-pin ${mine ? "is-mine" : ""} ${here ? "is-here" : ""} ${this.mapSelected === l.id ? "is-sel" : ""}"
                  style="left:${l.map.x}%;top:${l.map.y}%" data-action="map-pin" data-id="${l.id}" aria-label="${escapeHtml(l.name)}">
                  <span class="hud-pin__icon hud-badge" style="--tab-hue:${ICON_HUES[l.id]?.[0] ?? ""}">${icon(l.id)}<span class="hud-pin__step">${mine ? "✓" : i + 1}</span></span><span class="hud-pin__name">${escapeHtml(l.name)}</span></button>`;
              })
              .join("")}
            ${
              !cityReleased(city)
                ? `<div class="hud-map__lock is-soon">${icon("star")}${escapeHtml(fmt(s.ui.cityComingSoonNote, { city: CITY_BY_ID[city].name }))}</div>`
                : unlocked
                  ? ""
                  : `<div class="hud-map__lock">${icon("lock")}${escapeHtml(fmt(s.ui.cityLockedNote, { n: CITY_BY_ID[city].unlockBranches, city: prev ? CITY_BY_ID[prev].name : "" }))}</div>`
            }
          </div>
          <ul class="hud-map__legend">
            <li><span class="hud-map__key is-mine">✓</span>${escapeHtml(s.ui.legendMine)}</li>
            <li><span class="hud-map__key is-here"></span>${escapeHtml(s.ui.legendHere)}</li>
            <li><span class="hud-map__key">2</span>${escapeHtml(s.ui.legendOrder)}</li>
          </ul>
          </div>
          <div class="hud-map__list"></div>
        </div>
        </div>
      </div>`;

    const list = this.map.querySelector(".hud-map__list") as HTMLElement;
    for (const l of locs) {
      const c = this.cardShell(l.id, l.name, s.loc[l.id], l.id);
      if (this.mapSelected === l.id) c.node.classList.add("is-sel");
      // Every location can be visited: owned or not, locked city or not.
      const actions = el("div", "hud-map__actions");
      const look = el("button", "btn btn--ghost hud-card__look");
      look.type = "button";
      look.dataset.action = "branch-go";
      look.dataset.id = l.id;
      actions.append(c.btn, look);
      c.node.append(actions);
      const card: Card = {
        node: c.node,
        refresh: (gs) => {
          const b = gs.branches[l.id];
          const cityOpen = cityUnlocked(gs, l.city);
          c.node.classList.toggle("is-owned", Boolean(b));
          c.node.classList.toggle("is-locked", !b && !cityOpen);
          // the lots bar only means something for a branch you own
          const barBox = c.bar.parentElement;
          if (barBox) barBox.hidden = !b;
          if (!cityReleased(l.city)) {
            // coming soon: a preview of the place, nothing to press yet
            setText(c.meta, s.ui.comingSoon);
            c.bar.style.width = "0%";
            c.btn.hidden = true;
            look.hidden = false;
            look.disabled = true;
            look.classList.remove("ico-eye");
            look.classList.add("btn--ghost");
            setText(look, s.ui.comingSoon);
            return;
          }
          if (b) {
            const here = gs.activeBranch === l.id;
            setText(c.meta, here ? s.ui.here : `${formatMoney(ratePerMin(b, gs.menu, l.id))}${s.ui.perMin}`);
            c.bar.style.width = `${(b.lots / 4) * 100}%`;
            c.btn.dataset.action = "branch-go";
            c.btn.dataset.id = l.id;
            priceButton(c.btn, { label: here ? s.ui.here.replace("● ", "") : s.ui.visit, money: gs.money, disabled: here });
            look.hidden = true;
            c.btn.hidden = false;
          } else {
            const here = gs.activeBranch === l.id;
            look.hidden = false;
            setText(look, here ? s.ui.here.replace("● ", "") : s.ui.lookAround);
            look.classList.toggle("ico-eye", !here);
            look.disabled = here;
            setText(c.meta, cityOpen ? fmt(s.ui.prices, { mult: l.mult }) : s.ui.locked);
            c.bar.style.width = "0%";
            c.btn.dataset.action = "branch-open";
            c.btn.dataset.id = l.id;
            // In a locked city you can still look around: that becomes the main button.
            c.btn.hidden = !cityOpen;
            look.classList.toggle("btn--ghost", cityOpen);
            if (cityOpen) priceButton(c.btn, { label: s.ui.openBranch, cost: l.openCost, money: gs.money });
          }
        },
      };
      this.mapCards.push(card);
      list.append(c.node);
    }
    for (const c of this.mapCards) c.refresh(g);
    if (this.mapSelected) {
      this.map.querySelector<HTMLElement>(`.hud-map__list [data-card="${this.mapSelected}"]`)?.scrollIntoView({ block: "nearest" });
    }
  }

  // ----------------------------------------------------------- rush banner

  private setRush(rush: { id: RushId; endsIn: number; total?: number } | null): void {
    const was = this.rush;
    this.rush = rush ? { id: rush.id, endAt: performance.now() + rush.endsIn * 1000, total: rush.total ?? rush.endsIn } : null;
    if (!rush) {
      this.challenge = null;
      this.challengeCleared = false;
    }
    this.challengeKey = "";
    this.renderRush();
    if (rush && (!was || was.id !== rush.id)) this.toast(`${S().rush[rush.id].title}!`, "info");
  }

  /** Rush challenge updates (gameplay-loop.md §10.2.1); a result shows as a toast. */
  private setChallenge(c: RushChallenge | null, result?: ChallengeResult): void {
    const ui = S().ui;
    if (c && result) {
      const offer = c.offers.find((o) => o.tier === c.tier);
      if (c.status === "won") {
        this.challengeCleared = true;
        this.toast(fmt(result.stakeBack > 0 ? ui.challengeWonStake : ui.challengeWon, { amount: formatMoney(result.money) }), "good");
        this.pulseCash();
      } else if (result.failReviews > 0 && offer && offer.stake > 0 && !c.observe) {
        this.toast(fmt(ui.challengeLostCost, { stake: formatMoney(offer.stake), n: result.failReviews }), "error");
      } else if (result.failReviews > 0) {
        this.toast(fmt(ui.challengeLostReviews, { n: result.failReviews }), "error");
      } else {
        this.toast(ui.challengeLost, "info");
      }
      this.challenge = null;
    } else {
      this.challenge = c;
    }
    this.renderRush();
  }

  private renderRush(): void {
    const r = this.rush;
    this.rushBanner.hidden = !r;
    this.arrangeBanners();
    if (!r) return;
    const c = this.challenge;
    const ui = S().ui;
    const key = c ? `${c.status}|${c.tier}|${c.served}|${c.walkouts}|${this.challengeCleared}` : `none|${this.challengeCleared}`;
    if (key === this.challengeKey && c?.status === "offered") {
      // only the countdown changed: don't rebuild the buttons under the player's finger or focus
      setText(this.rushBanner.querySelector("[data-decide]"), fmt(ui.challengeAuto, { s: Math.ceil(c.decideLeft) }));
      return;
    }
    if (key === this.challengeKey) return;
    this.challengeKey = key;
    const t = S().rush[r.id];
    this.rushBanner.classList.toggle("is-offer", c?.status === "offered");
    // compact on purpose: the card sits over the restaurant, most of all on a phone
    let side = "";
    let body = `<p>${escapeHtml(t.blurb)}</p>`;
    if (c?.status === "offered") {
      const money = useTycoon.getState().game.money;
      const pick = fmt(ui.challengePick, { s: RUSH_CHALLENGE.decideSec });
      side = `<span class="hud-rush__clock" data-decide title="${escapeHtml(pick)}">${escapeHtml(fmt(ui.challengeAuto, { s: Math.ceil(c.decideLeft) }))}</span>`;
      const tiers = c.offers
        .map((o) => {
          const stake = formatMoney(o.stake);
          const full = `${S().tier[o.tier]}: ${fmt(ui.challengeTierLine, { n: o.target, w: o.walkoutsAllowed })}, +${formatMoney(o.reward)}. ${fmt(ui.challengeRisk[o.tier], { stake })}`;
          const poor = o.stake > money;
          return `<button type="button" class="hud-rush__tier" data-action="challenge-tier" data-id="${o.tier}" title="${escapeHtml(full)}" aria-label="${escapeHtml(full)}"${poor ? " disabled" : ""}>
            <span class="hud-tier hud-tier--${o.tier}">${escapeHtml(S().tier[o.tier])}</span>
            <span>${escapeHtml(fmt(ui.challengeNeed, { n: o.target, w: o.walkoutsAllowed }))}</span>
            <b>+${escapeHtml(formatMoney(o.reward))}</b>
            <small>${escapeHtml(fmt(ui.challengeRiskShort[o.tier], { stake }))}</small>
          </button>`;
        })
        .join("");
      body = `<p class="hud-rush__hint">${escapeHtml(ui.challengeHint[c.bottleneck])}</p><div class="hud-rush__tiers">${tiers}</div>`;
    } else if (c?.status === "active") {
      const o = c.offers.find((x) => x.tier === c.tier);
      const badge = c.observe ? ui.challengeObserve : S().tier[c.tier ?? "mudah"];
      side = `<span class="hud-tier hud-tier--${c.tier ?? "mudah"}">${escapeHtml(badge)}</span>`;
      body = `<p>${escapeHtml(fmt(ui.challengeProgress, { n: c.served, target: o?.target ?? 0, w: c.walkouts, max: o?.walkoutsAllowed ?? 0 }))}</p>`;
    } else if (this.challengeCleared) {
      body = `<p>${icon("check")} ${escapeHtml(ui.challengeCleared)}</p>`;
    }
    this.rushBanner.innerHTML = `
      <div class="hud-rush__head"><div class="hud-rush__title">${icon("flame")}${escapeHtml(t.title)}</div>${side}</div>
      ${body}
      <div class="hud-rush__bar"><i></i></div>`;
    this.tickRush();
  }

  private tickRush(): void {
    const r = this.rush;
    if (!r) return;
    const bar = this.rushBanner.querySelector<HTMLElement>(".hud-rush__bar i");
    const frac = Math.max(0, Math.min(1, (r.endAt - performance.now()) / (r.total * 1000)));
    if (bar) bar.style.width = `${frac * 100}%`;
  }

  // --------------------------------------------------------------- toasts

  /** Counts panel opens, so a world tap that opened one doesn't also close it. */
  private opened = 0;

  /** Shuts the ☰ menu (§3.7 U7). */
  private closeMore(): void {
    const more = this.top.querySelector<HTMLDetailsElement>("details.hud-more");
    if (more) more.open = false;
  }

  /**
   * Level Juragan (§8.2.1): the level and points left, how to earn points (with today's),
   * the next perks on a short track and the rest behind "Semua level"; profile editing in the footer.
   */
  private showLevel(): void {
    const u = S().ui;
    const g = useTycoon.getState().game;
    const pts = g.juraganPoints;
    const lv = repLevel(pts);
    const n = (v: number): string => Math.ceil(v).toLocaleString(lang() === "id" ? "id-ID" : "en-US");
    const title = u.repTitles[repTitleIndex(lv)] ?? "";
    const progress = lv >= REP_MAX
      ? `<p class="hud-lvl__left">${escapeHtml(u.levelMax)}</p>`
      : `<p class="hud-lvl__pts">${escapeHtml(fmt(u.levelPoints, { pts: n(Math.floor(pts)), next: n(repThreshold(lv + 1)) }))}</p>
         <p class="hud-lvl__left">${escapeHtml(fmt(u.levelLeft, { n: n(pointsToNext(pts)), lv: lv + 1 }))}</p>`;
    const today = Math.floor(profitPoints(todayNet(g)));
    const earn = [
      u.earnProfit,
      today > 0 ? fmt(u.earnToday, { n: n(today) }) : u.earnTodayNone,
      fmt(u.earnMissions, { a: missionPoints("mudah"), b: missionPoints("sedang"), c: missionPoints("sulit") }),
      fmt(u.earnGift, { n: REWARDS.dailyPoints7 }),
      u.earnOffline,
    ]
      .map((t, i) => `<li${i === 1 && today > 0 ? ' class="is-today"' : ""}>${escapeHtml(t)}</li>`)
      .join("");
    const perkText = (p: LevelPerk): string => (p.kind === "title" ? fmt(u.perkTitle, { title: u.repTitles[p.title] ?? "" }) : fmt(u.perkEra, { n: p.era }));
    const row = (p: LevelPerk): string => {
      const reached = p.level <= lv;
      return `<li class="hud-lvl__perk${reached ? " is-reached" : ""}"><b>Lv ${p.level}</b><span>${escapeHtml(perkText(p))}</span><small>${escapeHtml(
        reached ? u.perkReached : fmt(u.perkAway, { n: n(repThreshold(p.level) - pts) }),
      )}</small></li>`;
    };
    const perks = levelPerks();
    const last = [...perks].reverse().find((p) => p.level <= lv);
    const track = [...(last ? [last] : []), ...perks.filter((p) => p.level > lv).slice(0, 3)].map(row).join("");
    this.renderDialog({
      cls: "hud-level",
      id: "level-title",
      icon: "trophy",
      title: escapeHtml(u.levelTitle),
      sub: escapeHtml(fmt(u.levelSub, { n: lv, title })),
      body: `
        <section class="hud-lvl__hero">
          <span class="hud-lvl__badge" aria-hidden="true">${lv}</span>
          <div><b>${escapeHtml(title)}</b>
            <div class="hud-lvl__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(repProgress(pts) * 100)}" aria-label="${escapeHtml(u.levelTitle)}"><i style="width:${(lv >= REP_MAX ? 1 : repProgress(pts)) * 100}%"></i></div>
            ${progress}</div>
        </section>
        <section><h3>${escapeHtml(u.earnTitle)}</h3><ul class="hud-lvl__earn">${earn}</ul></section>
        <section><h3>${escapeHtml(u.perksTitle)}</h3><ol class="hud-lvl__track">${track}</ol>
          <details class="hud-lvl__all"><summary>${escapeHtml(u.perksAll)}</summary><ol class="hud-lvl__track">${perks.map(row).join("")}</ol></details></section>
        <p class="hud-dlg__note">${escapeHtml(u.levelNote)}</p>`,
      foot: `<button type="button" class="btn btn--ghost" data-action="edit-profile">${icon("user")}${escapeHtml(u.editProfile)}</button>`,
    });
    this.coach("level");
  }

  /** Panduan (§3.7 U8a): the glossary the panels' words follow, and a way to see the tips again. */
  private showGuide(): void {
    const c = S().coach;
    const terms = c.glossary.map((t) => `<div><dt>${escapeHtml(t.term)}</dt><dd>${escapeHtml(t.def)}</dd></div>`).join("");
    this.renderDialog({
      cls: "hud-guide",
      id: "guide-title",
      icon: "star",
      title: escapeHtml(c.guide),
      body: `<p class="hud-dlg__note">${escapeHtml(c.guideHint)}</p><section><h3>${escapeHtml(c.glossaryTitle)}</h3><dl class="hud-guide__terms">${terms}</dl></section>`,
      foot: `<button type="button" class="btn btn--ghost" data-action="coach-reset">${escapeHtml(c.replay)}</button>`,
    });
  }

  // ------------------------------------------------------------ first-time tips

  /** Where each panel's tip points (§3.7 U8a): the one thing to look at or do there. */
  private static readonly COACH_TARGET: Readonly<Record<CoachId, string>> = {
    build: ".hud-panel__body .hud-limit__chip",
    staff: ".hud-panel__body .hud-flow",
    menu: ".hud-panel__body .hud-tiers:not([hidden])",
    goals: ".hud-panel__body .hud-card",
    finance: ".hud-modal .hud-fin__hero",
    level: ".hud-modal .hud-lvl__track",
    weather: '.hud-panel__body [data-card="awning"]',
    campaign: ".hud-modal .hud-campaign__cards",
    order: ".hud-modal .hud-order__opts",
    report: ".hud-modal .hud-report__list",
  };

  private coachEl: HTMLElement | null = null;
  private coachTarget: HTMLElement | null = null;
  private coachId: CoachId | null = null;

  /** Shows a panel's tip the first time it opens: one bubble at a time, pointing at its target. */
  private coach(id: CoachId): void {
    if (this.coachEl || getSeen().has(id)) return;
    requestAnimationFrame(() => {
      if (this.coachEl) return;
      const target = this.root.querySelector<HTMLElement>(Hud.COACH_TARGET[id]);
      if (!target || target.getClientRects().length === 0) return;
      const c = S().coach;
      const bubble = el("div", "hud-coach");
      bubble.setAttribute("role", "dialog");
      bubble.setAttribute("aria-live", "polite");
      bubble.setAttribute("aria-label", c.guide);
      bubble.innerHTML = `<p>${escapeHtml(c.tips[id])}</p>
        <div class="hud-coach__row"><button type="button" class="hud-coach__skip" data-coach="skip">${escapeHtml(c.skipAll)}</button><button type="button" class="btn btn--gold" data-coach="ok">${escapeHtml(c.ok)}</button></div>`;
      bubble.addEventListener("click", (e) => {
        const pick = (e.target as HTMLElement).closest<HTMLElement>("[data-coach]")?.dataset.coach;
        if (pick === "skip") {
          markSeen(COACH_IDS);
          this.endCoach(false);
        } else if (pick === "ok") this.endCoach(true);
      });
      this.root.append(bubble);
      target.scrollIntoView({ block: "nearest" });
      target.classList.add("is-coached");
      this.coachEl = bubble;
      this.coachTarget = target;
      this.coachId = id;
      this.placeCoach();
    });
  }

  /** Puts the bubble under its target (above it when there is no room), or ends it if the target is gone. */
  private placeCoach(): void {
    const bubble = this.coachEl;
    const target = this.coachTarget;
    if (!bubble || !target) return;
    if (!target.isConnected || target.getClientRects().length === 0) {
      this.endCoach(false);
      return;
    }
    const r = target.getBoundingClientRect();
    const b = bubble.getBoundingClientRect();
    const below = r.bottom + 12 + b.height <= window.innerHeight - 8;
    const top = below ? r.bottom + 12 : Math.max(8, r.top - 12 - b.height);
    const left = Math.min(Math.max(8, r.left + r.width / 2 - b.width / 2), window.innerWidth - b.width - 8);
    bubble.style.top = `${Math.round(top)}px`;
    bubble.style.left = `${Math.round(left)}px`;
    bubble.style.setProperty("--arrow-x", `${Math.round(Math.min(Math.max(16, r.left + r.width / 2 - left), b.width - 16))}px`);
    bubble.classList.toggle("is-above", !below);
  }

  /** Removes the bubble; `seen` records the tip so it doesn't come back (a closed panel just hides it for now). */
  private endCoach(seen: boolean): void {
    if (seen && this.coachId) markSeen([this.coachId]);
    this.coachTarget?.classList.remove("is-coached");
    this.coachEl?.remove();
    this.coachEl = null;
    this.coachTarget = null;
    this.coachId = null;
  }

  /** Shows a dialog in the one panel pattern; redrawing the same dialog keeps where its body was scrolled. */
  private renderDialog(d: DialogSpec): void {
    const open = this.modal.getAttribute("aria-hidden") === "false";
    const was = open && this.modal.querySelector(`[aria-labelledby="${d.id}"]`) ? (this.modal.querySelector(".hud-dlg__body")?.scrollTop ?? 0) : 0;
    this.modal.innerHTML = dialog(d);
    const body = this.modal.querySelector(".hud-dlg__body");
    if (body && was) body.scrollTop = was;
    this.modal.setAttribute("aria-hidden", "false");
  }

  /** A toast through the one alert queue (§3.7 U6): one on screen, repeats merge as "×N", problems first. */
  toast(text: string, kind: Tone): void {
    const r = this.alerts.push(text, kind);
    if (r === "show") this.showToast();
    else if (r === "merged") this.showToast(true);
  }

  private readonly alerts = new AlertQueue();
  private toastTimers: number[] = [];

  /** Draws the queue's current alert; `again` refreshes the one on screen (a merged repeat) and restarts its time. */
  private showToast(again = false): void {
    const a = this.alerts.current;
    for (const id of this.toastTimers) window.clearTimeout(id);
    if (!again) this.toasts.replaceChildren();
    if (!a) return;
    let t = this.toasts.firstElementChild as HTMLElement | null;
    if (!t) {
      t = el("div", `hud-toast hud-toast--${a.tone}`);
      this.toasts.append(t);
    }
    t.classList.remove("is-out");
    t.textContent = alertText(a);
    const node = t;
    // shorter when others wait, so a burst doesn't trail on for long
    const showMs = this.alerts.backlog > 0 ? 1600 : 2200;
    this.toastTimers = [
      window.setTimeout(() => node.classList.add("is-out"), showMs),
      window.setTimeout(() => {
        this.alerts.done();
        this.showToast();
      }, showMs + 400),
    ];
  }

  /** Settings: account (guest / Google), profile, language and sound. */
  private showSettings(): void {
    const s = S().ui;
    const g = useTycoon.getState().game;
    const acc = account();
    const sound = isSoundEnabled();
    const music = isMusicEnabled();
    const vol = getVolumes();
    const volumeLabel: Readonly<Record<VolumeChannel, string>> = {
      master: s.volumeMaster,
      music: s.volumeMusic,
      sfx: s.volumeSfx,
      ambient: s.volumeAmbient,
    };
    const volumeRows = VOLUME_CHANNELS.map((ch) => {
      const pct = Math.round(vol[ch] * 100);
      const id = `hud-volume-${ch}`;
      return `<label class="hud-volume__row" for="${id}">
            <span>${escapeHtml(volumeLabel[ch])}</span>
            <input id="${id}" type="range" min="0" max="100" step="5" value="${pct}" data-volume="${ch}" aria-valuetext="${pct}%">
            <output for="${id}" data-volume-out="${ch}">${pct}%</output>
          </label>`;
    }).join("");
    const accountBody = acc.signedIn
      ? `<p class="hud-settings__line">${icon("check")}${escapeHtml(fmt(s.signedInStatus, { email: acc.email ?? "Google" }))}</p>
         <div class="hud-settings__row">
           <button type="button" class="btn btn--gold" data-action="cloud-save">${icon("cloud")}${escapeHtml(s.saveNow)}</button>
           <button type="button" class="btn btn--ghost" data-action="sign-out">${escapeHtml(s.signOut)}</button>
         </div>`
      : `<p class="hud-settings__line">${icon("user")}${escapeHtml(s.guestStatus)}</p>
         <button type="button" class="btn hud-google" data-action="google-login" ${acc.cloud ? "" : "disabled"}>
           <span class="hud-google__g" aria-hidden="true">G</span>${escapeHtml(s.loginGoogle)}
         </button>
         ${acc.cloud ? "" : `<p class="hud-settings__note">${escapeHtml(s.cloudOff)}</p>`}`;
    const p = g.profile;
    this.renderDialog({
      cls: "hud-settings",
      id: "settings-title",
      icon: "settings",
      title: escapeHtml(s.settingsTitle),
      body: `
        <section><h3>${escapeHtml(s.accountSection)}</h3>${accountBody}</section>
        <section>
          <h3>${escapeHtml(s.profileSection)}</h3>
          <div class="hud-settings__row">
            <p><b>${escapeHtml(p?.name ?? "—")}</b>${p ? ` · ${escapeHtml(s.honorific[p.gender])} Juragan` : ""}</p>
            <button type="button" class="btn btn--ghost" data-action="edit-profile">${escapeHtml(s.edit)}</button>
          </div>
        </section>
        <section>
          <h3>${escapeHtml(s.language)}</h3>
          <div class="hud-lang" role="group" aria-label="${escapeHtml(s.language)}">
            <button type="button" data-action="lang" data-id="id" class="${lang() === "id" ? "is-on" : ""}">Bahasa Indonesia</button>
            <button type="button" data-action="lang" data-id="en" class="${lang() === "en" ? "is-on" : ""}">English</button>
          </div>
        </section>
        <section>
          <h3>${escapeHtml(s.textSize)}</h3>
          <div class="hud-lang" role="group" aria-label="${escapeHtml(s.textSize)}">
            ${TEXT_SCALES.map((v, i) => {
              const on = getTextScale() === v;
              const label = [s.textNormal, s.textLarge, s.textXL][i] ?? "";
              return `<button type="button" data-action="text-scale" data-id="${v}" class="${on ? "is-on" : ""}" aria-pressed="${on}">${escapeHtml(label)}</button>`;
            }).join("")}
          </div>
        </section>
        <section>
          <h3>${escapeHtml(s.sound)}</h3>
          <button type="button" class="btn btn--ghost" data-action="sound" aria-pressed="${sound}">${icon(sound ? "sound" : "soundOff")}${escapeHtml(sound ? s.soundOn : s.soundOff)}</button>
          <button type="button" class="btn btn--ghost" data-action="music" aria-pressed="${music}">${icon(music ? "music" : "musicOff")}${escapeHtml(music ? s.musicOn : s.musicOff)}</button>
          <div class="hud-volume">${volumeRows}</div>
        </section>`,
    });
  }

  private async googleLogin(btn: HTMLButtonElement): Promise<void> {
    const s = S().ui;
    btn.disabled = true;
    // keep the device save current before leaving for Google's sign-in page
    await persistTycoon();
    this.toast(s.loginOpening, "info");
    const res = await loginWithGoogle();
    if (!res.ok) {
      this.toast(s.loginFailed, "error");
      btn.disabled = false;
    }
  }

  /** Show the welcome-back earnings, if any are waiting. */
  private showPendingOffline(): void {
    const offline = useTycoon.getState().offline;
    if (offline) this.showOffline(offline);
    else this.modal.setAttribute("aria-hidden", "true");
  }

  /** The starting-mode cards and the no-debt choice on the first-play sheet (§7.1). */
  private startPicker(): string {
    const t = S().ui.start;
    const picked = this.modal.querySelector<HTMLInputElement>("input[name=start]:checked")?.value ?? DEFAULT_START;
    const noDebt = this.modal.querySelector<HTMLInputElement>("#start-nodebt")?.checked ?? false;
    const iconMap: Record<StartModeId, IconName> = { rumahan: "land", warung: "shop", rumahMakan: "build", warisan: "design" };
    const cards = START_MODES.map(
      (m) => `<label class="hud-start__mode">
        <input type="radio" name="start" value="${m.id}" ${picked === m.id ? "checked" : ""} />
        <div class="hud-start__card">
          <div class="hud-start__icon">${icon(iconMap[m.id])}</div>
          <div class="hud-start__info">
            <b>${escapeHtml(t.modes[m.id].name)}</b>
            <em class="hud-start__tag is-${m.difficulty}">${escapeHtml(t.difficulty[m.difficulty])}</em>
          </div>
          <small data-start-line="${m.id}" class="hud-start__detail">${escapeHtml(startLine(m.id, !noDebt))}</small>
        </div>
      </label>`,
    ).join("");
    return `<fieldset class="hud-start">${cards}</fieldset>`;
  }

  /**
   * The profile sheet: warung name and the owner (Pak / Bu Juragan). On first
   * play it can't be dismissed until it's filled in; later it's for editing.
   */
  private showProfile(first: boolean): void {
    const s = S().ui;
    const g = useTycoon.getState().game;
    const typed = this.modal.querySelector<HTMLInputElement>("#profile-name")?.value;
    const name = typed ?? g.profile?.name ?? "";
    const picked = this.modal.querySelector<HTMLInputElement>("input[name=gender]:checked")?.value ?? g.profile?.gender ?? "";
    const lv = repLevel(g.juraganPoints);
    let activeStep: 1 | 2 = this.modal.querySelector<HTMLElement>('.hud-profile__step[data-step="2"]:not([hidden])') ? 2 : 1;
    const option = (value: "pria" | "wanita", label: string) => `
      <label class="hud-profile__gender">
        <input type="radio" name="gender" value="${value}" ${picked === value ? "checked" : ""} required />
        <div class="hud-profile__gender-card">
          <b aria-hidden="true"><img class="hud-profile__avatar" src="/assets/avatars/juragan-${value}.png" alt="" /></b>
          <span>${escapeHtml(label)}</span>
          <small>${escapeHtml(s.honorific[value])} Juragan</small>
        </div>
      </label>`;
    this.modal.innerHTML = `
      <form class="hud-modal__card hud-dlg hud-profile${first ? " is-onboarding" : ""}" role="dialog" aria-modal="true" aria-labelledby="profile-title" novalidate>
        <header class="hud-dlg__head">
          <span class="hud-dlg__icon">${icon(first ? "shop" : "user")}</span>
          <div class="hud-dlg__titles">
            <h2 id="profile-title">${escapeHtml(first ? s.profileTitle : s.profileEditTitle)}</h2>
            <p>${escapeHtml(s.profileHint)}</p>
          </div>
          ${first ? "" : closeButton("modal-close", s.closePanel)}
        </header>
        <div class="hud-dlg__body hud-profile__body">
          ${first ? `<div class="hud-menu-tabs hud-profile__tabs" role="tablist">
            <button type="button" role="tab" class="hud-menu-tab is-active" data-onboard-tab="1" aria-selected="true">${escapeHtml(s.profileTab1)}</button>
            <button type="button" role="tab" class="hud-menu-tab" data-onboard-tab="2" aria-selected="false">${escapeHtml(s.profileTab2)}</button>
          </div>` : ""}
          ${first ? `<div class="hud-profile__step" data-step="1">
            <div class="hud-profile__section">
              <label class="hud-profile__field" for="profile-name">${escapeHtml(s.profileName)}</label>
              <input id="profile-name" class="hud-profile__input" type="text" required minlength="2" maxlength="24" autocomplete="off" spellcheck="false"
                placeholder="${escapeHtml(s.profilePlaceholder)}" value="${escapeHtml(name)}" aria-describedby="profile-error" />
            </div>
            <div class="hud-profile__section">
              <div class="hud-profile__section-label">${escapeHtml(s.profileGender)}</div>
              <fieldset class="hud-profile__genders">
                <legend class="sr-only">${escapeHtml(s.profileGender)}</legend>
                ${option("pria", s.genderPria)}
                ${option("wanita", s.genderWanita)}
              </fieldset>
            </div>
          </div>
          <div class="hud-profile__step" data-step="2" hidden>
            <div class="hud-profile__section-label">${escapeHtml(S().ui.start.title)}</div>
            ${this.startPicker()}
            <label class="hud-profile__nodebt"><input type="checkbox" id="start-nodebt" /> <span>${escapeHtml(S().ui.start.noDebt)}</span></label>
          </div>` : `
            <div class="hud-profile__section">
              <label class="hud-profile__field" for="profile-name">${escapeHtml(s.profileName)}</label>
              <input id="profile-name" class="hud-profile__input" type="text" required minlength="2" maxlength="24" autocomplete="off" spellcheck="false"
                placeholder="${escapeHtml(s.profilePlaceholder)}" value="${escapeHtml(name)}" aria-describedby="profile-error" />
            </div>
            <div class="hud-profile__section">
              <div class="hud-profile__section-label">${escapeHtml(s.profileGender)}</div>
              <fieldset class="hud-profile__genders">
                <legend class="sr-only">${escapeHtml(s.profileGender)}</legend>
                ${option("pria", s.genderPria)}
                ${option("wanita", s.genderWanita)}
              </fieldset>
            </div>
            <p class="hud-profile__rep">${icon("star")}<span><b>${escapeHtml(fmt(s.repLevel, { n: lv }))} · ${escapeHtml(s.repTitles[repTitleIndex(lv)] ?? "")}</b><small>${escapeHtml(s.repHint)}</small></span></p>
          `}
          <p id="profile-error" class="hud-profile__error" role="alert"></p>
        </div>
        <footer class="hud-dlg__foot hud-profile__foot">
          ${first ? `
            <button type="button" class="btn btn--gold hud-profile__next" data-action="onboard-next">${escapeHtml(s.profileNext)}</button>
            <button type="button" class="btn btn--ghost hud-profile__back" data-action="onboard-back" hidden>${escapeHtml(s.profileBack)}</button>
            <button type="submit" class="btn btn--gold hud-profile__submit" hidden>${escapeHtml(s.profileStart)}</button>
          ` : `
            <button type="submit" class="btn btn--gold hud-profile__submit">${escapeHtml(s.profileSave)}</button>
          `}
        </footer>
      </form>`;
    this.modal.setAttribute("aria-hidden", "false");
    const form = this.modal.querySelector<HTMLFormElement>(".hud-profile");
    const input = this.modal.querySelector<HTMLInputElement>("#profile-name");
    const errEl = this.modal.querySelector("#profile-error");
    const step1 = this.modal.querySelector<HTMLElement>('.hud-profile__step[data-step="1"]');
    const step2 = this.modal.querySelector<HTMLElement>('.hud-profile__step[data-step="2"]');
    const tab1 = this.modal.querySelector<HTMLButtonElement>('[data-onboard-tab="1"]');
    const tab2 = this.modal.querySelector<HTMLButtonElement>('[data-onboard-tab="2"]');
    const nextBtn = this.modal.querySelector<HTMLButtonElement>('[data-action="onboard-next"]');
    const backBtn = this.modal.querySelector<HTMLButtonElement>('[data-action="onboard-back"]');
    const submitBtn = this.modal.querySelector<HTMLButtonElement>('button[type="submit"]');

    const validateStep1 = (): boolean => {
      const checkedName = checkName(input?.value ?? "");
      if (!checkedName.ok) {
        setText(errEl, reasonText({ ok: false, reason: checkedName.error }));
        input?.focus();
        return false;
      }
      const gender = this.modal.querySelector<HTMLInputElement>("input[name=gender]:checked")?.value;
      if (!isGender(gender)) {
        setText(errEl, reasonText({ ok: false, reason: "noGender" }));
        return false;
      }
      setText(errEl, "");
      return true;
    };

    const showStep = (step: 1 | 2): void => {
      if (!first) return;
      if (step === 2 && !validateStep1()) return;
      activeStep = step;
      const isOne = step === 1;
      if (step1) step1.hidden = !isOne;
      if (step2) step2.hidden = isOne;
      tab1?.classList.toggle("is-active", isOne);
      tab1?.setAttribute("aria-selected", String(isOne));
      tab2?.classList.toggle("is-active", !isOne);
      tab2?.setAttribute("aria-selected", String(!isOne));
      if (nextBtn) nextBtn.hidden = !isOne;
      if (backBtn) backBtn.hidden = isOne;
      if (submitBtn) submitBtn.hidden = isOne;
      setText(errEl, "");
      if (isOne) input?.focus();
    };

    if (first) {
      if (activeStep === 2 && checkName(name).ok && isGender(picked)) showStep(2);
      else {
        showStep(1);
        input?.focus();
      }
      tab1?.addEventListener("click", () => showStep(1));
      tab2?.addEventListener("click", () => showStep(2));
      nextBtn?.addEventListener("click", () => showStep(2));
      backBtn?.addEventListener("click", () => showStep(1));
      input?.addEventListener("input", () => {
        if (errEl?.textContent) setText(errEl, "");
      });
      for (const r of this.modal.querySelectorAll<HTMLInputElement>("input[name=gender]")) {
        r.addEventListener("change", () => {
          if (errEl?.textContent) setText(errEl, "");
        });
      }
    }

    // each mode's cash and loan follow the no-debt choice
    const lines = (): void => {
      const debt = !this.modal.querySelector<HTMLInputElement>("#start-nodebt")?.checked;
      for (const m of START_MODES) setText(this.modal.querySelector(`[data-start-line="${m.id}"]`), startLine(m.id, debt));
    };
    this.modal.querySelector("#start-nodebt")?.addEventListener("change", lines);
    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      if (first && activeStep === 1) {
        showStep(2);
        return;
      }
      const gender = this.modal.querySelector<HTMLInputElement>("input[name=gender]:checked")?.value;
      const store = useTycoon.getState();
      const mode = (this.modal.querySelector<HTMLInputElement>("input[name=start]:checked")?.value ?? DEFAULT_START) as StartModeId;
      const debt = !this.modal.querySelector<HTMLInputElement>("#start-nodebt")?.checked;
      if (!store.setProfile(input?.value ?? "", gender, first ? { mode, debt } : undefined)) {
        const failure = useTycoon.getState().lastError?.failure;
        setText(errEl, failure ? reasonText(failure) : "");
        if (first && (failure?.reason === "nameShort" || failure?.reason === "nameLong" || failure?.reason === "noGender")) {
          activeStep = 1;
          if (step1) step1.hidden = false;
          if (step2) step2.hidden = true;
          tab1?.classList.add("is-active");
          tab1?.setAttribute("aria-selected", "true");
          tab2?.classList.remove("is-active");
          tab2?.setAttribute("aria-selected", "false");
          if (nextBtn) nextBtn.hidden = false;
          if (backBtn) backBtn.hidden = true;
          if (submitBtn) submitBtn.hidden = true;
        }
        return;
      }
      const p = useTycoon.getState().game.profile;
      playSfx("goal");
      if (p) this.toast(first ? fmt(s.welcomeOwner, { hon: s.honorific[p.gender], name: p.name }) : s.profileSaved, "good");
      if (first) this.showPendingOffline();
      else this.modal.setAttribute("aria-hidden", "true");
    });
  }

  /** Juragan level-up: a big toast, a confetti burst and a fanfare (no cash gift, §8.2). */
  private celebrate(level: number): void {
    const s = S().ui;
    this.toast(fmt(s.repUp, { n: level, title: s.repTitles[repTitleIndex(level)] ?? "" }), "good");
    playSfx("levelup");
    const burst = el("div", "hud-confetti");
    burst.setAttribute("aria-hidden", "true");
    const colors = ["#f5b82e", "#e5484d", "#3cb371", "#3d8bfd", "#f07fb0"];
    for (let i = 0; i < 28; i++) {
      const bit = el("i");
      bit.style.left = `${4 + Math.random() * 92}%`;
      bit.style.background = colors[i % colors.length] ?? "#f5b82e";
      bit.style.animationDelay = `${Math.random() * 0.4}s`;
      bit.style.setProperty("--drift", `${(Math.random() - 0.5) * 140}px`);
      burst.append(bit);
    }
    this.root.append(burst);
    window.setTimeout(() => burst.remove(), 2600);
  }

  /** The optional shop: what each item does, its price in rupiah, and whether it's owned. */
  private showShop(): void {
    const s = S().ui;
    const g = useTycoon.getState().game;
    const pay = paymentProvider();
    const banner = pay.testMode ? `<p class="hud-shop__banner is-test">${escapeHtml(s.shopTest)}</p>` : pay.available ? "" : `<p class="hud-shop__banner">${escapeHtml(s.shopUnavailable)}</p>`;
    const items = SHOP_ITEMS.map((item) => {
      const t = s.shopItems[item.id];
      const owned = !canBuy(g, item.id);
      const cash = itemCash(g, item.id);
      const gives = cash > 0 ? `<small class="hud-shop__gives">${escapeHtml(fmt(s.shopGives, { money: formatMoney(cash) }))}</small>` : "";
      const action = owned
        ? `<button type="button" class="btn btn--ghost" disabled>${escapeHtml(s.shopOwned)}</button>`
        : `<button type="button" class="btn btn--gold" data-action="buy" data-id="${item.id}" ${pay.available ? "" : "disabled"}>${escapeHtml(priceLabel(item.priceIdr))}</button>`;
      return `<li class="hud-shop__item ${owned ? "is-owned" : ""}">
        ${badge(item.id, "hud-shop__icon")}
        <div><b>${escapeHtml(t.name)}</b><p>${escapeHtml(t.desc)}</p>${gives}</div>
        ${action}
      </li>`;
    }).join("");
    this.renderDialog({
      cls: "hud-shop",
      id: "shop-title",
      icon: "shop",
      title: escapeHtml(s.shopTitle),
      body: `<p class="hud-dlg__note">${escapeHtml(s.shopHint)}</p>${banner}<ul class="hud-shop__items">${items}</ul>`,
    });
  }

  private async buy(id: ShopItemId): Promise<void> {
    const s = S().ui;
    const item = SHOP_BY_ID[id];
    if (!item || !canBuy(useTycoon.getState().game, id)) return;
    const result = await paymentProvider().purchase(item);
    if (result.status === "paid") {
      const cash = useTycoon.getState().grantPurchase(id);
      playSfx("cashier");
      this.toast(`${fmt(s.shopThanks, { name: s.shopItems[id].name })}${cash > 0 ? ` · +${formatMoney(cash)}` : ""}`, "good");
    } else if (result.status === "failed") {
      this.toast(s.shopFailed, "error");
    }
    this.showShop();
  }

  /** Test mode only: ask before simulating a purchase, so it's never a surprise. */
  confirmTestPurchase(item: ShopItem): Promise<boolean> {
    const s = S().ui;
    return new Promise((resolve) => {
      this.modal.innerHTML = `
        <div class="hud-modal__card" role="alertdialog" aria-modal="true" aria-labelledby="pay-title">
          <div class="hud-modal__icon">${icon("flask")}</div>
          <h2 id="pay-title">${escapeHtml(s.testPayTitle)}</h2>
          <p>${escapeHtml(fmt(s.testPayBody, { name: s.shopItems[item.id].name, price: priceLabel(item.priceIdr) }))}</p>
          <div class="hud-shop__confirm">
            <button type="button" class="btn btn--ghost" data-pay="no">${escapeHtml(s.cancel)}</button>
            <button type="button" class="btn btn--gold" data-pay="yes">${escapeHtml(s.testPayOk)}</button>
          </div>
        </div>`;
      this.modal.setAttribute("aria-hidden", "false");
      const card = this.modal.querySelector(".hud-modal__card");
      card?.addEventListener("click", (e) => {
        const pick = (e.target as HTMLElement).closest<HTMLElement>("[data-pay]")?.dataset.pay;
        if (pick) resolve(pick === "yes");
      });
    });
  }

  /** The 7-day gift calendar. */
  private showDaily(): void {
    const s = S().ui;
    const g = useTycoon.getState().game;
    const st = dailyStatus(g.daily, Date.now());
    const week = currentWeek(g.daily, eraOf(g), Date.now());
    // the week follows the calendar: earlier days are claimed or missed, later ones still to come
    const claimed = st.newWeek ? [] : g.daily.claimed;
    const cards = Array.from({ length: DAILY_DAYS }, (_, i) => {
      const state = claimed.includes(i) ? "is-done" : i < st.day ? "is-missed" : i === st.day && st.available ? "is-today" : "";
      const big = i === DAILY_DAYS - 1;
      const points = dailyPoints(i);
      return `<li class="hud-daily__day ${state} ${big ? "is-big" : ""}">
        <small>${escapeHtml(fmt(s.dailyDay, { n: i + 1 }))}</small>
        ${badge(big ? "gift" : "coins", "hud-daily__icon")}
        <b>${escapeHtml(formatMoney(week[i] ?? 0))}</b>${points > 0 ? `<small>${escapeHtml(fmt(s.dailyPoints, { n: points }))}</small>` : ""}${
          state === "is-missed" ? `<small class="hud-daily__missed">${escapeHtml(s.dailyMissed)}</small>` : ""
        }
        ${state === "is-done" ? "<em aria-hidden=\"true\">✓</em>" : ""}
      </li>`;
    }).join("");
    // tomorrow is the next day of this week, or day 1 of a new one after day 7
    const next = st.day + 1 < DAILY_DAYS ? st.day + 2 : 1;
    this.renderDialog({
      cls: "hud-daily",
      id: "daily-title",
      icon: "gift",
      title: escapeHtml(s.dailyTitle),
      body: `<p class="hud-dlg__note">${escapeHtml(s.dailyHint)}</p><ol class="hud-daily__days">${cards}</ol>`,
      foot: st.available
        ? `<button type="button" class="btn btn--gold" data-action="claim-daily">${escapeHtml(s.dailyClaim)} · ${escapeHtml(formatMoney(week[st.day] ?? 0))}</button>`
        : `<button type="button" class="btn btn--ghost" disabled>${escapeHtml(s.dailyDone)}</button><p class="hud-daily__back">${escapeHtml(fmt(s.dailyBack, { n: next }))}</p>`,
    });
  }

  // ------------------------------------------------------------ clock and calendar

  private clockNight: boolean | null = null;
  /** Key for the closing card's structural state; updating summary/stars in place avoids dropping button taps on late payouts. */
  private dayBannerKey = "";
  private dayBannerSummary = "";
  private dayBannerStars = "";
  private flowPlayedDay = -1;

  /** Clock chip and the closed-for-the-night summary (gameplay-loop.md §4.6); the scene draws the sky. */
  private renderClock(g: GameState): void {
    const c = S().calendar;
    const t = gameTime(g.worldMinutes);
    const time = `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`;
    const wd = c.weekdayShort[t.weekday] ?? "";
    setText(this.top.querySelector("[data-clock-time]"), time);
    setText(this.top.querySelector("[data-clock-wd]"), wd);
    setText(this.top.querySelector("[data-clock-phase]"), ` · ${c.phase[t.phase]}`);
    const weather = weatherOn(g, g.activeBranch).actual;
    setText(this.top.querySelector("[data-clock-weather]"), t.phase === "tutup" ? "" : WEATHER_EMOJI[weather]);
    const chip = this.top.querySelector<HTMLElement>(".hud-clock");
    if (chip) {
      const today = t.phase === "tutup" ? "" : ` · ${fmt(c.weatherToday, { weather: c.weather[weather], effect: weatherEffect(weather) })}`;
      chip.setAttribute("aria-label", fmt(c.chipLabel, { wd: c.weekday[t.weekday] ?? "", time, phase: c.phase[t.phase] }) + today);
      chip.dataset.phase = t.phase;
    }
    const night = t.phase === "malam" || t.phase === "larut" || t.phase === "tutup";
    if (night !== this.clockNight) {
      this.clockNight = night;
      const ic = this.top.querySelector("[data-clock-icon]");
      if (ic) ic.innerHTML = icon(night ? "moon" : "sun");
    }

    this.dayBanner.hidden = t.phase !== "tutup";
    if (t.phase === "tutup") {
      const d = g.dayStats;
      const b = g.branches[g.activeBranch];
      const resting = useTycoon.getState().nightHold;
      const summary = fmt(c.summary, { served: d.served, money: formatMoney(d.earned), walkouts: d.walkouts });
      const stars = closedStarsHtml(g, t.day);
      const key = JSON.stringify([
        t.day,
        g.activeBranch,
        g.lastStatement?.day === t.day ? g.lastStatement.net : null,
        g.lastStatement?.branches[g.activeBranch]?.restock ?? 0,
        b?.orderPlan,
        b?.lastCampaign?.endDay === t.day ? b.lastCampaign : null,
        b?.campaign?.id ?? null,
        d.day === t.day ? d.soldOut ?? null : null,
        resting,
        lang(),
      ]);
      if (key !== this.dayBannerKey) {
        this.dayBanner.innerHTML = `<div class="hud-day__head">${badge("moon", "hud-event__icon")}<span class="hud-event__text"><b>${escapeHtml(
          fmt(c.closedTitle, { weekday: c.weekday[t.weekday] ?? "", n: t.day }),
        )}</b><small data-day-summary>${escapeHtml(summary)}</small></span></div>${daySection(c.secToday, closedResult(g, t.day, this.flowPlayedDay === t.day))}${closedShift(g, t.day, resting)}<small class="hud-day__reopen">${escapeHtml(c.reopen)}</small>`;
        this.dayBannerKey = key;
        this.dayBannerSummary = summary;
        this.dayBannerStars = stars;
        // the lines play in once a day; later redraws (late guests paying) show them still
        if (g.lastStatement?.day === t.day) this.flowPlayedDay = t.day;
      } else {
        if (summary !== this.dayBannerSummary) {
          setText(this.dayBanner.querySelector("[data-day-summary]"), summary);
          this.dayBannerSummary = summary;
        }
        if (stars !== this.dayBannerStars) {
          const box = this.dayBanner.querySelector("[data-day-stars]");
          if (box) box.innerHTML = stars;
          this.dayBannerStars = stars;
        }
      }
    }
  }

  /**
   * The basic market panel (§5.9): each phase's guests at this branch, what each type
   * likes, and the dish it picks most on today's menu. Rivals come with T4.
   */
  private showMarket(): void {
    const mk = S().market;
    const g = useTycoon.getState().game;
    const b = g.branches[g.activeBranch];
    if (!b) return;
    const now = phaseAt(g.worldMinutes);
    const sections = PHASES.map((p) => {
      const params = branchParams(b, g.menu, g.activeBranch, 1, { arrivals: 1, cookSpeed: 1, phase: p.id, guestBoost: branchMods(g, g.activeBranch, Date.now()).guestBoost ?? {} });
      const rows = (Object.entries(params.guestMix) as [GuestTypeId, number][])
        .sort((x, y) => y[1] - x[1])
        .map(([t, share]) => {
          const tw = params.typeWeights[t] ?? {};
          const fav = (Object.entries(tw) as [DishId, number][]).sort((x, y) => y[1] - x[1])[0]?.[0];
          const likes = GUEST_TYPES[t].prefers.map((c) => mk.likes[c]).join(", ");
          return `<li><b>${escapeHtml(mk.type[t])}</b><small>${escapeHtml(fmt(mk.line, { pct: Math.round(share * 100), likes, dish: fav ? DISH_BY_ID[fav].name : "—" }))}</small></li>`;
        })
        .join("");
      return `<section class="${p.id === now ? "is-now" : ""}"><h3>${escapeHtml(S().calendar.phase[p.id])}</h3><ul class="hud-market__list">${rows}</ul></section>`;
    }).join("");
    this.renderDialog({
      cls: "hud-market",
      id: "market-title",
      icon: "guests",
      title: escapeHtml(mk.title),
      sub: escapeHtml(mk.sub),
      body: `${sections}<p class="hud-dlg__note">${escapeHtml(mk.hint)}</p>`,
    });
  }

  /**
   * The menu report (§8.4): the last closed day's dishes at this branch, each with its
   * servings, profit, plain group and what to do about it.
   */
  private showMenuReport(): void {
    const m = S().menuBoard;
    const g = useTycoon.getState().game;
    const b = g.branches[g.activeBranch];
    const st = g.lastStatement;
    const take = st?.branches[g.activeBranch];
    const lines = b && take?.dishes ? menuReport(take.dishes, menuOf(b, g.menu), g.menu) : [];
    const rows = lines
      .map(
        (l) => `<li class="hud-report__row hud-report__row--${l.group}">
          <span><b>${escapeHtml(DISH_BY_ID[l.dish].name)}</b><small>${escapeHtml(fmt(m.row, { n: Math.round(l.n), money: formatMoney(l.contribution) }))}</small></span>
          <span class="hud-report__group"><b>${escapeHtml(m.group[l.group])}</b><small>${escapeHtml(m.tip[l.group])}</small></span></li>`,
      )
      .join("");
    this.renderDialog({
      cls: "hud-report",
      id: "report-title",
      icon: "menu",
      title: escapeHtml(m.title),
      sub: escapeHtml(st ? fmt(m.sub, { n: st.day }) : ""),
      body: rows ? `<ol class="hud-report__list">${rows}</ol>` : `<p class="hud-stats__empty">${escapeHtml(m.empty)}</p>`,
    });
    if (rows) this.coach("report");
  }

  /** Combo builder (§8.4): pair an active main dish with an active drink (-10%, +60% add-on). */
  private showPakets(): void {
    const m = S().menuBoard;
    const g = useTycoon.getState().game;
    const b = g.branches[g.activeBranch];
    if (!b) return;
    const onMenu = menuOf(b, g.menu);
    const mains = onMenu.filter((d) => !DRINK_DISHES.has(d));
    const drinks = onMenu.filter((d) => DRINK_DISHES.has(d));
    const current = activePakets(b, g.menu, false);
    const cap = paketSlots(b);
    const pairs = mains.flatMap((main) =>
      drinks.map((drink) => {
        const active = current.some((pk) => pk.main === main && pk.drink === drink);
        const fav = isFavoritePaket(main, drink);
        const disabled = !active && current.length >= cap;
        const sumP = (dishPrice(DISH_BY_ID[main], g.menu[main] ?? 0) * tierPrice(b, main) + dishPrice(DISH_BY_ID[drink], g.menu[drink] ?? 0) * tierPrice(b, drink)) * localPriceMult(g.activeBranch, main);
        const comboP = Math.round(sumP * (1 - MENU.paketDiscount));
        return `<li class="hud-report__row">
          <span><b>${escapeHtml(DISH_BY_ID[main].name)} + ${escapeHtml(DISH_BY_ID[drink].name)}</b>${fav ? ` <small>${escapeHtml(m.paketFavorite)}</small>` : ""}<small>${escapeHtml(formatMoney(comboP))}</small></span>
          <button type="button" class="btn ${active ? "btn--ghost" : "btn--gold"}" data-action="paket-toggle" data-main="${main}" data-drink="${drink}"${disabled ? " disabled" : ""}>${escapeHtml(active ? m.paketRemove : m.paketAdd)}</button>
        </li>`;
      }),
    ).join("");
    this.renderDialog({
      cls: "hud-report",
      id: "paket-title",
      icon: "menu",
      title: escapeHtml(m.paketTitle),
      sub: escapeHtml(m.paketSub),
      body: pairs ? `<ol class="hud-report__list">${pairs}</ol>` : `<p class="hud-stats__empty">${escapeHtml(m.paketEmpty)}</p>`,
    });
  }

  /**
   * Promosi (§7.4): each campaign with its effect, cost and forecast range, a capacity
   * warning when the warung can't serve the extra guests, and its launch button.
   */
  private showCampaigns(): void {
    this.coach("campaign"); // Show coach tip on first open
    const c = S().campaign;
    const g = useTycoon.getState().game;
    const b = g.branches[g.activeBranch];
    if (!b) return;
    const t = gameTime(g.worldMinutes);
    const startDay = t.phase === "tutup" ? t.day + 1 : t.day;
    const cards = T2_CAMPAIGNS.map((kind) => {
      const f = campaignForecast(g, g.activeBranch, kind);
      const weak = campaignStrength(kind, startDay, b.lastCampaign) < 1;
      const blocked = Boolean(b.campaign) || g.money < f.cost;
      return `<div class="hud-campaign__card">
        <b>${escapeHtml(c.name[kind])}</b><small>${escapeHtml(c.note[kind])}</small>
        <p class="hud-campaign__forecast">${escapeHtml(fmt(c.forecast, { low: f.low, high: f.high }))}</p>
        ${weak ? `<p class="hud-campaign__weak">${escapeHtml(c.repeat)}</p>` : ""}
        ${f.capacityWarning ? `<p class="hud-campaign__warn">${escapeHtml(fmt(c.warn, { n: f.lost }))}</p>` : ""}
        <button type="button" class="btn btn--gold" data-action="campaign" data-id="${kind}"${blocked ? " disabled" : ""}>${escapeHtml(fmt(c.launch, { money: formatMoney(f.cost) }))}</button>
      </div>`;
    }).join("");
    const run = b.campaign;
    const stopBtn = run
      ? `<button type="button" class="btn btn--ghost" data-action="pause-campaign">${escapeHtml(c.stop)}</button>`
      : "";
    this.renderDialog({
      cls: "hud-campaign",
      id: "campaign-title",
      icon: "guests",
      title: escapeHtml(c.title),
      sub: escapeHtml(run ? fmt(c.running, { name: c.name[run.id], day: run.endDay }) : c.sub),
      body: `<div class="hud-campaign__cards">${cards}</div><p class="hud-dlg__note">${escapeHtml(c.rules)}</p>`,
      ...(stopBtn ? { foot: stopBtn } : {}),
    });
  }

  private loanLender: "bank" | "online" | null = null;
  private loanAmount = 0;
  private loanTenor = 0;

  /**
   * Pinjaman (§7.3, §7.3.1): clear 2-step banking flow —
   * active/pending loans only when present, rescue card when in recovery,
   * then segmented Bank | Online tabs with a scannable 3-column receipt card.
   */
  private showLoanApplication(lender?: "bank" | "online" | null, amount?: number, tenor?: number): void {
    const m = S().finance.money;
    const g = useTycoon.getState().game;
    const era = eraOf(g);
    const bank = bankEligibility(g);
    const onlineBlocked = g.loans.some((l) => l.type === "online");
    this.loanLender = lender ?? (bank.eligible ? "bank" : "online");

    const debt = totalDebt(g);
    const loanSection = g.loans.length
      ? `<section class="hud-loan__section"><h3>${escapeHtml(m.yourLoans)}</h3><ul class="hud-report__list">${g.loans
          .map((l) => {
            const label = m.lenderName[l.type];
            const when = l.type === "online" ? m.scheduleDaily : m.scheduleWeekly;
            const cost = repayCost(l);
            const act = l.pending
              ? `<button type="button" class="btn btn--ghost" data-action="cancel-loan" data-id="${escapeHtml(l.id)}">${escapeHtml(m.cancelPending)}</button>`
              : `<button type="button" class="btn btn--ghost" data-action="repay-loan" data-id="${escapeHtml(l.id)}"${g.money < cost ? " disabled" : ""}>${escapeHtml(S().books.repay)} · ${escapeHtml(formatMoney(cost))}</button>`;
            const info = l.pending
              ? m.bankPending
              : fmt(m.nextPay, { money: formatMoney(Math.min(l.installment, l.balance)), when, left: formatMoney(l.balance) });
            const overdue = (l.overdue ?? 0) > 0
              ? `<small class="is-loss">${escapeHtml(fmt(m.overdueLine, { money: formatMoney(l.overdue ?? 0), fee: formatMoney(l.lateFees ?? 0) }))}</small>`
              : "";
            return `<li class="hud-report__row"><span><b>${escapeHtml(label)}</b><small>${escapeHtml(info)}</small>${overdue}</span>${act}</li>`;
          })
          .join("")}</ul></section>`
      : "";

    const rescueBlock = g.recovery && !g.recovery.rescueUsed
      ? (() => {
          const ro = rescueOffer(g);
          return `<div class="hud-loan__rescue"><div><b>🆘 ${escapeHtml(m.lenderName.rescue)}</b><small>${escapeHtml(fmt(S().finance.rescueAct, { money: formatMoney(ro.amount), total: formatMoney(ro.total) }))}</small></div>
            <button type="button" class="btn btn--gold" data-action="confirm-loan">${escapeHtml(m.loanConfirm)}</button></div>`;
        })()
      : "";

    const metCount = [bank.hasMinDays, bank.hasPositiveProfit, bank.noRecentLate, bank.notInRecovery, bank.noActiveBank].filter(Boolean).length;
    const bankTabSub = bank.eligible
      ? fmt(m.bankTabSubOk, { pct: Math.round(bank.rate4w * 100) })
      : fmt(m.bankTabSubLocked, { n: metCount });
    const onlineTabSub = onlineBlocked ? m.onlineTabBusy : m.onlineTabSub;

    const tabs = `<div class="hud-loan__tabs" role="tablist">
      <button type="button" role="tab" aria-selected="${this.loanLender === "bank"}" class="hud-loan__tab${this.loanLender === "bank" ? " is-active" : ""}${bank.eligible ? "" : " is-locked"}" data-action="loan-lender" data-id="bank">
        <b>🏦 ${escapeHtml(m.lenderName.bank)}</b><small>${escapeHtml(bankTabSub)}</small>
      </button>
      <button type="button" role="tab" aria-selected="${this.loanLender === "online"}" class="hud-loan__tab${this.loanLender === "online" ? " is-active" : ""}" data-action="loan-lender" data-id="online">
        <b>📱 ${escapeHtml(m.lenderName.online)}</b><small>${escapeHtml(onlineTabSub)}</small>
      </button>
    </div>`;

    const chk = (ok: boolean, text: string): string => `<li class="${ok ? "is-profit" : "is-loss"}">${ok ? "✓" : "✗"} ${escapeHtml(text)}</li>`;
    let panelHtml = "";
    if (this.loanLender === "bank") {
      if (!bank.eligible || bank.limit < 100_000) {
        panelHtml = `<div class="hud-loan__panel">
          <p class="hud-loan__limit">${escapeHtml(fmt(m.bankProgress, { n: metCount }))}</p>
          <ul class="hud-loan__checks">
            ${chk(bank.hasMinDays, fmt(m.bankChecks.minDays, { n: Math.min(BANK.minDays, bank.openDays) }))}
            ${chk(bank.hasPositiveProfit, fmt(m.bankChecks.profit, { money: formatMoney(Math.round(bank.avgNet7)) }))}
            ${chk(bank.noRecentLate, m.bankChecks.noLate)}
            ${chk(bank.notInRecovery, m.bankChecks.notRecovery)}
            ${chk(bank.noActiveBank, m.bankChecks.noOther)}
          </ul>
          <p class="hud-loan__warn">${escapeHtml(fmt(m.bankChecks.limitLine, { money: formatMoney(bank.limit) }))}</p>
        </div>`;
      } else {
        const amounts = [...new Set(BANK.shares.map((s) => Math.max(100_000, Math.floor((bank.limit * s) / 100_000) * 100_000)))];
        const chosenAmt = amount && amounts.includes(amount) ? amount : amounts[amounts.length - 1] ?? bank.limit;
        const chosenTenor: 4 | 8 | 12 = tenor === 4 || tenor === 12 ? tenor : 8;
        this.loanAmount = chosenAmt;
        this.loanTenor = chosenTenor;
        const offer = bankOffer(chosenAmt, chosenTenor, bank.rate4w);
        const amtChips = amounts.map((a) => `<button type="button" class="btn ${a === chosenAmt ? "btn--gold" : "btn--ghost"}" data-action="loan-amount" data-amount="${a}">${escapeHtml(formatMoney(a))}</button>`).join("");
        const tenorChips = BANK.tenorsWeeks.map((w) => `<button type="button" class="btn ${w === chosenTenor ? "btn--gold" : "btn--ghost"}" data-action="loan-tenor" data-tenor="${w}">${escapeHtml(fmt(m.weeksUnit, { n: w }))}</button>`).join("");
        panelHtml = `<div class="hud-loan__panel">
          <p class="hud-loan__label">${escapeHtml(m.formAmount)}</p><div class="hud-loan__chips">${amtChips}</div>
          <p class="hud-loan__label">${escapeHtml(m.formTenor)}</p><div class="hud-loan__chips">${tenorChips}</div>
          <div class="hud-loan__grid">
            <div><small>${escapeHtml(m.sumReceive)}</small><b>${escapeHtml(formatMoney(offer.amount))}</b><span>${escapeHtml(m.whenTomorrow)}</span></div>
            <div><small>${escapeHtml(m.sumPay)}</small><b>${escapeHtml(formatMoney(offer.weekly))}</b><span>${escapeHtml(m.perWeekShort)}</span></div>
            <div><small>${escapeHtml(m.sumTotal)}</small><b>${escapeHtml(formatMoney(offer.total))}</b><span>${escapeHtml(fmt(m.summaryRateBank, { pct: Math.round(offer.rate4w * 100) }))}</span></div>
          </div>
          <p class="hud-loan__catch">ⓘ ${escapeHtml(m.summaryWorstBank)}</p>
          <button type="button" class="btn btn--gold hud-loan__cta" data-action="submit-loan">${escapeHtml(fmt(m.submitLoanAmt, { money: formatMoney(offer.amount) }))}</button>
        </div>`;
      }
    } else if (onlineBlocked) {
      panelHtml = `<div class="hud-loan__panel"><p class="hud-loan__warn">${escapeHtml(m.onlineBusy)}</p></div>`;
    } else {
      const amounts = ONLINE.amounts[era];
      const chosenAmt = amount && amounts.includes(amount) ? amount : amounts[1] ?? amounts[0] ?? 500_000;
      const chosenTenor: 7 | 14 = tenor === 14 ? 14 : 7;
      this.loanAmount = chosenAmt;
      this.loanTenor = chosenTenor;
      const offer = onlineOffer(chosenAmt, chosenTenor);
      const amtChips = amounts.map((a) => `<button type="button" class="btn ${a === chosenAmt ? "btn--gold" : "btn--ghost"}" data-action="loan-amount" data-amount="${a}">${escapeHtml(formatMoney(a))}</button>`).join("");
      const tenorChips = ONLINE.tenorsDays.map((d) => `<button type="button" class="btn ${d === chosenTenor ? "btn--gold" : "btn--ghost"}" data-action="loan-tenor" data-tenor="${d}">${escapeHtml(fmt(m.daysUnit, { n: d }))}</button>`).join("");
      panelHtml = `<div class="hud-loan__panel">
        ${g.recovery ? `<p class="hud-loan__warn is-loss">⚠ ${escapeHtml(m.onlineWarnRecovery)}</p>` : ""}
        <p class="hud-loan__label">${escapeHtml(m.formAmount)}</p><div class="hud-loan__chips">${amtChips}</div>
        <p class="hud-loan__label">${escapeHtml(m.formTenor)}</p><div class="hud-loan__chips">${tenorChips}</div>
        <div class="hud-loan__grid">
          <div><small>${escapeHtml(m.sumReceive)}</small><b>${escapeHtml(formatMoney(offer.paidOut))}</b><span>${escapeHtml(m.whenNow)}</span></div>
          <div><small>${escapeHtml(m.sumPay)}</small><b>${escapeHtml(formatMoney(offer.daily))}</b><span>${escapeHtml(m.perDayShort)}</span></div>
          <div><small>${escapeHtml(m.sumTotal)}</small><b>${escapeHtml(formatMoney(offer.total))}</b><span>${escapeHtml(m.summaryRateOnline)}</span></div>
        </div>
        <p class="hud-loan__catch${g.recovery ? " is-loss" : ""}">⚠ ${escapeHtml(fmt(m.summaryWorstOnline, { cap: formatMoney(offer.maxTotalCost) }))}</p>
        <button type="button" class="btn btn--gold hud-loan__cta" data-action="submit-loan">${escapeHtml(fmt(m.submitLoanAmt, { money: formatMoney(offer.paidOut) }))}</button>
      </div>`;
    }

    this.renderDialog({
      cls: "hud-loan",
      id: "loan-application",
      icon: "coin",
      title: escapeHtml(m.loansHead),
      sub: escapeHtml(debt > 0 ? fmt(m.loansSub, { money: formatMoney(debt) }) : m.loansSubFree),
      body: `${loanSection}${rescueBlock}<section class="hud-loan__section"><h3>${escapeHtml(m.applySection)}</h3>${tabs}${panelHtml}</section>`,
    });
  }

  /**
   * Persiapan's stock order (§9 reorder assistant, §9.1): how much and from whom, each
   * with what tonight's order would cost. In the closed window a change replaces tonight's
   * order at once; by day it is for tonight.
   */
  private showOrderPlan(): void {
    const o = S().order;
    const g = useTycoon.getState().game;
    const b = g.branches[g.activeBranch];
    if (!b) return;
    this.coach("order");
    const plan = orderPlanOf(b);
    const option = (action: string, id: string, name: string, note: string, cost: number, on: boolean): string =>
      `<button type="button" class="hud-order__opt${on ? " is-on" : ""}" data-action="${action}" data-id="${id}" aria-pressed="${on}">
        <b>${escapeHtml(name)}</b><small>${escapeHtml(note)}</small><span>${escapeHtml(fmt(o.cost, { money: formatMoney(cost) }))}</span></button>`;
    const levels = (["hemat", "seimbang", "aman"] as const)
      .map((l) => option("order-level", l, o.level[l].name, o.level[l].note, orderCost(g, g.activeBranch, { ...plan, level: l }), plan.level === l))
      .join("");
    const suppliers = (["agen", "pasar"] as const)
      .map((sp) => option("order-supplier", sp, o.supplier[sp].name, o.supplier[sp].note, orderCost(g, g.activeBranch, { ...plan, supplier: sp }), plan.supplier === sp))
      .join("");
    const t = gameTime(g.worldMinutes);
    const expected = Math.round(Object.values(forecastServings(g, g.activeBranch, t.day + 1)).reduce((sum: number, v) => sum + (v ?? 0), 0));
    const closed = t.phase === "tutup";
    const tonight = closed ? (g.lastStatement?.branches[g.activeBranch]?.restock ?? 0) : 0;
    this.renderDialog({
      cls: "hud-order",
      id: "order-title",
      icon: "menu",
      title: escapeHtml(o.title),
      sub: escapeHtml(o.sub),
      body: `<p class="hud-dlg__note">${escapeHtml(fmt(o.forecast, { n: expected }))}</p>
        <section><h3>${escapeHtml(o.howMuch)}</h3><div class="hud-order__opts">${levels}</div></section>
        <section><h3>${escapeHtml(o.fromWho)}</h3><div class="hud-order__opts">${suppliers}</div></section>
        <p class="hud-dlg__note">${escapeHtml(tonight > 0 ? fmt(o.tonight, { money: formatMoney(tonight) }) : o.note)}</p>`,
    });
  }

  /** The calendar panel: today, the day's phases, this week's rushes here, and the month. */
  private showCalendar(): void {
    const c = S().calendar;
    const g = useTycoon.getState().game;
    const t = gameTime(g.worldMinutes);
    const owned = Boolean(g.branches[g.activeBranch]);

    const span = 1200; // 06:00 → 02:00
    const segs = PHASES.map(
      (p) =>
        `<li class="hud-cal__seg hud-cal__seg--${p.id}" style="flex-grow:${(p.end - p.start) / span}"><b>${escapeHtml(c.phase[p.id])}</b><small>${hhmm(p.start)}</small></li>`,
    ).join("");
    const nowPct = (t.phase === "tutup" ? 1 : t.dayProgress) * 100;

    const weekStartDay = t.day - t.weekday;
    // rushes this branch can get each day, with those possible every day listed once above the week
    const onDay = (wd: number): string[] =>
      owned ? (["pagi", "siang", "sore", "malam"] as const).flatMap((ph) => eligibleRushes(g.activeBranch, wd, ph).map((r) => `${c.phase[ph]}: ${S().rush[r.rush.def.id].title}`)) : [];
    const daily = onDay(0).filter((r) => [1, 2, 3, 4, 5, 6].every((wd) => onDay(wd).includes(r)));
    const week = c.weekday
      .map((name, wd) => {
        const day = weekStartDay + wd;
        const date = ((day - 1) % CLOCK.monthDays) + 1;
        const rushes = onDay(wd).filter((r) => !daily.includes(r));
        const cls = `${wd === t.weekday ? "is-today" : ""} ${WEEKEND.has(wd) ? "is-weekend" : ""}`;
        return `<li class="hud-cal__wd ${cls}"><b>${escapeHtml(name)}<small>${date}</small></b><span>${escapeHtml(rushes.length ? rushes.join(" · ") : c.noRush)}</span></li>`;
      })
      .join("");

    const monthStart = t.day - (t.date - 1);
    const cells = Array.from({ length: CLOCK.monthDays }, (_, i) => {
      const date = i + 1;
      const special = specialDay(t.month, date);
      const cls = `${monthStart + i === t.day ? "is-today" : ""} ${WEEKEND.has(i % 7) ? "is-weekend" : ""} ${special ? "is-special" : ""}`;
      const label = special ? ` title="${escapeHtml(c.special[special])}"` : "";
      return `<li class="${cls}"${label}>${date}</li>`;
    }).join("");
    const heads = c.weekdayShort.map((d) => `<li>${escapeHtml(d)}</li>`).join("");

    const ownedBranch = g.branches[g.activeBranch];
    const tomorrow = ownedBranch ? weatherOn(g, g.activeBranch, t.day + 1).forecast : null;
    const rawCounters = ownedBranch ? getWeatherCounters(ownedBranch) : {};
    const counters: WeatherCounters = {
      awning: Boolean(rawCounters.awning),
      drainage: Boolean(rawCounters.drainage),
      backupPower: Boolean(rawCounters.backupPower),
      coldStorage: Boolean(rawCounters.coldStorage),
      indoorSeating: Boolean(rawCounters.indoorSeating),
    };
    const missing = tomorrow ? suggestCounters(tomorrow, counters) : [];
    const counterTip = missing.length
      ? `<p class="hud-cal__tip">⚠ ${escapeHtml(fmt(c.counterTip, { list: missing.map((k) => c.counters[k as keyof typeof c.counters] ?? k).join(", ") }))}</p>`
      : "";
    const night = t.phase === "malam" || t.phase === "larut" || t.phase === "tutup";
    this.renderDialog({
      cls: "hud-calendar",
      id: "cal-title",
      icon: night ? "moon" : "sun",
      title: escapeHtml(fmt(c.date, { weekday: c.weekday[t.weekday] ?? "", date: t.date, month: c.month[t.month] ?? "", year: t.year })),
      sub: `${escapeHtml(fmt(c.dayN, { n: t.day }))} · ${escapeHtml(c.season[t.season])} · ${escapeHtml(c.phase[t.phase])}`,
      body: `
        ${owned && t.phase !== "tutup" ? `<p class="hud-cal__weather">${WEATHER_EMOJI[weatherOn(g, g.activeBranch).actual]} ${escapeHtml(
          fmt(c.weatherToday, { weather: c.weather[weatherOn(g, g.activeBranch).actual], effect: weatherEffect(weatherOn(g, g.activeBranch).actual) }),
        )}</p>` : ""}${counterTip}
        <section><h3>${escapeHtml(c.timeline)}</h3>
          <div class="hud-cal__line"><ol>${segs}</ol><i class="hud-cal__now" style="left:${nowPct}%" title="${escapeHtml(c.now)}"></i></div></section>
        <section><h3>${escapeHtml(c.thisWeek)}</h3>
          ${daily.length ? `<p class="hud-cal__daily">${escapeHtml(fmt(c.everyDay, { list: daily.join(" · ") }))}</p>` : ""}
          <ol class="hud-cal__week">${week}</ol></section>
        <section><h3>${escapeHtml(fmt(c.monthTitle, { month: c.month[t.month] ?? "", year: t.year }))}</h3>
          <ol class="hud-cal__grid hud-cal__grid--head">${heads}</ol>
          <ol class="hud-cal__grid">${cells}</ol></section>
        <p class="hud-cal__about">${escapeHtml(c.about)}</p>`,
    });
  }

  /** Welcome back: what each open branch netted while the player was away (§7.6). */
  private showOffline(report: OfflineReport): void {
    const s = S().ui;
    const b = S().books;
    const rows = (Object.entries(report.branches) as [BranchId, OfflineBranch][])
      .map(
        ([id, r]) => `<li>
          <span class="hud-offline__where"><b>${escapeHtml(BRANCH_BY_ID[id].name)}</b><small>${escapeHtml(
            fmt(b.offlineLine, { time: formatHours(r.hours), pct: Math.round(r.efficiency * 100) }),
          )}</small>${r.soldOut?.length ? `<small>${escapeHtml(fmt(b.offlineSoldOut, { list: r.soldOut.map((d) => DISH_BY_ID[d].name).join(", ") }))}</small>` : ""}</span>
          <span class="hud-offline__nums"><small>${escapeHtml(b.gross)} ${escapeHtml(formatMoney(r.gross))}</small><small>${escapeHtml(b.offlineCosts)} −${escapeHtml(
            formatMoney(r.cogs + r.costs),
          )}</small><b class="${r.net > 0 ? "is-profit" : "is-loss"}">+${escapeHtml(formatMoney(r.net))}</b></span>
        </li>`,
      )
      .join("");
    const boost = report.mult > 1 && report.amount > 0 ? `<p class="hud-offline__boost">${escapeHtml(fmt(b.offlineBoost, { mult: report.mult }))}</p>` : "";
    this.modal.innerHTML = `
      <div class="hud-modal__card hud-offline" role="dialog" aria-modal="true" aria-labelledby="offline-title">
        <div class="hud-modal__icon">${icon("moon")}</div>
        <h2 id="offline-title">${escapeHtml(s.welcomeBack)}</h2>
        <p>${fmt(escapeHtml(s.awayFor), { time: `<b>${escapeHtml(formatHours(report.hours))}</b>` })}</p>
        <div class="hud-modal__amount">+${escapeHtml(formatMoney(report.amount))}</div>
        ${report.amount > 0 ? "" : `<p class="hud-offline__none">${escapeHtml(b.offlineNone)}</p>`}
        <ul class="hud-offline__list">${rows}</ul>
        ${boost}
        <p class="hud-offline__hint">${escapeHtml(b.offlineHint)}</p>
        <button type="button" class="btn btn--gold" data-action="claim-offline">${escapeHtml(report.amount > 0 ? s.collect : b.offlineOk)}</button>
      </div>`;
    this.modal.setAttribute("aria-hidden", "false");
  }

  /** Open the leaderboard on `board` and load it fresh; the list fills in when it arrives. */
  private showLeaderboard(board: BoardType = this.board): void {
    this.board = board;
    this.boardData = { kind: "loading" };
    this.renderLeaderboard();
    const request = ++this.boardRequest;
    void loadBoard(board, account().cloud).then((data) => {
      // closed, or another board was picked while this one loaded
      if (request !== this.boardRequest || !this.modal.querySelector(".hud-board") || this.modal.getAttribute("aria-hidden") !== "false") return;
      this.boardData = data;
      this.renderLeaderboard();
    });
  }

  private renderLeaderboard(): void {
    const s = S();
    const acc = account();
    const loading = this.boardData.kind === "loading";
    // guests are on the board too, but only a Google account keeps their place across devices
    const guest =
      acc.cloud && !acc.signedIn
        ? `<div class="hud-board__guest"><p>${escapeHtml(s.board.guest)}</p>
             <button type="button" class="btn hud-google" data-action="google-login"><span class="hud-google__g" aria-hidden="true">G</span>${escapeHtml(s.ui.loginGoogle)}</button></div>`
        : "";
    this.renderDialog({
      cls: "hud-board",
      id: "board-title",
      icon: "trophy",
      title: escapeHtml(s.ui.leaderboardTitle),
      body: `
        <div class="hud-lang hud-board__tabs" role="group" aria-label="${escapeHtml(s.ui.leaderboardTitle)}">${boardTabs(this.board)}</div>
        <p class="hud-dlg__note">${boardAbout(this.board)}</p>
        <div class="hud-board__body" aria-live="polite" aria-busy="${loading}">${boardBody(this.board, this.boardData)}</div>
        ${guest}`,
    });
  }

  /** Purchase previews by state, so a card isn't recomputed on every refresh (§3.6). */
  private readonly previews = new Map<string, Preview | null>();

  /** "What is limiting my warung?": one line with numbers and one suggestion, atop the panels where purchases are made (§3.6). */
  /**
   * The panel's header chip (§3.7 U5): what limits the warung in two or three words. A tap
   * goes to the Saran card (switching tab if needed); the full sentence sits behind ⓘ.
   */
  private limiterLine(): void {
    const line = el("div", "hud-limit");
    line.innerHTML = `<button type="button" class="hud-limit__chip" data-action="limit"></button><details class="hud-limit__more"><summary><span aria-hidden="true">ⓘ</span> ${escapeHtml(S().ui.moreInfo)}</summary><p></p></details>`;
    const chip = line.querySelector("button") as HTMLButtonElement;
    const sentence = line.querySelector("p") as HTMLElement;
    this.addCard({
      node: line,
      refresh: (g) => {
        const x = S().explain;
        const l = limiter(g, g.activeBranch);
        line.hidden = !l;
        if (!l) return;
        const n = (v: number, d = 1) => v.toLocaleString(lang() === "id" ? "id-ID" : "en-US", { maximumFractionDigits: d });
        const text =
          l.kind === "price"
            ? fmt(x.limitPrice, { bill: formatMoney(l.bill), budget: formatMoney(l.budget), pct: l.lostPct })
            : l.kind === "arrivals"
              ? fmt(x.limitArrivals, { n: n(l.perMin) })
              : l.kind === "seating"
                ? fmt(x.limitSeating, { seats: l.seats, n: n(l.perMin) })
                : l.kind === "kitchen"
                  ? fmt(x.limitKitchen, { chefs: l.chefs, sec: n(l.cookSec) })
                  : l.kind === "service"
                    ? fmt(x.limitService, { waiters: l.waiters, n: n(l.perMin) })
                    : l.kind === "missing"
                      ? fmt(x.limitMissing, { what: S().missing[l.what] })
                      : x.limitPaused;
        setText(chip, x.limitShort[l.kind]);
        chip.title = text;
        setText(sentence, text);
        line.dataset.kind = l.kind;
      },
    });
  }

  /** The header chip was tapped: show the Saran card, or the sentence when nothing is suggested. */
  private goToSaran(chip: HTMLElement): void {
    const g = useTycoon.getState().game;
    const p = this.saranFor(g);
    if (!p) {
      const more = chip.parentElement?.querySelector<HTMLDetailsElement>("details");
      if (more) more.open = !more.open;
      return;
    }
    const b = g.branches[g.activeBranch];
    const tab: UiTab = p.kind === "hire" ? "staff" : "build";
    const card = p.kind === "lot" ? `lot${(b?.lots ?? 0) + 1}` : p.id;
    playSfx("click");
    this.open(tab, card);
  }

  /** The chain's profit per day with this dish at each price tier at the branch on screen (§5.4). */
  private tierNets(g: GameState, dish: DishId): Record<PriceTier, number> {
    const b = g.branches[g.activeBranch];
    const key = JSON.stringify(["tiers", dish, g.activeBranch, b, g.menu]);
    const cached = this.tierCache.get(key);
    if (cached) return cached;
    const out = tierNets(g, g.activeBranch, dish);
    if (this.tierCache.size > 300) this.tierCache.clear();
    this.tierCache.set(key, out);
    return out;
  }

  private readonly tierCache = new Map<string, Record<PriceTier, number>>();

  /** Before → after for buying one more of something on the branch on screen (§3.6 "four questions"). */
  private showPreview(node: HTMLElement, g: GameState, kind: "facility" | "hire" | "dish" | "lot", id: string, available: boolean): Preview | null {
    const p = available ? this.previewOf(g, kind, id) : null;
    node.hidden = !p;
    if (!p) return null;
    const x = S().explain;
    const delta = Math.round(p.net[1] - p.net[0]);
    const neck = p.bottleneck[0] !== p.bottleneck[1] ? ` · ${fmt(x.previewNeck, { from: x.necks[p.bottleneck[0]], to: x.necks[p.bottleneck[1]] })}` : "";
    setText(node, fmt(x.preview, { g0: Math.round(p.guests[0]), g1: Math.round(p.guests[1]), delta: `${delta >= 0 ? "+" : ""}${formatMoney(delta)}` }) + neck);
    node.classList.toggle("is-loss", delta < 0);
    return p;
  }

  /** What buying one more of something on the branch on screen would change, cached by state (§3.6). */
  private previewOf(g: GameState, kind: "facility" | "hire" | "dish" | "lot", id: string): Preview | null {
    const b = g.branches[g.activeBranch];
    if (!b) return null;
    const key = JSON.stringify([kind, id, g.activeBranch, b, g.menu]);
    let p = this.previews.get(key);
    if (p === undefined) {
      // money aside: the preview answers "what would it change", whatever the cash
      const rich: GameState = { ...g, money: Number.MAX_SAFE_INTEGER, recovery: null };
      const branch = g.activeBranch;
      const r =
        kind === "facility"
          ? buyFacility(rich, branch, id as FacilityId)
          : kind === "hire"
            ? hire(rich, branch, id as StaffRole)
            : kind === "dish"
              ? upgradeDish(rich, id as DishId)
              : buyNextLot(rich, branch);
      p = r.ok ? preview(rich, r.state, branch) : null;
      if (this.previews.size > 300) this.previews.clear();
      this.previews.set(key, p);
    }
    return p;
  }

  /** A purchase's gain as its card shows it, to pop over the room (§3.7 U9); null when it adds nothing. */
  private gainText(kind: "facility" | "hire" | "dish" | "lot", id: string): string | null {
    const p = this.previewOf(useTycoon.getState().game, kind, id);
    const e = p ? effectOf(p) : null;
    if (!e || e.kind === "none") return null;
    const x = S().explain;
    return e.kind === "guests" ? fmt(x.effectGuests, { n: e.n }) : fmt(x.effectProfit, { money: formatMoney(e.money) });
  }

  /** The branch whose close switch is waiting for a second tap (the last open one, §14 T1-8). */
  private pauseConfirm: BranchId | null = null;

  /** The recovery plan the finance sheet shows, so its buttons know which move they are. */
  private financePlan: RecoveryAction[] = [];

  /**
   * The cash chip (§3.7 U2): today's running profit with ▲/▼ under the cash, and the chip
   * itself turns red for recovery or low cash, amber for a branch closed for now (§7.2).
   */
  private renderCash(g: GameState): void {
    const chip = this.top.querySelector<HTMLElement>(".hud-res");
    if (!chip) return;
    const today = todayNet(g);
    setText(chip.querySelector("[data-trend]"), today < 0 ? "▼" : "▲");
    setText(chip.querySelector("[data-rate]"), formatMoney(today));
    chip.querySelector(".hud-res__rate")?.classList.toggle("is-loss", today < 0);
    const kind = cashAlert(g);
    const badge = chip.querySelector<HTMLElement>("[data-cash-alert]");
    if (badge) badge.hidden = kind === null;
    if (kind) chip.dataset.alert = kind;
    else delete chip.dataset.alert;
    const f = S().finance;
    setText(chip.querySelector("[data-cash-alert-text]"), kind === "recovery" ? f.alertRecovery : kind === "low" ? f.alertLow : kind === "paused" ? f.alertPaused : "");
  }

  /** A gold pulse on the cash when a reward or the day's close lands (§3.7 U2); reduced motion stills it. */
  private pulseCash(): void {
    const chip = this.top.querySelector<HTMLElement>(".hud-res");
    if (!chip) return;
    chip.classList.remove("is-pulse");
    void chip.offsetWidth; // restart the animation when rewards land back to back
    chip.classList.add("is-pulse");
  }

  /** The Keuangan panel, opened from the cash (§3.7 U1): today's profit, where it went, the three ledgers, the week, and warnings and recovery moves (§7.2). */
  private showFinance(): void {
    const g = useTycoon.getState().game;
    this.financePlan = recoveryPlan(g);
    const detailsOpen = Boolean(this.modal.querySelector<HTMLDetailsElement>(".hud-fin__details")?.open);
    this.renderDialog({
      cls: `hud-finance${g.recovery ? " is-recovery" : ""}`,
      id: "finance-title",
      icon: "coin",
      title: escapeHtml(S().finance.money.title),
      body: financeBody(g, this.financePlan, detailsOpen, this.pauseConfirm),
    });
    this.financeLive = liveParts(g);
    this.coach("finance");
  }

  /** While Keuangan is open, today's profit, the bar and the chips stay live; the parts with buttons refresh on the next action or reopen. */
  private refreshFinance(g: GameState): void {
    const big = this.modal.querySelector<HTMLElement>(".hud-finance [data-fin-today]");
    if (!big || this.modal.getAttribute("aria-hidden") !== "false") return;
    const n = todayNet(g);
    setText(big, formatMoney(n));
    big.classList.toggle("is-loss", n < 0);
    big.classList.toggle("is-profit", n >= 0);
    const live = this.modal.querySelector<HTMLElement>(".hud-finance [data-fin-live]");
    const html = liveParts(g);
    if (live && html !== this.financeLive) {
      live.innerHTML = html;
      this.financeLive = html;
    }
  }

  /** The live part of Keuangan as last drawn, so it is only redrawn when a number changes. */
  private financeLive = "";

  private showStatistics(): void {
    const s = S();
    this.renderDialog({
      cls: "hud-stats",
      id: "stats-title",
      icon: "chart",
      title: escapeHtml(s.ui.statisticsTitle),
      sub: escapeHtml(s.stats.hint),
      body: statisticsBody(useTycoon.getState().game),
    });
  }
}
