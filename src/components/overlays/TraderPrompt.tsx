"use client";

import { gameStore, useGameStore } from "@/store/gameStore";

export default function TraderPrompt() {
  const game = useGameStore((s) => s.game);
  if (!game) return null;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-ink/80 px-4">
      <div className="flex w-full max-w-md flex-col items-center gap-4 border border-gold/40 bg-panel px-7 py-6 text-center shadow-[0_0_24px_rgba(255,210,77,0.15)]">
        <div className="text-2xl text-gold">☺</div>
        <h2 className="text-balance text-lg uppercase tracking-[0.25em] text-gold">
          A Wandering Trader
        </h2>
        <p className="text-balance text-sm leading-relaxed text-dim">
          A hooded figure lowers their hood and gestures to a blanket of wares.
          Care to browse the Wayfarer&apos;s Cache?
        </p>

        <div className="flex flex-wrap justify-center gap-3 pt-1">
          <button
            autoFocus
            onClick={() => gameStore.getState().acceptTraderPrompt()}
            className="border border-gold/60 px-4 py-2 text-sm text-gold transition-colors hover:bg-gold/15"
          >
            Yes, let&apos;s trade <span className="text-xs opacity-70">(Enter)</span>
          </button>
          <button
            onClick={() => gameStore.getState().declineTraderPrompt()}
            className="border border-edge px-4 py-2 text-sm text-fg transition-colors hover:border-gold hover:text-gold"
          >
            No, move on <span className="text-xs opacity-70">(Esc)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
