import { randomInt } from "node:crypto";
import type { ImportRow } from "./player-import";
import type { Smpl1Public } from "./smpl1-stats";
import {
  deleteStoredItem,
  insertStoredItem,
  readStoredArray,
  readStoredItem,
  replaceStoredItemAtRevision,
} from "./mongo";
import { findById, findByMobile } from "./registrations";
import { playerPhotoUrl } from "./photo-url";
import { findTeamMember, teamMembers } from "./auction-members";
import {
  bidBlocker,
  DEFAULT_RULES,
  isWaiting,
  legacyRules,
  maxRetentionPrice,
  normalizeRules,
  rtmCardsFor,
  squadLimit,
  summarizeBucket,
  type AuctionRules,
  type SheetRow,
} from "./auction-rules";

export type AuctionSport = "cricket";
export type AuctionStatus = "setup" | "live" | "completed";
export type AuctionPlayerStatus = "pending" | "current" | "sold" | "unsold";

export interface AuctionPlayer {
  id: string;
  registrationId?: string;
  name: string;
  mobile?: string;
  basePrice: number;
  category: string;
  status: AuctionPlayerStatus;
  round: number;
  soldToTeamId?: string;
  soldPrice?: number;
  soldViaRtm?: boolean;
  /** An RTM has already been run on this player, so it can't be run again in a later round. */
  rtmUsed?: boolean;
  /** "released" players came from a team's previous squad; they are the left-out bucket. */
  source?: "registered" | "released" | "imported" | "manual";
  previousTeamId?: string;
  /** The team matching the SMPL 1.0 team the player named when registering; it gets the RTM when there is no squad sheet entry. */
  smpl1TeamId?: string;
  previousTeamName?: string;
  previousPrice?: number;
  /** From the registration form. */
  age?: number;
  flat?: string;
  /** Old registrations may still carry one; it is no longer collected and never shown to viewers. */
  whatsapp?: string;
  smpl1Team?: string;
  photoUrl?: string;
}

export interface AuctionSquadPlayer {
  playerId: string;
  name: string;
  /** What the team paid (the winning bid), or the retention price for a retained player. */
  price: number;
  /** The player's base price in this auction; not set for retained players. */
  basePrice?: number;
  category: string;
  retained?: boolean;
  /** Account id and photo, kept so team screens can show the player without a lookup. */
  registrationId?: string;
  photoUrl?: string;
}

/** A player on a team's squad from the previous auction, with the price he was bought at. */
export interface PreviousPlayer {
  id: string;
  name: string;
  mobile?: string;
  role: string;
  price: number;
  registrationId?: string;
}

export interface TeamRetention {
  /** "draft" while the owner is still choosing; "locked" once the squad has been dissolved. */
  status: "draft" | "locked";
  playerId?: string;
  /** A registered player picked directly for retention (not from the previous squad), with his retained price. */
  custom?: PreviousPlayer;
  /** His auction-pool entry, kept while the team is locked so Unlock can put him back. Organiser only. */
  poolEntry?: AuctionPlayer;
  lockedAt?: string;
}

export interface AuctionTeam {
  id: string;
  name: string;
  /** The team's logo (a small picture served from /api/avatar). */
  logoUrl?: string;
  initialPurse: number;
  purse: number;
  players: AuctionSquadPlayer[];
  ownerId?: string;
  ownerName?: string;
  ownerMobile?: string;
  /** The owner's registered details, shown when the owner plays. They carry no base or bid price. */
  ownerPhotoUrl?: string;
  ownerRole?: string;
  ownerAge?: number;
  /** When the owner also plays, the team may have one extra player. */
  ownerPlays?: boolean;
  previousSquad?: PreviousPlayer[];
  retention?: TeamRetention;
  rtmTotal?: number;
  rtmLeft?: number;
}

export interface AuctionBid {
  teamId: string;
  teamName: string;
  amount: number;
  at: string;
}

/**
 * A right-to-match in progress, started when bidding closes on a player the other team used to hold.
 * `offer`: the previous team decides whether to use its RTM (nothing is spent yet).
 * `raise`: the RTM is spent and the highest bidder may raise once.
 * `match`: the previous team accepts or rejects the final bid.
 */
export interface RtmState {
  teamId: string;
  playerId: string;
  step: "offer" | "raise" | "match";
  leaderTeamId: string;
  bid: number;
  originalBid: number;
}

const SNAPSHOT_KEYS = [
  "teams",
  "players",
  "round",
  "status",
  "currentPlayerId",
  "currentBid",
  "currentBidTeamId",
  "bidHistory",
  "rtm",
  "retentionFrozen",
  "completedAt",
  "lastResult",
] as const;

/** Everything a live action can change, saved before the action so it can be undone. */
export interface AuctionSnapshot {
  label: string;
  at: string;
  state: Pick<Auction, (typeof SNAPSHOT_KEYS)[number]>;
}

const UNDO_LIMIT = 25;

export interface CoOrganiser {
  id: string;
  name: string;
  mobile?: string;
}

export interface Auction {
  id: string;
  name: string;
  sport?: AuctionSport;
  ownerId: string;
  ownerName: string;
  /** Registered players who run the auction with the organiser: same rights, except managing co-organisers and deleting. */
  coOrganisers?: CoOrganiser[];
  status: AuctionStatus;
  round: number;
  initialPurse: number;
  /** Base price given to every player who self-registers. */
  defaultBasePrice: number;
  /** Rules of this auction. Auctions created before rules existed don't have any and keep the old behaviour. */
  rules?: AuctionRules;
  /** Optional — the auction date/time, and the single tournament it's
   * dedicated to, if any. Purely informational; registration eligibility
   * isn't restricted by this link. */
  date?: string;
  time?: string;
  matchDate?: string;
  tournamentId?: string;
  /** Optional venue (or "Online") and a short description, shown on the
   * auction's card/page. Purely informational. */
  venue?: string;
  description?: string;
  teams: AuctionTeam[];
  players: AuctionPlayer[];
  currentPlayerId?: string;
  currentBid?: number;
  currentBidTeamId?: string;
  /** When the player on the block closes unless another bid comes in (ISO time). Unset while paused for an RTM. */
  bidHistory: AuctionBid[];
  rtm?: RtmState;
  /** Once frozen, team owners can no longer change their own retention. */
  retentionFrozen?: boolean;
  /** The public registration link accepts players while this isn't false (and the auction is in setup). */
  registrationOpen?: boolean;
  undoStack?: AuctionSnapshot[];
  revision?: number;
  createdAt: string;
  completedAt?: string;
  /** How the player brought in last ended, shown on the main screen until the next player is drawn. */
  lastResult?: { playerId: string; name: string; result: "sold" | "unsold"; teamName?: string; price?: number; viaRtm?: boolean };
}

async function readAll(): Promise<Auction[]> {
  return readStoredArray<Auction>("auctions", "auctions.json");
}

function nextId(items: Auction[]): string {
  const max = items.reduce((value, auction) => {
    const match = /^AUC-(\d+)$/.exec(auction.id);
    return Math.max(value, match ? Number(match[1]) : 0);
  }, 0);
  return `AUC-${String(max + 1).padStart(3, "0")}`;
}

