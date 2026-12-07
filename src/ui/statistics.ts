/**
 * The statistics sheet, rendered inside the HUD's dialog layer (hud.ts owns the
 * card, the close button, focus and Escape): headline numbers, orders by hour,
 * and what each dish has sold.
 */

import { formatHours, formatMoney } from "@game/tycoon/format";
import { BRANCHES, BRANCH_BY_ID, DISH_BY_ID, type BranchId, type DishId } from "@game/tycoon/data";
import { assetValue, openStatement, statementTotal, type BranchStatement, type DayStatement } from "@game/tycoon/ledger";
import { workingReserve, type GameState } from "@game/tycoon/state";
import { costForecast, explainGap } from "@game/tycoon/explain";
import { busiestHour } from "@game/tycoon/statistics";
import { S, fmt, lang } from "@i18n/tycoon";
import { iconBadge, type IconName } from "./icons";

function count(n: number, decimals = 0): string {
  return n.toLocaleString(lang() === "id" ? "id-ID" : "en-US", { maximumFractionDigits: decimals });
}

function clock(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function tile(name: IconName, label: string, value: string, sub = ""): string {
  return `<li class="hud-stats__tile">${iconBadge(name, "hud-stats__icon")}<span class="hud-stats__text"><small>${label}</small><b>${value}</b>${sub ? `<small class="hud-stats__sub">${sub}</small>` : ""}</span></li>`;
}

/** 24 bars, the busiest one highlighted; hour marks every six hours so it reads on a phone. */
function chart(byHour: readonly number[], top: number): string {
  const s = S().stats;
  const max = Math.max(0, ...byHour);
  if (max === 0) return `<p class="hud-stats__empty">${s.byHourEmpty}</p>`;
  const bars = Array.from({ length: 24 }, (_, h) => {
    const n = byHour[h] ?? 0;
    return `<span class="hud-stats__bar${h === top ? " is-top" : ""}" style="--h:${Math.round((n / max) * 100)}%" title="${clock(h)} · ${fmt(s.orders, { n: count(n) })}"></span>`;
  }).join("");
  const marks = [0, 6, 12, 18, 23].map((h) => `<span>${clock(h)}</span>`).join("");
  return `<div class="hud-stats__chart" role="img" aria-label="${fmt(s.chartLabel, { hour: clock(top) })}">${bars}</div><div class="hud-stats__axis" aria-hidden="true">${marks}</div>`;
}

function sales(sold: Readonly<Partial<Record<DishId, number>>>): string {
  const s = S().stats;
  const rows = (Object.entries(sold) as [DishId, number | undefined][])
    .filter(([id, n]) => DISH_BY_ID[id] && (n ?? 0) > 0)
    .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0));
  if (rows.length === 0) return `<p class="hud-stats__empty">${s.salesEmpty}</p>`;
  const max = rows[0]?.[1] ?? 1;
  return `<ol class="hud-stats__sales">${rows
    .map(
      ([id, n]) => `<li>${iconBadge(id, "hud-stats__dish")}<span class="hud-stats__name">${DISH_BY_ID[id].name}</span>
        <span class="hud-stats__meter" aria-hidden="true"><i style="width:${Math.round(((n ?? 0) / max) * 100)}%"></i></span>
        <b>${fmt(s.sold, { n: count(n ?? 0) })}</b></li>`,
    )
    .join("")}</ol>`;
}

/** "Today so far" beside the last closed day (§7 Terms): sales, costs, net profit. */
function books(g: GameState): string {
  const b = S().books;
  const today = statementTotal(openStatement(g));
  const last = g.lastStatement ? statementTotal(g.lastStatement) : null;
  const money = (n: number, cost = false): string => (cost && n > 0 ? `−${formatMoney(n)}` : formatMoney(n));
  const row = (label: string, key: keyof BranchStatement, cost = false): string =>
    `<tr><th scope="row">${label}</th><td>${money(today[key], cost)}</td>${last ? `<td>${money(last[key], cost)}</td>` : ""}</tr>`;
  const net = (n: number): string => `<td class="${n < 0 ? "is-loss" : "is-profit"}">${formatMoney(n)}</td>`;
  const head = `<tr><td></td><th scope="col">${b.today}</th>${g.lastStatement ? `<th scope="col">${fmt(b.dayN, { n: g.lastStatement.day })}</th>` : ""}</tr>`;
  const rows = [
    row(b.gross, "gross"),
    row(b.cogs, "cogs", true),
    today.tips > 0 || (last?.tips ?? 0) > 0 ? row(b.tips, "tips") : "",
    row(b.wages, "wages", true),
    row(b.rent, "rent", true),
    row(b.utilities, "utilities", true),
    row(b.maintenance, "maintenance", true),
    row(b.cleaning, "cleaning", true),
    `<tr class="hud-books__net"><th scope="row">${b.net}</th>${net(today.net)}${last ? net(last.net) : ""}</tr>`,
    // estimate vs actual for the closed day (§3.6)
    g.lastStatement?.estimate !== undefined
      ? `<tr class="hud-books__estimate"><th scope="row">${S().explain.estimate}</th><td></td><td>${formatMoney(g.lastStatement.estimate)}</td></tr>`
      : "",
  ].join("");
  return `<section class="hud-stats__section hud-books"><h3>${b.title}</h3>
    <p class="hud-stats__empty">${b.hint}</p>
    <table class="hud-books__table"><thead>${head}</thead><tbody>${rows}</tbody></table>
    ${gapNote(g)}
    ${g.lastStatement ? branchNets(g.lastStatement) : `<p class="hud-stats__empty">${b.none}</p>`}</section>`;
}

