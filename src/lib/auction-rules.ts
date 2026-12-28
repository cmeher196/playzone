import { PLAYER_TYPES } from "./validation";

/**
 * Pure rules for a cricket player auction (the SMPL 2.0 format). Nothing in
 * here touches storage, so every rule can be tested on its own and reused by
 * both the server (to enforce it) and the UI (to show why a bid is blocked).
 */

export interface AuctionRules {
  /** Virtual purse every team starts with. */
  purse: number;
  /** Base price of every player in the pool. */
  basePrice: number;
  /** Bid increment: each bid is exactly this much above the previous one. */
  increment: number;
  /** A team must finish with at least this many players, retained ones included. */
  minSquad: number;
  /** Players a team may hold from the auction (retained ones included). The owner is never one of them. */
  maxSquad: number;
  /** Largest team including a playing owner. A playing owner takes one place on top of the auction squad. */
  maxSquadOwnerPlays: number;
  /** Money a team must keep back for every squad slot it has yet to fill. */
  reservePerSlot: number;
  /** How many players a team may retain from the previous auction. */
  maxRetentions: number;
  /** Right-to-match cards for a team that retained a player. */
  rtmWithRetention: number;
  /** Right-to-match cards for a team that released its whole squad. */
  rtmWithoutRetention: number;
}

/** The SMPL 2.0 rules. */
export const DEFAULT_RULES: AuctionRules = {
  purse: 100000,
  basePrice: 2000,
  increment: 1000,
  minSquad: 9,
  maxSquad: 9,
  maxSquadOwnerPlays: 10,
  reservePerSlot: 2000,
  maxRetentions: 1,
  rtmWithRetention: 1,
  rtmWithoutRetention: 2,
};

/** Rule labels used by the form and the rules card. */
export const RULE_FIELDS: Array<{ key: keyof AuctionRules; label: string; hint?: string; money?: boolean }> = [
  { key: "purse", label: "Purse per team", money: true },
  { key: "basePrice", label: "Base price", money: true },
  { key: "increment", label: "Bid increment", money: true },
  { key: "minSquad", label: "Minimum squad", hint: "Including retained players" },
  { key: "maxSquad", label: "Auction squad size", hint: "Players bought or retained; the owner is not counted" },
  { key: "maxSquadOwnerPlays", label: "Maximum team size", hint: "Including the owner if they play" },
  { key: "reservePerSlot", label: "Reserve per vacant slot", money: true, hint: "Kept back for each slot still to fill" },
  { key: "maxRetentions", label: "Retentions per team" },
  { key: "rtmWithRetention", label: "RTMs when a player is retained" },
  { key: "rtmWithoutRetention", label: "RTMs when the squad is released" },
];

/** Match-day rules from the SMPL 2.0 sheet. Shown for reference; scoring doesn't enforce them. */
export const MATCH_RULES = [
  "All 9 players must be in the playing list; 7 players field at a time.",
  "The captain can pick any 7 of the 9 players to bat.",
  "League matches are 6 overs: 2 bowlers bowl 2 overs each and the rest bowl 1 over.",
  "The final is 7 overs: 3 bowlers bowl 2 overs each and the rest bowl 1 over.",
] as const;

/** Auction-day rules from the SMPL 2.0 sheet, shown on the auction page. */
export const AUCTION_RULE_NOTES = [
  "No bid may go beyond what a team can afford while keeping the reserve for every vacant slot.",
  "A retained player who backs out after the auction forfeits that amount: no refund, replacement, exchange or extra purchase.",
  "RTM can be used at any stage. The highest bidder then gets one final chance to raise, and the original team can match or decline. The RTM is used up either way, and unused RTMs expire after the auction.",
  "A player who withdraws in an emergency must tell the organisers. Replacements come only from the existing pool, with organisers arranging the release of extra players from other teams.",
  "1–2 extra teams may be added depending on how many players register.",
] as const;

const INTEGER_FIELDS = Object.keys(DEFAULT_RULES) as Array<keyof AuctionRules>;

/** Validates user-supplied rules. Returns the cleaned rules or an error message. */
export function normalizeRules(input: Partial<Record<keyof AuctionRules, unknown>> | undefined): AuctionRules | string {
  const rules: AuctionRules = { ...DEFAULT_RULES };
  for (const key of INTEGER_FIELDS) {
    const value = input?.[key];
    if (value === undefined || value === null || value === "") continue;
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
      return `${labelOf(key)} must be a whole number, 0 or more.`;
    }
    rules[key] = value;
  }
  if (rules.purse < 1) return "Purse per team must be at least 1.";
  if (rules.basePrice < 1) return "Base price must be at least 1.";
  if (rules.increment < 1) return "Bid increment must be at least 1.";
  if (rules.minSquad < 1) return "Minimum squad must be at least 1.";
  if (rules.maxSquad < rules.minSquad) return "Maximum squad can't be smaller than the minimum squad.";
  if (rules.maxSquadOwnerPlays < rules.maxSquad) return "Maximum team size can't be smaller than the auction squad size.";
  if (rules.maxRetentions > rules.maxSquad) return "Retentions per team can't exceed the maximum squad.";
  if (rules.reservePerSlot * (rules.minSquad - 1) > rules.purse) {
    return "The reserve for the vacant slots is more than the purse, so no team could ever bid.";
  }
  return rules;
}

