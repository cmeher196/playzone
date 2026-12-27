import { getSessionUser } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getCareerLeaderboard } from "@/lib/career";
import { listPlayers } from "@/lib/registrations";
import { toCsv } from "@/lib/csv";

export const runtime = "nodejs";

/** A spreadsheet would run a cell starting with these as a formula, so a name can't be allowed to. */
const safe = (value: string | undefined) => (value && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value ?? "");

/**
 * Every registered player as a CSV, admins only (it holds mobile numbers). The first seven columns
 * are the same ones the auction's "Import players" file uses, so an export can be loaded into an auction.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return new Response("Please sign in.", { status: 401 });
  if (!isAdmin(user)) return new Response("Only admins can export players.", { status: 403 });

  const [players, board] = await Promise.all([listPlayers(), getCareerLeaderboard()]);
  const stats = new Map(board.map((entry) => [entry.id, entry]));
  const header = [
    "Name", "Mobile", "Role", "Age", "Flat", "SMPL 1.0 Team", "Base Price",
    "Player ID", "Gender", "Batting Hand", "Bowling Style", "Registered On",
    "Matches", "Runs", "High Score", "Bat Average", "Strike Rate", "Wickets", "Best Bowling", "Economy", "Catches", "Points",
  ];
  const rows = players
    .filter((player) => player.role !== "admin")
    .map((player) => {
      const entry = stats.get(player.id);
      const s = entry?.stats;
      return [
        safe(player.name), player.mobile, player.playerType, player.age, safe(player.flat), player.smpl1Team ?? "", "",
        player.id, player.gender, player.battingHand ?? "", player.bowlingStyle ?? "", player.registeredAt.slice(0, 10),
        s?.matches ?? 0, s?.runs ?? 0, s?.highScore ?? 0, s?.battingAverage ?? "", s?.strikeRate ?? "", s?.wickets ?? 0, s?.bestBowling ?? "", s?.economy ?? "", s?.catches ?? 0, entry?.points ?? 0,
      ];
    });

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(toCsv([header, ...rows]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="players-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
