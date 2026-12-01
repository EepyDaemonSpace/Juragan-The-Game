import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

let clientSingleton: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!url || !anonKey) {
    // Missing env — game runs fully offline, no cloud features.
    return null;
  }
  if (!clientSingleton) {
    clientSingleton = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return clientSingleton;
}

export function isCloudEnabled(): boolean {
  return getSupabase() !== null;
}
