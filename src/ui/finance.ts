/**
 * The Keuangan panel (gameplay-loop.md §3.7 U1): the one place for money, opened from the
 * cash. One big number (today's profit), one bar (where the sales went), three chips
 * (assets, cash, debt), this week's costs, and the warning and recovery moves when needed.
 * The full statement, the estimate and the cost list sit behind "Rincian". Rendered inside
 * the HUD's dialog layer (hud.ts owns the card, the close button, focus and Escape).
 */

import { formatMoney } from "@game/tycoon/format";
import { BRANCHES, BRANCH_BY_ID, DISH_BY_ID, type BranchId } from "@game/tycoon/data";
import { assetValue, openStatement, statementTotal, type BranchStatement, type DayStatement, type StatementTotal } from "@game/tycoon/ledger";
import { costForecast, explainGap } from "@game/tycoon/explain";
import { biggestCosts, lowCash, type RecoveryAction } from "@game/tycoon/recovery";
import { fixedCostsPerDay, repayCost, totalDebt, workingReserve, type GameState } from "@game/tycoon/state";
import { S, fmt, lang } from "@i18n/tycoon";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const money = (n: number): string => escapeHtml(formatMoney(n));
const tone = (n: number): string => (n < 0 ? "is-loss" : "is-profit");

/** Today's running net profit, the panel's headline (also refreshed live while it is open). */
export function todayNet(g: GameState): number {
  return statementTotal(openStatement(g)).net;
}

/** The bar of where today's sales went: ingredients, wages, rent, other costs, and what is left. */
function whereItWent(t: BranchStatement): string {
  const m = S().finance.money;
  if (t.gross + t.tips <= 0) return `<p class="hud-stats__empty">${escapeHtml(m.noSales)}</p>`;
  const parts = [
    { key: "cogs", n: t.cogs },
    { key: "wages", n: t.wages },
    { key: "rent", n: t.rent },
    { key: "other", n: t.utilities + t.maintenance + t.cleaning + (t.electricity ?? 0) + (t.waste ?? 0) + (t.fees ?? 0) + (t.permits ?? 0) + (t.marketing ?? 0) },
    { key: "net", n: Math.max(0, t.net) },
  ] as const;
  const whole = parts.reduce((s, p) => s + p.n, 0) || 1;
  const bar = parts
    .filter((p) => p.n > 0)
    .map((p) => `<i class="hud-fin__seg hud-fin__seg--${p.key}" style="width:${((p.n / whole) * 100).toFixed(1)}%"></i>`)
    .join("");
  // the profit entry names the real result, a loss included, so it agrees with the big number
  const legend = parts
    .map((p) => {
      const value = p.key === "net" ? `<b class="${tone(t.net)}">${money(t.net)}</b>` : `<b>${money(p.n)}</b>`;
      return `<li><span class="hud-fin__dot hud-fin__seg--${p.key}" aria-hidden="true"></span>${escapeHtml(m.parts[p.key])} ${value}</li>`;
    })
    .join("");
  return `<div class="hud-fin__bar" aria-hidden="true">${bar}</div><ul class="hud-fin__legend">${legend}</ul>`;
}

/** Assets, cash and debt as three chips (§7.1's three ledgers), with what is safe to spend. */
function chips(g: GameState): string {
  const m = S().finance.money;
  const assets = BRANCHES.reduce((sum, def) => {
    const b = g.branches[def.id];
    return b ? sum + assetValue(b, def.id) : sum;
  }, 0);
  const reserve = workingReserve(g);
  const debt = totalDebt(g);
  const chip = (label: string, value: string, cls = ""): string => `<li class="hud-fin__chip ${cls}"><small>${escapeHtml(label)}</small><b>${value}</b></li>`;
  return `<ul class="hud-fin__chips">
      ${chip(m.assets, money(assets))}
      ${chip(m.cash, money(g.money), g.money < 0 ? "is-warn is-loss" : g.money < reserve ? "is-warn" : "")}
      <li><button type="button" class="hud-fin__chip hud-fin__chip--btn ${debt > 0 ? "is-loss" : "is-profit"}" data-action="open-loans"><small>${escapeHtml(m.debt)}</small><b>${debt > 0 ? money(debt) : escapeHtml(m.noDebt)}</b></button></li>
    </ul>
    <p class="hud-fin__safe">${escapeHtml(fmt(m.safe, { money: formatMoney(Math.max(0, g.money - reserve)) }))}</p>`;
}