export async function listAuctions(): Promise<Auction[]> {
  return (await readAll()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getAuction(id: string): Promise<Auction | undefined> {
  const auction = await readStoredItem<Auction>("auctions", "auctions.json", id);
  if (auction) await fillSquadPhotos(auction);
  return auction;
}

/**
 * Squad players (retained or bought) show their picture on the team. Entries made before photos were
 * carried over, and retained players who never registered through the link, get it from the pool entry
 * or the player's account. It is saved with the next change to the auction.
 */
async function fillSquadPhotos(auction: Auction): Promise<void> {
  for (const team of auction.teams) {
    for (const squad of team.players) {
      if (squad.photoUrl) continue;
      const entry = auction.players.find((player) => (player.registrationId ?? player.id) === squad.playerId);
      const registrationId = squad.registrationId ?? entry?.registrationId;
      squad.registrationId ??= registrationId;
      squad.photoUrl = entry?.photoUrl;
      // A squad entry's playerId is the account id when the player is registered.
      const accountId = registrationId ?? (squad.playerId.startsWith("PP-") || squad.playerId.startsWith("AP-") ? undefined : squad.playerId);
      if (!squad.photoUrl && accountId) {
        const account = await findById(accountId);
        if (account) squad.photoUrl = playerPhotoUrl(account);
      }
    }
  }
}

export function rulesOf(auction: Pick<Auction, "rules" | "initialPurse" | "defaultBasePrice">): AuctionRules {
  // Rules saved before a setting existed get its default.
  return auction.rules ? { ...DEFAULT_RULES, ...auction.rules } : legacyRules(auction);
}

/** True for auctions that follow the rules format (retention, reserve, RTM). */
export function usesRules(auction: Pick<Auction, "rules">): boolean {
  return auction.rules !== undefined;
}

// ---------------------------------------------------------------------------
// Updates
// ---------------------------------------------------------------------------

/**
 * Read-modify-write of one auction, guarded by `revision` so two organisers
 * (or a bid and a settle) can never overwrite each other. `mutate` edits the
 * auction in place; return a string to stop without saving and hand that string
 * back to the caller. Every successful save bumps `revision`.
 */
async function updateAuction<Stop extends string>(
  id: string,
  mutate: (auction: Auction) => Stop | void | Promise<Stop | void>,
): Promise<Auction | "not-found" | Stop> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const auction = await getAuction(id);
    if (!auction) return "not-found";
    const expectedRevision = auction.revision ?? 0;
    // Owners and retained players never sit in the pool; this also clears any duplicate left by older versions.
    dropMembersFromPool(auction);
    const { squadSignature, syncAuctionSquads } = await import("./auction-team-sync");
    const squadsBefore = squadSignature(auction);
    const stop = await mutate(auction);
    if (stop) return stop;
    auction.revision = expectedRevision + 1;
    if (await replaceStoredItemAtRevision("auctions", "auctions.json", auction, expectedRevision)) {
      // Retained, bought and removed players show up on the team in the main app straight away.
      if (squadSignature(auction) !== squadsBefore) await syncAuctionSquads(auction).catch(() => undefined);
      return auction;
    }
  }
  throw new Error(`Auction ${id} was modified concurrently; please retry.`);
}

function pushUndo(auction: Auction, label: string): void {
  const state = {} as Record<string, unknown>;
  for (const key of SNAPSHOT_KEYS) state[key] = auction[key];
  const snapshot: AuctionSnapshot = {
    label,
    at: new Date().toISOString(),
    state: structuredClone(state) as AuctionSnapshot["state"],
  };
  auction.undoStack = [...(auction.undoStack ?? []), snapshot].slice(-UNDO_LIMIT);
}

// ---------------------------------------------------------------------------
// Create, edit, delete
// ---------------------------------------------------------------------------

export interface AuctionDetails {
  name?: string;
  date?: string;
  time?: string;
  matchDate?: string;
  tournamentId?: string;
  venue?: string;
  description?: string;
  registrationOpen?: boolean;
}

export async function createAuction(input: {
  name: string;
  ownerId: string;
  ownerName: string;
  rules?: AuctionRules;
  date?: string;
  time?: string;
  matchDate?: string;
  tournamentId?: string;
  venue?: string;
  description?: string;
}): Promise<Auction> {
  const rules = input.rules ?? DEFAULT_RULES;
  // Teams and players are not picked upfront: the organiser loads each team's
  // previous squad, and players register themselves.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const auction: Auction = {
      id: nextId(await readAll()),
      name: input.name,
      sport: "cricket",
      ownerId: input.ownerId,
      ownerName: input.ownerName,
      status: "setup",
      round: 1,
      initialPurse: rules.purse,
      defaultBasePrice: rules.basePrice,
      rules,
      date: input.date,
      time: input.time,
      matchDate: input.matchDate,
      tournamentId: input.tournamentId,
      venue: input.venue,
      description: input.description,
      teams: [],
      players: [],
      bidHistory: [],
      revision: 0,
      createdAt: new Date().toISOString(),
    };
    if (await insertStoredItem("auctions", "auctions.json", auction)) return auction;
  }
  throw new Error("Could not allocate an auction id; please retry.");
}

export type EditError = "locked" | "live" | "invalid";

/**
 * Edits the auction's details. The rules can only change while the auction is
 * being set up and no team has locked its retention, because locking uses them.
 */
export async function updateAuctionDetails(
  id: string,
  details: AuctionDetails,
  rules?: Partial<Record<keyof AuctionRules, unknown>>,
): Promise<Auction | "not-found" | EditError | { error: string }> {
  let ruleError: string | undefined;
  const result = await updateAuction<EditError>(id, (auction) => {
    if (details.name !== undefined) auction.name = details.name;
    if ("date" in details) auction.date = details.date;
    if ("time" in details) auction.time = details.time;
    if ("matchDate" in details) auction.matchDate = details.matchDate;
    if ("tournamentId" in details) auction.tournamentId = details.tournamentId;
    if ("venue" in details) auction.venue = details.venue;
    if ("description" in details) auction.description = details.description;
    if (details.registrationOpen !== undefined) auction.registrationOpen = details.registrationOpen;

    if (rules) {
      if (auction.status !== "setup") return "live";
      if (auction.teams.some((team) => team.retention?.status === "locked")) return "locked";
      const next = normalizeRules({ ...rulesOf(auction), ...rules });
      if (typeof next === "string") {
        ruleError = next;
        return "invalid";
      }
      auction.rules = next;
      auction.initialPurse = next.purse;
      auction.defaultBasePrice = next.basePrice;
      for (const team of auction.teams) {
        team.initialPurse = next.purse;
        team.purse = next.purse;
        const choice = team.retention?.playerId;
        const price = team.previousSquad?.find((player) => player.id === choice)?.price ?? 0;
        if (choice && price > maxRetentionPrice(next)) team.retention = { status: "draft" };
      }
      for (const player of auction.players) if (player.status === "pending") player.basePrice = next.basePrice;
    }
  });
  if (result === "invalid" && ruleError) return { error: ruleError };
  return result;
}

/** Deletes an auction. A live auction can't be deleted; finish or reset it first. */
export async function deleteAuction(id: string): Promise<"deleted" | "not-found" | "live"> {
  const auction = await getAuction(id);
  if (!auction) return "not-found";
  if (auction.status === "live") return "live";
  return (await deleteStoredItem("auctions", "auctions.json", id)) ? "deleted" : "not-found";
}

// ---------------------------------------------------------------------------
// Players (the pool)
// ---------------------------------------------------------------------------

function nextAuctionPlayerId(auction: Auction): string {
  const max = auction.players.reduce((value, player) => {
    const match = /^AP-(\d+)$/.exec(player.id);
    return Math.max(value, match ? Number(match[1]) : 0);
  }, 0);
  return `AP-${String(max + 1).padStart(4, "0")}`;
}

export type AuctionMutationResult =
  | Auction
  | "not-found"
  | "not-setup"
  | "already-registered"
  | "invalid"
  | "retained"
  | "registration-closed"
  | "retention-locked"
  | "too-many"
  | "duplicate-player"
  | "owner"
  | "in-use"
  | "completed"
  | "rtm-active";

/** A registered player adds themselves to an auction's player pool. */
export async function registerPlayerForAuction(
  auctionId: string,
  player: { id: string; name: string; mobile?: string; playerType?: string; age?: number; flat?: string; smpl1Team?: string; photoUrl?: string },
  options: { force?: boolean } = {},
): Promise<AuctionMutationResult> {
  const extra = { age: player.age, flat: player.flat, smpl1Team: player.smpl1Team, photoUrl: player.photoUrl };
  return updateAuction<"not-setup" | "already-registered" | "retained" | "registration-closed">(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    if (auction.registrationOpen === false && !options.force) return "registration-closed";
    if (auction.players.some((item) => item.registrationId === player.id)) return "already-registered";
    // A team's owner or a retained player belongs to that team directly and isn't part of the pool.
    const member = findTeamMember(auction, { registrationId: player.id, mobile: player.mobile });
    if (member?.kind === "retained") return "retained";
    if (member?.kind === "owner") {
      // Registering is how an owner's own details reach the team: fill them in, but keep him out of the pool.
      const team = auction.teams.find((item) => item.id === member.teamId)!;
      team.ownerId = player.id;
      team.ownerName = player.name;
      team.ownerPhotoUrl = player.photoUrl;
      team.ownerRole = player.playerType;
      team.ownerAge = player.age;
      return;
    }
    // A released or manually imported player who registers is the same person, not a second entry.
    const released = player.mobile
      ? auction.players.find((item) => !item.registrationId && item.mobile === player.mobile)
      : undefined;
    if (released) {
      released.registrationId = player.id;
      Object.assign(released, extra);
      linkSmpl1Team(auction, released);
      return;
    }
    const entry: AuctionPlayer = {
      id: nextAuctionPlayerId(auction),
      registrationId: player.id,
      name: player.name,
      mobile: player.mobile,
      basePrice: rulesOf(auction).basePrice,
      category: player.playerType ?? "All-Rounder",
      status: "pending",
      round: 1,
      source: "registered",
      ...extra,
    };
    linkSmpl1Team(auction, entry);
    auction.players.push(entry);
  });
}

