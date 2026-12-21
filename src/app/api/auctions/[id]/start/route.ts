import { NextResponse } from "next/server";
import { startNextPlayer } from "@/lib/auctions";
import { loadAuctionAsOrganiser, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "control bidding");
  if (ctx instanceof NextResponse) return ctx;
  const result = await startNextPlayer(id);
  return respond(result, ctx, typeof result === "object" ? { complete: result.status === "completed" } : {});
}
