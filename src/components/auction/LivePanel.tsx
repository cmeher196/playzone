"use client";

import { bidBlocker, maxAffordableBid, squadProgress } from "@/lib/auction-rules";
import type { AuctionView } from "@/lib/auctions";
import type { PlayerStats } from "@/lib/stats";
import { highScoreText } from "./PlayerStats";
import { useRef } from "react";
import { button, money, primary, type AuctionTeamView, type CallFn } from "./shared";
import { PlayerPhoto } from "./PlayersView";
import { RtmDialog } from "./RtmDialog";
import { useBidCountdown } from "./useBidCountdown";

function canAfford(auction: AuctionView, team: AuctionTeamView, amount: number): string | null {
  return bidBlocker(auction.rules, { purse: team.purse, squadSize: team.players.length, ownerPlays: team.ownerPlays }, amount);
}

const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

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
}: {
  auction: AuctionView;
  canControl: boolean;
  busy: boolean;
  call: CallFn;
  stats: Record<string, PlayerStats>;
  profiles: Record<string, { battingHand?: string; bowlingStyle?: string }>;
}) {
  const { rules } = auction;
  const current = auction.players.find((player) => player.id === auction.currentPlayerId);
  const leader = auction.teams.find((team) => team.id === auction.currentBidTeamId);
  const rtm = auction.rtm;
  const rtmOriginal = rtm && auction.teams.find((team) => team.id === rtm.teamId);
  const rtmLeader = rtm && auction.teams.find((team) => team.id === rtm.leaderTeamId);


  // The clock runs on the server; each screen counts down the same deadline. At zero the organiser's screen
  // asks the server to close the player (viewers' polling does the same), at most once every two seconds.
  const lastExpireCall = useRef(0);
  const secondsLeft = useBidCountdown(auction, () => {
    if (!canControl || Date.now() - lastExpireCall.current < 2000) return;
    lastExpireCall.current = Date.now();
    void call("", undefined, "GET");
  });
  if (!current) {
    return (
      <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-8 text-center text-white/50">
        {auction.status === "completed" ? "Auction completed." : "Bring the next player to the block."}
      </div>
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

  return (
    <section key={current.id} className="space-y-4" data-testid="live-panel">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-white/60">
        <span>Round {auction.round} · {auction.rulesFormat ? "Main player auction" : "Player auction"} · {auction.teams.length} teams</span>
        <span>
          Sold: <b className="text-amber-300">{soldCount}</b> / {auction.players.length} · Lot <b className="text-amber-300">#{lot}</b>
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        {/* The player on the block */}
        <div className="grid gap-5 rounded-3xl border border-white/10 bg-gradient-to-br from-sky-400/10 to-transparent p-4 sm:grid-cols-[minmax(0,15rem)_1fr] sm:p-5">
          <div className="relative mx-auto aspect-[3/4] w-full max-w-[15rem] overflow-hidden rounded-2xl border border-white/10 bg-black/30 sm:mx-0 sm:max-w-none">
            <PlayerPhoto url={current.photoUrl} name={current.name} className="h-full w-full" />
            <span className="absolute bottom-3 left-3 rounded-lg bg-black/70 px-2.5 py-1 text-xs font-bold tracking-wide" style={{ color: "#fff" }}>LOT #{lot}</span>
            <span className="absolute bottom-3 right-3 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-amber-950">{current.category}</span>
          </div>

          <div className="flex min-w-0 flex-col justify-center gap-3" data-testid="player-info">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300" data-testid="player-role">
              {current.smpl1Team ? `${current.smpl1Team} · ` : ""}{current.category}
            </p>
            <h2 className="text-4xl font-black leading-tight text-white sm:text-5xl" data-testid="player-name">{current.name}</h2>
            {details && <p className="text-lg font-semibold text-white/70">{details}</p>}
            <p className="text-white/60">
              Base price <span className="ml-1 font-mono text-xl font-bold text-white">{money(current.basePrice)}</span>
            </p>
            {current.previousTeamName && <p className="text-sm text-sky-200">Previously {current.previousTeamName} at {money(current.previousPrice ?? 0)}</p>}
            {smpl1 && (
              <div data-testid="smpl1-stats">
                <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-amber-300/80">SMPL 1.0 · {smpl1.team}</p>
                <div className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
                  <StatTile label="Matches" value={smpl1.matches} />
                  <StatTile label="Runs" value={smpl1.runs} />
                  <StatTile label="High score" value={highScoreText(smpl1)} />
                  <StatTile label="Strike rate" value={smpl1.strikeRate ?? "—"} />
                  <StatTile label="Wickets" value={smpl1.wickets} />
                  <StatTile label="Best bowl" value={smpl1.bestBowling} />
                  <StatTile label="Economy" value={smpl1.economy ?? "—"} />
                  <StatTile label="Bat avg" value={smpl1.battingAverage ?? "—"} />
                </div>
              </div>
            )}
            {playerStats && playerStats.matches > 0 ? (
              <div data-testid="player-stats">
                {smpl1 && <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-white/40">Scored in this app</p>}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <StatTile label="Matches" value={playerStats.matches} />
                  <StatTile label="Runs" value={playerStats.runs} />
                  <StatTile label="Wickets" value={playerStats.wickets} />
                  <StatTile label="Strike rate" value={playerStats.strikeRate ?? "—"} />
                </div>
              </div>
            ) : (
              !smpl1 && <p className="text-sm text-white/40" data-testid="player-stats">No match history yet</p>
            )}
          </div>
        </div>

        {/* Highest bid */}
        <div className="flex flex-col gap-4 rounded-3xl border border-amber-300/30 bg-gradient-to-br from-amber-400/10 to-transparent p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-white/50">Current highest bid</p>
          <p className="font-mono text-5xl font-black text-amber-300 sm:text-6xl" data-testid="current-bid">{money(auction.currentBid ?? current.basePrice)}</p>
          {secondsLeft !== null && !rtm && (
            <div className="flex items-baseline justify-between gap-3" data-testid="bid-timer">
              <p className={`font-mono text-5xl font-black tabular-nums ${secondsLeft <= 10 ? "text-rose-400" : "text-white"}`}>
                {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:{String(secondsLeft % 60).padStart(2, "0")}
              </p>
              <p className="text-right text-xs text-white/50">
                {secondsLeft === 0 ? "Closing…" : leader ? "seconds remaining · restarts on every bid" : "seconds remaining · passes if nobody bids"}
              </p>
            </div>
          )}
          <div className="flex items-center gap-3 rounded-2xl bg-black/25 p-3" data-testid="leading-team">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-lg font-black text-amber-950">{leader ? initials(leader.name) : "–"}</span>
            <div className="min-w-0">
              <p className="truncate text-xl font-bold">{leader ? leader.name : "No bids yet"}</p>
              <p className="text-xs text-white/50">
                {leader && leaderProgress
                  ? `Leading bid · Purse ${money(leader.purse)} · Squad ${leaderProgress.filled}/${leaderProgress.target}`
                  : `Opening at ${money(current.basePrice)}`}
              </p>
            </div>
          </div>

          {rtm && rtmOriginal && rtmLeader && !canControl && (
            <p className="rounded-2xl border border-amber-300/40 bg-amber-400/10 p-3 text-sm text-amber-100">
              🔁 RTM in progress:{" "}
              {rtm.step === "offer" && `${rtmOriginal.name} is deciding whether to use its RTM.`}
              {rtm.step === "raise" && `${rtmOriginal.name} used an RTM. ${rtmLeader.name} can keep the bid or raise it once.`}
              {rtm.step === "match" && `${rtmOriginal.name} can acquire ${current.name} for ${money(rtm.bid)}.`}
            </p>
          )}

          {canControl && !rtm && (
            <div className="mt-auto flex flex-wrap gap-2 border-t border-white/10 pt-4">
              <button disabled={busy || !leader} onClick={() => call("settle", { result: "sold" })} className={primary}>Sold{leader ? ` to ${leader.name}` : ""}</button>
              <button disabled={busy} onClick={() => call("settle", { result: "unsold" })} className={`${button} bg-amber-400 text-amber-950`}>Pass / Unsold</button>
            </div>
          )}
        </div>
      </div>

      {rtm && canControl && <RtmDialog key={`${rtm.step}-${rtm.bid}`} auction={auction} busy={busy} call={call} />}

      {/* Teams: tap one to place the next bid (organiser); everyone else just watches purses and squads */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8" data-testid="team-strip">
        {auction.teams.map((team) => {
          const isLeading = team.id === auction.currentBidTeamId;
          const blocker = isLeading ? "Highest bidder" : canAfford(auction, team, nextBid);
          const maxBid = maxAffordableBid(rules, { purse: team.purse, squadSize: team.players.length, ownerPlays: team.ownerPlays });
          const progress = squadProgress(rules, team);
          const clickable = canControl && !rtm;
          const body = (
            <>
              <span className="flex items-center justify-between gap-1 text-sm font-semibold">
                <span className="truncate">{team.name}</span>
                {isLeading && <span aria-hidden>🏆</span>}
              </span>
              <span className="mt-0.5 block font-mono text-lg font-bold text-amber-300">{money(team.purse)}</span>
              <span className="block text-[11px] text-white/50">
                {progress.filled}/{progress.target} · RTM {team.rtmLeft ?? 0} · max {money(maxBid)}
              </span>
              {clickable && <span className="mt-1 block text-xs font-semibold text-emerald-300">{blocker && !isLeading ? blocker : isLeading ? "Leading" : `Bid ${money(nextBid)}`}</span>}
            </>
          );
          const cls = `rounded-2xl border p-3 text-left transition ${isLeading ? "border-amber-400 bg-amber-400/10" : "border-white/10 bg-white/[0.04]"}`;
          return clickable ? (
            <button key={team.id} disabled={busy || blocker !== null} title={blocker ?? undefined} onClick={() => call("bid", { teamId: team.id, amount: nextBid })} className={`${cls} hover:border-emerald-400/60 disabled:cursor-not-allowed ${isLeading ? "" : "disabled:opacity-60"}`}>
              {body}
            </button>
          ) : (
            <div key={team.id} className={cls}>{body}</div>
          );
        })}
      </div>
    </section>
  );
}
