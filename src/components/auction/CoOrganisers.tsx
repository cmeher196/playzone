"use client";

import { useEffect, useState } from "react";
import type { AuctionView } from "@/lib/auctions";
import { PlayerPhoto } from "../PlayerPhoto";
import { danger, field, ghost } from "./shared";
import { useAuctionCall } from "./useAuctionCall";

interface Person {
  id: string;
  name: string;
  mobile: string;
  role?: string;
  photoUrl?: string;
}

/** The creator or an admin adds registered players, found by name or mobile number, to help run the auction. */
export function CoOrganisers({ initial, canManage }: { initial: AuctionView; canManage: boolean }) {
  const [auction, setAuction] = useState(initial);
  const { call, busy, error } = useAuctionCall(auction.id, setAuction);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[]>([]);
  const list = auction.coOrganisers ?? [];

  useEffect(() => {
    if (!canManage || query.trim().length < 2) return;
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
  }, [query, auction.id, canManage]);

  const taken = (person: Person) => person.id === auction.ownerId || list.some((item) => item.id === person.id);

  return (
    <section className="mt-8 space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4" data-testid="co-organisers">
      <div>
        <h2 className="text-lg font-semibold">Co-organisers</h2>
        <p className="text-xs text-white/50">
          A co-organiser can run this auction like you: bring players in, record bids, edit teams and players, and use Undo. Only the creator or an admin can add co-organisers or delete the auction.
        </p>
      </div>

      <div className="space-y-1.5">
        <p className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">{auction.ownerName} <span className="text-xs text-white/40">· organiser</span></p>
        {list.map((person) => (
          <div key={person.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm" data-testid="co-organiser">
            <span>
              {person.name} <span className="text-xs text-white/40">· co-organiser{person.mobile ? ` · ${person.mobile}` : ""}</span>
            </span>
            {canManage && <button disabled={busy} onClick={() => call("organisers", { registrationId: person.id }, "DELETE")} className={`${danger} px-3 py-1 text-xs`}>Remove</button>}
          </div>
        ))}
        {list.length === 0 && <p className="text-xs text-white/40">No co-organisers yet.</p>}
      </div>

      {canManage && (
        <div className="space-y-2">
          <label className="block text-xs font-medium text-white/60">Add a co-organiser: search a registered player by name or mobile number</label>
          <input value={query} onChange={(event) => { setQuery(event.target.value); if (event.target.value.trim().length < 2) setResults([]); }} placeholder="Name or 10-digit mobile" className={`${field} w-full sm:w-96`} aria-label="Search co-organiser" />
          {query.trim().length >= 2 && (
            <div className="space-y-1.5">
              {results.length === 0 && <p className="text-xs text-white/40">No registered player matches. They need to register first.</p>}
              {results.map((person) => (
                <div key={person.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
                  <PlayerPhoto url={person.photoUrl} name={person.name} className="h-9 w-9 shrink-0 rounded-full" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{person.name}</span>
                    <span className="text-xs text-white/40">{person.mobile}</span>
                  </span>
                  <button
                    disabled={busy || taken(person)}
                    onClick={async () => {
                      const result = await call("organisers", { registrationId: person.id });
                      if (result.ok) {
                        setQuery("");
                        setResults([]);
                      }
                    }}
                    className={`${ghost} px-3 py-1.5 text-xs`}
                  >
                    {taken(person) ? "Already added" : "Make co-organiser"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
    </section>
  );
}
