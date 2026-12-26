import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getAuction, isAuctionOwner, toAuctionView } from "@/lib/auctions";
import { isAdmin } from "@/lib/admin";
import { smpl1ForAuction } from "@/lib/auction-api";
import { getPlayerPerformance } from "@/lib/stats";
import { DashboardShell } from "@/components/DashboardShell";
import { PlayerProfile } from "@/components/auction/PlayerProfile";

export default async function AuctionPlayerProfilePage({ params }: { params: Promise<{ id: string; playerId: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const { id, playerId } = await params;
  const auction = await getAuction(id);
  const player = auction?.players.find((item) => item.id === playerId);
  if (!auction || !player) notFound();
  const canControl = isAuctionOwner(auction, { id: user.id, isAdmin: isAdmin(user) });
  const stats = player.registrationId ? (await getPlayerPerformance(player.registrationId)).stats : undefined;

  return (
    <DashboardShell userName={user.name} isAdmin={isAdmin(user)} auction={{ id: auction.id, name: auction.name, canManage: canControl }}>
      <PlayerProfile initial={{ ...toAuctionView(auction, { id: user.id, mobile: user.mobile, isOrganiser: canControl }), ...(await smpl1ForAuction(auction)) }} playerId={playerId} canControl={canControl} stats={stats} />
    </DashboardShell>
  );
}
