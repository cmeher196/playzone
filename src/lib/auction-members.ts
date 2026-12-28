import type { AuctionTeam } from "./auctions";

/** A person who belongs to a team directly (its owner, or a retained player) and so is never in the auction pool. */
export interface TeamMember {
  key: string;
  teamId: string;
  teamName: string;
  kind: "owner" | "retained";
  name: string;
  registrationId?: string;
  mobile?: string;
  photoUrl?: string;
  category?: string;
  age?: number;
  /** Retention price; owners have none. */
  price?: number;
  /** Owners only: whether the owner plays for the team. */
  playing?: boolean;
}

type TeamLike = Pick<AuctionTeam, "id" | "name" | "players" | "ownerId" | "ownerName" | "ownerMobile" | "ownerPlays" | "previousSquad" | "retention"> &
  Partial<Pick<AuctionTeam, "ownerPhotoUrl" | "ownerRole" | "ownerAge">>;

/** Every team owner and retained player in the auction. */
export function teamMembers(auction: { teams: TeamLike[] }): TeamMember[] {
  const members: TeamMember[] = [];
  for (const team of auction.teams) {
    if (team.ownerId || team.ownerName || team.ownerMobile) {
      members.push({
        key: `${team.id}:owner`,
        teamId: team.id,
        teamName: team.name,
        kind: "owner",
        name: team.ownerName ?? team.ownerMobile ?? "Owner",
        registrationId: team.ownerId,
        mobile: team.ownerMobile,
        photoUrl: team.ownerPhotoUrl,
        category: team.ownerRole,
        age: team.ownerAge,
        playing: !!team.ownerPlays,
      });
    }
    const previous = team.previousSquad?.find((player) => player.id === team.retention?.playerId);
    for (const player of team.players) {
      if (!player.retained) continue;
      members.push({
        key: `${team.id}:${player.playerId}`,
        teamId: team.id,
        teamName: team.name,
        kind: "retained",
        name: player.name,
        registrationId: player.registrationId ?? previous?.registrationId,
        mobile: previous?.mobile,
        photoUrl: player.photoUrl,
        category: player.category,
        price: player.price,
      });
    }
  }
  return members;
}

/** The team (as owner or retained player) this person already belongs to, if any. Matches by account id or mobile. */
export function findTeamMember(
  auction: { teams: TeamLike[] },
  who: { registrationId?: string; mobile?: string },
): TeamMember | undefined {
  return teamMembers(auction).find(
    (member) =>
      (!!who.registrationId && member.registrationId === who.registrationId) ||
      (!!who.mobile && member.mobile === who.mobile),
  );
}
