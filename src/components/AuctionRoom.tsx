"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AUCTION_RULE_NOTES, MATCH_RULES, RULE_FIELDS } from "@/lib/auction-rules";
import type { AuctionView } from "@/lib/auctions";
import { BucketCard, TeamCards } from "@/components/auction/Boards";
import { AddToTeam, SquadEditDialog } from "@/components/auction/SquadEditor";
import { OwnerControls } from "@/components/auction/OwnerControls";
import { ShareCard } from "@/components/auction/ShareCard";
import { useAuction } from "@/components/auction/useAuction";
import type { PlayerStats } from "@/lib/stats";
import { LivePanel } from "@/components/auction/LivePanel";
import { RetentionPanel } from "@/components/auction/RetentionPanel";
import { SetupPanel } from "@/components/auction/SetupPanel";
import { button, danger, ghost, money, primary, type ApiResult, type CallFn } from "@/components/auction/shared";

const fmtDate = (value?: string) =>
  value ? new Date(`${value}T00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;

export function AuctionRoom({
  initial,
  stats,
  profiles,
  canControl,
  canDelete = canControl,
  currentUserId,
  currentUserMobile,
  eligibleTeams,
}: {
  initial: AuctionView;
  /** Match history by registration id, for the player on the block. */
  stats: Record<string, PlayerStats>;
  /** Batting and bowling style by registration id, for the player on the block. */
  profiles: Record<string, { battingHand?: string; bowlingStyle?: string }>;
  /** The organiser or an admin. */
  canControl: boolean;
  /** The creator or an admin; co-organisers can run the auction but not delete it. */
  canDelete?: boolean;
  /** The logged-in player's own registration id — undefined for guests. */
  currentUserId?: string;
  currentUserMobile?: string;
  /** App teams the organiser may add. */
  eligibleTeams: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [auction, setAuction] = useAuction(initial);
  const [startedInSetup] = useState(initial.status === "setup");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState<{ teamId: string; playerId: string } | null>(null);
  const isSetup = auction.status === "setup";
  const current = auction.players.find((player) => player.id === auction.currentPlayerId);
  const pending = auction.players.filter((player) => player.status === "pending").length;
  const unsold = auction.players.filter((player) => player.status === "unsold").length;
  const awaitingRetention = auction.rulesFormat
    ? auction.teams.filter((team) => (team.previousSquad?.length ?? 0) > 0 && team.retention?.status !== "locked")
    : [];
  const startBlocker = !isSetup
    ? null
    : auction.teams.length < 2
      ? "Needs at least 2 teams"
      : awaitingRetention.length > 0
        ? `Waiting for retention: ${awaitingRetention.map((team) => team.name).join(", ")}`
        : auction.players.length < 1
          ? "The pool is empty"
          : null;

  const call: CallFn = useCallback(
    async (path, body, method = "POST"): Promise<ApiResult> => {
      setBusy(true);
      setError(null);
      try {
        const response = await fetch(`/api/auctions/${auction.id}${path ? `/${path}` : ""}`, {
          method,
          headers: { "Content-Type": "application/json" },
          body: body ? JSON.stringify(body) : undefined,
        });
        const data = (await response.json().catch(() => ({}))) as ApiResult["data"];
        if (!response.ok || !data.auction) {
          setError(data.error ?? "Auction action failed.");
          return { ok: false, data };
        }
        setAuction(data.auction);
        return { ok: true, data };
      } catch {
        setError("Network error. Please try again.");
        return { ok: false, data: { error: "Network error." } };
      } finally {
        setBusy(false);
      }
    },
    [auction.id, setAuction],
  );

  async function deleteAuction() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/auctions/${auction.id}`, { method: "DELETE" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not delete the auction.");
        setConfirmDelete(false);
        return;
      }
      router.push("/auctions");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const { rules } = auction;
  const when = fmtDate(auction.date);
  const matchDay = fmtDate(auction.matchDate);

  return (
    <div className="space-y-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{auction.name}</h1>
          <p className="mt-1 text-sm text-white/50">
            {isSetup ? "Setup" : auction.status === "live" ? `Live · round ${auction.round}` : "Completed"} · {pending} pending · {unsold} unsold{!canControl && " · view only"}
          </p>
          {(when || matchDay || auction.venue) && (
            <p className="mt-1 text-sm text-white/40">
              {when && `📅 Auction ${when}${auction.time ? `, ${auction.time}` : ""}`}
              {when && matchDay && "  ·  "}
              {matchDay && `🏏 Match day ${matchDay}`}
              {(when || matchDay) && auction.venue && "  ·  "}
              {auction.venue && `📍 ${auction.venue}`}
            </p>
          )}
          {auction.description && <p className="mt-1 text-sm text-white/40">{auction.description}</p>}
        </div>

        {canControl && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {auction.canUndo && (
              <button disabled={busy} onClick={() => call("undo")} className={`${button} border border-amber-300/40 bg-amber-400/10 text-amber-100 hover:bg-amber-400/20`} title="Take back the last action">
                ↩ Undo{auction.undoLabel ? `: ${auction.undoLabel}` : ""}
              </button>
            )}
            {isSetup && (
              <button disabled={busy || startBlocker !== null} title={startBlocker ?? undefined} onClick={() => call("start")} className={primary}>
                ▶ Start auction
              </button>
            )}
            <Link href={`/auctions/${auction.id}/edit`} className={ghost}>✎ Edit</Link>
            {canDelete && auction.status !== "live" &&
              (confirmDelete ? (
                <span className="flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-sm text-rose-100">
                  Delete this auction for good?
                  <button disabled={busy} onClick={deleteAuction} className={danger}>Delete</button>
                  <button onClick={() => setConfirmDelete(false)} className={ghost}>Cancel</button>
                </span>
              ) : (
                <button onClick={() => setConfirmDelete(true)} className={danger}>🗑 Delete</button>
              ))}
          </div>
        )}
      </header>

      {isSetup && canControl && startBlocker && <p className="text-xs text-amber-200">Can&apos;t start yet: {startBlocker}.</p>}
      {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}

      <details className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm">
        <summary className="cursor-pointer font-semibold text-white/80">Auction rules</summary>
        {auction.rulesFormat ? (
          <div className="mt-3 space-y-3">
            <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              {RULE_FIELDS.map((field) => (
                <div key={field.key} className="flex justify-between gap-3 border-b border-white/5 py-1">
                  <dt className="text-white/50">{field.label}</dt>
                  <dd>{field.money ? money(rules[field.key]) : rules[field.key]}</dd>
                </div>
              ))}
            </dl>
            <ul className="list-disc space-y-1 pl-5 text-xs text-white/60">
              {AUCTION_RULE_NOTES.map((note) => <li key={note}>{note}</li>)}
            </ul>
            <p className="text-xs font-semibold text-white/60">Match rules</p>
            <ul className="list-disc space-y-1 pl-5 text-xs text-white/60">
              {MATCH_RULES.map((note) => <li key={note}>{note}</li>)}
            </ul>
          </div>
        ) : (
          <p className="mt-2 text-white/50">This auction was created before retention, reserve and RTM rules existed, so it runs with a {money(rules.purse)} purse and {money(rules.increment)} bid steps.</p>
        )}
      </details>

      {isSetup && canControl && (
        <ShareCard
          auctionId={auction.id}
          auctionName={auction.name}
          open={auction.registrationOpen !== false}
          busy={busy}
          onToggle={(open) => call("", { registrationOpen: open }, "PATCH")}
        />
      )}
      {isSetup && (
        <SetupPanel auction={auction} canControl={canControl} viewer={{ id: currentUserId, mobile: currentUserMobile }} busy={busy} call={call} eligibleTeams={eligibleTeams} />
      )}
      {isSetup && auction.rulesFormat && (
        <RetentionPanel auction={auction} canControl={canControl} viewer={{ id: currentUserId, mobile: currentUserMobile }} busy={busy} call={call} />
      )}
      {!isSetup && <LivePanel animateInitial={startedInSetup} auction={auction} canControl={canControl} busy={busy} call={call} stats={stats} profiles={profiles} />}

      <BucketCard auction={auction} />
      <TeamCards
        auction={auction}
        ownerControls={
          canControl && !isSetup
            ? (team) => (
                <>
                  <OwnerControls auctionId={auction.id} key={`${team.id}-${team.ownerMobile ?? ""}`} team={team} busy={busy} onPatch={(body) => call("teams", body, "PATCH")} />
                  <AddToTeam auction={auction} team={team} busy={busy} call={call} />
                </>
              )
            : undefined
        }
        onEditPlayer={canControl && !isSetup ? (team, player) => setEditing({ teamId: team.id, playerId: player.playerId }) : undefined}
      />
      {editing && (() => {
        const team = auction.teams.find((item) => item.id === editing.teamId);
        const player = team?.players.find((item) => item.playerId === editing.playerId);
        return team && player ? <SquadEditDialog key={`${team.id}-${player.playerId}-${player.price}`} auction={auction} team={team} player={player} busy={busy} call={call} onClose={() => setEditing(null)} /> : null;
      })()}
      <p className="text-xs text-white/35">Organizer: {auction.ownerName}. The board refreshes automatically for viewers.</p>
    </div>
  );
}
