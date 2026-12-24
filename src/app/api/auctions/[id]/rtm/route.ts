import { NextResponse } from "next/server";
import { rtmDecide, rtmOffer, rtmRaise } from "@/lib/auctions";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

/**
 * Right to match, run by the organiser on behalf of the teams:
 *  - offer:   the previous team uses its RTM (decision "exercise") or skips it ("skip")
 *  - raise:   the highest bidder raises once (amount) or keeps the bid (amount: null)
 *  - decide:  the previous team accepts ("match") or rejects ("decline") the final bid
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "run an RTM");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ action?: unknown; teamId?: unknown; amount?: unknown; decision?: unknown }>(request);
  if (!body) return badRequest();

  if (body.action === "offer" && (body.decision === "exercise" || body.decision === "skip")) return respond(await rtmOffer(id, body.decision), ctx);
  if (body.action === "raise" && (body.amount === null || (typeof body.amount === "number" && Number.isInteger(body.amount)))) {
    return respond(await rtmRaise(id, body.amount as number | null), ctx);
  }
  if (body.action === "decide" && (body.decision === "match" || body.decision === "decline")) {
    return respond(await rtmDecide(id, body.decision), ctx);
  }
  return badRequest();
}
