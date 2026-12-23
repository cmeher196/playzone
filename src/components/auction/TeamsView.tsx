"use client";

import type { AuctionView } from "@/lib/auctions";
import { TeamCards } from "./Boards";
import { useAuction } from "./useAuction";

/** The teams in this auction with their squads: base price and bid price for every player. */
export function TeamsView({ initial }: { initial: AuctionView }) {
  const [auction] = useAuction(initial);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Teams</h1>
        <p className="mt-1 text-sm text-white/50">{auction.teams.length} teams in {auction.name}</p>
      </div>
      <TeamCards auction={auction} detailed />
    </div>
  );
}
