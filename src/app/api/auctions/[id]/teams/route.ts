import { NextResponse } from "next/server";
import {
  addAuctionTeam,
  registerTeamForAuction,
  rulesOf,
  setPreviousSquad,
  updateAuctionTeam,
  withdrawTeamFromAuction,
} from "@/lib/auctions";
import { getTeam } from "@/lib/teams";
import { PLAYER_TYPES } from "@/lib/validation";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

const MOBILE = /^[6-9]\d{9}$/;

// Teams are managed by the organiser (or an admin) only; owners just handle their own retention.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "add teams");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ teamId?: unknown; name?: unknown; ownerMobile?: unknown }>(request);
  if (!body) return badRequest();

  if (typeof body.teamId === "string" && body.teamId) {
    const team = await getTeam(body.teamId);
    if (!team) return NextResponse.json({ error: "Team not found." }, { status: 404 });
    return respond(await registerTeamForAuction(id, { id: team.id, name: team.name }), ctx);
  }
  if (typeof body.name !== "string" || body.name.trim().length < 2) {
    return NextResponse.json({ error: "Enter a team name (at least 2 characters)." }, { status: 422 });
  }
  const ownerMobile = typeof body.ownerMobile === "string" && body.ownerMobile.trim() ? body.ownerMobile.trim() : undefined;
  if (ownerMobile && !MOBILE.test(ownerMobile)) return NextResponse.json({ error: "Enter a valid 10-digit owner mobile number." }, { status: 422 });
  return respond(await addAuctionTeam(id, { name: body.name.trim().slice(0, 60), ownerMobile }), ctx);
}

/** Rename a team, assign or clear its owner, set whether the owner plays, or replace its previous squad. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "edit teams");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ teamId?: unknown; name?: unknown; ownerMobile?: unknown; ownerPlays?: unknown; squad?: unknown }>(request);
  if (!body || typeof body.teamId !== "string") return badRequest();

  if (Array.isArray(body.squad)) {
    const purse = rulesOf(ctx.auction).purse;
    const squad: Array<{ name: string; mobile?: string; role: string; price: number }> = [];
    for (const raw of body.squad as Array<Record<string, unknown>>) {
      const name = typeof raw?.name === "string" ? raw.name.trim().slice(0, 60) : "";
      const mobile = typeof raw?.mobile === "string" && raw.mobile.trim() ? raw.mobile.trim() : undefined;
      const price = raw?.price;
      if (name.length < 2) return NextResponse.json({ error: "Every player needs a name." }, { status: 422 });
      if (mobile && !MOBILE.test(mobile)) return NextResponse.json({ error: `"${mobile}" is not a valid 10-digit mobile number.` }, { status: 422 });
      if (typeof price !== "number" || !Number.isInteger(price) || price < 0 || price > purse) {
        return NextResponse.json({ error: `${name}'s price must be a whole number up to the purse.` }, { status: 422 });
      }
      const role = (PLAYER_TYPES as readonly string[]).includes(raw?.role as string) ? (raw.role as string) : "All-Rounder";
      squad.push({ name, mobile, role, price });
    }
    return respond(await setPreviousSquad(id, body.teamId, squad), ctx);
  }

  const patch: { name?: string; ownerMobile?: string | null; ownerPlays?: boolean } = {};
  if (body.name !== undefined) {
    if (typeof body.name !== "string" || body.name.trim().length < 2) return NextResponse.json({ error: "Enter a team name (at least 2 characters)." }, { status: 422 });
    patch.name = body.name.trim().slice(0, 60);
  }
  if (body.ownerMobile !== undefined) {
    if (body.ownerMobile === null || body.ownerMobile === "") patch.ownerMobile = null;
    else if (typeof body.ownerMobile === "string" && MOBILE.test(body.ownerMobile.trim())) patch.ownerMobile = body.ownerMobile.trim();
    else return NextResponse.json({ error: "Enter a valid 10-digit owner mobile number." }, { status: 422 });
  }
  if (typeof body.ownerPlays === "boolean") patch.ownerPlays = body.ownerPlays;
  return respond(await updateAuctionTeam(id, body.teamId, patch), ctx);
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "remove teams");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ teamId?: unknown }>(request);
  if (!body || typeof body.teamId !== "string" || !body.teamId) return NextResponse.json({ error: "Choose a team to remove." }, { status: 422 });
  return respond(await withdrawTeamFromAuction(id, body.teamId), ctx);
}