/** The coming week: fixed costs, active loans summary, early-repayment button, and Pinjaman trigger. */
function week(g: GameState): string {
  const m = S().finance.money;
  const fixed = costForecast(g).reduce((s, d) => s + d.fixed, 0);
  const debt = totalDebt(g);
  const weeklyDue = g.loans.filter((l) => !l.pending).reduce((s, l) => s + Math.min(l.installment, l.balance) * (l.type === "online" ? 7 : 1), 0);
  const firstRepay = g.loans.find((l) => !l.pending);
  const loanLine = debt > 0 ? `<p>${escapeHtml(fmt(m.loanLine, { money: formatMoney(weeklyDue), left: formatMoney(debt) }))}</p>` : "";
  const repay =
    firstRepay && g.money >= repayCost(firstRepay)
      ? `<button type="button" class="btn btn--ghost" data-action="repay-loan" data-id="${escapeHtml(firstRepay.id)}">${escapeHtml(S().books.repay)} · ${money(repayCost(firstRepay))}</button>`
      : "";
  const openLoansBtn = `<button type="button" class="btn btn--ghost" data-action="open-loans">${escapeHtml(m.loansMenu ?? m.applyLoan)}</button>`;
  return `<section class="hud-fin__section"><h3>${escapeHtml(m.week)}</h3><p>${escapeHtml(fmt(m.weekLine, { fixed: formatMoney(fixed) }))}</p>${loanLine}<div class="hud-fin__actions">${repay}${openLoansBtn}</div></section>`;
}

/** The button text for a suggested recovery move (§7.2). */
function moveLabel(a: RecoveryAction): string {
  const f = S().finance;
  const name = (id: BranchId): string => BRANCH_BY_ID[id].name;
  switch (a.kind) {
    case "pause":
      return fmt(f.pauseAct, { branch: name(a.branch), money: formatMoney(a.perDay) });
    case "dismiss":
      return fmt(f.dismissAct, { role: S().staff[a.role].name.toLowerCase(), branch: name(a.branch), money: formatMoney(a.perDay) });
    case "sell":
      return fmt(f.sellAct, { facility: S().facility[a.facility].name, branch: name(a.branch), money: formatMoney(a.cash) });
    case "supplier":
      return fmt(f.supplierAct, { branch: name(a.branch), money: formatMoney(a.perDay) });
    case "shrink-menu":
      return fmt(f.shrinkMenuAct, { dish: DISH_BY_ID[a.dish].name, branch: name(a.branch), money: formatMoney(a.perDay) });
    case "stop-campaign":
      return fmt(f.stopCampaignAct, { name: S().campaign.name[a.id], branch: name(a.branch) });
    case "bank-loan":
      return fmt(f.bankLoanAct, { limit: formatMoney(a.limit) });
    case "rescue":
      return fmt(f.rescueAct, { money: formatMoney(a.cash), total: formatMoney(a.total) });
  }
}

/** Each owned branch with its close-for-now / open-again switch. */
function branchSwitches(g: GameState, confirm: BranchId | null): string {
  const f = S().finance;
  const items = BRANCHES.filter((d) => g.branches[d.id])
    .map((d) => {
      const paused = Boolean(g.branches[d.id]?.paused);
      // the last open branch: a second tap, after saying what closing it costs (§14 T1-8)
      if (confirm === d.id && !paused) {
        return `<li class="hud-finance__confirm" role="alert"><p>⚠ ${escapeHtml(fmt(f.lastOpenWarn, { name: d.name }))}</p>
          <span><button type="button" class="btn btn--ghost" data-action="pause-cancel">${escapeHtml(S().ui.cancel)}</button>
          <button type="button" class="btn" data-action="pause-branch" data-id="${d.id}" data-confirm="1">${escapeHtml(f.lastOpenConfirm)}</button></span></li>`;
      }
      return `<li><span>${escapeHtml(d.name)}${paused ? ` <small>· ${escapeHtml(f.closedNow)}</small>` : ""}</span>
        <button type="button" class="btn btn--ghost" data-action="${paused ? "reopen-branch" : "pause-branch"}" data-id="${d.id}">${escapeHtml(paused ? f.reopen : f.pause)}</button></li>`;
    })
    .join("");
  return `<h4>${escapeHtml(f.branches)}</h4><ul class="hud-finance__list">${items}</ul>`;
}

