"use client";

import { useEffect, useRef, useState } from "react";
import { PlayerPhoto } from "../PlayerPhoto";

export interface DrawCandidate {
  id: string;
  name: string;
  category: string;
  photoUrl?: string;
}

const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const reach = 150 + (i % 3) * 36;
  return { sx: `${Math.round(Math.cos(angle) * reach)}px`, sy: `${Math.round(Math.sin(angle) * reach)}px`, delay: `${(i % 5) * 30}ms`, hue: i % 2 ? "#fbbf24" : "#34d399" };
});

/**
 * The "picking a player from the bucket" moment. The server has already (or is about to) choose the
 * player at random; this only shows it: faces flicker past, slow down, and land on the chosen player.
 * Without a `target` yet (the organiser's request is still travelling) it keeps shuffling.
 */
export function PlayerDraw({ pool, target, onDone }: { pool: DrawCandidate[]; target?: DrawCandidate; onDone: () => void }) {
  const [shown, setShown] = useState<DrawCandidate | undefined>(pool[0] ?? target);
  const [landed, setLanded] = useState(false);
  const targetRef = useRef(target);
  const poolRef = useRef(pool);
  const doneRef = useRef(onDone);
  useEffect(() => {
    targetRef.current = target;
    poolRef.current = pool;
    doneRef.current = onDone;
  });

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const started = Date.now();
    const timers: ReturnType<typeof setTimeout>[] = [];
    let cancelled = false;
    let delay = 85;
    let slowing = false;
    let lastId = "";

    const land = (winner: DrawCandidate) => {
      setShown(winner);
      setLanded(true);
      timers.push(setTimeout(() => doneRef.current(), reduced ? 600 : 1500));
    };

    const step = () => {
      if (cancelled) return;
      const winner = targetRef.current;
      if (winner && (reduced || Date.now() - started > 1100)) slowing = true;
      if (slowing && winner) {
        if (reduced) return land(winner);
        delay *= 1.17;
        if (delay > 430) return land(winner);
      }
      const options = poolRef.current.filter((candidate) => candidate.id !== lastId);
      const next = options[Math.floor(Math.random() * options.length)];
      if (next) {
        lastId = next.id;
        setShown(next);
      }
      timers.push(setTimeout(step, reduced ? 400 : delay));
    };
    step();
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, []);

  const chips = pool.slice(0, 14);
  const waiting = pool.length;
  return (
    <section className="relative overflow-hidden rounded-3xl border border-amber-300/30 bg-gradient-to-br from-amber-400/10 via-transparent to-emerald-400/10 px-4 py-10 text-center sm:py-14" data-testid="player-draw" aria-live="polite">
      {/* The bucket: faces drifting around inside */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {chips.map((candidate, index) => (
          <span
            key={candidate.id}
            className="draw-motion absolute"
            style={{
              left: `${6 + ((index * 37) % 88)}%`,
              top: `${8 + ((index * 53) % 80)}%`,
              animation: `draw-float ${3 + (index % 4)}s ease-in-out ${(index % 5) * 0.3}s infinite`,
              ["--dx" as string]: `${(index % 2 ? 1 : -1) * (8 + (index % 3) * 6)}px`,
              ["--dy" as string]: `${-10 - (index % 4) * 5}px`,
              opacity: landed ? 0.15 : undefined,
              transition: "opacity 400ms",
            }}
          >
            <PlayerPhoto url={candidate.photoUrl} name="" className="h-10 w-10 rounded-full ring-2 ring-white/20 sm:h-12 sm:w-12" />
          </span>
        ))}
      </div>

      <p className="relative text-xs font-bold uppercase tracking-[0.3em] text-amber-300">
        🪣 Player bucket · {waiting} left
      </p>

      <div className="relative mx-auto mt-5 h-72 w-56 sm:h-80 sm:w-64">
        {!landed && <span className="draw-motion absolute -inset-3 rounded-full border-2 border-dashed border-amber-300/40" style={{ animation: "draw-spin 6s linear infinite" }} aria-hidden />}
        <div
          key={landed ? "landed" : "spinning"}
          className="draw-motion relative flex h-full w-full flex-col overflow-hidden rounded-3xl border border-amber-300/50 bg-[#0d1f17] shadow-2xl"
          style={{ animation: landed ? "draw-land 700ms ease-out both, draw-glow 1.6s ease-in-out infinite" : "draw-glow 1.2s ease-in-out infinite" }}
        >
          {shown ? (
            <>
              <PlayerPhoto url={shown.photoUrl} name={shown.name} className={`h-full w-full flex-1 ${landed ? "" : "blur-[1.5px] brightness-90"}`} />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 pb-3 pt-10 text-left">
                <p className="truncate text-xl font-black" style={{ color: "#fff" }}>{shown.name}</p>
                <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">{shown.category}</p>
              </div>
            </>
          ) : (
            <div className="flex h-full items-center justify-center text-5xl">🏏</div>
          )}
          {!landed && <span className="draw-motion pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/15" style={{ animation: "draw-shine 1.1s linear infinite" }} aria-hidden />}
        </div>
        {landed && (
          <span className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden>
            {SPARKS.map((spark, index) => (
              <span key={index} className="draw-motion absolute h-2 w-2 rounded-full" style={{ background: spark.hue, ["--sx" as string]: spark.sx, ["--sy" as string]: spark.sy, animation: `draw-spark 900ms ease-out ${spark.delay} both` }} />
            ))}
          </span>
        )}
      </div>

      <p className="relative mt-10 text-lg font-bold sm:text-xl" data-testid="draw-caption">
        {landed ? (
          <span className="text-amber-300">🎉 Next on the block</span>
        ) : (
          <>
            Shuffling the bucket
            {[0, 1, 2].map((dot) => (
              <span key={dot} className="draw-motion" style={{ animation: `draw-dots 1.2s ${dot * 0.2}s infinite` }}>.</span>
            ))}
          </>
        )}
      </p>
    </section>
  );
}
