import { NextResponse } from "next/server";
import { deleteAuction, isBidTimerExpired, settleIfExpired, updateAuctionDetails, type AuctionDetails } from "@/lib/auctions";
import { getTournament, canManageTournament } from "@/lib/tournaments";
import { isAdmin } from "@/lib/admin";
import { badRequest, loadAuction, smpl1ForAuction, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const have = new URL(request.url).searchParams.get("smpl1");
  const ctx = await loadAuction(id);
  if (ctx instanceof NextResponse) return ctx;
  // The bid countdown has no background job behind it: whichever screen polls first after it runs out closes the player.
  if (isBidTimerExpired(ctx.auction)) {
    const settled = await settleIfExpired(id);
    if (typeof settled !== "string") return respond(settled, ctx, await smpl1Extra(settled, have));
  }
  return respond(ctx.auction, ctx, await smpl1Extra(ctx.auction, have));
}

/** The SMPL 1.0 stats map is only sent when it differs from the version the screen already holds. */
async function smpl1Extra(auction: Parameters<typeof smpl1ForAuction>[0], have: string | null) {
  const { smpl1, smpl1Version } = await smpl1ForAuction(auction);
  return have === smpl1Version ? { smpl1Version } : { smpl1, smpl1Version };
}

const text = (value: unknown, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : undefined);

/** Edit the auction's details and (while it is still being set up) its rules. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "edit this auction");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return badRequest();

  const details: AuctionDetails = {};
  if ("name" in body) {
    if (typeof body.name !== "string" || body.name.trim().length < 3) {
      return NextResponse.json({ error: "Enter an auction name (at least 3 characters)." }, { status: 422 });
    }
    details.name = body.name.trim().slice(0, 80);
  }
  if ("date" in body) details.date = text(body.date, 10);
  if ("time" in body) details.time = text(body.time, 5);
  if ("matchDate" in body) details.matchDate = text(body.matchDate, 10);
  if ("venue" in body) details.venue = text(body.venue, 120);
  if ("description" in body) details.description = text(body.description, 500);
  if ("tournamentId" in body) {
    const tournamentId = text(body.tournamentId, 60);
    if (tournamentId) {
      const tournament = await getTournament(tournamentId);
      if (!tournament || !canManageTournament(tournament, { id: ctx.user!.id, isAdmin: isAdmin(ctx.user) })) {
        return NextResponse.json({ error: "You can only link a tournament you organize." }, { status: 403 });
      }
    }
    details.tournamentId = tournamentId;
  }
  if (typeof body.registrationOpen === "boolean") details.registrationOpen = body.registrationOpen;
  const rules = body.rules && typeof body.rules === "object" ? (body.rules as Record<string, unknown>) : undefined;
  return respond(await updateAuctionDetails(id, details, rules), ctx);
}

/** Deletes the auction. Only the organiser or an admin may, and not while it is live. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "delete this auction");
  if (ctx instanceof NextResponse) return ctx;
  const result = await deleteAuction(id);
  if (result === "deleted") return NextResponse.json({ deleted: true });
  return respond(result === "live" ? "live" : "not-found", ctx);
}
