/**
 * Shared ownership-chain checks for the rune API routes. Every mutate route
 * must resolve clerk_id → users.id and prove the target hangs off one of the
 * caller's courses (combined-WHERE pattern: a cross-tenant probe sees 0 rows,
 * not a leak). These were copy-pasted per route; the security-critical check
 * now lives in one place.
 *
 * The forge route keeps its own richer resolver (it also needs topic content
 * + course language for the AI call); these helpers cover the boolean-answer
 * sites.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/** clerk_id → users.id (null when the user row doesn't exist). */
export async function getDbUserId(
  supabase: SupabaseClient<Database>,
  clerkId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("users")
    .select("id")
    .eq("clerk_id", clerkId)
    .single();
  return data?.id ?? null;
}

/** topic → episode → course → user. */
export async function verifyTopicOwned(
  supabase: SupabaseClient<Database>,
  topicId: string,
  dbUserId: string,
): Promise<boolean> {
  const { data: topic } = await supabase
    .from("topics")
    .select("id, episodes!inner ( courses!inner ( user_id ) )")
    .eq("id", topicId)
    .single();
  return topic?.episodes.courses.user_id === dbUserId;
}

/** rune card → topic → episode → course → user. */
export async function verifyCardOwned(
  supabase: SupabaseClient<Database>,
  cardId: string,
  dbUserId: string,
): Promise<boolean> {
  const { data: card } = await supabase
    .from("rune_cards")
    .select("id, topics!inner ( episodes!inner ( courses!inner ( user_id ) ) )")
    .eq("id", cardId)
    .single();
  return card?.topics.episodes.courses.user_id === dbUserId;
}

/** Session tables whose rows belong directly to one user. */
type SessionTable = "quiz_sessions" | "boss_fight_sessions" | "review_sessions";

/**
 * The session row when it belongs to the caller and is still open, else null.
 * Answer routes must check this before writing: the service client bypasses
 * RLS, so an unchecked session id would let one user write into another's.
 */
export async function getOpenSession(
  supabase: SupabaseClient<Database>,
  table: SessionTable,
  sessionId: string,
  clerkId: string,
): Promise<Record<string, unknown> | null> {
  // The three tables share the columns used here, so one table's types stand in.
  const { data } = await supabase
    .from(table as "quiz_sessions")
    .select("*, users!inner(clerk_id)")
    .eq("id", sessionId)
    .eq("users.clerk_id", clerkId)
    .is("completed_at", null)
    .maybeSingle();
  return data ?? null;
}
