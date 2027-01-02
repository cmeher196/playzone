import { listAuctions, type Auction } from "./auctions";
import { listTeams, removeAuctionTeam, upsertAuctionTeam } from "./teams";

/**
 * Teams made inside an auction also appear under Teams in the main app. The app team takes the
 * auction team's name, logo and owner; until an owner is set it belongs to whoever made the team.
 */
export async function syncAuctionTeam(auction: Auction, teamId: string, createdBy: { id: string; name: string }): Promise<void> {
  const team = auction.teams.find((item) => item.id === teamId);
  if (!team) return;
  await upsertAuctionTeam(
    { auctionId: auction.id, teamId },
    { name: team.name, logo: team.logoUrl, ownerId: team.ownerId, ownerName: team.ownerName },
    createdBy,
  );
}

export async function unsyncAuctionTeam(auctionId: string, teamId: string): Promise<void> {
  await removeAuctionTeam({ auctionId, teamId });
}

/** Adds the app team for auction teams made before this existed, owned by the auction's organiser until a team owner is set. Safe to run any number of times. */
export async function backfillAuctionTeams(): Promise<void> {
  const [auctions, teams] = await Promise.all([listAuctions(), listTeams()]);
  const known = new Set(teams.filter((team) => team.auctionRef).map((team) => `${team.auctionRef!.auctionId}/${team.auctionRef!.teamId}`));
  for (const auction of auctions) {
    for (const team of auction.teams) {
      // Teams picked from the app's own list already exist there under the same id.
      if (teams.some((item) => item.id === team.id) || known.has(`${auction.id}/${team.id}`)) continue;
      await syncAuctionTeam(auction, team.id, { id: auction.ownerId, name: auction.ownerName });
    }
  }
}
