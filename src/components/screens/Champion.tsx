"use client";

import { gameStore } from "@/store/gameStore";
import { CHAMPION } from "@/content/ascii";
import { MenuButton } from "@/components/ui/MenuButton";
import { CinematicTitle } from "@/components/ui/CinematicTitle";
import { Prose } from "@/components/ui/Prose";
import { RunStats } from "@/components/ui/RunStats";

export default function Champion() {
  const game = useGameStore((s) => s.game);

  return (
    <div className="crt-vignette absolute inset-0 z-20 flex flex-col items-center justify-center gap-7 overflow-auto bg-ink px-6 py-10 text-center">
      <CinematicTitle
        title={CHAMPION.title}
        gradient={CHAMPION.gradient}
        accent="#ffd700"
        shimmer
      />

      <div className="narr-rise" style={{ animationDelay: "220ms" }}>
        <Prose text={CHAMPION.body} className="max-w-xl text-sm leading-relaxed text-fg" />
      </div>

      <div className="narr-rise max-w-md text-balance text-xs leading-relaxed text-dim" style={{ animationDelay: "300ms" }}>
        Your pack and gear remain. Begin anew from the first depths — but every foe strikes twice as hard.
      </div>

      <div className="narr-rise" style={{ animationDelay: "380ms" }}>
        <RunStats />
      </div>

      <div className="narr-rise flex flex-col items-center gap-3" style={{ animationDelay: "480ms" }}>
        <MenuButton accent autoFocus onClick={() => gameStore.getState().startChampionRun()}>
          ▸ Rule again — keep your inventory
          <span className="ml-1 text-xs opacity-70">(Enter)</span>
        </MenuButton>
        <MenuButton onClick={() => gameStore.getState().quitToTitle()}>
          ▸ Return to title
          <span className="ml-1 text-xs opacity-70">(Esc)</span>
        </MenuButton>
      </div>
    </div>
  );
}
