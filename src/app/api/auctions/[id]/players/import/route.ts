import { NextResponse } from "next/server";
import { applyPlayerImport, importPlayers, type ImportAccount } from "@/lib/auctions";
import { parsePlayerImport } from "@/lib/player-import";
import { playerPhotoUrl } from "@/lib/photo-url";
import { findByMobile } from "@/lib/registrations";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

/**
 * Organiser / admin only: adds players to the pool from the rows of a CSV or Excel sheet, for when
 * registration didn't reach everyone. With `dryRun` nothing is saved; the answer says what would happen.
 * Nothing is imported unless every row is valid. Rows whose mobile is already registered are linked
 * to that account, so their photo, stats and profile are the real ones.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "import players");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ rows?: unknown; dryRun?: unknown }>(request);
  if (!body || !Array.isArray(body.rows) || body.rows.length > 5000) return badRequest();
  if (!body.rows.every((row) => Array.isArray(row) && row.length <= 30 && row.every((cell) => ["string", "number"].includes(typeof cell) || cell == null))) return badRequest();

  const { rows, errors } = parsePlayerImport(body.rows as string[][]);
  if (errors.length > 0) {
    return NextResponse.json({ error: `${errors.length} problem${errors.length === 1 ? "" : "s"} found. Nothing was imported.`, errors: errors.slice(0, 25) }, { status: 422 });
  }

  const accounts = new Map<string, ImportAccount>();
  for (const row of rows) {
    const account = await findByMobile(row.mobile);
    if (account) {
      accounts.set(row.mobile, { id: account.id, name: account.name, playerType: account.playerType, age: account.age, flat: account.flat, smpl1Team: account.smpl1Team, photoUrl: playerPhotoUrl(account) });
    }
  }

  if (body.dryRun === true) {
    if (ctx.auction.status !== "setup") return NextResponse.json({ error: "Players can only be imported before the auction starts." }, { status: 409 });
    const summary = applyPlayerImport(structuredClone(ctx.auction), rows, accounts);
    return NextResponse.json({ dryRun: true, ...summary, total: rows.length });
  }

  const { result, summary } = await importPlayers(id, rows, accounts);
  return respond(result, ctx, { ...summary, total: rows.length });
}
