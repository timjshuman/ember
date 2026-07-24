"use client";

import { gameStore, useGameStore } from "@/store/gameStore";
import { VICTORY } from "@/content/ascii";
import { MenuButton } from "@/components/ui/MenuButton";
import { CinematicTitle } from "@/components/ui/CinematicTitle";
import { Prose } from "@/components/ui/Prose";
import { RunStats } from "@/components/ui/RunStats";

export default function Victory() {
  const bonusOffer = useGameStore((s) => s.bonusOfferAvailable);

  return (
    <div className="crt-vignette absolute inset-0 z-20 flex flex-col items-center justify-center gap-7 overflow-auto bg-ink px-6 py-10 text-center">
      <CinematicTitle title={VICTORY.title} gradient={VICTORY.gradient} accent="#ffd24d" shimmer />

      <div className="narr-rise" style={{ animationDelay: "220ms" }}>
        <Prose text={VICTORY.body} className="max-w-xl text-sm leading-relaxed text-fg" />
      </div>

      {bonusOffer && (
        <div className="narr-rise max-w-md text-balance text-xs leading-relaxed text-dim" style={{ animationDelay: "280ms" }}>
          Stone grinds behind the throne. A passage you never saw opens into a maze of spirits and golden motes — something still waits within.
        </div>
      )}

      <div className="narr-rise" style={{ animationDelay: bonusOffer ? "340ms" : "340ms" }}>
        <RunStats />
      </div>

      <div
        className="narr-rise flex flex-col items-center gap-3"
        style={{ animationDelay: bonusOffer ? "440ms" : "460ms" }}
      >
        {bonusOffer && (
          <MenuButton accent autoFocus onClick={() => gameStore.getState().enterBonusLevel()}>
            ▸ Enter the hidden maze
            <span className="ml-1 text-xs opacity-70">(Enter)</span>
          </MenuButton>
        )}
        <MenuButton accent={!bonusOffer} autoFocus={!bonusOffer} onClick={() => gameStore.getState().quitToTitle()}>
          ▸ Return to title
          {bonusOffer ? (
            <span className="ml-1 text-xs opacity-70">(Esc)</span>
          ) : (
            <span className="ml-1 text-xs opacity-70">(Enter)</span>
          )}
        </MenuButton>
      </div>
    </div>
  );
}