/** What the import knows about a mobile that is already registered, so the row links to the account. */
export interface ImportAccount {
  id: string;
  name: string;
  playerType?: string;
  age?: number;
  flat?: string;
  smpl1Team?: string;
  photoUrl?: string;
}

export interface ImportSummary {
  /** New players added to the pool. */
  added: number;
  /** Of those, how many were matched to an existing registration by mobile. */
  linked: number;
  /** Rows left out because the player is already in this auction (or already retained). */
  skipped: { name: string; mobile: string; reason: string }[];
}

/** Adds sheet rows to the pool. Used for the real import and, on a copy, for the preview. */
export function applyPlayerImport(auction: Auction, rows: ImportRow[], accounts: Map<string, ImportAccount>): ImportSummary {
  const summary: ImportSummary = { added: 0, linked: 0, skipped: [] };
  for (const row of rows) {
    const account = accounts.get(row.mobile);
    const inPool = auction.players.some((item) => item.mobile === row.mobile || (account && item.registrationId === account.id));
    const member = findTeamMember(auction, { registrationId: account?.id, mobile: row.mobile });
    if (inPool || member) {
      summary.skipped.push({
        name: row.name,
        mobile: row.mobile,
        reason: member ? (member.kind === "owner" ? `owner of ${member.teamName}` : `retained by ${member.teamName}`) : "already in this auction",
      });
      continue;
    }
    const entry: AuctionPlayer = {
      id: nextAuctionPlayerId(auction),
      registrationId: account?.id,
      name: account?.name ?? row.name,
      mobile: row.mobile,
      basePrice: row.basePrice ?? rulesOf(auction).basePrice,
      category: account?.playerType ?? row.role,
      status: "pending",
      round: 1,
      source: "imported",
      age: account?.age ?? row.age,
      flat: account?.flat ?? row.flat,
      smpl1Team: account?.smpl1Team ?? row.smpl1Team,
      photoUrl: account?.photoUrl,
    };
    linkSmpl1Team(auction, entry);
    auction.players.push(entry);
    summary.added += 1;
    if (account) summary.linked += 1;
  }
  return summary;
}

/** Organiser import of players from a CSV / Excel sheet, for when registration didn't reach everyone. */
export async function importPlayers(auctionId: string, rows: ImportRow[], accounts: Map<string, ImportAccount>): Promise<{ result: Auction | "not-found" | "not-setup"; summary: ImportSummary }> {
  let summary: ImportSummary = { added: 0, linked: 0, skipped: [] };
  const result = await updateAuction<"not-setup">(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    summary = applyPlayerImport(auction, rows, accounts);
  });
  return { result, summary };
}

export interface PlayerProfilePatch {
  name?: string;
  mobile?: string;
  flat?: string;
  age?: number;
  category?: string;
  photoUrl?: string;
}

function applyProfile(auction: Auction, match: (player: AuctionPlayer) => boolean, patch: PlayerProfilePatch): boolean {
  let changed = false;
  for (const player of auction.players) {
    if (!match(player)) continue;
    Object.assign(player, Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)));
    changed = true;
    // Squads keep their own copy of the display name.
    if (patch.name !== undefined) {
      for (const team of auction.teams) {
        for (const squadPlayer of team.players) {
          if (squadPlayer.playerId === player.id || (player.registrationId && squadPlayer.playerId === player.registrationId)) squadPlayer.name = patch.name;
        }
      }
    }
  }
  return changed;
}

/** Owners and retained players carry their own copy of the details; keep it in step with the account. */
function applyProfileToTeams(auction: Auction, registrationId: string, patch: PlayerProfilePatch): boolean {
  let changed = false;
  for (const team of auction.teams) {
    if (team.ownerId === registrationId) {
      if (patch.name !== undefined) team.ownerName = patch.name;
      if (patch.photoUrl !== undefined) team.ownerPhotoUrl = patch.photoUrl;
      if (patch.category !== undefined) team.ownerRole = patch.category;
      if (patch.age !== undefined) team.ownerAge = patch.age;
      if (patch.mobile !== undefined) team.ownerMobile = patch.mobile;
      changed = true;
    }
    for (const squadPlayer of team.players) {
      if (squadPlayer.registrationId !== registrationId && squadPlayer.playerId !== registrationId) continue;
      if (patch.name !== undefined) squadPlayer.name = patch.name;
      if (patch.photoUrl !== undefined) squadPlayer.photoUrl = patch.photoUrl;
      if (patch.category !== undefined && squadPlayer.retained) squadPlayer.category = patch.category;
      changed = true;
    }
  }
  return changed;
}

/** Pushes an edited registered profile into every auction the player is in, so each screen shows the same details. */
export async function syncPlayerProfile(registrationId: string, patch: PlayerProfilePatch): Promise<void> {
  for (const auction of await listAuctions()) {
    const inPool = auction.players.some((player) => player.registrationId === registrationId);
    const inTeam = auction.teams.some((team) => team.ownerId === registrationId || team.players.some((item) => item.registrationId === registrationId || item.playerId === registrationId));
    if (!inPool && !inTeam) continue;
    await updateAuction(auction.id, (current) => {
      applyProfile(current, (player) => player.registrationId === registrationId, patch);
      applyProfileToTeams(current, registrationId, patch);
    });
  }
}

/** Edits one pool entry that has no account behind it (for example a player loaded from the previous squads sheet). */
export async function updateAuctionPlayerEntry(
  auctionId: string,
  poolId: string,
  patch: PlayerProfilePatch,
): Promise<AuctionMutationResult> {
  return updateAuction<"invalid">(auctionId, (auction) => {
    if (!applyProfile(auction, (player) => player.id === poolId, patch)) return "invalid";
  });
}

/** Removes a player from the pool (only before the auction goes live). */
export async function withdrawPlayerFromAuction(
  auctionId: string,
  registrationId: string,
): Promise<AuctionMutationResult> {
  return updateAuction<"not-setup" | "invalid">(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    const before = auction.players.length;
    auction.players = auction.players.filter(
      (player) => player.registrationId !== registrationId && player.id !== registrationId,
    );
    if (auction.players.length === before) return "invalid";
  });
}

// ---------------------------------------------------------------------------
// Teams, owners and previous squads
// ---------------------------------------------------------------------------

function newTeam(auction: Auction, team: { id: string; name: string }): AuctionTeam {
  const rules = rulesOf(auction);
  return {
    id: team.id,
    name: team.name,
    initialPurse: rules.purse,
    purse: rules.purse,
    players: [],
    previousSquad: [],
    retention: { status: "draft" },
    rtmTotal: 0,
    rtmLeft: 0,
  };
}

function nextTeamId(auction: Auction): string {
  const max = auction.teams.reduce((value, team) => {
    const match = /^AT-(\d+)$/.exec(team.id);
    return Math.max(value, match ? Number(match[1]) : 0);
  }, 0);
  return `AT-${String(max + 1).padStart(3, "0")}`;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Owner/admin adds an existing app team to the auction. */
export async function registerTeamForAuction(
  auctionId: string,
  team: { id: string; name: string },
): Promise<AuctionMutationResult> {
  return updateAuction<"not-setup" | "already-registered">(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    if (auction.teams.some((item) => item.id === team.id || sameName(item.name, team.name))) return "already-registered";
    auction.teams.push(newTeam(auction, team));
  });
}

/** Adds a team that only exists in this auction (for example a brand-new extra team). */
export async function addAuctionTeam(
  auctionId: string,
  input: { name: string; ownerMobile?: string; logoUrl?: string },
): Promise<AuctionMutationResult> {
  const owner = input.ownerMobile ? await resolveOwner(input.ownerMobile) : undefined;
  return updateAuction<"not-setup" | "already-registered" | "retained" | "owner" | "in-use">(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    if (auction.teams.some((item) => sameName(item.name, input.name))) return "already-registered";
    if (owner) {
      // The same rules as changing an owner later: not already on another team, and not bought for one.
      const elsewhere = findTeamMember(auction, { registrationId: owner.ownerId, mobile: owner.ownerMobile });
      if (elsewhere) return elsewhere.kind === "owner" ? "owner" : "retained";
      const entry = auction.players.find((item) => (!!owner.ownerId && item.registrationId === owner.ownerId) || item.mobile === owner.ownerMobile);
      if (entry && (entry.status === "sold" || entry.status === "current")) return "in-use";
    }
    const team = newTeam(auction, { id: nextTeamId(auction), name: input.name });
    if (owner) Object.assign(team, owner);
    if (input.logoUrl) team.logoUrl = input.logoUrl;
    auction.teams.push(team);
    // A registered player who becomes an owner is that team's owner, not also a player in the pool.
    dropMembersFromPool(auction);
  });
}

