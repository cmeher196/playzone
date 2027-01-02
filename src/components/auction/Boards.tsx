"use client";

import { maxAffordableBid, squadProgress } from "@/lib/auction-rules";
import type { AuctionView } from "@/lib/auctions";
import { PlayerPhoto } from "../PlayerPhoto";
import { TeamLogo } from "../TeamLogo";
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

type TeamView = AuctionView["teams"][number];

/** A team's players with the base price and what the team paid (the bid), plus the player being bid on right now. */
export function SquadList({
  team,
  auction,
  onEditPlayer,
}: {
  team: TeamView;
  auction: AuctionView;
  /** Organiser only: shows an edit button on every player. */
  onEditPlayer?: (player: TeamView["players"][number]) => void;
}) {
  const bidding = auction.currentPlayerId && auction.currentBidTeamId === team.id
    ? auction.players.find((player) => player.id === auction.currentPlayerId)
    : undefined;
  const poolPlayer = (playerId: string) => auction.players.find((player) => (player.registrationId ?? player.id) === playerId);
  const ownerPlaying = !!team.ownerPlays && !!(team.ownerName || team.ownerId);
  if (team.players.length === 0 && !bidding && !ownerPlaying) return <p className="text-sm text-white/30">No players yet</p>;
  return (
    <div className="text-sm">
      <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 border-b border-white/10 pb-1 text-[11px] uppercase tracking-wide text-white/40">
        <span>Player</span>
        <span className="w-20 text-right">Base</span>
        <span className="w-24 text-right">Bid price</span>
      </div>
      {ownerPlaying && (
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 border-b border-white/5 py-1.5 text-white/80" data-testid="owner-row">
          <span className="flex min-w-0 items-center gap-2">
            <PlayerPhoto url={team.ownerPhotoUrl} name={team.ownerName ?? "Owner"} className="h-7 w-7 shrink-0 rounded-full" />
            <span className="min-w-0">
              <span className="block truncate">{team.ownerName}</span>
              {team.ownerRole && <span className="block text-[10px] text-white/40">{team.ownerRole}</span>}
            </span>
            <span className="rounded bg-sky-400/15 px-1.5 text-[10px] font-semibold text-sky-200">OWNER</span>
          </span>
          <span className="w-20 text-right text-white/30">—</span>
          <span className="w-24 text-right text-white/30">—</span>
        </div>
      )}
      {team.players.map((player) => {
        const pool = poolPlayer(player.playerId);
        const base = player.basePrice ?? (player.retained ? undefined : pool?.basePrice);
        return (
          <div key={player.playerId} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 border-b border-white/5 py-1.5 text-white/80">
            <span className="flex min-w-0 items-center gap-2">
              <PlayerPhoto url={player.photoUrl ?? pool?.photoUrl} name={player.name} className="h-7 w-7 shrink-0 rounded-full" />
              <span className="min-w-0">
              {onEditPlayer && (
                <button onClick={() => onEditPlayer(player)} className="mr-1.5 text-xs text-white/40 hover:text-emerald-300" title={`Edit ${player.name}`} aria-label={`Edit ${player.name}`}>✎</button>
              )}
              {player.name}
              {player.retained && <span className="ml-1.5 rounded bg-emerald-400/15 px-1.5 text-[10px] font-semibold text-emerald-200">RETAINED</span>}
              {pool?.soldViaRtm && <span className="ml-1.5 rounded bg-amber-400/15 px-1.5 text-[10px] font-semibold text-amber-200">RTM</span>}
              </span>
            </span>
            <span className="w-20 text-right text-white/50">{base != null ? money(base) : "—"}</span>
            <span className="w-24 text-right font-medium">{money(player.price)}</span>
          </div>
        );
      })}
      {bidding && (
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 rounded-lg bg-amber-400/10 px-2 py-1.5 text-amber-200">
          <span className="flex min-w-0 items-center gap-2">
            <PlayerPhoto url={bidding.photoUrl} name={bidding.name} className="h-7 w-7 shrink-0 rounded-full" />
            <span>⏳ {bidding.name} <span className="text-[10px] font-semibold uppercase">leading</span></span>
          </span>
          <span className="w-20 text-right">{money(bidding.basePrice)}</span>
          <span className="w-24 text-right font-medium">{money(auction.currentBid ?? bidding.basePrice)}</span>
        </div>
      )}
    </div>
  );
}

