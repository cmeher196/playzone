import { NextResponse } from "next/server";
import { registerPlayerForAuction, withdrawPlayerFromAuction } from "@/lib/auctions";
import { findById } from "@/lib/registrations";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

// Players join through the public registration form (api/auctions/[id]/register). Adding or removing anyone
// here is organiser/admin only; registered players have read-only access to the auction.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "add players");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ registrationId?: unknown }>(request);
  if (!body || typeof body.registrationId !== "string") return badRequest();
  const account = await findById(body.registrationId);
  if (!account) return NextResponse.json({ error: "No registered player with that id." }, { status: 404 });
  return respond(
    await registerPlayerForAuction(
      id,
      { id: account.id, name: account.name, mobile: account.mobile, playerType: account.playerType, age: account.age, flat: account.flat, whatsapp: account.whatsapp, smpl1Team: account.smpl1Team },
      { force: true },
    ),
    ctx,
  );
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "remove players");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ registrationId?: unknown }>(request);
  if (!body || typeof body.registrationId !== "string") return badRequest();
  return respond(await withdrawPlayerFromAuction(id, body.registrationId), ctx);
}
