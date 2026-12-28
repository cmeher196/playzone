import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { listAuctions } from "@/lib/auctions";
import { DashboardShell } from "@/components/DashboardShell";

/**
 * One click to the live auction, for everyone including guests. With one auction live it opens straight
 * away; with several it lists them; with none it says so and points at the auction list.
 */
export default async function LiveAuctionPage() {
  const user = await getSessionUser();
  if (!user) redirect("/?next=%2Fauctions%2Flive");
  const live = (await listAuctions()).filter((auction) => auction.status === "live");
  if (live.length === 1) redirect(`/auctions/${live[0].id}`);

  return (
    <DashboardShell userName={user.name} isAdmin={isAdmin(user)}>
      <h1 className="text-2xl font-bold tracking-tight">Live auction</h1>
      {live.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center" data-testid="no-live-auction">
          <p className="text-lg font-semibold">No auction is live right now</p>
          <p className="mt-1 text-sm text-white/50">Check back when the bidding starts. This page opens the live auction automatically.</p>
          {user.role !== "guest" && (
            <Link href="/auctions" className="mt-4 inline-block text-sm font-medium text-emerald-300 hover:text-emerald-200">
              See all auctions →
            </Link>
          )}
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm text-white/50">More than one auction is live. Pick one to watch.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2" data-testid="live-auction-list">
            {live.map((auction) => (
              <Link key={auction.id} href={`/auctions/${auction.id}`} className="rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.06] p-5 transition hover:bg-emerald-400/10">
                <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-bold text-emerald-300">● LIVE</span>
                <p className="mt-2 text-lg font-semibold">{auction.name}</p>
                <p className="text-sm text-white/50">Round {auction.round} · {auction.teams.length} teams</p>
              </Link>
            ))}
          </div>
        </>
      )}
    </DashboardShell>
  );
}
