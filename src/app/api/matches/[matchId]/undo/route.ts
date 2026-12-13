import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getTournament } from "@/lib/tournaments";
import { getLiveMatch, undoLast, canScoreLiveMatch } from "@/lib/live-matches";
import { computeMatch } from "@/lib/live-scoring";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const { matchId } = await params;
  const [user, match] = await Promise.all([getSessionUser(), getLiveMatch(matchId)]);
  if (!user) {
    return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  }
  if (!match) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }

  const tournament = match.tournamentId ? await getTournament(match.tournamentId) : undefined;
  if (!canScoreLiveMatch(match, {
    id: user.id,
    isAdmin: isAdmin(user),
  }, tournament?.organizerId, tournament?.scorers)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }

  const updated = await undoLast(matchId, match);
  if (updated === "conflict") {
    return NextResponse.json({ error: "Score changed concurrently. Please retry." }, { status: 409 });
  }
  if (!updated) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }
  return NextResponse.json({ match: updated, live: computeMatch(updated) });
}
