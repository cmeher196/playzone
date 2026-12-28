import { NextResponse } from "next/server";
import { listPlayers } from "@/lib/registrations";
import { playerPhotoUrl } from "@/lib/photo-url";
import { loadAuctionAsOrganiser } from "@/lib/auction-api";

export const runtime = "nodejs";

/** Organiser search of registered players by name or mobile number, for picking someone to add. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const ctx = await loadAuctionAsOrganiser(id, "search players");
  if (ctx instanceof NextResponse) return ctx;
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase();
  if (query.length < 2) return NextResponse.json({ people: [] });
  const digits = query.replace(/\D/g, "");
  const people = (await listPlayers())
    .filter((player) => player.role !== "guest" && player.role !== "admin")
    .filter((player) => player.name.toLowerCase().includes(query) || (digits.length >= 3 && player.mobile.includes(digits)))
    .slice(0, 8)
    .map((player) => ({
      id: player.id,
      name: player.name,
      mobile: player.mobile,
      role: player.playerType,
      photoUrl: playerPhotoUrl(player),
    }));
  return NextResponse.json({ people });
}
