import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getAuction, isAuctionOwner, toAuctionView } from "@/lib/auctions";
import { isAdmin } from "@/lib/admin";
import { DashboardShell } from "@/components/DashboardShell";
import { TeamsView } from "@/components/auction/TeamsView";

export default async function AuctionTeamsViewPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const auction = await getAuction((await params).id);
  if (!auction) notFound();
  const canControl = isAuctionOwner(auction, { id: user.id, isAdmin: isAdmin(user) });

  return (
    <DashboardShell userName={user.name} isAdmin={isAdmin(user)} auction={{ id: auction.id, name: auction.name, canManage: canControl }}>
      <TeamsView initial={toAuctionView(auction, { id: user.id, mobile: user.mobile, isOrganiser: canControl })} canControl={canControl} />
    </DashboardShell>
  );
}
