/**
 * The leaderboard, rendered inside the HUD's dialog layer (hud.ts owns the card,
 * the close button, focus and Escape). Boards come from Supabase; this module
 * only loads them and turns them into markup.
 */

import { fetchLeaderboard, type BoardType, type LeaderboardEntry } from "@sb/leaderboards";
import { formatHours, formatMoney } from "@game/tycoon/format";
import { S } from "@i18n/tycoon";
import { icon } from "./icons";

export const BOARDS: readonly BoardType[] = ["lifetime", "speed", "weekly"];

/** Boards that nothing writes to yet: shown with a "coming soon" tag, never as an empty list. */
const SOON: ReadonlySet<BoardType> = new Set(["weekly"]);

export type BoardData =
  | { readonly kind: "loading" | "offline" | "soon" }
  | { readonly kind: "ready"; readonly entries: readonly LeaderboardEntry[]; readonly me: LeaderboardEntry | null };

/** Load one board; offline builds and unreleased boards never touch the network. */
export async function loadBoard(board: BoardType, cloud: boolean): Promise<BoardData> {
  if (SOON.has(board)) return { kind: "soon" };
  if (!cloud) return { kind: "offline" };
  const { entries, userEntry } = await fetchLeaderboard(board, 100);
  return { kind: "ready", entries, me: userEntry };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function score(board: BoardType, value: number): string {
  // the speed board stores whole minutes
  return board === "speed" ? formatHours(value / 60) : formatMoney(value);
}

function row(board: BoardType, e: LeaderboardEntry, rank: number, mine: boolean): string {
  const s = S().board;
  const level = typeof e.metadata.level === "number" ? e.metadata.level : null;
  // the top three get gold, silver and bronze coins; everyone else a plain number
  const medal = rank >= 1 && rank <= 3 ? ` is-${rank}` : "";
  return `<li class="hud-board__row${mine ? " is-me" : ""}">
    <span class="hud-board__rank${medal}">${rank > 0 ? rank : "–"}</span>
    <span class="hud-board__name"><b>${escapeHtml(e.display_name)}</b>${mine ? `<small>${escapeHtml(s.you)}</small>` : ""}</span>
    ${level ? `<span class="hud-board__lv">Lv ${level}</span>` : ""}
    <b class="hud-board__score">${escapeHtml(score(board, e.score))}</b>
  </li>`;
}

function note(name: "clock" | "lock" | "star" | "trophy", text: string): string {
  return `<p class="hud-board__note">${icon(name)}<span>${escapeHtml(text)}</span></p>`;
}

/** The list (or a message) for one board. */
export function boardBody(board: BoardType, data: BoardData): string {
  const s = S().board;
  switch (data.kind) {
    case "loading":
      return note("clock", s.loading);
    case "offline":
      return note("lock", s.offline);
    case "soon":
      return note("star", s.weeklySoon);
    case "ready": {
      if (data.entries.length === 0) return note("trophy", s.empty);
      const meId = data.me?.user_id;
      const list = data.entries.map((e, i) => row(board, e, i + 1, e.user_id === meId)).join("");
      // outside the top list: pin the player's own row underneath
      const meBelow = data.me && !data.entries.some((e) => e.user_id === meId);
      const pinned = meBelow && data.me
        ? `<h3 class="hud-board__pin">${escapeHtml(s.yourRank)}</h3><ol class="hud-board__list">${row(board, data.me, data.me.rank ?? 0, true)}</ol>`
        : "";
      return `<ol class="hud-board__list">${list}</ol>${pinned}`;
    }
  }
}

/** The board picker: one button per board, the open one pressed. */
export function boardTabs(active: BoardType): string {
  const s = S();
  return BOARDS.map((b) => {
    const on = b === active;
    const soon = SOON.has(b) ? `<i class="hud-board__soon">${escapeHtml(s.ui.soonShort)}</i>` : "";
    // focus starts on the open board, so a keyboard or gamepad player begins where they are
    return `<button type="button" data-action="lb-board" data-id="${b}" class="${on ? "is-on" : ""}" aria-pressed="${on}"${on ? " data-autofocus" : ""}>${escapeHtml(s.board.tabs[b])}${soon}</button>`;
  }).join("");
}

/** One line under the tabs saying what the open board ranks. */
export function boardAbout(board: BoardType): string {
  // every board is casual until scores are server-verified (§12.7)
  return `${escapeHtml(S().board.about[board])} ${escapeHtml(S().board.casual)}`;
}
