"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PlayerPhoto } from "./PlayerPhoto";

/** A player's picture that opens enlarged in a pop-up when clicked (with an optional link to the profile). */
export function ZoomablePhoto({ url, name, className, profileHref }: { url?: string; name: string; className: string; profileHref?: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  if (!url) return <PlayerPhoto url={url} name={name} className={className} />;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Enlarge ${name}'s photo`} className="block cursor-zoom-in">
        <PlayerPhoto url={url} name={name} className={className} />
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={`${name}'s photo`} onClick={() => setOpen(false)} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" data-testid="photo-zoom">
          <div onClick={(event) => event.stopPropagation()} className="relative max-h-full w-full max-w-md text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={name} className="mx-auto max-h-[75vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl" />
            <p className="mt-3 text-lg font-semibold text-[#fff]">{name}</p>
            {profileHref && (
              <Link href={profileHref} className="mt-1 inline-block text-sm font-semibold text-emerald-300 hover:underline">
                View profile
              </Link>
            )}
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="absolute -top-2 right-0 rounded-full bg-black/60 px-3 py-1 text-lg text-[#fff] hover:bg-black/80">
              ✕
            </button>
          </div>
        </div>
      )}
    </>
  );
}
