"use client";

import { useEffect, useRef, useState } from "react";
import type { AuctionView } from "@/lib/auctions";

/**
 * Seconds left on the bid timer (null when there is none), counted against the server's clock so the
 * organiser and every viewer see the same number. `onExpire` fires when it reaches zero, and again
 * after each refresh while the server hasn't yet closed the player.
 */
export function useBidCountdown(auction: Pick<AuctionView, "bidDeadline" | "serverNow">, onExpire: () => void): number | null {
  const { bidDeadline, serverNow } = auction;
  const [serverTime, setServerTime] = useState(() => Date.parse(serverNow));
  const expire = useRef(onExpire);
  useEffect(() => {
    expire.current = onExpire;
  });

  // Tick the server's clock forward from the moment this view arrived.
  useEffect(() => {
    if (!bidDeadline) return;
    const skew = Date.parse(serverNow) - Date.now();
    const timer = setInterval(() => setServerTime(Date.now() + skew), 250);
    return () => clearInterval(timer);
  }, [bidDeadline, serverNow]);

  const left = bidDeadline ? Math.max(0, Math.ceil((Date.parse(bidDeadline) - Math.max(serverTime, Date.parse(serverNow))) / 1000)) : null;

  useEffect(() => {
    if (left === 0) expire.current();
  }, [left, serverNow]);

  return left;
}
