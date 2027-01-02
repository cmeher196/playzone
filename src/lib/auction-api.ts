import { NextResponse } from "next/server";
import { getSessionUser } from "./auth";
import { isAdmin } from "./admin";
import {
  getAuction,
  isAuctionOwner,
  teamsPendingRetention,
  toAuctionView,
  type Actor,
  type Auction,
} from "./auctions";
import { findById, type PublicPlayer } from "./registrations";
import { smpl1StatsForPlayers, smpl1Version, type Smpl1Public } from "./smpl1-stats";

export interface AuctionContext {
  user: PublicPlayer | null;
  auction: Auction;
  /** The auction's organiser, or an admin. */
  isOrganiser: boolean;
}

/** Loads the auction and the signed-in user together; returns a 404 response if there is no such auction. */
export async function loadAuction(id: string): Promise<AuctionContext | NextResponse> {
  const [user, auction] = await Promise.all([getSessionUser(), getAuction(id)]);
  if (!auction) return NextResponse.json({ error: "Auction not found." }, { status: 404 });
  const isOrganiser = !!user && user.role !== "guest" && isAuctionOwner(auction, { id: user.id, isAdmin: isAdmin(user) });
  return { user, auction, isOrganiser };
}

/** Like `loadAuction`, but also requires the caller to be the organiser (or an admin). */
export async function loadAuctionAsOrganiser(id: string, what = "manage this auction"): Promise<AuctionContext | NextResponse> {
  const ctx = await loadAuction(id);
  if (ctx instanceof NextResponse) return ctx;
  if (!ctx.user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!ctx.isOrganiser) return NextResponse.json({ error: `Only the auction organizer can ${what}.` }, { status: 403 });
  return ctx;
}

export function actorOf(ctx: AuctionContext): Actor {
  return { id: ctx.user!.id, mobile: ctx.user!.mobile, isOrganiser: ctx.isOrganiser };
}

export function viewerOf(ctx: Pick<AuctionContext, "user" | "isOrganiser">) {
  return ctx.user ? { id: ctx.user.id, mobile: ctx.user.mobile, isOrganiser: ctx.isOrganiser } : undefined;
}

export const ERRORS: Record<string, [number, string]> = {
  "not-found": [404, "Auction not found."],
  "not-setup": [409, "That can only be done before the auction starts."],
  "already-registered": [409, "That is already in this auction."],
  retained: [409, "A team has already retained this player, so he is not in the auction pool."],
  "registration-closed": [409, "Registration for this auction is closed."],
  invalid: [422, "That request isn't valid."],
  "retention-locked": [409, "That team's retention is locked. Unlock it first."],
  "too-many": [422, "A squad can have at most 30 players."],
  "duplicate-player": [422, "The same player (mobile number) appears more than once across the squads."],
  forbidden: [403, "You can't change that team."],
  frozen: [409, "Retention is frozen. Ask the organiser to make the change."],
  "not-locked": [409, "That team's retention isn't locked."],
  "no-retention": [409, "This auction doesn't allow retention."],
  "unknown-player": [404, "That player isn't registered."],
  "already-retained": [409, "That player is already picked for retention by another team."],
  "too-expensive": [422, "That player's price is too high to retain while keeping the reserve for the rest of the squad."],
  locked: [409, "The rules can't change once a team has locked its retention. Unlock the teams first."],
  live: [409, "That can't be done once the auction is live."],
  "not-live": [409, "The auction isn't live."],
  busy: [409, "A player is already on the block. Mark him sold or unsold first."],
  "rtm-active": [409, "An RTM is in progress. Finish it, or undo it, first."],
  "need-teams": [409, "Add at least 2 teams first."],
  "need-players": [409, "The pool is empty. Release or register some players first."],
  "retention-pending": [409, "Every team with a previous squad must lock its retention first."],
  "wrong-amount": [422, "A bid must be exactly one step above the current bid."],
  leading: [409, "That team already has the highest bid."],
  "cannot-afford": [422, "That team can't afford this while keeping the reserve for its vacant slots."],
  "squad-full": [409, "That team's squad is already full."],
  "no-bid": [409, "No team has bid on this player yet."],
  "rtm-unavailable": [409, "That RTM isn't available right now."],
  "bid-placed": [409, "A bid is on this player, so he has to be sold to the highest bidder. Use Undo to take the bid back."],
  "round-ended": [409, "This round is over. Continue to the next round or complete the auction."],
  "nothing-to-undo": [409, "There is nothing to undo."],
  owner: [409, "That person is a team owner, so they belong to their team and not to the auction pool."],
  "in-use": [409, "That player is on the block or already sold. Change a sold player from his team instead."],
  completed: [409, "The auction is completed."],
  "retained-fixed": [409, "A retained player can't be moved or removed, but his price can be changed."],
};

/** Turns the result of an auction action into an HTTP response: the auction as this viewer may see it, or a clear error. */
export function respond(
  result: Auction | string | { error: string },
  ctx: Pick<AuctionContext, "user" | "isOrganiser"> & { auction?: Auction },
  extra: Record<string, unknown> = {},
  status = 200,
): NextResponse {
  if (typeof result === "object" && "error" in result) return NextResponse.json({ error: result.error }, { status: 422 });
  if (typeof result === "string") {
    const [code, defaultMessage] = ERRORS[result] ?? [422, "That request isn't valid."];
    let message = defaultMessage;
    if (result === "retention-pending" && ctx.auction) {
      const names = teamsPendingRetention(ctx.auction).map((team) => team.name).join(", ");
      message = `These teams haven't locked their retention yet: ${names}.`;
    }
    return NextResponse.json({ error: message }, { status: code });
  }
  return NextResponse.json({ auction: toAuctionView(result, viewerOf(ctx)), ...extra }, { status });
}

export async function readJson<T extends Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as T) : null;
  } catch {
    return null;
  }
}

export const badRequest = () => NextResponse.json({ error: "Invalid request." }, { status: 400 });

/** SMPL 1.0 stats for the players in this auction, matched by mobile number, with a version so screens only refetch on change. */
export async function smpl1ForAuction(auction: Auction): Promise<{ smpl1: Record<string, Smpl1Public>; smpl1Version: string }> {
  const smpl1 = await smpl1StatsForPlayers(auction.players, async (id) => (await findById(id))?.mobile);
  return { smpl1, smpl1Version: smpl1Version(smpl1) };
}
