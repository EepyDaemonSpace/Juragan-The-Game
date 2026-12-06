import { beforeEach, describe, expect, it, vi } from "vitest";
import { initialState } from "@game/tycoon/state";

const local = { ...initialState(1_000), money: 111, lastOnlineAt: 1_000 };
let cloud: { state: unknown; playedAt: number } | null | "hang" = null;

vi.mock("@game/tycoon/save", async (orig) => ({
  ...(await orig<typeof import("@game/tycoon/save")>()),
  loadTycoon: vi.fn(async () => local),
  writeTycoon: vi.fn(async () => true),
}));
vi.mock("@sb/tycoonCloud", () => ({
  pullTycoonCloud: vi.fn(() => (cloud === "hang" ? new Promise(() => {}) : Promise.resolve(cloud))),
  pushTycoonCloud: vi.fn(async () => true),
  account: () => null,
}));
vi.mock("@sb/leaderboards", () => ({ syncLeaderboards: vi.fn(async () => {}) }));

const { CLOUD_TIMEOUT_MS, hydrateLocal, syncCloud, useTycoon } = await import("@state/tycoon-store");
const { on } = await import("../../src/ui/bus");

describe("startup never waits on the cloud (A2-001)", () => {
  beforeEach(() => {
    cloud = null;
    vi.useRealTimers();
  });

  it("loads this device's save without touching the network", async () => {
    cloud = "hang";
    await hydrateLocal();
    expect(useTycoon.getState().game.money).toBe(111);
  });

  it("a sign-in that hangs gives up after the timeout and leaves the game alone", async () => {
    vi.useFakeTimers();
    await hydrateLocal();
    const done = syncCloud(() => new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(CLOUD_TIMEOUT_MS + 1);
    await done;
    expect(useTycoon.getState().game.money).toBe(111);
  });

  it("a newer online save replaces this session's state, with a notice", async () => {
    await hydrateLocal();
    cloud = { state: { ...initialState(0), money: 999 }, playedAt: 5_000 };
    let noticed = false;
    const off = on("cloud-loaded", () => {
      noticed = true;
    });
    await syncCloud(async () => {});
    off();
    expect(useTycoon.getState().game.money).toBe(999);
    expect(noticed).toBe(true);
  });

  it("an older online save is ignored", async () => {
    await hydrateLocal();
    cloud = { state: { ...initialState(0), money: 5 }, playedAt: 500 };
    await syncCloud(async () => {});
    expect(useTycoon.getState().game.money).toBe(111);
  });
});
