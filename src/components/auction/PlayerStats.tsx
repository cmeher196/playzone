import type { PlayerStats } from "@/lib/stats";

/** The few numbers that matter on a player card; `full` adds the rest for the profile page. */
export function PlayerStatsRow({ stats, full = false }: { stats?: PlayerStats; full?: boolean }) {
  if (!stats || stats.matches === 0) return <p className="text-xs text-white/35">No match history yet</p>;
  const items: [string, string | number][] = [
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
        ] as [string, string | number][])
      : []),
  ];
  return (
    <dl className={`grid gap-2 text-center ${full ? "grid-cols-3 sm:grid-cols-5" : "grid-cols-3"}`}>
      {items.map(([name, value]) => (
        <div key={name} className="rounded-lg bg-white/5 px-2 py-1.5">
          <dd className="text-sm font-semibold">{value}</dd>
          <dt className="text-[10px] uppercase tracking-wide text-white/40">{name}</dt>
        </div>
      ))}
    </dl>
  );
}
