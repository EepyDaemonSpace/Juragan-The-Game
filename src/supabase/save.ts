/**
 * Cloud save sync. Last-write-wins with timestamp conflict resolution.
 * Spec: blueprint/08_BACKEND.md §5
 */

import { getSupabase } from "@sb/client";
import { getAuthSnapshot } from "@sb/auth";
import type { SaveState } from "@game/save";

export async function pushSaveToCloud(state: SaveState): Promise<void> {
  const sb = getSupabase();
  const auth = getAuthSnapshot();
  if (!sb || !auth.user) return;

  await sb.from("save_state").upsert(
    {
      user_id: auth.user.id,
      schema_version: state.schemaVersion,
      state: state,
      last_online_at: new Date(state.lastOnlineAt).toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
}

export interface CloudSaveRow {
  readonly schemaVersion: number;
  readonly state: SaveState;
  readonly lastOnlineAt: string;
  readonly updatedAt: string;
}

export async function pullSaveFromCloud(): Promise<CloudSaveRow | null> {
  const sb = getSupabase();
  const auth = getAuthSnapshot();
  if (!sb || !auth.user) return null;

  const { data, error } = await sb
    .from("save_state")
    .select("schema_version, state, last_online_at, updated_at")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (error || !data) return null;

  return {
    schemaVersion: data.schema_version,
    state: data.state as SaveState,
    lastOnlineAt: data.last_online_at,
    updatedAt: data.updated_at,
  };
}
