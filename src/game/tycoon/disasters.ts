/**
 * Disaster event system.
 *
 * Disasters are negative events that can be triggered by poor gameplay decisions:
 * - Health Inspection: Triggered when restroom or kitchen facilities are neglected
 * - Staff Burnout: Triggered when staff are overworked
 * - Market Competition: Triggered when branch earnings exceed local average
 *
 * Disasters have consequences (satisfaction drop, speed reduction, arrivals loss)
 * and recovery costs/time. This creates meaningful decisions and risk/reward tension.
 *
 * Design: GDD § Failure States & Recovery (MASTER_GAME_DESIGN_DOCUMENT.md)
 */

import type { BranchId } from "./data";
import type { BranchState } from "./economy";

/**
 * Disaster type enumeration.
 */
export enum DisasterType {
  HEALTH_INSPECTION = "health_inspection",
  STAFF_BURNOUT = "staff_burnout",
  MARKET_COMPETITION = "market_competition",
}

/**
 * A single disaster event affecting a branch.
 */
export interface DisasterEvent {
  readonly type: DisasterType;
  readonly branchId: BranchId;
  readonly triggeredAt: number;
  readonly endsAt: number;
  readonly satisfactionLoss?: number;
  readonly priceMultiplier?: number;
  readonly arrivalReduction?: number;
}

/**
 * Disaster configuration loaded from difficulty-curve.yaml.
 * See design/difficulty-curve.yaml for tunable values.
 */
export interface DisasterConfig {
  readonly healthInspection: {
    readonly trigger_on_facility_lv: number; // trigger if any facility below this
    readonly satisfaction_loss: number; // -30 satisfaction
    readonly recovery_cost_rupiah: number; // 50K to fix
    readonly recovery_time_days: number; // 3 days if not fixed
  };
  readonly staffBurnout: {
    readonly trigger_rate: number; // "5% per 10 staff per session" = 0.05 / 10
    readonly duration_minutes: number; // 30 min effect
    readonly cooking_speed_reduction: number; // 0.20 = -20%
  };
  readonly marketCompetition: {
    readonly trigger_rate: number; // "30% if earnings in top 20%" = 0.3
    readonly duration_days: number; // 7 days
    readonly arrivals_reduction: number; // 0.15 = -15%
  };
}

/**
 * Default disaster config (matches MASTER_GDD tuning).
 * Override via difficulty-curve.yaml.
 */
export const DEFAULT_DISASTER_CONFIG: DisasterConfig = {
  healthInspection: {
    trigger_on_facility_lv: 2,
    satisfaction_loss: 30,
    recovery_cost_rupiah: 50_000,
    recovery_time_days: 3,
  },
  staffBurnout: {
    trigger_rate: 0.05 / 10,
    duration_minutes: 30,
    cooking_speed_reduction: 0.2,
  },
  marketCompetition: {
    trigger_rate: 0.3,
    duration_days: 7,
    arrivals_reduction: 0.15,
  },
};

/**
 * Check if a health inspection should trigger.
 *
 * Trigger condition: Any facility below threshold (default: Lv2)
 * This encourages players to maintain baseline facility levels.
 *
 * @param branch BranchState
 * @param config DisasterConfig
 * @returns DisasterEvent if should trigger, null otherwise
 */
export function checkHealthInspection(
  branch: BranchState,
  branchId: BranchId,
  config: DisasterConfig = DEFAULT_DISASTER_CONFIG
): DisasterEvent | null {
  const { trigger_on_facility_lv, satisfaction_loss, recovery_time_days } = config.healthInspection;

  // Check if any critical facility is below threshold
  const restroom = branch.facilities.restroom ?? 0;
  const kitchen = branch.facilities.kitchen ?? 0;

  if (restroom < trigger_on_facility_lv && kitchen < trigger_on_facility_lv) {
    const now = Date.now();
    return {
      type: DisasterType.HEALTH_INSPECTION,
      branchId,
      triggeredAt: now,
      endsAt: now + recovery_time_days * 24 * 60 * 60 * 1000,
      satisfactionLoss: satisfaction_loss,
    };
  }

  return null;
}

/**
 * Check if staff burnout should trigger.
 *
 * Trigger condition: Random chance based on total staff count
 * This penalizes players who over-hire without upgrading facilities.
 *
 * @param branch BranchState
 * @param config DisasterConfig
 * @returns DisasterEvent if should trigger, null otherwise
 */
export function checkStaffBurnout(
  branch: BranchState,
  branchId: BranchId,
  config: DisasterConfig = DEFAULT_DISASTER_CONFIG
): DisasterEvent | null {
  const { trigger_rate, duration_minutes, cooking_speed_reduction } = config.staffBurnout;

  const totalStaff = branch.chefs + branch.waiters;
  const triggerChance = trigger_rate * totalStaff;

  if (Math.random() < triggerChance) {
    const now = Date.now();
    return {
      type: DisasterType.STAFF_BURNOUT,
      branchId,
      triggeredAt: now,
      endsAt: now + duration_minutes * 60 * 1000,
      priceMultiplier: 1.0 - cooking_speed_reduction,
    };
  }

  return null;
}

/**
 * Check if market competition should trigger.
 *
 * Trigger condition: Random chance if branch earnings exceed city average
 * This creates dynamic economy pressure and forces strategic decisions.
 *
 * @param branch BranchState
 * @param weeklyEarnings Total earnings this week
 * @param cityAverageEarnings Average earnings for branches in this city
 * @param config DisasterConfig
 * @returns DisasterEvent if should trigger, null otherwise
 */
