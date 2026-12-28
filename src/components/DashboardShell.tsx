"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { appConfig } from "@/lib/config";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";

const CRICKET_NAV = [
  { href: "/tournaments", label: "Tournaments", icon: "🏆" },
  { href: "/chats", label: "Chats", icon: "💬" },
  { href: "/profile", label: "Profile", icon: "👤" },
  { href: "/players", label: "Players", icon: "👥" },
  { href: "/teams", label: "Teams", icon: "🛡️" },
  { href: "/matches", label: "Matches", icon: "🏏" },
  { href: "/auctions/live", label: "Live Auction", icon: "🔴", exact: true },
  { href: "/auctions", label: "Auctions", icon: "🔨", exact: true },
  { href: "/rankings", label: "Rankings", icon: "🏅" },
  { href: "/performance", label: "My Performance", icon: "📊" },
];

const BADMINTON_NAV = [
  { href: "/badminton", label: "Overview", icon: "🏸" },
  { href: "/chats", label: "Chats", icon: "💬" },
  { href: "/badminton/tournaments", label: "Tournaments", icon: "🏆" },
  { href: "/badminton/players", label: "Players", icon: "👥" },
  { href: "/badminton/teams", label: "Teams", icon: "🛡️" },
  { href: "/badminton/matches", label: "My Matches", icon: "🏸" },
  { href: "/badminton/scoring", label: "Scoring Desk", icon: "📝" },
  { href: "/badminton/rankings", label: "Rankings", icon: "🏅" },
];

/** Pages inside one auction show only the auction's own menu instead of the app menu. */
export interface AuctionNavContext {
  id: string;
  name: string;
  /** The organiser or an admin: also sees the Edit link. */
  canManage?: boolean;
}

/** Guests are sent to sign in from the menu, except for the live auction and the pages inside an auction they are watching. */
function guestCanOpen(href: string, insideAuction: boolean): boolean {
  return insideAuction || href === "/auctions/live";
}

function auctionNavItems(auction: AuctionNavContext) {
  return [
    { href: "/matches", label: "Home", icon: "🏠" },
    { href: `/auctions/${auction.id}`, label: "Auction", icon: "🔨", exact: true },
    { href: `/auctions/${auction.id}/teams`, label: "Teams", icon: "🛡️" },
    { href: `/auctions/${auction.id}/players`, label: "Players", icon: "👥" },
    ...(auction.canManage ? [{ href: `/auctions/${auction.id}/edit`, label: "Edit auction", icon: "✎" }] : []),
  ];
}

