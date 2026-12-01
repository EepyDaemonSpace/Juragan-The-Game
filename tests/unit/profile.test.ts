import { describe, expect, it } from "vitest";
import { checkName, cleanName, parseProfile } from "../../src/game/tycoon/profile";
import { initialState, setProfile } from "../../src/game/tycoon/state";
import { parseState } from "../../src/game/tycoon/save";

describe("warung profile", () => {
  it("tidies names: trims, collapses spaces, drops markup and control characters", () => {
    expect(cleanName("  Warung   <b>Bu</b>\tSari ")).toBe("Warung bBu/b Sari");
    expect(checkName(" Sari ")).toEqual({ ok: true, name: "Sari" });
  });

  it("needs 2 to 24 characters (emoji count as one)", () => {
    expect(checkName("A")).toEqual({ ok: false, error: "nameShort" });
    expect(checkName("x".repeat(25))).toEqual({ ok: false, error: "nameLong" });
    expect(checkName("🍜🍜").ok).toBe(true);
  });

  it("setProfile validates the name and the gender", () => {
    const s = initialState(0);
    expect(setProfile(s, "Warung Pak Budi", "pria")).toMatchObject({ ok: true, state: { profile: { name: "Warung Pak Budi", gender: "pria" } } });
    expect(setProfile(s, "Warung", "other")).toEqual({ ok: false, reason: "noGender" });
    expect(setProfile(s, "", "wanita")).toEqual({ ok: false, reason: "nameShort" });
  });

  it("is saved and loaded, and a broken saved profile means asking again", () => {
    expect(parseState({ profile: { name: "Warung Sari", gender: "wanita" } }, 0).profile).toEqual({ name: "Warung Sari", gender: "wanita" });
    expect(parseState({}, 0).profile).toBeNull();
    expect(parseProfile({ name: "Warung Sari", gender: "x" })).toBeNull();
    expect(parseProfile({ name: 5, gender: "pria" })).toBeNull();
  });
});