async function resolveOwner(mobile: string): Promise<Pick<AuctionTeam, "ownerId" | "ownerName" | "ownerMobile" | "ownerPhotoUrl" | "ownerRole" | "ownerAge">> {
  const user = await findByMobile(mobile);
  return {
    ownerId: user?.id,
    ownerName: user?.name,
    ownerMobile: mobile,
    ownerPhotoUrl: user ? playerPhotoUrl(user) : undefined,
    ownerRole: user?.playerType,
    ownerAge: user?.age,
  };
}

/**
 * Keeps team owners and retained players out of the pool. Players already sold or on the block stay, since
 * they are in a team already.
 */
function poolWithoutMembers(auction: Auction): AuctionPlayer[] {
  const members = teamMembers(auction);
  if (members.length === 0) return auction.players;
  return auction.players.filter((player) => {
    if (player.status === "sold" || player.status === "current") return true;
    return !members.some(
      (member) =>
        (!!member.registrationId && member.registrationId === player.registrationId) ||
        (!!member.mobile && member.mobile === player.mobile),
    );
  });
}

function dropMembersFromPool(auction: Auction): void {
  auction.players = poolWithoutMembers(auction);
}

export function isTeamOwner(team: Pick<AuctionTeam, "ownerId" | "ownerMobile">, user: { id: string; mobile?: string }): boolean {
  return (!!team.ownerId && team.ownerId === user.id) || (!!team.ownerMobile && team.ownerMobile === user.mobile);
}

export async function updateAuctionTeam(
  auctionId: string,
  teamId: string,
  patch: { name?: string; ownerMobile?: string | null; ownerPlays?: boolean; logoUrl?: string | null },
): Promise<AuctionMutationResult> {
  const owner = patch.ownerMobile ? await resolveOwner(patch.ownerMobile) : undefined;
  return updateAuction<"not-setup" | "invalid" | "already-registered" | "retained" | "owner" | "in-use">(auctionId, (auction) => {
    // The owner can be set or changed at any time, before, during or after the auction; only renaming waits for setup.
    if (patch.name !== undefined && auction.status !== "setup") return "not-setup";
    const team = auction.teams.find((item) => item.id === teamId);
    if (!team) return "invalid";
    if (patch.name !== undefined) {
      if (auction.teams.some((item) => item.id !== teamId && sameName(item.name, patch.name!))) return "already-registered";
      team.name = patch.name;
    }
    if (patch.ownerMobile === null) {
      team.ownerId = undefined;
      team.ownerName = undefined;
      team.ownerMobile = undefined;
      team.ownerPhotoUrl = undefined;
      team.ownerRole = undefined;
      team.ownerAge = undefined;
    } else if (owner) {
      // Someone who already belongs to another team (as its owner or a retained player) can't own this one.
      const elsewhere = findTeamMember({ teams: auction.teams.filter((item) => item.id !== teamId) }, { registrationId: owner.ownerId, mobile: owner.ownerMobile });
      if (elsewhere) return elsewhere.kind === "owner" ? "owner" : "retained";
      // Someone already bought for a team can't be an owner; anyone still in the pool leaves it.
      const entry = auction.players.find((item) => (!!owner.ownerId && item.registrationId === owner.ownerId) || item.mobile === owner.ownerMobile);
      if (entry && (entry.status === "sold" || entry.status === "current")) return "in-use";
      Object.assign(team, owner);
      dropMembersFromPool(auction);
    }
    if (patch.ownerPlays !== undefined) team.ownerPlays = patch.ownerPlays;
    if (patch.logoUrl !== undefined) team.logoUrl = patch.logoUrl ?? undefined;
  });
}

/** Owner/admin removes a team from the auction (only before it goes live, and not once its retention is locked). */
export async function withdrawTeamFromAuction(
  auctionId: string,
  teamId: string,
): Promise<AuctionMutationResult> {
  return updateAuction<"not-setup" | "invalid" | "retention-locked">(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    const team = auction.teams.find((item) => item.id === teamId);
    if (!team) return "invalid";
    if (team.retention?.status === "locked") return "retention-locked";
    auction.teams = auction.teams.filter((item) => item.id !== teamId);
  });
}

async function linkRegistrations(
  squad: Array<{ name: string; mobile?: string; role: string; price: number }>,
): Promise<Array<PreviousPlayer>> {
  const linked: PreviousPlayer[] = [];
  const cache = new Map<string, string | undefined>();
  for (const player of squad) {
    let registrationId: string | undefined;
    if (player.mobile) {
      if (!cache.has(player.mobile)) cache.set(player.mobile, (await findByMobile(player.mobile))?.id);
      registrationId = cache.get(player.mobile);
    }
    linked.push({ id: "", ...player, registrationId });
  }
  return linked;
}

function numberSquad(squad: PreviousPlayer[]): PreviousPlayer[] {
  return squad.map((player, index) => ({ ...player, id: `PP-${String(index + 1).padStart(3, "0")}` }));
}

/** Replaces one team's previous squad (only until its retention is locked). */
export async function setPreviousSquad(
  auctionId: string,
  teamId: string,
  squad: Array<{ name: string; mobile?: string; role: string; price: number }>,
): Promise<AuctionMutationResult> {
  const linked = await linkRegistrations(squad);
  return updateAuction<"not-setup" | "invalid" | "retention-locked" | "too-many" | "duplicate-player">(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    const team = auction.teams.find((item) => item.id === teamId);
    if (!team) return "invalid";
    if (team.retention?.status === "locked") return "retention-locked";
    if (squad.length > 30) return "too-many";
    const mobiles = linked.map((player) => player.mobile).filter(Boolean);
    if (new Set(mobiles).size !== mobiles.length) return "duplicate-player";
    // A mobile can only belong to one team's previous squad.
    const taken = new Set(auction.teams.filter((item) => item.id !== teamId).flatMap((item) => item.previousSquad ?? []).map((player) => player.mobile).filter(Boolean));
    if (mobiles.some((mobile) => taken.has(mobile))) return "duplicate-player";
    team.previousSquad = numberSquad(linked);
    if (!team.retention?.custom && !team.previousSquad.some((player) => player.id === team.retention?.playerId)) team.retention = { status: "draft" };
  });
}

/**
 * Loads previous squads from sheet rows. Teams are matched by name and created
 * when they don't exist yet. A team named in the sheet gets its squad replaced.
 */
export async function importPreviousSquads(
  auctionId: string,
  rows: SheetRow[],
): Promise<AuctionMutationResult> {
  const mobiles = rows.map((row) => row.mobile).filter(Boolean);
  if (new Set(mobiles).size !== mobiles.length) return "invalid";
  const groups = new Map<string, SheetRow[]>();
  for (const row of rows) {
    const key = row.team.trim().toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const linked = new Map<string, PreviousPlayer[]>();
  for (const [key, group] of groups) linked.set(key, await linkRegistrations(group));

  return updateAuction<"not-setup" | "retention-locked" | "too-many">(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    for (const [key, group] of groups) {
      if (group.length > 30) return "too-many";
      const existing = auction.teams.find((team) => sameName(team.name, key));
      if (existing?.retention?.status === "locked") return "retention-locked";
    }
    for (const [key, group] of groups) {
      let team = auction.teams.find((item) => sameName(item.name, key));
      if (!team) {
        team = newTeam(auction, { id: nextTeamId(auction), name: group[0].team.trim() });
        auction.teams.push(team);
      }
      team.previousSquad = numberSquad(linked.get(key) ?? []);
      if (!team.retention?.custom && !team.previousSquad.some((player) => player.id === team!.retention?.playerId)) team.retention = { status: "draft" };
    }
  });
}

// ---------------------------------------------------------------------------
// Retention
// ---------------------------------------------------------------------------

export interface Actor {
  id: string;
  mobile?: string;
  /** The auction's organiser, or an admin. */
  isOrganiser: boolean;
}

