import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getAuction, isAuctionOwner, toAuctionView } from "@/lib/auctions";
import { isAdmin } from "@/lib/admin";
import { smpl1ForAuction } from "@/lib/auction-api";
import { getLeaderboardData } from "@/lib/stats";
import { DashboardShell } from "@/components/DashboardShell";
import { PlayersView } from "@/components/auction/PlayersView";

export default async function AuctionPlayersPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const auction = await getAuction((await params).id);
  if (!auction) notFound();
  const canControl = isAuctionOwner(auction, { id: user.id, isAdmin: isAdmin(user) });
  const stats = Object.fromEntries((await getLeaderboardData()).map((player) => [player.id, player.stats]));

  return (
    <DashboardShell userName={user.name} isAdmin={isAdmin(user)} auction={{ id: auction.id, name: auction.name, canManage: canControl }}>
      <PlayersView initial={{ ...toAuctionView(auction, { id: user.id, mobile: user.mobile, isOrganiser: canControl }), ...(await smpl1ForAuction(auction)) }} canControl={canControl} stats={stats} />
    </DashboardShell>
  );
}
