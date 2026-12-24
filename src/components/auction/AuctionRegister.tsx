"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { OtpVerify } from "@/components/OtpVerify";
import {
  auctionRegistrationSchema,
  BATTING_HANDS,
  BOWLING_STYLES,
  GENDERS,
  PLAYER_TYPES,
  SMPL1_TEAMS,
  type AuctionRegistrationInput,
} from "@/lib/validation";
import { PlayerPhotoField } from "./PlayerPhotoField";

const PLAYER_TYPE_ICONS: Record<(typeof PLAYER_TYPES)[number], string> = { Batsman: "🏏", Bowler: "🎯", "All-Rounder": "⭐", "Wicket-Keeper": "🧤" };

const input = "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-base text-white outline-none transition placeholder:text-white/30 focus:border-emerald-400/60 focus:bg-white/[0.07] focus:ring-2 focus:ring-emerald-400/20";
const label = "mb-1.5 block text-sm font-medium text-emerald-100/80";
const err = "mt-1.5 text-sm text-rose-400";
const chip = (active: boolean) =>
  `rounded-xl border px-3 py-2.5 text-sm font-medium transition ${active ? "border-emerald-400 bg-emerald-400/15 text-emerald-100" : "border-white/10 bg-white/5 text-white/70 hover:border-white/25"}`;

type Account = "unknown" | "checking" | "new" | "existing";

export interface RegisterDefaults {
  name?: string;
  mobile?: string;
  flat?: string;
  age?: number;
  whatsapp?: string;
  gender?: (typeof GENDERS)[number];
  playerType?: (typeof PLAYER_TYPES)[number];
  battingHand?: (typeof BATTING_HANDS)[number];
  bowlingStyle?: (typeof BOWLING_STYLES)[number];
  smpl1Team?: (typeof SMPL1_TEAMS)[number];
}

