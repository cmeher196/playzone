import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getAuction, isAuctionOwner, isPrimaryOrganiser, toAuctionView } from "@/lib/auctions";
import { isAdmin } from "@/lib/admin";
import { smpl1ForAuction } from "@/lib/auction-api";
import { getLeaderboardData } from "@/lib/stats";
import { listPlayers } from "@/lib/registrations";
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

  const profiles = Object.fromEntries(
    (await listPlayers()).map((player) => [player.id, { battingHand: player.battingHand, bowlingStyle: player.bowlingStyle }]),
  );

  return (
    <DashboardShell userName={user.name} isAdmin={isAdmin(user)} auction={{ id: auction.id, name: auction.name, canManage: canControl }}>
      <AuctionRoom
        initial={{ ...toAuctionView(auction, { id: user.id, mobile: user.mobile, isOrganiser: canControl }), ...(await smpl1ForAuction(auction)) }}
        canControl={canControl}
        canDelete={isPrimaryOrganiser(auction, { id: user.id, isAdmin: isAdmin(user) })}
        stats={stats}
        profiles={profiles}
        currentUserId={guest ? undefined : user.id}
        currentUserMobile={guest ? undefined : user.mobile}
        eligibleTeams={eligibleTeams.map((team) => ({ id: team.id, name: team.name }))}
      />
    </DashboardShell>
  );
}
