import { NextResponse } from "next/server";
import { undoLast } from "@/lib/auctions";
import { loadAuctionAsOrganiser, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

/** Takes back the last live action: a bid, a sale, an RTM step, or bringing a player in. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "undo");
  if (ctx instanceof NextResponse) return ctx;
  return respond(await undoLast(id), ctx);
}
