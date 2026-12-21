import { NextResponse } from "next/server";
import { placeBid } from "@/lib/auctions";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "control bids");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ teamId?: unknown; amount?: unknown }>(request);
  if (!body) return badRequest();
  if (typeof body.teamId !== "string" || typeof body.amount !== "number") return NextResponse.json({ error: "Choose a team and bid amount." }, { status: 422 });
  return respond(await placeBid(id, body.teamId, body.amount), ctx);
}
