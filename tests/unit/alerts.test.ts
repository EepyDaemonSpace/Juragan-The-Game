import { describe, expect, it } from "vitest";
import { AlertQueue, MAX_WAITING, alertText } from "../../src/ui/alerts";

describe("one alert queue (GDD §3.7 U6)", () => {
  it("shows one toast at a time and the next when it goes", () => {
    const q = new AlertQueue();
    expect(q.push("Dapur ditingkatkan", "good")).toBe("show");
    expect(q.push("Pelayan direkrut", "good")).toBe("waiting");
    expect(q.current?.text).toBe("Dapur ditingkatkan");
    expect(q.done()?.text).toBe("Pelayan direkrut");
    expect(q.done()).toBeNull();
  });

  it("merges a repeat into the toast on screen or the one waiting, as ×N", () => {
    const q = new AlertQueue();
    q.push("Uang tidak cukup", "error");
    expect(q.push("Uang tidak cukup", "error")).toBe("merged");
    expect(q.current && alertText(q.current)).toBe("Uang tidak cukup ×2");
    q.push("Lahan dibeli", "good");
    q.push("Lahan dibeli", "good");
    expect(q.backlog).toBe(1);
    const next = q.done();
    expect(next && alertText(next)).toBe("Lahan dibeli ×2");
  });

  it("puts problems ahead of good news, and drops the oldest news when too many wait", () => {
    const q = new AlertQueue();
    q.push("a", "good");
    q.push("b", "good");
    q.push("c", "info");
    q.push("d", "info");
    q.push("rugi", "error");
    expect(q.backlog).toBe(MAX_WAITING);
    expect(q.done()?.text).toBe("rugi");
    expect(q.done()?.text).toBe("c");
  });
});
