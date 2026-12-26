"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AuctionView } from "@/lib/auctions";

/**
 * Holds the auction for a page and keeps it fresh for everyone watching. A slow poll never
 * overwrites a newer result (the higher `revision` wins), and nothing is fetched for a hidden tab.
 * The SMPL 1.0 stats ride along on the view and survive action responses that don't carry them.
 */
export function useAuction(initial: AuctionView) {
  const [auction, setAuctionState] = useState(initial);
  const setup = auction.status === "setup";
  const version = useRef(initial.smpl1Version);

  const setAuction = useCallback((next: AuctionView) => {
    setAuctionState((cur) => ({ ...next, smpl1: next.smpl1 ?? cur.smpl1, smpl1Version: next.smpl1Version ?? cur.smpl1Version }));
  }, []);

  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const query = version.current ? `?smpl1=${encodeURIComponent(version.current)}` : "";
        const response = await fetch(`/api/auctions/${initial.id}${query}`, { cache: "no-store" });
        const data = (await response.json()) as { auction?: AuctionView; smpl1?: AuctionView["smpl1"]; smpl1Version?: string };
        const next = data.auction;
        if (!next) return;
        if (data.smpl1Version) version.current = data.smpl1Version;
        setAuctionState((cur) =>
          (next.revision ?? 0) >= (cur.revision ?? 0)
            ? { ...next, smpl1: data.smpl1 ?? cur.smpl1, smpl1Version: data.smpl1Version ?? cur.smpl1Version }
            : { ...cur, smpl1: data.smpl1 ?? cur.smpl1, smpl1Version: data.smpl1Version ?? cur.smpl1Version },
        );
      } catch {
        // Keep the last known board during transient network failures.
      }
    }, setup ? 4000 : 2000);
    return () => clearInterval(timer);
  }, [initial.id, setup]);

  return [auction, setAuction] as const;
}
