import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getAuction, isAuctionOwner, toAuctionView } from "@/lib/auctions";
import { isAdmin } from "@/lib/admin";
import { getLeaderboardData } from "@/lib/stats";
import { listTeams, listTeamsForTournament } from "@/lib/teams";
import { DashboardShell } from "@/components/DashboardShell";
import { AuctionRoom } from "@/components/AuctionRoom";

export default async function AuctionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const auction = await getAuction((await params).id);
  if (!auction) notFound();

  const canControl = isAuctionOwner(auction, { id: user.id, isAdmin: isAdmin(user) });
  const guest = user.role === "guest";
  // If the auction is dedicated to a tournament, only that tournament's
  // teams are offered to the owner; otherwise every team is eligible.
  const eligibleTeams = canControl
    ? auction.tournamentId
      ? await listTeamsForTournament(auction.tournamentId)
      : await listTeams()
    : [];

  const stats = Object.fromEntries((await getLeaderboardData()).map((player) => [player.id, player.stats]));

  return (
    <DashboardShell userName={user.name} isAdmin={isAdmin(user)} auction={{ id: auction.id, name: auction.name, canManage: canControl }}>
      <AuctionRoom
        initial={toAuctionView(auction, { id: user.id, mobile: user.mobile, isOrganiser: canControl })}
        canControl={canControl}
        stats={stats}
        currentUserId={guest ? undefined : user.id}
        currentUserMobile={guest ? undefined : user.mobile}
        eligibleTeams={eligibleTeams.map((team) => ({ id: team.id, name: team.name }))}
      />
    </DashboardShell>
  );
}
