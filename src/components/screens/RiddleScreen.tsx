"use client";

import { gameStore, useGameStore } from "@/store/gameStore";
import { MenuButton } from "@/components/ui/MenuButton";

export default function RiddleScreen() {
  const riddle = useGameStore((s) => s.activeRiddle);
  const outcome = useGameStore((s) => s.riddleOutcome);
  if (!riddle) return null;

  return (
    <div className="crt-vignette absolute inset-0 z-30 overflow-auto bg-ink">
      <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center gap-6 px-6 py-10 text-center">
        <div className="text-3xl text-magic">?</div>
        <h2 className="text-balance text-lg uppercase tracking-[0.3em] text-magic">
          The Riddle Master
        </h2>

        <p className="text-balance text-base leading-relaxed text-fg">
          &ldquo;{riddle.prompt}&rdquo;
        </p>

        {!outcome ? (
          <>
            <div className="flex w-full flex-col gap-3">
              {riddle.choices.map((choice, i) => (
                <button
                  key={i}
                  onClick={() => gameStore.getState().answerRiddle(i)}
                  className="flex items-center gap-3 border border-edge bg-panel px-4 py-3 text-left text-sm text-fg transition-colors hover:border-magic hover:bg-magic/10"
                >
                  <span className="text-magic">[{i + 1}]</span>
                  <span>{choice}</span>
                </button>
              ))}
            </div>
            <p className="max-w-md text-balance text-[11px] text-edge">
              press a number (or click) to answer · a right answer pays 20 coins ·
              a wrong one costs 2 health
            </p>
          </>
        ) : (
          <>
            <p
              className={`text-balance text-sm leading-relaxed ${
                outcome.correct ? "text-emerald-400" : "text-[#ff5a5a]"
              }`}
            >
              {outcome.message}
            </p>
            <MenuButton accent onClick={() => gameStore.getState().closeRiddle()}>
              Continue
              <span className="ml-1 text-xs opacity-70">(Enter)</span>
            </MenuButton>
          </>
        )}
      </div>
    </div>
  );
}
