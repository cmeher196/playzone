import { NextResponse } from "next/server";
import { auctionRegistrationSchema } from "@/lib/validation";
import { getAuction, registerPlayerForAuction } from "@/lib/auctions";
import { addRegistration, findByMobile, updateRecord } from "@/lib/registrations";
import { getSessionUser, hashPassword, setSessionCookie, verifyPassword } from "@/lib/auth";
import { verifyToken } from "@/lib/otp";
import { saveAvatar } from "@/lib/avatars";
import { ERRORS } from "@/lib/auction-api";

export const runtime = "nodejs";

/**
 * The one SMPL registration form for new and existing players. A new number creates the account (password
 * required); an existing number must prove who it is (signed in, a one-time code, or its password) before
 * its profile is updated. Either way the player ends up in this auction's pool once.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const parsed = auctionRegistrationSchema.safeParse(payload);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".") || "form"] ??= issue.message;
    return NextResponse.json({ error: "Please check the highlighted fields.", fieldErrors }, { status: 422 });
  }
  const { password, otpToken, existingPassword, photo, flat, whatsapp, smpl1, smpl1Team, confirm, ...profile } = parsed.data;
  void confirm;

  const auction = await getAuction(id);
  if (!auction) return NextResponse.json({ error: "Auction not found." }, { status: 404 });
  if (auction.status !== "setup") return NextResponse.json({ error: ERRORS["not-setup"][1] }, { status: 409 });
  if (auction.registrationOpen === false) return NextResponse.json({ error: ERRORS["registration-closed"][1] }, { status: 409 });

  const existing = await findByMobile(profile.mobile);
  const isMember = !!existing?.passwordHash;
  // Fail before touching the account if this person is already in the pool.
  if (existing && auction.players.some((player) => player.registrationId === existing.id)) {
    return NextResponse.json({ error: "You are already registered for this auction." }, { status: 409 });
  }

  if (isMember) {
    const session = await getSessionUser();
    const verified =
      (session && session.role !== "guest" && session.id === existing.id) ||
      (otpToken && verifyToken(otpToken, profile.mobile)) ||
      (existingPassword && verifyPassword(existingPassword, existing.passwordHash));
    if (!verified) {
      return NextResponse.json({ error: "Verify your mobile number to update an existing account.", needsVerification: true }, { status: 401 });
    }
  } else if (!password) {
    return NextResponse.json({ error: "Please check the highlighted fields.", fieldErrors: { password: "Create a password (at least 6 characters)" } }, { status: 422 });
  }

  const details = {
    ...profile,
    flat,
    whatsapp,
    smpl1Team: smpl1 ? smpl1Team : undefined,
  };
  const record = existing
    ? await updateRecord(existing.id, isMember ? details : { ...details, passwordHash: hashPassword(password!) })
    : await addRegistration({ ...details, passwordHash: hashPassword(password!) });
  if (!record) return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });

  await saveAvatar(record.id, photo);
  const updated = await updateRecord(record.id, { photoVersion: (record.photoVersion ?? 0) + 1 });
  const photoUrl = `/api/avatar/${record.id}?v=${updated?.photoVersion ?? 1}`;

  await setSessionCookie(record.id);
  const result = await registerPlayerForAuction(id, {
    id: record.id,
    name: record.name,
    mobile: record.mobile,
    playerType: record.playerType,
    age: record.age,
    flat,
    whatsapp,
    smpl1Team: details.smpl1Team,
    photoUrl,
  });
  if (typeof result === "string") {
    const [status, message] = ERRORS[result] ?? [409, "Could not register you for this auction."];
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json({ registered: true, id: record.id }, { status: 201 });
}
