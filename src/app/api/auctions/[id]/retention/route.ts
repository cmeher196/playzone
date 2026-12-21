import { NextResponse } from "next/server";
import { lockRetention, setRetentionChoice, setRetentionFrozen, unlockRetention } from "@/lib/auctions";
import { actorOf, badRequest, loadAuction, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

/**
 * Retention actions. A team's owner can choose, lock and unlock their own team until the
 * organiser freezes retention; the organiser can do all of it for any team, and freeze it.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuction(id);
  if (ctx instanceof NextResponse) return ctx;
  if (!ctx.user || ctx.user.role === "guest") return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const body = await readJson<{ action?: unknown; teamId?: unknown; playerId?: unknown }>(request);
  if (!body || typeof body.action !== "string") return badRequest();

  if (body.action === "freeze" || body.action === "unfreeze") {
    if (!ctx.isOrganiser) return NextResponse.json({ error: "Only the auction organizer can freeze retention." }, { status: 403 });
    return respond(await setRetentionFrozen(id, body.action === "freeze"), ctx);
  }

  if (typeof body.teamId !== "string") return badRequest();
  const actor = actorOf(ctx);
  switch (body.action) {
    case "choose": {
      const playerId = body.playerId === null ? null : typeof body.playerId === "string" ? body.playerId : undefined;
      if (playerId === undefined) return badRequest();
      return respond(await setRetentionChoice(id, body.teamId, playerId, actor), ctx);
    }
    case "lock":
      return respond(await lockRetention(id, body.teamId, actor), ctx);
    case "unlock":
      return respond(await unlockRetention(id, body.teamId, actor), ctx);
    default:
      return badRequest();
  }
}
