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
  localPriceMult,
  type BranchId,
  type CityId,
  type DishId,
  type FacilityId,
  type RushId,
  type StaffRole,
} from "@game/tycoon/data";
import {
  branchParams,
  dishPrice,
  dishUpgradeCost,
  emptyBranch,
  facilityCost,
  hireCost,
  level,
  lotCost,
  missingToOpen,
  ratePerMin,
  staffCap,
  throughput,
  type BranchState,
} from "@game/tycoon/economy";
import { formatHours, formatMoney } from "@game/tycoon/format";
import { GOALS, nextGoal } from "@game/tycoon/goals";
import { branchCount, cityUnlocked, incomeBonus, isVisiting, totalIncomePerMin, type Failure, type GameState } from "@game/tycoon/state";
import { SHOP_BY_ID, SHOP_ITEMS, canBuy, itemCash, type ShopItem, type ShopItemId } from "@game/tycoon/shop";
import { paymentProvider, priceLabel } from "@game/tycoon/payments";
import { DAILY_MINUTES, REP_MAX, STAR_LEVELS, dailyGift, dailyStatus, dishStars, nextStarLevel, repBonus, repLevel, repProgress, repTitleIndex } from "@game/tycoon/progression";
import { S, fmt, lang, onLangChange, setLang } from "@i18n/tycoon";
import { useTycoon } from "@state/tycoon-store";
import { on, type UiTab } from "./bus";
import { cityMapSvg } from "./cityMaps";
import { isSoundEnabled, playSfx, setSoundEnabled, unlockAudio } from "../audio/soundscape";

const TABS: readonly { id: UiTab; icon: string; label: () => string }[] = [
  { id: "build", icon: "🏗️", label: () => S().ui.build },
  { id: "staff", icon: "👨‍🍳", label: () => S().ui.staff },
  { id: "menu", icon: "🍜", label: () => S().ui.menu },
  { id: "land", icon: "🏞️", label: () => S().ui.land },
  { id: "branches", icon: "🗺️", label: () => S().ui.map },
  { id: "goals", icon: "🎯", label: () => S().ui.goals },
];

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

function totalRate(g: GameState): number {
  return totalIncomePerMin(g);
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
  return fmt(s.reason[f.reason], vars);
}

interface Card {
  readonly node: HTMLElement;
  readonly refresh: (g: GameState) => void;
}

function priceButton(btn: HTMLButtonElement, opts: { label: string; cost?: number; money: number; disabled?: boolean }): void {
  const affordable = opts.cost === undefined || opts.money >= opts.cost;
  const label = opts.cost === undefined ? opts.label : `${opts.label} · ${formatMoney(opts.cost)}`;
  setText(btn, label);
  btn.disabled = Boolean(opts.disabled) || !affordable;
  btn.classList.toggle("is-poor", !affordable && !opts.disabled);
}

export class Hud {
  private readonly root: HTMLElement;
  private readonly top: HTMLElement;
  private readonly goalBar: HTMLElement;
  private readonly rep: HTMLButtonElement;
  private readonly panel: HTMLElement;
  private readonly panelTitle: HTMLElement;
  private readonly panelBody: HTMLElement;
  private readonly dock: HTMLElement;
  private readonly toasts: HTMLElement;
  private readonly modal: HTMLElement;
  private readonly map: HTMLElement;
  private readonly visit: HTMLElement;
  private readonly rushBanner: HTMLElement;
  private rush: { id: RushId; endAt: number; total: number } | null = null;
  private tab: UiTab | null = null;
  private cards: Card[] = [];
  private mapCards: Card[] = [];
  private mapCity: CityId = "jakarta";
  private mapSelected: BranchId | null = null;
  private lastErrorAt = 0;

