/**
 * Starting modes (gameplay-loop.md §7.1): each is its own business, with its own assets,
 * debt, fixed costs and capacity, not only a different cash number. Every mode has a
 * no-debt version: the same business on savings alone, so less cash to grow with.
 * Chosen once, at first play.
 */
import type { BranchState } from "./economy";
import { START_BRANCH, startingStall, type GameState, type Loan } from "./state";

export type StartModeId = "rumahan" | "warung" | "rumahMakan" | "warisan";

export type StartDifficulty = "accessible" | "recommended" | "hard" | "story";

/** One way the business can begin: with the family loan, or on savings alone. */
export interface StartSetup {
  /** Cash in hand once the stall is set up (its working capital). */
  readonly cash: number;
  readonly stall: BranchState;
  readonly loan: Loan | null;
}

export interface StartMode {
  readonly id: StartModeId;
  readonly difficulty: StartDifficulty;
  readonly withDebt: StartSetup;
  readonly noDebt: StartSetup;
}

/** Reviews an inherited shop comes with: a mixed name, about 3★ (§7.1 Warisan). */
const INHERITED_REVIEWS: readonly number[] = [5, 4, 2, 3, 1, 4, 3, 2, 3, 4, 2, 3];

const stall = startingStall();
const home: BranchState = { lots: 1, facilities: { kitchen: 1, dining: 1 }, chefs: 1, waiters: 0, homeKitchen: true };
const eatery: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 4, tools: 1, interior: 1 }, chefs: 2, waiters: 1 };
const inherited: BranchState = { lots: 1, facilities: { kitchen: 2, dining: 3, interior: 1 }, chefs: 1, waiters: 1, reviews: INHERITED_REVIEWS };

/** Tuning (§7.1 starting-modes table). Loans are interest-free, repaid over 20 weeks. */
export const START_MODES: readonly StartMode[] = [
  {
    id: "rumahan",
    difficulty: "accessible",
    withDebt: { cash: 4_000_000, stall: home, loan: { balance: 5_000_000, installment: 250_000, delaysLeft: 2 } },
    noDebt: { cash: 1_500_000, stall: home, loan: null },
  },
  {
    id: "warung",
    difficulty: "recommended",
    withDebt: { cash: 10_500_000, stall, loan: { balance: 12_000_000, installment: 600_000, delaysLeft: 2 } },
    noDebt: { cash: 2_000_000, stall, loan: null },
  },
  {
    id: "rumahMakan",
    difficulty: "hard",
    withDebt: { cash: 15_000_000, stall: eatery, loan: { balance: 30_000_000, installment: 1_500_000, delaysLeft: 2 } },
    noDebt: { cash: 3_000_000, stall: eatery, loan: null },
  },
  {
    id: "warisan",
    difficulty: "story",
    withDebt: { cash: 16_000_000, stall: inherited, loan: { balance: 8_000_000, installment: 400_000, delaysLeft: 2 } },
    noDebt: { cash: 8_000_000, stall: inherited, loan: null },
  },
];

export const DEFAULT_START: StartModeId = "warung";

export function startMode(id: StartModeId): StartMode {
  return START_MODES.find((m) => m.id === id) ?? (START_MODES[1] as StartMode);
}

/** The setup a mode starts with, with or without the family loan. */
export function startSetup(id: StartModeId, debt: boolean): StartSetup {
  const m = startMode(id);
  return debt ? m.withDebt : m.noDebt;
}

/**
 * Sets up a new game's business. Only before first play (no profile yet): an existing
 * warung is never replaced.
 */
export function applyStart(s: GameState, id: StartModeId, debt: boolean): GameState {
  if (s.profile !== null) return s;
  const setup = startSetup(id, debt);
  return { ...s, money: setup.cash, loan: setup.loan, branches: { [START_BRANCH]: setup.stall }, activeBranch: START_BRANCH };
}