export function checkMarketCompetition(
  _branch: BranchState,
  branchId: BranchId,
  weeklyEarnings: number,
  cityAverageEarnings: number,
  config: DisasterConfig = DEFAULT_DISASTER_CONFIG
): DisasterEvent | null {
  const { trigger_rate, duration_days, arrivals_reduction } = config.marketCompetition;

  // Only trigger if player is outearning the average (top 20%)
  if (weeklyEarnings > cityAverageEarnings * 1.2 && Math.random() < trigger_rate) {
    const now = Date.now();
    return {
      type: DisasterType.MARKET_COMPETITION,
      branchId,
      triggeredAt: now,
      endsAt: now + duration_days * 24 * 60 * 60 * 1000,
      arrivalReduction: arrivals_reduction,
    };
  }

  return null;
}

/**
 * Run all disaster checks for a branch.
 * Call once per session or once per minute in-game.
 *
 * @param branch BranchState
 * @param weeklyEarnings For market competition check
 * @param cityAverageEarnings For market competition check
 * @param config DisasterConfig
 * @returns Array of triggered disaster events (usually 0–1)
 */
export function checkAllDisasters(
  branch: BranchState,
  branchId: BranchId,
  weeklyEarnings: number = 0,
  cityAverageEarnings: number = 1_000_000,
  config: DisasterConfig = DEFAULT_DISASTER_CONFIG
): DisasterEvent[] {
  const events: DisasterEvent[] = [];

  const health = checkHealthInspection(branch, branchId, config);
  if (health) events.push(health);

  const burnout = checkStaffBurnout(branch, branchId, config);
  if (burnout) events.push(burnout);

  const competition = checkMarketCompetition(branch, branchId, weeklyEarnings, cityAverageEarnings, config);
  if (competition) events.push(competition);

  return events;
}

/**
 * Calculate the effect of a disaster on a branch.
 * Returns a multiplier or penalty to apply to relevant metrics.
 *
 * @param disaster DisasterEvent
 * @param config DisasterConfig
 * @returns Object with effect multipliers
 */
export function getDisasterEffect(
  disaster: DisasterEvent,
  config: DisasterConfig = DEFAULT_DISASTER_CONFIG
): {
  readonly satisfactionMultiplier: number;
  readonly cookSpeedMultiplier: number;
  readonly arrivalsMultiplier: number;
} {
  switch (disaster.type) {
    case DisasterType.HEALTH_INSPECTION:
      // Satisfaction drops, arrivals drop, but cooking unaffected
      return {
        satisfactionMultiplier: 1 - config.healthInspection.satisfaction_loss / 100,
        cookSpeedMultiplier: 1,
        arrivalsMultiplier: 0.5, // 50% reduction while inspection active
      };

    case DisasterType.STAFF_BURNOUT:
      // Cooking slows down
      return {
        satisfactionMultiplier: 1,
        cookSpeedMultiplier: 1 - config.staffBurnout.cooking_speed_reduction,
        arrivalsMultiplier: 1,
      };

    case DisasterType.MARKET_COMPETITION:
      // Arrivals drop (rival warung diverts customers)
      return {
        satisfactionMultiplier: 1,
        cookSpeedMultiplier: 1,
        arrivalsMultiplier: 1 - config.marketCompetition.arrivals_reduction,
      };

    default:
      return { satisfactionMultiplier: 1, cookSpeedMultiplier: 1, arrivalsMultiplier: 1 };
  }
}

/**
 * Check if a disaster is currently active (between triggeredAt and endsAt).
 *
 * @param disaster DisasterEvent
 * @param now Current timestamp (ms)
 * @returns true if active, false if expired
 */
export function isDisasterActive(disaster: DisasterEvent, now: number = Date.now()): boolean {
  return now < disaster.endsAt;
}

/**
 * Get human-readable label for a disaster type.
 * Localize via i18n (see src/i18n/tycoon.ts).
 *
 * @param type DisasterType
 * @returns Localization key
 */
export function disasterTypeLabel(type: DisasterType): string {
  switch (type) {
    case DisasterType.HEALTH_INSPECTION:
      return "disaster.healthInspection";
    case DisasterType.STAFF_BURNOUT:
      return "disaster.staffBurnout";
    case DisasterType.MARKET_COMPETITION:
      return "disaster.marketCompetition";
    default:
      return "disaster.unknown";
  }
}

/**
 * Get human-readable description of disaster consequences.
 *
 * @param type DisasterType
 * @param config DisasterConfig
 * @returns Description string
 */
export function disasterDescription(type: DisasterType, config: DisasterConfig = DEFAULT_DISASTER_CONFIG): string {
  switch (type) {
    case DisasterType.HEALTH_INSPECTION:
      return `Satisfaction −${config.healthInspection.satisfaction_loss}, Arrivals −50%. Pay Rp${config.healthInspection.recovery_cost_rupiah.toLocaleString()} to fix now, or wait ${config.healthInspection.recovery_time_days} days.`;
    case DisasterType.STAFF_BURNOUT:
      return `Cooking speed −${Math.round(config.staffBurnout.cooking_speed_reduction * 100)}% for ${config.staffBurnout.duration_minutes} minutes. Hire relief staff or rest the branch.`;
    case DisasterType.MARKET_COMPETITION:
      return `Rival warung opened nearby. Arrivals −${Math.round(config.marketCompetition.arrivals_reduction * 100)}% for ${config.marketCompetition.duration_days} days. Compete on quality or price.`;
    default:
      return "Unknown disaster.";
  }
}
