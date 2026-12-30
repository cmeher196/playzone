"use client";

import { useState } from "react";
import type { AuctionView } from "@/lib/auctions";
import { TeamCards } from "./Boards";
import { OwnerControls } from "./OwnerControls";
import { AddToTeam, SquadEditDialog } from "./SquadEditor";
import { useAuction } from "./useAuction";
import { useAuctionCall } from "./useAuctionCall";

/** The teams in this auction with their squads: base price and bid price for every player. */
export function TeamsView({ initial, canControl }: { initial: AuctionView; canControl: boolean }) {
  const [auction, setAuction] = useAuction(initial);
  const { call, busy, error } = useAuctionCall(auction.id, setAuction);
  const [editing, setEditing] = useState<{ teamId: string; playerId: string } | null>(null);
  const isSetup = auction.status === "setup";

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Teams</h1>
        <p className="mt-1 text-sm text-white/50">{auction.teams.length} teams in {auction.name}</p>
      </div>
      {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      <TeamCards
        auction={auction}
        detailed
        ownerControls={
          canControl
            ? (team) => (
                <>
                  <OwnerControls auctionId={auction.id} key={`${team.id}-${team.ownerMobile ?? ""}`} team={team} busy={busy} onPatch={(body) => call("teams", body, "PATCH")} />
                  {!isSetup && <AddToTeam auction={auction} team={team} busy={busy} call={call} />}
                </>
              )
            : undefined
        }
        onEditPlayer={canControl && !isSetup ? (team, player) => setEditing({ teamId: team.id, playerId: player.playerId }) : undefined}
      />
      {editing && (() => {
        const team = auction.teams.find((item) => item.id === editing.teamId);
        const player = team?.players.find((item) => item.playerId === editing.playerId);
        return team && player ? <SquadEditDialog key={`${team.id}-${player.playerId}-${player.price}`} auction={auction} team={team} player={player} busy={busy} call={call} onClose={() => setEditing(null)} /> : null;
      })()}
    </div>
  );
}
