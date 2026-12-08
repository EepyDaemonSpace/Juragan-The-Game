/**
 * Marketing campaigns (gameplay-loop.md §7.4).
 * T2 MVP: two campaigns (spanduk, promo medsos) with forecast and capacity warning.
 */

import type { GuestTypeId } from "./guests";

// ------------------------------------------------------------ campaign types

/** Campaign types (§7.4 table). */
export type CampaignType =
  | "spanduk" // Banner, flyers
  | "promo_medsos" // Social media post
  | "promo_pembukaan" // Opening promo / discount day
  | "kartu_loyalitas" // Loyalty card
  | "influencer" // Mbak Rina
  | "kerja_sama" // Office/campus partnership
  | "booth_acara" // Event booth
  | "aplikasi_antar"; // Delivery-app promo

/** Campaign definition (§7.4 table). */
export interface CampaignDef {
  readonly id: CampaignType;
  readonly name: string;
  readonly cost: number; // Base cost (Jakarta)
  readonly duration: number; // Days
  readonly effect: CampaignEffect;
  readonly targetGuestType?: GuestTypeId; // If target-specific
  readonly unlockEra: number;
  readonly description: string;
}

/** Campaign effect (§7.4). */
export interface CampaignEffect {
  /** Traffic multiplier (1.0 = neutral). */
  readonly traffic?: number;
  /** Guest type share multiplier (optional). */
  readonly guestShare?: Partial<Record<GuestTypeId, number>>;
  /** Visibility boost (for appeal calculation). */
  readonly visibility?: number;
  /** Price change multiplier (optional, negative = discount). */
  readonly priceMult?: number;
  /** Extra satisfaction boost for regulars (optional). */
  readonly satisfaction?: number;
}

/**
 * T2 MVP campaign definitions (§7.4 table).
 * Spanduk: visibility +, traffic +15%, students/ojek ×1.3
 * Promo medsos: traffic +25%, student/Kekinian fans
 */
export const CAMPAIGNS: Readonly<Record<CampaignType, CampaignDef>> = {
  spanduk: {
    id: "spanduk",
    name: "Spanduk & Brosur",
    cost: 150_000, // a day, while paid
    duration: 1,
    effect: {
      traffic: 1.15,
      visibility: 0.1, // +10% visibility
      guestShare: {
        student: 1.3,
        ojek: 1.3,
      },
    },
    unlockEra: 1,
    description: "Visibility boost, traffic +15%, students and ojek ×1.3 share",
  },
  promo_medsos: {
    id: "promo_medsos",
    name: "Promo Medsos",
    cost: 300_000,
    duration: 2,
    effect: {
      traffic: 1.25,
      visibility: 0.15,
      guestShare: {
        student: 1.25,
      },
    },
    unlockEra: 1,
    description: "Traffic +25%, students and Kekinian fans; 5% viral chance (×2)",
  },
  promo_pembukaan: {
    id: "promo_pembukaan",
    name: "Promo Pembukaan / Hari Diskon",
    cost: 0,
    duration: 1,
    effect: {
      priceMult: 0.85, // -15%
      traffic: 1.0,
      satisfaction: 35, // +35 first-visit conversion
    },
    unlockEra: 1,
    description: "Prices -15%, first-visit +35%, regulars +1 heart",
  },
  kartu_loyalitas: {
    id: "kartu_loyalitas",
    name: "Kartu Loyalitas",
    cost: 200_000,
    duration: 0, // ongoing
    effect: {
      traffic: 0.95, // slightly less, but repeat visits
      visibility: 0.05,
    },
    unlockEra: 2,
    description: "Setup Rp200k; 5% off stamped visits; repeat visits +",
  },
  influencer: {
    id: "influencer",
    name: "Influencer (Mbak Rina)",
    cost: 2_000_000,
    duration: 1,
    effect: {
      traffic: 1.4, // +40% for 3 days
      visibility: 0.3,
    },
    unlockEra: 2,
    description: "Critic-like visit: satisfaction ≥85 → +0.4 rating; <60 → -0.3",
  },
  kerja_sama: {
    id: "kerja_sama",
    name: "Kerja Sama Kantor / Kampus",
    cost: 0,
    duration: 5,
    effect: {
      traffic: 1.0,
    },
    unlockEra: 2,
    description: "No fee; commit to N boxes/day; predictable bulk demand",
  },
  booth_acara: {
    id: "booth_acara",
    name: "Booth Acara",
    cost: 1_000_000,
    duration: 1,
    effect: {
      traffic: 2.0, // big burst
    },
    unlockEra: 3,
    description: "Rp1M + staff; big burst at festival",
  },
  aplikasi_antar: {
    id: "aplikasi_antar",
    name: "Aplikasi Antar",
    cost: 0,
    duration: 0, // ongoing
    effect: {
      traffic: 1.0,
    },
    unlockEra: 3,
    description: "20% commission; opens delivery type; reach +",
  },
};

// ------------------------------------------------------------ running a campaign (T2 phase 5)

/** The Era 1 campaigns T2 offers (§13 T2: spanduk and promo medsos). */
export const T2_CAMPAIGNS = ["spanduk", "promo_medsos"] as const;
export type T2Campaign = (typeof T2_CAMPAIGNS)[number];

/** §7.4 rules. */
export const CAMPAIGN_RULES = {
  /** A campaign repeated within this many days of the last one ending works at `repeatStrength`. */
  repeatWindowDays: 3,
  repeatStrength: 0.5,
  /** Promo medsos: chance its first day goes viral, and how much the boost grows that day. */
  viralChance: 0.05,
  viralMult: 2,
} as const;

/** A campaign running at a branch. Days are game days, `endDay` included. */
export interface RunningCampaign {
  readonly id: T2Campaign;
  readonly startDay: number;
  readonly endDay: number;
  /** 1, or `repeatStrength` when it repeats too soon. */
  readonly strength: number;
  /** The day it went viral (promo medsos), if it did. */
  readonly viralDay?: number;
  readonly cost: number;
  /** Guests attributed to it so far, and what they contributed (sales − ingredients). */
  readonly extraGuests: number;
  readonly contribution: number;
}

/** A finished campaign's result (§7.4 report: its return includes its cost). */
export interface CampaignReport {
  readonly id: T2Campaign;
  readonly endDay: number;
  readonly cost: number;
  readonly extraGuests: number;
  readonly contribution: number;
}

/** What a campaign costs at a location: costs scale with its rent band (§7.4, §7.5). */
export function campaignCost(id: T2Campaign, locationMult: number): number {
  return Math.round(CAMPAIGNS[id].cost * locationMult);
}

/** The arrivals multiplier a campaign gives on `day`: 1 outside its days. */
export function campaignBoost(c: RunningCampaign | undefined, day: number): number {
  if (!c || day < c.startDay || day > c.endDay) return 1;
  const extra = ((CAMPAIGNS[c.id].effect.traffic ?? 1) - 1) * c.strength;
  return 1 + extra * (day === c.viralDay ? CAMPAIGN_RULES.viralMult : 1);
}

/** 0.5 if the same campaign ended within the repeat window before `startDay`, else 1 (§7.4). */
export function campaignStrength(id: T2Campaign, startDay: number, last: CampaignReport | undefined): number {
  return id === "promo_medsos" && last?.id === id && startDay - last.endDay <= CAMPAIGN_RULES.repeatWindowDays ? CAMPAIGN_RULES.repeatStrength : 1;
}
