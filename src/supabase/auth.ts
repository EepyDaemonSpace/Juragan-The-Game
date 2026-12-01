/**
 * Auth module. Guest (anonymous) sign-in by default; Google OAuth on request.
 * Spec: blueprint/08_BACKEND.md §2
 */

import { getSupabase, isCloudEnabled } from "@sb/client";
import type { Session, User } from "@supabase/supabase-js";

interface AuthSnapshot {
  readonly user: User | null;
  readonly session: Session | null;
  readonly isAnonymous: boolean;
}

let current: AuthSnapshot = { user: null, session: null, isAnonymous: true };

export function getAuthSnapshot(): AuthSnapshot {
  return current;
}

/**
 * Called once from main.ts before Phaser starts.
 * Restores existing session, or creates an anonymous session if cloud is enabled.
 * If cloud is disabled (no env), returns immediately — game plays offline-only.
 */
export async function initializeAuth(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;

  const { data: existing } = await sb.auth.getSession();
  if (existing.session) {
    current = sessionToSnapshot(existing.session);
    attachListener();
    return;
  }

  // No session yet — sign in as anonymous guest.
  const { data, error } = await sb.auth.signInAnonymously();
  if (error || !data.session) {
    console.warn("[auth] anonymous sign-in failed, running offline", error);
    return;
  }

  current = sessionToSnapshot(data.session);
  attachListener();
}

function attachListener(): void {
  const sb = getSupabase();
  if (!sb) return;
  sb.auth.onAuthStateChange((_event, session) => {
    current = session ? sessionToSnapshot(session) : { user: null, session: null, isAnonymous: true };
  });
}

function sessionToSnapshot(session: Session): AuthSnapshot {
  return {
    user: session.user,
    session,
    isAnonymous: session.user.is_anonymous ?? false,
  };
}

/**
 * Upgrade the current anonymous user to a Google-signed-in user,
 * preserving the UUID so the save stays attached.
 * Spec: blueprint/08_BACKEND.md §2 (Guest → Google Upgrade)
 */
export async function upgradeWithGoogle(): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: "cloud_disabled" };

  const { error } = await sb.auth.linkIdentity({
    provider: "google",
    options: {
      redirectTo: window.location.origin,
    },
  });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/**
 * "Login with Google" from the settings: a guest's account is upgraded in place
 * (same user id, so their progress goes online with them). If that Google
 * account already belongs to another player, sign in to it instead; the game
 * then keeps whichever save was played most recently.
 * Needs the Google provider and manual identity linking enabled in Supabase Auth.
 */
export async function loginWithGoogle(): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabase();
  if (!sb) return { ok: false, error: "cloud_disabled" };
  if (current.user && current.isAnonymous) {
    const linked = await upgradeWithGoogle();
    if (linked.ok || !/already|exists/i.test(linked.error ?? "")) return linked;
  }
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function signOut(): Promise<void> {
  const sb = getSupabase();
  if (!sb) return;
  await sb.auth.signOut();
}

export function isLeaderboardEligible(): boolean {
  return isCloudEnabled() && !current.isAnonymous;
}