function labelOf(key: keyof AuctionRules): string {
  return RULE_FIELDS.find((field) => field.key === key)?.label ?? key;
}

/** Rules for auctions created before the rules existed: same behaviour as before. */
export function legacyRules(auction: { initialPurse: number; defaultBasePrice: number }): AuctionRules {
  return {
    purse: auction.initialPurse,
    basePrice: auction.defaultBasePrice,
    increment: 1000,
    minSquad: 0,
    maxSquad: 999,
    maxSquadOwnerPlays: 999,
    reservePerSlot: 0,
    maxRetentions: 0,
    rtmWithRetention: 0,
    rtmWithoutRetention: 0,
  };
}

/**
 * How many players a team can hold from the auction. The owner plays on top of this, so a team of
 * nine auction players plus a playing owner is ten. The team-size cap only bites if it is set below that.
 */
export function squadLimit(rules: AuctionRules, ownerPlays: boolean | undefined): number {
  return ownerPlays ? Math.min(rules.maxSquad, rules.maxSquadOwnerPlays - 1) : rules.maxSquad;
}

/** A team's progress through its auction squad: retained and bought players against the target. */
export function squadProgress(
  rules: AuctionRules,
  team: { players: Array<{ retained?: boolean }>; ownerPlays?: boolean },
): { filled: number; target: number; toBuy: number; retained: number; bought: number; teamSize: number } {
  const target = squadLimit(rules, team.ownerPlays);
  const filled = team.players.length;
  const retained = team.players.filter((player) => player.retained).length;
  return { filled, target, toBuy: Math.max(0, target - filled), retained, bought: filled - retained, teamSize: filled + (team.ownerPlays ? 1 : 0) };
}

/** Slots a team still has to fill to reach the minimum squad. */
export function vacantSlots(rules: AuctionRules, squadSize: number): number {
  return Math.max(0, rules.minSquad - squadSize);
}

/**
 * The most a team can pay for its next player: its purse minus the reserve for
 * every slot it would still have to fill after buying that player. Returns 0
 * when the squad is already full.
 */
export function maxAffordableBid(
  rules: AuctionRules,
  team: { purse: number; squadSize: number; ownerPlays?: boolean },
): number {
  if (team.squadSize >= squadLimit(rules, team.ownerPlays)) return 0;
  const slotsAfter = vacantSlots(rules, team.squadSize + 1);
  return Math.max(0, team.purse - rules.reservePerSlot * slotsAfter);
}

/** Why a team can't bid `amount`, or null when it can. */
export function bidBlocker(
  rules: AuctionRules,
  team: { purse: number; squadSize: number; ownerPlays?: boolean },
  amount: number,
): string | null {
  if (team.squadSize >= squadLimit(rules, team.ownerPlays)) return "Squad is full";
  const max = maxAffordableBid(rules, team);
  if (amount > max) {
    return max < rules.basePrice ? "Can't afford a player and the reserve" : `Max bid is ₹${max.toLocaleString("en-IN")}`;
  }
  return null;
}

/** Highest price a team may retain a player at, keeping the reserve for the rest of the squad. */
export function maxRetentionPrice(rules: AuctionRules): number {
  return rules.purse - rules.reservePerSlot * vacantSlots(rules, 1);
}

export function rtmCardsFor(rules: AuctionRules, retainedCount: number): number {
  return retainedCount > 0 ? rules.rtmWithRetention : rules.rtmWithoutRetention;
}

// ---------------------------------------------------------------------------
// Loading the previous squads from a sheet
// ---------------------------------------------------------------------------

export interface SheetRow {
  team: string;
  name: string;
  mobile?: string;
  role: string;
  price: number;
}

function splitLine(line: string): string[] {
  const delimiter = line.includes("\t") ? "\t" : line.includes("|") ? "|" : ",";
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') { cell += '"'; i += 1; } else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      cells.push(cell.trim());
      cell = "";
    } else cell += char;
  }
  cells.push(cell.trim());
  return cells;
}

