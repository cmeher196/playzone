import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getCareerLeaderboard } from "@/lib/career";
import { ratingTier } from "@/lib/rating";
import { removeDemoData } from "@/lib/demo-data";
import { PlayerPhoto } from "@/components/PlayerPhoto";
import { DashboardShell } from "@/components/DashboardShell";
import { isAdmin } from "@/lib/admin";
import { listPlayers } from "@/lib/registrations";
import { normalizeMobile } from "@/lib/smpl1-stats";
import { ListSearch } from "@/components/ListSearch";

export default async function PlayersPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  await removeDemoData();

  const all = (await getCareerLeaderboard())
    .filter((p) => p.role !== "admin")
    .sort((a, b) => b.points - a.points);

  // Search by name or player number (PlaySome-A010). Mobile numbers are searchable by admins only,
  // so nobody can use the box to find out whether a number is registered.
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 60) ?? "";
  const needle = q.toLowerCase();
  const digits = normalizeMobile(q);
  const mobiles = isAdmin(user) && digits.length >= 3 ? new Map((await listPlayers()).map((person) => [person.id, normalizeMobile(person.mobile)])) : undefined;
  const players = q
    ? all.filter((p) => p.name.toLowerCase().includes(needle) || p.id.toLowerCase().includes(needle) || (!!mobiles && (mobiles.get(p.id) ?? "").includes(digits)))
    : all;

  return (
    <DashboardShell userName={user.name} isAdmin={isAdmin(user)}>
      <Link href="/rankings" className="text-sm text-white/50 transition hover:text-white/80">
        ← Rankings
      </Link>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Players</h1>
          <p className="mt-1 text-sm text-white/50">
            {all.length} registered players · tap anyone to view their profile
            &amp; stats
          </p>
        </div>
        {isAdmin(user) && (
          <a
            href="/api/players/export"
            download
            data-testid="export-players"
            className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm font-medium text-emerald-200 transition hover:bg-emerald-400/20"
          >
            ⬇ Export players (CSV)
          </a>
        )}
      </div>

      <ListSearch action="/players" q={q} placeholder={isAdmin(user) ? "Search by name or number" : "Search by name or player number"} count={{ shown: players.length, total: all.length }} />

      {players.length === 0 ? (
        <p className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 text-center text-sm text-white/50">
          {q ? `No players match "${q}".` : "No players yet."}
        </p>
      ) : (
        <ul className="space-y-2">
          {players.map((p, i) => {
            const tier = ratingTier(p.ppm);
            return (
              <li key={p.id}>
                <Link
                  href={`/players/${p.id}`}
                  className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 transition hover:border-emerald-400/40"
                >
                  <span className="w-5 text-center text-sm text-white/30">
                    {i + 1}
                  </span>
                  <PlayerPhoto url={p.photoUrl} name={p.name} className="h-11 w-11 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-white">{p.name}</div>
                    <div className="truncate text-xs text-white/50">
                      {p.playerType}
                      {p.battingHand && ` · ${p.battingHand}`}
                      {p.bowlingStyle && ` · ${p.bowlingStyle}`}
                      {" · "}{p.stats.matches} matches · {p.stats.runs}{" "}
                      runs · {p.stats.wickets} wkts
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-emerald-300">{p.points}</div>
                    <div className="text-[11px] text-amber-300">
                      {tier.label}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardShell>
  );
}
