/**
 * The statistics sheet, rendered inside the HUD's dialog layer (hud.ts owns the
 * card, the close button, focus and Escape): headline numbers, orders by hour,
 * and what each dish has sold.
 */

import { formatHours, formatMoney } from "@game/tycoon/format";
import { DISH_BY_ID, type DishId } from "@game/tycoon/data";
import type { GameState } from "@game/tycoon/state";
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
  // money lives in Keuangan (finance.ts, §3.7 U1); Statistik keeps the fun stats
  return `<ul class="hud-stats__tiles">${tiles}</ul>
    <section class="hud-stats__section"><h3>${s.byHour}</h3>${chart(st.ordersByHour, top)}</section>
    <section class="hud-stats__section"><h3>${s.sales}</h3>${sales(st.dishSales)}</section>`;
}
