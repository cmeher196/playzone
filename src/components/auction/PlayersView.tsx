"use client";

import { useState } from "react";
import Link from "next/link";
import type { AuctionView } from "@/lib/auctions";
import type { PlayerStats } from "@/lib/stats";
import { field, ghost, money } from "./shared";
import { PlayerEditor } from "./PlayerEditor";
import { PlayerStatsRow } from "./PlayerStats";
import { useAuction } from "./useAuction";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "sold", label: "Sold" },
  { key: "unsold", label: "Unsold" },
] as const;

const ROLE_ICONS: Record<string, string> = { Batsman: "🏏", Bowler: "🎯", "All-Rounder": "⭐", "Wicket-Keeper": "🧤" };

/** The player's photo, or a default silhouette when none has been uploaded. */
export function PlayerPhoto({ url, name, className }: { url?: string; name: string; className: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} loading="lazy" className={`${className} object-cover`} />
  ) : (
    <span role="img" aria-label={`${name}, no photo`} className={`${className} flex items-center justify-center overflow-hidden bg-white/10 text-white/30`} data-testid="photo-placeholder">
      <svg viewBox="0 0 24 24" className="h-3/4 w-3/4" fill="currentColor" aria-hidden>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8z" />
      </svg>
    </span>
  );
}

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
  const teamName = (id?: string) => auction.teams.find((team) => team.id === id)?.name ?? "";
  const counts = {
    all: auction.players.length,
    pending: auction.players.filter((player) => player.status === "pending" || player.status === "current").length,
    sold: auction.players.filter((player) => player.status === "sold").length,
    unsold: auction.players.filter((player) => player.status === "unsold").length,
  };
  const shown = auction.players.filter((player) => {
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
            {counts.all} registered for {auction.name}
            {!canControl && " · view only"}
          </p>
        </div>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search players" className={`${field} w-full sm:w-64`} />
      </div>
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

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center text-sm text-white/40">
          {counts.all === 0 ? "No one has registered yet." : "No players match."}
        </p>
      ) : (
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
                    <button onClick={() => setEditingId(player.id)} className={`${ghost} ml-auto px-3 py-1.5 text-xs`}>✎ Edit</button>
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
