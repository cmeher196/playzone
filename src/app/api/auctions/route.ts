import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { createAuction, isAuctionOwner, listAuctions, toAuctionView } from "@/lib/auctions";
import { normalizeRules } from "@/lib/auction-rules";
import { getTournament, canManageTournament } from "@/lib/tournaments";
import { isAdmin } from "@/lib/admin";
import { badRequest, readJson } from "@/lib/auction-api";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  const auctions = await listAuctions();
  return NextResponse.json({
    auctions: auctions.map((auction) => {
      const isOrganiser = !!user && isAuctionOwner(auction, { id: user.id, isAdmin: isAdmin(user) });
      return toAuctionView(auction, user ? { id: user.id, mobile: user.mobile, isOrganiser } : undefined);
    }),
  });
}

const optionalText = (value: unknown, max: number) =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined;

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || user.role === "guest") return NextResponse.json({ error: "Sign in to create an auction." }, { status: 403 });
  const body = await readJson<{
    name?: unknown;
    rules?: Record<string, unknown>;
    date?: unknown;
    time?: unknown;
    matchDate?: unknown;
    tournamentId?: unknown;
    venue?: unknown;
    description?: unknown;
  }>(request);
  if (!body) return badRequest();
  if (typeof body.name !== "string" || body.name.trim().length < 3) {
    return NextResponse.json({ error: "Enter an auction name (at least 3 characters)." }, { status: 422 });
  }
  const rules = normalizeRules(body.rules);
  if (typeof rules === "string") return NextResponse.json({ error: rules }, { status: 422 });

  const tournamentId = optionalText(body.tournamentId, 60);
  if (tournamentId) {
    const tournament = await getTournament(tournamentId);
    if (!tournament || !canManageTournament(tournament, { id: user.id, isAdmin: isAdmin(user) })) {
      return NextResponse.json({ error: "You can only link a tournament you organize." }, { status: 403 });
    }
  }
  try {
    const auction = await createAuction({
      name: body.name.trim().slice(0, 80),
      rules,
      date: optionalText(body.date, 10),
      time: optionalText(body.time, 5),
      matchDate: optionalText(body.matchDate, 10),
      tournamentId,
      venue: optionalText(body.venue, 120),
      description: optionalText(body.description, 500),
      ownerId: user.id,
      ownerName: user.name,
    });
    return NextResponse.json({ auction: toAuctionView(auction, { id: user.id, mobile: user.mobile, isOrganiser: true }) }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not create auction." }, { status: 422 });
  }
}
