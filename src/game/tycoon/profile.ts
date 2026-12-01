/**
 * The player's profile: their warung's name and their gender (which picks the
 * honorific: Pak Juragan / Bu Juragan). Chosen on first play by every player,
 * guest or signed in. Pure validation only; state.ts applies it.
 */

export type Gender = "pria" | "wanita";

export interface Profile {
  readonly name: string;
  readonly gender: Gender;
}

export const NAME_MIN = 2;
export const NAME_MAX = 24;

export type NameError = "nameShort" | "nameLong";

/**
 * Tidy a typed name: drop control characters and angle brackets, collapse runs
 * of spaces, trim. Length is counted in characters (emoji count as one).
 */
export function cleanName(raw: string): string {
  // whitespace (tabs, newlines) becomes a single space first, so words never run together
  const spaced = raw.replace(/\s+/g, " ");
  const kept = [...spaced].filter((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code >= 0x20 && code !== 0x7f && ch !== "<" && ch !== ">";
  });
  return kept.join("").replace(/ {2,}/g, " ").trim();
}

export function checkName(raw: string): { ok: true; name: string } | { ok: false; error: NameError } {
  const name = cleanName(raw);
  const len = [...name].length;
  if (len < NAME_MIN) return { ok: false, error: "nameShort" };
  if (len > NAME_MAX) return { ok: false, error: "nameLong" };
  return { ok: true, name };
}

export function isGender(v: unknown): v is Gender {
  return v === "pria" || v === "wanita";
}

/** Parse a saved profile, or null if it's missing or malformed. */
export function parseProfile(raw: unknown): Profile | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as { name?: unknown; gender?: unknown };
  if (typeof r.name !== "string" || !isGender(r.gender)) return null;
  const checked = checkName(r.name);
  return checked.ok ? { name: checked.name, gender: r.gender } : null;
}
