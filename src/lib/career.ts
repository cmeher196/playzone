import { getLeaderboardData, getPlayerPerformance, type PlayerAggregate, type PlayerStats, type RecentMatch } from "./stats";
import { listSmpl1Stats, normalizeMobile, toPlayerStats, type Smpl1Public, type Smpl1Stats } from "./smpl1-stats";

const round = (n: number) => Math.round(n * 100) / 100;

/** "3/27" -> wickets and runs; "-" or anything else -> undefined. */
function parseBest(text: string): { w: number; r: number } | undefined {
  const match = /^(\d+)\/(\d+)$/.exec(text.trim());
  return match ? { w: Number(match[1]), r: Number(match[2]) } : undefined;
}

function betterBowling(a: string, b: string): string {
  const x = parseBest(a);
  const y = parseBest(b);
  if (!x) return y ? b : a;
  if (!y) return a;
  return y.w > x.w || (y.w === x.w && y.r < x.r) ? b : a;
}

/**
 * Adds two sets of figures into one career line. Counts are summed; average, strike rate and
 * economy are worked out again from the summed totals (never averaged), the high score is the
 * larger of the two and best bowling the better of the two.
 */
export function mergeStats(a: PlayerStats, b: PlayerStats): PlayerStats {
  const sum = (key: keyof PlayerStats) => (a[key] as number) + (b[key] as number);
  const merged: PlayerStats = {
    matches: sum("matches"),
    battingInnings: sum("battingInnings"),
    runs: sum("runs"),
    balls: sum("balls"),
    notOuts: sum("notOuts"),
    fours: sum("fours"),
    sixes: sum("sixes"),
    highScore: Math.max(a.highScore, b.highScore),
    battingAverage: null,
    strikeRate: null,
    bowlingInnings: sum("bowlingInnings"),
    wickets: sum("wickets"),
    ballsBowled: sum("ballsBowled"),
    runsConceded: sum("runsConceded"),
    maidens: sum("maidens"),
    bestBowling: betterBowling(a.bestBowling, b.bestBowling),
    economy: null,
    catches: sum("catches"),
    stumpings: sum("stumpings"),
    runOuts: sum("runOuts"),
  };
  const dismissals = merged.battingInnings - merged.notOuts;
  merged.battingAverage = dismissals > 0 ? round(merged.runs / dismissals) : null;
  merged.strikeRate = merged.balls > 0 ? round((merged.runs / merged.balls) * 100) : null;
  merged.economy = merged.ballsBowled > 0 ? round(merged.runsConceded / (merged.ballsBowled / 6)) : null;
  return merged;
}

async function smpl1ByMobile(): Promise<Map<string, Smpl1Stats>> {
  return new Map((await listSmpl1Stats()).map((row) => [row.id, row]));
}

/** The leaderboard with each player's SMPL 1.0 figures (matched by mobile) added to their stats from matches scored here. */
export async function getCareerLeaderboard(): Promise<PlayerAggregate[]> {
  const history = await smpl1ByMobile();
  return getLeaderboardData((player, stats) => {
    const row = history.get(normalizeMobile(player.mobile));
    return row ? mergeStats(stats, toPlayerStats(row)) : stats;
  });
}

export interface PlayerCareer {
  /** SMPL 1.0 plus matches scored in the app. */
  career: PlayerStats;
  /** Only matches scored in the app. */
  app: PlayerStats;
  /** The imported SMPL 1.0 figures, if this mobile is in the sheet. */
  smpl1?: Smpl1Public;
  recent: RecentMatch[];
}

export async function getPlayerCareer(playerId: string, mobile: string): Promise<PlayerCareer> {
  const [{ stats: app, recent }, history] = await Promise.all([getPlayerPerformance(playerId), smpl1ByMobile()]);
  const row = history.get(normalizeMobile(mobile));
  if (!row) return { career: app, app, recent };
  const { id: _id, mobile: _mobile, ...smpl1 } = row;
  void _id;
  void _mobile;
  return { career: mergeStats(app, toPlayerStats(smpl1)), app, smpl1, recent };
}
