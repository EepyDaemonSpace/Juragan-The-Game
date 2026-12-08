/**
 * Laporan (shift report) UI (gameplay-loop.md §4.6, lines 863-867).
 * The day-end summary panel showing performance, stars, and next day's warnings.
 */

import type { ShiftReport } from "@game/tycoon/shiftReport";
import type { BranchStatement } from "@game/tycoon/ledger";
import { S, fmt } from "@i18n/tycoon";
import { formatMoney } from "@game/tycoon/format";

// ------------------------------------------------------------ types

export interface ShiftReportData {
  readonly report: ShiftReport;
  readonly statement: BranchStatement;
  readonly menuReport: Array<{
    dishId: string;
    quantity: number;
    revenue: number;
    stars: number;
    status: "best-seller" | "slow" | "normal";
  }>;
  readonly warnings: string[];
  readonly nextDayForecast: { season: "hujan" | "kemarau"; rainChance: number };
}

// ------------------------------------------------------------ constants

export const SHIFT_STAR_COLORS = {
  1: "#888888",
  2: "#F5A623",
  3: "#F8B500",
} as const;

// ------------------------------------------------------------ formatting helpers

function formatStars(stars: number): string {
  return "★".repeat(stars) + "☆".repeat(3 - stars);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// ------------------------------------------------------------ UI rendering

/**
 * Renders the shift report panel with day's performance summary.
 * Shown at day close (02:00) after the day's books are settled.
 */
export function renderShiftReport(data: ShiftReportData): string {
  const c = S().t2Phase2.shiftReport;
  const m = S().finance.money;
  const b = S().books;

  const starsHtml = `<div class="hud-shift__stars" style="color:${SHIFT_STAR_COLORS[data.report.stars]}">${formatStars(data.report.stars)}</div>`;

  // Statement breakdown
  const st = data.statement;
  const totalGuests = st.guests;
  const totalTips = st.tips;
  const netProfit = st.net;

  const statementRows = `
    <div class="hud-shift__stmt-row">
      <span>${escapeHtml(m.gross)}:</span>
      <span>${escapeHtml(formatMoney(st.gross))}</span>
    </div>
    <div class="hud-shift__stmt-row">
      <span>${escapeHtml(b.cogs)}:</span>
      <span>${escapeHtml(formatMoney(st.cogs))}</span>
    </div>
    <div class="hud-shift__stmt-row">
      <span>${escapeHtml(m.tips)}:</span>
      <span>${escapeHtml(formatMoney(st.tips))}</span>
    </div>
    <div class="hud-shift__stmt-row">
      <span>${escapeHtml(m.wages)}:</span>
      <span>${escapeHtml(formatMoney(st.wages))}</span>
    </div>
    <div class="hud-shift__stmt-row">
      <span>${escapeHtml(m.rent)}:</span>
      <span>${escapeHtml(formatMoney(st.rent))}</span>
    </div>
    <div class="hud-shift__stmt-row">
      <span>${escapeHtml(m.utilities)}:</span>
      <span>${escapeHtml(formatMoney(st.utilities))}</span>
    </div>
    <div class="hud-shift__stmt-row">
      <span>${escapeHtml(m.maintenance)}:</span>
      <span>${escapeHtml(formatMoney(st.maintenance))}</span>
    </div>
    <div class="hud-shift__stmt-row">
      <span>${escapeHtml(m.cleaning)}:</span>
      <span>${escapeHtml(formatMoney(st.cleaning))}</span>
    </div>
    <div class="hud-shift__stmt-row hud-shift__stmt-row--total">
      <span>${escapeHtml(c.statement)}:</span>
      <span class="${netProfit >= 0 ? "is-profit" : "is-loss"}">${escapeHtml(formatMoney(netProfit))}</span>
    </div>
  `;

  // Menu report
  const menuReportHtml = data.menuReport.length > 0
    ? `<ul class="hud-shift__menu-report">
        ${data.menuReport.map(item => `
          <li class="hud-shift__menu-item">
            <span class="hud-shift__menu-name">${escapeHtml(item.dishId)}</span>
            <span class="hud-shift__menu-qty">${escapeHtml(fmt(m.qty, { n: item.quantity }))}</span>
            <span class="hud-shift__menu-revenue">${escapeHtml(formatMoney(item.revenue))}</span>
            <span class="hud-shift__menu-status">${escapeHtml(S().menuReport[item.status])}</span>
          </li>
        `).join("")}
      </ul>`
    : `<p class="hud-shift__no-menu">${escapeHtml(m.noSales)}</p>`;

  // Warnings
  const warningsHtml = data.warnings.length > 0
    ? `<ul class="hud-shift__warnings">${data.warnings.map(w => `<li>${escapeHtml(w)}</li>`).join("")}</ul>`
    : `<p class="hud-shift__no-warnings">${escapeHtml(c.noWarnings)}</p>`;

  return `
    <div class="hud-shift__panel">
      <div class="hud-shift__header">
        <h3>${escapeHtml(c.title)}</h3>
        ${starsHtml}
      </div>
      <div class="hud-shift__stars-desc">${escapeHtml(c.starsDesc)}</div>
      <div class="hud-shift__stats">
        <div class="hud-shift__stat">
          <small>${escapeHtml(m.served)}</small>
          <b>${escapeHtml(String(data.report.served))}</b>
        </div>
        <div class="hud-shift__stat">
          <small>${escapeHtml(c.warnings)} (${escapeHtml(data.report.walkoutRate * 100 + "%")})</small>
          <b>${escapeHtml(String(data.report.walkouts))}</b>
        </div>
        <div class="hud-shift__stat">
          <small>${escapeHtml(S().ratingChip)}</small>
          <b>${escapeHtml(String(Math.round(data.report.avgSatisfaction)))}</b>
        </div>
      </div>
      <section class="hud-shift__section">
        <h4>${escapeHtml(c.statement)}</h4>
        <div class="hud-shift__statement">${statementRows}</div>
      </section>
      <section class="hud-shift__section">
        <h4>${escapeHtml(c.menuReport)}</h4>
        ${menuReportHtml}
      </section>
      <section class="hud-shift__section">
        <h4>${escapeHtml(c.warnings)}</h4>
        ${warningsHtml}
      </section>
      <div class="hud-shift__footer">
        <p class="hud-shift__rep">${escapeHtml(fmt(b.shiftStarsRep, { points: data.report.repPoints }))}</p>
      </div>
    </div>
  `;
}