  constructor(mount: HTMLElement) {
    this.root = el("div", "hud");
    this.top = el("header", "hud-top");
    this.goalBar = el("div", "hud-goal");
    this.rep = el("button", "hud-rep");
    this.rep.type = "button";
    this.rep.dataset.action = "rep-info";
    this.dock = el("nav", "hud-dock");
    this.panel = el("aside", "hud-panel");
    this.panel.setAttribute("aria-hidden", "true");
    const head = el("header", "hud-panel__head");
    this.panelTitle = el("h2");
    const close = el("button", "hud-panel__close", "✕");
    close.type = "button";
    close.dataset.action = "close";
    head.append(this.panelTitle, close);
    this.panelBody = el("div", "hud-panel__body");
    this.panel.append(head, this.panelBody);
    this.toasts = el("div", "hud-toasts");
    this.modal = el("div", "hud-modal");
    this.modal.setAttribute("aria-hidden", "true");
    this.map = el("section", "hud-map");
    this.map.setAttribute("aria-hidden", "true");
    this.visit = el("section", "hud-visit");
    this.visit.hidden = true;
    this.rushBanner = el("div", "hud-rush");
    this.rushBanner.hidden = true;
    this.rushBanner.setAttribute("role", "status");

    this.root.append(this.top, this.goalBar, this.rep, this.rushBanner, this.visit, this.dock, this.panel, this.map, this.toasts, this.modal);
    mount.append(this.root);
    this.renderChrome();

    this.root.addEventListener("click", (e) => this.onClick(e));
    on("open", ({ tab, focus }) => this.open(tab, focus));
    on("rush", ({ rush }) => this.setRush(rush));
    on("rep-up", ({ level, gift }) => this.celebrate(level, gift));
    on("star-up", ({ dish, stars }) => {
      this.toast(fmt(S().ui.starUp, { name: DISHES.find((d) => d.id === dish)?.name ?? "", n: stars }), "good");
      playSfx("rush");
    });
    onLangChange(() => {
      this.renderChrome();
      this.renderRush();
      if (this.tab && this.tab !== "branches") this.open(this.tab);
      if (this.map.getAttribute("aria-hidden") === "false") this.renderMap();
      const off = useTycoon.getState().offline;
      if (off && this.modal.getAttribute("aria-hidden") === "false") this.showOffline(off.amount, off.hours);
    });

    const offline = useTycoon.getState().offline;
    if (offline) this.showOffline(offline.amount, offline.hours);

    window.setInterval(() => this.refresh(), 200);
    this.refresh();
  }

  /** Static chrome that only changes with the language. */
  private renderChrome(): void {
    const s = S().ui;
    document.documentElement.lang = lang();
    this.top.innerHTML = `
      <button type="button" class="hud-brand" data-action="map" title="${escapeHtml(s.mapButton)}">
        <span class="hud-brand__mark">🏮</span>
        <span><b>Warung Mimpi</b><small data-branch></small></span>
      </button>

      <div class="hud-stat hud-stat--money"><span class="hud-coin"></span><b data-money></b></div>
      <div class="hud-stat"><span>📈</span><b data-rate></b><small>${escapeHtml(s.perMin)}</small></div>
      <div class="hud-stat"><span>🙂</span><b data-guests></b><small>${escapeHtml(s.served)}</small></div>
      <button class="hud-status" data-status type="button"></button>
      <div class="hud-lang" role="group" aria-label="${escapeHtml(s.language)}">
        <button type="button" data-action="lang" data-id="id" class="${lang() === "id" ? "is-on" : ""}">ID</button>
        <button type="button" data-action="lang" data-id="en" class="${lang() === "en" ? "is-on" : ""}">EN</button>
      </div>
      <div class="hud-lang hud-sound">
        <button type="button" data-action="sound" aria-label="${escapeHtml(s.sound)}" aria-pressed="${isSoundEnabled()}" class="${isSoundEnabled() ? "is-on" : ""}">${isSoundEnabled() ? "🔊" : "🔇"}</button>
      </div>`;
    this.visit.innerHTML = `
      <div class="hud-visit__text"><b data-visit-title></b><small data-visit-note></small></div>
      <div class="hud-visit__actions">
        <button type="button" class="btn" data-action="branch-open" data-visit-open></button>
        <button type="button" class="btn btn--ghost" data-action="home">${escapeHtml(s.backHome)}</button>
      </div>`;
    this.rep.innerHTML = `
      <span class="hud-rep__lv" data-rep-lv></span>
      <span class="hud-rep__body"><b data-rep-title></b><span class="hud-rep__bar"><i data-rep-bar></i></span><small data-rep-bonus></small></span>`;
    this.rep.title = s.repHint;
    this.goalBar.innerHTML = `<span class="hud-goal__tag">${escapeHtml(s.nextGoal)}</span><span data-goal-title></span><button type="button" data-action="claim-goal" class="btn btn--gold"></button>`;
    this.dock.replaceChildren(
      ...TABS.map((t) => {
        const b = el("button", "hud-dock__btn", `<span>${t.icon}</span><small>${escapeHtml(t.label())}</small>`);
        b.type = "button";
        b.dataset.tab = t.id;
        return b;
      }),
      (() => {
        const gift = el("button", "hud-dock__btn hud-dock__gift", `<span>🎁<i class="hud-gift__dot" data-gift-dot></i></span><small>${escapeHtml(s.dailyShort)}</small>`);
        gift.type = "button";
        gift.dataset.action = "daily";
        gift.setAttribute("aria-label", s.dailyTitle);
        return gift;
      })(),
      (() => {
        const shop = el("button", "hud-dock__btn hud-dock__shop", `<span>🛍️</span><small>${escapeHtml(s.shopShort)}</small>`);
        shop.type = "button";
        shop.dataset.action = "shop";
        shop.setAttribute("aria-label", s.shopTitle);
        return shop;
      })(),
    );
    this.panel.querySelector(".hud-panel__close")?.setAttribute("aria-label", s.closePanel);
  }

  // ------------------------------------------------------------- top level

