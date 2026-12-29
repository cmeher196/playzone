import { z } from "zod";
import { PLAYER_TYPES, MAX_PHOTO_CHARS } from "@/lib/validation";
import { findByMobile, findById, updateRecord } from "@/lib/registrations";
import { saveAvatar } from "@/lib/avatars";
import { getAuction, syncPlayerProfile, updateAuctionPlayerEntry, type PlayerProfilePatch } from "@/lib/auctions";

export const playerEditSchema = z
  .object({
    name: z.string().trim().min(2, "Enter the player's name").max(60, "Name is too long"),
    mobile: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
    flat: z.string().trim().min(1, "Enter the flat / apartment number").max(20, "Flat number is too long"),
    age: z.number({ error: "Enter the age (8–70)" }).int().min(8, "Age must be between 8 and 70").max(70, "Age must be between 8 and 70"),
    playerType: z.enum(PLAYER_TYPES, { error: "Select a playing role" }),
    photo: z
      .string()
      .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, "Upload a JPG or PNG photo")
      .max(MAX_PHOTO_CHARS, "That photo is too large"),
  })
  .partial();

export type PlayerEdit = z.infer<typeof playerEditSchema>;

/**
 * Edits one player of an auction. A registered player's account is the source of truth, so the change is
 * written there and copied into every auction they are in; a player loaded from a sheet only has the
 * auction entry to change.
 */
export async function editAuctionPlayer(auctionId: string, poolId: string, edit: PlayerEdit): Promise<"ok" | "not-found" | "mobile-taken"> {
  const auction = await getAuction(auctionId);
  const entry = auction?.players.find((player) => player.id === poolId);
  if (!entry) return "not-found";

  const patch: PlayerProfilePatch = { name: edit.name, mobile: edit.mobile, flat: edit.flat, age: edit.age, category: edit.playerType };
  const account = entry.registrationId ? await findById(entry.registrationId) : undefined;
  const avatarKey = account?.id ?? `${auctionId}-${poolId}`;

  if (edit.mobile && edit.mobile !== (account?.mobile ?? entry.mobile)) {
    const other = await findByMobile(edit.mobile);
    if (other && other.id !== account?.id) return "mobile-taken";
  }

  let version = 0;
  if (edit.photo) {
    await saveAvatar(avatarKey, edit.photo);
    // A timestamp, so a URL is never reused for a different picture (the browser caches each one for a year).
    version = Date.now();
    patch.photoUrl = `/api/avatar/${avatarKey}?v=${version}`;
  }

  if (account) {
    await updateRecord(account.id, {
      ...(edit.name !== undefined && { name: edit.name }),
      ...(edit.mobile !== undefined && { mobile: edit.mobile }),
      ...(edit.flat !== undefined && { flat: edit.flat }),
      ...(edit.age !== undefined && { age: edit.age }),
      ...(edit.playerType !== undefined && { playerType: edit.playerType }),
      ...(edit.photo && { photoVersion: version }),
    });
    await syncPlayerProfile(account.id, patch);
  } else {
    await updateAuctionPlayerEntry(auctionId, poolId, patch);
  }
  return "ok";
}
