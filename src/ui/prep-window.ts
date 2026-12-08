/**
 * Persiapan (prep window) UI (gameplay-loop.md §4.6, lines 854-859).
 * The planning interface shown during the closed window (02:00-06:00).
 * Player uses this time to plan for tomorrow: menu, orders, marketing, etc.
 */

import type { Phase } from "@game/tycoon/calendar";
import { phaseAt, CLOCK, PHASES } from "@game/tycoon/calendar";
import { S, fmt } from "@i18n/tycoon";
import { formatMoney } from "@game/tycoon/format";
import { formatHours } from "@game/tycoon/format";

// ------------------------------------------------------------ types

export interface PrepData {
  readonly forecast: { season: "hujan" | "kemarau"; rainChance: number };
  readonly lastSettings: { lateOpen: boolean };
  readonly suggestedFocus: "rice" | "noodles" | "drinks" | "specialty";
  readonly suggestedSpecial: string | null;
  readonly suggestedOrder: Array<{ itemId: string; quantity: number; cost: number }>;
  readonly suggestedMarketing: Array<{ type: "spanduk" | "medsos"; budget: number; cost: number }>;
  readonly suggestedLateOpen: boolean;
  readonly events: Array<{ type: "event" | "challenge"; name: string; tier: 1 | 2 | 3 }>;
}

// ------------------------------------------------------------ constants

const OPEN_MINUTES = 20 * 60; // 06:00-02:00

// ------------------------------------------------------------ helper functions

export function getDisplayPhase(worldMinutes: number): Phase {
  return phaseAt(worldMinutes);
}

export function phaseMinutesRemaining(worldMinutes: number): number {
  const phase = phaseAt(worldMinutes);
  if (phase === "tutup") return 0;

  const phaseStarts: Record<Phase, number> = {
    pagi: 6 * 60,
    siang: 10 * 60,
    sore: 15 * 60,
    malam: 18 * 60,
    larut: 22 * 60,
    tutup: 2 * 60,
  };

  const current = phaseStarts[phase];
  if (phase === "larut") return 240;

  for (const p of ["larut", "tutup"] as Phase[]) {
    if (phaseStarts[p] > current) return phaseStarts[p] - current;
  }
  return 0;
}

