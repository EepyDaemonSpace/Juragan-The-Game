/**
 * Leaderboard and statistics client functions for Juragan.
 * Syncs player progress to global leaderboards and tracks statistics.
 */

import { getSupabase } from "./client";
import type { GameState } from "@game/tycoon/state";
import { repLevel } from "@game/tycoon/progression";

export type BoardType = "lifetime" | "speed" | "weekly";

export interface LeaderboardEntry {
  readonly user_id: string;
  readonly board_type: BoardType;
  readonly score: number;
  readonly display_name: string;
  readonly rank: number | null;
  readonly metadata: Record<string, unknown>;
  readonly updated_at: string;
}

export interface PlayerStatistics {
  readonly user_id: string;
  readonly total_customers_served: number;
  readonly total_tips_collected: number;
  readonly total_time_played_minutes: number;
  readonly best_selling_dish_id: string | null;
  readonly best_selling_dish_count: number;
  readonly busiest_hour: number | null;
  readonly fastest_order_seconds: number | null;
  readonly dishes_mastered: number;
  readonly branches_opened: number;
  readonly updated_at: string;
}

/**
 * Update a player's leaderboard entry for a specific board.
 * Debounced on the client side — call this sparingly (e.g., on save, not every frame).
 */
export async function updateLeaderboard(
  boardType: BoardType,
  score: number,
  displayName: string,
  metadata: Record<string, unknown> = {}
): Promise<{ success: boolean; error?: string }> {
  const supabase = getSupabase();
  if (!supabase) return { success: false, error: "cloud_disabled" };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "not_authenticated" };

  const { error } = await supabase.from("leaderboards").upsert(
    {
      user_id: user.id,
      board_type: boardType,
      score,
      display_name: displayName,
      metadata,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,board_type" }
  );

  if (error) {
    console.error(`[leaderboard] failed to update ${boardType}:`, error);
    return { success: false, error: error.message };
  }

  return { success: true };
}

/**
 * Fetch top N entries for a board, plus the current user's rank.
 */
export async function fetchLeaderboard(
  boardType: BoardType,
  limit = 100
): Promise<{ entries: LeaderboardEntry[]; userEntry: LeaderboardEntry | null }> {
  const supabase = getSupabase();
  if (!supabase) return { entries: [], userEntry: null };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Fetch top N
  const { data: topData, error: topError } = await supabase
    .from("leaderboards")
    .select("*")
    .eq("board_type", boardType)
    .order("score", { ascending: false })
    .limit(limit);

  if (topError) {
    console.error(`[leaderboard] fetch error:`, topError);
    return { entries: [], userEntry: null };
  }

  const entries = (topData ?? []) as LeaderboardEntry[];

  // Fetch user's own entry if authenticated
  let userEntry: LeaderboardEntry | null = null;
  if (user) {
    const { data: userData } = await supabase
      .from("leaderboards")
      .select("*")
      .eq("board_type", boardType)
      .eq("user_id", user.id)
      .maybeSingle();

    userEntry = userData as LeaderboardEntry | null;
  }

  return { entries, userEntry };
}

/**
 * Sync game state to leaderboards (debounced, call on save or milestone).
 */
export async function syncLeaderboards(state: GameState, sessionStartedAt: number): Promise<void> {
  const supabase = getSupabase();
  if (!supabase || !state.profile) return;

  const displayName = state.profile.name;
  const level = repLevel(state.lifetimeEarned);

  // Lifetime board: total reputation (lifetime earned)
  await updateLeaderboard("lifetime", state.lifetimeEarned, displayName, { level });

  // Speed board: minutes to reach level 10 (only record once)
  if (level >= 10) {
    const minutesToLevel10 = Math.floor((Date.now() - sessionStartedAt) / 60_000);
    // Only update if we don't have a speed entry yet or this is faster
    const userId = (await supabase.auth.getUser()).data.user?.id;
    if (!userId) return;

    const { data: existing } = await supabase
      .from("leaderboards")
      .select("score")
      .eq("board_type", "speed")
      .eq("user_id", userId)
      .maybeSingle();

    if (!existing || minutesToLevel10 < existing.score) {
      await updateLeaderboard("speed", minutesToLevel10, displayName, { level });
    }
  }

  // Weekly board: this week's earnings (would need to track weekly delta separately)
  // For now, we'll implement this as a placeholder — real implementation needs weekly tracking
  // await updateLeaderboard("weekly", weeklyEarnings, displayName, { level });
}

/**
 * Update player statistics in the database.
 */
export async function updateStatistics(stats: Partial<PlayerStatistics>): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { error } = await supabase.from("player_statistics").upsert(
    {
      user_id: user.id,
      ...stats,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (error) {
    console.error("[statistics] update failed:", error);
  }
}

/**
 * Fetch current user's statistics.
 */
export async function fetchStatistics(): Promise<PlayerStatistics | null> {
  const supabase = getSupabase();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("player_statistics")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("[statistics] fetch error:", error);
    return null;
  }

  return data as PlayerStatistics | null;
}

/**
 * Reset weekly leaderboard (admin function, would be called by a cron job).
 */
export async function resetWeeklyLeaderboard(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;

  const { error } = await supabase.rpc("reset_weekly_leaderboard");
  if (error) {
    console.error("[leaderboard] weekly reset failed:", error);
  }
}
