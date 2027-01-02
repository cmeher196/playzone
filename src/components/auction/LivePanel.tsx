"use client";

import { TeamLogo } from "../TeamLogo";
import { useState } from "react";
import { bidBlocker, maxAffordableBid, roundSummary, squadProgress } from "@/lib/auction-rules";
import type { AuctionView } from "@/lib/auctions";
import type { PlayerStats } from "@/lib/stats";
import { highScoreText } from "./PlayerStats";
import { button, ghost, money, primary, type AuctionTeamView, type CallFn } from "./shared";
import { PlayerPhoto } from "../PlayerPhoto";
import { RtmDialog } from "./RtmDialog";
import { PlayerDraw, type DrawCandidate } from "./PlayerDraw";

function canAfford(auction: AuctionView, team: AuctionTeamView, amount: number): string | null {
  return bidBlocker(auction.rules, { purse: team.purse, squadSize: team.players.length, ownerPlays: team.ownerPlays }, amount);
}


/** One big readable figure, for the projector-style stat row. */
function StatTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0 rounded-2xl bg-black/25 px-3 py-2.5">
      <p className="truncate text-xs text-white/50">{label}</p>
      <p className="mt-0.5 truncate font-mono text-xl font-bold sm:text-2xl">{value}</p>
    </div>
  );
}

