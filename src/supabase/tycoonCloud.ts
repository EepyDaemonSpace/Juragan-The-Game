/**
 * Online save for Juragan. Guests play on their own device (IndexedDB, see
 * game/tycoon/save.ts); once they sign in with Google the same progress is also
 * kept online in `save_state` (one row per player), so it survives a cleared
 * browser and follows them to another device.
 *
 * The row is shared with the old stall prototype's save, so the tycoon state is
 * wrapped with a `kind` marker and its own schema number. On load the newer of
 * the local and the online save wins (by when it was last played).
 */

import { getSupabase, isCloudEnabled } from "@sb/client";
import { getAuthSnapshot } from "@sb/auth";
import type { GameState } from "@game/tycoon/state";

const KIND = "juragan-tycoon";
const SCHEMA = 1001;
/** At most one online write per this many ms (local saves stay instant). */
const PUSH_EVERY_MS = 20_000;

export interface Account {
  /** Supabase is configured for this build. */
  readonly cloud: boolean;
  /** Signed in with Google (not an anonymous guest). */
  readonly signedIn: boolean;
  readonly email: string | null;
}

export function account(): Account {
  const a = getAuthSnapshot();
  return {
    cloud: isCloudEnabled(),
    signedIn: Boolean(a.user) && !a.isAnonymous,
    email: a.user?.email ?? null,
  };
}

let lastPush = 0;

/** Save online if the player is signed in. `force` skips the throttle (e.g. "Save now"). */
export async function pushTycoonCloud(state: GameState, force = false): Promise<boolean> {
  const sb = getSupabase();
  const a = getAuthSnapshot();
  if (!sb || !a.user || a.isAnonymous) return false;
  const now = Date.now();
  if (!force && now - lastPush < PUSH_EVERY_MS) return false;
  lastPush = now;
  const { error } = await sb.from("save_state").upsert(
    {
      user_id: a.user.id,
      schema_version: SCHEMA,
      state: { kind: KIND, state },
      last_online_at: new Date(state.lastOnlineAt).toISOString(),
      updated_at: new Date(now).toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) {
    console.warn("[cloud] online save failed; progress is still saved on this device", error.message);
    return false;
  }
  return true;
}

/** The online tycoon save, if the signed-in player has one. */
export async function pullTycoonCloud(): Promise<{ state: unknown; playedAt: number } | null> {
  const sb = getSupabase();
  const a = getAuthSnapshot();
  if (!sb || !a.user || a.isAnonymous) return null;
  const { data, error } = await sb.from("save_state").select("schema_version, state, last_online_at").eq("user_id", a.user.id).maybeSingle();
  if (error) {
    console.warn("[cloud] could not read the online save", error.message);
    return null;
  }
  if (!data || data.schema_version !== SCHEMA) return null;
  const wrapped = data.state as { kind?: unknown; state?: unknown } | null;
  if (!wrapped || wrapped.kind !== KIND) return null;
  return { state: wrapped.state, playedAt: Date.parse(String(data.last_online_at)) || 0 };
}
