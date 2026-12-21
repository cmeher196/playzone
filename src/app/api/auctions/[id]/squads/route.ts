import { NextResponse } from "next/server";
import { importPreviousSquads, rulesOf } from "@/lib/auctions";
import { parseSquadSheet } from "@/lib/auction-rules";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

/**
 * Loads the previous auction's squads from pasted rows ("Team, Player, Mobile, Role, Price").
 * Nothing is saved unless every row is valid.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "load squads");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ text?: unknown }>(request);
  if (!body || typeof body.text !== "string") return badRequest();
  if (body.text.length > 100_000) return NextResponse.json({ error: "That's too much to paste at once." }, { status: 413 });

  const { rows, errors } = parseSquadSheet(body.text, rulesOf(ctx.auction).purse);
  if (errors.length > 0) {
    return NextResponse.json({ error: `${errors.length} problem${errors.length === 1 ? "" : "s"} found. Nothing was imported.`, errors: errors.slice(0, 20) }, { status: 422 });
  }
  const result = await importPreviousSquads(id, rows);
  return respond(result, ctx, { imported: rows.length, teams: new Set(rows.map((row) => row.team.toLowerCase())).size });
}