/** The single SMPL 2.0 registration form: signs up new players, verifies and updates existing ones. */
export function AuctionRegister({
  auctionId,
  auctionName,
  signedInMobile,
  defaults,
  alreadyRegistered,
}: {
  auctionId: string;
  auctionName: string;
  /** Mobile of the signed-in (non-guest) player; that account needs no further verification. */
  signedInMobile?: string;
  defaults?: RegisterDefaults;
  alreadyRegistered: boolean;
}) {
  const [account, setAccount] = useState<Account>("unknown");
  const [otpToken, setOtpToken] = useState<string | null>(null);
  const [usePassword, setUsePassword] = useState(false);
  const [done, setDone] = useState(alreadyRegistered);
  const [serverError, setServerError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AuctionRegistrationInput>({
    resolver: zodResolver(auctionRegistrationSchema),
    defaultValues: { ...defaults, mobile: defaults?.mobile ?? "", smpl1: !!defaults?.smpl1Team, confirm: undefined as never } as never,
  });
  const mobile = watch("mobile");
  const smpl1 = watch("smpl1");
  const mobileOk = /^[6-9]\d{9}$/.test(mobile ?? "");
  const verifiedBySession = account === "existing" && mobile === signedInMobile;

  // Look the number up as soon as it is complete.
  useEffect(() => {
    setOtpToken(null);
    setUsePassword(false);
    if (!mobileOk) {
      setAccount("unknown");
      return;
    }
    let cancelled = false;
    setAccount("checking");
    fetch(`/api/register/check?mobile=${mobile}`)
      .then((response) => response.json())
      .then((data: { exists?: boolean }) => !cancelled && setAccount(data.exists ? "existing" : "new"))
      .catch(() => !cancelled && setAccount("unknown"));
    return () => { cancelled = true; };
  }, [mobile, mobileOk]);

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    if (account === "checking" || account === "unknown") return setServerError("Enter your mobile number first.");
    if (account === "new" && !values.password) return setError("password", { message: "Create a password (at least 6 characters)" });
    if (account === "existing" && !verifiedBySession && !otpToken && !values.existingPassword) {
      return setServerError("Verify your mobile number to update your existing account.");
    }
    try {
      const response = await fetch(`/api/auctions/${auctionId}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, smpl1Team: values.smpl1 ? values.smpl1Team : undefined, otpToken: otpToken ?? undefined }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; fieldErrors?: Record<string, string> };
      if (response.ok) {
        setDone(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      for (const [field, message] of Object.entries(data.fieldErrors ?? {})) setError(field as keyof AuctionRegistrationInput, { message });
      setServerError(data.error ?? "Something went wrong. Please try again.");
    } catch {
      setServerError("Network error. Please check your connection and try again.");
    }
  });

  async function withdraw() {
    setWithdrawing(true);
    try {
      const response = await fetch(`/api/auctions/${auctionId}/players`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (response.ok) setDone(false);
      else setServerError(((await response.json().catch(() => ({}))) as { error?: string }).error ?? "Could not withdraw.");
    } finally {
      setWithdrawing(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col items-center py-4 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400/15 text-3xl">🎉</div>
        <h2 className="text-2xl font-bold text-white">Registration Successful! 🎉</h2>
        <p className="mt-2 text-white/60">You are officially registered for the SMPL 2.0 auction. Get ready for the auction excitement!</p>
        <p className="mt-4 font-semibold text-emerald-300">🏏 SMPL 2.0 – Let the bidding begin!</p>
        <div className="mt-6 flex w-full flex-col gap-2.5">
          <Link href={`/auctions/${auctionId}`} className="rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 px-5 py-2.5 text-center text-sm font-semibold text-emerald-950">
            View {auctionName}
          </Link>
          {alreadyRegistered && (
            <button disabled={withdrawing} onClick={withdraw} className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-medium text-white/80 hover:bg-white/10">
              Withdraw from the auction
            </button>
          )}
        </div>
        {serverError && <p className="mt-3 text-sm text-rose-300">{serverError}</p>}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <h2 className="text-base font-semibold text-white">Player registration</h2>

      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="mobile" className="text-sm font-medium text-emerald-100/80">Mobile number <span className="text-rose-300">*</span></label>
          {account === "new" && <span className="text-xs font-semibold text-sky-300" data-testid="account-status">You are a new user</span>}
          {account === "existing" && <span className="text-xs font-semibold text-amber-300" data-testid="account-status">User already exists</span>}
          {account === "checking" && <span className="text-xs text-white/40">Checking…</span>}
        </div>
        <div className="flex items-stretch overflow-hidden rounded-xl border border-white/10 bg-white/5 focus-within:border-emerald-400/60 focus-within:ring-2 focus-within:ring-emerald-400/20">
          <span className="flex items-center border-r border-white/10 px-3.5 text-sm text-white/60">+91</span>
          <input id="mobile" type="tel" inputMode="numeric" maxLength={10} autoComplete="tel-national" placeholder="98765 43210" className="w-full bg-transparent px-3.5 py-3 text-base text-white outline-none placeholder:text-white/30" {...register("mobile", { setValueAs: (value: string) => value.replace(/\D/g, "") })} />
        </div>
        {errors.mobile && <p className={err}>{errors.mobile.message}</p>}

        {account === "new" && (
          <div className="mt-4">
            <label htmlFor="password" className={label}>Create a password <span className="text-rose-300">*</span></label>
            <input id="password" type="password" autoComplete="new-password" placeholder="At least 6 characters" className={input} {...register("password")} />
            {errors.password ? <p className={err}>{errors.password.message}</p> : <p className="mt-1.5 text-sm text-white/40">Use your mobile number and this password to log in later.</p>}
          </div>
        )}
        {account === "existing" && !verifiedBySession && (
          <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <p className="text-sm text-white/70">We need to confirm it&apos;s you before updating your profile.</p>
            {usePassword ? (
              <div className="mt-2">
                <input type="password" autoComplete="current-password" placeholder="Your account password" className={input} {...register("existingPassword")} />
                <button type="button" onClick={() => setUsePassword(false)} className="mt-2 text-xs text-emerald-300 hover:text-emerald-200">Use a one-time code instead</button>
              </div>
            ) : (
              <>
                <OtpVerify mobile={mobile} purpose="reset" verified={!!otpToken} onVerified={(_, token) => setOtpToken(token)} />
                {!otpToken && <button type="button" onClick={() => setUsePassword(true)} className="mt-2 text-xs text-emerald-300 hover:text-emerald-200">Verify with my password instead</button>}
              </>
            )}
          </div>
        )}
        {verifiedBySession && <p className="mt-2 text-sm text-emerald-300">✓ You&apos;re signed in as this player.</p>}
      </div>

      <div>
        <label htmlFor="name" className={label}>Full name <span className="text-rose-300">*</span></label>
        <input id="name" type="text" autoComplete="name" placeholder="e.g. Virat Kohli" className={input} {...register("name")} />
        {errors.name && <p className={err}>{errors.name.message}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="flat" className={label}>Flat / Apartment number <span className="text-rose-300">*</span></label>
          <input id="flat" type="text" placeholder="e.g. B-1204" className={input} {...register("flat")} />
          {errors.flat && <p className={err}>{errors.flat.message}</p>}
        </div>
        <div>
          <label htmlFor="age" className={label}>Age <span className="text-rose-300">*</span></label>
          <input id="age" type="number" inputMode="numeric" min={8} max={70} placeholder="e.g. 24" className={input} {...register("age", { valueAsNumber: true })} />
          {errors.age && <p className={err}>{errors.age.message}</p>}
        </div>
      </div>

      <div>
        <label htmlFor="whatsapp" className={label}>WhatsApp number <span className="text-rose-300">*</span></label>
        <input id="whatsapp" type="tel" inputMode="numeric" maxLength={10} placeholder="10-digit WhatsApp number" className={input} {...register("whatsapp", { setValueAs: (value: string) => value.replace(/\D/g, "") })} />
        {errors.whatsapp && <p className={err}>{errors.whatsapp.message}</p>}
      </div>

      <div>
        <span className={label}>Gender</span>
        <Controller control={control} name="gender" render={({ field }) => (
          <div className="grid grid-cols-3 gap-2">{GENDERS.map((option) => <button type="button" key={option} onClick={() => field.onChange(option)} className={chip(field.value === option)}>{option}</button>)}</div>
        )} />
        {errors.gender && <p className={err}>{errors.gender.message}</p>}
      </div>

      <Controller control={control} name="photo" render={({ field }) => <PlayerPhotoField value={field.value} onChange={field.onChange} error={errors.photo?.message} />} />

      <div>
        <span className={label}>Playing role</span>
        <Controller control={control} name="playerType" render={({ field }) => (
          <div className="grid grid-cols-2 gap-2.5">{PLAYER_TYPES.map((option) => <button type="button" key={option} onClick={() => field.onChange(option)} className={`flex items-center gap-2.5 text-left ${chip(field.value === option)}`}><span className="text-xl">{PLAYER_TYPE_ICONS[option]}</span>{option}</button>)}</div>
        )} />
        {errors.playerType && <p className={err}>{errors.playerType.message}</p>}
      </div>

      <div>
        <span className={label}>Batting hand</span>
        <Controller control={control} name="battingHand" render={({ field }) => (
          <div className="grid grid-cols-2 gap-2.5">{BATTING_HANDS.map((option) => <button type="button" key={option} onClick={() => field.onChange(option)} className={chip(field.value === option)}>{option}</button>)}</div>
        )} />
        {errors.battingHand && <p className={err}>{errors.battingHand.message}</p>}
      </div>

      <div>
        <span className={label}>Bowling style</span>
        <Controller control={control} name="bowlingStyle" render={({ field }) => (
          <div className="grid grid-cols-2 gap-2.5">{BOWLING_STYLES.map((option) => <button type="button" key={option} onClick={() => field.onChange(option)} className={`text-left ${chip(field.value === option)}`}>{option}</button>)}</div>
        )} />
        {errors.bowlingStyle && <p className={err}>{errors.bowlingStyle.message}</p>}
      </div>

      <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <p className="text-sm font-medium text-white">Were you part of SMPL 1.0?</p>
        <label className="flex items-center gap-2.5 text-sm text-white/80">
          <input type="checkbox" className="h-4 w-4 accent-emerald-500" {...register("smpl1", { onChange: (event) => { if (!event.target.checked) setValue("smpl1Team", undefined); } })} />
          Yes, I was part of SMPL 1.0.
        </label>
        {smpl1 && (
          <div>
            <span className={label}>Your SMPL 1.0 team <span className="text-rose-300">*</span></span>
            <Controller control={control} name="smpl1Team" render={({ field }) => (
              <div className="grid grid-cols-2 gap-2.5">{SMPL1_TEAMS.map((team) => <button type="button" key={team} onClick={() => field.onChange(team)} className={chip(field.value === team)}>{team}</button>)}</div>
            )} />
            {errors.smpl1Team && <p className={err}>{errors.smpl1Team.message}</p>}
          </div>
        )}
      </div>

      <div>
        <label className="flex items-start gap-2.5 text-sm text-white/80">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-emerald-500" {...register("confirm")} />
          I confirm that the details provided are correct and agree to participate in SMPL 2.0.
        </label>
        {errors.confirm && <p className={err}>{errors.confirm.message}</p>}
      </div>

      {serverError && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">⚠️ {serverError}</div>}

      <button type="submit" disabled={isSubmitting} className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 px-6 py-3.5 text-base font-bold uppercase tracking-wide text-emerald-950 shadow-lg shadow-emerald-500/20 transition hover:from-emerald-400 hover:to-emerald-300 disabled:cursor-not-allowed disabled:opacity-60">
        {isSubmitting ? "Registering…" : "Register for SMPL 2.0 auction"}
      </button>
    </form>
  );
}
