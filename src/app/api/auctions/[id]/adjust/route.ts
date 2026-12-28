import { NextResponse } from "next/server";
import { adjustSquad, type SquadAction } from "@/lib/auctions";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

const str = (value: unknown) => (typeof value === "string" && value ? value : undefined);
const int = (value: unknown) => (typeof value === "number" && Number.isInteger(value) ? value : undefined);

/**
 * Organiser corrections to the teams once the auction is live: change a price, move a player, send him
 * back to the pool, or put a pool player straight into a team.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "edit teams");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return badRequest();

  const teamId = str(body.teamId);
  let action: SquadAction | undefined;
  if (teamId) {
    if (body.type === "price" && str(body.playerId) && int(body.price) !== undefined) {
      action = { type: "price", teamId, playerId: str(body.playerId)!, price: int(body.price)! };
    } else if (body.type === "move" && str(body.playerId) && str(body.toTeamId)) {
      action = { type: "move", teamId, playerId: str(body.playerId)!, toTeamId: str(body.toTeamId)!, price: int(body.price) };
    } else if (body.type === "remove" && str(body.playerId) && (body.to === "pool" || body.to === "unsold")) {
      action = { type: "remove", teamId, playerId: str(body.playerId)!, to: body.to };
    } else if (body.type === "add" && str(body.poolId) && int(body.price) !== undefined) {
      action = { type: "add", teamId, poolId: str(body.poolId)!, price: int(body.price)! };
    }
  }
  if (!action) return badRequest();
  return respond(await adjustSquad(id, action), ctx);
}
