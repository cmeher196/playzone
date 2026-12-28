"use client";

import { useEffect, useState } from "react";
import { PLAYER_TYPES } from "@/lib/validation";
import type { AuctionView } from "@/lib/auctions";
import { PlayerPhoto } from "../PlayerPhoto";
import { field, ghost, money, primary, type CallFn } from "./shared";

interface Person {
  id: string;
  name: string;
  mobile: string;
  role?: string;
  photoUrl?: string;
}

/**
 * Organiser: add someone to the auction pool by hand, either a registered player found by name or mobile
 * number, or a name typed in. Works before and during the auction.
 */
export function AddPoolPlayer({ auction, busy, call, onClose }: { auction: AuctionView; busy: boolean; call: CallFn; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[]>([]);
  const [base, setBase] = useState(String(auction.rules.basePrice));
  const [manual, setManual] = useState({ name: "", mobile: "", category: "All-Rounder" });
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const basePrice = /^\d+$/.test(base) ? Number(base) : undefined;

  useEffect(() => {
    if (query.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/auctions/${auction.id}/people?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal });
        const data = (await response.json().catch(() => ({}))) as { people?: Person[] };
        setResults(data.people ?? []);
      } catch {
        /* a newer search replaced this one */
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, auction.id]);

  const inPool = (person: Person) => auction.players.some((player) => player.registrationId === person.id);

  async function add(body: Record<string, unknown>, label: string) {
    setError(null);
    setNote(null);
    const result = await call("players", { ...body, basePrice });
    if (result.ok) setNote(`${label} added to the pool.`);
    else setError(result.data.error ?? "Could not add the player.");
    return result.ok;
  }

  return (
    <div className="space-y-4 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.04] p-4" data-testid="add-pool-player">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Add a player to the auction</h2>
          <p className="text-xs text-white/50">Team owners and retained players belong to their team and can&apos;t be added here.</p>
        </div>
        <button onClick={onClose} className="text-sm text-white/50 hover:text-white" aria-label="Close">✕</button>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
        <div>
          <label className="mb-1 block text-xs font-medium text-white/60">Find a registered player (name or mobile)</label>
          <input value={query} onChange={(event) => { setQuery(event.target.value); if (event.target.value.trim().length < 2) setResults([]); }} placeholder="Start typing…" className={`${field} w-full`} aria-label="Search registered players" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-white/60">Base price</label>
          <input value={base} onChange={(event) => setBase(event.target.value.replace(/\D/g, ""))} inputMode="numeric" className={`${field} w-full`} aria-label="Base price" />
        </div>
      </div>

      {query.trim().length >= 2 && (
        <div className="space-y-1.5">
          {results.length === 0 && <p className="text-xs text-white/40">No registered player matches.</p>}
          {results.map((person) => (
            <div key={person.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
              <PlayerPhoto url={person.photoUrl} name={person.name} className="h-9 w-9 shrink-0 rounded-full" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{person.name}</span>
                <span className="text-xs text-white/40">{person.role ?? "Player"} · {person.mobile}</span>
              </span>
              <button disabled={busy || inPool(person) || basePrice === undefined} onClick={() => add({ registrationId: person.id }, person.name)} className={`${ghost} px-3 py-1.5 text-xs`}>
                {inPool(person) ? "In pool" : `Add · ${money(basePrice ?? 0)}`}
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2 border-t border-white/10 pt-3">
        <p className="text-xs font-medium text-white/60">Not registered? Add by name</p>
        <div className="grid gap-2 sm:grid-cols-[1fr_9rem_9rem_auto]">
          <input value={manual.name} onChange={(event) => setManual({ ...manual, name: event.target.value })} placeholder="Full name" aria-label="Player name" className={field} />
          <input value={manual.mobile} onChange={(event) => setManual({ ...manual, mobile: event.target.value.replace(/\D/g, "") })} inputMode="numeric" maxLength={10} placeholder="Mobile (optional)" aria-label="Player mobile" className={field} />
          <select value={manual.category} onChange={(event) => setManual({ ...manual, category: event.target.value })} aria-label="Playing role" className={field}>
            {PLAYER_TYPES.map((type) => <option key={type} value={type} className="bg-[#0a1712]">{type}</option>)}
          </select>
          <button
            disabled={busy || manual.name.trim().length < 2 || basePrice === undefined}
            onClick={async () => {
              if (await add({ name: manual.name, mobile: manual.mobile || undefined, category: manual.category }, manual.name.trim())) setManual({ name: "", mobile: "", category: manual.category });
            }}
            className={primary}
          >
            Add
          </button>
        </div>
      </div>

      {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
      {note && <p className="text-sm text-emerald-300">{note}</p>}
    </div>
  );
}
