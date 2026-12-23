"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { RegistrationForm } from "@/components/RegistrationForm";

type Props = {
  auctionId: string;
  auctionName: string;
  /** The signed-in, non-guest player, if any. */
  member?: { name: string };
  alreadyRegistered: boolean;
};

const primary = "w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 px-6 py-3.5 text-base font-semibold text-emerald-950 transition hover:from-emerald-400 hover:to-emerald-300 disabled:opacity-60";
const ghost = "w-full rounded-xl border border-white/15 px-5 py-2.5 text-center text-sm font-medium text-white/80 transition hover:bg-white/10";

/** The body of the public registration page: sign up (or sign in) and join the auction in one go. */
export function AuctionRegister({ auctionId, auctionName, member, alreadyRegistered }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [registered, setRegistered] = useState(alreadyRegistered);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const auctionPath = `/auctions/${auctionId}`;

  async function join() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/auctions/${auctionId}/players`, { method: "POST" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (response.ok || response.status === 409) setRegistered(true);
      else setError(data.error ?? "Could not register you.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/auctions/${auctionId}/players`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (response.ok) setRegistered(false);
      else setError(data.error ?? "Could not withdraw you.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (member) {
    return (
      <div className="space-y-4 text-center">
        {registered ? (
          <>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400/15 text-3xl">✅</div>
            <h2 className="text-xl font-bold">{member.name}, you&apos;re in the player pool</h2>
            <p className="text-sm text-white/60">You&apos;ll come up for bidding when {auctionName} starts.</p>
            <Link href={auctionPath} className={`${primary} block`}>Go to the auction</Link>
            <button disabled={busy} onClick={withdraw} className={ghost}>Withdraw from the auction</button>
          </>
        ) : (
          <>
            <h2 className="text-xl font-bold">Register as {member.name}?</h2>
            <p className="text-sm text-white/60">Your profile will be added to the player pool for {auctionName}.</p>
            <button disabled={busy} onClick={join} className={primary}>{busy ? "Registering…" : "Register as player"}</button>
          </>
        )}
        {error && <p className="text-sm text-rose-300">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-white/5 p-1 text-sm font-medium">
        {(["signup", "signin"] as const).map((item) => (
          <button
            key={item}
            onClick={() => setMode(item)}
            className={`rounded-lg px-3 py-2 transition ${mode === item ? "bg-emerald-400/20 text-emerald-100" : "text-white/60 hover:text-white"}`}
          >
            {item === "signup" ? "New player" : "I have an account"}
          </button>
        ))}
      </div>
      {mode === "signup" ? (
        <RegistrationForm redirectTo={auctionPath} auction={{ id: auctionId, name: auctionName }} />
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-white/60">Sign in with your mobile number and password, then confirm your registration.</p>
          <LoginForm redirectTo={`${auctionPath}/register`} />
          <button onClick={() => { router.refresh(); setMode("signup"); }} className="text-sm text-emerald-300 hover:text-emerald-200">← New here? Create an account</button>
        </div>
      )}
    </div>
  );
}
