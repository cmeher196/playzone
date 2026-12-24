"use client";

import { useState } from "react";
import { bidBlocker } from "@/lib/auction-rules";
import type { AuctionView } from "@/lib/auctions";
import { button, field, ghost, money, primary, type CallFn } from "./shared";

/**
 * The RTM popups, one per step, shown to whoever runs the auction (they act for the teams):
 *  offer  - the previous team uses its RTM or skips it
 *  raise  - the highest bidder keeps the bid or raises it once
 *  match  - the previous team accepts or rejects the final bid
 */
export function RtmDialog({ auction, busy, call }: { auction: AuctionView; busy: boolean; call: CallFn }) {
  const rtm = auction.rtm!;
  const { rules } = auction;
  const player = auction.players.find((item) => item.id === rtm.playerId);
  const previous = auction.teams.find((team) => team.id === rtm.teamId);
  const leader = auction.teams.find((team) => team.id === rtm.leaderTeamId);
  const [raising, setRaising] = useState(false);
  const [amountText, setAmountText] = useState(String(rtm.bid + rules.increment));
  if (!player || !previous || !leader) return null;

  const amount = Number(amountText.replace(/[₹,\s]/g, ""));
  const raiseProblem = (() => {
    if (!Number.isInteger(amount) || amount <= rtm.bid) return `Enter more than ${money(rtm.bid)}`;
    if ((amount - rtm.bid) % rules.increment !== 0) return `Raise in steps of ${money(rules.increment)}`;
    return bidBlocker(rules, { purse: leader.purse, squadSize: leader.players.length, ownerPlays: leader.ownerPlays }, amount);
  })();
  const acceptBlocker = bidBlocker(rules, { purse: previous.purse, squadSize: previous.players.length, ownerPlays: previous.ownerPlays }, rtm.bid);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Right to match" data-testid="rtm-dialog">
      <div className="w-full max-w-md space-y-4 rounded-3xl border border-amber-300/40 bg-[var(--page-bg)] p-6 shadow-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-200/80">🔁 Right to match · {player.name}</p>

        {rtm.step === "offer" && (
          <>
            <h2 className="text-xl font-bold">
              {previous.name} has the RTM opportunity for {player.name}. Would you like to exercise RTM?
            </h2>
            <p className="text-sm text-white/60">
              Highest bid {money(rtm.bid)} by {leader.name}. {previous.name} has {previous.rtmLeft ?? 0} RTM left.
            </p>
            <div className="flex flex-wrap gap-2">
              <button disabled={busy} onClick={() => call("rtm", { action: "offer", decision: "exercise" })} className={primary}>Yes – Use RTM</button>
              <button disabled={busy} onClick={() => call("rtm", { action: "offer", decision: "skip" })} className={ghost}>No – Skip RTM</button>
            </div>
            <p className="text-xs text-white/40">Skipping sells {player.name} to {leader.name} for {money(rtm.bid)}.</p>
          </>
        )}

        {rtm.step === "raise" && (
          <>
            <h2 className="text-xl font-bold">{previous.name} used an RTM. {leader.name}, keep your bid or raise it once?</h2>
            <p className="text-sm text-white/60">
              Current bid {money(rtm.bid)} · {leader.name} purse {money(leader.purse)}. {previous.name} has {previous.rtmLeft ?? 0} RTM left. This is the only raise allowed.
            </p>
            {raising ? (
              <div className="space-y-2">
                <label className="block text-sm text-white/70">
                  New bid amount
                  <input autoFocus inputMode="numeric" value={amountText} onChange={(event) => setAmountText(event.target.value)} className={`${field} mt-1 w-full`} aria-label="New bid amount" />
                </label>
                {raiseProblem && <p className="text-sm text-rose-300">{raiseProblem}</p>}
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy || raiseProblem !== null} onClick={() => call("rtm", { action: "raise", amount })} className={primary}>Raise to {Number.isInteger(amount) ? money(amount) : "…"}</button>
                  <button disabled={busy} onClick={() => setRaising(false)} className={ghost}>Back</button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button disabled={busy} onClick={() => call("rtm", { action: "raise", amount: null })} className={primary}>Keep existing bid</button>
                <button disabled={busy} onClick={() => setRaising(true)} className={`${button} bg-amber-400 text-amber-950`}>Increase bid</button>
              </div>
            )}
          </>
        )}

        {rtm.step === "match" && (
          <>
            <h2 className="text-xl font-bold">
              {player.name} is available for {money(rtm.bid)}. {previous.name}, do you want to acquire this player?
            </h2>
            <p className="text-sm text-white/60">
              Accept: {previous.name} pays {money(rtm.bid)} and {leader.name} pays nothing. Reject: {leader.name} gets {player.name} for {money(rtm.bid)}. The RTM stays used either way.
            </p>
            {acceptBlocker && <p className="text-sm text-rose-300">{previous.name} can&apos;t accept: {acceptBlocker}.</p>}
            <div className="flex flex-wrap gap-2">
              <button disabled={busy || acceptBlocker !== null} onClick={() => call("rtm", { action: "decide", decision: "match" })} className={primary}>Accept</button>
              <button disabled={busy} onClick={() => call("rtm", { action: "decide", decision: "decline" })} className={`${button} bg-amber-400 text-amber-950`}>Reject</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
