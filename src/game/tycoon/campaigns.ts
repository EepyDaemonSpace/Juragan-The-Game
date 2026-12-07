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
    cost: 150_000,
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

// ------------------------------------------------------------ campaign state

/** Active campaign instance (running or scheduled). */
export interface ActiveCampaign {
  readonly campaignId: CampaignType;
  readonly branchId: string;
  /** Day started. */
  readonly startDay: number;
  /** Days remaining. */
  readonly remainingDays: number;
  /** Total cost incurred so far. */
  readonly totalCost: number;
  /** Is campaign viral (promo medsos special effect)? */
  readonly viral?: boolean;
}

/**
 * Calculate expected guests for a campaign (§3.6 capacity warning).
 *
 * expectedExtraGuests = baseArrivals × duration × (effectTraffic - 1)
 *
 * Returns forecast range with capacity warning if exceeds serving capacity.
 */
export function calculateCampaignForecast(
  baseArrivalsPerMin: number,
  campaign: CampaignDef,
  maxServingRate: number, // guests per minute
): {
  readonly minGuests: number;
  readonly maxGuests: number;
  readonly extraGuests: number;
  readonly capacityWarning: boolean;
  readonly cost: number;
} {
  // Daily operating minutes (20 hours open)
  const dailyMinutes = 20 * 60;

  // Traffic multiplier minus 1 (net extra)
  const extraTraffic = campaign.effect.traffic - 1;
  if (extraTraffic <= 0) {
    return { minGuests: 0, maxGuests: 0, extraGuests: 0, capacityWarning: false, cost: campaign.cost };
  }

  // Expected guests over campaign duration
  const expectedPerDay = baseArrivalsPerMin * dailyMinutes * extraTraffic;
  const expectedTotal = expectedPerDay * campaign.duration;

  // Capacity warning if forecast exceeds what can be served
  const dailyCapacity = maxServingRate * dailyMinutes;
  const capacityWarning = expectedPerDay > dailyCapacity;

  return {
    minGuests: Math.round(expectedTotal * 0.8), // 80% of expected
    maxGuests: Math.round(expectedTotal * 1.2), // 120% of expected (viral potential)
    extraGuests: Math.round(expectedTotal), // Expected guests for display
    capacityWarning,
    cost: campaign.cost,
  };
}

/**
 * Check if a campaign can be applied (has remaining days and hasn't ended).
 */
export function isActive(campaign: ActiveCampaign, currentDay: number): boolean {
  return campaign.startDay + campaign.remainingDays > currentDay;
}

/**
 * Apply campaign effects to modifiers.
 */
export function applyCampaignEffects(
  baseModifiers: Record<string, number>,
  campaign: ActiveCampaign,
  currentDay: number,
): Record<string, number> {
  if (!isActive(campaign, currentDay)) return baseModifiers;

  const def = CAMPAIGNS[campaign.campaignId];
  const modifiers = { ...baseModifiers };

  // Apply traffic multiplier
  if (def.effect.traffic !== 1) {
    modifiers.arrivals = (modifiers.arrivals || 1) * def.effect.traffic;
  }

  // Apply visibility boost
  if (def.effect.visibility) {
    modifiers.visibility = (modifiers.visibility || 0) + def.effect.visibility;
  }

  // Apply guest share multipliers
  if (def.effect.guestShare) {
    for (const [type, mult] of Object.entries(def.effect.guestShare)) {
      modifiers[`guestShare_${type}`] = (modifiers[`guestShare_${type}`] || 1) * mult;
    }
  }

  // Apply viral boost for promo medsos
  if (campaign.campaignId === "promo_medsos" && campaign.viral) {
    modifiers.arrivals = (modifiers.arrivals || 1) * 2;
  }

  // Apply price multiplier
  if (def.effect.priceMult) {
    modifiers.priceMult = (modifiers.priceMult || 1) * def.effect.priceMult;
  }

  return modifiers;
}

// ------------------------------------------------------------ forecast and warning

/**
 * Forecast a campaign's results (§7.4).
 */
export interface CampaignForecast {
  readonly campaignId: CampaignType;
  readonly extraGuests: number;
  readonly cost: number;
  readonly capacityWarning: boolean;
}

/**
 * Generate campaign forecast (shown before launch, §7.4).
 */
export function forecastCampaign(
  campaignId: CampaignType,
  baseArrivalsPerMin: number,
  maxServingRate: number,
): CampaignForecast {
  const campaign = CAMPAIGNS[campaignId];
  const forecast = calculateCampaignForecast(
    baseArrivalsPerMin,
    campaign,
    maxServingRate,
  );

  return {
    campaignId,
    extraGuests: forecast.maxGuests, // Use max for display (includes viral potential)
    cost: forecast.cost,
    capacityWarning: forecast.capacityWarning,
  };
}
