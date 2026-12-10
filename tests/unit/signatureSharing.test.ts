import { describe, expect, it } from "vitest";
import { decodeShareCode, deleteSignature, encodeShareCode, importSignature, saveSignature } from "../../src/game/tycoon/signatureSharing";
import { initialState } from "../../src/game/tycoon/state";
import type { BranchLook, FinishId } from "../../src/game/tycoon/designCatalog";

describe("signature sharing", () => {
  const testLook: BranchLook = {
    floors: { kitchen: "kitchen_tile", dining: "kayu" },
    walls: { kitchen: "krem", dining: "mint" },
    furniture: { dining: "warung" },
    finish: "steel",
    decor: [],
  };

  it("encodes and decodes a look", () => {
    const code = encodeShareCode(testLook);
    expect(code).toBeTruthy();
    expect(code.length).toBeGreaterThan(0);

    const decoded = decodeShareCode(code);
    expect(decoded).toEqual(testLook);
  });

  it("handles UTF-8 characters safely in encode/decode", () => {
    const utf8Look: BranchLook = { ...testLook, finish: "baja✨" as unknown as FinishId };
    const code = encodeShareCode(utf8Look);
    expect(code).toBeTruthy();
    expect(decodeShareCode(code)).toEqual(utf8Look);
  });

  it("returns null for invalid codes", () => {
    expect(decodeShareCode("invalid")).toBeNull();
    expect(decodeShareCode("")).toBeNull();
    expect(decodeShareCode("!!!")).toBeNull();
  });

  it("saves a signature", () => {
    const s = initialState(0);
    const r = saveSignature(s, "My Style", testLook);
    expect(r.ok).toBe(true);
    if (!r.ok) return;

    expect(r.state.signatures).toHaveLength(1);
    expect(r.state.signatures[0]?.name).toBe("My Style");
    expect(r.state.signatures[0]?.look).toEqual(testLook);
  });

  it("rejects empty names", () => {
    const s = initialState(0);
    expect(saveSignature(s, "", testLook).ok).toBe(false);
    expect(saveSignature(s, "   ", testLook).ok).toBe(false);
  });

  it("rejects names over 50 chars", () => {
    const s = initialState(0);
    const longName = "a".repeat(51);
    expect(saveSignature(s, longName, testLook).ok).toBe(false);
  });

  it("deletes a signature by index", () => {
    let s = initialState(0);
    const r1 = saveSignature(s, "Style 1", testLook);
    if (!r1.ok) throw new Error("save failed");
    s = r1.state;

    const r2 = saveSignature(s, "Style 2", testLook);
    if (!r2.ok) throw new Error("save failed");
    s = r2.state;

    expect(s.signatures).toHaveLength(2);

    const r3 = deleteSignature(s, 0);
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;

    expect(r3.state.signatures).toHaveLength(1);
    expect(r3.state.signatures[0]?.name).toBe("Style 2");
  });

  it("imports a signature from a code", () => {
    const code = encodeShareCode(testLook);
    const result = importSignature(code);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.look).toEqual(testLook);
  });

  it("rejects invalid import codes", () => {
    const result = importSignature("invalid");
    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.reason).toBe("invalid_code");
  });
});
