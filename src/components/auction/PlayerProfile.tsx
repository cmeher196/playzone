"use client";

import { useState } from "react";
import Link from "next/link";
import type { AuctionView } from "@/lib/auctions";
import type { PlayerStats } from "@/lib/stats";
import { ghost, money } from "./shared";
import { PlayerEditor } from "./PlayerEditor";
import { PlayerPhoto } from "./PlayersView";
import { PlayerStatsRow } from "./PlayerStats";
import { useAuction } from "./useAuction";

/** One player's profile inside the auction. It follows the live auction, so edits and sales show up at once. */
export function PlayerProfile({ initial, playerId, canControl, stats }: { initial: AuctionView; playerId: string; canControl: boolean; stats?: PlayerStats }) {
  const [auction, setAuction] = useAuction(initial);
  const [editing, setEditing] = useState(false);
  const player = auction.players.find((item) => item.id === playerId);
  if (!player) return <p className="text-sm text-white/50">This player is no longer in the auction.</p>;
  const team = auction.teams.find((item) => item.id === player.soldToTeamId);
  const rows: [string, string | undefined][] = [
    ["Playing role", player.category],
    ["Age", player.age ? String(player.age) : undefined],
    ["SMPL 1.0 team", player.smpl1Team],
    ["Base price", money(player.basePrice)],
    ["Status", player.status === "current" ? "On the block" : player.status],
    ["Sold to", team ? `${team.name} for ${money(player.soldPrice ?? 0)}${player.soldViaRtm ? " (RTM)" : ""}` : undefined],
    ["Released by", player.previousTeamName ? `${player.previousTeamName} (${money(player.previousPrice ?? 0)})` : undefined],
    ["Mobile", canControl ? player.mobile : undefined],
    ["WhatsApp", canControl ? player.whatsapp : undefined],
    ["Flat / apartment", canControl ? player.flat : undefined],
  ];

  return (
    <div className="space-y-5">
      <Link href={`/auctions/${auction.id}/players`} className="text-sm text-white/50 hover:text-white">← All players</Link>
      <div className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:flex-row">
        <PlayerPhoto url={player.photoUrl} name={player.name} className="h-48 w-48 shrink-0 self-center rounded-2xl sm:self-start" />
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{player.name}</h1>
              <p className="text-white/60">{player.category}</p>
            </div>
            {canControl && <button onClick={() => setEditing(true)} className={ghost}>✎ Edit player</button>}
          </div>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {rows.filter(([, value]) => value).map(([name, value]) => (
              <div key={name} className="flex justify-between gap-3 border-b border-white/5 py-1">
                <dt className="text-white/50">{name}</dt>
                <dd className="text-right">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Career statistics</h2>
        <PlayerStatsRow stats={stats} smpl1={auction.smpl1?.[playerId]} full />
      </section>
      {canControl && editing && <PlayerEditor auctionId={auction.id} player={player} onSaved={setAuction} onClose={() => setEditing(false)} />}
    </div>
  );
}
