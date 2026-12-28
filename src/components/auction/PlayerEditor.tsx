"use client";

import { useState } from "react";
import { PLAYER_TYPES } from "@/lib/validation";
import type { AuctionView } from "@/lib/auctions";
import { PlayerPhotoField } from "./PlayerPhotoField";
import { field, ghost, primary } from "./shared";

type Player = AuctionView["players"][number];

const label = "mb-1 block text-xs font-medium text-white/60";

/** Organiser/admin form to fix a player's details and replace their photo. */
export function PlayerEditor({
  auctionId,
  player,
  onSaved,
  onClose,
}: {
  auctionId: string;
  player: Player;
  onSaved: (auction: AuctionView) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState({
    name: player.name,
    mobile: player.mobile ?? "",
    flat: player.flat ?? "",
    age: player.age ? String(player.age) : "",
    playerType: player.category,
    basePrice: String(player.basePrice),
  });
  // The base price can change until the player is bought or on the block.
  const priceEditable = player.status === "pending" || player.status === "unsold";
  const [photo, setPhoto] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const set = (key: keyof typeof values, value: string) => setValues((cur) => ({ ...cur, [key]: value }));

  async function save() {
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const body: Record<string, unknown> = { name: values.name, playerType: values.playerType };
    if (values.mobile) body.mobile = values.mobile;
    if (values.flat) body.flat = values.flat;
    if (values.age) body.age = Number(values.age);
    if (photo) body.photo = photo;
    if (priceEditable && /^\d+$/.test(values.basePrice) && Number(values.basePrice) !== player.basePrice) body.basePrice = Number(values.basePrice);
    try {
      const response = await fetch(`/api/auctions/${auctionId}/players/${player.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as { auction?: AuctionView; error?: string; fieldErrors?: Record<string, string> };
      if (!response.ok || !data.auction) {
        setError(data.error ?? "Could not save the player.");
        setFieldErrors(data.fieldErrors ?? {});
        return;
      }
      onSaved(data.auction);
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const input = (key: keyof typeof values, text: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label className={label}>{text}</label>
      <input value={values[key]} onChange={(event) => set(key, event.target.value)} className={`${field} w-full`} {...extra} />
      {fieldErrors[key] && <p className="mt-1 text-xs text-rose-400">{fieldErrors[key]}</p>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={`Edit ${player.name}`}>
      <div className="max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-3xl border border-white/10 bg-[var(--page-bg)] p-5 shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Edit player</h2>
          <button onClick={onClose} className="text-sm text-white/50 hover:text-white" aria-label="Close">✕</button>
        </div>

        <PlayerPhotoField
          value={photo ?? player.photoUrl}
          onChange={setPhoto}
          optional
          helper="Choose a new photo to replace the current one."
        />

        {input("name", "Full name")}
        <div className="grid gap-3 sm:grid-cols-2">
          {input("mobile", "Mobile number", { inputMode: "numeric", maxLength: 10 })}
          {input("flat", "Flat / apartment number")}
          {input("age", "Age", { inputMode: "numeric", type: "number", min: 8, max: 70 })}
          {priceEditable && input("basePrice", "Base price (₹)", { inputMode: "numeric" })}
          <div>
            <label className={label}>Playing role</label>
            <select value={values.playerType} onChange={(event) => set("playerType", event.target.value)} className={`${field} w-full`}>
              {PLAYER_TYPES.map((type) => <option key={type} value={type} className="bg-[#0a1712]">{type}</option>)}
            </select>
          </div>
        </div>

        {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className={ghost}>Cancel</button>
          <button disabled={busy || values.name.trim().length < 2} onClick={save} className={primary}>{busy ? "Saving…" : "Save changes"}</button>
        </div>
      </div>
    </div>
  );
}
