import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { listTournaments } from "@/lib/tournaments";
import { DashboardShell } from "@/components/DashboardShell";
import { AuctionCreateForm } from "@/components/AuctionCreateForm";
import { BackButton } from "@/components/BackButton";

export default async function NewAuctionPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "guest") redirect("/register");
  const admin = isAdmin(user);
  const tournaments = (await listTournaments()).filter(
    (tournament) => admin || tournament.organizerId === user.id,
  );
  return (
    <DashboardShell userName={user.name} isAdmin={admin}>
      <BackButton fallbackHref="/auctions">← Back to auctions</BackButton>
      <h1 className="mt-2 text-2xl font-bold tracking-tight">Create cricket auction</h1>
      <p className="mt-1 mb-6 text-sm text-white/50">
        The SMPL 2.0 rules are filled in for you (purse, reserve, retention, RTM). Teams, squads and owners are added once the auction exists.
      </p>
      <AuctionCreateForm tournaments={tournaments.map((tournament) => ({ id: tournament.id, name: tournament.name }))} />
    </DashboardShell>
  );
}
