import Link from "next/link";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getAuction } from "@/lib/auctions";
import { appConfig } from "@/lib/config";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { AuctionRegister } from "@/components/auction/AuctionRegister";

// Public on purpose: this is the link the organiser shares. It is also the app's sign-up form.
export default async function AuctionRegisterPage({ params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  const auction = await getAuction(id);
  if (!auction) notFound();
  const user = await getSessionUser();
  const member = user && user.role !== "guest" ? user : undefined;
  const open = auction.status === "setup" && auction.registrationOpen !== false;
  const alreadyRegistered = !!member && auction.players.some((player) => player.registrationId === member.id);
  const { appName, leagueName } = appConfig;

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[var(--page-bg)] text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-emerald-500/20 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,var(--page-glow),transparent_55%)]" />
      </div>
      <div className="absolute right-4 top-6 z-20">
        <ThemeSwitcher align="right" className="w-40" />
      </div>
      <div className="relative mx-auto flex min-h-dvh max-w-xl flex-col px-4 py-8 sm:py-12">
        <header className="mb-8 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-sm backdrop-blur">
            <span aria-hidden>🏏</span>
            <span className="font-semibold tracking-tight">{appName}</span>
            <span className="text-white/25">·</span>
            <span className="text-emerald-300">{leagueName}</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">{auction.name}</h1>
          <p className="mx-auto mt-2 max-w-md text-white/60">Player registration. One form for new and existing players; new players get an account too.</p>
        </header>
        <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 shadow-2xl shadow-black/40 backdrop-blur sm:p-7">
          {open || alreadyRegistered ? (
            <AuctionRegister
              auctionId={auction.id}
              auctionName={auction.name}
              signedInMobile={member?.mobile}
              alreadyRegistered={alreadyRegistered}
              defaults={member ? {
                name: member.name, mobile: member.mobile, flat: member.flat, age: member.age, whatsapp: member.whatsapp,
                gender: member.gender, playerType: member.playerType, battingHand: member.battingHand, bowlingStyle: member.bowlingStyle,
                smpl1Team: member.smpl1Team as never,
              } : undefined}
            />
          ) : (
            <div className="space-y-3 text-center">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-400/15 text-3xl">🔒</div>
              <h2 className="text-xl font-bold">Registration is closed</h2>
              <p className="text-sm text-white/60">
                {auction.status === "setup" ? "The organiser has stopped taking registrations for this auction." : "This auction has already started."}
              </p>
            </div>
          )}
        </div>
        {member && (
          <p className="mt-6 text-center text-sm text-white/50">
            <Link href={`/auctions/${auction.id}`} className="font-medium text-emerald-300 hover:text-emerald-200">View the auction</Link>
          </p>
        )}
      </div>
    </main>
  );
}
