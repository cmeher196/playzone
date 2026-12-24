"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoadingOverlay } from "./LoadingOverlay";
import { appConfig } from "@/lib/config";
import { DEFAULT_RULES, RULE_FIELDS, type AuctionRules } from "@/lib/auction-rules";
import type { AuctionView } from "@/lib/auctions";

type TournamentOption = { id: string; name: string };
const input = "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none focus:border-emerald-400/60 disabled:opacity-50";

const asStrings = (rules: AuctionRules) =>
  Object.fromEntries(RULE_FIELDS.map((field) => [field.key, String(rules[field.key])])) as Record<keyof AuctionRules, string>;

/**
 * Creates a cricket auction, or edits an existing one when `auction` is given. The rules start from
 * the SMPL 2.0 format (purse, reserve per slot, retention, RTM). Teams, squads and owners are added
 * on the auction's own page once it exists.
 */
export function AuctionCreateForm({ tournaments, auction }: { tournaments: TournamentOption[]; auction?: AuctionView }) {
  const router = useRouter();
  const editing = Boolean(auction);
  // The rules are fixed once the auction is live or any team has locked its retention.
  const rulesLocked = Boolean(auction && (auction.status !== "setup" || auction.teams.some((team) => team.retention?.status === "locked")));
  const [name, setName] = useState(auction?.name ?? "");
  const [rules, setRules] = useState(asStrings(auction?.rules ?? DEFAULT_RULES));
  const [date, setDate] = useState(auction?.date ?? "");
  const [time, setTime] = useState(auction?.time ?? "");
  const [matchDate, setMatchDate] = useState(auction?.matchDate ?? "");
  const [tournamentId, setTournamentId] = useState(auction?.tournamentId ?? "");
  const [venue, setVenue] = useState(auction?.venue ?? "");
  const [description, setDescription] = useState(auction?.description ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const ruleNumbers = Object.fromEntries(RULE_FIELDS.map((field) => [field.key, Number(rules[field.key])]));
      const response = await fetch(editing ? `/api/auctions/${auction!.id}` : "/api/auctions", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          ...(rulesLocked ? {} : { rules: ruleNumbers }),
          date: date || undefined,
          time: time || undefined,
          matchDate: matchDate || undefined,
          tournamentId: tournamentId || undefined,
          venue: venue || undefined,
          description: description || undefined,
        }),
      });
      const data = (await response.json()) as { error?: string; auction?: { id: string } };
      if (!response.ok || !data.auction) {
        setError(data.error ?? (editing ? "Could not save the auction." : "Could not create auction."));
        return;
      }
      router.push(`/auctions/${data.auction.id}`);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const tournamentName = tournaments.find((tournament) => tournament.id === tournamentId)?.name;

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <form onSubmit={submit} className="space-y-6 rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-emerald-100/80">
              Auction name
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder={`${appConfig.leagueName} 2.0 Auction`} className={`${input} mt-1.5`} />
            </label>
            <label className="text-sm font-medium text-emerald-100/80">
              Sport
              <select value="cricket" disabled className={`${input} mt-1.5`}>
                <option value="cricket" className="bg-[#0a1712]">Cricket</option>
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-medium text-emerald-100/80">
              Auction date <span className="text-white/40">(optional)</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={`${input} mt-1.5 [color-scheme:dark]`} />
            </label>
            <label className="text-sm font-medium text-emerald-100/80">
              Start time <span className="text-white/40">(optional)</span>
              <input type="time" value={time} onChange={(event) => setTime(event.target.value)} className={`${input} mt-1.5 [color-scheme:dark]`} />
            </label>
            <label className="text-sm font-medium text-emerald-100/80">
              Match day <span className="text-white/40">(optional)</span>
              <input type="date" value={matchDate} onChange={(event) => setMatchDate(event.target.value)} className={`${input} mt-1.5 [color-scheme:dark]`} />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-emerald-100/80">
              Venue / Online <span className="text-white/40">(optional)</span>
              <input value={venue} onChange={(event) => setVenue(event.target.value)} placeholder="Online, or a venue name" className={`${input} mt-1.5`} />
            </label>
            <label className="text-sm font-medium text-emerald-100/80">
              Link to a tournament <span className="text-white/40">(optional)</span>
              <select value={tournamentId} onChange={(event) => setTournamentId(event.target.value)} className={`${input} mt-1.5`}>
                <option value="" className="bg-[#0a1712]">None</option>
                {tournaments.map((tournament) => (
                  <option key={tournament.id} value={tournament.id} className="bg-[#0a1712]">{tournament.name}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-sm font-medium text-emerald-100/80">
            Description <span className="text-white/40">(optional)</span>
            <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g. Second player auction" className={`${input} mt-1.5`} />
          </label>

          <fieldset className="space-y-3 rounded-2xl border border-white/10 p-4">
            <legend className="px-2 text-sm font-semibold text-emerald-100/80">Rules</legend>
            {rulesLocked && (
              <p className="text-xs text-amber-200">
                The rules are fixed because a team has locked its retention or the auction has started. Unlock the teams first to change them.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              {RULE_FIELDS.map((field) => (
                <label key={field.key} className="text-sm font-medium text-emerald-100/80">
                  {field.label}{field.money ? " (₹)" : ""}
                  <input
                    type="number"
                    min={0}
                    step={1}
                    disabled={rulesLocked}
                    value={rules[field.key]}
                    onChange={(event) => setRules({ ...rules, [field.key]: event.target.value })}
                    className={`${input} mt-1.5`}
                  />
                  {field.hint && <span className="mt-1 block text-xs font-normal text-white/40">{field.hint}</span>}
                </label>
              ))}
            </div>
            {!rulesLocked && (
              <button type="button" onClick={() => setRules(asStrings(DEFAULT_RULES))} className="text-xs font-semibold text-emerald-300 hover:text-emerald-200">
                Reset to the SMPL 2.0 defaults
              </button>
            )}
          </fieldset>

          {error && <p className="text-sm text-rose-400">{error}</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 px-4 py-3 text-sm font-semibold text-emerald-950 transition hover:from-emerald-400 hover:to-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Saving…" : editing ? "Save changes" : "Create auction"}
            </button>
            <button type="button" onClick={() => router.back()} className="rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-white/70 transition hover:bg-white/10">
              Cancel
            </button>
          </div>
        </form>

        <aside className="h-fit space-y-3 rounded-3xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="text-sm font-semibold text-emerald-100/80">Quick Summary</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-white/50">Tournament</dt><dd className="text-right text-white">{tournamentName ?? "—"}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-white/50">Auction</dt><dd className="text-right text-white">{date || "—"}{time ? ` · ${time}` : ""}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-white/50">Match day</dt><dd className="text-right text-white">{matchDate || "—"}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-white/50">Purse / team</dt><dd className="text-right text-white">₹{Number(rules.purse || 0).toLocaleString("en-IN")}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-white/50">Base / step</dt><dd className="text-right text-white">₹{Number(rules.basePrice || 0).toLocaleString("en-IN")} / ₹{Number(rules.increment || 0).toLocaleString("en-IN")}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-white/50">Squad</dt><dd className="text-right text-white">{rules.maxSquad} auction players (retained included), up to {rules.maxSquadOwnerPlays} with the owner</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-white/50">Reserve / slot</dt><dd className="text-right text-white">₹{Number(rules.reservePerSlot || 0).toLocaleString("en-IN")}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-white/50">RTMs</dt><dd className="text-right text-white">{rules.rtmWithRetention} kept · {rules.rtmWithoutRetention} released</dd></div>
          </dl>
          <p className="border-t border-white/10 pt-3 text-xs text-white/40">
            Teams, previous squads and owners are added on the auction page once it&apos;s created.
          </p>
        </aside>
      </div>
      {busy && <LoadingOverlay message={editing ? "Saving…" : "Creating auction…"} />}
    </>
  );
}