export type RetentionError =
  | "not-setup"
  | "invalid"
  | "forbidden"
  | "frozen"
  | "retention-locked"
  | "not-locked"
  | "no-retention"
  | "too-expensive";

function canEditTeam(auction: Auction, team: AuctionTeam, actor: Actor): "ok" | "forbidden" | "frozen" {
  if (actor.isOrganiser) return "ok";
  if (!isTeamOwner(team, actor)) return "forbidden";
  return auction.retentionFrozen ? "frozen" : "ok";
}

/** The owner (or organiser) picks the player to retain, or none, without locking yet. */
export async function setRetentionChoice(
  auctionId: string,
  teamId: string,
  playerId: string | null,
  actor: Actor,
): Promise<Auction | "not-found" | RetentionError> {
  return updateAuction<RetentionError>(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    const team = auction.teams.find((item) => item.id === teamId);
    if (!team) return "invalid";
    const allowed = canEditTeam(auction, team, actor);
    if (allowed !== "ok") return allowed;
    if (team.retention?.status === "locked") return "retention-locked";
    const rules = rulesOf(auction);
    if (playerId === null) {
      team.retention = { status: "draft" };
      return;
    }
    if (rules.maxRetentions < 1) return "no-retention";
    const player = team.previousSquad?.find((item) => item.id === playerId);
    if (!player) return "invalid";
    if (player.price > maxRetentionPrice(rules)) return "too-expensive";
    team.retention = { status: "draft", playerId };
  });
}

/** The owner (or organiser) retains a registered player directly, at a price, without a previous squad. */
export async function setRetainedPlayer(
  auctionId: string,
  teamId: string,
  pick: { registrationId?: string; mobile?: string; price: number },
  actor: Actor,
): Promise<Auction | "not-found" | RetentionError | "unknown-player" | "already-retained" | "owner" | "retained" | "in-use"> {
  const registered = pick.registrationId ? await findById(pick.registrationId) : pick.mobile ? await findByMobile(pick.mobile) : undefined;
  return updateAuction<RetentionError | "unknown-player" | "already-retained" | "owner" | "retained" | "in-use">(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    const team = auction.teams.find((item) => item.id === teamId);
    if (!team) return "invalid";
    const allowed = canEditTeam(auction, team, actor);
    if (allowed !== "ok") return allowed;
    if (team.retention?.status === "locked") return "retention-locked";
    const rules = rulesOf(auction);
    if (rules.maxRetentions < 1) return "no-retention";
    if (!registered || registered.role === "guest" || registered.role === "admin") return "unknown-player";
    if (!Number.isInteger(pick.price) || pick.price < 1) return "invalid";
    if (pick.price > maxRetentionPrice(rules)) return "too-expensive";
    const ref = { registrationId: registered.id, mobile: registered.mobile };
    const elsewhere = findTeamMember(auction, ref);
    if (elsewhere) return elsewhere.kind === "owner" ? "owner" : "retained";
    if (auction.teams.some((item) => item.id !== team.id && item.retention?.custom && samePerson(item.retention.custom, ref))) return "already-retained";
    const entry = auction.players.find((item) => samePerson(item, ref));
    if (entry && (entry.status === "sold" || entry.status === "current")) return "in-use";
    const custom: PreviousPlayer = {
      id: "PP-RET",
      name: registered.name,
      mobile: registered.mobile,
      role: registered.playerType,
      price: pick.price,
      registrationId: registered.id,
    };
    team.retention = { status: "draft", playerId: custom.id, custom };
  });
}

const samePerson = (
  a: { registrationId?: string; mobile?: string },
  b: { registrationId?: string; mobile?: string },
) => (!!a.registrationId && a.registrationId === b.registrationId) || (!!a.mobile && a.mobile === b.mobile);

/** Dissolves one team: keeps the retained player and releases everyone else into the pool. */
function lockTeamInPlace(auction: Auction, team: AuctionTeam): void {
  const rules = rulesOf(auction);
  const squad = team.previousSquad ?? [];
  const custom = team.retention?.custom;
  const retained = custom ?? squad.find((player) => player.id === team.retention?.playerId);
  let retainedPhoto: string | undefined;
  let poolEntry: AuctionPlayer | undefined;
  if (custom) {
    // A player picked for retention directly isn't up for auction, even if he registered through the link.
    const entry = auction.players.find((player) => samePerson(player, custom) && !player.previousTeamId);
    if (entry) {
      poolEntry = entry;
      retainedPhoto = entry.photoUrl;
      auction.players = auction.players.filter((player) => player !== entry);
    }
  }

  for (const previous of squad) {
    const entry = auction.players.find((player) => samePerson(player, previous) && !player.previousTeamId);
    if (previous === retained) {
      // A retained player isn't up for auction, even if he also registered.
      if (entry) {
        retainedPhoto = entry.photoUrl;
        auction.players = auction.players.filter((player) => player !== entry);
      }
      continue;
    }
    const info = {
      previousTeamId: team.id,
      previousTeamName: team.name,
      previousPrice: previous.price,
    };
    if (entry) {
      // Already in the pool (registered through the link): same person, so add the history to that entry.
      Object.assign(entry, info, { mobile: entry.mobile ?? previous.mobile });
      continue;
    }
    auction.players.push({
      id: nextAuctionPlayerId(auction),
      registrationId: previous.registrationId,
      name: previous.name,
      mobile: previous.mobile,
      basePrice: rules.basePrice,
      category: previous.role,
      status: "pending",
      round: 1,
      source: "released",
      ...info,
    });
  }

  team.players = retained
    ? [{ playerId: retained.registrationId ?? retained.id, name: retained.name, price: retained.price, category: retained.role, retained: true, registrationId: retained.registrationId, photoUrl: retainedPhoto }]
    : [];
  team.purse = team.initialPurse - (retained?.price ?? 0);
  team.rtmTotal = rtmCardsFor(rules, retained ? 1 : 0);
  team.rtmLeft = team.rtmTotal;
  team.retention = { status: "locked", playerId: retained?.id, custom, poolEntry, lockedAt: new Date().toISOString() };
  // Owners and retained players are on a team, so none of them stays in the pool (this also drops released owners).
  dropMembersFromPool(auction);
}

/** Reverses `lockTeamInPlace`: the team gets its squad back and the released players leave the pool. */
function unlockTeamInPlace(auction: Auction, team: AuctionTeam): void {
  auction.players = auction.players.filter((player) => !(player.source === "released" && player.previousTeamId === team.id));
  for (const player of auction.players) {
    if (player.previousTeamId === team.id) {
      player.previousTeamId = undefined;
      player.previousTeamName = undefined;
      player.previousPrice = undefined;
    }
  }
  const choice = team.retention?.playerId;
  team.players = [];
  team.purse = team.initialPurse;
  team.rtmTotal = 0;
  team.rtmLeft = 0;
  const held = team.retention?.poolEntry;
  if (held && !auction.players.some((player) => samePerson(player, held))) auction.players.push({ ...held, id: nextAuctionPlayerId(auction) });
  team.retention = { status: "draft", playerId: choice, custom: team.retention?.custom };
}

/** Locks a team's retention. With no player chosen this releases the whole squad. */
export async function lockRetention(
  auctionId: string,
  teamId: string,
  actor: Actor,
): Promise<Auction | "not-found" | RetentionError> {
  return updateAuction<RetentionError>(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    const team = auction.teams.find((item) => item.id === teamId);
    if (!team) return "invalid";
    const allowed = canEditTeam(auction, team, actor);
    if (allowed !== "ok") return allowed;
    if (team.retention?.status === "locked") return "retention-locked";
    lockTeamInPlace(auction, team);
  });
}

/** Undo for a lock: the squad is restored and the released players go back to the team. */
export async function unlockRetention(
  auctionId: string,
  teamId: string,
  actor: Actor,
): Promise<Auction | "not-found" | RetentionError> {
  return updateAuction<RetentionError>(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    const team = auction.teams.find((item) => item.id === teamId);
    if (!team) return "invalid";
    const allowed = canEditTeam(auction, team, actor);
    if (allowed !== "ok") return allowed;
    if (team.retention?.status !== "locked") return "not-locked";
    unlockTeamInPlace(auction, team);
  });
}

/** While frozen, only the organiser can change retention. */
export async function setRetentionFrozen(auctionId: string, frozen: boolean): Promise<Auction | "not-found" | "not-setup"> {
  return updateAuction<"not-setup">(auctionId, (auction) => {
    if (auction.status !== "setup") return "not-setup";
    auction.retentionFrozen = frozen;
  });
}

