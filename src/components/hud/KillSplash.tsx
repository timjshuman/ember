"use client";

import { useEffect } from "react";
import { gameStore, useGameStore } from "@/store/gameStore";

const SPLASH_MS = 1500;

/** Brief kill banner: scales up from small, shows the foe's name, then fades out. */
export function KillSplash() {
  const toast = useGameStore((s) => s.killToasts[0] ?? null);

  // When motion is reduced the CSS animation is off — dismiss on a timer instead.
  useEffect(() => {
    if (!toast) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) return;
    const t = setTimeout(() => gameStore.getState().dismissKillToast(), SPLASH_MS);
    return () => clearTimeout(t);
  }, [toast?.id]);

  if (!toast) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
      <div
        key={toast.id}
        className="kill-splash border border-gold/35 bg-ink/92 px-10 py-5 text-center shadow-[0_0_28px_rgba(255,120,40,0.22)]"
        onAnimationEnd={() => gameStore.getState().dismissKillToast()}
      >
        <div className="text-[11px] uppercase tracking-[0.45em] text-gold">
          {toast.label}
        </div>
        <div className="mt-2 flex items-center justify-center gap-2 text-xl tracking-wide">
          <span style={{ color: toast.color }} aria-hidden>
            {toast.glyph}
          </span>
          <span className="text-fg">{toast.name}</span>
        </div>
      </div>
    </div>
  );
}
