/**
 * Leaderboard fetch module.
 * Spec: blueprint/08_BACKEND.md §6
 */

import { getSupabase } from "@sb/client";
import { getAuthSnapshot } from "@sb/auth";

export interface LeaderboardRow {
  readonly rank: number;
  readonly userId: string;
  readonly displayName: string;
  readonly countryCode: string | null;
  readonly compositeScore: number;
  readonly prestigeCount: number;
  readonly currentDistrict: string;
}

export type LeaderboardTab = "world" | "indonesia" | "weekly";

const CACHE_TTL_MS = 5 * 60 * 1000;
let cache: { at: number; tab: LeaderboardTab; rows: LeaderboardRow[] } | null = null;

export async function fetchLeaderboard(tab: LeaderboardTab = "world"): Promise<LeaderboardRow[]> {
  if (cache && cache.tab === tab && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.rows;
  }

  const sb = getSupabase();
  if (!sb) return [];

  let query = sb
    .from("leaderboard_top")
    .select("rank, user_id, display_name, country_code, composite_score, prestige_count, current_district")
    .order("composite_score", { ascending: false })
    .limit(100);

  if (tab === "indonesia") {
    query = query.eq("country_code", "ID");
  }

  const { data, error } = await query;
  if (error || !data) return [];

  const rows: LeaderboardRow[] = data.map((r, i) => ({
    rank: (r.rank as number) ?? i + 1,
    userId: r.user_id as string,
    displayName: r.display_name as string,
    countryCode: (r.country_code as string | null) ?? null,
    compositeScore: r.composite_score as number,
    prestigeCount: r.prestige_count as number,
    currentDistrict: r.current_district as string,
  }));

  cache = { at: Date.now(), tab, rows };
  return rows;
}

export interface OwnRow {
  readonly compositeScore: number;
  readonly prestigeCount: number;
  readonly currentDistrict: string;
}

export async function fetchOwnStats(): Promise<OwnRow | null> {
  const sb = getSupabase();
  const auth = getAuthSnapshot();
  if (!sb || !auth.user) return null;

  const { data, error } = await sb
    .from("stats")
    .select("composite_score, prestige_count, current_district")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (error || !data) return null;

  return {
    compositeScore: data.composite_score as number,
    prestigeCount: data.prestige_count as number,
    currentDistrict: data.current_district as string,
  };
}
