/** Line icons for the app menu, drawn with the text colour so every theme restyles them. */
const PATHS: Record<string, string> = {
  home: "m3 11 9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  trophy: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3",
  chat: "M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.6A8 8 0 1 1 21 12z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-7 8-7s8 3 8 7",
  users: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-6 7-6s7 2.5 7 6M17 5a3.5 3.5 0 0 1 0 7M22 20c0-2.6-1.7-4.6-4-5.4",
  shield: "M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6z",
  match: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  live: "M12 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM7.8 8.3a6 6 0 0 0 0 7.4M16.2 8.3a6 6 0 0 1 0 7.4M5 5.5a10 10 0 0 0 0 13M19 5.5a10 10 0 0 1 0 13",
  hammer: "m14 4 6 6-9 9H5v-6zM12 6l6 6",
  bars: "M6 20V10M12 20V4M18 20v-7",
  chart: "M4 20h16M7 16v-5M12 16V7M17 16v-8",
  shuttle: "M5 19 14 10M14 10l3-6 3 3-6 3zM5 19l-1 1",
  pencil: "m4 20 1-4L16 5l3 3L8 19zM14 7l3 3",
  logout: "M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M15 16l4-4-4-4M19 12H9",
  admin: "M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6zM9 12l2 2 4-4",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  sport: "M5 19 17 7M18 6m-2.5 0a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
};

export function NavIcon({ name, className = "h-[18px] w-[18px]" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d={PATHS[name] ?? PATHS.home} />
    </svg>
  );
}