export function DashboardShell({
  userName,
  isAdmin = false,
  auction,
  children,
}: {
  userName: string;
  isAdmin?: boolean;
  auction?: AuctionNavContext;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const badminton =
    pathname === "/badminton" ||
    pathname.startsWith("/badminton/") ||
    (pathname === "/chats" && searchParams.get("sport") === "badminton");
  const guest = userName === "Guest";
  const nav: Array<{ href: string; label: string; icon: string; exact?: boolean }> = auction
    ? auctionNavItems(auction)
    : badminton
      ? BADMINTON_NAV
      : CRICKET_NAV;
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [unreadChats, setUnreadChats] = useState(0);
  // On phones the sidebar is a slide-in drawer opened from the top bar.
  const [menuOpen, setMenuOpen] = useState(false);

  // Keep the Chats badge in sync: poll periodically, on focus, and whenever the
  // inbox reports that a conversation was read.
  useEffect(() => {
    if (guest) return;
    const refreshUnread = async () => {
      try {
        const response = await fetch("/api/chats/unread", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { total?: number };
        setUnreadChats(data.total ?? 0);
      } catch {
        // Ignore transient network errors; the next tick will retry.
      }
    };
    void refreshUnread();
    const timer = window.setInterval(() => void refreshUnread(), 20000);
    const onFocus = () => void refreshUnread();
    const onRead = () => void refreshUnread();
    window.addEventListener("focus", onFocus);
    window.addEventListener("chats:read", onRead);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("chats:read", onRead);
    };
  }, [guest]);

  async function logout() {
    setLoggingOut(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) return;
      window.location.replace("/login");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <main className="min-h-dvh bg-[var(--page-bg)] text-white">
      {/* Phone top bar: menu button + app name. The full menu opens as a drawer. */}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/10 bg-[var(--page-bg)]/90 px-4 py-2.5 backdrop-blur md:hidden">
        <button
          type="button"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-lg"
        >
          ☰
        </button>
        <span className="text-lg" aria-hidden>{auction ? "🔨" : badminton ? "🏸" : "🏏"}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{auction ? auction.name : appConfig.appName}</div>
          <div className="truncate text-xs text-white/50">
            {auction ? "Auction" : badminton ? "Badminton" : "Cricket"} · {userName.split(/\s+/)[0]}
          </div>
        </div>
        {unreadChats > 0 && !guest && (
          <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-semibold text-white" aria-label={`${unreadChats} unread messages`}>
            {unreadChats > 99 ? "99+" : unreadChats}
          </span>
        )}
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-40 bg-black/60 md:hidden" role="presentation" onClick={() => setMenuOpen(false)} />
      )}

      <div className="flex min-h-dvh flex-col md:flex-row">
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-white/10 bg-[var(--surface-solid)] px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 transition-transform duration-200 md:sticky md:top-0 md:z-auto md:h-dvh md:w-60 md:max-w-none md:shrink-0 md:translate-x-0 md:bg-transparent md:px-4 md:py-6 ${
            menuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
            className="mb-3 ml-auto flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-white/70 md:hidden"
          >
            ✕
          </button>
          <div className="mb-5 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
            <span className="text-lg" aria-hidden>
              {auction ? "🔨" : badminton ? "🏸" : "🏏"}
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{auction ? auction.name : appConfig.appName}</div>
              <div className="truncate text-xs text-white/50">
                {auction ? "Auction" : badminton ? "Badminton" : "Cricket"} · {userName.split(/\s+/)[0]}
              </div>
            </div>
          </div>

          {!auction && (
          <label className="mb-3 block">
            <span className="sr-only">Select sport</span>
            <select
              value={badminton ? "badminton" : "cricket"}
              onChange={(event) => {
                const destination = event.target.value === "badminton" ? "/badminton" : "/tournaments";
                window.location.href = guest
                  ? `/?next=${encodeURIComponent(destination)}`
                  : destination;
              }}
              className="w-full rounded-xl border border-white/10 bg-[var(--surface-solid)] px-3 py-2.5 text-sm font-semibold text-white outline-none transition focus:border-emerald-400/60"
            >
              <option value="cricket">🏏 Cricket</option>
              <option value="badminton">🏸 Badminton</option>
            </select>
          </label>
          )}

          <nav onClick={() => setMenuOpen(false)} className="flex flex-col gap-1">
            {nav.map((item) => {
              const href =
                item.href === "/chats"
                  ? `/chats?sport=${badminton ? "badminton" : "cricket"}`
                  : item.href;
              const loginHref = `/?next=${encodeURIComponent(href)}`;
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={guest && !guestCanOpen(item.href, !!auction) ? loginHref : href}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-emerald-400/15 text-emerald-200"
                      : "text-white/70 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <span aria-hidden>{item.icon}</span>
                  {item.label}
                  {item.href === "/chats" && !guest && unreadChats > 0 && (
                    <span
                      aria-label={`${unreadChats} unread message${unreadChats === 1 ? "" : "s"}`}
                      className="ml-auto inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 text-xs font-semibold leading-none text-white"
                    >
                      {unreadChats > 99 ? "99+" : unreadChats}
                    </span>
                  )}
                </Link>
              );
            })}
            {isAdmin && !auction && (
              <Link
                href="/admin"
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                  pathname === "/admin" || pathname.startsWith("/admin/")
                    ? "bg-emerald-400/15 text-emerald-200"
                    : "text-white/70 hover:bg-white/5 hover:text-white"
                }`}
              >
                <span aria-hidden>🛡️</span>
                Admin
              </Link>
            )}
            {!auction && (
            <button
              type="button"
              onClick={() => setShowLogoutDialog(true)}
              className="flex shrink-0 items-center gap-2.5 rounded-xl px-4 py-2.5 text-left text-sm font-medium text-white/70 transition hover:bg-white/5 hover:text-white"
            >
              <span aria-hidden>🚪</span>
              Log out
            </button>
            )}
          </nav>

          <div className="mt-4">
            <ThemeSwitcher />
          </div>
        </aside>

        {/* Content uses the whole width next to the sidebar; only very wide screens get a cap. */}
        <section className="min-w-0 flex-1 px-4 py-5 sm:px-6 md:py-8 lg:px-10">
          <div className="mx-auto w-full max-w-screen-2xl">{children}</div>
        </section>
      </div>

      {showLogoutDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loggingOut) {
              setShowLogoutDialog(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-dialog-title"
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[var(--page-bg)] p-6 shadow-2xl shadow-black/50"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-rose-400/15 text-xl text-rose-300">
              🚪
            </div>
            <h2 id="logout-dialog-title" className="text-lg font-semibold text-white">
              Log out of CricArena?
            </h2>
            <p className="mt-2 text-sm leading-6 text-white/60">
              You will need to sign in again to access your account.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => setShowLogoutDialog(false)}
                className="flex-1 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-white/80 transition hover:bg-white/10 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loggingOut}
                onClick={logout}
                className="flex-1 rounded-xl bg-rose-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loggingOut ? "Logging out..." : "Log out"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
