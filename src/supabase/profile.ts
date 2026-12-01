/**
 * Sync the player's warung name and gender to their Supabase profile (guest or
 * signed in, anonymous users have a row too). The local save is the source of
 * truth; when cloud is disabled this does nothing.
 */

import { getSupabase } from "@sb/client";
import { getAuthSnapshot } from "@sb/auth";
import type { Profile } from "@game/tycoon/profile";

export async function pushProfile(p: Profile): Promise<void> {
  const sb = getSupabase();
  const user = getAuthSnapshot().user;
  if (!sb || !user) return;
  const { error } = await sb
    .from("profiles")
    .update({ warung_name: p.name, gender: p.gender, display_name: p.name })
    .eq("user_id", user.id);
  if (error) console.warn("[profile] cloud sync failed; kept locally", error.message);
}
