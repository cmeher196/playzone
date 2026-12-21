import { NextResponse } from "next/server";
import { getLiveMatch } from "@/lib/live-matches";
import { rescheduleLiveMatch } from "@/lib/live-matches";
import { computeMatch } from "@/lib/live-scoring";
import { getSessionUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getTournament } from "@/lib/tournaments";
import { canManageLiveMatch } from "@/lib/live-matches";

export const runtime = "nodejs";

// Public, identical for every viewer: let the CDN absorb a burst of viewers
// polling the same match instead of every poll reaching the database.
const SCORE_CACHE_CONTROL = "public, s-maxage=2, stale-while-revalidate=4";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const { matchId } = await params;
  const match = await getLiveMatch(matchId);
  if (!match) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }
  // `?since=<revision>`: a viewer that is already up to date gets a tiny
  // response instead of the whole scorecard. Every write bumps `revision`.
  const since = new URL(request.url).searchParams.get("since");
  const revision = match.revision ?? 0;
  const headers = { "Cache-Control": SCORE_CACHE_CONTROL };
  if (since !== null && since !== "" && Number(since) === revision) {
    return NextResponse.json({ unchanged: true, revision }, { headers });
  }
  return NextResponse.json({ match, live: computeMatch(match) }, { headers });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { matchId } = await params;
  const match = await getLiveMatch(matchId);
  if (!match) return NextResponse.json({ error: "Match not found." }, { status: 404 });
  const tournament = match.tournamentId ? await getTournament(match.tournamentId) : undefined;
  if (!canManageLiveMatch(match, { id: user.id, isAdmin: isAdmin(user) }, tournament?.organizerId)) {
    return NextResponse.json({ error: "Only the organizer or an admin can reschedule matches." }, { status: 403 });
  }
  let body: { date?: unknown; venue?: unknown };
  try { body = (await request.json()) as { date?: unknown; venue?: unknown }; } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
    return NextResponse.json({ error: "Choose a valid match date." }, { status: 422 });
  }
  const updated = await rescheduleLiveMatch(matchId, body.date, typeof body.venue === "string" ? body.venue.trim() : undefined);
  if (updated === "locked") return NextResponse.json({ error: "Only scheduled matches can be rescheduled." }, { status: 409 });
  return NextResponse.json({ match: updated });
}
