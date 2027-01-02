"use client";

import { useState } from "react";
import Link from "next/link";
import { PLAYER_TYPES } from "@/lib/validation";
import type { AuctionView } from "@/lib/auctions";
import { ImportPlayers } from "./ImportPlayers";
import { OwnerPicker } from "./OwnerPicker";
import { TeamLogoField } from "./TeamLogoField";
import { TeamLogo } from "../TeamLogo";
import { danger, field, ghost, isOwnerOf, money, primary, type AuctionTeamView, type CallFn, type Viewer } from "./shared";

const SHEET_EXAMPLE = `Team\tPlayer\tMobile\tRole\tPrice
Red Hawks\tAmit Sharma\t9876543210\tBatsman\t30000
Red Hawks\tRavi Kumar\t9876543211\tBowler\t20000`;

/** Player registration for everyone, plus (for the organiser) teams, owners and the previous squads. */
/** The paste-a-sheet way to load previous squads is hidden: retention is set in the Retention panel. Flip to bring it back. */
const SHOW_SQUAD_SHEET = false;

export function SetupPanel({
  auction,
  canControl,
  viewer,
  busy,
  call,
  eligibleTeams,
}: {
  auction: AuctionView;
  canControl: boolean;
  viewer: Viewer;
  busy: boolean;
  call: CallFn;
  eligibleTeams: { id: string; name: string }[];
}) {
  const [teamName, setTeamName] = useState("");
  const [ownerMobile, setOwnerMobile] = useState("");
  const [ownerName, setOwnerName] = useState<string | undefined>();
  const [logo, setLogo] = useState<string | undefined>();
  const [existingTeam, setExistingTeam] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [sheet, setSheet] = useState("");
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [editingSquad, setEditingSquad] = useState<string | null>(null);
  const available = eligibleTeams.filter((team) => !auction.teams.some((item) => item.id === team.id));

  async function importSheet() {
    setImportErrors([]);
    setImportNote(null);
    const result = await call("squads", { text: sheet });
    if (result.ok) {
      setImportNote(`Loaded ${result.data.imported} players across ${result.data.teams} teams.`);
      setSheet("");
      setShowImport(false);
    } else if (result.data.errors) setImportErrors(result.data.errors);
  }

  async function addTeam() {
    const result = await call("teams", { name: teamName, ownerMobile: ownerMobile || undefined, logo });
    if (result.ok) {
      setTeamName("");
      setOwnerMobile("");
      setOwnerName(undefined);
      setLogo(undefined);
    }
  }

  return (
    <section className="space-y-5 rounded-3xl border border-emerald-400/20 bg-emerald-400/[0.03] p-5">
      <h2 className="text-lg font-semibold text-emerald-100">Setup</h2>

      {/* Read-only viewers get no registration button: players join through the link the organiser shares. */}
      {canControl && (
        <div className="flex flex-wrap items-center gap-3">
          {auction.registrationOpen === false ? (
            <p className="text-sm text-white/40">Player registration is closed.</p>
          ) : (
            <Link href={`/auctions/${auction.id}/register`} className={primary}>
              🙋 Open the registration form
            </Link>
          )}
        </div>
      )}

      {canControl && (
        <div className="space-y-4 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {SHOW_SQUAD_SHEET && (
              <button onClick={() => setShowImport(!showImport)} className={primary}>
                {showImport ? "Close" : "⬆ Load previous squads (paste sheet)"}
              </button>
            )}
            {importNote && <span className="text-sm text-emerald-300">{importNote}</span>}
          </div>
          {SHOW_SQUAD_SHEET && showImport && (
            <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-xs text-white/50">
                One player per line: <b>Team, Player, Mobile, Role, Price</b>. Paste straight from Excel or Google Sheets (tab-separated), or use commas. A header row is optional. A team named here gets its squad replaced; new team names create new teams.
              </p>
              <textarea value={sheet} onChange={(event) => setSheet(event.target.value)} rows={8} placeholder={SHEET_EXAMPLE} className={`${field} w-full font-mono text-xs`} />
              {importErrors.length > 0 && (
                <ul className="space-y-0.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {importErrors.map((message) => <li key={message}>{message}</li>)}
                </ul>
              )}
              <div className="flex gap-2">
                <button disabled={busy || !sheet.trim()} onClick={importSheet} className={primary}>Load squads</button>
                <button onClick={() => { setShowImport(false); setImportErrors([]); }} className={ghost}>Cancel</button>
              </div>
            </div>
          )}

          <ImportPlayers auctionId={auction.id} busy={busy} call={call} />

          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-white/50">
              Add a team
              <input value={teamName} onChange={(event) => setTeamName(event.target.value)} placeholder="Team name" className={`${field} mt-1 block`} />
            </label>
            <div className="text-xs text-white/50">
              Logo (optional)
              <div className="mt-1"><TeamLogoField teamName={teamName} value={logo} onChange={setLogo} busy={busy} /></div>
            </div>
            <label className="text-xs text-white/50">
              Owner (optional)
              <OwnerPicker auctionId={auction.id} mobile={ownerMobile} name={ownerName} label="Owner" disabled={busy} className="mt-1 w-56" onChange={(next, nextName) => { setOwnerMobile(next); setOwnerName(nextName); }} />
            </label>
            <button disabled={busy || teamName.trim().length < 2} onClick={addTeam} className={primary}>+ Add team</button>
            {available.length > 0 && (
              <>
                <select value={existingTeam} onChange={(event) => setExistingTeam(event.target.value)} className={field}>
                  <option value="" className="bg-[#0a1712]">…or an existing app team</option>
                  {available.map((team) => <option key={team.id} value={team.id} className="bg-[#0a1712]">{team.name}</option>)}
                </select>
                <button disabled={busy || !existingTeam} onClick={async () => { await call("teams", { teamId: existingTeam }); setExistingTeam(""); }} className={ghost}>Add</button>
              </>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-white/70">Teams ({auction.teams.length})</h3>
            {auction.teams.length === 0 && <p className="text-xs text-white/30">None yet: load the previous squads or add a team.</p>}
            {auction.teams.map((team) => (
              <TeamRow key={team.id} team={team} auction={auction} busy={busy} call={call} editing={editingSquad === team.id} onEdit={(open) => setEditingSquad(open ? team.id : null)} />
            ))}
          </div>
        </div>
      )}

      {!canControl && auction.teams.length > 0 && (
        <p className="text-sm text-white/50">
          {auction.teams.length} teams
          {auction.teams.some((team) => isOwnerOf(team, viewer)) ? ": you own one of them, so you can handle its retention below." : "."}
        </p>
      )}

      <div>
        <h3 className="mb-2 text-sm font-semibold text-white/70">Registered players ({auction.players.length})</h3>
        <div className="max-h-56 space-y-1.5 overflow-y-auto">
          {auction.players.length === 0 && <p className="text-xs text-white/30">None yet.</p>}
          {auction.players.map((player) => {
            const canRemove = canControl;
            return (
              <div key={player.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm">
                <span>
                  {player.name} <span className="text-xs text-white/40">· {player.category}{player.previousTeamName ? ` · released by ${player.previousTeamName}` : ""}</span>
                </span>
                {canRemove && (
                  <button disabled={busy} onClick={() => call("players", { registrationId: player.registrationId ?? player.id }, "DELETE")} className="text-xs font-semibold text-rose-300 hover:text-rose-200" title="Remove from the pool">✕</button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function TeamRow({
  team, auction, busy, call, editing, onEdit,
}: {
  team: AuctionTeamView;
  auction: AuctionView;
  busy: boolean;
  call: CallFn;
  editing: boolean;
  onEdit: (open: boolean) => void;
}) {
  const [owner, setOwner] = useState(team.ownerMobile ?? "");
  const [ownerName, setOwnerName] = useState(team.ownerName);
  const locked = team.retention?.status === "locked";
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-medium">
          <TeamLogo url={team.logoUrl} name={team.name} className="h-8 w-8" />
          <span>{team.name} <span className="text-xs text-white/40">· {team.previousSquad?.length ?? 0} previous players{locked ? " · locked" : ""}</span></span>
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <TeamLogoField teamName={team.name} current={team.logoUrl} busy={busy} onSave={(logo) => call("teams", { teamId: team.id, logo }, "PATCH")} onRemove={() => call("teams", { teamId: team.id, logo: null }, "PATCH")} />
          <OwnerPicker auctionId={auction.id} mobile={owner} name={ownerName} label={`${team.name} owner`} disabled={busy} className="w-48" onChange={(next, nextName) => { setOwner(next); setOwnerName(nextName); }} />
          <button disabled={busy || owner === (team.ownerMobile ?? "")} onClick={() => call("teams", { teamId: team.id, ownerMobile: owner || null }, "PATCH")} className={ghost}>Save owner</button>
          <label className="flex items-center gap-1.5 text-xs text-white/60" title={`The owner plays on top of the ${auction.rules.maxSquad} auction players, making a team of ${auction.rules.maxSquad + 1}. Optional.`}>
            <input type="checkbox" checked={!!team.ownerPlays} disabled={busy} onChange={(event) => call("teams", { teamId: team.id, ownerPlays: event.target.checked }, "PATCH")} />
            Owner plays
          </label>
          <button disabled={locked} onClick={() => onEdit(!editing)} className={ghost} title={locked ? "Unlock the team's retention to edit its squad" : undefined}>{editing ? "Close squad" : "Edit squad"}</button>
          <button disabled={busy || locked} onClick={() => call("teams", { teamId: team.id }, "DELETE")} className={danger} title={locked ? "Unlock the team's retention first" : "Remove team"}>✕</button>
        </div>
      </div>
      {team.ownerMobile && <p className="mt-1 text-xs text-white/40">{team.ownerName ? `Owner: ${team.ownerName}` : "Owner hasn't registered yet; they'll get access once they do."}</p>}
      {editing && <SquadEditor team={team} busy={busy} call={call} onDone={() => onEdit(false)} maxPrice={auction.rules.purse} />}
    </div>
  );
}

interface Row { name: string; mobile: string; role: string; price: string }

function SquadEditor({ team, busy, call, onDone, maxPrice }: { team: AuctionTeamView; busy: boolean; call: CallFn; onDone: () => void; maxPrice: number }) {
  const [rows, setRows] = useState<Row[]>(
    (team.previousSquad ?? []).map((player) => ({ name: player.name, mobile: player.mobile ?? "", role: player.role, price: String(player.price) })),
  );
  const [error, setError] = useState<string | null>(null);
  const update = (index: number, patch: Partial<Row>) => setRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  async function save() {
    setError(null);
    const squad = rows.filter((row) => row.name.trim() || row.price);
    const result = await call("teams", {
      teamId: team.id,
      squad: squad.map((row) => ({ name: row.name, mobile: row.mobile || undefined, role: row.role, price: Number(row.price.replace(/[₹,\s]/g, "")) })),
    }, "PATCH");
    if (result.ok) onDone();
    else setError(result.data.error ?? "Could not save the squad.");
  }

  return (
    <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
      <p className="text-xs text-white/50">Previous squad of {team.name} with the price each player was bought at (up to {money(maxPrice)}).</p>
      {rows.map((row, index) => (
        <div key={index} className="flex flex-wrap items-center gap-2">
          <input value={row.name} onChange={(event) => update(index, { name: event.target.value })} placeholder="Player name" className={`${field} w-40 py-1.5`} />
          <input value={row.mobile} onChange={(event) => update(index, { mobile: event.target.value })} inputMode="numeric" maxLength={10} placeholder="Mobile" className={`${field} w-32 py-1.5`} />
          <select value={row.role} onChange={(event) => update(index, { role: event.target.value })} className={`${field} py-1.5`}>
            {PLAYER_TYPES.map((type) => <option key={type} value={type} className="bg-[#0a1712]">{type}</option>)}
          </select>
          <input value={row.price} onChange={(event) => update(index, { price: event.target.value })} inputMode="numeric" placeholder="Price ₹" className={`${field} w-28 py-1.5`} />
          <button onClick={() => setRows(rows.filter((_, i) => i !== index))} className="text-xs font-semibold text-rose-300 hover:text-rose-200" title="Remove player">✕</button>
        </div>
      ))}
      {error && <p className="text-xs text-rose-300">{error}</p>}
      <div className="flex gap-2">
        <button onClick={() => setRows([...rows, { name: "", mobile: "", role: "All-Rounder", price: "" }])} className={ghost}>+ Add player</button>
        <button disabled={busy} onClick={save} className={primary}>Save squad</button>
        <button onClick={onDone} className={ghost}>Cancel</button>
      </div>
    </div>
  );
}
