import { NextResponse } from "next/server";
import { exerciseRtm, rtmDecide, rtmRaise } from "@/lib/auctions";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

/**
 * Right to match, run by the organiser on behalf of the teams:
 *  - exercise: the player's original team spends an RTM
 *  - raise:    the highest bidder raises once (amount) or keeps the bid (amount: null)
 *  - decide:   the original team matches or declines
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "run an RTM");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ action?: unknown; teamId?: unknown; amount?: unknown; decision?: unknown }>(request);
  if (!body) return badRequest();

  if (body.action === "exercise" && typeof body.teamId === "string") return respond(await exerciseRtm(id, body.teamId), ctx);
  if (body.action === "raise" && (body.amount === null || (typeof body.amount === "number" && Number.isInteger(body.amount)))) {
    return respond(await rtmRaise(id, body.amount as number | null), ctx);
  }
  if (body.action === "decide" && (body.decision === "match" || body.decision === "decline")) {
    return respond(await rtmDecide(id, body.decision), ctx);
  }
  return badRequest();
}
