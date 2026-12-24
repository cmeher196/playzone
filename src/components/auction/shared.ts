import type { AuctionView } from "@/lib/auctions";

export const money = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;

export const button = "rounded-xl px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40";
export const primary = `${button} bg-emerald-500 text-emerald-950 hover:bg-emerald-400`;
export const ghost = `${button} border border-white/15 bg-white/5 text-white/70 hover:bg-white/10`;
export const danger = `${button} border border-rose-400/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20`;
export const field =
  "rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-emerald-400/60";

export interface ApiResult {
  ok: boolean;
  data: { error?: string; errors?: string[]; auction?: AuctionView; imported?: number; teams?: number; complete?: boolean };
}

/** Calls an auction endpoint. On success the room updates itself; callers can read the result for details. */
export type CallFn = (path: string, body?: unknown, method?: "GET" | "POST" | "PATCH" | "DELETE") => Promise<ApiResult>;

export type AuctionTeamView = AuctionView["teams"][number];

export interface Viewer {
  id?: string;
  mobile?: string;
}

export function isOwnerOf(team: AuctionTeamView, viewer: Viewer): boolean {
  return (!!team.ownerId && team.ownerId === viewer.id) || (!!team.ownerMobile && team.ownerMobile === viewer.mobile);
}
