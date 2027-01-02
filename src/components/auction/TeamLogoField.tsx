"use client";

import { useRef, useState } from "react";
import { shrinkImage } from "@/lib/shrink-image";
import { TeamLogo } from "../TeamLogo";

const MAX_SIDE = 256;

/** Reads a JPG/PNG logo, shrinks it and hands back a small JPEG data URL. Returns null if the file isn't usable. */
async function readLogo(file: File, fail: (message: string) => void): Promise<string | null> {
  if (!["image/jpeg", "image/png"].includes(file.type)) return fail("Use a JPG or PNG logo."), null;
  if (file.size > 10 * 1024 * 1024) return fail("Logo must be 10 MB or smaller."), null;
  try {
    return await shrinkImage(file, MAX_SIDE);
  } catch {
    return fail("Couldn't read that logo. Try another one."), null;
  }
}

/**
 * A logo picker. With `value`/`onChange` it just holds the chosen picture (for a team being created);
 * `current` shows a saved logo and `onSave` saves each pick straight away (for an existing team).
 */
export function TeamLogoField({
  teamName,
  value,
  onChange,
  current,
  onSave,
  onRemove,
  busy,
}: {
  teamName: string;
  value?: string;
  onChange?: (logo: string | undefined) => void;
  current?: string;
  onSave?: (logo: string) => void | Promise<unknown>;
  onRemove?: () => void | Promise<unknown>;
  busy?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const shown = value ?? current;

  async function pick(file?: File) {
    if (!file) return;
    setProblem(null);
    const logo = await readLogo(file, setProblem);
    if (!logo) return;
    if (onSave) await onSave(logo);
    else onChange?.(logo);
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        aria-label={shown ? `Change ${teamName || "team"} logo` : `Add ${teamName || "team"} logo`}
        title={shown ? "Change logo" : "Add logo"}
        className="group relative rounded-xl border border-dashed border-white/25 p-0.5 hover:border-emerald-400/60"
      >
        {shown ? <TeamLogo url={shown} name={teamName} className="h-10 w-10" /> : <span className="flex h-10 w-10 items-center justify-center text-lg text-white/40">🛡️</span>}
      </button>
      <div className="text-xs">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="font-semibold text-emerald-300 hover:underline">
          {shown ? "Change logo" : "Add logo"}
        </button>
        {shown && (onRemove || onChange) && (
          <button type="button" disabled={busy} onClick={() => (onRemove ? void onRemove() : onChange?.(undefined))} className="ml-2 text-white/40 hover:text-rose-300">
            Remove
          </button>
        )}
        {problem && <p className="text-rose-300">{problem}</p>}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" className="hidden" data-testid="logo-input" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ""; }} />
    </div>
  );
}
