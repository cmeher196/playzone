"use client";

import { useState } from "react";
import type { AuctionView } from "@/lib/auctions";
import { field, ghost } from "./shared";

/** Organiser/admin: assign or change a team's owner and whether the owner plays. Works in every auction state. */
export function OwnerControls({
  team,
  busy,
  onPatch,
}: {
  team: AuctionView["teams"][number];
  busy: boolean;
  onPatch: (body: { teamId: string; ownerMobile?: string | null; ownerPlays?: boolean }) => void | Promise<unknown>;
}) {
  const [mobile, setMobile] = useState(team.ownerMobile ?? "");
  const valid = mobile === "" || /^[6-9]\d{9}$/.test(mobile);
  return (
    <div className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5" data-testid="owner-controls">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={mobile}
          onChange={(event) => setMobile(event.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          maxLength={10}
          placeholder="Owner mobile"
          aria-label={`${team.name} owner mobile`}
          className={`${field} w-36 py-1.5 text-xs`}
        />
        <button disabled={busy || !valid || mobile === (team.ownerMobile ?? "")} onClick={() => onPatch({ teamId: team.id, ownerMobile: mobile || null })} className={`${ghost} px-3 py-1.5 text-xs`}>
          {team.ownerMobile ? "Change owner" : "Add owner"}
        </button>
        <label className="flex items-center gap-1.5 text-xs text-white/60">
          <input type="checkbox" checked={!!team.ownerPlays} disabled={busy} onChange={(event) => onPatch({ teamId: team.id, ownerPlays: event.target.checked })} />
          Owner plays
        </label>
      </div>
      {!valid && <p className="text-xs text-rose-300">Enter a valid 10-digit mobile number.</p>}
      {team.ownerMobile && !team.ownerName && <p className="text-xs text-white/40">This owner hasn&apos;t registered yet; they get access as soon as they do.</p>}
    </div>
  );
}
