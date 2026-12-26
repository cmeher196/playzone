import type { PlayerStats } from "@/lib/stats";
import type { Smpl1Public } from "@/lib/smpl1-stats";

type Tile = [string, string | number];

function Tiles({ items, columns }: { items: Tile[]; columns: string }) {
  return (
    <dl className={`grid gap-2 text-center ${columns}`}>
      {items.map(([name, value]) => (
        <div key={name} className="rounded-lg bg-white/5 px-2 py-1.5">
          <dd className="text-sm font-semibold">{value}</dd>
          <dt className="text-[10px] uppercase tracking-wide text-white/40">{name}</dt>
        </div>
      ))}
    </dl>
  );
}

/** "52*" for a not-out high score. */
export const highScoreText = (row: Pick<Smpl1Public, "highScore" | "highScoreNotOut">) => `${row.highScore}${row.highScoreNotOut ? "*" : ""}`;

/** Tiles for the SMPL 1.0 figures; `full` adds the rest for the profile page. */
export function smpl1Tiles(row: Smpl1Public, full: boolean): Tile[] {
  const base: Tile[] = [["Matches", row.matches], ["Runs", row.runs], ["Wickets", row.wickets]];
  if (!full) return base;
  return [
    ...base,
    ["High score", highScoreText(row)],
    ["Bat avg", row.battingAverage ?? "—"],
    ["Strike rate", row.strikeRate ?? "—"],
    ["Fours", row.fours],
    ["Sixes", row.sixes],
    ["Best bowling", row.bestBowling],
    ["Economy", row.economy ?? "—"],
  ];
}

/**
 * The few numbers that matter on a player card; `full` adds the rest for the profile page.
 * SMPL 1.0 figures (from the imported sheet) and figures from matches scored in this app are
 * shown separately, never added together.
 */
export function PlayerStatsRow({ stats, smpl1, full = false }: { stats?: PlayerStats; smpl1?: Smpl1Public; full?: boolean }) {
  const hasApp = !!stats && stats.matches > 0;
  if (!smpl1 && !hasApp) return <p className="text-xs text-white/35">No match history yet</p>;
  const columns = full ? "grid-cols-3 sm:grid-cols-5" : "grid-cols-3";
  const appItems: Tile[] = hasApp
    ? [
        ["Matches", stats.matches],
        ["Runs", stats.runs],
        ["Wickets", stats.wickets],
        ...(full
          ? ([
              ["High score", stats.highScore],
              ["Bat avg", stats.battingAverage ?? "—"],
              ["Strike rate", stats.strikeRate ?? "—"],
              ["Best bowling", stats.bestBowling],
              ["Economy", stats.economy ?? "—"],
              ["Catches", stats.catches],
            ] as Tile[])
          : []),
      ]
    : [];
  return (
    <div className="space-y-2" data-testid="stats-row">
      {smpl1 && (
        <div data-testid="smpl1-stats">
          <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-amber-300/80">SMPL 1.0 · {smpl1.team}</p>
          <Tiles items={smpl1Tiles(smpl1, full)} columns={columns} />
        </div>
      )}
      {hasApp && (
        <div>
          {smpl1 && <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-white/40">Scored in this app</p>}
          <Tiles items={appItems} columns={columns} />
        </div>
      )}
    </div>
  );
}
