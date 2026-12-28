import { NextResponse } from "next/server";
import { addCoOrganiser, isPrimaryOrganiser, removeCoOrganiser } from "@/lib/auctions";
import { findById, findByMobile } from "@/lib/registrations";
import { isAdmin } from "@/lib/admin";
import { badRequest, loadAuction, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

async function loadPrimary(id: string) {
  const ctx = await loadAuction(id);
  if (ctx instanceof NextResponse) return ctx;
  if (!ctx.user || ctx.user.role === "guest") return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!isPrimaryOrganiser(ctx.auction, { id: ctx.user.id, isAdmin: isAdmin(ctx.user) })) {
    return NextResponse.json({ error: "Only the auction's creator or an admin can manage co-organisers." }, { status: 403 });
  }
  return ctx;
}

/** Adds a registered player (by account id or mobile number) as a co-organiser. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadPrimary(id);
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ registrationId?: unknown; mobile?: unknown }>(request);
  if (!body) return badRequest();
  const account =
    typeof body.registrationId === "string" && body.registrationId
      ? await findById(body.registrationId)
      : typeof body.mobile === "string" && /^[6-9]\d{9}$/.test(body.mobile.trim())
        ? await findByMobile(body.mobile.trim())
        : undefined;
  if (!account || account.role === "guest") {
    return NextResponse.json({ error: "No registered player found. A co-organiser has to be a registered player." }, { status: 404 });
  }
  if (account.id === ctx.auction.ownerId) return NextResponse.json({ error: "That is the auction's organiser already." }, { status: 409 });
  return respond(await addCoOrganiser(id, { id: account.id, name: account.name, mobile: account.mobile }), ctx);
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadPrimary(id);
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ registrationId?: unknown }>(request);
  if (!body || typeof body.registrationId !== "string") return badRequest();
  return respond(await removeCoOrganiser(id, body.registrationId), ctx);
}
