/**
 * Prints the economy harness (design/gdd/gameplay-loop.md §12.10) for a fresh save.
 * Run: npm run sim:economy -- [days]
 */
import { bestPayback, buyCheapest, grossModel, netModel, runHarness, type DayModel, type Strategy } from "@game/tycoon/harness";
import { initialState } from "@game/tycoon/state";

const days = Number(process.argv[2] ?? 60);
const checkpoints = [1, 2, 3, 5, 7, 10, 14, 21, 30, 45, 60, 90, 120].filter((d) => d <= days);
const rp = (n: number): string => `${n < 0 ? "-" : ""}Rp${Math.round(Math.abs(n)).toLocaleString("id-ID")}`;

const models: [string, DayModel][] = [
  ["gross (before T1b)", grossModel],
  ["net (T1b running costs)", netModel],
];
const strategies: [string, Strategy][] = [
  ["2 rush everything", buyCheapest],
  ["6 one-branch optimiser", bestPayback(10)],
];

for (const [modelName, model] of models) {
  for (const [name, strategy] of strategies) {
    console.log(`\n== ${name} · ${modelName} ==`);
    console.log(["day", "cash", "debt", "gross/day", "kept/day", "margin", "branches", "rep"].join("\t"));
    const run = runHarness(initialState(0), strategy, days, model);
    for (const d of run.filter((x) => checkpoints.includes(x.day))) {
      const margin = d.gross > 0 ? `${Math.round((d.kept / d.gross) * 100)}%` : "-";
      console.log([d.day, rp(d.cash), rp(d.debt), rp(d.gross), rp(d.kept), margin, d.branches, d.repLevel].join("\t"));
    }
  }
}
