"use client";

import { gameStore, useGameStore } from "@/store/gameStore";

export default function RiddlePrompt() {
  const game = useGameStore((s) => s.game);
  if (!game) return null;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-ink/80 px-4">
      <div className="flex w-full max-w-md flex-col items-center gap-4 border border-magic/40 bg-panel px-7 py-6 text-center shadow-[0_0_24px_rgba(157,123,255,0.18)]">
        <div className="text-2xl text-magic">?</div>
        <h2 className="text-balance text-lg uppercase tracking-[0.25em] text-magic">
          A Riddle Master
        </h2>
        <p className="text-balance text-sm leading-relaxed text-dim">
          A robed figure blocks your path, eyes glinting with mischief. &ldquo;A
          test of wits, traveler — answer true and be rewarded, answer false and
          pay in blood. Would you like to solve a riddle?&rdquo;
        </p>

        <div className="flex flex-wrap justify-center gap-3 pt-1">
          <button
            autoFocus
            onClick={() => gameStore.getState().acceptRiddlePrompt()}
            className="border border-magic/60 px-4 py-2 text-sm text-magic transition-colors hover:bg-magic/15"
          >
            Yes, test me <span className="text-xs opacity-70">(Enter)</span>
          </button>
          <button
            onClick={() => gameStore.getState().declineRiddlePrompt()}
            className="border border-edge px-4 py-2 text-sm text-fg transition-colors hover:border-magic hover:text-magic"
          >
            No, move on <span className="text-xs opacity-70">(Esc)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
