"use client";

import { PlayerPhoto } from "../PlayerPhoto";
import { useState } from "react";
import Link from "next/link";
import type { AuctionView } from "@/lib/auctions";
import type { PlayerStats } from "@/lib/stats";
import { field, ghost, money, primary } from "./shared";
import { PlayerEditor } from "./PlayerEditor";
import { PlayerStatsRow } from "./PlayerStats";
import { useAuction } from "./useAuction";
import { useAuctionCall } from "./useAuctionCall";
import { AddPoolPlayer } from "./AddPoolPlayer";
import { teamMembers } from "@/lib/auction-members";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "sold", label: "Sold" },
  { key: "unsold", label: "Unsold" },
  { key: "members", label: "Owners & retained" },
] as const;

const ROLE_ICONS: Record<string, string> = { Batsman: "🏏", Bowler: "🎯", "All-Rounder": "⭐", "Wicket-Keeper": "🧤" };

/** The player's photo, or a default silhouette when none has been uploaded. */
/** Every player in this auction's pool as cards. Read-only for everyone except the organiser and admins. */
export function PlayersView({
  initial,
  canControl,
  stats,
}: {
  initial: AuctionView;
  canControl: boolean;
  /** Match history by registration id. */
  stats: Record<string, PlayerStats>;
}) {
  const [auction, setAuction] = useAuction(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { call, busy, error } = useAuctionCall(auction.id, setAuction);
  const members = teamMembers(auction);
  const teamName = (id?: string) => auction.teams.find((team) => team.id === id)?.name ?? "";
  const counts = {
    all: auction.players.length + members.length,
    members: members.length,
    pending: auction.players.filter((player) => player.status === "pending" || player.status === "current").length,
    sold: auction.players.filter((player) => player.status === "sold").length,
    unsold: auction.players.filter((player) => player.status === "unsold").length,
  };
  const matches = (name: string) => !query.trim() || name.toLowerCase().includes(query.trim().toLowerCase());
  const shownMembers = filter === "all" || filter === "members" ? members.filter((member) => matches(member.name)) : [];
  const shown = (filter === "members" ? [] : auction.players).filter((player) => {
    if (filter === "pending" ? !(player.status === "pending" || player.status === "current") : filter !== "all" && player.status !== filter) return false;
    return !query.trim() || player.name.toLowerCase().includes(query.trim().toLowerCase());
  });
  const editing = auction.players.find((player) => player.id === editingId);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Players</h1>
          <p className="mt-1 text-sm text-white/50">
            {auction.players.length} in the auction pool{members.length > 0 ? `, ${members.length} owners and retained players in their teams` : ""} · {auction.name}
            {!canControl && " · view only"}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search players" className={`${field} w-full sm:w-64`} />
          {canControl && auction.status !== "completed" && <button onClick={() => setAdding(!adding)} className={primary}>＋ Add player</button>}
        </div>
      </div>
      {canControl && adding && <AddPoolPlayer auction={auction} busy={busy} call={call} onClose={() => setAdding(false)} />}
      {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            onClick={() => setFilter(item.key)}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${filter === item.key ? "border-emerald-400 bg-emerald-400/15 text-emerald-200" : "border-white/10 bg-white/5 text-white/60 hover:border-white/25"}`}
          >
            {item.label} <span className="text-white/40">{counts[item.key]}</span>
          </button>
        ))}
      </div>

      {shownMembers.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="member-cards">
          {shownMembers.map((member) => {
            const href = member.registrationId ? `/players/${member.registrationId}` : undefined;
            const photo = <PlayerPhoto url={member.photoUrl} name={member.name} className="h-24 w-24 rounded-xl" />;
            return (
              <article key={member.key} className="flex gap-3 rounded-2xl border border-sky-300/25 bg-sky-400/[0.05] p-3" data-testid="member-card">
                <div className="shrink-0">{href ? <Link href={href} aria-label={`Open ${member.name}`}>{photo}</Link> : photo}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <span title={member.name} className="truncate font-semibold">{member.name}</span>
                    <span className="shrink-0 rounded-full bg-sky-400/15 px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                      {member.kind === "owner" ? "Owner" : "Retained"}
                    </span>
                  </div>
                  {member.category && <p className="mt-0.5 text-sm text-white/60">{ROLE_ICONS[member.category] ?? "🏏"} {member.category}</p>}
                  <p className="mt-1 text-xs text-sky-200/90">
                    {member.kind === "owner" ? `Owner of ${member.teamName}` : `Retained by ${member.teamName}`}
                  </p>
                  <p className="mt-0.5 text-xs text-white/40">
                    {member.kind === "owner"
                      ? member.playing ? "Plays for the team · no base or bid price" : "Not playing"
                      : `Retention price ${money(member.price ?? 0)} · not in the auction`}
                    {member.age ? ` · Age ${member.age}` : ""}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {shown.length === 0 && shownMembers.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-sm text-white/40">
          {counts.all === 0 ? "No one has registered yet." : "No players match."}
        </p>
      ) : shown.length === 0 ? null : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((player) => {
            const href = `/auctions/${auction.id}/players/${player.id}`;
            return (
              <article key={player.id} className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3" data-testid="player-card">
                <div className="flex gap-3">
                  <Link href={href} className="shrink-0" aria-label={`Open ${player.name}`}>
                    <PlayerPhoto url={player.photoUrl} name={player.name} className="h-24 w-24 rounded-xl" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={href} title={player.name} className="truncate font-semibold hover:text-emerald-200">{player.name}</Link>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          player.status === "sold" ? "bg-emerald-400/15 text-emerald-300" : player.status === "unsold" ? "bg-amber-400/15 text-amber-300" : player.status === "current" ? "bg-sky-400/15 text-sky-300" : "bg-white/10 text-white/50"
                        }`}
                      >
                        {player.status === "current" ? "On the block" : player.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-white/60">{ROLE_ICONS[player.category] ?? "🏏"} {player.category}</p>
                    <p className="mt-1 text-xs text-white/40">
                      Base {money(player.basePrice)}
                      {player.age ? ` · Age ${player.age}` : ""}
                      {player.smpl1Team ? ` · ${player.smpl1Team}` : ""}
                    </p>
                    {player.status === "sold" && <p className="mt-1 text-xs text-emerald-200/90">Sold to {teamName(player.soldToTeamId)}{player.soldViaRtm ? " (RTM)" : ""} for {money(player.soldPrice ?? 0)}</p>}
                    {player.previousTeamName && <p className="mt-0.5 text-xs text-sky-200/80">Released by {player.previousTeamName} ({money(player.previousPrice ?? 0)})</p>}
                  </div>
                </div>
                <PlayerStatsRow stats={player.registrationId ? stats[player.registrationId] : undefined} smpl1={auction.smpl1?.[player.id]} />
                {canControl && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/40">
                    {player.mobile && <span>📱 {player.mobile}</span>}
                    {player.flat && <span>🏠 {player.flat}</span>}
                    {(player.status === "pending" || player.status === "unsold") && auction.status !== "completed" && (
                      <button
                        disabled={busy}
                        onClick={() => { if (window.confirm(`Remove ${player.name} from the auction pool?`)) void call("players", { playerId: player.id }, "DELETE"); }}
                        className="ml-auto rounded-xl border border-rose-400/30 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/10"
                      >
                        ✕ Remove
                      </button>
                    )}
                    <button onClick={() => setEditingId(player.id)} className={`${ghost} px-3 py-1.5 text-xs ${player.status === "pending" || player.status === "unsold" ? "" : "ml-auto"}`}>✎ Edit</button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {canControl && editing && (
        <PlayerEditor key={editing.id} auctionId={auction.id} player={editing} onSaved={setAuction} onClose={() => setEditingId(null)} />
      )}
    </section>
  );
}
