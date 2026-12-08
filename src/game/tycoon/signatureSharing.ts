/**
 * Signature sharing system: export and import BranchLook designs via share codes.
 * Complete the 90%-built signature feature with share/import functionality.
 */

import type { BranchLook, Signature } from "./designCatalog";
import type { ActionResult, GameState } from "./state";
import { fail } from "./state";

/** Maximum signatures a player can save. */
export const MAX_SIGNATURES = 20;

/**
 * Encode a BranchLook into a shareable base64 string.
 * Format: base64(JSON.stringify(look))
 */
export function encodeShareCode(look: BranchLook): string {
  try {
    const json = JSON.stringify(look);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    // Browser-safe UTF-8 → URL-safe base64 encoding
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  } catch (e) {
    console.error("[signature] encode failed:", e);
    return "";
  }
}

/**
 * Decode a share code back into a BranchLook.
 * Returns null if the code is invalid.
 */
export function decodeShareCode(code: string): BranchLook | null {
  try {
    // Restore URL-safe base64 to standard base64
    let base64 = code.replace(/-/g, "+").replace(/_/g, "/");
    // Add padding if needed
    while (base64.length % 4) base64 += "=";

    const bin = atob(base64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const look = JSON.parse(json) as BranchLook;

    // Basic validation: must be an object with expected structure
    if (typeof look !== "object" || look === null) return null;

    return look;
  } catch (e) {
    console.error("[signature] decode failed:", e);
    return null;
  }
}

/**
 * Save a signature to the player's library.
 */
export function saveSignature(s: GameState, name: string, look: BranchLook): ActionResult {
  if (name.trim().length === 0) return fail("nameShort");
  if (name.length > 50) return fail("nameLong");
  if (s.signatures.length >= MAX_SIGNATURES) return fail("maxLevel");

  const code = encodeShareCode(look);
  if (!code) return fail("noItem"); // encoding failed

  const signature: Signature = {
    name: name.trim(),
    code,
    look,
    createdAt: Date.now(),
  };

  return {
    ok: true,
    state: { ...s, signatures: [...s.signatures, signature] },
  };
}

/**
 * Delete a saved signature by index.
 */
export function deleteSignature(s: GameState, index: number): ActionResult {
  if (index < 0 || index >= s.signatures.length) return fail("noItem");

  const signatures = [...s.signatures];
  signatures.splice(index, 1);

  return {
    ok: true,
    state: { ...s, signatures },
  };
}

/**
 * Import a signature from a share code (doesn't save it yet, just returns the look).
 */
export function importSignature(code: string): { ok: true; look: BranchLook } | { ok: false; reason: string } {
  const look = decodeShareCode(code);
  if (!look) return { ok: false, reason: "invalid_code" };

  return { ok: true, look };
}
