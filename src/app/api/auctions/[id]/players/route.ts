import { NextResponse } from "next/server";
import { registerPlayerForAuction, withdrawPlayerFromAuction } from "@/lib/auctions";
import { badRequest, loadAuction, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

// Any registered player can add themselves to the auction's player pool.
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuction(id);
  if (ctx instanceof NextResponse) return ctx;
  const user = ctx.user;
  if (!user || user.role === "guest") return NextResponse.json({ error: "Sign in to register for an auction." }, { status: 403 });
  return respond(await registerPlayerForAuction(id, { id: user.id, name: user.name, mobile: user.mobile, playerType: user.playerType }), ctx);
}

// A player withdraws themselves; the organiser/admin may remove anyone.
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuction(id);
  if (ctx instanceof NextResponse) return ctx;
  const user = ctx.user;
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const body = await readJson<{ registrationId?: unknown }>(request);
  if (!body) return badRequest();
  const registrationId = typeof body.registrationId === "string" ? body.registrationId : user.id;
  if (registrationId !== user.id && !ctx.isOrganiser) {
    return NextResponse.json({ error: "You can only withdraw yourself." }, { status: 403 });
  }
  return respond(await withdrawPlayerFromAuction(id, registrationId), ctx);
}
