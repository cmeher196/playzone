import { NextResponse } from "next/server";
import { completeAuction, startNextPlayer } from "@/lib/auctions";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

/** At the end of a round the organiser either continues with the unsold players or completes the auction. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "control bidding");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ action?: unknown }>(request);
  if (!body || (body.action !== "continue" && body.action !== "complete")) return badRequest();
  const result = body.action === "continue" ? await startNextPlayer(id, { newRound: true }) : await completeAuction(id);
  return respond(result, ctx, typeof result === "object" ? { complete: result.status === "completed" } : {});
}
