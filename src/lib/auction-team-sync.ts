import { listAuctions, type Auction } from "./auctions";
import { listTeams, removeAuctionTeam, setAuctionTeamSquads, upsertAuctionTeam, type TeamPlayer } from "./teams";

/**
 * Teams made inside an auction also appear under Teams in the main app. The app team takes the
 * auction team's name, logo and owner; until an owner is set it belongs to whoever made the team.
 */
/** Retained and bought players, plus the owner when he plays. */
function squadOf(team: Auction["teams"][number]): TeamPlayer[] {
  const players: TeamPlayer[] = team.players.map((player) => ({ playerId: player.registrationId ?? player.playerId, name: player.name }));
  if (team.ownerPlays && team.ownerId && !players.some((player) => player.playerId === team.ownerId)) {
    players.unshift({ playerId: team.ownerId, name: team.ownerName ?? "Owner" });
  }
  return players;
}

/** A short fingerprint of who is on which team, so the main app is only touched when squads change. */
export function squadSignature(auction: Pick<Auction, "teams">): string {
  return auction.teams.map((team) => `${team.id}:${squadOf(team).map((player) => player.playerId).join(",")}`).join("|");
}

/** Copies every team's current squad to its team in the main app. */
export async function syncAuctionSquads(auction: Auction): Promise<void> {
  await setAuctionTeamSquads(auction.id, new Map(auction.teams.map((team) => [team.id, squadOf(team)])));
}

export async function syncAuctionTeam(auction: Auction, teamId: string, createdBy: { id: string; name: string }): Promise<void> {
  const team = auction.teams.find((item) => item.id === teamId);
  if (!team) return;
  await upsertAuctionTeam(
    { auctionId: auction.id, teamId },
    { name: team.name, logo: team.logoUrl, ownerId: team.ownerId, ownerName: team.ownerName, players: squadOf(team) },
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
    // Catch squads up for teams mirrored before squads were copied.
    await syncAuctionSquads(auction);
  }
}
