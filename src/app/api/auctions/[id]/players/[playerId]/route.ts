import { NextResponse } from "next/server";
import { getAuction, setPoolBasePrice, toAuctionView } from "@/lib/auctions";
import { badRequest, loadAuctionAsOrganiser, readJson, respond, viewerOf } from "@/lib/auction-api";
import { editAuctionPlayer, playerEditSchema } from "@/lib/player-profile";

export const runtime = "nodejs";

/** Organiser or admin edits a player's details and photo; the change shows everywhere the player appears. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; playerId: string }> }) {
  const { id, playerId } = await params;
  const ctx = await loadAuctionAsOrganiser(id, "edit players");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<Record<string, unknown>>(request);
  if (!body || typeof body !== "object") return badRequest();
  // The base price is an auction setting, not part of the player's profile.
  if (body.basePrice !== undefined) {
    const price = body.basePrice;
    if (typeof price !== "number" || !Number.isInteger(price) || price < 0 || price > 10_000_000) {
      return NextResponse.json({ error: "Base price must be a whole number of rupees." }, { status: 422 });
    }
    const priced = await setPoolBasePrice(id, playerId, price);
    if (typeof priced === "string") return respond(priced, ctx);
  }
  const { basePrice: _basePrice, ...profile } = body;
  void _basePrice;
  const parsed = playerEditSchema.safeParse(profile);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
    return NextResponse.json({ error: Object.values(fieldErrors)[0] ?? "Check the details.", fieldErrors }, { status: 422 });
  }
  const result = await editAuctionPlayer(id, playerId, parsed.data);
  if (result === "not-found") return NextResponse.json({ error: "Player not found." }, { status: 404 });
  if (result === "mobile-taken") return NextResponse.json({ error: "Another account already uses that mobile number.", fieldErrors: { mobile: "Already in use" } }, { status: 409 });
  const fresh = await getAuction(id);
  return NextResponse.json({ auction: toAuctionView(fresh!, viewerOf(ctx)) });
}
