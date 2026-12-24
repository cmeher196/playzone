"use client";

import { bidBlocker, maxAffordableBid, squadLimit } from "@/lib/auction-rules";
import type { AuctionView } from "@/lib/auctions";
import type { PlayerStats } from "@/lib/stats";
import { button, money, primary, type AuctionTeamView, type CallFn } from "./shared";
import { PlayerPhoto } from "./PlayersView";
import { PlayerStatsRow } from "./PlayerStats";
import { RtmDialog } from "./RtmDialog";

function canAfford(auction: AuctionView, team: AuctionTeamView, amount: number): string | null {
  return bidBlocker(auction.rules, { purse: team.purse, squadSize: team.players.length, ownerPlays: team.ownerPlays }, amount);
}

export function LivePanel({ auction, canControl, busy, call, stats }: { auction: AuctionView; canControl: boolean; busy: boolean; call: CallFn; stats: Record<string, PlayerStats> }) {
  const { rules } = auction;
  const current = auction.players.find((player) => player.id === auction.currentPlayerId);
  const leader = auction.teams.find((team) => team.id === auction.currentBidTeamId);
  const rtm = auction.rtm;
  const rtmOriginal = rtm && auction.teams.find((team) => team.id === rtm.teamId);
  const rtmLeader = rtm && auction.teams.find((team) => team.id === rtm.leaderTeamId);

  if (!current) {
    return (
      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-8 text-center text-white/50">
        {auction.status === "completed" ? "Auction completed." : "Bring the next player to the block."}
      </div>
    );
  }

  const nextBid = auction.currentBid == null ? current.basePrice : auction.currentBid + rules.increment;
  const playerStats = current.registrationId ? stats[current.registrationId] : undefined;

  return (
    <section key={current.id} className="rounded-3xl border border-amber-300/30 bg-gradient-to-br from-amber-400/15 to-transparent p-4 sm:p-6" data-testid="live-panel">
      <div className="text-xs uppercase tracking-widest text-amber-200/70">On the block · round {auction.round}</div>

      <div className="mt-3 grid gap-5 md:grid-cols-[auto_1fr_auto] md:items-center">
        <PlayerPhoto url={current.photoUrl} name={current.name} className="mx-auto h-52 w-52 rounded-2xl border border-white/10 shadow-xl md:mx-0 md:h-56 md:w-56" />

        <div className="min-w-0 space-y-3" data-testid="player-info">
          <div>
            <h2 className="text-3xl font-black text-white sm:text-4xl" data-testid="player-name">{current.name}</h2>
            <p className="mt-1 text-lg text-white/70" data-testid="player-role">{current.category}</p>
            <p className="mt-1 text-sm text-white/50">
              Base price {money(current.basePrice)}
              {current.smpl1Team ? ` · SMPL 1.0: ${current.smpl1Team}` : ""}
            </p>
            {current.previousTeamName && (
              <p className="mt-1 text-sm text-sky-200">Previously {current.previousTeamName} at {money(current.previousPrice ?? 0)}</p>
            )}
          </div>
          <div>
            <p className="mb-1 text-xs uppercase tracking-wide text-white/40">Career statistics</p>
            <PlayerStatsRow stats={playerStats} full />
          </div>
        </div>

        <div className="rounded-2xl border border-amber-300/30 bg-black/20 p-4 text-center md:min-w-48 md:text-right">
          <p className="text-sm text-white/50">Highest bid</p>
          <p className="text-4xl font-black text-amber-200" data-testid="current-bid">{money(auction.currentBid ?? current.basePrice)}</p>
          <p className="mt-1 text-sm text-white/70" data-testid="leading-team">{leader ? <>🏆 {leader.name}</> : "No bids yet"}</p>
        </div>
      </div>

      {rtm && rtmOriginal && rtmLeader && !canControl && (
        <p className="mt-5 rounded-2xl border border-amber-300/40 bg-amber-400/10 p-4 text-sm text-amber-100">
          🔁 RTM in progress for {current.name}:{" "}
          {rtm.step === "offer" && `${rtmOriginal.name} is deciding whether to use its RTM.`}
          {rtm.step === "raise" && `${rtmOriginal.name} used an RTM. ${rtmLeader.name} can keep the bid or raise it once.`}
          {rtm.step === "match" && `${rtmOriginal.name} can acquire ${current.name} for ${money(rtm.bid)}.`}
        </p>
      )}
      {rtm && canControl && <RtmDialog key={`${rtm.step}-${rtm.bid}`} auction={auction} busy={busy} call={call} />}

      {canControl && !rtm && (
        <>
          <div className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {auction.teams.map((team) => {
              const isLeading = team.id === auction.currentBidTeamId;
              const blocker = isLeading ? "Highest bidder" : canAfford(auction, team, nextBid);
              const maxBid = maxAffordableBid(rules, { purse: team.purse, squadSize: team.players.length, ownerPlays: team.ownerPlays });
              return (
                <button
                  key={team.id}
                  disabled={busy || blocker !== null}
                  title={blocker ?? undefined}
                  onClick={() => call("bid", { teamId: team.id, amount: nextBid })}
                  className={`${button} border border-white/10 bg-white/10 text-left text-white hover:bg-white/15`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span>{team.name}{isLeading ? " · Leading" : ""}</span>
                    <span>Bid {money(nextBid)}</span>
                  </span>
                  <span className="mt-0.5 block text-xs font-normal text-white/50">
                    Purse {money(team.purse)} · max {money(maxBid)} · squad {team.players.length}/{squadLimit(rules, team.ownerPlays)}
                    {blocker && !isLeading ? ` · ${blocker}` : ""}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button disabled={busy || !leader} onClick={() => call("settle", { result: "sold" })} className={primary}>Sold{leader ? ` to ${leader.name}` : ""}</button>
            <button disabled={busy} onClick={() => call("settle", { result: "unsold" })} className={`${button} bg-amber-400 text-amber-950`}>Pass / Unsold</button>
          </div>
        </>
      )}
    </section>
  );
}
