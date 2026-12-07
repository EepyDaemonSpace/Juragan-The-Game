// deno-lint-ignore-file no-explicit-any
/**
 * reconcile-idle Edge Function — STUB, NOT ANTI-CHEAT (A2-003).
 *
 * Intended to verify stats deltas server-side. Today it only clamps values the client
 * reports with simple maximum deltas; it does not replay the game economy, and the
 * client does not call it. Nothing in the game relies on it, and every leaderboard is
 * labelled casual (unverified) until real server validation exists
 * (design/gdd/gameplay-loop.md §0.1 G, §12.7).
 *
 * Runs on Supabase's Deno runtime.
 */

import { createClient } from "jsr:@supabase/supabase-js@2";

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("method not allowed", { status: 405 });
  }

  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader) {
    return new Response("unauthorized", { status: 401 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

  // User-scoped client to identify caller.
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user) {
    return new Response("unauthorized", { status: 401 });
  }

  const userId = userData.user.id;

  // Service-role client bypasses RLS to write validated stats.
  const admin = createClient(supabaseUrl, serviceKey);

  // Read current save + stats
  const [{ data: save }, { data: stats }] = await Promise.all([
    admin.from("save_state").select("state, last_online_at").eq("user_id", userId).maybeSingle(),
    admin.from("stats").select("*").eq("user_id", userId).maybeSingle(),
  ]);

  if (!save || !stats) {
    return new Response(JSON.stringify({ ok: false, reason: "no_state" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }

  const body = (await req.json().catch(() => ({}))) as {
    clientReported?: {
      totalRupiah?: number;
      totalCustomers?: number;
      prestigeCount?: number;
      nightsPlayed?: number;
    };
  };

  // Compute max legitimate stats from save state.
  // In production: unpack the save blob, re-run economy math, cap deltas to
  // what is reachable since last_calculated_at. For MVP: trust save blob
  // fields but clamp to <= (stored stats + 10% + 500k/day since last calc).
  const now = Date.now();
  const lastCalc = new Date(stats.last_calculated_at).getTime();
  const daysSince = Math.max(0.01, (now - lastCalc) / (1000 * 60 * 60 * 24));
  const maxRupiahDelta = Math.floor(500_000 * daysSince);

  const reported = body.clientReported ?? {};
  const bounded = {
    total_rupiah_lifetime: Math.min(
      (reported.totalRupiah ?? stats.total_rupiah_lifetime) as number,
      stats.total_rupiah_lifetime + maxRupiahDelta,
    ),
    total_customers_served: Math.max(
      stats.total_customers_served,
      Math.min(
        (reported.totalCustomers ?? stats.total_customers_served) as number,
        stats.total_customers_served + Math.floor(1_000 * daysSince),
      ),
    ),
    nights_played: Math.max(
      stats.nights_played,
      Math.min(
        (reported.nightsPlayed ?? stats.nights_played) as number,
        stats.nights_played + Math.floor(48 * daysSince),
      ),
    ),
    prestige_count: Math.max(
      stats.prestige_count,
      Math.min((reported.prestigeCount ?? stats.prestige_count) as number, stats.prestige_count + 1),
    ),
    last_calculated_at: new Date(now).toISOString(),
  };

  await admin.from("stats").update(bounded).eq("user_id", userId);

  return new Response(JSON.stringify({ ok: true, applied: bounded }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
});
