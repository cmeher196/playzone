import Link from "next/link";

/** A plain search form (works without JavaScript): submits ?q= to the same page. */
export function ListSearch({ action, q, placeholder, count }: { action: string; q: string; placeholder: string; count?: { shown: number; total: number } }) {
  return (
    <form action={action} method="get" role="search" className="mb-4 flex flex-wrap items-center gap-2">
      <input
        name="q"
        defaultValue={q}
        type="search"
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm outline-none placeholder:text-white/40 focus:border-emerald-400/60 sm:max-w-sm"
      />
      <button type="submit" className="rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:from-emerald-400 hover:to-emerald-300">
        Search
      </button>
      {q && (
        <Link href={action} className="text-sm text-white/50 hover:text-white">
          Clear
        </Link>
      )}
      {q && count && <span className="text-xs text-white/40">{count.shown} of {count.total}</span>}
    </form>
  );
}
