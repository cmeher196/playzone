"use client";

import { maxAffordableBid, vacantSlots } from "@/lib/auction-rules";
import type { AuctionView } from "@/lib/auctions";
import { money } from "./shared";

/** Players released by their teams: how many, and what they were bought for. */
export function BucketCard({ auction }: { auction: AuctionView }) {
  const { bucket } = auction;
  if (bucket.count === 0) return null;
  return (
    <section className="rounded-3xl border border-sky-300/20 bg-sky-400/[0.04] p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-sky-100">Left-out bucket</h2>
          <p className="text-xs text-white/50">Players released by their teams, now in the auction pool.</p>
        </div>
        <div className="flex gap-6 text-right">
          <div>
            <p className="text-xs text-white/50">Players</p>
            <p className="text-2xl font-black text-sky-100">{bucket.count}</p>
          </div>
          <div>
            <p className="text-xs text-white/50">Previous price total</p>
            <p className="text-2xl font-black text-sky-100">{money(bucket.totalPrice)}</p>
          </div>
        </div>
      </div>
      {auction.status !== "setup" && <p className="mt-2 text-xs text-white/50">{bucket.remaining} still to be sold.</p>}
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {bucket.byTeam.map((entry) => (
          <div key={entry.teamId} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm">
            <span>{entry.teamName}</span>
            <span className="text-white/60">
              {entry.count} · {money(entry.totalPrice)}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function TeamCards({ auction }: { auction: AuctionView }) {
  const { rules } = auction;
  const live = auction.status !== "setup";
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Teams</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {auction.teams.length === 0 && <p className="text-sm text-white/40">No teams yet.</p>}
        {auction.teams.map((team) => {
          const locked = team.retention?.status === "locked";
          const squad = team.players.length;
          const maxBid = maxAffordableBid(rules, { purse: team.purse, squadSize: squad, ownerPlays: team.ownerPlays });
          return (
            <div key={team.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{team.name}</h3>
                <span className="text-emerald-300">{money(team.purse)}</span>
              </div>
              <p className="mt-1 text-xs text-white/40">
                {team.ownerName || team.ownerMobile ? `Owner ${team.ownerName ?? team.ownerMobile}${team.ownerPlays ? " (plays)" : ""} · ` : ""}
                {squad}/{team.ownerPlays ? rules.maxSquadOwnerPlays : rules.maxSquad} players
                {auction.rulesFormat && vacantSlots(rules, squad) > 0 ? ` · ${vacantSlots(rules, squad)} more needed` : ""}
              </p>
              {auction.rulesFormat && (locked || live) && (
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-200">
                    RTM {team.rtmLeft ?? 0}/{team.rtmTotal ?? 0}
                  </span>
                  {live && <span className="rounded-full bg-white/10 px-2 py-0.5 text-white/70">Max bid {money(maxBid)}</span>}
                </div>
              )}
              <div className="mt-3 space-y-1 text-sm text-white/70">
                {team.players.length ? (
                  team.players.map((player) => (
                    <div key={player.playerId} className="flex justify-between gap-2">
                      <span>
                        {player.name}
                        {player.retained && <span className="ml-1.5 rounded bg-emerald-400/15 px-1.5 text-[10px] font-semibold text-emerald-200">RETAINED</span>}
                      </span>
                      <span>{money(player.price)}</span>
                    </div>
                  ))
                ) : (
                  <span className="text-white/30">No players yet</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function PoolList({ auction }: { auction: AuctionView }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold">Auction pool ({auction.players.length})</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {auction.players.length === 0 && <p className="text-sm text-white/40">No players in the pool yet.</p>}
        {auction.players.map((player) => (
          <div key={player.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <span>
              <span className="block text-sm">{player.name}</span>
              <span className="text-xs text-white/40">
                {player.category} · base {money(player.basePrice)}
                {player.previousTeamName ? ` · was ${player.previousTeamName} ${money(player.previousPrice ?? 0)}` : ""}
              </span>
            </span>
            <span
              className={`shrink-0 text-xs font-semibold ${
                player.status === "sold" ? "text-emerald-300" : player.status === "unsold" ? "text-amber-300" : player.status === "current" ? "text-sky-300" : "text-white/40"
              }`}
            >
              {player.status === "sold" ? `Sold ${money(player.soldPrice ?? 0)}${player.soldViaRtm ? " (RTM)" : ""}` : player.status}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