  private refresh(): void {
    const st = useTycoon.getState();
    const g = st.game;
    const b = branchOf(g);
    const s = S();
    const def = BRANCH_BY_ID[g.activeBranch];

    setText(this.top.querySelector("[data-branch]"), `📍 ${def.name}, ${CITY_BY_ID[def.city].name}`);
    setText(this.top.querySelector("[data-money]"), formatMoney(g.money));
    setText(this.top.querySelector("[data-rate]"), formatMoney(totalRate(g)));
    setText(this.top.querySelector("[data-guests]"), g.customersServed.toLocaleString(lang() === "id" ? "id-ID" : "en-US"));
    // reputation and today's gift
    const lv = repLevel(g.lifetimeEarned);
    setText(this.rep.querySelector("[data-rep-lv]"), fmt(s.ui.repLevel, { n: lv }));
    setText(this.rep.querySelector("[data-rep-title]"), s.ui.repTitles[repTitleIndex(lv)] ?? "");
    setText(this.rep.querySelector("[data-rep-bonus]"), fmt(s.ui.repBonus, { pct: Math.round((repBonus(lv) - 1) * 100) }));
    const bar = this.rep.querySelector<HTMLElement>("[data-rep-bar]");
    if (bar) bar.style.width = `${(lv >= REP_MAX ? 1 : repProgress(g.lifetimeEarned)) * 100}%`;
    const dot = this.dock.querySelector<HTMLElement>("[data-gift-dot]");
    if (dot) dot.hidden = !dailyStatus(g.daily, Date.now()).available;

    const status = this.top.querySelector<HTMLButtonElement>("[data-status]");
    const missing = missingToOpen(b);
    const visiting = isVisiting(g);
    if (status) {
      status.classList.toggle("is-open", !visiting && missing.length === 0);
      status.classList.toggle("is-visiting", visiting);
      const first = missing[0];
      if (visiting) {
        setText(status, s.ui.visiting);
        status.dataset.action = "map";
      } else {
        setText(status, first ? `${s.ui.closed} — ${s.missing[first]}` : s.ui.open);
        status.dataset.action = first ? "fix-open" : "";
      }
    }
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

    const mapOpen = this.map.getAttribute("aria-hidden") === "false";
    for (const btn of this.dock.querySelectorAll<HTMLButtonElement>("[data-tab]")) {
      btn.classList.toggle("is-active", btn.dataset.tab === (mapOpen ? "branches" : this.tab));
    }
    const claimable = GOALS.some((x) => !g.claimedGoals.includes(x.id) && x.done(g));
    this.dock.querySelector("[data-tab=goals]")?.classList.toggle("has-badge", claimable);

    this.tickRush();
    for (const c of this.cards) c.refresh(g);
    if (mapOpen) for (const c of this.mapCards) c.refresh(g);

    if (st.lastError && st.lastError.at !== this.lastErrorAt) {
      this.lastErrorAt = st.lastError.at;
      this.toast(reasonText(st.lastError.failure), "error");
    }
  }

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
    setText(this.visit.querySelector("[data-visit-title]"), `📍 ${fmt(s.visitTitle, { name: def.name, city: city.name })}`);
    setText(
      this.visit.querySelector("[data-visit-note]"),
      unlocked ? s.visitOpen : fmt(s.visitLocked, { city: city.name, n: city.unlockBranches, prev: prev ? CITY_BY_ID[prev].name : "" }),
    );
    const open = this.visit.querySelector<HTMLButtonElement>("[data-visit-open]");
    if (open) {
      open.dataset.id = def.id;
      if (unlocked) priceButton(open, { label: s.openBranch, cost: def.openCost, money: g.money });
      else priceButton(open, { label: `🔒 ${city.name}`, money: g.money, disabled: true });
    }
  }

  /** Panel body for Build/Staff/Land while visiting: explain and offer to open a branch. */
  private visitPanel(): void {
    const s = S().ui;
    const g = useTycoon.getState().game;
    const def = BRANCH_BY_ID[g.activeBranch];
    const c = this.cardShell(def.icon, def.name, fmt(s.needBranchHere, { name: def.name }), `visit-${def.id}`);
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

  private onClick(e: Event): void {
    const target = (e.target as HTMLElement).closest<HTMLElement>("[data-action],[data-tab]");
    if (!target) return;
    const store = useTycoon.getState();
    const s = S().ui;
    const tab = target.dataset.tab as UiTab | undefined;
    if (tab && !target.dataset.action) {
      if (tab === "branches") this.toggleMap();
      else this.open(this.tab === tab ? null : tab);
      return;
    }
    const id = target.dataset.id ?? "";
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
        this.mapCity = id as CityId;
        this.mapSelected = null;
        this.renderMap();
        break;
      case "map-pin":
        this.mapSelected = id as BranchId;
        this.renderMap();
        break;
      case "lang":
        setLang(id === "en" ? "en" : "id");
        break;
      case "sound": {
        const on = !isSoundEnabled();
        setSoundEnabled(on);
        if (on) {
          unlockAudio();
          playSfx("click");
        }
        target.classList.toggle("is-on", on);
        target.setAttribute("aria-pressed", String(on));
        target.textContent = on ? "🔊" : "🔇";
        break;
      }
      case "fix-open": {
        const b = branchOf(store.game);
        this.open(level(b, "kitchen") > 0 && level(b, "dining") > 0 ? "staff" : "build");
        break;
      }
      case "claim-goal":
        if (store.claimGoal(id)) this.toast(s.goalDone, "good");
        break;
      case "facility":
        if (store.buyFacility(id as FacilityId)) this.toast(fmt(s.upgraded, { name: S().facility[id as FacilityId].name }), "good");
        break;
      case "hire":
        if (store.hire(id as StaffRole)) this.toast(fmt(s.hired, { name: S().staff[id as StaffRole].name.toLowerCase() }), "good");
        break;
      case "dish":
        if (store.upgradeDish(id as DishId)) this.toast(fmt(s.dishImproved, { name: DISHES.find((d) => d.id === id)?.name ?? "" }), "good");
        break;
      case "lot":
        if (store.buyLot()) this.toast(s.landBought, "good");
        break;
      case "branch-open":
        if (store.openBranch(id as BranchId)) {
          this.toast(fmt(s.branchOpened, { name: BRANCH_BY_ID[id as BranchId].name }), "good");
          this.toggleMap(false);
          this.open("build");
        }
        break;
      case "home":
        if (store.goHome()) {
          this.toast(fmt(s.nowViewing, { name: BRANCH_BY_ID[useTycoon.getState().game.activeBranch].name }), "info");
          this.toggleMap(false);
          this.open(null);
        }
        break;
      case "branch-go":
        if (store.switchBranch(id as BranchId)) {
          this.toast(fmt(s.nowViewing, { name: BRANCH_BY_ID[id as BranchId].name }), "info");
          this.toggleMap(false);
        }
        break;
      case "daily":
        this.showDaily();
        break;
      case "shop":
        this.showShop();
        break;
      case "buy":
        void this.buy(id as ShopItemId);
        break;
      case "claim-daily": {
        const before = useTycoon.getState().game.money;
        if (store.claimDaily()) {
          const got = useTycoon.getState().game.money - before;
          playSfx("coin");
          this.toast(fmt(s.dailyGot, { money: formatMoney(got) }), "good");
          this.showDaily();
        }
        break;
      }
      case "modal-close":
        this.modal.setAttribute("aria-hidden", "true");
        break;
      case "rep-info":
        this.toast(s.repHint, "info");
        break;
      case "claim-offline":
        store.claimOffline();
        this.modal.setAttribute("aria-hidden", "true");
        this.toast(s.collected, "good");
        break;
      default:
        break;
    }
    this.refresh();
  }

  // ----------------------------------------------------------------- panel

  open(tab: UiTab | null, focus?: FacilityId): void {
    if (tab === "branches") {
      this.toggleMap(true);
      return;
    }
    this.tab = tab;
    this.cards = [];
    this.panelBody.replaceChildren();
    if (!tab) {
      this.panel.setAttribute("aria-hidden", "true");
      this.refresh();
      return;
    }
    this.toggleMap(false);
    const meta = TABS.find((t) => t.id === tab);
    this.panelTitle.textContent = `${meta?.icon ?? ""} ${meta?.label() ?? ""}`;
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
      case "land":
        if (visitingHere) this.visitPanel();
        else this.landTab();
        break;
      case "goals":
        this.goalsTab();
        break;
    }
    this.refresh();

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

  private cardShell(icon: string, title: string, desc: string, cardId: string) {
    const node = el("article", "hud-card");
    node.dataset.card = cardId;
    node.innerHTML = `
      <div class="hud-card__icon">${icon}</div>
      <div class="hud-card__main">
        <div class="hud-card__title">${escapeHtml(title)}<span class="hud-card__meta"></span></div>
        <p>${escapeHtml(desc)}</p>
        <div class="hud-card__bar"><i></i></div>
      </div>
      <button type="button" class="btn"></button>`;
    return {
      node,
      meta: node.querySelector(".hud-card__meta") as HTMLElement,
      bar: node.querySelector(".hud-card__bar i") as HTMLElement,
      btn: node.querySelector("button") as HTMLButtonElement,
      desc: node.querySelector("p") as HTMLElement,
    };
  }

  private buildTab(): void {
    const s = S();
    for (const lot of LOTS) {
      const sec = this.section(s.lot[lot.number], lot.number === 1 ? s.ui.yourFirstBuilding : fmt(s.ui.lotN, { n: lot.number }));
      for (const f of FACILITIES.filter((x) => x.lot === lot.number)) {
        const c = this.cardShell(f.icon, s.facility[f.id].name, s.facility[f.id].blurb, f.id);
        c.btn.dataset.action = "facility";
        c.btn.dataset.id = f.id;
        this.addCard(
          {
            node: c.node,
            refresh: (g) => {
              const b = branchOf(g);
              const lvl = level(b, f.id);
              const locked = b.lots < f.lot;
              c.node.classList.toggle("is-locked", locked);
              setText(c.meta, locked ? s.ui.locked : fmt(s.ui.lvl, { n: lvl, max: f.maxLevel }));
              c.bar.style.width = `${(lvl / f.maxLevel) * 100}%`;
              if (locked) priceButton(c.btn, { label: fmt(s.ui.needs, { what: s.lot[lot.number] }), money: g.money, disabled: true });
              else if (lvl >= f.maxLevel) priceButton(c.btn, { label: s.ui.max, money: g.money, disabled: true });
              else priceButton(c.btn, { label: lvl === 0 ? s.ui.buildBtn : s.ui.upgradeBtn, cost: facilityCost(f.id, lvl, g.activeBranch), money: g.money });
            },
          },
          sec,
        );
      }
    }
  }

  private staffTab(): void {
    const s = S();
    const flow = el("div", "hud-flow");
    this.panelBody.append(flow);
    this.cards.push({
      node: flow,
      refresh: (g) => {
        const b = branchOf(g);
        const t = throughput(branchParams(b, g.menu, g.activeBranch, incomeBonus(g)));
        const rows: [string, string, number, Exclude<typeof t.bottleneck, "closed">][] = [
          ["🚶", s.ui.flowArrivals, t.arrivals, "arrivals"],
          ["🪑", s.ui.flowSeating, t.seating, "seating"],
          ["🔥", s.ui.flowKitchen, t.kitchen, "kitchen"],
          ["🤵", s.ui.flowService, t.service, "service"],
        ];
        const max = Math.max(1, ...rows.map((r) => r[2]));
        const firstMissing = missingToOpen(b)[0];
        const tips: Record<typeof t.bottleneck, string> = {
          closed: fmt(s.ui.tipClosed, { what: firstMissing ? s.missing[firstMissing] : s.ui.addDish }),
          arrivals: s.ui.tipArrivals,
          seating: s.ui.tipSeating,
          kitchen: s.ui.tipKitchen,
          service: s.ui.tipService,
        };
        flow.innerHTML = `
          <h3>${escapeHtml(s.ui.guestsPerMin)}</h3>
          ${rows
            .map(
              ([icon, label, v, key]) => `
            <div class="hud-flow__row ${t.bottleneck === key ? "is-bottleneck" : ""}">
              <span>${icon} ${escapeHtml(label)}</span>
              <div class="hud-flow__bar"><i style="width:${(v / max) * 100}%"></i></div>
              <b>${v.toFixed(1)}</b>
            </div>`,
            )
            .join("")}
          <p class="hud-flow__tip">${escapeHtml(tips[t.bottleneck])}</p>`;
      },
    });

    for (const role of ["chef", "waiter"] as const) {
      const def = STAFF[role];
      const c = this.cardShell(def.icon, s.staff[role].name, s.staff[role].desc, role);
      c.btn.dataset.action = "hire";
      c.btn.dataset.id = role;
      this.addCard({
        node: c.node,
        refresh: (g) => {
          const b = branchOf(g);
          const count = role === "chef" ? b.chefs : b.waiters;
          const cap = staffCap(role, b);
          setText(c.meta, `${count}/${cap}`);
          c.bar.style.width = `${(count / Math.max(1, def.max)) * 100}%`;
          if (count >= def.max) priceButton(c.btn, { label: s.ui.fullTeam, money: g.money, disabled: true });
          else if (count >= cap) priceButton(c.btn, { label: s.ui.addStoveFirst, money: g.money, disabled: true });
          else priceButton(c.btn, { label: s.ui.hire, cost: hireCost(role, count, g.activeBranch), money: g.money });
        },
      });
    }
  }

  private menuTab(): void {
    const s = S();
    this.panelBody.append(el("p", "hud-note", escapeHtml(s.ui.menuNote)));
    const pct = Math.round((SPECIALTY_PRICE_MULT - 1) * 100);
    const localLine = el("p", "hud-local");
    this.addCard({
      node: localLine,
      refresh: (g) => {
        const spec = LOCAL[g.activeBranch]?.specialty;
        localLine.hidden = !spec;
        if (!spec) return;
        const dish = DISH_BY_ID[spec];
        setText(localLine, fmt(s.ui.localSpecialty, { dish: `${dish.icon} ${dish.name}`, pct }));
      },
    });
    for (const d of DISHES) {
      const c = this.cardShell(d.icon, d.name, "", d.id);
      c.btn.dataset.action = "dish";
      c.btn.dataset.id = d.id;
      this.addCard({
        node: c.node,
        refresh: (g) => {
          const lvl = g.menu[d.id] ?? 0;
          const local = localPriceMult(g.activeBranch, d.id);
          const mult = branchParams(branchOf(g), g.menu, g.activeBranch, incomeBonus(g)).priceMult * local;
          c.node.classList.toggle("is-locked", lvl === 0);
          c.node.classList.toggle("is-local", local > 1);
          const badge = local > 1 ? ` · ${fmt(s.ui.localBadge, { pct })}` : "";
          const stars = dishStars(lvl);
          const starRow = lvl === 0 ? "" : ` ${"★".repeat(stars)}${"☆".repeat(STAR_LEVELS.length - stars)}`;
          setText(c.meta, (lvl === 0 ? s.ui.locked : `Lv ${lvl}`) + starRow + badge);
          const nextStar = nextStarLevel(lvl);
          const starNote = lvl === 0 ? "" : ` · ${nextStar === null ? s.ui.allStars : fmt(s.ui.nextStar, { n: nextStar })}`;
          setText(
            c.desc,
            (lvl === 0
              ? fmt(s.ui.sellsFor, { price: formatMoney(d.basePrice * mult), sec: d.cookSec })
              : fmt(s.ui.sellsForHere, { price: formatMoney(dishPrice(d, lvl) * mult), next: formatMoney(dishPrice(d, lvl + 1) * mult) })) + starNote,
          );
          c.bar.style.width = `${(lvl / DISH_MAX_LEVEL) * 100}%`;
          if (lvl >= DISH_MAX_LEVEL) priceButton(c.btn, { label: s.ui.mastered, money: g.money, disabled: true });
          else priceButton(c.btn, { label: lvl === 0 ? s.ui.unlock : s.ui.improve, cost: dishUpgradeCost(d, lvl), money: g.money });
        },
      });
    }
  }

  private landTab(): void {
    const s = S();
    this.panelBody.append(el("p", "hud-note", escapeHtml(s.ui.landNote)));
    for (const lot of LOTS) {
      const unlocks = FACILITIES.filter((f) => f.lot === lot.number).map((f) => `${f.icon} ${s.facility[f.id].name}`).join(" · ");
      const c = this.cardShell("🟩", `${lot.number}. ${s.lot[lot.number]}`, unlocks, `lot${lot.number}`);
      c.btn.dataset.action = "lot";
      this.addCard({
        node: c.node,
        refresh: (g) => {
          const b = branchOf(g);
          const owned = b.lots >= lot.number;
          const next = lot.number === b.lots + 1;
          c.node.classList.toggle("is-locked", !owned && !next);
          c.node.classList.toggle("is-owned", owned);
          setText(c.meta, owned ? s.ui.owned : next ? s.ui.forSale : s.ui.locked);
          c.bar.style.width = owned ? "100%" : "0%";
          if (owned) priceButton(c.btn, { label: s.ui.owned, money: g.money, disabled: true });
          else if (!next) priceButton(c.btn, { label: fmt(s.ui.buyLotFirst, { n: lot.number - 1 }), money: g.money, disabled: true });
          else priceButton(c.btn, { label: s.ui.buyLand, cost: lotCost(lot.number, g.activeBranch), money: g.money });
        },
      });
    }
  }

  private goalsTab(): void {
    const s = S();
    for (const goal of GOALS) {
      const c = this.cardShell("🎯", s.goal[goal.id], fmt(s.ui.reward, { amount: formatMoney(goal.reward) }), goal.id);
      c.btn.dataset.action = "claim-goal";
      c.btn.dataset.id = goal.id;
      c.node.querySelector(".hud-card__bar")?.remove();
      this.addCard({
        node: c.node,
        refresh: (g) => {
          const claimed = g.claimedGoals.includes(goal.id);
          const done = goal.done(g);
          c.node.classList.toggle("is-owned", claimed);
          setText(c.meta, claimed ? "✓" : done ? s.ui.ready : "");
          if (claimed) priceButton(c.btn, { label: s.ui.done, money: g.money, disabled: true });
          else priceButton(c.btn, { label: s.ui.claim, money: g.money, disabled: !done });
          c.btn.classList.toggle("btn--gold", done && !claimed);
        },
      });
    }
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
      <div class="hud-map__card" role="dialog" aria-modal="true" aria-labelledby="map-title">
        <header class="hud-map__head">
          <div><h2 id="map-title">🗺️ ${escapeHtml(s.ui.mapTitle)}</h2><p>${escapeHtml(s.ui.mapHint)}</p></div>
          <button type="button" class="hud-panel__close" data-action="map-close" aria-label="${escapeHtml(s.ui.closePanel)}">✕</button>
        </header>
        <nav class="hud-map__cities">
          ${CITIES.map((c) => {
            const open = cityUnlocked(g, c.id);
            const count = branchCount(g, c.id);
            const total = branchesInCity(c.id).length;
            const dots = Array.from({ length: total }, (_, i) => `<i class="${i < count ? "is-on" : ""}"></i>`).join("");
            return `<button type="button" data-action="map-city" data-id="${c.id}" class="${c.id === city ? "is-on" : ""} ${open ? "" : "is-locked"}" aria-label="${escapeHtml(`${c.name} · ${fmt(s.ui.branchesHere, { n: count, total })}`)}">
              <b>${open ? "" : "🔒 "}${escapeHtml(c.name)}</b><span class="hud-map__dots">${dots}</span><small>${escapeHtml(fmt(s.ui.branchesHere, { n: count, total }))}</small></button>`;
          }).join("")}
        </nav>
        <div class="hud-map__body">
          <div class="hud-map__side">
          <div class="hud-map__canvas ${unlocked ? "" : "is-locked"}">
            ${cityMapSvg(city)}
            <div class="hud-map__title"><b>${escapeHtml(CITY_BY_ID[city].name)}</b><span>${escapeHtml(s.city[city])}</span></div>
            ${[...locs]
              .sort((a, b) => a.openCost - b.openCost)
              .map((l, i) => {
                const mine = Boolean(g.branches[l.id]);
                const here = g.activeBranch === l.id;
                return `<button type="button" class="hud-pin ${mine ? "is-mine" : ""} ${here ? "is-here" : ""} ${this.mapSelected === l.id ? "is-sel" : ""}"
                  style="left:${l.map.x}%;top:${l.map.y}%" data-action="map-pin" data-id="${l.id}" aria-label="${escapeHtml(l.name)}">
                  <span class="hud-pin__icon">${l.icon}<span class="hud-pin__step">${mine ? "✓" : i + 1}</span></span><span class="hud-pin__name">${escapeHtml(l.name)}</span></button>`;
              })
              .join("")}
            ${unlocked ? "" : `<div class="hud-map__lock">🔒 ${escapeHtml(fmt(s.ui.cityLockedNote, { n: CITY_BY_ID[city].unlockBranches, city: prev ? CITY_BY_ID[prev].name : "" }))}</div>`}
          </div>
          <ul class="hud-map__legend">
            <li><span class="hud-map__key is-mine">✓</span>${escapeHtml(s.ui.legendMine)}</li>
            <li><span class="hud-map__key is-here"></span>${escapeHtml(s.ui.legendHere)}</li>
            <li><span class="hud-map__key">2</span>${escapeHtml(s.ui.legendOrder)}</li>
          </ul>
          </div>
          <div class="hud-map__list"></div>
        </div>
      </div>`;

    const list = this.map.querySelector(".hud-map__list") as HTMLElement;
    for (const l of locs) {
      const c = this.cardShell(l.icon, l.name, s.loc[l.id], l.id);
      if (this.mapSelected === l.id) c.node.classList.add("is-sel");
      // Every location can be visited: owned or not, locked city or not.
      const look = el("button", "btn btn--ghost hud-card__look");
      look.type = "button";
      look.dataset.action = "branch-go";
      look.dataset.id = l.id;
      c.node.append(look);
      const card: Card = {
        node: c.node,
        refresh: (gs) => {
          const b = gs.branches[l.id];
          const cityOpen = cityUnlocked(gs, l.city);
          c.node.classList.toggle("is-owned", Boolean(b));
          c.node.classList.toggle("is-locked", !b && !cityOpen);
          if (b) {
            const here = gs.activeBranch === l.id;
            setText(c.meta, here ? s.ui.here : `${formatMoney(ratePerMin(b, gs.menu, l.id, incomeBonus(gs)))}${s.ui.perMin}`);
            c.bar.style.width = `${(b.lots / 4) * 100}%`;
            c.btn.dataset.action = "branch-go";
            c.btn.dataset.id = l.id;
            priceButton(c.btn, { label: here ? s.ui.here.replace("● ", "") : s.ui.visit, money: gs.money, disabled: here });
            look.hidden = true;
            c.btn.hidden = false;
          } else {
            const here = gs.activeBranch === l.id;
            look.hidden = false;
            setText(look, here ? s.ui.here.replace("● ", "") : `👀 ${s.ui.lookAround}`);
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

  private setRush(rush: { id: RushId; endsIn: number } | null): void {
    const was = this.rush;
    this.rush = rush ? { id: rush.id, endAt: performance.now() + rush.endsIn * 1000, total: rush.endsIn } : null;
    this.renderRush();
    if (rush && (!was || was.id !== rush.id)) this.toast(`${S().rush[rush.id].title}!`, "info");
  }

  private renderRush(): void {
    const r = this.rush;
    this.rushBanner.hidden = !r;
    if (!r) return;
    const t = S().rush[r.id];
    this.rushBanner.innerHTML = `
      <div class="hud-rush__title">🔥 ${escapeHtml(t.title)}</div>
      <p>${escapeHtml(t.blurb)}</p>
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

  toast(text: string, kind: "good" | "error" | "info"): void {
    const t = el("div", `hud-toast hud-toast--${kind}`);
    t.textContent = text;
    this.toasts.append(t);
    window.setTimeout(() => t.classList.add("is-out"), 2200);
    window.setTimeout(() => t.remove(), 2600);
    while (this.toasts.children.length > 4) this.toasts.firstElementChild?.remove();
  }

  /** Reputation level-up: a big toast, a confetti burst and a fanfare. */
  private celebrate(level: number, gift: number): void {
    const s = S().ui;
    this.toast(`${fmt(s.repUp, { n: level, title: s.repTitles[repTitleIndex(level)] ?? "" })} · +${formatMoney(gift)}`, "good");
    playSfx("rush");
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
        <span class="hud-shop__icon">${item.icon}</span>
        <div><b>${escapeHtml(t.name)}</b><p>${escapeHtml(t.desc)}</p>${gives}</div>
        ${action}
      </li>`;
    }).join("");
    this.modal.innerHTML = `
      <div class="hud-modal__card hud-shop" role="dialog" aria-modal="true" aria-labelledby="shop-title">
        <button type="button" class="hud-panel__close" data-action="modal-close" aria-label="${escapeHtml(s.closePanel)}">✕</button>
        <div class="hud-modal__icon">🛍️</div>
        <h2 id="shop-title">${escapeHtml(s.shopTitle)}</h2>
        <p>${escapeHtml(s.shopHint)}</p>
        ${banner}
        <ul class="hud-shop__items">${items}</ul>
      </div>`;
    this.modal.setAttribute("aria-hidden", "false");
  }

  private async buy(id: ShopItemId): Promise<void> {
    const s = S().ui;
    const item = SHOP_BY_ID[id];
    if (!item || !canBuy(useTycoon.getState().game, id)) return;
    const result = await paymentProvider().purchase(item);
    if (result.status === "paid") {
      const cash = useTycoon.getState().grantPurchase(id);
      playSfx("rush");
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
          <div class="hud-modal__icon">🧪</div>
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
    const rate = totalIncomePerMin(g);
    // days already claimed in this week: before today's slot, or all of them once today is taken
    const claimed = st.available ? st.day : ((g.daily.day - 1) % DAILY_MINUTES.length) + 1;
    const cards = DAILY_MINUTES.map((_, i) => {
      const state = i < claimed ? "is-done" : st.available && i === st.day ? "is-today" : "";
      const big = i === DAILY_MINUTES.length - 1;
      return `<li class="hud-daily__day ${state} ${big ? "is-big" : ""}">
        <small>${escapeHtml(fmt(s.dailyDay, { n: i + 1 }))}</small>
        <span class="hud-daily__icon">${big ? "🎁" : "💰"}</span>
        <b>${escapeHtml(formatMoney(dailyGift(i, rate)))}</b>
        ${state === "is-done" ? "<em aria-hidden=\"true\">✓</em>" : ""}
      </li>`;
    }).join("");
    const next = (g.daily.day % DAILY_MINUTES.length) + 1;
    this.modal.innerHTML = `
      <div class="hud-modal__card hud-daily" role="dialog" aria-modal="true" aria-labelledby="daily-title">
        <button type="button" class="hud-panel__close" data-action="modal-close" aria-label="${escapeHtml(s.closePanel)}">✕</button>
        <div class="hud-modal__icon">🎁</div>
        <h2 id="daily-title">${escapeHtml(s.dailyTitle)}</h2>
        <p>${escapeHtml(s.dailyHint)}</p>
        <ol class="hud-daily__days">${cards}</ol>
        ${
          st.available
            ? `<button type="button" class="btn btn--gold" data-action="claim-daily">${escapeHtml(s.dailyClaim)} · ${escapeHtml(formatMoney(dailyGift(st.day, rate)))}</button>`
            : `<button type="button" class="btn btn--ghost" disabled>${escapeHtml(s.dailyDone)}</button><p class="hud-daily__back">${escapeHtml(fmt(s.dailyBack, { n: next }))}</p>`
        }
      </div>`;
    this.modal.setAttribute("aria-hidden", "false");
  }

  private showOffline(amount: number, hours: number): void {
    const s = S().ui;
    this.modal.innerHTML = `
      <div class="hud-modal__card" role="dialog" aria-modal="true" aria-labelledby="offline-title">
        <div class="hud-modal__icon">🌙</div>
        <h2 id="offline-title">${escapeHtml(s.welcomeBack)}</h2>
        <p>${fmt(escapeHtml(s.awayFor), { time: `<b>${escapeHtml(formatHours(hours))}</b>` })}</p>
        <div class="hud-modal__amount">+${escapeHtml(formatMoney(amount))}</div>
        <button type="button" class="btn btn--gold" data-action="claim-offline">${escapeHtml(s.collect)}</button>
      </div>`;
    this.modal.setAttribute("aria-hidden", "false");
  }
}
