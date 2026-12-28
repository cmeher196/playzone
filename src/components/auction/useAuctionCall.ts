"use client";

import { useCallback, useState } from "react";
import type { AuctionView } from "@/lib/auctions";
import type { ApiResult, CallFn } from "./shared";

/** `call` for screens outside the main room: posts to an auction endpoint and hands the fresh auction back. */
export function useAuctionCall(auctionId: string, onAuction: (auction: AuctionView) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const call: CallFn = useCallback(
    async (path, body, method = "POST"): Promise<ApiResult> => {
      setBusy(true);
      setError(null);
      try {
        const response = await fetch(`/api/auctions/${auctionId}${path ? `/${path}` : ""}`, {
          method,
          headers: { "Content-Type": "application/json" },
          body: body ? JSON.stringify(body) : undefined,
        });
        const data = (await response.json().catch(() => ({}))) as ApiResult["data"];
        if (!response.ok || !data.auction) {
          setError(data.error ?? "That didn't work. Please try again.");
          return { ok: false, data };
        }
        onAuction(data.auction);
        return { ok: true, data };
      } catch {
        setError("Network error. Please try again.");
        return { ok: false, data: { error: "Network error." } };
      } finally {
        setBusy(false);
      }
    },
    [auctionId, onAuction],
  );
  return { call, busy, error, clearError: () => setError(null) };
}