function parsePrice(raw: string): number | null {
  const cleaned = raw.replace(/[₹,\s]|rs\.?/gi, "");
  if (!/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

function normalizeRole(raw: string): string {
  const wanted = raw.trim().toLowerCase().replace(/[-_\s]/g, "");
  return PLAYER_TYPES.find((type) => type.toLowerCase().replace(/[-_\s]/g, "") === wanted) ?? "All-Rounder";
}

const HEADER_ALIASES: Record<string, keyof SheetRow> = {
  team: "team", teamname: "team",
  player: "name", name: "name", playername: "name",
  mobile: "mobile", phone: "mobile", contact: "mobile", number: "mobile",
  role: "role", type: "role", playertype: "role",
  price: "price", amount: "price", existingprice: "price", boughtfor: "price", soldprice: "price",
};

/**
 * Parses pasted rows of "Team, Player, Mobile, Role, Price" (tab, comma or | separated;
 * a header row is optional and may reorder the columns). Nothing is applied here:
 * the caller gets the rows and a list of line-numbered problems.
 */
export function parseSquadSheet(text: string, maxPrice?: number): { rows: SheetRow[]; errors: string[] } {
  const rows: SheetRow[] = [];
  const errors: string[] = [];
  const lines = text.split(/\r?\n/);
  let columns: Array<keyof SheetRow> = ["team", "name", "mobile", "role", "price"];
  let seenData = false;

  lines.forEach((line, index) => {
    if (!line.trim()) return;
    const cells = splitLine(line);
    const lineNo = index + 1;

    if (!seenData) {
      const mapped = cells.map((cell) => HEADER_ALIASES[cell.toLowerCase().replace(/[^a-z]/g, "")]);
      if (mapped.filter(Boolean).length >= 3 && mapped.includes("team") && mapped.includes("name") && mapped.includes("price")) {
        columns = mapped.map((value, i) => value ?? (`skip${i}` as keyof SheetRow));
        seenData = true;
        return;
      }
    }
    seenData = true;

    const get = (key: keyof SheetRow) => {
      const at = columns.indexOf(key);
      return at >= 0 ? (cells[at] ?? "").trim() : "";
    };
    const team = get("team");
    const name = get("name");
    const mobile = get("mobile");
    const price = parsePrice(get("price"));
    if (!team) return void errors.push(`Line ${lineNo}: team name is missing.`);
    if (!name) return void errors.push(`Line ${lineNo}: player name is missing.`);
    if (price === null) return void errors.push(`Line ${lineNo}: "${get("price")}" is not a valid price.`);
    if (maxPrice !== undefined && price > maxPrice) return void errors.push(`Line ${lineNo}: price ₹${price.toLocaleString("en-IN")} is more than the purse.`);
    if (mobile && !/^[6-9]\d{9}$/.test(mobile)) return void errors.push(`Line ${lineNo}: "${mobile}" is not a valid 10-digit mobile number.`);
    rows.push({ team, name, mobile: mobile || undefined, role: normalizeRole(get("role")), price });
  });

  if (rows.length === 0 && errors.length === 0) errors.push("No rows found. Paste one player per line: Team, Player, Mobile, Role, Price.");
  return { rows, errors };
}

/** Totals for the left-out bucket: players released by their teams, and what they were bought for. */
export function summarizeBucket(
  players: Array<{ previousTeamId?: string; previousTeamName?: string; previousPrice?: number; status: string }>,
): {
  count: number;
  remaining: number;
  totalPrice: number;
  byTeam: Array<{ teamId: string; teamName: string; count: number; totalPrice: number }>;
} {
  const byTeam = new Map<string, { teamId: string; teamName: string; count: number; totalPrice: number }>();
  let count = 0;
  let remaining = 0;
  let totalPrice = 0;
  for (const player of players) {
    if (!player.previousTeamId) continue;
    count += 1;
    totalPrice += player.previousPrice ?? 0;
    if (player.status === "pending" || player.status === "current" || player.status === "unsold") remaining += 1;
    const entry = byTeam.get(player.previousTeamId) ?? {
      teamId: player.previousTeamId,
      teamName: player.previousTeamName ?? player.previousTeamId,
      count: 0,
      totalPrice: 0,
    };
    entry.count += 1;
    entry.totalPrice += player.previousPrice ?? 0;
    byTeam.set(player.previousTeamId, entry);
  }
  return { count, remaining, totalPrice, byTeam: [...byTeam.values()] };
}

/**
 * A player is still to play this round if nobody has brought him in yet (pending), or he went unsold in an
 * earlier round. `round` on a player is the round he was last on the block in.
 */
export function isWaiting(player: { status: string; round: number }, round: number): boolean {
  return player.status === "pending" || (player.status === "unsold" && player.round < round);
}

/**
 * Where the auction stands in its current round. A round is over when nobody is left to play this round but
 * some players went unsold; the organiser then continues with them or completes the auction.
 */
export function roundSummary(auction: { round: number; players: Array<{ status: string; round: number; name: string }> }): {
  round: number;
  soldThisRound: number;
  soldTotal: number;
  total: number;
  /** Players still to be drawn in this round. */
  waiting: number;
  unsoldNames: string[];
  over: boolean;
} {
  const sold = auction.players.filter((player) => player.status === "sold");
  const unsold = auction.players.filter((player) => player.status === "unsold");
  const waiting = auction.players.filter((player) => isWaiting(player, auction.round)).length;
  return {
    round: auction.round,
    soldThisRound: sold.filter((player) => player.round === auction.round).length,
    soldTotal: sold.length,
    total: auction.players.length,
    waiting,
    unsoldNames: unsold.map((player) => player.name),
    over: waiting === 0 && unsold.length > 0,
  };
}
