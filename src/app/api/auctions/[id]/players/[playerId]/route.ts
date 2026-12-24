import { NextResponse } from "next/server";
import { getAuction, toAuctionView } from "@/lib/auctions";
import { badRequest, loadAuctionAsOrganiser, readJson, viewerOf } from "@/lib/auction-api";
import { editAuctionPlayer, playerEditSchema } from "@/lib/player-profile";

export const runtime = "nodejs";

/** Organiser or admin edits a player's details and photo; the change shows everywhere the player appears. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; playerId: string }> }) {
  const { id, playerId } = await params;
  const ctx = await loadAuctionAsOrganiser(id, "edit players");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<Record<string, unknown>>(request);
  if (!body || typeof body !== "object") return badRequest();
  const parsed = playerEditSchema.safeParse(body);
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
