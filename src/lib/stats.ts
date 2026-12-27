import { playerPhotoUrl } from "./photo-url";
import { listTournaments, type Match } from "./tournaments";
import { listPlayers } from "./registrations";
import { listCompletedStandaloneMatches } from "./live-matches";
import { computePoints, pointsPerMatch } from "./rating";

export interface PlayerStats {
  matches: number;
  battingInnings: number;
  runs: number;
  balls: number;
  notOuts: number;
  fours: number;
  sixes: number;
  highScore: number;
  battingAverage: number | null;
  strikeRate: number | null;
  bowlingInnings: number;
  wickets: number;
  ballsBowled: number;
  runsConceded: number;
  maidens: number;
  bestBowling: string;
  economy: number | null;
  catches: number;
  stumpings: number;
  runOuts: number;
}

export interface RecentMatch {
  tournamentId: string;
  tournamentName: string;
  matchId: string;
  date: string;
  teamA: string;
  teamB: string;
  result?: string;
  batting?: { runs: number; balls: number; how: string };
  bowling?: { wickets: number; runs: number; overs: number };
}

// Overs are stored as e.g. 3.4 = 3 overs and 4 balls.
function oversToBalls(overs: number): number {
  const whole = Math.floor(overs);
  const balls = Math.round((overs - whole) * 10);
  return whole * 6 + balls;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function emptyStats(): PlayerStats {
  return {
    matches: 0,
    battingInnings: 0,
    runs: 0,
    balls: 0,
    notOuts: 0,
    fours: 0,
    sixes: 0,
    highScore: 0,
    battingAverage: null,
    strikeRate: null,
    bowlingInnings: 0,
    wickets: 0,
    ballsBowled: 0,
    runsConceded: 0,
    maidens: 0,
    bestBowling: "—",
    economy: null,
    catches: 0,
    stumpings: 0,
    runOuts: 0,
  };
}

/**
 * Collects one player's batting/bowling/fielding contribution to a single
 * completed match, folding it into `stats` and `bestBowling` in place.
 * Shared by both `getPlayerPerformance` (tournament + standalone matches)
 * so every real completed match counts the same way regardless of source.
 */
function collectPlayerLine(
  m: Match,
  playerId: string,
  stats: PlayerStats,
  bestBowling: { wickets: number; runs: number },
): { batting?: RecentMatch["batting"]; bowling?: RecentMatch["bowling"]; played: boolean } {
  let played = false;
  let battingLine: RecentMatch["batting"];
  let bowlingLine: RecentMatch["bowling"];

  for (const inn of m.innings) {
    const bat = inn.batting.find((b) => b.playerId === playerId);
    if (bat) {
      played = true;
      stats.battingInnings += 1;
      stats.runs += bat.runs;
      stats.balls += bat.balls;
      stats.fours += bat.fours;
      stats.sixes += bat.sixes;
      if (bat.how === "not out") stats.notOuts += 1;
      if (bat.runs > stats.highScore) stats.highScore = bat.runs;
      battingLine = { runs: bat.runs, balls: bat.balls, how: bat.how };
    }

    const bowl = inn.bowling.find((b) => b.playerId === playerId);
    if (bowl) {
      played = true;
      stats.bowlingInnings += 1;
      stats.wickets += bowl.wickets;
      stats.ballsBowled += oversToBalls(bowl.overs);
      stats.runsConceded += bowl.runs;
      stats.maidens += bowl.maidens;
      if (
        bowl.wickets > bestBowling.wickets ||
        (bowl.wickets === bestBowling.wickets && bowl.runs < bestBowling.runs)
      ) {
        bestBowling.wickets = bowl.wickets;
        bestBowling.runs = bowl.runs;
        stats.bestBowling = `${bowl.wickets}/${bowl.runs}`;
      }
      bowlingLine = {
        wickets: bowl.wickets,
        runs: bowl.runs,
        overs: bowl.overs,
      };
    }

    for (const f of inn.fielding ?? []) {
      if (f.playerId === playerId) {
        played = true;
        stats.catches += f.catches ?? 0;
        stats.stumpings += f.stumpings ?? 0;
        stats.runOuts += f.runOuts ?? 0;
      }
    }
  }

  return { batting: battingLine, bowling: bowlingLine, played };
}

export async function getPlayerPerformance(
  playerId: string,
): Promise<{ stats: PlayerStats; recent: RecentMatch[] }> {
  const [tournaments, standaloneMatches] = await Promise.all([
    listTournaments(),
    listCompletedStandaloneMatches(),
  ]);
  const stats = emptyStats();
  const recent: RecentMatch[] = [];
  const bestBowling = { wickets: -1, runs: Number.POSITIVE_INFINITY };

  const consider = (m: Match, tournamentId: string, tournamentName: string) => {
    if (m.status !== "completed") return;
    const { batting, bowling, played } = collectPlayerLine(m, playerId, stats, bestBowling);
    if (played) {
      stats.matches += 1;
      recent.push({
        tournamentId,
        tournamentName,
        matchId: m.id,
        date: m.date,
        teamA: m.teamA,
        teamB: m.teamB,
        result: m.result,
        batting,
        bowling,
      });
    }
  };

  for (const t of tournaments) {
    for (const m of t.matches ?? []) consider(m, t.id, t.name);
  }
  for (const m of standaloneMatches) consider(m, "", "Standalone match");

  const dismissals = stats.battingInnings - stats.notOuts;
  stats.battingAverage = dismissals > 0 ? round(stats.runs / dismissals) : null;
  stats.strikeRate =
    stats.balls > 0 ? round((stats.runs / stats.balls) * 100) : null;
  stats.economy =
    stats.ballsBowled > 0
      ? round(stats.runsConceded / (stats.ballsBowled / 6))
      : null;

  recent.sort((a, b) => b.date.localeCompare(a.date));
  return { stats, recent };
}

export interface PlayerAggregate {
  id: string;
  name: string;
  playerType: string;
  battingHand?: string;
  bowlingStyle?: string;
  role?: string;
  photoUrl?: string;
  stats: PlayerStats;
  points: number;
  ppm: number;
}

/**
 * Folds every batting/bowling/fielding line of one completed match into the
 * per-player leaderboard aggregates. Shared across tournament and
 * standalone matches so both count identically.
 */
function aggregateMatchIntoLeaderboard(
  m: Match,
  ensure: (id: string) => PlayerStats,
  bestById: Map<string, { w: number; r: number }>,
): void {
  if (m.status !== "completed") return;
  const played = new Set<string>();
  for (const inn of m.innings) {
    for (const b of inn.batting) {
      if (!b.playerId) continue;
      const s = ensure(b.playerId);
      s.battingInnings += 1;
      s.runs += b.runs;
      s.balls += b.balls;
      s.fours += b.fours;
      s.sixes += b.sixes;
      if (b.how === "not out") s.notOuts += 1;
      if (b.runs > s.highScore) s.highScore = b.runs;
      played.add(b.playerId);
    }
    for (const bo of inn.bowling) {
      if (!bo.playerId) continue;
      const s = ensure(bo.playerId);
      s.bowlingInnings += 1;
      s.wickets += bo.wickets;
      s.ballsBowled += oversToBalls(bo.overs);
      s.runsConceded += bo.runs;
      s.maidens += bo.maidens;
      const prev = bestById.get(bo.playerId);
      if (
        !prev ||
        bo.wickets > prev.w ||
        (bo.wickets === prev.w && bo.runs < prev.r)
      ) {
        bestById.set(bo.playerId, { w: bo.wickets, r: bo.runs });
      }
      played.add(bo.playerId);
    }
    for (const f of inn.fielding ?? []) {
      if (!f.playerId) continue;
      const s = ensure(f.playerId);
      s.catches += f.catches ?? 0;
      s.stumpings += f.stumpings ?? 0;
      s.runOuts += f.runOuts ?? 0;
      played.add(f.playerId);
    }
  }
  for (const id of played) ensure(id).matches += 1;
}

/** One efficient pass over every completed match, aggregated per player. */
export async function getLeaderboardData(
  /** Lets a caller fold in figures that did not come from matches scored here (see career.ts). */
  addHistory?: (player: { id: string; mobile: string }, stats: PlayerStats) => PlayerStats,
): Promise<PlayerAggregate[]> {
  const [tournaments, standaloneMatches, players] = await Promise.all([
    listTournaments(),
    listCompletedStandaloneMatches(),
    listPlayers(),
  ]);

  const statsById = new Map<string, PlayerStats>();
  const bestById = new Map<string, { w: number; r: number }>();
  const ensure = (id: string): PlayerStats => {
    let s = statsById.get(id);
    if (!s) {
      s = emptyStats();
      statsById.set(id, s);
    }
    return s;
  };

  for (const t of tournaments) {
    for (const m of t.matches ?? []) aggregateMatchIntoLeaderboard(m, ensure, bestById);
  }
  for (const m of standaloneMatches) aggregateMatchIntoLeaderboard(m, ensure, bestById);

  return players.map((p) => {
    let s = statsById.get(p.id) ?? emptyStats();
    const best = bestById.get(p.id);
    if (best) s.bestBowling = `${best.w}/${best.r}`;
    const dismissals = s.battingInnings - s.notOuts;
    s.battingAverage = dismissals > 0 ? round(s.runs / dismissals) : null;
    s.strikeRate = s.balls > 0 ? round((s.runs / s.balls) * 100) : null;
    s.economy =
      s.ballsBowled > 0 ? round(s.runsConceded / (s.ballsBowled / 6)) : null;
    if (addHistory) s = addHistory(p, s);
    const points = computePoints(s);
    return {
      id: p.id,
      name: p.name,
      playerType: p.playerType,
      battingHand: p.battingHand,
      bowlingStyle: p.bowlingStyle,
      role: p.role,
      photoUrl: playerPhotoUrl(p),
      stats: s,
      points,
      ppm: pointsPerMatch(points, s.matches),
    };
  });
}