export function LivePanel({
  auction,
  canControl,
  busy,
  call,
  stats,
  profiles,
  animateInitial = false,
}: {
  auction: AuctionView;
  canControl: boolean;
  busy: boolean;
  call: CallFn;
  stats: Record<string, PlayerStats>;
  profiles: Record<string, { battingHand?: string; bowlingStyle?: string }>;
  /** True when this screen was opened during setup, so the very first player is drawn with the animation too. */
  animateInitial?: boolean;
}) {
  const { rules } = auction;
  // Every screen plays the draw when a different player arrives on the block. The organiser's screen starts it
  // the moment "Bring next player" is pressed, so the wait for the server is part of the shuffle.
  const [seenId, setSeenId] = useState<string | undefined>(animateInitial ? undefined : auction.currentPlayerId);
  const [drawing, setDrawing] = useState(false);
  const [requested, setRequested] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  if (auction.currentPlayerId && auction.currentPlayerId !== seenId) {
    setSeenId(auction.currentPlayerId);
    setDrawing(true);
  } else if (!auction.currentPlayerId && seenId) {
    setSeenId(undefined);
  }
  const current = auction.players.find((player) => player.id === auction.currentPlayerId);
  const leader = auction.teams.find((team) => team.id === auction.currentBidTeamId);
  const rtm = auction.rtm;
  const rtmOriginal = rtm && auction.teams.find((team) => team.id === rtm.teamId);
  const rtmLeader = rtm && auction.teams.find((team) => team.id === rtm.leaderTeamId);


  const toCandidate = (player: AuctionView["players"][number]): DrawCandidate => ({ id: player.id, name: player.name, category: player.category, photoUrl: player.photoUrl });
  if (drawing || requested) {
    return (
      <PlayerDraw
        pool={auction.players.filter((player) => player.status !== "sold").map(toCandidate)}
        target={drawing && current ? toCandidate(current) : undefined}
        onDone={() => {
          setDrawing(false);
          setRequested(false);
        }}
      />
    );
  }

  if (!current) {
    const last = auction.lastResult;
    const summary = roundSummary(auction);
    const roundOver = summary.over && auction.status === "live" && !auction.rtm;
    const left = summary.waiting;
    async function drawWith(path: string, body?: unknown) {
      setRequested(true);
      const result = await call(path, body);
      if (!result.ok || !result.data.auction?.currentPlayerId) setRequested(false);
    }
    return (
      <section className="space-y-5 rounded-3xl border border-white/10 bg-white/[0.03] p-8 text-center" data-testid="between-players">
        {last && (
          <div className={`mx-auto max-w-xl rounded-2xl border p-5 ${last.result === "sold" ? "border-emerald-400/40 bg-emerald-400/10" : "border-amber-300/40 bg-amber-400/10"}`} data-testid="last-result">
            <p className={`text-xs font-bold uppercase tracking-[0.3em] ${last.result === "sold" ? "text-emerald-300" : "text-amber-300"}`}>
              {last.result === "sold" ? (last.viaRtm ? "Sold via RTM" : "Sold") : "Unsold"}
            </p>
            <p className="mt-1 text-3xl font-black">{last.name}</p>
            {last.result === "sold" && last.teamName && last.price != null && (
              <p className="mt-1 text-lg text-white/70">
                to <b className="text-white">{last.teamName}</b> for <b className="font-mono text-amber-300">{money(last.price)}</b>
              </p>
            )}
          </div>
        )}

        {roundOver && (
          <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-sky-300/30 bg-sky-400/10 p-5" data-testid="round-summary">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-sky-300">Round {summary.round} complete</p>
            <div className="grid grid-cols-3 gap-2">
              <StatTile label="Sold this round" value={summary.soldThisRound} />
              <StatTile label="Unsold" value={summary.unsoldNames.length} />
              <StatTile label="Sold so far" value={`${summary.soldTotal}/${summary.total}`} />
            </div>
            <p className="text-sm text-white/60">
              {summary.unsoldNames.length} player{summary.unsoldNames.length === 1 ? "" : "s"} didn&apos;t get a bid: {summary.unsoldNames.slice(0, 12).join(", ")}
              {summary.unsoldNames.length > 12 ? ` and ${summary.unsoldNames.length - 12} more` : ""}.
            </p>
            {canControl ? (
              confirmEnd ? (
                <div className="space-y-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-100">
                  <p>Complete the auction? The {summary.unsoldNames.length} unsold player{summary.unsoldNames.length === 1 ? "" : "s"} will stay unsold.</p>
                  <div className="flex justify-center gap-2">
                    <button disabled={busy} onClick={() => call("round", { action: "complete" })} className={`${button} bg-rose-500 text-white hover:bg-rose-400`} data-testid="confirm-complete">Yes, complete the auction</button>
                    <button onClick={() => setConfirmEnd(false)} className={ghost}>Back</button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap justify-center gap-2">
                  <button disabled={busy} onClick={() => void drawWith("round", { action: "continue" })} className={`${primary} px-6 py-3 text-base`} data-testid="continue-round">
                    🔁 Continue with round {summary.round + 1}
                  </button>
                  <button disabled={busy} onClick={() => setConfirmEnd(true)} className={`${ghost} px-6 py-3 text-base`} data-testid="complete-auction">
                    🏁 Complete auction
                  </button>
                </div>
              )
            ) : (
              <p className="text-sm text-white/50">Waiting for the organiser to continue with round {summary.round + 1} or complete the auction…</p>
            )}
          </div>
        )}

        {!roundOver && (auction.status === "completed" ? (
          <p className="text-white/50">Auction completed.</p>
        ) : auction.rtm ? (
          <p className="text-white/50">Right to match in progress…</p>
        ) : canControl ? (
          <div className="space-y-2">
            {left > 0 ? (
              <button disabled={busy} onClick={() => void drawWith("start")} className={`${primary} px-8 py-4 text-lg`} data-testid="bring-next">
                🎲 Bring next player
              </button>
            ) : (
              <button disabled={busy} onClick={() => call("round", { action: "complete" })} className={`${primary} px-8 py-4 text-lg`} data-testid="bring-next">
                🏁 Complete auction
              </button>
            )}
            <p className="text-xs text-white/40">
              {left > 0 ? `${left} player${left === 1 ? "" : "s"} left in the bucket. The next one is picked at random.` : "Every player has been sold."}
            </p>
          </div>
        ) : (
          <p className="text-white/50">{last ? "Waiting for the organiser to bring the next player…" : "Bring the next player to the block."}</p>
        ))}
      </section>
    );
  }

  const nextBid = auction.currentBid == null ? current.basePrice : auction.currentBid + rules.increment;
  const playerStats = current.registrationId ? stats[current.registrationId] : undefined;
  const smpl1 = auction.smpl1?.[current.id];
  const profile = current.registrationId ? profiles[current.registrationId] : undefined;
  const details = [profile?.battingHand && `${profile.battingHand} bat`, profile?.bowlingStyle, current.age ? `Age ${current.age}` : undefined].filter(Boolean).join(" · ");
  const lot = auction.players.findIndex((player) => player.id === current.id) + 1;
  const soldCount = auction.players.filter((player) => player.status === "sold").length;
  const leaderProgress = leader && squadProgress(rules, leader);

  const lastResult = auction.lastResult;
  const stat = (label: string, value: string | number) => <StatTile key={label} label={label} value={value} />;

  return (
    <section key={current.id} className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]" data-testid="live-panel">
      {/* Stage: the player on the block, his stats, the bid and the organiser's actions */}
      <div className="flex min-w-0 flex-col gap-4 rounded-3xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-300">
          On the block · Lot #{lot} of {auction.players.length} · Round {auction.round} · Sold {soldCount}
        </p>

        <div className="grid gap-5 sm:grid-cols-[11rem_1fr]">
          <div className="relative mx-auto aspect-[4/5] w-full max-w-[11rem] overflow-hidden rounded-2xl border border-white/10 bg-black/30 sm:mx-0 sm:max-w-none">
            <PlayerPhoto url={current.photoUrl} name={current.name} className="h-full w-full" />
          </div>
          <div className="flex min-w-0 flex-col gap-2.5" data-testid="player-info">
            <h2 className="text-4xl font-black uppercase leading-none tracking-tight text-white sm:text-5xl" data-testid="player-name">{current.name}</h2>
            <div className="flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-white/10 px-3 py-1" data-testid="player-role">{current.category}</span>
              {details && <span className="rounded-full bg-white/10 px-3 py-1">{details}</span>}
              {current.smpl1Team && <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-emerald-200">SMPL 1.0 · {current.smpl1Team}</span>}
            </div>
            <p className="text-white/60">
              Base price <span className="ml-1 font-mono text-xl font-bold text-white">{money(current.basePrice)}</span>
              {current.previousTeamName && <span className="ml-2 text-sm text-sky-200">· Released by {current.previousTeamName} ({money(current.previousPrice ?? 0)})</span>}
            </p>
            {rtm && rtmOriginal && rtmLeader && !canControl && (
              <p className="rounded-xl border border-amber-300/40 bg-amber-400/10 p-2.5 text-sm text-amber-100">
                🔁 RTM in progress:{" "}
                {rtm.step === "offer" && `${rtmOriginal.name} is deciding whether to use its RTM.`}
                {rtm.step === "raise" && `${rtmOriginal.name} used an RTM. ${rtmLeader.name} can keep the bid or raise it once.`}
                {rtm.step === "match" && `${rtmOriginal.name} can acquire ${current.name} for ${money(rtm.bid)}.`}
              </p>
            )}
          </div>
        </div>

        {smpl1 ? (
          <div data-testid="smpl1-stats">
            <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-emerald-300/80">SMPL 1.0 · {smpl1.team}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {stat("Matches", smpl1.matches)}
              {stat("Runs", smpl1.runs)}
              {stat("High score", highScoreText(smpl1))}
              {stat("Strike rate", smpl1.strikeRate ?? "—")}
              {stat("Wickets", smpl1.wickets)}
              {stat("Best bowl", smpl1.bestBowling)}
              {stat("Economy", smpl1.economy ?? "—")}
              {stat("Bat avg", smpl1.battingAverage ?? "—")}
            </div>
          </div>
        ) : null}
        {playerStats && playerStats.matches > 0 ? (
          <div data-testid="player-stats">
            {smpl1 && <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-white/40">Scored in this app</p>}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {stat("Matches", playerStats.matches)}
              {stat("Runs", playerStats.runs)}
              {stat("Wickets", playerStats.wickets)}
              {stat("Strike rate", playerStats.strikeRate ?? "—")}
            </div>
          </div>
        ) : (
          !smpl1 && <p className="text-sm text-white/40" data-testid="player-stats">No match history yet</p>
        )}

        {/* Highest bid */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-400 px-5 py-4 text-emerald-950">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.14em]">Current highest bid</p>
            <p className="font-mono text-5xl font-black leading-tight sm:text-6xl" data-testid="current-bid">{money(auction.currentBid ?? current.basePrice)}</p>
            <p className="truncate text-sm font-semibold" data-testid="leading-team">
              {leader && leaderProgress
                ? `Leading: ${leader.name} · Purse ${money(leader.purse)} · Squad ${leaderProgress.filled}/${leaderProgress.target}`
                : `No bids yet · opening at ${money(current.basePrice)}`}
            </p>
          </div>
          <div className="text-right text-sm font-medium">
            <p>Increment {money(rules.increment)}</p>
            <p>Next bid {money(nextBid)}</p>
          </div>
        </div>

        {canControl && !rtm && (
          <div className="flex flex-wrap items-center gap-2">
            <button disabled={busy || !leader} onClick={() => call("settle", { result: "sold" })} className={primary}>Sold{leader ? ` to ${leader.name}` : ""}</button>
            <button
              disabled={busy || !!leader}
              onClick={() => call("settle", { result: "unsold" })}
              title={leader ? "A bid is on, so he has to be sold. Use Undo to take the bid back." : undefined}
              className={`${button} bg-amber-400 text-amber-950`}
              data-testid="pass-unsold"
            >
              Pass / Unsold
            </button>
            <p className="text-xs text-white/50">
              {leader ? `A bid is on, so ${current.name} has to be sold to ${leader.name}. Use Undo to take the bid back.` : "Tap a team on the right to place the next bid."}
            </p>
          </div>
        )}
      </div>

      {rtm && canControl && <RtmDialog key={`${rtm.step}-${rtm.bid}`} auction={auction} busy={busy} call={call} />}

      {/* Teams: tap one to place the next bid (organiser); everyone else just watches purses and squads */}
      <aside className="flex min-w-0 flex-col gap-3">
        <div className="space-y-2.5 rounded-3xl border border-white/10 bg-white/[0.04] p-4" data-testid="team-strip">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/50">Teams · Purse</p>
          {auction.teams.map((team) => {
            const isLeading = team.id === auction.currentBidTeamId;
            const blocker = isLeading ? "Highest bidder" : canAfford(auction, team, nextBid);
            const maxBid = maxAffordableBid(rules, { purse: team.purse, squadSize: team.players.length, ownerPlays: team.ownerPlays });
            const progress = squadProgress(rules, team);
            const clickable = canControl && !rtm;
            const share = team.initialPurse > 0 ? Math.max(0, Math.min(100, Math.round((team.purse / team.initialPurse) * 100))) : 0;
            const body = (
              <>
                <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                  <span className="flex min-w-0 items-center gap-2"><TeamLogo url={team.logoUrl} name={team.name} className="h-6 w-6 text-[9px]" /><span className="truncate">{team.name}{isLeading ? " 🏆" : ""}</span></span>
                  <span className="font-mono font-bold text-emerald-300">{money(team.purse)}</span>
                </span>
                <span className="my-1.5 block h-1.5 rounded-full bg-white/10"><span className="block h-1.5 rounded-full bg-emerald-400" style={{ width: `${share}%` }} /></span>
                <span className="block text-[11px] text-white/50">
                  Squad {progress.filled}/{progress.target} · RTM {team.rtmLeft ?? 0} · max {money(maxBid)}
                </span>
                {clickable && <span className="mt-1 block text-xs font-semibold text-emerald-300">{blocker && !isLeading ? blocker : isLeading ? "Leading" : `Bid ${money(nextBid)}`}</span>}
              </>
            );
            const cls = `block w-full rounded-2xl border p-3 text-left transition ${isLeading ? "border-emerald-400 bg-emerald-400/10" : "border-white/10 bg-white/[0.04]"}`;
            return clickable ? (
              <button key={team.id} disabled={busy || blocker !== null} title={blocker ?? undefined} onClick={() => call("bid", { teamId: team.id, amount: nextBid })} className={`${cls} hover:border-emerald-400/60 disabled:cursor-not-allowed ${isLeading ? "" : "disabled:opacity-60"}`}>
                {body}
              </button>
            ) : (
              <div key={team.id} className={cls}>{body}</div>
            );
          })}
        </div>
        {lastResult && (
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4" data-testid="last-result-side">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-white/50">Last result</p>
            <p className="mt-1 text-sm">
              <b>{lastResult.name}</b>{" "}
              {lastResult.result === "sold" && lastResult.teamName && lastResult.price != null ? (
                <>sold to <b className="text-emerald-300">{lastResult.teamName}</b> for {money(lastResult.price)}{lastResult.viaRtm ? " (RTM)" : ""}</>
              ) : (
                "went unsold"
              )}
            </p>
          </div>
        )}
      </aside>
    </section>
  );
}