/** Teams that still have a previous squad but haven't locked their retention. */
export function teamsPendingRetention(auction: Auction): AuctionTeam[] {
  return auction.teams.filter((team) => ((team.previousSquad?.length ?? 0) > 0 || !!team.retention?.custom) && team.retention?.status !== "locked");
}

// ---------------------------------------------------------------------------
// Live auction
// ---------------------------------------------------------------------------

export type LiveError =
  | "invalid"
  | "not-live"
  | "busy"
  | "rtm-active"
  | "need-teams"
  | "need-players"
  | "retention-pending"
  | "wrong-amount"
  | "leading"
  | "cannot-afford"
  | "squad-full"
  | "no-bid"
  | "rtm-unavailable"
  | "bid-placed"
  | "round-ended"
  | "nothing-to-undo";

/**
 * Draws the next player at random from the bucket: everyone still to play this round. `randomInt` is
 * cryptographically random.
 */
function drawNextPlayer(auction: Auction): AuctionPlayer | undefined {
  const pool = auction.players.filter((player) => isWaiting(player, auction.round));
  return pool.length > 0 ? pool[randomInt(pool.length)] : undefined;
}

const teamKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Points a player who named an SMPL 1.0 team at the team of that name in this auction, if there is one. */
function linkSmpl1Team(auction: Auction, player: AuctionPlayer): void {
  if (!player.smpl1Team || player.previousTeamId) return;
  const key = teamKey(player.smpl1Team);
  player.smpl1TeamId = auction.teams.find((team) => teamKey(team.name) === key)?.id;
}

function currentPlayer(auction: Auction): AuctionPlayer | undefined {
  return auction.players.find((item) => item.id === auction.currentPlayerId);
}

function bidFloor(auction: Auction, player: AuctionPlayer): number {
  const rules = rulesOf(auction);
  return auction.currentBid == null ? player.basePrice : auction.currentBid + rules.increment;
}

function teamCanPay(auction: Auction, team: AuctionTeam, amount: number): "ok" | "cannot-afford" | "squad-full" {
  const rules = rulesOf(auction);
  const blocker = bidBlocker(rules, { purse: team.purse, squadSize: team.players.length, ownerPlays: team.ownerPlays }, amount);
  if (!blocker) return "ok";
  return blocker === "Squad is full" ? "squad-full" : "cannot-afford";
}

/**
 * Brings the next player to the block. The first call also starts the auction. When a round is over and
 * unsold players remain, it only goes on if `newRound` says the organiser chose to continue.
 */
export async function startNextPlayer(id: string, options: { newRound?: boolean } = {}): Promise<Auction | "not-found" | LiveError> {
  return updateAuction<LiveError>(id, (auction) => {
    if (auction.rtm) return "rtm-active";
    if (auction.currentPlayerId) return "busy";
    const starting = auction.status === "setup";
    if (starting && usesRules(auction)) {
      if (auction.teams.length < 2) return "need-teams";
      if (teamsPendingRetention(auction).length > 0) return "retention-pending";
      if (auction.players.length < 1) return "need-players";
    }
    const waiting = auction.players.some((player) => isWaiting(player, auction.round));
    const roundOver = !starting && !waiting && auction.players.some((player) => player.status === "unsold");
    if (roundOver && !options.newRound) return "round-ended";
    pushUndo(auction, starting ? "Start auction" : roundOver ? `Start round ${auction.round + 1}` : "Bring next player");
    for (const player of auction.players) if (player.status !== "sold") linkSmpl1Team(auction, player);
    if (starting && usesRules(auction)) {
      // Teams with no previous squad have nothing to retain: they start with the full purse.
      for (const team of auction.teams) if (team.retention?.status !== "locked") lockTeamInPlace(auction, team);
      auction.retentionFrozen = true;
    }
    if (roundOver) auction.round += 1;
    const next = drawNextPlayer(auction);
    if (!next) {
      auction.status = "completed";
      auction.currentPlayerId = undefined;
      auction.currentBid = undefined;
      auction.currentBidTeamId = undefined;
      auction.completedAt = new Date().toISOString();
      return;
    }
    auction.status = "live";
    auction.currentPlayerId = next.id;
    auction.currentBid = undefined;
    auction.currentBidTeamId = undefined;
    auction.lastResult = undefined;
    next.status = "current";
    next.round = auction.round;
  });
}

/** Ends the auction between players. Anyone still unsold stays unsold. */
export async function completeAuction(id: string): Promise<Auction | "not-found" | LiveError> {
  return updateAuction<LiveError>(id, (auction) => {
    if (auction.status !== "live") return "not-live";
    if (auction.rtm) return "rtm-active";
    if (auction.currentPlayerId) return "busy";
    pushUndo(auction, "Complete auction");
    auction.status = "completed";
    auction.completedAt = new Date().toISOString();
  });
}

/** The organiser places a bid for a team. The amount must be exactly the next step up. */
export async function placeBid(id: string, teamId: string, amount: number): Promise<Auction | "not-found" | LiveError> {
  return updateAuction<LiveError>(id, (auction) => {
    if (auction.rtm) return "rtm-active";
    const player = currentPlayer(auction);
    const team = auction.teams.find((item) => item.id === teamId);
    if (!player || player.status !== "current" || !team) return "invalid";
    if (teamId === auction.currentBidTeamId) return "leading";
    if (amount !== bidFloor(auction, player)) return "wrong-amount";
    const ability = teamCanPay(auction, team, amount);
    if (ability !== "ok") return ability;
    pushUndo(auction, `${team.name} bid ${amount.toLocaleString("en-IN")} for ${player.name}`);
    auction.currentBid = amount;
    auction.currentBidTeamId = teamId;
    auction.bidHistory.push({ teamId, teamName: team.name, amount, at: new Date().toISOString() });
  });
}

function sellTo(auction: Auction, player: AuctionPlayer, team: AuctionTeam, price: number, viaRtm: boolean): void {
  team.purse -= price;
  team.players.push({
    playerId: player.registrationId ?? player.id,
    name: player.name,
    price,
    basePrice: player.basePrice,
    category: player.category,
    registrationId: player.registrationId,
    photoUrl: player.photoUrl,
  });
  player.status = "sold";
  player.soldToTeamId = team.id;
  player.soldPrice = price;
  player.soldViaRtm = viaRtm || undefined;
  auction.lastResult = { playerId: player.id, name: player.name, result: "sold", teamName: team.name, price, viaRtm: viaRtm || undefined };
  auction.currentPlayerId = undefined;
  auction.currentBid = undefined;
  auction.currentBidTeamId = undefined;
}

/** Closes bidding on the player on the block: sells him to the highest bidder (opening the RTM offer if one applies) or passes him. */
function closeBidding(auction: Auction, result: "sold" | "unsold"): LiveError | void {
  const player = currentPlayer(auction);
  if (!player || player.status !== "current") return "invalid";
  if (result === "sold") {
    const team = auction.teams.find((item) => item.id === auction.currentBidTeamId);
    if (!team) return "no-bid";
    const price = auction.currentBid ?? player.basePrice;
    // The bid was checked when placed; check again in case the squad changed since.
    const rules = rulesOf(auction);
    if (price > team.purse || team.players.length >= squadLimit(rules, team.ownerPlays)) return "cannot-afford";
    const previous = rtmCandidate(auction);
    if (previous) {
      // Bidding is over, but the player's old team may still use its RTM before the sale is final.
      pushUndo(auction, `Bidding closed on ${player.name}`);
      auction.rtm = { teamId: previous.id, playerId: player.id, step: "offer", leaderTeamId: team.id, bid: price, originalBid: price };
      return;
    }
    pushUndo(auction, `Sold ${player.name}`);
    sellTo(auction, player, team, price, false);
  } else {
    // Once a bid is on the table the player has to be sold to the highest bidder (Undo takes the bid back).
    if (auction.currentBidTeamId) return "bid-placed";
    pushUndo(auction, `Unsold ${player.name}`);
    player.status = "unsold";
    auction.lastResult = { playerId: player.id, name: player.name, result: "unsold" };
    auction.currentPlayerId = undefined;
    auction.currentBid = undefined;
    auction.currentBidTeamId = undefined;
  }
}

export async function settleCurrent(id: string, result: "sold" | "unsold"): Promise<Auction | "not-found" | LiveError> {
  return updateAuction<LiveError>(id, (auction) => {
    if (auction.rtm) return "rtm-active";
    return closeBidding(auction, result);
  });
}

// --- Right to match ---------------------------------------------------------

