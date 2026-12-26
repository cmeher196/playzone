import seed from "@/data/smpl1-stats.json";
import { insertStoredItem, readStoredArray } from "./mongo";
import type { PlayerStats } from "./stats";

/**
 * Historical SMPL 1.0 batting and bowling figures, one row per player, keyed by the
 * player's 10-digit mobile number. They are kept apart from the stats computed from
 * matches scored in this app, because SMPL 1.0 was not scored here.
 */
export interface Smpl1Stats {
  /** The mobile number, which is also the record id. */
  id: string;
  mobile: string;
  name: string;
  /** SMPL 1.0 team, e.g. "SM ROYALS". */
  team: string;
  /** Role as written in the sheet (may be "Squad Player", which has no app equivalent). */
  role: string;
  matches: number;
  battingInnings: number;
  runs: number;
  balls: number;
  battingAverage: number | null;
  strikeRate: number | null;
  highScore: number;
  highScoreNotOut: boolean;
  notOuts: number;
  fours: number;
  sixes: number;
  bowlingInnings: number;
  /** Overs as cricket writes them: 5.1 is five overs and one ball. */
  overs: number;
  runsConceded: number;
  wickets: number;
  economy: number | null;
  bestBowling: string;
  dots: number;
  wides: number;
  noBalls: number;
}

const COLLECTION = "smpl1Stats";
const FILE = "smpl1-stats.json";

type SeedRow = Omit<Smpl1Stats, "id">;

/** Keeps digits only and drops a leading 91 / 0 so "+91 97436 48810" matches "9743648810". */
export function normalizeMobile(raw: string | undefined | null): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

let seeding: Promise<void> | undefined;

/**
 * Loads the bundled sheet into the database the first time it is needed. Only players
 * that are missing are added, so figures corrected in the database later are never
 * overwritten by a redeploy.
 */
function ensureSeeded(): Promise<void> {
  seeding ??= (async () => {
    const stored = new Set((await readStoredArray<Smpl1Stats>(COLLECTION, FILE)).map((row) => row.id));
    for (const row of seed as SeedRow[]) {
      if (!stored.has(row.mobile)) await insertStoredItem<Smpl1Stats>(COLLECTION, FILE, { ...row, id: row.mobile });
    }
  })().catch((error) => {
    seeding = undefined; // try again on the next request
    throw error;
  });
  return seeding;
}

// Every poll of a live auction looks players up, so keep the small table in memory for a moment.
let cache: { at: number; rows: Smpl1Stats[] } | undefined;
const CACHE_MS = 30_000;

export async function listSmpl1Stats(): Promise<Smpl1Stats[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.rows;
  await ensureSeeded();
  const rows = await readStoredArray<Smpl1Stats>(COLLECTION, FILE);
  cache = { at: Date.now(), rows };
  return rows;
}

/** Looks up one player's SMPL 1.0 figures by mobile number. */
export async function getSmpl1Stats(mobile: string | undefined): Promise<Smpl1Stats | undefined> {
  const key = normalizeMobile(mobile);
  if (!key) return undefined;
  return (await listSmpl1Stats()).find((row) => row.id === key);
}

/** What the browser gets: the figures without the mobile number, which stays private. */
export type Smpl1Public = Omit<Smpl1Stats, "id" | "mobile">;

function toPublic(row: Smpl1Stats): Smpl1Public {
  const { id: _id, mobile: _mobile, ...rest } = row;
  void _id;
  void _mobile;
  return rest;
}

/** A short fingerprint of a stats map, so a screen only downloads it again when it changed. */
export function smpl1Version(map: Record<string, Smpl1Public>): string {
  const text = JSON.stringify(map);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return `${Object.keys(map).length}-${(hash >>> 0).toString(36)}`;
}

/**
 * Auction player id -> SMPL 1.0 figures. The match is made on the mobile number: the one
 * stored on the auction player, or failing that the one on the player's registration, so it
 * covers players who registered, existing users and players the organiser loaded from a sheet.
 */
export async function smpl1StatsForPlayers(
  players: { id: string; mobile?: string; registrationId?: string }[],
  mobileOfRegistration: (registrationId: string) => Promise<string | undefined>,
): Promise<Record<string, Smpl1Public>> {
  const byMobile = new Map((await listSmpl1Stats()).map((row) => [row.id, row]));
  const result: Record<string, Smpl1Public> = {};
  for (const player of players) {
    const mobile = player.mobile ?? (player.registrationId ? await mobileOfRegistration(player.registrationId) : undefined);
    const row = mobile ? byMobile.get(normalizeMobile(mobile)) : undefined;
    if (row) result[player.id] = toPublic(row);
  }
  return result;
}

/** SMPL 1.0 figures in the same shape the rest of the app uses for stats. */
export function toPlayerStats(row: Smpl1Public): PlayerStats {
  const whole = Math.floor(row.overs);
  const ballsBowled = whole * 6 + Math.round((row.overs - whole) * 10);
  return {
    matches: row.matches,
    battingInnings: row.battingInnings,
    runs: row.runs,
    balls: row.balls,
    notOuts: row.notOuts,
    fours: row.fours,
    sixes: row.sixes,
    highScore: row.highScore,
    battingAverage: row.battingAverage,
    strikeRate: row.strikeRate,
    bowlingInnings: row.bowlingInnings,
    wickets: row.wickets,
    ballsBowled,
    runsConceded: row.runsConceded,
    maidens: 0,
    bestBowling: row.bestBowling,
    economy: row.economy,
    catches: 0,
    stumpings: 0,
    runOuts: 0,
  };
}