/** Whether the panel opens on the warning: recovery, low cash, or a branch closed for now. */
function needsAttention(g: GameState): boolean {
  return Boolean(g.recovery) || lowCash(g) || BRANCHES.some((d) => g.branches[d.id]?.paused);
}

/** Low cash or recovery: where cash stands, what's locked, the suggested moves as buttons, and the branch switches. */
function warning(g: GameState, plan: readonly RecoveryAction[], confirm: BranchId | null): string {
  const f = S().finance;
  const fixed = fixedCostsPerDay(g);
  const days = fixed > 0 ? Math.max(0, g.money / fixed) : 0;
  const moves = plan.length
    ? `<ol class="hud-finance__plan">${plan.map((a, i) => `<li><button type="button" class="btn" data-action="recover" data-id="${i}">${escapeHtml(moveLabel(a))}</button></li>`).join("")}</ol>`
    : `<p class="hud-stats__empty">${escapeHtml(f.none)}</p>`;
  const title = g.recovery ? f.recoveryTitle : lowCash(g) ? f.title : S().finance.money.warnTitle;
  const note = g.recovery ? f.locked : lowCash(g) ? f.lowNote : f.pausedTip;
  return `<section class="hud-fin__warn${g.recovery ? " is-recovery" : ""}" role="status">
      <h3>⚠ ${escapeHtml(title)}</h3>
      <p class="hud-finance__status">${escapeHtml(fmt(f.status, { cash: formatMoney(g.money), fixed: formatMoney(fixed), days: days.toLocaleString(lang() === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 1 }) }))}</p>
      <p>${escapeHtml(note)}</p>
      <h4>${escapeHtml(f.plan)}</h4>${moves}
      ${branchSwitches(g, confirm)}
    </section>`;
}

/** The full statement: today beside the last closed day, line by line (§7 Terms). */
function statement(g: GameState): string {
  const b = S().books;
  const today = statementTotal(openStatement(g));
  const last = g.lastStatement ? statementTotal(g.lastStatement) : null;
  const cost = (n: number): string => (n > 0 ? `−${money(n)}` : money(n));
  const row = (label: string, key: keyof StatementTotal, isCost = false): string =>
    `<tr><th scope="row">${escapeHtml(label)}</th><td>${isCost ? cost(today[key]) : money(today[key])}</td>${last ? `<td>${isCost ? cost(last[key]) : money(last[key])}</td>` : ""}</tr>`;
  const net = (n: number): string => `<td class="${tone(n)}">${money(n)}</td>`;
  const head = `<tr><td></td><th scope="col">${escapeHtml(b.today)}</th>${g.lastStatement ? `<th scope="col">${escapeHtml(fmt(b.dayN, { n: g.lastStatement.day }))}</th>` : ""}</tr>`;
  const rows = [
    row(b.gross, "gross"),
    row(b.cogs, "cogs", true),
    today.waste > 0 || (last?.waste ?? 0) > 0 ? row(S().finance.money.parts.waste, "waste", true) : "",
    today.tips > 0 || (last?.tips ?? 0) > 0 ? row(b.tips, "tips") : "",
    row(b.wages, "wages", true),
    row(b.rent, "rent", true),
    row(b.utilities, "utilities", true),
    today.electricity > 0 || (last?.electricity ?? 0) > 0 ? row(S().ui.nightElectricity ?? b.utilities, "electricity", true) : "",
    row(b.maintenance, "maintenance", true),
    row(b.cleaning, "cleaning", true),
    today.fees > 0 || (last?.fees ?? 0) > 0 ? row(b.fees, "fees", true) : "",
    today.permits > 0 || (last?.permits ?? 0) > 0 ? row(b.permits, "permits", true) : "",
    today.marketing > 0 || (last?.marketing ?? 0) > 0 ? row(S().finance.money.parts.marketing, "marketing", true) : "",
    `<tr class="hud-books__net"><th scope="row">${escapeHtml(b.net)}</th>${net(today.net)}${last ? net(last.net) : ""}</tr>`,
    g.lastStatement?.estimate !== undefined
      ? `<tr class="hud-books__estimate"><th scope="row">${escapeHtml(S().explain.estimate)}</th><td></td><td>${money(g.lastStatement.estimate)}</td></tr>`
      : "",
  ].join("");
  return `<table class="hud-books__table"><thead>${head}</thead><tbody>${rows}</tbody></table>${gapNote(g)}${g.lastStatement ? branchNets(g.lastStatement) : `<p class="hud-stats__empty">${escapeHtml(b.none)}</p>`}`;
}