/** The previous team that could use an RTM on the player on the block, if there is one. */
function rtmCandidate(auction: Auction): AuctionTeam | undefined {
  const player = currentPlayer(auction);
  const previousTeamId = player?.previousTeamId ?? player?.smpl1TeamId;
  if (!player || player.rtmUsed || !previousTeamId || auction.currentBid == null || !auction.currentBidTeamId) return undefined;
  const team = auction.teams.find((item) => item.id === previousTeamId);
  if (!team || (team.rtmLeft ?? 0) < 1 || team.id === auction.currentBidTeamId) return undefined;
  // A team that couldn't pay the standing bid (and keep its reserve) has nothing to match.
  return teamCanPay(auction, team, auction.currentBid) === "ok" ? team : undefined;
}

/**
 * The previous team answers the RTM offer. Using it spends one RTM card on the spot, whatever
 * happens next; skipping it finishes the sale to the highest bidder.
 */
export async function rtmOffer(id: string, decision: "exercise" | "skip"): Promise<Auction | "not-found" | LiveError> {
  return updateAuction<LiveError>(id, (auction) => {
    const rtm = auction.rtm;
    if (!rtm || rtm.step !== "offer") return "rtm-unavailable";
    const player = currentPlayer(auction);
    const team = auction.teams.find((item) => item.id === rtm.teamId);
    const leader = auction.teams.find((item) => item.id === rtm.leaderTeamId);
    if (!player || !team || !leader) return "invalid";
    if (decision === "skip") {
      const ability = teamCanPay(auction, leader, rtm.bid);
      if (ability !== "ok") return ability;
      pushUndo(auction, `${team.name} skipped the RTM for ${player.name}`);
      sellTo(auction, player, leader, rtm.bid, false);
      auction.rtm = undefined;
      return;
    }
    if ((team.rtmLeft ?? 0) < 1 || player.rtmUsed) return "rtm-unavailable";
    pushUndo(auction, `${team.name} used an RTM on ${player.name}`);
    team.rtmLeft = (team.rtmLeft ?? 0) - 1;
    player.rtmUsed = true;
    rtm.step = "raise";
  });
}

/** The highest bidder's one final chance to raise (`amount`), or to stand on the current bid (`null`). */
export async function rtmRaise(id: string, amount: number | null): Promise<Auction | "not-found" | LiveError> {
  return updateAuction<LiveError>(id, (auction) => {
    const rtm = auction.rtm;
    if (!rtm || rtm.step !== "raise") return "rtm-unavailable";
    const rules = rulesOf(auction);
    if (amount !== null) {
      const leader = auction.teams.find((item) => item.id === rtm.leaderTeamId);
      if (!leader) return "invalid";
      if (amount <= rtm.bid || (amount - rtm.bid) % rules.increment !== 0) return "wrong-amount";
      const ability = teamCanPay(auction, leader, amount);
      if (ability !== "ok") return ability;
    }
    pushUndo(auction, amount === null ? "Highest bidder kept the bid" : `Highest bidder raised to ${amount.toLocaleString("en-IN")}`);
    if (amount !== null) {
      const leader = auction.teams.find((item) => item.id === rtm.leaderTeamId)!;
      auction.bidHistory.push({ teamId: leader.id, teamName: leader.name, amount, at: new Date().toISOString() });
      rtm.bid = amount;
      auction.currentBid = amount;
    }
    rtm.step = "match";
  });
}

/** The original team matches (and gets the player) or declines (the highest bidder gets him). */
export async function rtmDecide(id: string, decision: "match" | "decline"): Promise<Auction | "not-found" | LiveError> {
  return updateAuction<LiveError>(id, (auction) => {
    const rtm = auction.rtm;
    if (!rtm || rtm.step !== "match") return "rtm-unavailable";
    const player = currentPlayer(auction);
    const original = auction.teams.find((item) => item.id === rtm.teamId);
    const leader = auction.teams.find((item) => item.id === rtm.leaderTeamId);
    if (!player || !original || !leader) return "invalid";
    const buyer = decision === "match" ? original : leader;
    const ability = teamCanPay(auction, buyer, rtm.bid);
    if (ability !== "ok") return ability;
    pushUndo(auction, decision === "match" ? `${original.name} matched for ${player.name}` : `${original.name} declined for ${player.name}`);
    sellTo(auction, player, buyer, rtm.bid, decision === "match");
    auction.bidHistory.push({ teamId: buyer.id, teamName: buyer.name, amount: rtm.bid, at: new Date().toISOString() });
    auction.rtm = undefined;
  });
}

// --- Manual changes by the organiser ----------------------------------------

export interface PoolPlayerInput {
  registrationId?: string;
  name: string;
  mobile?: string;
  category: string;
  basePrice?: number;
  age?: number;
  flat?: string;
  smpl1Team?: string;
  photoUrl?: string;
}

/**
 * The organiser adds someone to the pool by hand, before or during the auction (anyone still waiting is
 * drawn like the rest). Owners and retained players can't be added: they belong to their team.
 */
export async function addPoolPlayer(auctionId: string, input: PoolPlayerInput): Promise<AuctionMutationResult> {
  return updateAuction<"already-registered" | "retained" | "owner" | "completed" | "rtm-active">(auctionId, (auction) => {
    if (auction.status === "completed") return "completed";
    if (auction.rtm) return "rtm-active";
    const member = findTeamMember(auction, { registrationId: input.registrationId, mobile: input.mobile });
    if (member) return member.kind === "owner" ? "owner" : "retained";
    const duplicate = auction.players.some(
      (item) => (!!input.registrationId && item.registrationId === input.registrationId) || (!!input.mobile && item.mobile === input.mobile),
    );
    if (duplicate) return "already-registered";
    if (auction.status === "live") pushUndo(auction, `Add ${input.name} to the pool`);
    const entry: AuctionPlayer = {
      id: nextAuctionPlayerId(auction),
      registrationId: input.registrationId,
      name: input.name,
      mobile: input.mobile,
      basePrice: input.basePrice ?? rulesOf(auction).basePrice,
      category: input.category,
      status: "pending",
      round: auction.status === "live" ? auction.round : 1,
      source: "manual",
      age: input.age,
      flat: input.flat,
      smpl1Team: input.smpl1Team,
      photoUrl: input.photoUrl,
    };
    linkSmpl1Team(auction, entry);
    auction.players.push(entry);
  });
}

/** Takes someone out of the pool. Anyone sold or on the block stays; change a sold player from his team instead. */
export async function removePoolPlayer(auctionId: string, playerId: string): Promise<AuctionMutationResult> {
  return updateAuction<"invalid" | "in-use" | "completed" | "rtm-active">(auctionId, (auction) => {
    if (auction.status === "completed") return "completed";
    if (auction.rtm) return "rtm-active";
    const player = auction.players.find((item) => item.id === playerId || (!!item.registrationId && item.registrationId === playerId));
    if (!player) return "invalid";
    if (player.status === "current" || player.status === "sold") return "in-use";
    if (auction.status === "live") pushUndo(auction, `Remove ${player.name} from the pool`);
    auction.players = auction.players.filter((item) => item !== player);
  });
}

/** Changes the base price of someone still waiting (or unsold). */
export async function setPoolBasePrice(auctionId: string, playerId: string, basePrice: number): Promise<AuctionMutationResult> {
  return updateAuction<"invalid" | "in-use" | "completed" | "rtm-active">(auctionId, (auction) => {
    if (auction.status === "completed") return "completed";
    if (auction.rtm) return "rtm-active";
    const player = auction.players.find((item) => item.id === playerId);
    if (!player) return "invalid";
    if (player.status === "current" || player.status === "sold") return "in-use";
    if (auction.status === "live") pushUndo(auction, `Change ${player.name}'s base price`);
    player.basePrice = basePrice;
  });
}

export type SquadAction =
  | { type: "price"; teamId: string; playerId: string; price: number }
  | { type: "move"; teamId: string; playerId: string; toTeamId: string; price?: number }
  | { type: "remove"; teamId: string; playerId: string; to: "pool" | "unsold" }
  | { type: "add"; teamId: string; poolId: string; price: number };

/** The pool entry behind a squad player who was bought in this auction. */
function boughtEntry(auction: Auction, team: AuctionTeam, squadPlayerId: string): AuctionPlayer | undefined {
  return auction.players.find(
    (item) => (item.registrationId ?? item.id) === squadPlayerId && item.status === "sold" && item.soldToTeamId === team.id,
  );
}

