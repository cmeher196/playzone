import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getTournament } from "@/lib/tournaments";
import { getLiveMatch, applyEvent, canScoreLiveMatch } from "@/lib/live-matches";
import { computeMatch } from "@/lib/live-scoring";
import { scoreEventSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ matchId: string }> },
) {
  const { matchId } = await params;
  // The session and the match are independent lookups: run them together.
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
    return NextResponse.json(
      { error: "Only the owner, organizer, an assigned scorer, or an admin can score." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = scoreEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid delivery." },
      { status: 422 },
    );
  }

  const updated = await applyEvent(matchId, parsed.data, match);
  if (updated === "conflict") {
    return NextResponse.json({ error: "Score changed concurrently. Please retry." }, { status: 409 });
  }
  if (!updated) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }
  return NextResponse.json({ match: updated, live: computeMatch(updated) });
}
