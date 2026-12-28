"use client";

import { useState } from "react";
import type { AuctionView } from "@/lib/auctions";
import { field, ghost, danger, money, primary, type CallFn } from "./shared";

type TeamView = AuctionView["teams"][number];
type SquadPlayer = TeamView["players"][number];

const parsePrice = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : undefined);

/** Organiser: correct one player of a team. Change the price, move him to another team, or send him back. */
export function SquadEditDialog({
  auction,
  team,
  player,
  busy,
  call,
  onClose,
}: {
  auction: AuctionView;
  team: TeamView;
  player: SquadPlayer;
  busy: boolean;
  call: CallFn;
  onClose: () => void;
}) {
  const [price, setPrice] = useState(String(player.price));
  const others = auction.teams.filter((item) => item.id !== team.id);
  const [toTeamId, setToTeamId] = useState(others[0]?.id ?? "");
  const [movePrice, setMovePrice] = useState(String(player.price));
  const [error, setError] = useState<string | null>(null);

  async function run(body: Record<string, unknown>) {
    setError(null);
    const result = await call("adjust", { teamId: team.id, playerId: player.playerId, ...body });
    if (result.ok) onClose();
    else setError(result.data.error ?? "That didn't work.");
  }

  const newPrice = parsePrice(price);
  const newMovePrice = parsePrice(movePrice);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Edit ${player.name}`}>
      <div className="max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl border border-white/10 bg-[var(--page-bg)] p-5 shadow-2xl sm:rounded-3xl" data-testid="squad-edit">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">{player.name}</h2>
            <p className="text-xs text-white/50">{team.name} · {player.retained ? "retained" : "bought"} for {money(player.price)}</p>
          </div>
          <button onClick={onClose} className="text-sm text-white/50 hover:text-white" aria-label="Close">✕</button>
        </div>

        <div className="space-y-1.5">
          <p className="text-sm font-semibold text-white/80">{player.retained ? "Retention price" : "Bid price"}</p>
          <div className="flex gap-2">
            <input value={price} onChange={(event) => setPrice(event.target.value.replace(/\D/g, ""))} inputMode="numeric" aria-label="Price" className={`${field} w-full`} />
            <button disabled={busy || newPrice === undefined || newPrice === player.price} onClick={() => run({ type: "price", price: newPrice })} className={primary}>Save</button>
          </div>
          <p className="text-xs text-white/40">The team&apos;s purse is adjusted by the difference.</p>
        </div>

        {player.retained ? (
          <p className="text-xs text-white/50">A retained player stays with his team; only the price can change.</p>
        ) : (
          <>
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-white/80">Move to another team</p>
              {others.length === 0 ? (
                <p className="text-xs text-white/40">There is no other team.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <select value={toTeamId} onChange={(event) => setToTeamId(event.target.value)} aria-label="Move to team" className={`${field} min-w-0 flex-1`}>
                    {others.map((item) => <option key={item.id} value={item.id} className="bg-[#0a1712]">{item.name} ({money(item.purse)})</option>)}
                  </select>
                  <input value={movePrice} onChange={(event) => setMovePrice(event.target.value.replace(/\D/g, ""))} inputMode="numeric" aria-label="Price with the new team" className={`${field} w-28`} />
                  <button disabled={busy || !toTeamId || newMovePrice === undefined} onClick={() => run({ type: "move", toTeamId, price: newMovePrice })} className={ghost}>Move</button>
                </div>
              )}
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-white/80">Take out of the team</p>
              <p className="text-xs text-white/40">The price goes back to the team&apos;s purse.</p>
              <div className="flex flex-wrap gap-2">
                <button disabled={busy} onClick={() => run({ type: "remove", to: "pool" })} className={danger}>Back to the auction pool</button>
                <button disabled={busy} onClick={() => run({ type: "remove", to: "unsold" })} className={danger}>Mark unsold</button>
              </div>
            </div>
          </>
        )}

        {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
        <p className="text-xs text-white/40">Every change here can be undone with Undo.</p>
      </div>
    </div>
  );
}

/** Organiser: put someone from the pool straight into a team at a price. */
export function AddToTeam({ auction, team, busy, call }: { auction: AuctionView; team: TeamView; busy: boolean; call: CallFn }) {
  const waiting = auction.players.filter((player) => player.status === "pending" || player.status === "unsold");
  const [poolId, setPoolId] = useState("");
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const chosen = waiting.find((player) => player.id === poolId);
  const amount = parsePrice(price);
  if (waiting.length === 0) return null;
  return (
    <div className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5" data-testid="add-to-team">
      <p className="text-xs font-semibold text-white/60">Add a player to {team.name}</p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={poolId}
          onChange={(event) => {
            setPoolId(event.target.value);
            const next = waiting.find((player) => player.id === event.target.value);
            if (next) setPrice(String(next.basePrice));
          }}
          aria-label={`Player to add to ${team.name}`}
          className={`${field} min-w-0 flex-1 py-1.5 text-xs`}
        >
          <option value="" className="bg-[#0a1712]">Choose from the pool…</option>
          {waiting.map((player) => <option key={player.id} value={player.id} className="bg-[#0a1712]">{player.name} · {player.category} · base {money(player.basePrice)}</option>)}
        </select>
        <input value={price} onChange={(event) => setPrice(event.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="Price" aria-label={`Price for ${team.name}`} className={`${field} w-24 py-1.5 text-xs`} />
        <button
          disabled={busy || !chosen || amount === undefined}
          onClick={async () => {
            setError(null);
            const result = await call("adjust", { type: "add", teamId: team.id, poolId, price: amount });
            if (result.ok) {
              setPoolId("");
              setPrice("");
            } else setError(result.data.error ?? "That didn't work.");
          }}
          className={`${ghost} px-3 py-1.5 text-xs`}
        >
          Add to team
        </button>
      </div>
      {error && <p className="text-xs text-rose-300">{error}</p>}
    </div>
  );
}