export function TeamCards({
  auction,
  detailed = false,
  ownerControls,
  onEditPlayer,
}: {
  auction: AuctionView;
  detailed?: boolean;
  /** Organiser only: renders the owner editor under each team. */
  ownerControls?: (team: TeamView) => React.ReactNode;
  /** Organiser only: edit a player of a team (price, move, remove). */
  onEditPlayer?: (team: TeamView, player: TeamView["players"][number]) => void;
}) {
  const { rules } = auction;
  const live = auction.status !== "setup";
  return (
    <section>
      {!detailed && <h2 className="mb-3 text-lg font-semibold">Teams</h2>}
      <div className={`grid gap-3 sm:grid-cols-2 ${detailed ? "" : "lg:grid-cols-3"}`}>
        {auction.teams.length === 0 && <p className="text-sm text-white/40">No teams yet.</p>}
        {auction.teams.map((team) => {
          const locked = team.retention?.status === "locked";
          const progress = squadProgress(rules, team);
          const squad = progress.filled;
          const maxBid = maxAffordableBid(rules, { purse: team.purse, squadSize: squad, ownerPlays: team.ownerPlays });
          const spent = team.initialPurse - team.purse;
          return (
            <div key={team.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex min-w-0 items-center gap-2.5 font-semibold">
                  <TeamLogo url={team.logoUrl} name={team.name} className="h-10 w-10" />
                  <span className="truncate">{team.name}</span>
                </h3>
                <span className="text-emerald-300">{money(team.purse)}</span>
              </div>
              {team.ownerName || team.ownerMobile || team.ownerPlays ? (
                <div className="mt-3 flex items-center gap-3 rounded-xl bg-white/[0.04] p-2.5" data-testid="team-owner">
                  <PlayerPhoto url={team.ownerPhotoUrl} name={team.ownerName ?? "Owner"} className="h-14 w-14 shrink-0 rounded-full" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-300">Owner</p>
                    <p className="truncate text-xl font-bold leading-tight">{team.ownerName ?? team.ownerMobile ?? ""}</p>
                    <p className="text-xs text-white/40">{team.ownerPlays ? `Plays · team of ${progress.teamSize} with the owner` : "Not playing"}</p>
                  </div>
                </div>
              ) : null}
              <div className="mt-2" data-testid="squad-progress">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-medium text-white/80">Auction squad {progress.filled}/{progress.target}</span>
                  <span className="text-white/50">
                    {progress.toBuy > 0 ? `${progress.toBuy} to buy` : "Squad complete"}
                    {progress.retained > 0 ? ` · ${progress.retained} retained` : ""}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${Math.min(100, (progress.filled / Math.max(1, progress.target)) * 100)}%` }} />
                </div>
                {detailed && spent > 0 && <p className="mt-1 text-xs text-white/40">Spent {money(spent)}</p>}
              </div>
              {auction.rulesFormat && (locked || live) && (
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-amber-200">
                    RTM {team.rtmLeft ?? 0}/{team.rtmTotal ?? 0}
                  </span>
                  {live && <span className="rounded-full bg-white/10 px-2 py-0.5 text-white/70">Max bid {money(maxBid)}</span>}
                </div>
              )}
              <div className="mt-3">
                <SquadList team={team} auction={auction} onEditPlayer={onEditPlayer ? (player) => onEditPlayer(team, player) : undefined} />
              </div>
              {ownerControls?.(team)}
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
