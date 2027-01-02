"use client";

import { useState } from "react";
import { maxRetentionPrice } from "@/lib/auction-rules";
import type { AuctionView } from "@/lib/auctions";
import { OwnerPicker } from "./OwnerPicker";
import { TeamLogo } from "../TeamLogo";
import { danger, field, ghost, isOwnerOf, money, primary, type CallFn, type Viewer } from "./shared";

/**
 * Retention step. Each team keeps at most one player at his previous price and releases the rest.
 * Owners handle their own team; the organiser can handle any team. Locking dissolves the team, and
 * every lock can be undone with Unlock until the organiser freezes retention.
 */
export function RetentionPanel({
  auction,
  canControl,
  viewer,
  busy,
  call,
}: {
  auction: AuctionView;
  canControl: boolean;
  viewer: Viewer;
  busy: boolean;
  call: CallFn;
}) {
  const { rules } = auction;
  const [confirming, setConfirming] = useState<string | null>(null);
  const teams = auction.teams.filter(
    (team) => (team.previousSquad?.length ?? 0) > 0 || !!team.retention?.custom || canControl || isOwnerOf(team, viewer),
  );
  if (teams.length === 0) {
    return canControl ? (
      <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="text-lg font-semibold">Retention</h2>
        <p className="mt-1 text-sm text-white/50">Add teams first. Then search a registered player to retain for each team, or load the previous squads (above) and pick from them.</p>
      </section>
    ) : null;
  }
  const ordered = [...teams].sort((a, b) => Number(isOwnerOf(b, viewer)) - Number(isOwnerOf(a, viewer)));
  const lockedCount = teams.filter((team) => team.retention?.status === "locked").length;
  const limit = maxRetentionPrice(rules);

  return (
    <section className="space-y-4 rounded-3xl border border-emerald-400/20 bg-emerald-400/[0.03] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-emerald-100">Retention</h2>
          <p className="mt-1 max-w-2xl text-xs text-white/50">
            Keep {rules.maxRetentions === 1 ? "1 player" : `up to ${rules.maxRetentions} players`} at the retained price (taken off the {money(rules.purse)} purse) and get {rules.rtmWithRetention} RTM.
            Release everyone to keep the full purse and get {rules.rtmWithoutRetention} RTMs. Locking dissolves the team: everyone not retained goes to the pool.
          </p>
        </div>
        <div className="text-right text-sm">
          <p className="text-white/60">{lockedCount} of {teams.length} teams locked</p>
          {canControl && (
            <button
              disabled={busy}
              onClick={() => call("retention", { action: auction.retentionFrozen ? "unfreeze" : "freeze" })}
              className={`${auction.retentionFrozen ? ghost : primary} mt-2`}
              title="While frozen, owners can't change their own retention"
            >
              {auction.retentionFrozen ? "Unfreeze retention" : "Freeze retention"}
            </button>
          )}
        </div>
      </div>
      {auction.retentionFrozen && <p className="text-xs text-amber-200">Retention is frozen: only the organiser can make changes.</p>}

      <div className="grid gap-4 lg:grid-cols-2">
        {ordered.map((team) => {
          const locked = team.retention?.status === "locked";
          const mine = isOwnerOf(team, viewer);
          const canEdit = canControl || (mine && !auction.retentionFrozen);
          const choice = team.retention?.playerId;
          const retained = team.retention?.custom ?? team.previousSquad?.find((player) => player.id === choice);
          const released = (team.previousSquad ?? []).filter((player) => player.id !== choice);
          const purseAfter = team.initialPurse - (retained?.price ?? 0);
          return (
            <div key={team.id} className={`rounded-2xl border p-4 ${mine ? "border-emerald-400/40 bg-emerald-400/[0.05]" : "border-white/10 bg-white/[0.03]"}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 font-semibold"><TeamLogo url={team.logoUrl} name={team.name} className="h-7 w-7 text-[10px]" />{team.name}{mine && <span className="ml-2 text-xs text-emerald-300">your team</span>}</h3>
                  <p className="text-xs text-white/40">{team.ownerName || team.ownerMobile ? `Owner ${team.ownerName ?? team.ownerMobile}` : "No owner assigned"}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${locked ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/15 text-amber-300"}`}>
                  {locked ? "LOCKED" : "CHOOSING"}
                </span>
              </div>

              {locked ? (
                <div className="mt-3 space-y-1 text-sm">
                  <p className="text-white/80">
                    {retained ? <>Retained <b>{retained.name}</b> at {money(retained.price)}</> : "Released the whole squad"}
                  </p>
                  <p className="text-xs text-white/50">
                    Purse {money(team.purse)} · RTM {team.rtmTotal ?? 0} · {released.length} player{released.length === 1 ? "" : "s"} released ({money(released.reduce((sum, player) => sum + player.price, 0))})
                  </p>
                </div>
              ) : canEdit ? (
                <div className="mt-3 space-y-1.5">
                  {team.retention?.custom && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/50 bg-emerald-400/10 px-3 py-2 text-sm" data-testid="retained-pick">
                      <span>
                        <b>{team.retention.custom.name}</b> <span className="text-xs text-white/40">{team.retention.custom.role} · retained</span>
                      </span>
                      <span>{money(team.retention.custom.price)}</span>
                    </div>
                  )}
                  {(team.previousSquad ?? []).map((player) => {
                    const tooHigh = player.price > limit;
                    return (
                      <label key={player.id} className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm ${choice === player.id ? "border-emerald-400/50 bg-emerald-400/10" : "border-white/10 bg-white/5"} ${tooHigh ? "opacity-50" : ""}`}>
                        <span className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`retain-${team.id}`}
                            checked={choice === player.id}
                            disabled={busy || tooHigh || rules.maxRetentions < 1}
                            onChange={() => call("retention", { action: "choose", teamId: team.id, playerId: player.id })}
                          />
                          {player.name} <span className="text-xs text-white/40">{player.role}</span>
                        </span>
                        <span>{tooHigh ? "too high" : money(player.price)}</span>
                      </label>
                    );
                  })}
                  {canControl && rules.maxRetentions >= 1 && <RetainForm auctionId={auction.id} teamId={team.id} teamName={team.name} limit={limit} busy={busy} call={call} replacing={!!choice} />}
                  <label className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${!choice ? "border-emerald-400/50 bg-emerald-400/10" : "border-white/10 bg-white/5"}`}>
                    <input type="radio" name={`retain-${team.id}`} checked={!choice} disabled={busy} onChange={() => call("retention", { action: "choose", teamId: team.id, playerId: null })} />
                    Release everyone (full purse, {rules.rtmWithoutRetention} RTMs)
                  </label>
                  <p className="pt-1 text-xs text-white/50">
                    After locking: purse {money(purseAfter)} · RTM {choice ? rules.rtmWithRetention : rules.rtmWithoutRetention} · {released.length} released
                  </p>
                  {confirming === team.id ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/30 bg-amber-400/10 p-3 text-sm">
                      <span className="text-amber-100">Lock {team.name}? The team dissolves and {released.length} players go to the pool.</span>
                      <button disabled={busy} onClick={async () => { await call("retention", { action: "lock", teamId: team.id }); setConfirming(null); }} className={primary}>Yes, lock</button>
                      <button onClick={() => setConfirming(null)} className={ghost}>Cancel</button>
                    </div>
                  ) : (
                    <button disabled={busy} onClick={() => setConfirming(team.id)} className={`${primary} w-full`}>Lock {team.name}…</button>
                  )}
                </div>
              ) : (
                <p className="mt-3 text-sm text-white/40">
                  {mine && auction.retentionFrozen ? "Retention is frozen." : "The owner is still deciding. Choices stay private until the team is locked."}
                </p>
              )}

              {locked && canEdit && (
                <button disabled={busy} onClick={() => call("retention", { action: "unlock", teamId: team.id })} className={`${danger} mt-3`} title="Undo the lock: the squad is restored and the released players leave the pool">
                  ↩ Unlock (undo)
                </button>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-white/40">
        Max retention price {money(limit)} (the rest of the purse must cover the reserve for the other squad slots).
      </p>
    </section>
  );
}

/** Organiser: search a registered player and retain him for this team at a chosen price. */
function RetainForm({
  auctionId,
  teamId,
  teamName,
  limit,
  busy,
  call,
  replacing,
}: {
  auctionId: string;
  teamId: string;
  teamName: string;
  limit: number;
  busy: boolean;
  call: CallFn;
  replacing: boolean;
}) {
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState<string | undefined>();
  const [price, setPrice] = useState("");
  const amount = Number(price);
  const valid = !!mobile && Number.isInteger(amount) && amount >= 1 && amount <= limit;
  return (
    <div className="space-y-2 rounded-xl border border-dashed border-emerald-400/30 p-3">
      <p className="text-xs font-semibold text-emerald-200">Retain a registered player</p>
      <div className="flex flex-wrap items-start gap-2">
        <OwnerPicker auctionId={auctionId} mobile={mobile} name={name} label={`${teamName} retained player`} disabled={busy} className="w-52" onChange={(next, nextName) => { setMobile(next); setName(nextName); }} />
        <input
          value={price}
          onChange={(event) => setPrice(event.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          placeholder="Retained price ₹"
          aria-label={`${teamName} retained price`}
          disabled={busy}
          className={`${field} w-36 py-1.5 text-xs`}
        />
        <button
          disabled={busy || !valid}
          onClick={async () => {
            await call("retention", { action: "retain", teamId, mobile, price: amount });
            setMobile("");
            setName(undefined);
            setPrice("");
          }}
          className={primary}
        >
          {replacing ? "Retain instead" : "Retain"}
        </button>
      </div>
      <p className="text-[11px] text-white/40">Search by name or mobile. Max {money(limit)}. He leaves the auction pool when the team is locked.</p>
    </div>
  );
}
