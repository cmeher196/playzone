import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getAuction, isAuctionOwner, isPrimaryOrganiser, toAuctionView } from "@/lib/auctions";
import { isAdmin } from "@/lib/admin";
import { listTournaments } from "@/lib/tournaments";
import { DashboardShell } from "@/components/DashboardShell";
import { AuctionCreateForm } from "@/components/AuctionCreateForm";
import { CoOrganisers } from "@/components/auction/CoOrganisers";
import { BackButton } from "@/components/BackButton";

export default async function EditAuctionPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const id = (await params).id;
  const auction = await getAuction(id);
  if (!auction) notFound();
  const admin = isAdmin(user);
  if (!isAuctionOwner(auction, { id: user.id, isAdmin: admin })) redirect(`/auctions/${id}`);

  const tournaments = (await listTournaments()).filter((tournament) => admin || tournament.organizerId === user.id);
  return (
    <DashboardShell userName={user.name} isAdmin={admin} auction={{ id, name: auction.name, canManage: true }}>
      <BackButton fallbackHref={`/auctions/${id}`}>← Back to auction</BackButton>
      <h1 className="mt-2 text-2xl font-bold tracking-tight">Edit auction</h1>
      <p className="mt-1 mb-6 text-sm text-white/50">
        Change the details any time. The rules can be changed until a team locks its retention.
      </p>
      <AuctionCreateForm
        tournaments={tournaments.map((tournament) => ({ id: tournament.id, name: tournament.name }))}
        auction={toAuctionView(auction, { id: user.id, mobile: user.mobile, isOrganiser: true })}
      />
      <CoOrganisers
        initial={toAuctionView(auction, { id: user.id, mobile: user.mobile, isOrganiser: true })}
        canManage={isPrimaryOrganiser(auction, { id: user.id, isAdmin: admin })}
      />
    </DashboardShell>
  );
}