/** Why the last closed day differed from its estimate, when it did (§3.6). */
function gapNote(g: GameState): string {
  const st = g.lastStatement;
  if (!st) return "";
  // walk-outs are known for the day just closed until the next day starts at 06:00
  const walkouts = g.dayStats.day === st.day ? g.dayStats.walkouts : 0;
  const why = explainGap(st, walkouts);
  return why ? `<p class="hud-stats__empty">${fmt(S().explain.gap[why], { n: walkouts })}</p>` : "";
}

/** The next 7 game days of fixed costs and loan installments (§3.6 "Where the money goes"). */
function forecast(g: GameState): string {
  const x = S().explain;
  const days = costForecast(g);
  const fixed = days.reduce((s, d) => s + d.fixed, 0);
  const installments = days.reduce((s, d) => s + d.installment, 0);
  return `<h4>${x.forecastTitle}</h4><p>${fmt(x.forecastLine, { fixed: formatMoney(fixed), installments: formatMoney(installments), total: formatMoney(fixed + installments) })}</p>
    <p class="hud-stats__empty">${x.forecastHint}</p>`;
}

/** Each branch's net for the last closed day, when there is more than one branch. */
function branchNets(st: DayStatement): string {
  const lines = Object.entries(st.branches) as [BranchId, BranchStatement][];
  if (lines.length < 2) return "";
  const items = lines
    .map(([id, l]) => `<li><span>${BRANCH_BY_ID[id].name}</span><b class="${l.net < 0 ? "is-loss" : "is-profit"}">${formatMoney(l.net)}</b></li>`)
    .join("");
  return `<h4>${S().books.byBranch}</h4><ul class="hud-books__branches">${items}</ul>`;
}

/** The three ledgers (§7.1): assets, cash against the working-capital reserve, and the family loan. */
function balanceSheet(g: GameState): string {
  const b = S().books;
  const assets = BRANCHES.reduce((sum, def) => {
    const br = g.branches[def.id];
    return br ? sum + assetValue(br, def.id) : sum;
  }, 0);
  const reserve = workingReserve(g);
  const loan = g.loan;
  const loanRows = loan
    ? `<tr><th scope="row">${b.debt}<small>${fmt(b.loanLine, { money: formatMoney(loan.installment) })} · ${fmt(b.loanDelays, { n: loan.delaysLeft })}</small></th><td class="is-loss">−${formatMoney(loan.balance)}</td></tr>`
    : "";
  const repay = loan && g.money >= loan.balance ? `<button type="button" class="btn btn--ghost" data-action="repay-loan">${b.repay} · ${formatMoney(loan.balance)}</button>` : "";
  return `<section class="hud-stats__section hud-books"><h3>${b.sheet}</h3>
    <p class="hud-stats__empty">${b.sheetHint}</p>
    <table class="hud-books__table"><tbody>
      <tr><th scope="row">${b.assets}</th><td>${formatMoney(assets)}</td></tr>
      <tr><th scope="row">${b.cash}</th><td class="${g.money < reserve ? "is-loss" : ""}">${formatMoney(g.money)}</td></tr>
      <tr><th scope="row">${b.reserve}</th><td>${formatMoney(reserve)}</td></tr>
      ${loanRows}
    </tbody></table>${repay}${forecast(g)}</section>`;
}

/** Everything below the dialog's title. */
export function statisticsBody(g: GameState): string {
  const s = S().stats;
  const st = g.stats;
  const best = st.bestSeller;
  const anyOrders = st.ordersByHour.some((n) => n > 0);
  const top = busiestHour(st);
  const tiles = [
    tile("guests", s.served, count(g.customersServed)),
    tile("coin", s.earned, formatMoney(g.lifetimeEarned)),
    tile("coins", s.tips, formatMoney(st.tipsCollected)),
    tile("clock", s.playTime, formatHours(st.playTimeSeconds / 3600)),
    best
      ? tile(best.dish, s.bestSeller, DISH_BY_ID[best.dish].name, fmt(s.sold, { n: count(best.count) }))
      : tile("menu", s.bestSeller, "—"),
    tile("star", s.mastered, fmt(s.dishes, { n: st.dishesMastered })),
    tile("arrive", s.busiest, anyOrders ? clock(top) : "—", anyOrders ? fmt(s.orders, { n: count(st.ordersByHour[top] ?? 0) }) : ""),
    tile("flame", s.fastest, st.fastestOrderSec ? fmt(s.seconds, { n: count(st.fastestOrderSec, 1) }) : "—"),
  ].join("");
  return `${books(g)}${balanceSheet(g)}<ul class="hud-stats__tiles">${tiles}</ul>
    <section class="hud-stats__section"><h3>${s.byHour}</h3>${chart(st.ordersByHour, top)}</section>
    <section class="hud-stats__section"><h3>${s.sales}</h3>${sales(st.dishSales)}</section>`;
}
