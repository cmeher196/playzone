/** A player's picture, or a neutral silhouette placeholder when there isn't one yet. */
export function PlayerPhoto({ url, name, className }: { url?: string; name: string; className: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={name} loading="lazy" className={`${className} object-cover`} />
  ) : (
    <span role="img" aria-label={`${name}, no photo`} className={`${className} flex items-center justify-center overflow-hidden bg-white/10 text-white/30`} data-testid="photo-placeholder">
      <svg viewBox="0 0 24 24" className="h-3/4 w-3/4" fill="currentColor" aria-hidden>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8z" />
      </svg>
    </span>
  );
}
