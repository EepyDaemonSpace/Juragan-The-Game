import { lang, type Lang } from "@i18n/tycoon";

// Indonesian: ribu, juta, miliar, triliun with a decimal comma.
const UNITS: Readonly<Record<Lang, readonly [number, string][]>> = {
  id: [
    [1e12, "T"],
    [1e9, "M"],
    [1e6, "jt"],
    [1e3, "rb"],
  ],
  en: [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ],
};

/** Compact rupiah, e.g. 1_250_000 → "Rp 1,25jt" (id) / "Rp 1.25M" (en). */
export function formatMoney(n: number, l: Lang = lang()): string {
  if (!Number.isFinite(n)) return "Rp ∞";
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  for (const [value, unit] of UNITS[l]) {
    if (abs >= value) {
      const scaled = abs / value;
      const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
      let num = trimZeros(scaled.toFixed(digits));
      if (l === "id") num = num.replace(".", ",");
      return `${sign}Rp ${num}${unit}`;
    }
  }
  return `${sign}Rp ${Math.floor(abs)}`;
}

function trimZeros(s: string): string {
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

export function formatHours(h: number, l: Lang = lang()): string {
  const [hr, mn] = l === "id" ? ["j", "m"] : ["h", "m"];
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}${mn}`;
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  return mins > 0 ? `${whole}${hr} ${mins}${mn}` : `${whole}${hr}`;
}
