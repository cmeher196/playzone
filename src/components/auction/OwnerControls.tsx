"use client";

import { useState } from "react";
import type { AuctionView } from "@/lib/auctions";
import { ghost } from "./shared";
import { OwnerPicker } from "./OwnerPicker";
import { TeamLogoField } from "./TeamLogoField";

/** Organiser/admin: assign or change a team's owner and whether the owner plays. Works in every auction state. */
export function OwnerControls({
  auctionId,
  team,
  busy,
  onPatch,
}: {
  auctionId: string;
  team: AuctionView["teams"][number];
  busy: boolean;
  onPatch: (body: { teamId: string; ownerMobile?: string | null; ownerPlays?: boolean; logo?: string | null }) => void | Promise<unknown>;
}) {
  const [mobile, setMobile] = useState(team.ownerMobile ?? "");
  const [name, setName] = useState(team.ownerName);
  return (
    <div className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-2.5" data-testid="owner-controls">
      <div className="flex flex-wrap items-center gap-2">
        <OwnerPicker auctionId={auctionId} mobile={mobile} name={name} label={`${team.name} owner`} disabled={busy} className="w-48" onChange={(next, nextName) => { setMobile(next); setName(nextName); }} />
        <button disabled={busy || mobile === (team.ownerMobile ?? "")} onClick={() => onPatch({ teamId: team.id, ownerMobile: mobile || null })} className={`${ghost} px-3 py-1.5 text-xs`}>
          {team.ownerMobile ? "Change owner" : "Add owner"}
        </button>
        <label className="flex items-center gap-1.5 text-xs text-white/60">
          <input type="checkbox" checked={!!team.ownerPlays} disabled={busy} onChange={(event) => onPatch({ teamId: team.id, ownerPlays: event.target.checked })} />
          Owner plays
        </label>
      </div>
      <TeamLogoField teamName={team.name} current={team.logoUrl} busy={busy} onSave={(logo) => onPatch({ teamId: team.id, logo })} onRemove={() => onPatch({ teamId: team.id, logo: null })} />
      {team.ownerMobile && !team.ownerName && <p className="text-xs text-white/40">This owner hasn&apos;t registered yet; they get access as soon as they do.</p>}
    </div>
  );
}
