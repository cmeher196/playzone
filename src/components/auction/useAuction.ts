"use client";

import { useEffect, useState } from "react";
import type { AuctionView } from "@/lib/auctions";

/**
 * Holds the auction for a page and keeps it fresh for everyone watching. A slow poll never
 * overwrites a newer result (the higher `revision` wins), and nothing is fetched for a hidden tab.
 */
export function useAuction(initial: AuctionView) {
  const [auction, setAuction] = useState(initial);
  const setup = auction.status === "setup";

  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const response = await fetch(`/api/auctions/${initial.id}`, { cache: "no-store" });
        const data = (await response.json()) as { auction?: AuctionView };
        const next = data.auction;
        if (next) setAuction((cur) => ((next.revision ?? 0) >= (cur.revision ?? 0) ? next : cur));
      } catch {
        // Keep the last known board during transient network failures.
      }
    }, setup ? 4000 : 2000);
    return () => clearInterval(timer);
  }, [initial.id, setup]);

  return [auction, setAuction] as const;
}
