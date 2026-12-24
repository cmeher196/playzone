import { NextResponse } from "next/server";
import { findByMobile } from "@/lib/registrations";

export const runtime = "nodejs";

// Tells the registration form whether to ask for a password (new number) or verify an existing user.
export async function GET(request: Request) {
  const mobile = new URL(request.url).searchParams.get("mobile") ?? "";
  if (!/^[6-9]\d{9}$/.test(mobile)) return NextResponse.json({ error: "Enter a valid 10-digit mobile number" }, { status: 422 });
  const record = await findByMobile(mobile);
  // A passwordless record is a placeholder a team owner added: that person still signs up as new.
  return NextResponse.json({ exists: !!record?.passwordHash });
}