export function isClosedWindow(worldMinutes: number): boolean {
  const phase = phaseAt(worldMinutes);
  return phase === "tutup";
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// ------------------------------------------------------------ UI rendering

/**
 * Renders the prep window panel with planning information for tomorrow.
 * Opened when the day closes at 02:00, closes at 06:00 when service resumes.
 */
export function renderPrepPanel(data: PrepData): string {
  const c = S().t2Phase2.prepWindow;
  const w = S().t2Phase2.weather;
  const camp = S().t2Phase2.campaigns;

  const phase = getDisplayPhase(0); // Tutup phase during prep window
  const phaseInfo = PHASES.find(p => p.id === phase) || PHASES[0];

  // Forecast
  const rainRisk = data.forecast.rainChance;
  const rainClass = rainRisk > 50 ? "is-warn" : rainRisk > 20 ? "is-attention" : "";
  const rainText = data.forecast.season === "hujan"
    ? fmt(w.hujanRingan, { chance: rainRisk })
    : fmt(w.cerah, { chance: rainRisk });

  // Guest mix (estimated)
  const guestMix = [
    { type: "office", mult: CLOCK.guestMult["pagi"]["office"], label: S().guest.office },
    { type: "student", mult: CLOCK.guestMult["pagi"]["student"], label: S().guest.student },
    { type: "family", mult: CLOCK.guestMult["pagi"]["family"], label: S().guest.family },
    { type: "ojek", mult: CLOCK.guestMult["pagi"]["ojek"], label: S().guest.ojek },
  ];

  const mixHtml = guestMix
    .filter(g => g.mult > 0)
    .map(g => `<div class="hud-prep__guest-item">
      <span class="hud-prep__guest-label">${escapeHtml(g.label)}</span>
      <span class="hud-prep__guest-mult">x${g.mult}</span>
    </div>`)
    .join("");

  // Suggested focus
  const focusLabels: Record<string, string> = {
    rice: S().dish.rice,
    noodles: S().dish.noodles,
    drinks: S().dish.drinks,
    specialty: S().dish.specialty,
  };

  // Suggested orders
  const ordersHtml = data.suggestedOrder.length > 0
    ? `<ul class="hud-prep__orders">
        ${data.suggestedOrder.map(item => `
          <li class="hud-prep__order-item">
            <span class="hud-prep__order-name">${escapeHtml(item.itemId)}</span>
            <span class="hud-prep__order-qty">${escapeHtml(fmt(c.qty, { n: item.quantity }))}</span>
            <span class="hud-prep__order-cost">${escapeHtml(formatMoney(item.cost))}</span>
          </li>
        `).join("")}
        <li class="hud-prep__order-total">
          <span>${escapeHtml(fmt(c.total, { count: data.suggestedOrder.length }))}</span>
          <span>${escapeHtml(formatMoney(data.suggestedOrder.reduce((sum, i) => sum + i.cost, 0)))}</span>
        </li>
      </ul>`
    : `<p class="hud-prep__no-orders">${escapeHtml(c.none)}</p>`;

  // Suggested marketing
  const marketingHtml = data.suggestedMarketing.length > 0
    ? `<ul class="hud-prep__marketing">
        ${data.suggestedMarketing.map(item => `
          <li class="hud-prep__marketing-item">
            <span class="hud-prep__marketing-name">${escapeHtml(camp[item.type])}</span>
            <span class="hud-prep__marketing-cost">${escapeHtml(formatMoney(item.cost))}</span>
            <span class="hud-prep__marketing-budget">${escapeHtml(fmt(c.budget, { money: formatMoney(item.budget) }))}</span>
          </li>
        `).join("")}
      </ul>`
    : `<p class="hud-prep__no-marketing">${escapeHtml(c.none)}</p>`;

  // Events
  const eventsHtml = data.events.length > 0
    ? `<ul class="hud-prep__events">
        ${data.events.map(e => `
          <li class="hud-prep__event-item hud-prep__event--${e.type}">
            <span class="hud-prep__event-name">${escapeHtml(e.name)}</span>
            <span class="hud-prep__event-tier">${escapeHtml(fmt(c.tier, { n: e.tier }))}</span>
          </li>
        `).join("")}
      </ul>`
    : `<p class="hud-prep__no-events">${escapeHtml(c.none)}</p>`;

  // Late open setting
  const lateOpenHtml = `
    <label class="hud-prep__late-open">
      <input type="checkbox"${data.lastSettings.lateOpen || data.suggestedLateOpen ? " checked" : ""}>
      <span>${escapeHtml(c.lateOpen)}</span>
    </label>
  `;

  return `
    <div class="hud-prep__panel">
      <div class="hud-prep__header">
        <h3>${escapeHtml(c.title)}</h3>
        <span class="hud-prep__phase">${escapeHtml(fmt(c.phaseLabel, { phase: escapeHtml(c.phase[phase]) }))}</span>
      </div>
      <div class="hud-prep__timer">
        <span class="hud-prep__time-left">${escapeHtml(formatHours(phaseMinutesRemaining(0) / 60))}</span>
        <span class="hud-prep__time-label">${escapeHtml(fmt(c.timeLeft, { time: formatHours(2) }))}</span>
      </div>
      <section class="hud-prep__section">
        <h4>${escapeHtml(c.weather)}</h4>
        <div class="hud-prep__weather ${rainClass}">
          <span class="hud-prep__weather-icon">${data.forecast.season === "hujan" ? "" : ""}</span>
          <span class="hud-prep__weather-text">${escapeHtml(rainText)}</span>
        </div>
      </section>
      <section class="hud-prep__section">
        <h4>${escapeHtml(c.guestMix)}</h4>
        <div class="hud-prep__guest-mix">${mixHtml}</div>
      </section>
      <section class="hud-prep__section">
        <h4>${escapeHtml(c.suggested)}</h4>
        <div class="hud-prep__suggestions">
          <div class="hud-prep__suggestion">
            <small>${escapeHtml(c.focus)}</small>
            <b>${escapeHtml(focusLabels[data.suggestedFocus] || data.suggestedFocus)}</b>
          </div>
          ${data.suggestedSpecial ? `
          <div class="hud-prep__suggestion">
            <small>${escapeHtml(c.special)}</small>
            <b>${escapeHtml(data.suggestedSpecial)}</b>
          </div>` : ""}
          ${lateOpenHtml}
        </div>
      </section>
      <section class="hud-prep__section">
        <h4>${escapeHtml(c.order)}</h4>
        ${ordersHtml}
      </section>
      <section class="hud-prep__section">
        <h4>${escapeHtml(c.marketing)}</h4>
        ${marketingHtml}
      </section>
      <section class="hud-prep__section">
        <h4>${escapeHtml(c.events)}</h4>
        ${eventsHtml}
      </section>
      <div class="hud-prep__footer">
        <button type="button" class="btn btn--gold" data-action="skip-prep">${escapeHtml(fmt(c.skip, { time: formatHours(0) }))}</button>
      </div>
    </div>
  `;
}
