"use client";

import { useState } from "react";
import type { AuctionView } from "@/lib/auctions";
import { TeamCards } from "./Boards";
import { OwnerControls } from "./OwnerControls";
import { useAuction } from "./useAuction";

/** The teams in this auction with their squads: base price and bid price for every player. */
export function TeamsView({ initial, canControl }: { initial: AuctionView; canControl: boolean }) {
  const [auction, setAuction] = useAuction(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function patchTeam(body: { teamId: string; ownerMobile?: string | null; ownerPlays?: boolean }) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/auctions/${auction.id}/teams`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await response.json().catch(() => ({}))) as { auction?: AuctionView; error?: string };
      if (response.ok && data.auction) setAuction(data.auction);
      else setError(data.error ?? "Could not save the owner.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Teams</h1>
        <p className="mt-1 text-sm text-white/50">{auction.teams.length} teams in {auction.name}</p>
      </div>
      {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      <TeamCards auction={auction} detailed ownerControls={canControl ? (team) => <OwnerControls key={`${team.id}-${team.ownerMobile ?? ""}`} team={team} busy={busy} onPatch={patchTeam} /> : undefined} />
    </div>
  );
}
