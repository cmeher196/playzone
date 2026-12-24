"use client";

import { useState } from "react";
import type { AuctionView } from "@/lib/auctions";
import { field, money } from "./shared";
import { useAuction } from "./useAuction";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "sold", label: "Sold" },
  { key: "unsold", label: "Unsold" },
] as const;

/** Every player in this auction's pool: who registered, who was released by a team, and how each was settled. */
export function PlayersView({ initial }: { initial: AuctionView }) {
  const [auction] = useAuction(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [query, setQuery] = useState("");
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

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Players</h1>
          <p className="mt-1 text-sm text-white/50">{counts.all} registered for {auction.name}</p>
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
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((player) => (
            <div key={player.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  {player.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={player.photoUrl} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 text-lg text-white/40">{player.name.slice(0, 1)}</span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-medium">{player.name}</p>
                    <p className="truncate text-xs text-white/40">
                      {player.category}
                      {player.flat ? ` · Flat ${player.flat}` : ""}
                      {player.smpl1Team ? ` · ${player.smpl1Team}` : ""}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    player.status === "sold" ? "bg-emerald-400/15 text-emerald-300" : player.status === "unsold" ? "bg-amber-400/15 text-amber-300" : player.status === "current" ? "bg-sky-400/15 text-sky-300" : "bg-white/10 text-white/50"
                  }`}
                >
                  {player.status === "current" ? "On the block" : player.status}
                </span>
              </div>
              <dl className="mt-2 space-y-0.5 text-xs text-white/60">
                <div className="flex justify-between"><dt>Base price</dt><dd>{money(player.basePrice)}</dd></div>
                {player.status === "sold" && (
                  <div className="flex justify-between text-emerald-200/90"><dt>Sold to {teamName(player.soldToTeamId)}{player.soldViaRtm ? " (RTM)" : ""}</dt><dd>{money(player.soldPrice ?? 0)}</dd></div>
                )}
                {player.previousTeamName && (
                  <div className="flex justify-between text-sky-200/80"><dt>Released by {player.previousTeamName}</dt><dd>{money(player.previousPrice ?? 0)}</dd></div>
                )}
              </dl>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
