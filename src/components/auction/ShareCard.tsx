"use client";

import { useState } from "react";
import { button, ghost, primary } from "./shared";

/** For the organiser: the public registration link to send to players, and a switch to stop taking registrations. */
export function ShareCard({
  auctionId,
  auctionName,
  open,
  busy,
  onToggle,
}: {
  auctionId: string;
  auctionName: string;
  open: boolean;
  busy: boolean;
  onToggle: (open: boolean) => void;
}) {
  const [note, setNote] = useState("");
  const link = () => `${window.location.origin}/auctions/${auctionId}/register`;
  const message = () => `Register as a player for ${auctionName}: ${link()}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link());
      setNote("Link copied.");
    } catch {
      setNote("Couldn't copy. Select the link and copy it yourself.");
    }
  }

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: `${auctionName}: player registration`, text: `Register as a player for ${auctionName}`, url: link() });
      else await copy();
    } catch (error) {
      if ((error as DOMException).name !== "AbortError") setNote("Couldn't share the link.");
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-white/80">Share the registration link</h3>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${open ? "bg-emerald-400/15 text-emerald-300" : "bg-rose-400/15 text-rose-300"}`}>
          {open ? "Registration open" : "Registration closed"}
        </span>
      </div>
      <p className="text-xs text-white/50">
        Anyone with this link can register as a player: new people create their account with the same form, and are added to this auction. No login needed.
      </p>
      <p className="break-all rounded-xl border border-white/10 bg-white/5 px-3 py-2 font-mono text-xs text-white/70" data-testid="registration-link">
        /auctions/{auctionId}/register
      </p>
      <div className="flex flex-wrap gap-2">
        <button onClick={share} className={primary}>↗ Share</button>
        <button onClick={copy} className={ghost}>Copy link</button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(typeof window === "undefined" ? "" : message())}`}
          onClick={(event) => { event.currentTarget.href = `https://wa.me/?text=${encodeURIComponent(message())}`; }}
          target="_blank"
          rel="noreferrer"
          className={`${button} border border-emerald-400/30 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/20`}
        >
          WhatsApp
        </a>
        <button disabled={busy} onClick={() => onToggle(!open)} className={ghost}>
          {open ? "Close registration" : "Reopen registration"}
        </button>
      </div>
      {note && <p className="text-xs text-emerald-300">{note}</p>}
    </div>
  );
}
