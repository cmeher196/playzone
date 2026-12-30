"use client";

import { useEffect, useState } from "react";
import { PlayerPhoto } from "../PlayerPhoto";
import { field } from "./shared";

interface Person {
  id: string;
  name: string;
  mobile: string;
  role?: string;
  photoUrl?: string;
}

/**
 * Picks a team owner: search the registered players by name or mobile number, or type a full
 * 10-digit number for someone who hasn't registered yet. Shows the chosen person with a way to clear.
 */
export function OwnerPicker({
  auctionId,
  mobile,
  name,
  onChange,
  disabled,
  label,
  className = "",
}: {
  auctionId: string;
  mobile: string;
  name?: string;
  onChange: (mobile: string, name?: string) => void;
  disabled?: boolean;
  label: string;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[]>([]);
  const [searched, setSearched] = useState(false);
  const text = query.trim();
  const typedMobile = /^[6-9]\d{9}$/.test(text.replace(/\D/g, "")) && /^[\d\s+-]+$/.test(text) ? text.replace(/\D/g, "") : "";

  useEffect(() => {
    if (mobile || text.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/auctions/${auctionId}/people?q=${encodeURIComponent(text)}`, { signal: controller.signal });
        const data = (await response.json().catch(() => ({}))) as { people?: Person[] };
        setResults(data.people ?? []);
        setSearched(true);
      } catch {
        /* a newer search replaced this one */
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, mobile, auctionId]);

  function choose(nextMobile: string, nextName?: string) {
    setQuery("");
    setResults([]);
    setSearched(false);
    onChange(nextMobile, nextName);
  }

  if (mobile) {
    return (
      <span className={`inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs ${className}`}>
        <span className="truncate">
          {name ?? "Not registered yet"} <span className="text-white/40">· {mobile}</span>
        </span>
        <button type="button" disabled={disabled} onClick={() => choose("")} aria-label={`Clear ${label}`} className="text-white/50 hover:text-white">
          ✕
        </button>
      </span>
    );
  }

  return (
    <div className={className}>
      <input
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          if (event.target.value.trim().length < 2) {
            setResults([]);
            setSearched(false);
          }
        }}
        placeholder="Search name or mobile"
        aria-label={label}
        disabled={disabled}
        className={`${field} w-full py-1.5 text-xs`}
      />
      {text.length >= 2 && (results.length > 0 || typedMobile || searched) && (
        <div className="mt-1 max-h-64 space-y-1 overflow-auto rounded-xl border border-white/10 bg-white/5 p-1.5" data-testid="owner-results">
          {results.map((person) => (
            <button key={person.id} type="button" onClick={() => choose(person.mobile, person.name)} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/10">
              <PlayerPhoto url={person.photoUrl} name={person.name} className="h-7 w-7 shrink-0 rounded-full" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{person.name}</span>
                <span className="text-white/40">{person.mobile}</span>
              </span>
            </button>
          ))}
          {typedMobile && !results.some((person) => person.mobile === typedMobile) && (
            <button type="button" onClick={() => choose(typedMobile)} className="w-full rounded-lg px-2 py-1.5 text-left text-xs text-white/70 hover:bg-white/10">
              Use {typedMobile} (not registered yet)
            </button>
          )}
          {results.length === 0 && !typedMobile && searched && <p className="px-2 py-1.5 text-xs text-white/40">No registered player matches.</p>}
        </div>
      )}
    </div>
  );
}