/** Why the last closed day differed from its estimate, when it did (§3.6). */
function gapNote(g: GameState): string {
  const st = g.lastStatement;
  if (!st) return "";
  // walk-outs are known for the day just closed until the next day starts at 06:00
  const walkouts = g.dayStats.day === st.day ? g.dayStats.walkouts : 0;
  const why = explainGap(st, walkouts);
  return why ? `<p class="hud-stats__empty">${escapeHtml(fmt(S().explain.gap[why], { n: walkouts }))}</p>` : "";
}

/** Each branch's net for the last closed day, when there is more than one branch. */
function branchNets(st: DayStatement): string {
  const lines = Object.entries(st.branches) as [BranchId, BranchStatement][];
  if (lines.length < 2) return "";
  const items = lines.map(([id, l]) => `<li><span>${escapeHtml(BRANCH_BY_ID[id].name)}</span><b class="${tone(l.net)}">${money(l.net)}</b></li>`).join("");
  return `<h4>${escapeHtml(S().books.byBranch)}</h4><ul class="hud-books__branches">${items}</ul>`;
}

/** Everything behind "Rincian": the statement, the biggest daily costs, the forecast note and (when calm) the branch switches. */
function details(g: GameState, open: boolean, confirm: BranchId | null): string {
  const f = S().finance;
  const costs = biggestCosts(g)
    .map((c) => `<li><span>${escapeHtml(S().books[c.line])}</span><b>−${money(c.amount)}</b></li>`)
    .join("");
  return `<details class="hud-fin__details"${open ? " open" : ""}><summary>${escapeHtml(f.money.details)}</summary>
      <p class="hud-stats__empty">${escapeHtml(S().books.hint)}</p>
      ${statement(g)}
      ${costs ? `<h4>${escapeHtml(f.biggest)}</h4><ul class="hud-finance__list">${costs}</ul>` : ""}
      <p class="hud-stats__empty">${escapeHtml(S().explain.forecastHint)}</p>
      ${needsAttention(g) ? "" : branchSwitches(g, confirm)}
    </details>`;
}

/** The bar and the three chips: they hold no buttons, so the HUD can redraw them live while the panel is open. */
export function liveParts(g: GameState): string {
  return `<section class="hud-fin__section"><h3>${escapeHtml(S().finance.money.where)}</h3>${whereItWent(statementTotal(openStatement(g)))}</section>${chips(g)}`;
}

/**
 * Everything below the panel's title. `plan` is the recovery plan the HUD keeps so the move
 * buttons (`data-id` = index) know which move they are; `detailsOpen` keeps "Rincian" open
 * across a re-render.
 */
export function financeBody(g: GameState, plan: readonly RecoveryAction[], detailsOpen = false, confirmPause: BranchId | null = null): string {
  const m = S().finance.money;
  const now = todayNet(g);
  const prev = g.lastStatement
    ? `<span class="hud-fin__prev">${escapeHtml(m.yesterday)} <b class="${tone(g.lastStatement.net)}">${money(g.lastStatement.net)}</b></span>`
    : `<span class="hud-fin__prev">${escapeHtml(m.firstDay)}</span>`;
  return `
    <section class="hud-fin__hero">
      <small>${escapeHtml(m.today)}</small>
      <b class="hud-fin__big ${tone(now)}" data-fin-today>${money(now)}</b>
      ${prev}
    </section>
    ${needsAttention(g) ? warning(g, plan, confirmPause) : ""}
    <div data-fin-live>${liveParts(g)}</div>
    ${week(g)}
    ${details(g, detailsOpen || (confirmPause !== null && !needsAttention(g)), confirmPause)}`;
}
