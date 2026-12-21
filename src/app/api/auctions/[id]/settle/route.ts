import { NextResponse } from "next/server";
import { settleCurrent } from "@/lib/auctions";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "settle players");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ result?: unknown }>(request);
  if (!body) return badRequest();
  if (body.result !== "sold" && body.result !== "unsold") return NextResponse.json({ error: "Choose sold or unsold." }, { status: 422 });
  return respond(await settleCurrent(id, body.result), ctx);
}
