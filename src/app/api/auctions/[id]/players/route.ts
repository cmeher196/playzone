import { NextResponse } from "next/server";
import { addPoolPlayer, removePoolPlayer } from "@/lib/auctions";
import { findById, findByMobile } from "@/lib/registrations";
import { playerPhotoUrl } from "@/lib/photo-url";
import { PLAYER_TYPES } from "@/lib/validation";
import { badRequest, loadAuctionAsOrganiser, readJson, respond } from "@/lib/auction-api";

export const runtime = "nodejs";

const MOBILE = /^[6-9]\d{9}$/;

/**
 * The organiser adds someone to the pool by hand, before or during the auction: either a registered player
 * (by account id) or a name typed in. Owners and retained players are refused, they belong to their team.
 * Players otherwise join through the public registration form (api/auctions/[id]/register).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "add players");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<Record<string, unknown>>(request);
  if (!body) return badRequest();

  let basePrice: number | undefined;
  if (body.basePrice !== undefined && body.basePrice !== "") {
    if (typeof body.basePrice !== "number" || !Number.isInteger(body.basePrice) || body.basePrice < 0 || body.basePrice > 10_000_000) {
      return NextResponse.json({ error: "Base price must be a whole number of rupees." }, { status: 422 });
    }
    basePrice = body.basePrice;
  }

  if (typeof body.registrationId === "string" && body.registrationId) {
    const account = await findById(body.registrationId);
    if (!account) return NextResponse.json({ error: "No registered player with that id." }, { status: 404 });
    return respond(
      await addPoolPlayer(id, {
        registrationId: account.id,
        name: account.name,
        mobile: account.mobile,
        category: account.playerType ?? "All-Rounder",
        basePrice,
        age: account.age,
        flat: account.flat,
        smpl1Team: account.smpl1Team,
        photoUrl: playerPhotoUrl(account),
      }),
      ctx,
    );
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
  if (name.length < 2) return NextResponse.json({ error: "Enter the player's name." }, { status: 422 });
  const mobile = typeof body.mobile === "string" && body.mobile.trim() ? body.mobile.trim() : undefined;
  if (mobile && !MOBILE.test(mobile)) return NextResponse.json({ error: "Enter a valid 10-digit mobile number." }, { status: 422 });
  const category = (PLAYER_TYPES as readonly string[]).includes(body.category as string) ? (body.category as string) : "All-Rounder";
  // A number that already has an account links to it, so stats, photo and owner checks all line up.
  const account = mobile ? await findByMobile(mobile) : undefined;
  return respond(
    await addPoolPlayer(id, {
      registrationId: account?.id,
      name: account?.name ?? name,
      mobile,
      category: account?.playerType ?? category,
      basePrice,
      age: account?.age,
      flat: account?.flat,
      smpl1Team: account?.smpl1Team,
      photoUrl: account ? playerPhotoUrl(account) : undefined,
    }),
    ctx,
  );
}

/** Takes someone out of the pool (before or during the auction), unless he is on the block or sold. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "remove players");
  if (ctx instanceof NextResponse) return ctx;
  const body = await readJson<{ registrationId?: unknown; playerId?: unknown }>(request);
  const target = typeof body?.playerId === "string" ? body.playerId : typeof body?.registrationId === "string" ? body.registrationId : null;
  if (!target) return badRequest();
  return respond(await removePoolPlayer(id, target), ctx);
}