/**
 * The organiser corrects teams while the auction is on or after it ended: change what a team paid, move a
 * player to another team, send him back to the pool, or put someone straight into a team. Purses follow
 * the prices. These are the organiser's overrides, so only the hard limits apply (a purse can't go negative
 * and a squad can't go over its size), not the bidding reserve. Each change can be undone.
 */
export async function adjustSquad(auctionId: string, action: SquadAction): Promise<Auction | "not-found" | LiveError | "retained-fixed"> {
  return updateAuction<LiveError | "retained-fixed">(auctionId, (auction) => {
    if (auction.status === "setup") return "not-live";
    if (auction.rtm) return "rtm-active";
    const rules = rulesOf(auction);
    const team = auction.teams.find((item) => item.id === action.teamId);
    if (!team) return "invalid";
    const validPrice = (value: number) => Number.isInteger(value) && value >= 0;

    if (action.type === "add") {
      const player = auction.players.find((item) => item.id === action.poolId);
      if (!player || (player.status !== "pending" && player.status !== "unsold") || !validPrice(action.price)) return "invalid";
      if (team.players.length >= squadLimit(rules, team.ownerPlays)) return "squad-full";
      if (action.price > team.purse) return "cannot-afford";
      pushUndo(auction, `Add ${player.name} to ${team.name}`);
      team.purse -= action.price;
      team.players.push({ playerId: player.registrationId ?? player.id, name: player.name, price: action.price, basePrice: player.basePrice, category: player.category, registrationId: player.registrationId, photoUrl: player.photoUrl });
      player.status = "sold";
      player.soldToTeamId = team.id;
      player.soldPrice = action.price;
      player.soldViaRtm = undefined;
      return;
    }

    const index = team.players.findIndex((item) => item.playerId === action.playerId);
    if (index < 0) return "invalid";
    const squadPlayer = team.players[index];
    const entry = boughtEntry(auction, team, squadPlayer.playerId);

    if (action.type === "price") {
      if (!validPrice(action.price)) return "invalid";
      if (action.price - squadPlayer.price > team.purse) return "cannot-afford";
      pushUndo(auction, `Change ${squadPlayer.name}'s price`);
      team.purse += squadPlayer.price - action.price;
      squadPlayer.price = action.price;
      if (entry) entry.soldPrice = action.price;
      return;
    }

    // Moving or removing changes who the player belongs to, so a retained player (whose price is the retention) stays put.
    if (squadPlayer.retained) return "retained-fixed";

    if (action.type === "move") {
      const target = auction.teams.find((item) => item.id === action.toTeamId);
      if (!target || target.id === team.id) return "invalid";
      const price = action.price ?? squadPlayer.price;
      if (!validPrice(price)) return "invalid";
      if (target.players.length >= squadLimit(rules, target.ownerPlays)) return "squad-full";
      if (price > target.purse) return "cannot-afford";
      pushUndo(auction, `Move ${squadPlayer.name} to ${target.name}`);
      team.players.splice(index, 1);
      team.purse += squadPlayer.price;
      target.purse -= price;
      target.players.push({ ...squadPlayer, price });
      if (entry) {
        entry.soldToTeamId = target.id;
        entry.soldPrice = price;
      }
      return;
    }

    // remove: refund the team and put the player back in the pool (waiting) or mark him unsold.
    pushUndo(auction, `Remove ${squadPlayer.name} from ${team.name}`);
    team.players.splice(index, 1);
    team.purse += squadPlayer.price;
    if (entry) {
      entry.status = action.to === "unsold" ? "unsold" : "pending";
      entry.soldToTeamId = undefined;
      entry.soldPrice = undefined;
      entry.soldViaRtm = undefined;
      // Anyone back in the bucket has to be drawn again, so he counts as waiting for the current round.
      if (action.to === "pool") entry.round = auction.round;
    }
  });
}

// --- Co-organisers ----------------------------------------------------------

/** The creator or an admin adds a registered player as a co-organiser. */
export async function addCoOrganiser(auctionId: string, person: CoOrganiser): Promise<AuctionMutationResult> {
  return updateAuction<"already-registered" | "invalid">(auctionId, (auction) => {
    if (person.id === auction.ownerId) return "invalid";
    const list = auction.coOrganisers ?? [];
    if (list.some((item) => item.id === person.id)) return "already-registered";
    if (list.length >= 10) return "invalid";
    auction.coOrganisers = [...list, { id: person.id, name: person.name, mobile: person.mobile }];
  });
}

export async function removeCoOrganiser(auctionId: string, personId: string): Promise<AuctionMutationResult> {
  return updateAuction<"invalid">(auctionId, (auction) => {
    const list = auction.coOrganisers ?? [];
    if (!list.some((item) => item.id === personId)) return "invalid";
    auction.coOrganisers = list.filter((item) => item.id !== personId);
  });
}

// --- Undo -------------------------------------------------------------------

/** Takes back the last live action: a bid, a sale, an RTM step, or bringing a player in. */
export async function undoLast(id: string): Promise<Auction | "not-found" | LiveError> {
  return updateAuction<LiveError>(id, (auction) => {
    const stack = auction.undoStack ?? [];
    const snapshot = stack[stack.length - 1];
    if (!snapshot) return "nothing-to-undo";
    const target = auction as unknown as Record<string, unknown>;
    for (const key of SNAPSHOT_KEYS) target[key] = snapshot.state[key];
    auction.undoStack = stack.slice(0, -1);
  });
}

// ---------------------------------------------------------------------------
// What clients see
// ---------------------------------------------------------------------------

/** Organiser rights: the admin, the auction's creator, or a co-organiser they added. */
export function isAuctionOwner(auction: Pick<Auction, "ownerId" | "coOrganisers">, user: { id: string; isAdmin: boolean }): boolean {
  return user.isAdmin || auction.ownerId === user.id || !!auction.coOrganisers?.some((item) => item.id === user.id);
}

/** Only the creator (or an admin) can add or remove co-organisers and delete the auction. */
export function isPrimaryOrganiser(auction: Pick<Auction, "ownerId">, user: { id: string; isAdmin: boolean }): boolean {
  return user.isAdmin || auction.ownerId === user.id;
}

export type AuctionView = Omit<Auction, "undoStack" | "rules"> & {
  /** Always present: the auction's rules, or the old behaviour for auctions made before rules existed. */
  rules: AuctionRules;
  /** True when this auction follows the rules format (retention, reserve, RTM). */
  rulesFormat: boolean;
  canUndo: boolean;
  undoLabel?: string;
  bucket: ReturnType<typeof summarizeBucket>;
  /** SMPL 1.0 figures by auction player id, filled in by the page or the poll rather than by `toAuctionView`. */
  smpl1?: Record<string, Smpl1Public>;
  smpl1Version?: string;
};

/**
 * The auction as a client may see it: no undo history, rules always present,
 * the left-out bucket totalled, and other teams' unlocked retention choices hidden.
 */
export function toAuctionView(
  auction: Auction,
  viewer?: { id: string; mobile?: string; isOrganiser: boolean },
): AuctionView {
  const { undoStack, rules: _rules, ...rest } = auction;
  void _rules;
  const last = undoStack?.[undoStack.length - 1];
  const teams = auction.teams.map((team) => {
    const draft = team.retention?.status !== "locked";
    const visible = viewer?.isOrganiser || (viewer && isTeamOwner(team, viewer));
    const shown = visible ? team : { ...team, ownerMobile: undefined };
    return draft && !visible ? { ...shown, retention: { status: "draft" as const } } : shown;
  });
  // Contact details are for the organiser only; everyone else gets a read-only view without them.
  const open = !!viewer?.isOrganiser;
  const pool = poolWithoutMembers(auction);
  const players = open
    ? pool
    : pool.map((player) => {
        const { mobile, whatsapp, flat, ...visible } = player;
        void mobile; void whatsapp; void flat;
        return visible;
      });
  return {
    ...rest,
    coOrganisers: rest.coOrganisers?.map((item) => (open ? item : { ...item, mobile: undefined })),
    players,
    teams: open
      ? teams
      : teams.map((team) => ({
          ...team,
          previousSquad: team.previousSquad?.map((player) => ({ ...player, mobile: undefined })),
          retention: team.retention && { ...team.retention, custom: team.retention.custom && { ...team.retention.custom, mobile: undefined }, poolEntry: undefined },
        })),
    rules: rulesOf(auction),
    rulesFormat: usesRules(auction),
    canUndo: !!last && auction.status !== "setup",
    undoLabel: last?.label,
    bucket: summarizeBucket(auction.players),
  };
}
