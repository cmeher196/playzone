/** A team's logo, or its initials on a neutral tile when it has none yet. */
export function TeamLogo({ url, name, className = "h-9 w-9" }: { url?: string; name: string; className?: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={`${name} logo`} loading="lazy" className={`${className} shrink-0 rounded-xl bg-white object-cover`} />;
  }
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("");
  return (
    <span role="img" aria-label={`${name}, no logo`} data-testid="logo-placeholder" className={`${className} flex shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-[11px] font-bold text-emerald-200`}>
      {initials || "?"}
    </span>
  );
}
