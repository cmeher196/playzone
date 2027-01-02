import { NextResponse } from "next/server";
import {
  addAuctionTeam,
  registerTeamForAuction,
  rulesOf,
  setPreviousSquad,
  updateAuctionTeam,
  withdrawTeamFromAuction,
} from "@/lib/auctions";
import { saveAvatar } from "@/lib/avatars";
import { getTeam } from "@/lib/teams";
import { syncAuctionTeam, unsyncAuctionTeam } from "@/lib/auction-team-sync";
import { PLAYER_TYPES } from "@/lib/validation";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

const MOBILE = /^[6-9]\d{9}$/;
const LOGO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

/** Stores a team logo (a small JPEG the browser made) and returns the URL the app shows it from. */
async function storeLogo(auctionId: string, teamId: string, data: string): Promise<string> {
  await saveAvatar(`team-${auctionId}-${teamId}`, data);
  return `/api/avatar/team-${auctionId}-${teamId}?v=${Date.now()}`;
}

/** After a change that worked, keep the matching team under Teams in the main app in step. */
async function mirror<T>(result: T, teamId: string | undefined, ctx: { user: { id: string; name: string } | null }): Promise<T> {
  if (typeof result === "object" && result && "teams" in result && teamId && ctx.user) {
    await syncAuctionTeam(result as never, teamId, { id: ctx.user.id, name: ctx.user.name }).catch(() => undefined);
  }
  return result;
}

const logoProblem = (value: unknown): string | null =>
  typeof value === "string" && LOGO.test(value) && value.length <= 300_000 ? null : "Use a JPG or PNG logo (it is shrunk automatically).";

// Teams are managed by the organiser (or an admin) only; owners just handle their own retention.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "add teams");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ teamId?: unknown; name?: unknown; ownerMobile?: unknown; logo?: unknown }>(request);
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
  const name = body.name.trim().slice(0, 60);
  if (body.logo !== undefined && body.logo !== null && logoProblem(body.logo)) return NextResponse.json({ error: logoProblem(body.logo) }, { status: 422 });
  const added = await addAuctionTeam(id, { name, ownerMobile });
  if (typeof added !== "string" && typeof body.logo === "string") {
    const team = added.teams.find((item) => item.name === name);
    if (team) return respond(await mirror(await updateAuctionTeam(id, team.id, { logoUrl: await storeLogo(id, team.id, body.logo) }), team.id, ctx), ctx);
  }
  if (typeof added !== "string") return respond(await mirror(added, added.teams.find((item) => item.name === name)?.id, ctx), ctx);
  return respond(added, ctx);
}

/** Rename a team, assign or clear its owner, set whether the owner plays, or replace its previous squad. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "edit teams");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ teamId?: unknown; name?: unknown; ownerMobile?: unknown; ownerPlays?: unknown; squad?: unknown; logo?: unknown }>(request);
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

  const patch: { name?: string; ownerMobile?: string | null; ownerPlays?: boolean; logoUrl?: string | null } = {};
  if (body.logo === null) patch.logoUrl = null;
  else if (body.logo !== undefined) {
    const problem = logoProblem(body.logo);
    if (problem) return NextResponse.json({ error: problem }, { status: 422 });
    if (!ctx.auction.teams.some((team) => team.id === body.teamId)) return NextResponse.json({ error: "Team not found." }, { status: 404 });
    patch.logoUrl = await storeLogo(id, body.teamId, body.logo as string);
  }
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
  return respond(await mirror(await updateAuctionTeam(id, body.teamId, patch), body.teamId, ctx), ctx);
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "remove teams");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ teamId?: unknown }>(request);
  if (!body || typeof body.teamId !== "string" || !body.teamId) return NextResponse.json({ error: "Choose a team to remove." }, { status: 422 });
  const withdrawn = await withdrawTeamFromAuction(id, body.teamId);
  if (typeof withdrawn !== "string") await unsyncAuctionTeam(id, body.teamId).catch(() => undefined);
  return respond(withdrawn, ctx);
}
