"use client";

import { useState } from "react";
import { bidBlocker, maxAffordableBid } from "@/lib/auction-rules";
import type { AuctionView } from "@/lib/auctions";
import { button, field, ghost, money, primary, type AuctionTeamView, type CallFn } from "./shared";

function canAfford(auction: AuctionView, team: AuctionTeamView, amount: number): string | null {
  return bidBlocker(auction.rules, { purse: team.purse, squadSize: team.players.length, ownerPlays: team.ownerPlays }, amount);
}

/** Teams that could use an RTM on the player on the block right now. */
function rtmTeams(auction: AuctionView): AuctionTeamView[] {
  const player = auction.players.find((item) => item.id === auction.currentPlayerId);
  if (!player || auction.rtm || auction.currentBid == null) return [];
  return auction.teams.filter(
    (team) =>
      player.previousTeamId === team.id &&
      (team.rtmLeft ?? 0) > 0 &&
      auction.currentBidTeamId !== team.id &&
      canAfford(auction, team, auction.currentBid!) === null,
  );
}

export function LivePanel({ auction, canControl, busy, call }: { auction: AuctionView; canControl: boolean; busy: boolean; call: CallFn }) {
  const { rules } = auction;
  const current = auction.players.find((player) => player.id === auction.currentPlayerId);
  const leader = auction.teams.find((team) => team.id === auction.currentBidTeamId);
  const rtm = auction.rtm;
  const rtmOriginal = rtm && auction.teams.find((team) => team.id === rtm.teamId);
  const rtmLeader = rtm && auction.teams.find((team) => team.id === rtm.leaderTeamId);
  const [raiseSteps, setRaiseSteps] = useState(1);

  if (!current) {
    return (
      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-8 text-center text-white/50">
        {auction.status === "completed" ? "Auction completed." : "Bring the next player to the block."}
      </div>
    );
  }

  const nextBid = auction.currentBid == null ? current.basePrice : auction.currentBid + rules.increment;
  const rtmOptions = rtmTeams(auction);

  function sell() {
    if (rtmOptions.length > 0) {
      const names = rtmOptions.map((team) => team.name).join(", ");
      if (!window.confirm(`${names} can still use an RTM on ${current!.name}. Sell without it?`)) return;
    }
    call("settle", { result: "sold" });
  }

  return (
    <section className="rounded-3xl border border-amber-300/30 bg-gradient-to-br from-amber-400/15 to-transparent p-6">
      <div className="text-xs uppercase tracking-widest text-amber-200/70">Current player · {current.category} · round {auction.round}</div>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-4xl font-black text-white">{current.name}</h2>
          <p className="mt-2 text-white/60">Base price {money(current.basePrice)}</p>
          {current.previousTeamName && (
            <p className="mt-1 text-sm text-sky-200">Previously {current.previousTeamName} at {money(current.previousPrice ?? 0)}</p>
          )}
        </div>
        <div className="text-right">
          <p className="text-sm text-white/50">Current bid</p>
          <p className="text-4xl font-black text-amber-200">{money(auction.currentBid ?? current.basePrice)}</p>
          <p className="text-sm text-white/60">{leader ? `${leader.name} is leading` : "Opening bid"}</p>
        </div>
      </div>

      {rtm && rtmOriginal && rtmLeader ? (
        <div className="mt-6 space-y-3 rounded-2xl border border-amber-300/40 bg-amber-400/10 p-4">
          <p className="font-semibold text-amber-100">🔁 RTM used by {rtmOriginal.name}</p>
          {rtm.step === "raise" ? (
            <>
              <p className="text-sm text-white/70">{rtmLeader.name} is the highest bidder at {money(rtm.bid)} and gets one final chance to raise.</p>
              {canControl && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-sm text-white/70">
                    Raise by
                    <input type="number" min={1} value={raiseSteps} onChange={(event) => setRaiseSteps(Math.max(1, Number(event.target.value) || 1))} className={`${field} w-20 py-1.5`} />
                    × {money(rules.increment)}
                  </label>
                  <button
                    disabled={busy || canAfford(auction, rtmLeader, rtm.bid + raiseSteps * rules.increment) !== null}
                    title={canAfford(auction, rtmLeader, rtm.bid + raiseSteps * rules.increment) ?? undefined}
                    onClick={() => call("rtm", { action: "raise", amount: rtm.bid + raiseSteps * rules.increment })}
                    className={primary}
                  >
                    Raise to {money(rtm.bid + raiseSteps * rules.increment)}
                  </button>
                  <button disabled={busy} onClick={() => call("rtm", { action: "raise", amount: null })} className={ghost}>Keep {money(rtm.bid)}</button>
                </div>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-white/70">
                {rtmOriginal.name} can match {money(rtm.bid)} to get {current.name}, or decline and let {rtmLeader.name} have him. The RTM is used either way.
              </p>
              {canControl && (
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy || canAfford(auction, rtmOriginal, rtm.bid) !== null} title={canAfford(auction, rtmOriginal, rtm.bid) ?? undefined} onClick={() => call("rtm", { action: "decide", decision: "match" })} className={primary}>
                    Match {money(rtm.bid)}
                  </button>
                  <button disabled={busy} onClick={() => call("rtm", { action: "decide", decision: "decline" })} className={`${button} bg-amber-400 text-amber-950`}>Decline</button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        canControl && (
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
                      Purse {money(team.purse)} · max {money(maxBid)} · {team.players.length}/{team.ownerPlays ? rules.maxSquadOwnerPlays : rules.maxSquad}
                      {blocker && !isLeading ? ` · ${blocker}` : ""}
                    </span>
                  </button>
                );
              })}
            </div>
            {rtmOptions.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300/30 bg-amber-400/10 p-3 text-sm">
                <span className="text-amber-100">RTM available:</span>
                {rtmOptions.map((team) => (
                  <button key={team.id} disabled={busy} onClick={() => call("rtm", { action: "exercise", teamId: team.id })} className={`${button} bg-amber-400 text-amber-950`}>
                    {team.name} · use RTM ({team.rtmLeft} left)
                  </button>
                ))}
              </div>
            )}
          </>
        )
      )}

      {canControl && !rtm && (
        <div className="mt-5 flex flex-wrap gap-2">
          <button disabled={busy || !leader} onClick={sell} className={primary}>Sold{leader ? ` to ${leader.name}` : ""}</button>
          <button disabled={busy} onClick={() => call("settle", { result: "unsold" })} className={`${button} bg-amber-400 text-amber-950`}>Pass / Unsold</button>
        </div>
      )}
    </section>
  );
}
