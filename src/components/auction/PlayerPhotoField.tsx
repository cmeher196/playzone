"use client";

import { useRef, useState } from "react";

const MAX_SIDE = 480;

/** Reads a JPG/PNG, shrinks it in the browser and returns a small JPEG data URL (about 30 KB). */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export function PlayerPhotoField({
  value,
  onChange,
  error,
  optional = false,
  helper = "JPG, JPEG or PNG. Photo will be used for the SMPL 2.0 player auction. Existing users must also upload or update their profile photo.",
}: {
  value?: string;
  onChange: (photo: string) => void;
  error?: string;
  /** Hides the required marker (when a photo already exists and replacing it is optional). */
  optional?: boolean;
  helper?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function pick(file?: File) {
    if (!file) return;
    setProblem(null);
    if (!["image/jpeg", "image/png"].includes(file.type)) return setProblem("Use a JPG, JPEG or PNG photo.");
    if (file.size > 10 * 1024 * 1024) return setProblem("Photo must be 10 MB or smaller.");
    try {
      onChange(await shrink(file));
    } catch {
      setProblem("Couldn't read that photo. Try another one.");
    }
  }

  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium text-emerald-100/80">Profile photo{!optional && <span className="text-rose-300"> *</span>}</span>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => input.current?.click()}
          aria-label="Upload profile photo"
          className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-white/25 bg-white/5 text-3xl text-white/40 transition hover:border-emerald-400/60"
        >
          {value ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={value} alt="Your profile" className="h-full w-full object-cover" /> : "📷"}
        </button>
        <div className="min-w-0 text-sm">
          <p className="font-medium text-white">{optional ? "Photo" : "Upload your latest profile photo"}</p>
          <p className="mt-0.5 text-white/50">{helper}</p>
          <button type="button" onClick={() => input.current?.click()} className="mt-2 rounded-lg border border-emerald-400/40 bg-emerald-400/10 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/20">
            {value ? "Change photo" : "Choose photo"}
          </button>
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" className="hidden" data-testid="photo-input" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ""; }} />
      {(problem ?? error) && <p className="mt-1.5 text-sm text-rose-400">{problem ?? error}</p>}
    </div>
  );
}
